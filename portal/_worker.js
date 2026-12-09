/**
 * Seas AI Access Portal — Cloudflare Pages worker
 *
 * Routes
 *   GET  /api/config
 *   POST /api/signup            { name, email, password }
 *   POST /api/signin            { email, password }
 *   POST /api/signout
 *   GET  /api/me
 *   POST /api/sso/ticket         member → one-time handoff link for the AI app
 *   GET  /api/sso/start          member → redirect straight into the AI app
 *   POST /api/sso/consume        AI app: trade a one-time ticket for a member token
 *   POST /api/sso/verify         AI app: validate a member token
 *   POST /api/sso/logout         AI app: end that member session
 *   POST /api/admin/login       { username, password }
 *   GET  /api/admin/session
 *   GET  /api/admin/overview
 *   GET  /api/admin/members
 *   POST /api/admin/member      { email, action }
 *   GET  /api/admin/settings
 *   POST /api/admin/settings    { signupOpen, aiUrl }
 *   POST /api/admin/otp
 *   POST /api/admin/creds       { code, username, password }
 *
 * Bindings (Pages -> Settings -> Functions)
 *   KV namespace   PORTAL            (required)
 *   Secret/vars    RESEND_API_KEY    (optional, enables security codes by email)
 *                  MAIL_FROM         (optional, default onboarding@resend.dev)
 *                  OWNER_EMAIL       (optional, default below)
 *                  AI_URL            (optional, default https://seas-ai-agent.pages.dev)
 */

// Administrator credentials are stored only as one-way digests, never as text.
const K_USER = 'c74f526d1da4d78334bd05126069e843ccc609b7813b102959d28c27b1fe5a06';
const K_SALT = '48d2867eccd1a91c1e06f9eb40acadf1';
const K_PASS = '7cfc6ff2b7bc3ca46d8ed91de9366791c2059b9a1d4b598ed852f716725e1197';
// Cloudflare Workers rejects PBKDF2 above 100,000 iterations (production only —
// local workerd does not enforce it), so this value must never go higher.
const ITER = 100000;
const ADMIN_COOKIE = 'sa';
const USER_COOKIE = 'sp';
const OTP_TTL = 10 * 60;
const ADMIN_TTL = 15 * 60; // admin console: 15 minutes of inactivity, then sign-in again
const FALLBACK_OWNER = 'syedehssanabbasshah@gmail.com';
const FALLBACK_AI = 'https://seas-ai-local.syedarida1673.workers.dev';
const ADMIN_PATH = '/panel-9f4c';
const SSO_TTL = 180;
const DEVICE_TTL = 30 * 24 * 3600;

const enc = new TextEncoder();

const b64url = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const toHex = (u8) => [...u8].map((b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex) => new Uint8Array((hex.match(/.{2}/g) || []).map((h) => parseInt(h, 16)));
const randomHex = (n = 16) => toHex(crypto.getRandomValues(new Uint8Array(n)));

async function sha256(text) {
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text))));
}

async function pbkdf2(password, saltHex, iterations = ITER) {
  // Stored hashes carry their own count; clamp it so an older/hostile value can
  // never trip the Workers limit and turn a wrong password into a 500.
  const rounds = Math.min(Math.max(Number(iterations) || ITER, 1), ITER);
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: fromHex(saltHex), iterations: rounds, hash: 'SHA-256' },
    key,
    256,
  );
  return toHex(new Uint8Array(bits));
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const newToken = () => b64url(crypto.getRandomValues(new Uint8Array(32)));

function newAccessId() {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const pick = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => alphabet[b % alphabet.length]).join('');
  return `SEAS-${pick(4)}-${pick(4)}`;
}

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...headers,
    },
  });

const fail = (message, status = 400, extra = {}) => json({ ok: false, error: message, ...extra }, status);

function cookies(request) {
  const out = {};
  (request.headers.get('cookie') || '').split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  });
  return out;
}

function cookie(name, value, maxAge, extra = '') {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}${extra}`;
}

const clearCookie = (name) => `${name}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

async function body(request) {
  const type = request.headers.get('content-type') || '';
  if (!type.includes('application/json')) return {};
  try {
    const data = await request.json();
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const emailKey = (email) => `u:${email.trim().toLowerCase()}`;
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v);
const maskEmail = (email) => {
  const [name, domain] = String(email).split('@');
  if (!domain) return '•••';
  return `${name.slice(0, 2)}${'•'.repeat(Math.max(2, name.length - 2))}@${domain}`;
};

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    plan: user.plan || 'Founder',
    status: user.status || 'active',
    role: user.role || 'member',
    joined: user.joined,
    lastLogin: user.lastLogin || null,
    note: user.note || '',
    phone: user.phone || '',
    whatsapp: user.whatsapp || '',
    company: user.company || '',
    verified: Boolean(user.verified),
    verifiedAt: user.verifiedAt || null,
    hasPassword: Boolean(user.pass && user.pass.salt),
  };
}

async function aiConfigUrl(env) {
  const cfg = (await env.PORTAL.get('cfg', 'json')) || {};
  return String(cfg.aiUrl || env.AI_URL || FALLBACK_AI).replace(/\/+$/, '');
}

/** One-time link the AI app can trade for a member token (single use, 3 min). */
async function handoffUrl(env, user) {
  const ticket = randomHex(24);
  await env.PORTAL.put(
    `t:${ticket}`,
    JSON.stringify({ email: user.email, id: user.id, name: user.name }),
    { expirationTtl: SSO_TTL },
  );
  return `${await aiConfigUrl(env)}/portal-login?t=${ticket}`;
}

async function rateLimit(env, bucket, limit, windowSeconds) {
  const key = `rl:${bucket}`;
  const raw = await env.PORTAL.get(key);
  const hits = raw ? Number(raw) || 0 : 0;
  if (hits >= limit) return false;
  await env.PORTAL.put(key, String(hits + 1), { expirationTtl: windowSeconds });
  return true;
}

async function sessionUser(env, token) {
  if (!token) return null;
  const raw = await env.PORTAL.get(`s:${token}`);
  if (!raw) return null;
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || data.kind !== 'user') return null;
  const user = await env.PORTAL.get(emailKey(data.email), 'json');
  if (!user || user.status === 'deleted') return null;
  return user;
}

async function adminSession(env, token) {
  if (!token) return null;
  const raw = await env.PORTAL.get(`s:${token}`, 'json');
  if (!raw || raw.kind !== 'admin') return null;
  // Sliding expiry: every console request pushes the sign-out back by 15 minutes.
  const seen = Number(raw.seen || raw.at) || 0;
  const now = Date.now();
  if (now - seen > 120000) {
    raw.seen = now;
    await env.PORTAL.put(`s:${token}`, JSON.stringify(raw), { expirationTtl: ADMIN_TTL });
  }
  return raw;
}

/** Find-or-create a member for an email that has already been proven (OTP or Google). */
async function emailSignin(env, email, name, provider) {
  const key = emailKey(email);
  let user = await env.PORTAL.get(key, 'json');
  let created = false;
  if (!user) {
    let id = newAccessId();
    for (let i = 0; i < 5 && (await env.PORTAL.get(`i:${id}`)); i++) id = newAccessId();
    user = {
      id,
      name: name || email.split('@')[0],
      email,
      plan: 'Founder',
      // A proven Google email opens the app at once; the email + password
      // sign-up still waits for the owner's approval.
      status: provider === 'google' ? 'active' : 'pending',
      role: 'member',
      joined: new Date().toISOString(),
      lastLogin: new Date().toISOString(),
      provider,
      emailVerified: true,
    };
    await env.PORTAL.put(key, JSON.stringify(user));
    await env.PORTAL.put(`i:${id}`, email, { metadata: { name: user.name, joined: user.joined } });
    created = true;
  } else {
    user.emailVerified = true;
    user.provider = user.provider || provider;
    if (name && !user.name) user.name = name;
    user.lastLogin = new Date().toISOString();
    await env.PORTAL.put(key, JSON.stringify(user));
  }
  return { user, created };
}

