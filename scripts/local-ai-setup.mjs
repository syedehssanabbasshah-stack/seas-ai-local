#!/usr/bin/env node
/* ══════════════════════════════════════════════
   local-ai-setup.mjs — install the offline pack
   Downloads the brain (GGUF weights), the llama.cpp
   server that runs them and the Piper voice engine
   into local-ai/, so Seas AI answers with no internet
   and no API key.

     npm run local:status            what is installed
     npm run local:setup             download + unpack the defaults
     node scripts/local-ai-setup.mjs --install --all
     node scripts/local-ai-setup.mjs --install --only llm-3b
     node scripts/local-ai-setup.mjs --install --dir D:\seas-local-ai

   Every file is resumed if the download was cut, checked
   against the exact byte size in manifest.json, and a
   .part file is only renamed when it is complete.
   ══════════════════════════════════════════════ */

import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const has = (name) => args.includes(name);
const value = (name, fallback = '') => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const DIR = resolve(value('--dir', join(root, 'local-ai')));
const manifest = JSON.parse(readFileSync(join(root, 'local-ai', 'manifest.json'), 'utf8'));
const MB = (bytes) => `${(bytes / 1048576).toFixed(0)} MB`;
const GB = (bytes) => `${(bytes / 1073741824).toFixed(2)} GB`;

/* ───────────────────── which components ───────────────────── */

const only = value('--only', '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function selected() {
  return manifest.components.filter((c) => {
    if (only.length) return only.includes(c.id);
    if (c.platform && c.platform !== process.platform) return false;
    if (!has('--all') && c.default === false) return false;
    return true;
  });
}

const bytesOf = (c) => c.files.reduce((n, f) => n + (Number(f.size) || 0), 0);

function fileState(file) {
  const path = join(DIR, file.save);
  if (!existsSync(path)) return 'missing';
  if (!file.size) return 'ok';
  return statSync(path).size === file.size ? 'ok' : 'wrong';
}

function componentState(c) {
  const states = c.files.map(fileState);
  if (states.every((s) => s === 'ok')) return 'ok';
  if (states.every((s) => s === 'missing')) return 'missing';
  return 'partial';
}

/* ───────────────────── progress ───────────────────── */

let lastLine = 0;
function progress(done, total, label, final = false) {
  const now = Date.now();
  if (!final && now - lastLine < 200) return;
  lastLine = now;
  const pct = total ? Math.min(100, Math.floor((done / total) * 100)) : 0;
  const line = `  ${String(pct).padStart(3)}%  ${MB(done)} / ${total ? MB(total) : '?'}  ${label}`;
  process.stdout.write(`\r${line}${' '.repeat(Math.max(0, 70 - line.length))}${final ? '\n' : ''}`);
}

/* ───────────────────── download one file ───────────────────── */

async function download(url, dest, expected, label) {
  mkdirSync(dirname(dest), { recursive: true });
  const part = `${dest}.part`;

  if (existsSync(dest)) {
    if (!expected || statSync(dest).size === expected) {
      progress(expected || statSync(dest).size, expected || statSync(dest).size, label, true);
      return dest;
    }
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
    progress(done, total, label);
  }
  await new Promise((r) => out.end(r));
  progress(done, total, label, true);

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
          { stdio: 'inherit' }
        )
      : spawnSync('unzip', ['-oq', archive, '-d', dest], { stdio: 'inherit' })
    : spawnSync('tar', ['-xzf', archive, '-C', dest], { stdio: 'inherit' });

  if (run.error) throw new Error(`cannot unpack ${archive}: ${run.error.message}`);
  if (run.status !== 0) throw new Error(`unpacking ${archive} failed (exit ${run.status})`);
  rmSync(archive, { force: true });
}

/* ───────────────────── install ───────────────────── */

async function install() {
  const list = selected();
  if (!list.length) {
    console.log('No components matched. Check --only / --all.');
    return 1;
  }
  const total = list.reduce((n, c) => n + bytesOf(c), 0);
  console.log(`\nSeas AI local pack → ${DIR}`);
  console.log(`${list.length} components, ${GB(total)} on disk after install.\n`);

  const done = [];
  for (const c of list) {
    if (componentState(c) === 'ok' && !has('--force')) {
      console.log(`• ${c.name} — already installed`);
      done.push(c.id);
      continue;
    }
    console.log(`• ${c.name}`);
    for (const f of c.files) {
      const dest = join(DIR, f.save);
      await download(f.url, dest, f.size, f.save);
      if (f.unzip) {
        console.log(`  unpacking → ${f.unzip}`);
        unpack(dest, join(DIR, f.unzip));
      }
    }
    done.push(c.id);
  }

  writeFileSync(
    join(DIR, 'installed.json'),
    JSON.stringify(
      {
        at: new Date().toISOString(),
        platform: process.platform,
        components: done,
        bytes: list.reduce((n, c) => n + bytesOf(c), 0),
        model: 'models/qwen2.5-3b-instruct-q4_k_m.gguf',
        port: manifest.port || 8787,
      },
      null,
      2
    )
  );

  console.log(`\nDone. ${GB(total)} installed.`);
  console.log('Next: open the Seas AI PC app and say "start local brain", or run:');
  console.log('  npm start\n');
  return 0;
}

/* ───────────────────── status ───────────────────── */

function status() {
  const list = selected();
  console.log(`\nSeas AI local pack — ${DIR}`);
  console.log(`${'component'.padEnd(34)}${'size'.padStart(10)}   state`);
  console.log('-'.repeat(62));
  let installed = 0;
  let total = 0;
  for (const c of list) {
    const bytes = bytesOf(c);
    total += bytes;
    const state = componentState(c);
    if (state === 'ok') installed += bytes;
    console.log(`${c.name.slice(0, 33).padEnd(34)}${GB(bytes).padStart(10)}   ${state}`);
  }
  console.log('-'.repeat(62));
  console.log(`${'total'.padEnd(34)}${GB(total).padStart(10)}   ${GB(installed)} installed`);
  if (installed < total) {
    console.log('\nRun `npm run local:setup` to download the rest.');
  } else {
    console.log('\nPack complete — the offline brain and voice are ready.');
  }
  return 0;
}

/* ───────────────────── entry ───────────────────── */

try {
  const code = has('--install') ? await install() : status();
  process.exit(code || 0);
} catch (err) {
  console.error(`\n✘ ${err?.message || err}`);
  console.error('  Dobara chalayein: npm run local:setup (adhoori file wahin se resume hoti hai)');
  process.exit(1);
}
