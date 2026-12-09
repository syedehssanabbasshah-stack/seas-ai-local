#!/usr/bin/env node
/* ══════════════════════════════════════════════
   local-ai-setup.mjs — install the offline pack
   Downloads the brain (GGUF weights), the llama.cpp
   server that runs them and the Piper voice engine
   into local-ai/, so Seas AI answers with no internet
   and no API key.

     npm run setup              install + start the app
     npm run local:status       what is installed
     npm run local:setup        download the defaults
     node scripts/local-ai-setup.mjs --install --all
     node scripts/local-ai-setup.mjs --install --only llm-3b
     node scripts/local-ai-setup.mjs --install --dir D:\seas-local-ai

   The app does the same download by itself the first
   time it opens, so this script is only for people who
   would rather watch the progress in a terminal.
   ══════════════════════════════════════════════ */

import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GB, MB, hasModel, installPack, packSummary } from '../local-ai/installer.mjs';

/* The app and this script must write to one folder, or the 2 GB model is
   downloaded twice. paths.cjs is the single source of that rule. */
const { resolvePackDir } = createRequire(import.meta.url)('../local-ai/paths.cjs');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const has = (name) => args.includes(name);
const value = (name, fallback = '') => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const DIR = value('--dir')
  ? resolve(value('--dir'))
  : resolvePackDir([join(root, 'local-ai')]);
const MANIFEST = join(root, 'local-ai', 'manifest.json');

const only = value('--only', '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

/* ───────────────────── progress line ───────────────────── */

let lastLine = 0;
function progress(p) {
  const now = Date.now();
  if (!p.final && now - lastLine < 200) return;
  lastLine = now;
  const line = `  ${String(p.percent).padStart(3)}%  ${MB(p.done)} / ${MB(p.total)}  ${p.label}`;
  process.stdout.write(`\r${line}${' '.repeat(Math.max(0, 74 - line.length))}${p.final ? '\n' : ''}`);
}

/* ───────────────────── status ───────────────────── */

function status() {
  const report = packSummary(DIR, MANIFEST);
  console.log(`\nSeas AI local pack — ${report.dir}`);
  console.log(`${'component'.padEnd(40)}${'size'.padStart(10)}   state`);
  console.log('-'.repeat(68));
  for (const row of report.rows) {
    console.log(`${row.name.slice(0, 39).padEnd(40)}${GB(row.bytes).padStart(10)}   ${row.state}`);
  }
  console.log('-'.repeat(68));
  console.log(`${'total'.padEnd(40)}${GB(report.total).padStart(10)}   ${GB(report.installed)} installed`);
  console.log(
    report.complete
      ? '\nPack complete — the offline brain and voice are ready.'
      : '\nThe app downloads the rest by itself on first start (npm start), or run npm run local:setup.'
  );
  return 0;
}

/* ───────────────────── entry ───────────────────── */

try {
  if (!has('--install')) {
    process.exit(status());
  }

  if (hasModel(DIR) && !has('--force')) {
    console.log(`\nThe offline brain is already installed in ${DIR} — nothing to download.`);
    console.log('To download everything again: node scripts/local-ai-setup.mjs --install --force');
    process.exit(0);
  }

  let total = 0;
  await installPack({
    dir: DIR,
    manifestPath: MANIFEST,
    only,
    all: has('--all'),
    force: has('--force'),
    onLog: (line) => console.log(line),
    onProgress: progress,
  });

  const report = packSummary(DIR, MANIFEST);
  total = report.installed;
  console.log(`\nDone. ${GB(total)} installed.`);
  console.log('Next: npm start — the offline brain starts with the app, no command needed.\n');
  process.exit(0);
} catch (err) {
  console.error(`\n✘ ${err?.message || err}`);
  console.error('  Run it again to resume: npm run local:setup (the .part file continues where it stopped)');
  process.exit(1);
}
