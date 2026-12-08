#!/usr/bin/env node
/* ══════════════════════════════════════════════
   setup.mjs — npm run setup
   One step for a fresh clone: install the dependencies and open the app.
   The app then downloads the offline brain by itself and starts it, so there
   is no second command for the model.

     npm run setup      dependencies + open the app
     npm run local:setup   only download the pack (terminal progress)
   ══════════════════════════════════════════════ */

import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

/* Node 20+ ships a global fetch and the app assumes it. */
const major = Number(process.versions.node.split('.')[0]);
if (major < 20) {
  console.error(`\n✘ Node ${process.versions.node} is too old — install Node 20 or newer from https://nodejs.org\n`);
  process.exit(1);
}

if (!existsSync(join(root, 'node_modules'))) {
  console.log('\nInstalling dependencies (Electron, about 1-2 minutes)…\n');
  const install = spawnSync(npm, ['install', '--no-audit', '--no-fund'], { cwd: root, stdio: 'inherit' });
  if (install.status !== 0) {
    console.error('\n✘ npm install failed — check the connection and run npm run setup again.\n');
    process.exit(install.status || 1);
  }
} else {
  console.log('\nDependencies already installed.\n');
}

console.log('Starting Seas AI — the offline brain downloads by itself on first open.');
console.log('No command and no API key: the window keeps you posted and starts the model.\n');

const start = spawnSync(npm, ['start'], { cwd: root, stdio: 'inherit' });
process.exit(start.status || 0);
