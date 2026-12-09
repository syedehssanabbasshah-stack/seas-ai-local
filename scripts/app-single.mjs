#!/usr/bin/env node
/**
 * Builds the WHOLE Seas AI product as ONE deployable file.
 *
 *   index.html + assets/** + appfiles/** + sw.js   (the AI app, from dist-web)
 * + _worker.js                                     (the AI brain / APIs)
 * + portal/*.html + portal/assets/*                (the access portal)
 * + portal/_worker.js                              (portal APIs, SSO, admin)
 *        ↓
 *   dist-app-single/_worker.js
 *   dist-cloudflare/Seas-AI-One-File-<version>.zip  (only _worker.js inside)
 *
 * Nothing else has to be uploaded and no variable has to be set:
 *   · every website file is inside the file (gzip + base64, decoded on demand)
 *   · the portal lives on the same origin, so PORTAL_URL is not needed
 *   · the portal database is a KV namespace; bind any of PORTAL / KV / SEAS_KV
 *     and it is picked up automatically (without one the file says exactly
 *     what to click, instead of silently failing).
 */
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = process.cwd();
const webDir = join(root, 'dist-web');
const portalDir = join(root, 'portal');
const outDir = join(root, 'dist-app-single');
const zipDir = join(root, 'dist-cloudflare');

const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));

const must = (cond, msg) => {
  if (!cond) {
    console.error(`app single: ${msg}`);
    process.exit(1);
  }
};

/* ── 1. fresh website build, then collect every file it serves ─────────────
   web-build.mjs calls this script again to complete the same folder, so a
   second nested build is skipped with SEAS_SKIP_WEB. */
if (process.env.SEAS_SKIP_WEB !== '1') {
  execFileSync(process.execPath, [join(root, 'scripts', 'web-build.mjs')], { stdio: 'inherit' });
}

const skip = new Set(['_worker.js', '_headers', '_redirects']);

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else out.push(full);
  }
  return out;
}

const assets = [];
for (const file of await walk(webDir)) {
  const rel = relative(webDir, file).split(sep).join('/');
  if (skip.has(rel)) continue;
  assets.push({ path: `/${rel}`, data: await readFile(file) });
}
must(assets.some((a) => a.path === '/index.html'), 'dist-web/index.html is missing');

/* ── 2. the portal pages, with their CSS and JS inlined ──────────────────── */
const readPortal = (rel) => readFile(join(portalDir, rel), 'utf8');
const pCss = await readPortal('assets/portal.css');
const pJs = await readPortal('assets/portal.js');
const iJs = await readPortal('assets/i18n.js');
const aJs = await readPortal('admin/admin.js');

/** One portal page: inlined styles/scripts, and its home link points at /portal. */
function inline(html, js = '') {
  return html
    .replace(/<link rel="stylesheet" href="[^"]*portal\.css" \/>/, () => `<style>\n${pCss}\n</style>`)
    .replace(/<script src="[^"]*i18n\.js"><\/script>/, () => `<script>\n${iJs}\n</script>`)
    .replace(/<script src="[^"]*portal\.js"><\/script>/, () => `<script>\n${pJs}\n</script>`)
    .replace(/<script src="[^"]*admin\.js"><\/script>/, () => `<script>\n${js}\n</script>`)
    .replace(/href="\/#support"/g, 'href="/portal#support"')
    .replace(/href="\/"/g, 'href="/portal"');
}

const portalPages = {
  '/portal': inline(await readPortal('index.html')),
  '/access': inline(await readPortal('access.html')),
  '/dashboard': inline(await readPortal('dashboard.html')),
  '/panel-9f4c': inline(await readPortal('admin/index.html'), aJs),
};

for (const [name, html] of Object.entries(portalPages)) {
  must(!/portal\.(css|js)|admin\.js|i18n\.js/.test(html), `could not inline the assets of the ${name} page`);
}

