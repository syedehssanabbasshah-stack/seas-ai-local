#!/usr/bin/env node
/**
 * Builds the Seas AI Access Portal as ONE deployable file.
 *
 *   portal/*.html + portal/assets/*  +  portal/_worker.js
 *      ->  dist-portal-single/_worker.js
 *      ->  dist-cloudflare/Seas-AI-Portal-Single-<version>.zip  (only _worker.js inside)
 *
 * The single file serves every page itself (HTML, CSS and JS are inlined), so
 * Cloudflare Pages only needs that one file — no assets folder, no wrangler.toml.
 */
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = process.cwd();
const srcDir = join(root, 'portal');
const outDir = join(root, 'dist-portal-single');
const zipDir = join(root, 'dist-cloudflare');

const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const read = (rel) => readFile(join(srcDir, rel), 'utf8');

const css = await read('assets/portal.css');
const portalJs = await read('assets/portal.js');
const adminJs = await read('admin/admin.js');

/** Inline the shared stylesheet and the page scripts into a page. */
function inline(html, js = '') {
  const out = html
    .replace(/<link rel="stylesheet" href="[^"]*portal\.css" \/>/, () => `<style>\n${css}\n</style>`)
    .replace(/<script src="[^"]*portal\.js"><\/script>/, () => `<script>\n${portalJs}\n</script>`)
    .replace(/<script src="[^"]*admin\.js"><\/script>/, () => `<script>\n${js}\n</script>`);
  return out;
}

const home = inline(await read('index.html'));
const access = inline(await read('access.html'));
const dashboard = inline(await read('dashboard.html'));
const consolePage = inline(await read('admin/index.html'), adminJs);

for (const [name, html] of [
  ['index.html', home],
  ['access.html', access],
  ['dashboard.html', dashboard],
  ['admin/index.html', consolePage],
]) {
  if (/portal\.(css|js)|admin\.js/.test(html)) {
    console.error(`portal single: could not inline the assets of ${name}`);
    process.exit(1);
  }
}

const tpl = (text) => '`' + text.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') + '`';

const workerSource = await read('_worker.js');
const marker = '\nexport default {';
const cut = workerSource.indexOf(marker);
if (cut < 0) {
  console.error('portal single: portal/_worker.js has no default export to reuse');
  process.exit(1);
}
const apiSource = workerSource.slice(0, cut).trimEnd();

const banner = `/**
 * Seas AI Access Portal — SINGLE FILE build (v${pkg.version})
 *
 * Upload this one file to Cloudflare Pages (direct upload) and it serves the
 * complete portal: landing page, sign up / sign in, member dashboard, the
 * hidden owner console at ${'/panel-9f4c/'}, plus every /api/* endpoint
 * (including the one-time ticket handoff to the Seas AI app).
 *
 * One sign-in form: members land in the AI app after the owner approves them,
 * the owner's own credentials open the console, and nothing reaches the AI app
 * without an approved member session.
 *
 * Required on the Pages project:  KV namespace bound as PORTAL
 * Optional secrets/vars:          RESEND_API_KEY, MAIL_FROM, OWNER_EMAIL, AI_URL
 */`;

const notFound = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Page not found · Seas AI Access</title>
<meta name="robots" content="noindex" />
<style>
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#05070c;color:#e9f0fc;
    font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:24px}
  .box{max-width:420px;text-align:center;border:1px solid #1c2433;border-radius:18px;
    padding:30px;background:linear-gradient(180deg,#0d121c,#080b12)}
  h1{font-size:22px;margin:0 0 8px}
  p{color:#8b99b1;font-size:13.5px;margin:0 0 18px}
  a{display:inline-block;margin:4px;padding:9px 16px;border-radius:10px;border:1px solid #1c2433;
    color:#e9f0fc;text-decoration:none;font-size:13px}
  a.main{background:linear-gradient(135deg,#6f7dff,#49c6ef 70%,#43e3a4);color:#04070d;border-color:transparent;font-weight:600}
</style>
</head>
<body>
  <div class="box">
    <h1>Yeh page mojood nahi</h1>
    <p>Link purana ho sakta hai. Portal home ya sign in se dobara shuru karein.</p>
    <a class="main" href="/">Portal home</a>
    <a href="/access?mode=signin">Sign in</a>
  </div>
</body>
</html>
`;