async function adminCreds(env) {
  const stored = await env.PORTAL.get('admin:cred', 'json');
  if (stored && stored.salt && stored.hash && stored.user) return stored;
  return { user: K_USER, salt: K_SALT, hash: K_PASS, iter: ITER, seeded: true };
}

async function sendCode(env, to, code) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, reason: 'not-configured' };
  const from = env.MAIL_FROM || 'Seas AI <onboarding@resend.dev>';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `Seas AI security code: ${code}`,
        text: [
          `Seas AI admin security code: ${code}`,
          '',
          'This code expires in 10 minutes and only works once.',
          'If you did not ask to change the admin username or password, open the panel and check the audit log.',
        ].join('\n'),
        html: `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#0b0d13;padding:32px;color:#e6edf7">
          <div style="max-width:460px;margin:0 auto;background:#12151d;border:1px solid #1f2531;border-radius:16px;padding:28px">
            <p style="margin:0 0 6px;font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#6ee7ff">Seas AI · Security</p>
            <h2 style="margin:0 0 14px;font-size:20px;color:#fff">Your confirmation code</h2>
            <p style="margin:0 0 18px;color:#9aa7bd;font-size:14px">Enter this code in the admin panel to change the admin username or password. It expires in 10 minutes.</p>
            <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:34px;letter-spacing:.34em;color:#fff;background:#0a0c12;border:1px solid #232a38;border-radius:12px;padding:16px;text-align:center">${code}</div>
            <p style="margin:18px 0 0;color:#6b7789;font-size:12px">Agar aap ne yeh request nahi ki, code kisi ko na dein.</p>
          </div>
        </div>`,
      }),
    });
    if (!res.ok) {
      const detail = await res.text();
      return { ok: false, reason: 'provider', detail: detail.slice(0, 200) };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: 'network', detail: String(err).slice(0, 160) };
  }
}

/** Plain transactional mail (OTP codes, payout notices). Optional: no key = no send. */
async function sendMail(env, to, subject, text, html) {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, reason: 'not-configured' };
  const from = env.MAIL_FROM || 'Seas AI <onboarding@resend.dev>';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, text, html }),
    });
    if (!res.ok) return { ok: false, reason: 'provider', detail: (await res.text()).slice(0, 180) };
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: 'network', detail: String(err).slice(0, 160) };
  }
}

/* ══════════════════════════════════════════════════════════════════════ *
 * Owner console: data layer
 *   collections   one KV record per row     c:<section>:<id>
 *   files         uploaded downloads        file:<id> (meta) + fb:<id> (bytes)
 *   audit         one row per admin action  log:<iso>:<rand>
 *   staff logins  same admin cookie, limited by role permissions
 * ══════════════════════════════════════════════════════════════════════ */
const COL_PERM = {
  staff: 'staff',
  products: 'products',
  projects: 'projects',
  payments: 'payments',
  payouts: 'payouts',
  reviews: 'moderation',
  posts: 'posts',
  quotes: 'quotes',
  features: 'features',
  tickets: 'tickets',
  orders: 'orders',
  addons: 'pricing',
  notices: 'dashboard',
  batches: 'reports',
};

const ROLE_PERMS = {
  Manager: ['dashboard', 'orders', 'users', 'staff', 'products', 'pricing', 'projects', 'payments', 'payouts', 'moderation', 'posts', 'quotes', 'reports', 'features', 'files', 'tickets', 'audit'],
  Finance: ['dashboard', 'orders', 'payments', 'payouts', 'reports', 'audit'],
  Support: ['dashboard', 'users', 'tickets', 'quotes', 'audit'],
  Courier: ['dashboard', 'orders', 'audit'],
  Writer: ['dashboard', 'posts', 'features', 'audit'],
  'Vendor Manager': ['dashboard', 'products', 'payments', 'payouts', 'audit'],
};

const FILE_MAX = 9 * 1024 * 1024;
const colPrefix = (col) => `c:${col}:`;

async function cfgGet(env) {
  return (await env.PORTAL.get('cfg', 'json')) || {};
}

/** The public shape of the portal config: prices, rates, cards, support. */
function publicCfg(cfg, aiUrl) {
  return {
    pricing: { starter: 0, basic: 15, power: 39, lifetime: 149, ...(cfg.pricing || {}) },
    rates: cfg.rates && typeof cfg.rates === 'object' ? cfg.rates : {},
    homeStats: Array.isArray(cfg.homeStats) ? cfg.homeStats : [],
    batchFees: cfg.batchFees || {},
    aiUrl,
    signupOpen: cfg.signupOpen !== false,
    support: {
      whatsapp: '0312-6417088',
      calls: ['0312-6417088', '0320-8450372'],
      email: 'infobukharibrothertechsolution@gmail.com',
      site: 'https://bukharibrotherstechsolutions.com/',
      ...(cfg.support || {}),
    },
  };
}

async function membersList(env) {
  const page = await env.PORTAL.list({ prefix: 'u:', limit: 500 });
  const users = [];
  for (const item of page.keys) {
    const user = await env.PORTAL.get(item.name, 'json');
    if (user && user.status !== 'deleted') users.push(publicUser(user));
  }
  users.sort((a, b) => String(b.joined).localeCompare(String(a.joined)));
  return users;
}

async function colList(env, col, limit = 400) {
  const page = await env.PORTAL.list({ prefix: colPrefix(col), limit });
  const out = [];
  for (const item of page.keys) {
    const rec = await env.PORTAL.get(item.name, 'json');
    if (rec) out.push(rec);
  }
  out.sort((a, b) => String(b.updated || b.createdAt || '').localeCompare(String(a.updated || a.createdAt || '')));
  return out;
}

async function colSave(env, col, raw, actor) {
  const now = new Date().toISOString();
  const id = str(raw.id, 40) || `${col.slice(0, 2).toUpperCase()}-${randomHex(4).toUpperCase()}`;
  const key = `${colPrefix(col)}${id}`;
  const prev = (await env.PORTAL.get(key, 'json')) || {};
  const item = { ...raw, id, createdAt: prev.createdAt || now, updated: now };
  delete item.password;

  if (col === 'staff') {
    const username = str(raw.username, 60);
    if (!username) return { error: 'Staff ka username likhein.' };
    item.username = username;
    for (const other of await colList(env, 'staff')) {
      if (other.id !== id && String(other.username || '').toLowerCase() === username.toLowerCase()) {
        return { error: 'Yeh staff username pehle se mojood hai.' };
      }
    }
    if (typeof raw.password === 'string' && raw.password) {
      if (raw.password.length < 8) return { error: 'Staff password kam az kam 8 characters ka ho.' };
      const salt = randomHex(16);
      item.pass = { salt, hash: await pbkdf2(raw.password, salt), iter: ITER };
    } else if (!prev.pass) {
      return { error: 'Naye staff ke liye password zaroori hai (8+ characters).' };
    }
  }

  await env.PORTAL.put(key, JSON.stringify(item));
  await audit(env, actor, `save:${col}`, `${id} · ${str(item.title || item.name || item.subject || item.username || item.buyer || item.to || '', 80)}`);
  return { item };
}

async function colRemove(env, col, id, actor) {
  await env.PORTAL.delete(`${colPrefix(col)}${str(id, 40)}`);
  await audit(env, actor, `delete:${col}`, str(id, 60));
  return { ok: true };
}

async function audit(env, actor, action, detail = '') {
  const at = new Date().toISOString();
  await env.PORTAL.put(
    `log:${at}:${randomHex(3)}`,
    JSON.stringify({ at, actor: str(actor, 60) || 'system', action: str(action, 60), detail: str(detail, 200) }),
  );
}

async function auditList(env, limit = 120) {
  const page = await env.PORTAL.list({ prefix: 'log:', limit: 600 });
  const names = page.keys.map((k) => k.name).sort().reverse().slice(0, limit);
  const out = [];
  for (const name of names) {
    const rec = await env.PORTAL.get(name, 'json');
    if (rec) out.push(rec);
  }
  return out;
}