/* ── 3. the portal API, reused from the portal worker ────────────────────── */
const portalWorker = await readPortal('_worker.js');
const marker = '\nexport default {';
const cut = portalWorker.indexOf(marker);
must(cut > 0, 'portal/_worker.js has no default export to reuse');

// Same origin: the handoff link must come back to THIS worker, not to the old
// seas-ai-agent.pages.dev domain.
const portalApi = portalWorker
  .slice(0, cut)
  .trimEnd()
  .split('\n')
  .map((line) =>
    line.includes('return String(cfg.aiUrl || env.AI_URL || FALLBACK_AI)')
      ? line.replace('FALLBACK_AI)', 'SELF_ORIGIN || FALLBACK_AI)')
      : line,
  )
  .join('\n');
must(portalApi.includes('SELF_ORIGIN || FALLBACK_AI'), 'portal aiUrl fallback was not patched');

/* ── 4. the AI app worker, made self-contained ───────────────────────────── */
let aiSource = await readFile(join(root, '_worker.js'), 'utf8');
const patch = (from, to) => {
  must(aiSource.includes(from), `_worker.js patch target not found: ${from.slice(0, 60)}`);
  aiSource = aiSource.split(from).join(to);
};

// The portal is on this same origin now, so no PORTAL_URL variable is needed.
patch("String(env.PORTAL_URL || '')", "String(env.PORTAL_URL || SELF_ORIGIN || '')");
// Static files come from inside this file instead of an assets binding.
patch(
  "if (!p.startsWith('/api/')) return env.ASSETS.fetch(req)",
  "if (!p.startsWith('/api/')) return await serveStatic(req)",
);
patch(
  "const r = await env.ASSETS.fetch(new Request(origin + path, { redirect: 'follow' }))",
  "const r = await serveStatic(new Request(origin + path))",
);
// The PC-app zip must not fail when an optional icon is absent.
patch("if (!r.ok) throw new Error('missing ' + path);", 'if (!r.ok) return null;');
patch("let d = await get(path); if (n.endsWith('.bat'))", "let d = await get(path); if (!d) continue; if (n.endsWith('.bat'))");

// Member sessions are checked in this same file (one KV read) instead of a
// round trip to another worker, so a suspension takes effect immediately.
const pmStart = aiSource.indexOf('async function portalMember(req, env) {');
const pmEnd = aiSource.indexOf('async function currentUser(req, env)');
must(pmStart > 0 && pmEnd > pmStart, 'portalMember() was not found in _worker.js');
aiSource =
  aiSource.slice(0, pmStart) +
  `async function portalMember(req, env) {
  const token = cookieVal(req, 'seasa')
  if (!token) return null
  try { return await PORTAL.verify(token, env) } catch { return null }
}

` +
  aiSource.slice(pmEnd);

// The one-time ticket is traded for a session inside THIS worker. A fetch() to
// its own origin was the reason a correct sign-in still ended on
// "Portal se tasdeeq nahi hui": the round trip could come back as a redirect or
// a 403 and the page had no error to show. A KV read cannot fail that way.
const plStart = aiSource.indexOf('async function portalLogin(req, env, u) {');
const plEnd = aiSource.indexOf('async function siteConfig(req, env) {');
must(plStart > 0 && plEnd > plStart, 'portalLogin() / siteConfig() were not found in _worker.js');
aiSource =
  aiSource.slice(0, plStart) +
  `async function portalLogin(req, env, u) {
  const ticket = String(u.searchParams.get('t') || '')
  if (!ticket) return gatePage('Link adhoora ya expire ho gaya. Access portal par sign in karein.')
  try {
    const j = await PORTAL.consume(ticket, env)
    if (!j || !j.token) return gatePage(String((j && j.error) || 'Portal se tasdeeq nahi hui. Dobara sign in karein.'))
    PM.clear()
    return new Response(null, { status: 302, headers: { location: '/', 'set-cookie': 'seasa=' + encodeURIComponent(j.token) + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000', 'cache-control': 'no-store' } })
  } catch (e) {
    return gatePage('Sign-in mukammal nahi ho saka: ' + String((e && e.message) || e).slice(0, 140))
  }
}

async function portalLogout(req, env) {
  const token = cookieVal(req, 'seasa')
  if (token) {
    try { await PORTAL.logout(token, env) } catch {}
    PM.delete(token)
  }
  return new Response(null, { status: 204, headers: { 'set-cookie': 'seasa=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0', 'cache-control': 'no-store' } })
}

` +
  aiSource.slice(plEnd);

