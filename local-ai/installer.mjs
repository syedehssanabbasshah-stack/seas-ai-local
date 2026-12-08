/* ══════════════════════════════════════════════
   installer.mjs — the offline pack installer
   One implementation, used by two callers:

     • scripts/local-ai-setup.mjs   (terminal, npm run local:setup)
     • pc.js → the app itself       (downloads by itself on first start)

   It downloads every file in manifest.json, resumes a
   cut download from the .part file, checks the exact
   byte size and only then renames it into place.
   No npm dependencies: plain Node fs + fetch, so it
   also runs inside Electron's main process.
   ══════════════════════════════════════════════ */

import { createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';

export const MB = (bytes) => `${Math.round((Number(bytes) || 0) / 1048576)} MB`;
export const GB = (bytes) => `${((Number(bytes) || 0) / 1073741824).toFixed(2)} GB`;

export function loadManifest(manifestPath) {
  return JSON.parse(readFileSync(manifestPath, 'utf8'));
}

/* ───────────────────── which components ───────────────────── */

export function selectComponents(manifest, { only = [], all = false, platform = process.platform } = {}) {
  return manifest.components.filter((c) => {
    if (only.length) return only.includes(c.id);
    if (c.platform && c.platform !== platform) return false;
    if (!all && c.default === false) return false;
    return true;
  });
}

export const bytesOf = (component) =>
  component.files.reduce((n, f) => n + (Number(f.size) || 0), 0);

function fileState(dir, file) {
  const target = join(dir, file.save);
  if (!existsSync(target)) return 'missing';
  if (!file.size) return 'ok';
  return statSync(target).size === Number(file.size) ? 'ok' : 'wrong';
}

export function componentState(dir, component) {
  const states = component.files.map((f) => fileState(dir, f));
  if (states.every((s) => s === 'ok')) return 'ok';
  if (states.every((s) => s === 'missing')) return 'missing';
  return 'partial';
}

/* ───────────────────── download one file ───────────────────── */

async function download(url, dest, expected, label, onProgress) {
  mkdirSync(dirname(dest), { recursive: true });
  const part = `${dest}.part`;

  if (existsSync(dest)) {
    if (!expected || statSync(dest).size === expected) return dest;
    rmSync(dest, { force: true });
  }

  let have = existsSync(part) ? statSync(part).size : 0;
  if (expected && have > expected) {
    rmSync(part, { force: true });
    have = 0;
  }
  if (expected && have === expected && have > 0) {
    renameSync(part, dest);
    return dest;
  }

  const res = await fetch(url, {
    headers: have ? { Range: `bytes=${have}-` } : {},
    redirect: 'follow',
  });
  if (!res.ok && res.status !== 206) throw new Error(`HTTP ${res.status} — ${url}`);
  if (!res.body) throw new Error('the server sent no body');

  const append = res.status === 206 && have > 0;
  if (!append) have = 0;
  const length = Number(res.headers.get('content-length')) || 0;
  const total = expected || (length ? have + length : 0);

  const out = createWriteStream(part, { flags: append ? 'a' : 'w' });
  let done = have;
  for await (const chunk of res.body) {
    done += chunk.length;
    if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
    onProgress?.({ done, total, label });
  }
  await new Promise((r) => out.end(r));
  onProgress?.({ done, total, label, final: true });

  const got = statSync(part).size;
  if (expected && got !== expected) {
    throw new Error(`size mismatch for ${label}: got ${got} of ${expected} bytes`);
  }
  renameSync(part, dest);
  return dest;
}

/* ───────────────────── unpack ───────────────────── */

function unpack(archive, dest) {
  mkdirSync(dest, { recursive: true });
  const isZip = /\.zip$/i.test(archive);
  const run = isZip
    ? process.platform === 'win32'
      ? spawnSync(
          'powershell',
          ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${archive}' -DestinationPath '${dest}' -Force`],
          { stdio: 'ignore', windowsHide: true }
        )
      : spawnSync('unzip', ['-oq', archive, '-d', dest], { stdio: 'ignore' })
    : spawnSync('tar', ['-xzf', archive, '-C', dest], { stdio: 'ignore' });

  if (run.error) throw new Error(`cannot unpack ${archive}: ${run.error.message}`);
  if (run.status !== 0) throw new Error(`unpacking ${archive} failed (exit ${run.status})`);
  rmSync(archive, { force: true });
}

/* ───────────────────── install ───────────────────── */

/**
 * installPack({ dir, manifestPath, only, all, force, onProgress, onLog })
 *   dir           where the pack is written (models/, runtime/, voice/)
 *   manifestPath  local-ai/manifest.json
 *   onProgress    ({ percent, done, total, doneMb, totalMb, label, component })
 *   onLog         one line of human-readable text
 * Resolves to { dir, components, bytes }.
 */
export async function installPack({
  dir,
  manifestPath,
  only = [],
  all = false,
  force = false,
  onProgress,
  onLog,
} = {}) {
  const manifest = loadManifest(manifestPath);
  const selected = selectComponents(manifest, { only, all });
  if (!selected.length) throw new Error('no components matched — check --only / --all');

  // Small files first: the engine and the voices are ready in a minute while
  // the multi-gigabyte model keeps downloading.
  const list = [...selected].sort((a, b) => bytesOf(a) - bytesOf(b));
  const totalBytes = list.reduce((n, c) => n + bytesOf(c), 0);

  mkdirSync(dir, { recursive: true });
  try {
    // Keep a copy next to the weights so the folder describes itself.
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  } catch {
    /* the bundled copy is enough */
  }

  onLog?.(`Seas AI local pack → ${dir}`);
  onLog?.(`${list.length} components, ${GB(totalBytes)} on disk after install.`);

  const done = [];
  let finishedBytes = 0;

  for (const component of list) {
    if (componentState(dir, component) === 'ok' && !force) {
      onLog?.(`• ${component.name} — already installed`);
      finishedBytes += bytesOf(component);
      done.push(component.id);
      continue;
    }

    onLog?.(`• ${component.name}`);
    for (const file of component.files) {
      const dest = join(dir, file.save);
      await download(file.url, dest, file.size, file.save, (p) => {
        const overall = totalBytes ? finishedBytes + p.done : p.done;
        onProgress?.({
          percent: totalBytes ? Math.min(99, Math.floor((overall / totalBytes) * 100)) : 0,
          done: overall,
          total: totalBytes || p.total,
          doneMb: Math.round(overall / 1048576),
          totalMb: Math.round((totalBytes || p.total) / 1048576),
          label: p.label,
          component: component.id,
        });
      });
      if (file.unzip) {
        onLog?.(`  unpacking → ${file.unzip}`);
        unpack(dest, join(dir, file.unzip));
      }
    }
    finishedBytes += bytesOf(component);
    done.push(component.id);
  }

  const record = {
    at: new Date().toISOString(),
    platform: process.platform,
    components: done,
    bytes: totalBytes,
    model: 'models/qwen2.5-3b-instruct-q4_k_m.gguf',
    port: manifest.port || 8787,
  };
  writeFileSync(join(dir, 'installed.json'), JSON.stringify(record, null, 2));

  onProgress?.({ percent: 100, done: totalBytes, total: totalBytes, doneMb: Math.round(totalBytes / 1048576), totalMb: Math.round(totalBytes / 1048576), label: 'done', final: true });
  onLog?.(`Done. ${GB(totalBytes)} installed.`);
  return { dir, components: done, bytes: totalBytes };
}

/* ───────────────────── report ───────────────────── */

export function packSummary(dir, manifestPath) {
  const manifest = loadManifest(manifestPath);
  const list = selectComponents(manifest, {});
  let installed = 0;
  let total = 0;
  const rows = list.map((c) => {
    const bytes = bytesOf(c);
    total += bytes;
    const state = componentState(dir, c);
    if (state === 'ok') installed += bytes;
    return { id: c.id, name: c.name, bytes, state };
  });
  return { dir, rows, total, installed, complete: installed >= total };
}

/* Is a usable model file already on disk? Used to skip the download. */
export function hasModel(dir) {
  const models = join(dir, 'models');
  try {
    return readdirSync(models).some((name) => name.toLowerCase().endsWith('.gguf'));
  } catch {
    return false;
  }
}