async function fileList(env) {
  const page = await env.PORTAL.list({ prefix: 'file:', limit: 400 });
  const out = [];
  for (const item of page.keys) {
    const rec = await env.PORTAL.get(item.name, 'json');
    if (rec) out.push(rec);
  }
  out.sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || '')));
  return out;
}

const b64Bytes = (b64) => {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

const safeName = (name) => String(name || 'download.bin').replace(/[^\w.\- ()]/g, '_').slice(0, 120);
const escHtml = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function staffSession(staff) {
  const perms = Array.isArray(staff.perms) && staff.perms.length ? staff.perms : ROLE_PERMS[staff.role] || ROLE_PERMS.Manager;
  return { kind: 'admin', staff: true, actor: staff.id, name: staff.name || staff.username, role: staff.role || 'Manager', perms };
}

const adminActor = (admin) => (admin && admin.staff ? `${admin.name || admin.actor} (${admin.role || 'Manager'})` : 'owner');
const adminCan = (admin, perm) => !admin || !admin.staff || (admin.perms || []).includes('*') || (admin.perms || []).includes(perm);

async function staffCreds(env, username, password) {
  const name = String(username || '').toLowerCase();
  if (!name) return null;
  for (const staff of await colList(env, 'staff')) {
    const user = String(staff.username || '').toLowerCase();
    if (user !== name || !staff.pass) continue;
    const hash = await pbkdf2(password, staff.pass.salt, staff.pass.iter || ITER);
    if (!safeEqual(hash, staff.pass.hash)) return null;
    if (staff.status && staff.status !== 'active') return { blocked: true };
    return staff;
  }
  return null;
}

function licenseKey() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => alphabet[x % alphabet.length]).join('');
  return `SEAS-${pick(4)}-${pick(4)}-${pick(4)}`;
}

/** Everything the console needs in one request (filtered by the staff role). */
async function adminSnapshot(env, admin) {
  const cfg = await cfgGet(env);
  const members = adminCan(admin, 'users') ? await membersList(env) : [];
  const collections = {};
  for (const [col, perm] of Object.entries(COL_PERM)) {
    if (adminCan(admin, perm)) collections[col] = await colList(env, col);
  }
  return {
    ok: true,
    me: {
      actor: adminActor(admin),
      owner: !(admin && admin.staff),
      name: (admin && admin.name) || 'Owner',
      role: (admin && admin.role) || 'Owner',
      perms: admin && admin.staff ? admin.perms || [] : ['*'],
    },
    settings: {
      ...publicCfg(cfg, await aiConfigUrl(env)),
      ownerEmail: maskEmail(env.OWNER_EMAIL || FALLBACK_OWNER),
      mailReady: Boolean(env.RESEND_API_KEY),
      customCreds: !(await adminCreds(env)).seeded,
      roles: ROLE_PERMS,
    },
    members,
    collections,
    files: adminCan(admin, 'files') ? await fileList(env) : [],
    audit: adminCan(admin, 'audit') ? await auditList(env, 150) : [],
  };
}

async function handleDownload(request, env, url) {
  if (!env.PORTAL) return new Response('File not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const id = String(url.pathname.split('/').pop() || '').replace(/[^\w-]/g, '');
  const meta = await env.PORTAL.get(`file:${id}`, 'json');
  const raw = meta ? await env.PORTAL.get(`fb:${id}`) : null;
  if (!meta || !raw || meta.public === false) {
    return new Response('Yeh file mojood nahi.', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  }
  const headers = new Headers({
    'content-type': meta.type || 'application/octet-stream',
    'content-disposition': `attachment; filename="${safeName(meta.name)}"`,
    'content-length': String(b64Bytes(raw).length),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'x-robots-tag': 'noindex',
  });
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers });
  return new Response(b64Bytes(raw), { status: 200, headers });
}