const exportAt = aiSource.lastIndexOf('export default {');
must(exportAt > 0, '_worker.js has no default export');
aiSource = aiSource.slice(0, exportAt) + 'const AI_APP = {' + aiSource.slice(exportAt + 'export default {'.length);
must(!aiSource.includes('env.ASSETS'), 'env.ASSETS is still used');

/* ── 5. writing helpers ──────────────────────────────────────────────────── */
const tpl = (text) =>
  '`' + text.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') + '`';

const assetMap = assets
  .map((a) => `  ${JSON.stringify(a.path)}: '${gzipSync(a.data, { level: 9 }).toString('base64')}',`)
  .join('\n');

const banner = `/**
 * Seas AI — ONE FILE build (v${pkg.version})
 *
 * Everything is inside this single file:
 *   · the Seas AI app (index.html, every asset/js module, CSS, manifest, service worker)
 *   · the access portal (landing page, sign up / sign in, dashboard, owner console at /panel-9f4c/)
 *   · every /api/* endpoint of both: the AI brain, tools, site config, portal accounts,
 *     the one-time ticket handoff and the owner's admin APIs
 *
 * Deployment: upload this one file (Workers: paste into the editor; Pages: direct
 * upload of this file as _worker.js). No PORTAL_URL, no assets folder, no build step.
 *
 * One sign-in form does both jobs: a member signs in and — once the owner approves
 * the account — is taken straight into the AI app; the owner's own credentials open
 * the hidden console. Without an approved member session the AI endpoints refuse.
 *
 * Koi extra variable set karna zaroori nahi. Sirf member accounts ke liye ek KV
 * namespace bind karein (binding name: PORTAL) — poori guide: DEPLOY-GUIDE.md.
 */`;

const staticServer = `
/* ------------------------------------------------------------------ *
 * The website itself: every file is stored gzipped inside this file
 * and decoded once per isolate, so there is no assets folder at all.
 * ------------------------------------------------------------------ */
const MIME = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8',
  webmanifest: 'application/manifest+json',
  svg: 'image/svg+xml',
  png: 'image/png',
  ico: 'image/x-icon',
  txt: 'text/plain; charset=utf-8',
  bat: 'text/plain; charset=utf-8',
  sh: 'text/plain; charset=utf-8',
};

/** Old links and the icons the PC-app zip asks for. */
const ASSET_ALIAS = {
  '/favicon.ico': '/assets/favicon.svg',
  '/icon-192.png': '/assets/favicon.svg',
  '/icon-512.png': '/assets/favicon.svg',
  '/apple-touch-icon.png': '/assets/favicon.svg',
  '/appfiles/seas.ico': '/assets/favicon.svg',
  '/admin-9f4c': '/admin-9f4c/index.html',
  '/admin-9f4c/': '/admin-9f4c/index.html',
};

const ASSET_CACHE = new Map();

async function gunzip(base64) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  if (typeof DecompressionStream === 'undefined') return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function assetBytes(path) {
  if (ASSET_CACHE.has(path)) return ASSET_CACHE.get(path);
  const packed = ASSET_GZ[path];
  if (!packed) return null;
  const bytes = await gunzip(packed);
  if (ASSET_CACHE.size > 120) ASSET_CACHE.clear();
  ASSET_CACHE.set(path, bytes);
  return bytes;
}

