#!/usr/bin/env node
/**
 * Builds the Seas AI Access Portal into dist-portal/ for Cloudflare Pages.
 *
 * The public pages live in portal/, the owner console in portal/admin/.
 * The console is published under an unlisted path so nothing links to it:
 *   portal/admin/  ->  dist-portal/panel-9f4c/
 */
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const root = process.cwd();
const src = join(root, 'portal');
const out = join(root, 'dist-portal');
const ADMIN_PATH = 'panel-9f4c';

const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const build = createHash('sha1').update(`${Date.now()}`).digest('hex').slice(0, 8);
const stamp = `${pkg.version}-${build}`;

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

// public site (everything except admin/)
await cp(src, out, {
  recursive: true,
  filter: (path) => {
    const rel = path.slice(src.length + 1);
    if (!rel) return true;
    if (rel === 'admin' || rel.startsWith(`admin${path.includes('\\') ? '\\' : '/'}`)) return false;
    if (rel.endsWith('wrangler.toml')) return false;
    return true;
  },
});

// owner console behind an unlisted path
await cp(join(src, 'admin'), join(out, ADMIN_PATH), { recursive: true });

// build metadata
await writeFile(
  join(out, 'version.json'),
  JSON.stringify({ app: 'Seas AI Portal', version: pkg.version, build: stamp, admin: `/${ADMIN_PATH}/` }, null, 2) + '\n',
);

// local wrangler config (dev only; not uploaded)
await writeFile(
  join(out, 'wrangler.toml'),
  `name = "seas-ai-portal"
main = "_worker.js"
compatibility_date = "2026-05-01"

[assets]
directory = "."
binding = "ASSETS"

[[kv_namespaces]]
binding = "PORTAL"
id = "seas-ai-portal-local"
`,
);

const required = [
  'index.html',
  'access.html',
  'dashboard.html',
  'assets/portal.css',
  'assets/portal.js',
  'assets/i18n.js',
  '_worker.js',
  `${ADMIN_PATH}/index.html`,
  `${ADMIN_PATH}/admin.js`,
];
const missing = required.filter((file) => !existsSync(join(out, file)));
if (missing.length) {
  console.error(`portal build: missing ${missing.join(', ')}`);
  process.exit(1);
}

console.log(`portal build → dist-portal  (build ${stamp}, console /${ADMIN_PATH}/)`);
