/* Collects the browser build into dist-web/ — the exact folder Cloudflare
   Pages should publish. Only the files the site needs end up there, so the
   Electron main process and the PC toolkit are never served by the website.

   dist-web/_worker.js is what turns the Pages project into an app with a brain:
   /api/brain (chat), /api/tool/tts (the character's voice), stt, news, search,
   image, youtube — the whole Cloudflare Worker that the desktop app talks to. */

import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist-web');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

const files = ['index.html', 'sw.js', '_worker.js', 'manifest.webmanifest'];
const folders = ['assets', 'appfiles'];
const deployFiles = [join('web', '_headers'), join('web', '_redirects')];

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

for (const file of files) {
  cpSync(join(root, file), join(out, file));
}

for (const folder of folders) {
  cpSync(join(root, folder), join(out, folder), { recursive: true });
}

/* The owner console lives at an unlisted path: nothing links to it, robots are
   told to stay out, and the worker only answers it for the owner's Google ID. */
cpSync(join(root, 'admin'), join(out, 'admin-9f4c'), { recursive: true });

for (const file of deployFiles) {
  cpSync(join(root, file), join(out, dirname(file) === 'web' ? file.replace(/^web\//, '') : file));
}

/* version.json drives the live update: the desktop app and the open site poll it
   and reload as soon as a new build is published. */
const build = `${pkg.version}-${Date.now().toString(36)}`;
writeFileSync(join(out, 'version.json'), JSON.stringify({ version: pkg.version, build }, null, 2));

/* The version label in the title bar is stamped from package.json here, so an
   old number can never ship again. */
const indexPath = join(out, 'index.html');
const page = readFileSync(indexPath, 'utf8');
const stamped = page.replace(/(<span class="ver" id="verLabel">)[^<]*(<\/span>)/, `$1v${pkg.version}$2`);
if (stamped !== page) writeFileSync(indexPath, stamped);

/* A site without the portal cannot be signed into: /access, /dashboard and
   /api/signin must answer beside the app. app-single.mjs merges the portal
   into the same worker, so the deployed folder, its zip and the desktop app
   all show one complete site. It calls this script again, so the round trip
   is cut with SEAS_SKIP_WEB. */
if (process.env.SEAS_SKIP_WEB !== '1') {
  execFileSync(process.execPath, [join(root, 'scripts', 'app-single.mjs')], {
    stdio: 'inherit',
    env: { ...process.env, SEAS_SKIP_WEB: '1' },
  });
}

const size = (file) => `${(statSync(join(out, file)).size / 1024).toFixed(1)} KB`;
console.log(`web build → dist-web  (index.html ${size('index.html')}, _worker.js ${size('_worker.js')}, build ${build})`);