const NOT_FOUND_HTML = \`<!doctype html><meta charset="utf-8"><title>Page not found · Seas AI</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#05070c;color:#e6edf7;font-family:system-ui,-apple-system,Segoe UI,sans-serif;text-align:center;padding:24px">
<div><h2 style="margin:0 0 10px;font-size:20px">Yeh page mojood nahi</h2>
<p style="margin:0 auto 18px;max-width:420px;color:#9aa7bd;font-size:14px;line-height:1.65">Link purana ho sakta hai.</p>
<a href="/" style="color:#6ee7ff;text-decoration:none">Seas AI</a> · <a href="/access?mode=signin" style="color:#6ee7ff;text-decoration:none">Sign in</a></div></body>\`;

async function serveStatic(request) {
  let path = decodeURIComponent(new URL(request.url).pathname);
  if (ASSET_ALIAS[path]) path = ASSET_ALIAS[path];
  if (!path || path === '/') path = '/index.html';
  if (!ASSET_GZ[path] && ASSET_GZ[path + '/index.html']) path += '/index.html';

  let bytes = await assetBytes(path);
  if (!bytes && !/\\.[a-z0-9]{1,8}$/i.test(path)) {
    path = '/index.html'; // the app is a single page: unknown routes open it
    bytes = await assetBytes(path);
  }
  if (!bytes) {
    return new Response(NOT_FOUND_HTML, {
      status: 404,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
    });
  }

  const ext = (path.slice(path.lastIndexOf('.') + 1) || '').toLowerCase();
  const headers = new Headers({
    'content-type': MIME[ext] || 'application/octet-stream',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'x-frame-options': 'SAMEORIGIN',
  });
  // Nothing may stay stale in a browser: an old cached module kept showing the
  // old gate long after a new upload, so scripts/styles always revalidate.
  const revalidate = ext === 'html' || path === '/sw.js' || path.startsWith('/assets/');
  headers.set('cache-control', path === '/version.json' ? 'no-store' : revalidate ? 'public, max-age=0, must-revalidate' : 'public, max-age=3600');
  if (path.startsWith('/admin-9f4c/')) {
    headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
    headers.set('cache-control', 'no-store');
    headers.set('x-frame-options', 'DENY');
  }
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers });
  return new Response(bytes, { status: 200, headers });
}
`;

