#!/usr/bin/env node
/**
 * Builds the COMPLETE upload folder for Cloudflare — every file, not just one.
 *
 *   dist-upload/                     ← drag THIS folder's contents into Cloudflare
 *     index.html                     ← the app opens at "/" (root level, no wrapper folder)
 *     _worker.js                     ← the self-contained worker (site + portal + APIs)
 *     assets/  appfiles/  admin-9f4c/  sw.js  manifest.webmanifest  version.json
 *     _headers  _redirects
 *
 *   dist-cloudflare/Seas-AI-Full-<version>.zip   ← same files, at the ZIP ROOT
 *   dist-cloudflare/Seas-AI-One-File-<version>.zip
 *
 * Why the root level matters: Cloudflare serves a static upload by path. A zip
 * whose files sit inside a wrapper folder (dist-web/index.html) answers / with an
 * empty 404 — "This page can't be found / HTTP ERROR 404" — because there is no
 * index.html at the root of the uploaded directory. The zip here has index.html
 * and _worker.js directly at its root.
 *
 * _worker.js is the self-contained build, so it also answers / itself. Even if the
 * assets are missing or the binding is wrong, the site still opens instead of 404.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const web = join(root, 'dist-web');
const single = join(root, 'dist-app-single', '_worker.js');
const out = join(root, 'dist-upload');
const zipDir = join(root, 'dist-cloudflare');

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const must = (cond, msg) => {
  if (!cond) {
    console.error(`full upload: ${msg}`);
    process.exit(1);
  }
};

/* 1. fresh website build + the self-contained worker */
execFileSync(process.execPath, [join(root, 'scripts', 'app-single.mjs')], { stdio: 'inherit' });
must(existsSync(join(web, 'index.html')), 'dist-web/index.html is missing');
must(existsSync(single), 'dist-app-single/_worker.js is missing');

/* 2. the complete folder */
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(web, out, { recursive: true });
cpSync(single, join(out, '_worker.js'));
// Deploy kit: worker config + CMD/PowerShell one-click scripts + guide.
for (const name of ['wrangler.toml', 'DEPLOY-GUIDE.md', 'deploy.cmd', 'deploy.ps1']) {
  cpSync(join(root, 'deploy', name), join(out, name));
}
// The worker serves the portal pages from inside itself; keep the folder free of
// duplicated copies of them, but everything the browser needs is present.

must(existsSync(join(out, 'index.html')), 'dist-upload/index.html is missing');

/* 3. zip with the files at the ROOT (index.html first) */
mkdirSync(zipDir, { recursive: true });
const zipPath = join(zipDir, `Seas-AI-Full-${pkg.version}.zip`);

function walk(dir, base = dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full, base));
    else files.push(relative(base, full).split('\\').join('/'));
  }
  return files;
}
const files = walk(out);
// index.html and _worker.js go first so they are the most visible entries.
const order = (n) => (n === 'index.html' ? 0 : n === '_worker.js' ? 1 : 2);
const ordered = [...files].sort((a, b) => order(a) - order(b));

writeFileSync(
  join(out, '.upload-manifest.txt'),
  [
    `Seas AI ${pkg.version} — full upload folder`,
    '',
    'Cloudflare Pages (git-free): Workers & Pages → Create → Pages → Upload assets,',
    'then drag the CONTENTS of this folder (index.html, _worker.js, assets, ...).',
    'Do not drag a wrapper folder: index.html and _worker.js must sit at the root.',
    '',
    'Cloudflare Worker (workers.dev): Workers & Pages → your worker → Edit code,',
    'replace everything with _worker.js and Deploy.',
    '',
    'Members database: npx wrangler kv namespace create seas-portal, then put the id',
    'in wrangler.toml under [[kv_namespaces]] binding = "PORTAL".',
    '',
    'CMD / PowerShell deploy: run deploy.cmd or deploy.ps1 (full steps: DEPLOY-GUIDE.md).',
    '',
    'Check after deploying: open  /api/site-config  — JSON aaye to worker chal raha hai.',
    'Agar app par "PORTAL_URL" ya "server jawab nahi de raha" likha aaye to is ka matlab',
    '_worker.js code deploy nahi hua (sirf files upload hui hain). Tab: Workers & Pages →',
    'your worker → Edit code → Ctrl+A → paste _worker.js → Deploy.',
    ...ordered.filter((n) => n !== '.upload-manifest.txt').map((n) => `  ${n}`),
    '',
  ].join('\n'),
);

execFileSync('python3', [
  '-c',
  `
import sys, zipfile, os
root, out, names = sys.argv[1], sys.argv[2], sys.argv[3].split('\\n')
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for name in names:
        if name:
            z.write(os.path.join(root, name), name)
`,
  out,
  zipPath,
  [...ordered, '.upload-manifest.txt'].join('\n'),
]);

const kb = (n) => `${Math.round(statSync(n).size / 1024)} KB`;
console.log(
  `full upload → dist-upload (${files.length + 1} files, index.html + _worker.js at root, _worker.js ${kb(join(out, '_worker.js'))}) · ` +
    `dist-cloudflare/Seas-AI-Full-${pkg.version}.zip (${kb(zipPath)})`,
);