async function handleApi(request, env, url) {
  if (!env.PORTAL) {
    return fail('Storage is not connected: add a KV namespace and bind it as PORTAL, then redeploy.', 503, { needsKv: true });
  }
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method;
  const jar = cookies(request);
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  const sameOrigin = () => {
    const origin = request.headers.get('origin');
    if (!origin) return true;
    return origin === url.origin;
  };

  if (method === 'POST' && !sameOrigin()) return fail('Blocked cross-site request.', 403);
  if (method === 'OPTIONS') return new Response(null, { status: 204 });

  const aiUrl = await aiConfigUrl(env);

  // ---------- public ----------
  if (path === '/api/config' && method === 'GET') {
    const cfg = await cfgGet(env);
    return json({ ok: true, brand: 'Seas AI', ...publicCfg(cfg, aiUrl) });
  }

  /* Files the owner published in the console: shown in the site's download list. */
  if (path === '/api/files' && method === 'GET') {
    const files = (await fileList(env)).filter((f) => f.public !== false);
    return json({
      ok: true,
      files: files.map((f) => ({
        id: f.id,
        name: f.name,
        size: Number(f.size) || 0,
        type: f.type || '',
        version: f.version || '',
        platform: f.platform || '',
        folder: f.folder || '',
        updated: f.updated || f.createdAt || '',
      })),
    });
  }

  /* Quote request from the contact section. */
  if (path === '/api/quote' && method === 'POST') {
    const b = await body(request);
    const name = str(b.name, 80);
    const email = str(b.email, 160).toLowerCase();
    const phone = str(b.phone, 40);
    const message = str(b.message, 1200);
    if (name.length < 2) return fail('Apna naam likhein.');
    if (!email && !phone) return fail('Email ya WhatsApp number dein.');
    if (email && !isEmail(email)) return fail('Sahi email address likhein.');
    if (message.length < 10) return fail('Thori tafseel likhein (kam az kam 10 harf).');
    if (!(await rateLimit(env, `quote:${ip}`, 8, 3600))) return fail('Bohat zyada requests — thori der baad try karein.', 429);
    const out = await colSave(
      env,
      'quotes',
      {
        name,
        email,
        phone,
        service: str(b.service, 80),
        budget: str(b.budget, 40),
        message,
        source: 'website',
        status: 'new',
        priority: 'normal',
        notes: '',
      },
      'website',
    );
    if (out.error) return fail(out.error);
    return json({ ok: true, id: out.item.id });
  }

  /* ---------- direct sign-in: Google / email code (like the reference card) ---------- */
  if (path === '/api/auth/providers' && method === 'GET') {
    return json({
      ok: true,
      google: Boolean(env.GOOGLE_CLIENT_ID),
      googleClientId: env.GOOGLE_CLIENT_ID || '',
      apple: false,
      email: Boolean(env.RESEND_API_KEY),
    });
  }

  if (path === '/api/auth/email/start' && method === 'POST') {
    const b = await body(request);
    const email = str(b.email, 160).toLowerCase();
    if (!isEmail(email)) return fail('Sahi email address likhein.');
    if (!(await rateLimit(env, `authmail:${ip}`, 10, 3600))) return fail('Bohat zyada koshishein — thori der baad try karein.', 429);
    if (!env.RESEND_API_KEY) return fail('Email code abhi configure nahi hua. Password se sign in karein ya admin se rabta karein.', 503);
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    const key = `ao:${email}`;
    await env.PORTAL.put(key, JSON.stringify({ h: await sha256(`${code}:${key}`), tries: 0, at: Date.now() }), {
      expirationTtl: OTP_TTL,
    });
    const sent = await sendMail(
      env,
      email,
      'Seas AI sign-in code',
      `Your Seas AI sign-in code is ${code}. It expires in 10 minutes.`,
      `<p>Your Seas AI sign-in code is</p><p style="font:700 30px ui-monospace,monospace;letter-spacing:.3em">${code}</p><p>It expires in 10 minutes.</p>`,
    );
    if (!sent.ok) return fail('Email bhejne mein masla hua. Thori der baad try karein.', 502);
    return json({ ok: true, sentTo: email, masked: maskEmail(email), expiresIn: OTP_TTL });
  }

  if (path === '/api/auth/email/verify' && method === 'POST') {
    const b = await body(request);
    const email = str(b.email, 160).toLowerCase();
    const code = str(b.code, 10).replace(/[^0-9]/g, '');
    if (!isEmail(email) || code.length !== 6) return fail('Email aur 6-digit code likhein.');
    if (!(await rateLimit(env, `authverify:${ip}`, 25, 3600))) return fail('Bohat zyada koshishein — thori der baad try karein.', 429);
    const key = `ao:${email}`;
    const raw = await env.PORTAL.get(key, 'json');
    if (!raw) return fail('Code expire ho gaya — dobara bhejein.', 401);
    if (Number(raw.tries) >= 5) {
      await env.PORTAL.delete(key);
      return fail('Bohat zyada ghalat koshishein — naya code lein.', 429);
    }
    if (!safeEqual(await sha256(`${code}:${key}`), raw.h)) {
      await env.PORTAL.put(key, JSON.stringify({ ...raw, tries: Number(raw.tries || 0) + 1 }), { expirationTtl: OTP_TTL });
      return fail('Code ghalat hai.', 401);
    }
    await env.PORTAL.delete(key);
    const out = await emailSignin(env, email, '', 'email');
    if (out.user.status === 'suspended') return fail('Yeh ID filhal suspended hai. Support se rabta karein.', 403);
    const token = newToken();
    await env.PORTAL.put(`s:${token}`, JSON.stringify({ kind: 'user', email, id: out.user.id }), { expirationTtl: 43200 });
    return json(
      { ok: true, user: publicUser(out.user), created: out.created, pending: out.user.status === 'pending', needsPassword: !(out.user.pass && out.user.pass.salt) },
      200,
      { 'set-cookie': cookie(USER_COOKIE, token, 43200) },
    );
  }

  if (path === '/api/auth/google' && method === 'POST') {
    if (!env.GOOGLE_CLIENT_ID) return fail('Google sign-in abhi configure nahi hua.', 503);
    const b = await body(request);
    const credential = str(b.credential, 8192);
    if (!credential) return fail('Google token missing.', 400);
    if (!(await rateLimit(env, `authgoogle:${ip}`, 20, 900))) return fail('Bohat zyada koshishein — thori der baad try karein.', 429);
    let info = null;
    try {
      const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
      info = res.ok ? await res.json() : null;
    } catch {
      info = null;
    }
    if (!info || String(info.aud) !== String(env.GOOGLE_CLIENT_ID) || !info.email) return fail('Google token verify nahi hua.', 401);
    if (String(info.email_verified) !== 'true') return fail('Google email verified nahi hai.', 403);
    const email = String(info.email).toLowerCase();
    const out = await emailSignin(env, email, str(info.name, 80), 'google');
    if (out.user.status === 'suspended') return fail('Yeh ID filhal suspended hai. Support se rabta karein.', 403);
    const token = newToken();
    await env.PORTAL.put(`s:${token}`, JSON.stringify({ kind: 'user', email, id: out.user.id }), { expirationTtl: 43200 });
    return json(
      { ok: true, user: publicUser(out.user), created: out.created, pending: out.user.status === 'pending', needsPassword: !(out.user.pass && out.user.pass.salt) },
      200,
      { 'set-cookie': cookie(USER_COOKIE, token, 43200) },
    );
  }

  /* OAuth popup path: the browser's own Google session returns an access
     token, so "Continue with Google" signs in with the account already open
     in the browser after one click — no email or password typing. */
  if (path === '/api/auth/google/access' && method === 'POST') {
    if (!env.GOOGLE_CLIENT_ID) return fail('Google sign-in abhi configure nahi hua.', 503);
    const b = await body(request);
    const accessToken = str(b.access_token, 4096);
    if (!accessToken) return fail('Google token missing.', 400);
    if (!(await rateLimit(env, `authgoogleat:${ip}`, 20, 900))) return fail('Bohat zyada koshishein — thori der baad try karein.', 429);
    let info = null;
    try {
      const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`);
      info = res.ok ? await res.json() : null;
    } catch {
      info = null;
    }
    if (!info) return fail('Google token verify nahi hua.', 401);
    const aud = String(info.aud || info.issued_to || '');
    if (aud && aud !== String(env.GOOGLE_CLIENT_ID)) return fail('Yeh Google token is site ka nahi hai.', 401);
    if (String(info.email_verified) === 'false') return fail('Google email verified nahi hai.', 403);
    let email = str(info.email, 160).toLowerCase();
    let name = str(info.name, 80);
    if (!isEmail(email)) {
      try {
        const ui = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { authorization: `Bearer ${accessToken}` } });
        if (ui.ok) {
          const p = await ui.json();
          email = str(p.email, 160).toLowerCase();
          name = name || str(p.name, 80);
        }
      } catch {
        /* fall through to the error below */
      }
    }
    if (!isEmail(email)) return fail('Google account ka email nahi mila.', 401);
    const out = await emailSignin(env, email, name, 'google');
    if (out.user.status === 'suspended') return fail('Yeh ID filhal suspended hai. Support se rabta karein.', 403);
    const token = newToken();
    await env.PORTAL.put(`s:${token}`, JSON.stringify({ kind: 'user', email, id: out.user.id }), { expirationTtl: 43200 });
    return json(
      { ok: true, user: publicUser(out.user), created: out.created, pending: out.user.status === 'pending', needsPassword: !(out.user.pass && out.user.pass.salt) },
      200,
      { 'set-cookie': cookie(USER_COOKIE, token, 43200) },
    );
  }

  /* Google / Apple / email sign-in ke baad: isi ID par ek password bhi rakh
     lein, taake password form se bhi sign in ho sake. Optional step hai. */
  if (path === '/api/auth/password' && method === 'POST') {
    const me = await sessionUser(env, jar[USER_COOKIE]);
    if (!me) return fail('Pehle sign in karein.', 401);
    if (!(await rateLimit(env, `setpass:${ip}`, 15, 3600))) return fail('Bohat zyada koshishein — thori der baad try karein.', 429);
    const b = await body(request);
    const password = typeof b.password === 'string' ? b.password : '';
    if (password.length < 8) return fail('Password kam az kam 8 characters ka hona chahiye.', 400);
    const salt = randomHex(16);
    me.pass = { salt, hash: await pbkdf2(password, salt), iter: ITER };
    me.passwordSetAt = new Date().toISOString();
    await env.PORTAL.put(emailKey(me.email), JSON.stringify(me));
    return json({ ok: true, hasPassword: true });
  }

  if (path === '/api/signup' && method === 'POST') {
    const b = await body(request);
    const name = str(b.name, 80);
    const email = str(b.email, 160).toLowerCase();
    const password = typeof b.password === 'string' ? b.password : '';
    if (name.length < 2) return fail('Poora naam likhein (kam az kam 2 harf).');
    if (!isEmail(email)) return fail('Sahi email address likhein.');
    if (password.length < 8) return fail('Password kam az kam 8 characters ka hona chahiye.');
    if (!(await rateLimit(env, `signup:${ip}`, 12, 3600))) return fail('Bohat zyada koshishein — thori der baad try karein.', 429);
    const cfg = (await env.PORTAL.get('cfg', 'json')) || {};
    if (cfg.signupOpen === false) return fail('Nayi IDs filhal band hain. Support se rabta karein.', 403);

    const key = emailKey(email);
    if (await env.PORTAL.get(key)) return fail('Yeh email pehle se registered hai — sign in karein.', 409);

    let id = newAccessId();
    for (let i = 0; i < 5 && (await env.PORTAL.get(`i:${id}`)); i++) id = newAccessId();

    const salt = randomHex(16);
    const user = {
      id,
      name,
      email,
      plan: 'Founder',
      status: 'pending',
      role: 'member',
      joined: new Date().toISOString(),
      lastLogin: new Date().toISOString(),
      pass: { salt, hash: await pbkdf2(password, salt), iter: ITER },
    };
    await env.PORTAL.put(key, JSON.stringify(user));
    await env.PORTAL.put(`i:${id}`, email, { metadata: { name, joined: user.joined } });

    const token = newToken();
    await env.PORTAL.put(`s:${token}`, JSON.stringify({ kind: 'user', email, id }), { expirationTtl: 43200 });
    return json({ ok: true, user: publicUser(user), pending: true }, 200, {
      'set-cookie': cookie(USER_COOKIE, token, 43200),
    });
  }

  if (path === '/api/signin' && method === 'POST') {
    const b = await body(request);
    const email = str(b.email, 160).toLowerCase();
    const password = typeof b.password === 'string' ? b.password : '';
    if (!email || !password) return fail('Email aur password dono likhein.');
    if (!(await rateLimit(env, `signin:${ip}`, 20, 900))) return fail('Bohat zyada koshishein — 15 minute baad try karein.', 429);

    const user = isEmail(email) ? await env.PORTAL.get(emailKey(email), 'json') : null;
    if (user && user.pass && user.pass.salt) {
      const hash = await pbkdf2(password, user.pass.salt, user.pass.iter || ITER);
      if (safeEqual(hash, user.pass.hash)) {
        if (user.status === 'pending') {
          return fail('Aap ka account admin approval ka intezar kar raha hai. Approve hone ke baad sign in karein.', 403, { pending: true });
        }
        if (user.status === 'suspended') return fail('Yeh ID filhal suspended hai. Support se rabta karein.', 403);
        if (user.status !== 'active') return fail('Yeh account active nahi hai. Support se rabta karein.', 403);

        user.lastLogin = new Date().toISOString();
        await env.PORTAL.put(emailKey(email), JSON.stringify(user));
        const token = newToken();
        await env.PORTAL.put(`s:${token}`, JSON.stringify({ kind: 'user', email, id: user.id }), { expirationTtl: 43200 });
        return json(
          { ok: true, user: publicUser(user), sso: { url: await handoffUrl(env, user) } },
          200,
          { 'set-cookie': cookie(USER_COOKIE, token, 43200) },
        );
      }
    }

    // Same form also unlocks the owner console: the email field carries the admin username.
    const creds = await adminCreds(env);
    const userOk = safeEqual(await sha256(email), creds.user);
    const passOk = safeEqual(await pbkdf2(password, creds.salt, creds.iter || ITER), creds.hash);
    const staff = userOk ? null : await staffCreds(env, email, password);
    if ((userOk && passOk) || (staff && !staff.blocked)) {
      const token = newToken();
      const payload = staff ? staffSession(staff) : { kind: 'admin', at: Date.now(), seen: Date.now() };
      await env.PORTAL.put(`s:${token}`, JSON.stringify(payload), { expirationTtl: ADMIN_TTL });
      if (staff) await audit(env, adminActor(payload), 'login:staff', staff.username || '');
      return json({ ok: true, admin: true, redirect: `${ADMIN_PATH}/` }, 200, { 'set-cookie': cookie(ADMIN_COOKIE, token, ADMIN_TTL) });
    }
    if (staff && staff.blocked) return fail('Yeh staff account blocked hai.', 403);

    return fail('Email ya password ghalat hai.', 401);
  }

  if (path === '/api/signout' && method === 'POST') {
    if (jar[USER_COOKIE]) await env.PORTAL.delete(`s:${jar[USER_COOKIE]}`);
    return json({ ok: true }, 200, { 'set-cookie': clearCookie(USER_COOKIE) });
  }

  if (path === '/api/me' && method === 'GET') {
    const user = await sessionUser(env, jar[USER_COOKIE]);
    if (!user) return fail('Not signed in.', 401);
    return json({ ok: true, user: publicUser(user), aiUrl });
  }

  // ---------- portal → AI handoff ----------
  if (path === '/api/sso/ticket' && method === 'POST') {
    const user = await sessionUser(env, jar[USER_COOKIE]);
    if (!user) return fail('Pehle sign in karein.', 401);
    if (user.status === 'pending') return fail('Aap ka account admin approval ka intezar kar raha hai.', 403, { pending: true });
    if (user.status !== 'active') return fail('Yeh ID filhal suspended hai. Support se rabta karein.', 403);
    return json({ ok: true, url: await handoffUrl(env, user) });
  }

  if (path === '/api/sso/start' && method === 'GET') {
    const user = await sessionUser(env, jar[USER_COOKIE]);
    if (!user) return Response.redirect(`${url.origin}/access?mode=signin`, 302);
    if (user.status !== 'active') return Response.redirect(`${url.origin}/dashboard?pending=1`, 302);
    return Response.redirect(await handoffUrl(env, user), 302);
  }

  if (path === '/api/sso/consume' && method === 'POST') {
    const b = await body(request);
    const ticket = str(b.ticket, 96);
    if (!ticket) return fail('Ticket missing.', 400);
    const raw = await env.PORTAL.get(`t:${ticket}`, 'json');
    if (!raw) return fail('Yeh link expire ho gaya — portal se dobara sign in karein.', 401);
    await env.PORTAL.delete(`t:${ticket}`);
    const user = await env.PORTAL.get(emailKey(raw.email), 'json');
    if (!user || user.status !== 'active') return fail('Yeh account approved nahi hai.', 403);

    const token = newToken();
    await env.PORTAL.put(
      `s:${token}`,
      JSON.stringify({ kind: 'user', email: user.email, id: user.id, device: 'ai' }),
      { expirationTtl: DEVICE_TTL },
    );
    return json({ ok: true, token, member: publicUser(user) });
  }

  if (path === '/api/sso/verify' && method === 'POST') {
    const b = await body(request);
    const token = str(b.token, 96);
    const user = await sessionUser(env, token);
    if (!user || user.status !== 'active') return fail('Session invalid.', 401);
    return json({ ok: true, member: publicUser(user) });
  }

  if (path === '/api/sso/logout' && method === 'POST') {
    const b = await body(request);
    const token = str(b.token, 96);
    if (token) await env.PORTAL.delete(`s:${token}`);
    return json({ ok: true });
  }

  // ---------- admin ----------
  if (path === '/api/admin/login' && method === 'POST') {
    const b = await body(request);
    const username = str(b.username, 120).toLowerCase();
    const password = typeof b.password === 'string' ? b.password : '';
    if (!username || !password) return fail('Username aur password likhein.');
    if (!(await rateLimit(env, `admin:${ip}`, 8, 900))) return fail('Locked for 15 minutes after too many attempts.', 429);

    const creds = await adminCreds(env);
    const userOk = safeEqual(await sha256(username), creds.user);
    const passOk = safeEqual(await pbkdf2(password, creds.salt), creds.hash);
    const staff = userOk ? null : await staffCreds(env, username, password);
    if (staff && staff.blocked) return fail('Yeh staff account blocked hai.', 403);
    if (!(userOk && passOk) && !staff) return fail('Invalid administrator credentials.', 401);

    const token = newToken();
    const payload = staff ? staffSession(staff) : { kind: 'admin', at: Date.now(), seen: Date.now() };
    await env.PORTAL.put(`s:${token}`, JSON.stringify(payload), { expirationTtl: ADMIN_TTL });
    return json({ ok: true, role: payload.role || 'Owner' }, 200, { 'set-cookie': cookie(ADMIN_COOKIE, token, ADMIN_TTL) });
  }

  if (path === '/api/admin/logout' && method === 'POST') {
    if (jar[ADMIN_COOKIE]) await env.PORTAL.delete(`s:${jar[ADMIN_COOKIE]}`);
    return json({ ok: true }, 200, { 'set-cookie': clearCookie(ADMIN_COOKIE) });
  }

  if (path === '/api/admin/session' && method === 'GET') {
    const s = await adminSession(env, jar[ADMIN_COOKIE]);
    return s ? json({ ok: true }) : fail('Not signed in.', 401);
  }

  const admin = await adminSession(env, jar[ADMIN_COOKIE]);
  if (path.startsWith('/api/admin/') && !admin) return fail('Administrator session required.', 401);

  const actorName = adminActor(admin);
  const can = (perm) => adminCan(admin, perm);

  /* ---------- one payload for the whole console ---------- */
  if (path === '/api/admin/all' && method === 'GET') {
    return json(await adminSnapshot(env, admin));
  }

  /* ---------- generic rows (products, staff, orders, quotes, ...) ---------- */
  if (path === '/api/admin/save' && method === 'POST') {
    const b = await body(request);
    const col = str(b.col, 20);
    if (!COL_PERM[col]) return fail('Unknown section.');
    if (!can(COL_PERM[col])) return fail('Aap ke role ko is section ki ijazat nahi.', 403);
    if (!b.item || typeof b.item !== 'object') return fail('Data missing.');
    const out = await colSave(env, col, b.item, actorName);
    if (out.error) return fail(out.error);
    return json({ ok: true, item: out.item });
  }

  if (path === '/api/admin/remove' && method === 'POST') {
    const b = await body(request);
    const col = str(b.col, 20);
    if (!COL_PERM[col]) return fail('Unknown section.');
    if (!can(COL_PERM[col])) return fail('Aap ke role ko is section ki ijazat nahi.', 403);
    if (!b.id) return fail('Row ID missing.');
    return json(await colRemove(env, col, b.id, actorName));
  }

  /* ---------- products file manager (uploads become real downloads) ---------- */
  if (path === '/api/admin/file' && method === 'POST') {
    if (!can('files')) return fail('Aap ke role ko files ki ijazat nahi.', 403);
    const b = await body(request);
    if (typeof b.data === 'string' && b.data) {
      const raw = b.data.startsWith('data:') ? b.data.slice(b.data.indexOf(',') + 1) : b.data;
      if (!raw) return fail('File khali hai.');
      const size = Math.floor((raw.length * 3) / 4);
      if (size > FILE_MAX) return fail('File 9 MB se bari hai — chhoti file upload karein.');
      const id = `F-${randomHex(4).toUpperCase()}`;
      const now = new Date().toISOString();
      const meta = {
        id,
        name: safeName(b.name),
        size,
        type: str(b.type, 120) || 'application/octet-stream',
        folder: str(b.folder, 60) || 'Products',
        platform: str(b.platform, 40),
        version: str(b.version, 30),
        notes: str(b.notes, 300),
        public: b.public !== false,
        createdAt: now,
        updated: now,
        uploadedBy: actorName,
      };
      await env.PORTAL.put(`fb:${id}`, raw);
      await env.PORTAL.put(`file:${id}`, JSON.stringify(meta));
      await audit(env, actorName, 'upload:file', `${id} · ${meta.name} · ${Math.round(size / 1024)} KB`);
      return json({ ok: true, file: meta });
    }
    const id = str(b.id, 40);
    const meta = id ? await env.PORTAL.get(`file:${id}`, 'json') : null;
    if (!meta) return fail('File not found.', 404);
    if (b.name != null) meta.name = safeName(b.name);
    if (b.folder != null) meta.folder = str(b.folder, 60);
    if (b.platform != null) meta.platform = str(b.platform, 40);
    if (b.version != null) meta.version = str(b.version, 30);
    if (b.notes != null) meta.notes = str(b.notes, 300);
    if (typeof b.public === 'boolean') meta.public = b.public;
    meta.updated = new Date().toISOString();
    await env.PORTAL.put(`file:${id}`, JSON.stringify(meta));
    await audit(env, actorName, 'update:file', `${id} · ${meta.name}`);
    return json({ ok: true, file: meta });
  }

  if (path === '/api/admin/file/delete' && method === 'POST') {
    if (!can('files')) return fail('Aap ke role ko files ki ijazat nahi.', 403);
    const b = await body(request);
    const id = str(b.id, 40);
    await env.PORTAL.delete(`file:${id}`);
    await env.PORTAL.delete(`fb:${id}`);
    await audit(env, actorName, 'delete:file', id);
    return json({ ok: true });
  }

  if (path === '/api/admin/file/download' && method === 'GET') {
    if (!can('files')) return fail('Aap ke role ko files ki ijazat nahi.', 403);
    const id = str(url.searchParams.get('id'), 40);
    const meta = await env.PORTAL.get(`file:${id}`, 'json');
    const raw = await env.PORTAL.get(`fb:${id}`);
    if (!meta || !raw) return fail('File not found.', 404);
    return new Response(b64Bytes(raw), {
      headers: {
        'content-type': meta.type || 'application/octet-stream',
        'content-disposition': `attachment; filename="${safeName(meta.name)}"`,
        'cache-control': 'no-store',
      },
    });
  }

  if (path === '/api/admin/file/refresh' && method === 'POST') {
    if (!can('files')) return fail('Aap ke role ko files ki ijazat nahi.', 403);
    const files = await fileList(env);
    const bytes = files.reduce((sum, f) => sum + (Number(f.size) || 0), 0);
    await audit(env, actorName, 'refresh:storage', `${files.length} files`);
    return json({ ok: true, files: files.length, bytes });
  }

  if (path === '/api/admin/export' && method === 'GET') {
    const snap = await adminSnapshot(env, admin);
    await audit(env, actorName, 'export:data', 'JSON backup');
    return new Response(JSON.stringify({ app: 'Seas AI', exportedAt: new Date().toISOString(), ...snap }, null, 2), {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': `attachment; filename="seas-ai-export-${new Date().toISOString().slice(0, 10)}.json"`,
        'cache-control': 'no-store',
      },
    });
  }

  /* ---------- manual OTP: email only, then verify ---------- */
  if (path === '/api/admin/otp/send' && method === 'POST') {
    if (!can('users')) return fail('Aap ke role ko users ki ijazat nahi.', 403);
    const b = await body(request);
    const email = str(b.email, 160).toLowerCase();
    if (!isEmail(email)) return fail('Member ka sahi email address dein.');
    if (!(await rateLimit(env, `adminotp:${ip}`, 40, 3600))) return fail('Bohat zyada OTP requests — thori der baad try karein.', 429);
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    const key = `mo:${email}`;
    await env.PORTAL.put(key, JSON.stringify({ code: await sha256(`${code}:${key}`), channel: 'email', at: Date.now(), tries: 0 }), {
      expirationTtl: OTP_TTL,
    });
    let mailed = false;
    let reason = '';
    if (env.RESEND_API_KEY) {
      const sent = await sendMail(
        env,
        email,
        'Seas AI verification code',
        `Your Seas AI verification code is ${code}. It expires in 10 minutes.`,
        `<p>Your Seas AI verification code is</p><p style="font:700 30px ui-monospace,monospace;letter-spacing:.3em">${code}</p><p>It expires in 10 minutes.</p>`,
      );
      mailed = sent.ok;
      reason = sent.reason || '';
    }
    await audit(env, actorName, 'otp:send', `${email} · email`);
    return json({
      ok: true,
      channel: 'email',
      sentTo: maskEmail(email),
      mailed,
      reason,
      code: mailed ? undefined : code,
      expiresIn: OTP_TTL,
      note: mailed ? 'Email bhej di gayi hai.' : 'Mail provider set nahi hai — code copy karke khud email par bhej dein.',
    });
  }

  if (path === '/api/admin/otp/check' && method === 'POST') {
    if (!can('users')) return fail('Aap ke role ko users ki ijazat nahi.', 403);
    const b = await body(request);
    const email = str(b.email, 160).toLowerCase();
    const phone = str(b.phone, 40).replace(/[^0-9]/g, '');
    const code = str(b.code, 10);
    let raw = null;
    let usedKey = '';
    for (const target of [email, phone].filter(Boolean)) {
      raw = await env.PORTAL.get(`mo:${target}`, 'json');
      if (raw) {
        usedKey = `mo:${target}`;
        break;
      }
    }
    if (!raw) return fail('Yeh code expire ho chuka hai — naya bhejein.', 400);
    if (raw.tries >= 6) {
      await env.PORTAL.delete(usedKey);
      return fail('Bohat zyada ghalat koshishein — naya code bhejein.', 429);
    }
    if (!safeEqual(await sha256(`${code}:${usedKey}`), raw.code)) {
      raw.tries = (raw.tries || 0) + 1;
      await env.PORTAL.put(usedKey, JSON.stringify(raw), { expirationTtl: OTP_TTL });
      return fail('Code ghalat hai.', 401);
    }
    await env.PORTAL.delete(usedKey);
    let member = null;
    if (email) {
      const user = await env.PORTAL.get(emailKey(email), 'json');
      if (user) {
        user.verified = true;
        user.verifiedAt = new Date().toISOString();
        await env.PORTAL.put(emailKey(email), JSON.stringify(user));
        member = publicUser(user);
      }
    }
    await audit(env, actorName, 'otp:verify', email || phone);
    return json({ ok: true, member });
  }

  /* ---------- order: payment verification, licence + delivery ---------- */
  if (path === '/api/admin/order' && method === 'POST') {
    if (!can('orders')) return fail('Aap ke role ko orders ki ijazat nahi.', 403);
    const b = await body(request);
    const id = str(b.id, 40);
    const action = str(b.action, 20);
    const key = `c:orders:${id}`;
    const order = await env.PORTAL.get(key, 'json');
    if (!order) return fail('Order not found.', 404);
    const now = new Date().toISOString();

    if (action === 'verify') {
      order.paymentStatus = 'paid';
      order.paidAt = now;
      order.status = 'delivered';
      order.deliveredAt = now;
      order.invoiceNo = order.invoiceNo || `INV-${new Date().getFullYear()}-${randomHex(2).toUpperCase()}`;
      order.licenseKey = order.licenseKey || licenseKey();
      order.downloadAccess = true;
    } else if (action === 'reject') {
      order.paymentStatus = 'failed';
      order.status = 'rejected';
    } else if (action === 'pending') {
      order.paymentStatus = 'pending';
      order.status = 'awaiting';
    } else if (action === 'refund') {
      order.paymentStatus = 'refunded';
      order.status = 'refunded';
    } else if (action === 'dispute') {
      order.paymentStatus = 'disputed';
    } else if (action === 'deliver') {
      order.status = 'delivered';
      order.deliveredAt = now;
      order.licenseKey = order.licenseKey || licenseKey();
      order.downloadAccess = true;
    } else if (action === 'note') {
      order.note = str(b.note, 500);
    } else if (action === 'delete') {
      await env.PORTAL.delete(key);
      await audit(env, actorName, 'delete:order', id);
      return json({ ok: true });
    } else return fail('Unknown order action.');

    order.updated = now;
    await env.PORTAL.put(key, JSON.stringify(order));

    if (action === 'verify' && order.buyerEmail && order.plan) {
      const user = await env.PORTAL.get(emailKey(String(order.buyerEmail).toLowerCase()), 'json');
      if (user) {
        user.plan = order.plan;
        user.note = `Paid order ${order.invoiceNo || order.id}`;
        await env.PORTAL.put(emailKey(user.email), JSON.stringify(user));
      }
    }

    await audit(env, actorName, `order:${action}`, `${id} · ${order.paymentStatus || order.status}`);
    return json({ ok: true, order });
  }

  /* ---------- notification (email when configured, WhatsApp link otherwise) ---------- */
  if (path === '/api/admin/notify' && method === 'POST') {
    if (!can('users') && !can('payouts') && !can('orders')) return fail('Not allowed.', 403);
    const b = await body(request);
    const to = str(b.to, 160);
    const subject = str(b.subject, 140) || 'Seas AI update';
    const message = str(b.message, 1500);
    if (!to) return fail('Recipient email ya phone dein.');
    if (!message) return fail('Message likhein.');
    let mailed = false;
    let reason = '';
    if (isEmail(to) && env.RESEND_API_KEY) {
      const sent = await sendMail(env, to, subject, message, `<p>${escHtml(message).replace(/\n/g, '<br>')}</p>`);
      mailed = sent.ok;
      reason = sent.reason || '';
    }
    const digits = to.replace(/[^0-9]/g, '').replace(/^0+/, '92');
    await colSave(
      env,
      'notices',
      { to, subject, message, channel: mailed ? 'email' : 'manual', status: mailed ? 'sent' : 'queued', sentAt: mailed ? new Date().toISOString() : '' },
      actorName,
    );
    return json({
      ok: true,
      mailed,
      reason,
      waLink: !isEmail(to) && digits ? `https://wa.me/${digits}?text=${encodeURIComponent(`${subject}\n\n${message}`)}` : undefined,
    });
  }

  if (path === '/api/admin/overview' && method === 'GET') {
    const list = await env.PORTAL.list({ prefix: 'u:', limit: 500 });
    const users = [];
    for (const item of list.keys) {
      const user = await env.PORTAL.get(item.name, 'json');
      if (user && user.status !== 'deleted') users.push(publicUser(user));
    }
    users.sort((a, b) => String(b.joined).localeCompare(String(a.joined)));
    const day = new Date().toISOString().slice(0, 10);
    return json({
      ok: true,
      stats: {
        total: users.length,
        active: users.filter((u) => u.status === 'active').length,
        suspended: users.filter((u) => u.status === 'suspended').length,
        pending: users.filter((u) => u.status === 'pending').length,
        today: users.filter((u) => String(u.joined).slice(0, 10) === day).length,
      },
      recent: users.slice(0, 6),
      storageWarn: users.length >= 500,
    });
  }

  if (path === '/api/admin/members' && method === 'GET') {
    const list = await env.PORTAL.list({ prefix: 'u:', limit: 500 });
    const users = [];
    for (const item of list.keys) {
      const user = await env.PORTAL.get(item.name, 'json');
      if (user && user.status !== 'deleted') users.push(publicUser(user));
    }
    users.sort((a, b) => String(b.joined).localeCompare(String(a.joined)));
    return json({ ok: true, members: users });
  }

  if (path === '/api/admin/member' && method === 'POST') {
    const b = await body(request);
    const email = str(b.email, 160).toLowerCase();
    const action = str(b.action, 20);
    const key = emailKey(email);
    const user = await env.PORTAL.get(key, 'json');
    if (!user) return fail('Member not found.', 404);

    if (action === 'suspend') user.status = 'suspended';
    else if (action === 'activate') user.status = 'active';
    else if (action === 'delete') {
      user.status = 'deleted';
      await env.PORTAL.delete(`i:${user.id}`);
    } else if (action === 'reissue') {
      if (user.id) await env.PORTAL.delete(`i:${user.id}`);
      const next = newAccessId();
      await env.PORTAL.put(`i:${next}`, email, { metadata: { name: user.name, joined: user.joined } });
      user.id = next;
    } else if (action === 'note') {
      user.note = str(b.note, 300);
    } else if (action === 'verify') {
      user.verified = true;
      user.verifiedAt = new Date().toISOString();
    } else if (action === 'unverify') {
      user.verified = false;
      user.verifiedAt = null;
    } else if (action === 'password') {
      const password = typeof b.password === 'string' ? b.password : '';
      if (password.length < 8) return fail('Password kam az kam 8 characters ka ho.');
      const salt = randomHex(16);
      user.pass = { salt, hash: await pbkdf2(password, salt), iter: ITER };
    } else if (action === 'details') {
      if (b.name != null && str(b.name, 80).length >= 2) user.name = str(b.name, 80);
      user.phone = str(b.phone, 40);
      user.whatsapp = str(b.whatsapp, 40);
      user.company = str(b.company, 80);
      if (str(b.plan, 40)) user.plan = str(b.plan, 40);
      if (['member', 'buyer', 'vendor', 'admin', 'staff'].includes(b.role)) user.role = b.role;
      if (b.note != null) user.note = str(b.note, 300);
    } else return fail('Unknown action.');

    await env.PORTAL.put(key, JSON.stringify(user));
    await audit(env, actorName, `member:${action}`, email);
    return json({ ok: true, member: publicUser(user) });
  }

  if (path === '/api/admin/settings' && method === 'GET') {
    const cfg = (await env.PORTAL.get('cfg', 'json')) || {};
    return json({
      ok: true,
      ...publicCfg(cfg, aiUrl),
      ownerEmail: maskEmail(env.OWNER_EMAIL || FALLBACK_OWNER),
      mailReady: Boolean(env.RESEND_API_KEY),
      customCreds: !(await adminCreds(env)).seeded,
    });
  }

  if (path === '/api/admin/settings' && method === 'POST') {
    if (!can('settings')) return fail('Aap ke role ko settings badalne ki ijazat nahi.', 403);
    const b = await body(request);
    const cfg = (await env.PORTAL.get('cfg', 'json')) || {};
    if (typeof b.signupOpen === 'boolean') cfg.signupOpen = b.signupOpen;
    const nextAi = str(b.aiUrl, 200);
    if (nextAi && /^https?:\/\//i.test(nextAi)) cfg.aiUrl = nextAi;

    if (b.pricing && typeof b.pricing === 'object') {
      const next = { ...(cfg.pricing || {}) };
      for (const plan of ['starter', 'basic', 'power', 'lifetime']) {
        const value = Number(b.pricing[plan]);
        if (Number.isFinite(value) && value >= 0 && value <= 100000) next[plan] = Math.round(value * 100) / 100;
      }
      cfg.pricing = next;
    }

    if (b.rates && typeof b.rates === 'object') {
      const next = { ...(cfg.rates || {}) };
      for (const [code, value] of Object.entries(b.rates)) {
        const currency = String(code).toUpperCase().slice(0, 3);
        if (!/^[A-Z]{3}$/.test(currency)) continue;
        if (value === null || value === '') {
          delete next[currency];
          continue;
        }
        const rate = Number(value);
        if (Number.isFinite(rate) && rate > 0 && rate < 1000000) next[currency] = rate;
      }
      cfg.rates = next;
    }

    if (Array.isArray(b.homeStats)) {
      cfg.homeStats = b.homeStats.slice(0, 6).map((s) => ({ label: str(s.label, 40), value: str(s.value, 24), note: str(s.note, 60) }));
    }

    if (b.batchFees && typeof b.batchFees === 'object') {
      cfg.batchFees = {
        title: str(b.batchFees.title, 80) || 'Batch fee',
        amount: Number(b.batchFees.amount) || 0,
        currency: str(b.batchFees.currency, 8) || 'PKR',
        note: str(b.batchFees.note, 200),
      };
    }

    if (b.support && typeof b.support === 'object') {
      const prev = cfg.support || {};
      cfg.support = {
        whatsapp: str(b.support.whatsapp, 40) || prev.whatsapp || '0312-6417088',
        calls: Array.isArray(b.support.calls) ? b.support.calls.slice(0, 4).map((n) => str(n, 24)).filter(Boolean) : prev.calls,
        email: str(b.support.email, 120) || prev.email,
        site: str(b.support.site, 160) || prev.site,
      };
    }

    await env.PORTAL.put('cfg', JSON.stringify(cfg));
    await audit(env, actorName, 'save:settings', 'pricing, rates, cards and support');
    return json({ ok: true, settings: publicCfg(cfg, aiUrl) });
  }

  if (path === '/api/admin/otp' && method === 'POST') {
    if (!env.RESEND_API_KEY) {
      return fail('Email service not connected. Add RESEND_API_KEY (or your mail provider key) to the Pages project secrets.', 503, { needsMail: true });
    }
    if (!(await rateLimit(env, `otp:${ip}`, 3, 900))) return fail('Too many codes requested. Wait 15 minutes.', 429);

    const to = env.OWNER_EMAIL || FALLBACK_OWNER;
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    const sent = await sendCode(env, to, code);
    if (!sent.ok) return fail(`Could not send the code (${sent.reason}). Check the mail provider settings.`, 502, { detail: sent.detail });
    const token = jar[ADMIN_COOKIE];
    await env.PORTAL.put(`otp:${token}`, JSON.stringify({ code: await sha256(`${code}:${token}`), tries: 0 }), { expirationTtl: OTP_TTL });
    return json({ ok: true, sentTo: maskEmail(to), expiresIn: OTP_TTL });
  }

  if (path === '/api/admin/creds' && method === 'POST') {
    const b = await body(request);
    const code = str(b.code, 10);
    const username = str(b.username, 120).toLowerCase();
    const password = typeof b.password === 'string' ? b.password : '';
    if (!/^\d{6}$/.test(code)) return fail('6-digit code likhein.');
    if (!username && !password) return fail('Naya username ya password dein.');
    if (username && username.length < 4) return fail('Username kam az kam 4 characters ka ho.');
    if (password && password.length < 8) return fail('Password kam az kam 8 characters ka ho.');

    const token = jar[ADMIN_COOKIE];
    const raw = await env.PORTAL.get(`otp:${token}`, 'json');
    if (!raw) return fail('Yeh code expire ho chuka hai — naya code mangwayein.', 400);
    if (raw.tries >= 5) {
      await env.PORTAL.delete(`otp:${token}`);
      return fail('Too many wrong attempts. Request a new code.', 429);
    }
    const expected = await sha256(`${code}:${token}`);
    if (!safeEqual(expected, raw.code)) {
      raw.tries += 1;
      await env.PORTAL.put(`otp:${token}`, JSON.stringify(raw), { expirationTtl: OTP_TTL });
      return fail('Code ghalat hai.', 401);
    }

    const current = await adminCreds(env);
    const nextSalt = password ? randomHex(16) : current.salt;
    const next = {
      user: username ? await sha256(username) : current.user,
      salt: nextSalt,
      hash: password ? await pbkdf2(password, nextSalt) : current.hash,
      iter: password ? ITER : current.iter || ITER,
    };
    await env.PORTAL.put(
      'admin:cred',
      JSON.stringify({ user: next.user, salt: next.salt, hash: next.hash, iter: next.iter, updated: new Date().toISOString() }),
    );
    await env.PORTAL.delete(`otp:${token}`);

    // Old admin sessions must not survive a credential change.
    const sessions = await env.PORTAL.list({ prefix: 's:' });
    for (const item of sessions.keys) {
      const value = await env.PORTAL.get(item.name, 'json');
      if (value && value.kind === 'admin') await env.PORTAL.delete(item.name);
    }
    return json({ ok: true, signedOut: true }, 200, { 'set-cookie': clearCookie(ADMIN_COOKIE) });
  }

  return fail('Not found.', 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // Owner-uploaded downloads: /download/<file id>
    if (path.startsWith('/download/')) {
      try {
        return await handleDownload(request, env, url);
      } catch {
        return new Response('File not found', { status: 404 });
      }
    }

    if (path.startsWith('/api/')) {
      try {
        return await handleApi(request, env, url);
      } catch (err) {
        return fail('Server error. Thori der baad try karein.', 500, { detail: String(err).slice(0, 160) });
      }
    }

    // Admin console: never cached, never indexed, never linked.
    const isAdmin = path === ADMIN_PATH || path.startsWith(`${ADMIN_PATH}/`);
    if (isAdmin) {
      const target = path === ADMIN_PATH || path === `${ADMIN_PATH}/` ? `${ADMIN_PATH}/index.html` : path;
      const assetUrl = new URL(target, url.origin);
      const res = await env.ASSETS.fetch(new Request(assetUrl, request));
      const headers = new Headers(res.headers);
      headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
      headers.set('cache-control', 'no-store');
      headers.set('x-frame-options', 'DENY');
      headers.set('referrer-policy', 'no-referrer');
      return new Response(res.body, { status: res.status, headers });
    }

    const res = await env.ASSETS.fetch(request);
    const headers = new Headers(res.headers);
    headers.set('x-content-type-options', 'nosniff');
    headers.set('x-frame-options', 'SAMEORIGIN');
    headers.set('referrer-policy', 'strict-origin-when-cross-origin');
    if (path === '/' || path.endsWith('.html')) headers.set('cache-control', 'no-cache');
    return new Response(res.body, { status: res.status, headers });
  },
};