const router = `
/* ------------------------------------------------------------------ *
 * Router: portal pages first, then the portal APIs, then the AI app.
 * ------------------------------------------------------------------ */
const PORTAL_API = new Set([
  '/api/config',
  '/api/files',
  '/api/quote',
  '/api/signup',
  '/api/signin',
  '/api/signout',
  '/api/auth/providers',
  '/api/auth/email/start',
  '/api/auth/email/verify',
  '/api/auth/google',
  '/api/auth/google/access',
  '/api/auth/password',
  '/api/me',
  '/api/sso/ticket',
  '/api/sso/start',
  '/api/sso/consume',
  '/api/sso/verify',
  '/api/sso/logout',
  '/api/admin/login',
  '/api/admin/logout',
  '/api/admin/session',
]);

const STORE_NAMES = ['PORTAL', 'KV', 'SEAS_KV', 'SEAS'];

/** The member database: any KV namespace bound under one of these names. */
function withStore(env) {
  if (!env || env.PORTAL) return env;
  for (const name of STORE_NAMES) {
    if (env[name]) {
      try {
        return { ...env, PORTAL: env[name] };
      } catch {
        return env;
      }
    }
  }
  return env;
}

function setupPage() {
  const step = 'margin:0 0 8px;color:#9aa7bd;font-size:13.5px;line-height:1.7';
  return new Response(\`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Ek aakhri step · Seas AI</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#05070c;color:#e9f0fc;font-family:system-ui,-apple-system,Segoe UI,sans-serif;padding:24px">
<div style="max-width:520px;border:1px solid #1c2433;border-radius:18px;padding:28px;background:linear-gradient(180deg,#0d121c,#080b12)">
<p style="margin:0 0 6px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#67e8f9">Seas AI · ek aakhri step</p>
<h1 style="margin:0 0 12px;font-size:21px;color:#fff">Members ke liye ek KV namespace chahiye</h1>
<p style="\${step}">Code deploy ho gaya hai aur portal chal raha hai. Sirf accounts save karne ke liye Cloudflare par ek KV namespace bind karein (ek dafa ka kaam):</p>
<p style="\${step}"><b>1.</b> CMD / PowerShell mein: <code style="color:#f3dfa2">npx wrangler kv namespace create seas-portal</code></p>
<p style="\${step}"><b>2.</b> Jo <code>id</code> mile usay <code>wrangler.toml</code> ke <code>[[kv_namespaces]]</code> block mein <code>binding = "PORTAL"</code> ke sath rakhein.</p>
<p style="\${step}"><b>3.</b> Dobara <code style="color:#f3dfa2">npx wrangler deploy</code> — bas.</p>
<p style="\${step}">Dashboard se karna ho to: Storage &amp; Databases → KV → Create namespace, phir Worker → Settings → Bindings → KV namespace → naam <code>PORTAL</code>.</p>
<p style="margin:18px 0 0"><a href="/" style="color:#6ee7ff;text-decoration:none">← Seas AI</a></p>
</div></body></html>\`, {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    SELF_ORIGIN = url.origin;
    const p = url.pathname;
    const path = p.length > 1 ? p.replace(/\\/+$/, '') : '/';
    const store = withStore(env);

    if (path === '/robots.txt') {
      return new Response('User-agent: *\\nDisallow: /panel-9f4c\\nDisallow: /admin-9f4c\\nDisallow: /api/\\nAllow: /\\n', {
        headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-cache' },
      });
    }

    // The portal pages of this same file.
    const portalHtml = PORTAL.PAGE_MAP[path];
    if (portalHtml) {
      if (!store.PORTAL) return setupPage();
      return PORTAL.portalPage(portalHtml, path, request);
    }

    // The portal APIs (accounts, SSO, owner console) and owner uploads.
    if (PORTAL_API.has(path) || path.startsWith('/api/admin/')) {
      try {
        return await PORTAL.handleApi(request, store, url);
      } catch (err) {
        return new Response(JSON.stringify({ ok: false, error: 'Server error. Thori der baad try karein.', detail: String(err).slice(0, 160) }), {
          status: 500,
          headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
        });
      }
    }

    // Owner-uploaded downloads live in the same KV namespace.
    if (path.startsWith('/download/')) {
      return PORTAL.handleDownload(request, store, url);
    }

    // Everything else is the AI app (its own router + the inlined website files).
    // A visitor who is not signed in sees the website, not the app shell.
    if ((path === '/' || path === '/index.html') && !/(?:^|;) *seasa=/.test(request.headers.get('cookie') || '')) {
      return PORTAL.portalPage(PORTAL.PAGE_MAP['/portal'], '/portal', request);
    }

    return AI_APP.fetch(request, env, ctx);
  },
};
`;

const portalGlue = `
/* ------------------------------------------------------------------ *
 * Access portal pages (same origin as the app, served from this file)
 * ------------------------------------------------------------------ */
const PORTAL_PAGES = {
  '/portal': PORTAL_HOME,
  '/portal/index.html': PORTAL_HOME,
  '/access': PORTAL_ACCESS,
  '/access.html': PORTAL_ACCESS,
  '/dashboard': PORTAL_DASHBOARD,
  '/dashboard.html': PORTAL_DASHBOARD,
  [ADMIN_PATH]: PORTAL_CONSOLE,
  [ADMIN_PATH + '/']: PORTAL_CONSOLE,
  [ADMIN_PATH + '/index.html']: PORTAL_CONSOLE,
};

function portalPage(html, path, request) {
  const isAdmin = path === ADMIN_PATH || path.startsWith(ADMIN_PATH + '/');
  const headers = {
    'content-type': 'text/html; charset=utf-8',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'x-frame-options': isAdmin ? 'DENY' : 'SAMEORIGIN',
    'cache-control': isAdmin ? 'no-store' : 'no-cache',
  };
  if (isAdmin) headers['x-robots-tag'] = 'noindex, nofollow, noarchive';
  return request.method === 'HEAD' ? new Response(null, { headers }) : new Response(html, { headers });
}

/** /download/<id> for a file the owner uploaded and published. */
async function downloadFile(request, env, url) {
  return handleDownload(request, withStore(env), url);
}
`;