const tail = `
/* ------------------------------------------------------------------ *
 * Pages, inlined into this file (no assets folder is needed)
 * ------------------------------------------------------------------ */
const HOME_PAGE = ${tpl(home)};

const ACCESS_PAGE = ${tpl(access)};

const DASHBOARD_PAGE = ${tpl(dashboard)};

const CONSOLE_PAGE = ${tpl(consolePage)};

const NOT_FOUND_PAGE = ${tpl(notFound)};

const PAGE_MAP = {
  '/': HOME_PAGE,
  '/index.html': HOME_PAGE,
  '/access': ACCESS_PAGE,
  '/access.html': ACCESS_PAGE,
  '/dashboard': DASHBOARD_PAGE,
  '/dashboard.html': DASHBOARD_PAGE,
  [ADMIN_PATH]: CONSOLE_PAGE,
  [ADMIN_PATH + '/']: CONSOLE_PAGE,
  [ADMIN_PATH + '/index.html']: CONSOLE_PAGE,
};

function pageHeaders(admin) {
  const headers = new Headers();
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('x-content-type-options', 'nosniff');
  headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  headers.set('x-frame-options', admin ? 'DENY' : 'SAMEORIGIN');
  headers.set('cache-control', admin ? 'no-store' : 'no-cache');
  if (admin) headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
  return headers;
}

const page = (html, admin = false) => new Response(html, { status: 200, headers: pageHeaders(admin) });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const raw = url.pathname;

    if (raw.startsWith('/api/')) {
      try {
        return await handleApi(request, env, url);
      } catch (err) {
        return fail('Server error. Thori der baad try karein.', 500, { detail: String(err).slice(0, 160) });
      }
    }

    if (raw === '/favicon.ico' || raw === '/robots.txt') {
      if (raw === '/robots.txt') {
        return new Response('User-agent: *\\nDisallow: /panel-9f4c\\nDisallow: /api/\\nAllow: /\\n', {
          headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-cache' },
        });
      }
      return new Response(null, { status: 204 });
    }

    const path = raw.length > 1 ? raw.replace(/\\/+$/, '') : '/';
    const html = PAGE_MAP[path];
    const admin = path === ADMIN_PATH || path.startsWith(ADMIN_PATH + '/');
    if (html) return request.method === 'HEAD' ? new Response(null, { headers: pageHeaders(admin) }) : page(html, admin);

    return request.method === 'HEAD'
      ? new Response(null, { status: 404, headers: pageHeaders(false) })
      : new Response(NOT_FOUND_PAGE, { status: 404, headers: pageHeaders(false) });
  },
};
`;

const singleFile = `${banner}\n\n${apiSource}\n${tail}`;

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, '_worker.js'), singleFile);

// Local-only dev config (never uploaded, never zipped).
await writeFile(
  join(outDir, 'wrangler.toml'),
  `name = "seas-ai-portal-single"
main = "_worker.js"
compatibility_date = "2026-05-01"

[[kv_namespaces]]
binding = "PORTAL"
id = "0123456789abcdef0123456789abcdef"
`,
);

await mkdir(zipDir, { recursive: true });
const zipPath = join(zipDir, `Seas-AI-Portal-Single-${pkg.version}.zip`);
execFileSync('python3', [
  '-c',
  `
import sys, zipfile
root, out = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    z.write(root + '/_worker.js', '_worker.js')
`,
  outDir,
  zipPath,
]);

const size = (await stat(zipPath)).size;
const inlineSize = (await stat(join(outDir, '_worker.js'))).size;
console.log(
  `portal single → dist-portal-single/_worker.js (${Math.round(inlineSize / 1024)} KB) · ` +
    `dist-cloudflare/Seas-AI-Portal-Single-${pkg.version}.zip (${Math.round(size / 1024)} KB)`,
);