const singleFile = `${banner}

let SELF_ORIGIN = '';

/* ================================================================== *
 * 1. The Seas AI app — its own worker, unchanged, plus a notice that
 *    the portal is on this origin.
 * ================================================================== */
${aiSource}

/* ================================================================== *
 * 2. The access portal — APIs, SSO and the owner console backend.
 * ================================================================== */
const PORTAL = (() => {
${portalApi}

const PORTAL_HOME = ${tpl(portalPages['/portal'])};

const PORTAL_ACCESS = ${tpl(portalPages['/access'])};

const PORTAL_DASHBOARD = ${tpl(portalPages['/dashboard'])};

const PORTAL_CONSOLE = ${tpl(portalPages['/panel-9f4c'])};

${portalGlue}

/** Device token from the AI app -> the member it belongs to (or null). */
async function verify(token, env) {
  const user = await sessionUser(withStore(env), token);
  if (!user || user.status !== 'active') return null;
  return publicUser(user);
}

/** A one-time handoff ticket -> a device token, without leaving this worker. */
async function consume(ticket, env) {
  const store = withStore(env);
  if (!store.PORTAL) return { error: 'Storage connect nahi hai (KV binding PORTAL).' };
  const key = 't:' + String(ticket || '');
  const raw = await store.PORTAL.get(key, 'json');
  if (!raw) return { error: 'Yeh link expire ho gaya — portal se dobara sign in karein.' };
  await store.PORTAL.delete(key);
  const user = await store.PORTAL.get(emailKey(raw.email), 'json');
  if (!user || user.status !== 'active') return { error: 'Yeh account approved nahi hai.' };
  const token = newToken();
  await store.PORTAL.put(
    's:' + token,
    JSON.stringify({ kind: 'user', email: user.email, id: user.id, device: 'ai' }),
    { expirationTtl: DEVICE_TTL },
  );
  return { token, member: publicUser(user) };
}

/** End a device session (the same KV key /api/sso/logout would delete). */
async function logout(token, env) {
  const store = withStore(env);
  if (store.PORTAL && token) await store.PORTAL.delete('s:' + token);
}

return { handleApi, PAGE_MAP: PORTAL_PAGES, portalPage, ADMIN_PATH, verify, consume, logout, handleDownload };
})();

/* ================================================================== *
 * 3. Every website file, gzipped inside this file.
 * ================================================================== */
const ASSET_GZ = {
${assetMap}
};
${staticServer}
/* ================================================================== *
 * 4. One entry point for everything.
 * ================================================================== */
${router}`;

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, '_worker.js'), singleFile);

/* The Pages folder itself becomes complete: the sign-in portal and its APIs
   live in this same worker, so uploading dist-web (or its zip) gives a site
   where /access and /api/signin really answer instead of the app page. */
await writeFile(join(webDir, '_worker.js'), singleFile);

await mkdir(zipDir, { recursive: true });
const zipPath = join(zipDir, `Seas-AI-One-File-${pkg.version}.zip`);
execFileSync('python3', [
  '-c',
  `
import sys, zipfile
root, out = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    z.write(root + '/_worker.js', '_worker.js')
`,
  outDir,
  zipPath,
]);

const inlineSize = (await stat(join(outDir, '_worker.js'))).size;
const zipSize = (await stat(zipPath)).size;
console.log(
  `app single → dist-app-single/_worker.js (${Math.round(inlineSize / 1024)} KB, ${assets.length} files inside) · ` +
    `dist-cloudflare/Seas-AI-One-File-${pkg.version}.zip (${Math.round(zipSize / 1024)} KB)`,
);
