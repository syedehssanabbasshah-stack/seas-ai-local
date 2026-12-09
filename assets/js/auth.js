/* ══════════════════════════════════════════════
   auth.js — normal sign-in only
   The Seas ID portal (email + password) sets a
   signed session cookie; the Cloudflare worker
   checks it for every AI request and for the
   admin console. No Google or Apple button, no
   client id, no secret in the page.
   ══════════════════════════════════════════════ */

export const auth = {
  user: null,
  admin: false,
  allowed: true,
  checked: false,
  portal: false,
  cfg: { requireLogin: false, portalUrl: '', live: true },
  base: '',
  onChange: null,
};

let clock = 0;

/** Kept for cloud.js: the portal session rides in an HttpOnly cookie. */
export const idToken = () => '';
export const signedIn = () => Boolean(auth.user);
export const loginRequired = () => Boolean(auth.cfg.requireLogin);
export const displayName = () => auth.user?.name || auth.user?.email?.split('@')[0] || '';

const initial = (name) =>
  String(name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'ST';

function note(message, kind = 'info') {
  const el = document.querySelector('#gateNote');
  if (!el) return;
  el.textContent = message || '';
  el.dataset.kind = kind;
}

function paint() {
  const required = loginRequired();
  // A built-in copy of the app has no worker of its own: a gate there could
  // never be passed, so the app opens and the cloud page takes over when it
  // answers again.
  const locked = required && auth.cfg.live !== false && !signedIn();
  document.body.classList.toggle('is-locked', locked);
  const gate = document.querySelector('#gate');
  // Before the first check resolves the shell stays locked but the gate card is
  // only revealed by openGate(), so nobody sees an empty sign-in box.
  if (gate && auth.checked) {
    gate.hidden = !locked;
    gate.setAttribute('aria-hidden', String(!locked));
  }

  const avatar = document.querySelector('#userAvatar');
  if (avatar) {
    const name = displayName();
    avatar.textContent = name ? initial(name) : 'ST';
    avatar.classList.toggle('is-in', Boolean(auth.user));
    avatar.classList.toggle('is-admin', Boolean(auth.admin));
    avatar.title = auth.user
      ? `${auth.user.name || auth.user.email}${auth.admin ? ' · admin' : ''}`
      : 'Sign in';
  }

  const stateEl = document.querySelector('#acctState');
  if (stateEl) {
    stateEl.textContent = auth.user
      ? `${auth.user.name || auth.user.email}${auth.admin ? ' · ADMIN' : ''}`
      : required
        ? 'Sign-in zaroori hai — email aur password se sign in karein.'
        : 'Sign-in abhi off hai — app local mode mein chal raha hai.';
  }
  const mail = document.querySelector('#acctMail');
  if (mail) mail.textContent = auth.user?.email || '—';
  document.querySelector('#acctSignIn')?.classList.toggle('is-hidden', signedIn());
  document.querySelector('#acctSignOut')?.classList.toggle('is-hidden', !signedIn());

  const pill = document.querySelector('#acctPill');
  if (pill) pill.classList.toggle('is-in', Boolean(auth.user));

  auth.onChange?.();
}

/** The one place a person signs in: the access portal's email + password form. */
const isLocalHost = (host) => /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|::1)/i.test(String(host || ''));

export function signInUrl() {
  const sameOrigin = typeof location !== 'undefined' && /^https?:$/.test(location.protocol) ? location.origin : '';
  let base = String(auth.cfg.portalUrl || sameOrigin).replace(/\/+$/, '');
  // A portal URL left pointing at localhost must not send a live visitor's
  // browser to its own machine; the portal ships in the same worker anyway.
  try {
    if (base && sameOrigin && isLocalHost(new URL(base).hostname) && !isLocalHost(new URL(sameOrigin).hostname)) base = sameOrigin;
  } catch {
    /* keep the configured value */
  }
  return base ? `${base}/access?mode=signin` : '';
}

function mountButton() {
  const holder = document.querySelector('#googleBtn');
  if (!holder) return;
  holder.innerHTML = '';
  const url = signInUrl();
  if (!url) {
    note('Sign-in link abhi ban nahi raha. Support se rabta karein.', 'warn');
    return;
  }
  const a = document.createElement('a');
  a.href = url;
  a.textContent = 'Sign in';
  a.className = 'solid-btn';
  a.style.cssText =
    'display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:12px 22px;border-radius:999px;text-decoration:none;background:#f4f4f5;color:#09090b;font-weight:600;font-size:13.5px';
  holder.appendChild(a);
  note(
    auth.cfg.live === false
      ? 'Server jawab nahi de raha — Cloudflare par naya deployment karein.'
      : 'Email aur password se sign in karein — approve hone par app khud khul jata hai.',
    auth.cfg.live === false ? 'warn' : 'info',
  );
}

async function verify() {
  try {
    const res = await fetch(`${auth.base}/api/whoami`, {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 403) {
      const data = await res.json().catch(() => ({}));
      auth.allowed = false;
      note(data.error || 'Yeh account is app ke liye allowed nahi hai. Support se rabta karein.', 'error');
      auth.user = null;
      auth.checked = true;
      paint();
      return false;
    }
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      auth.allowed = data.allowed !== false;
      auth.admin = Boolean(data.admin);
      auth.portal = true;
      auth.user = data.email ? { name: data.name || '', email: data.email, picture: '' } : null;
      auth.checked = true;
      paint();
      return Boolean(auth.user) && auth.allowed;
    }
    if (res.status === 401) {
      auth.user = null;
      auth.checked = true;
      paint();
      return false;
    }
  } catch {
    /* worker unreachable: keep a session we already had, never fake one */
    if (signedIn()) {
      auth.checked = true;
      paint();
      return true;
    }
  }
  auth.checked = true;
  paint();
  return false;
}

export async function openGate() {
  const gate = document.querySelector('#gate');
  if (gate) {
    gate.hidden = false;
    gate.setAttribute('aria-hidden', 'false');
  }
  document.body.classList.add('is-locked');
  mountButton();
}

export async function signIn() {
  await openGate();
}

export function signOut() {
  auth.user = null;
  auth.admin = false;
  auth.checked = false;
  auth.portal = false;
  try {
    fetch(`${auth.base}/api/portal/logout`, { method: 'POST', credentials: 'same-origin', keepalive: true });
  } catch {
    /* offline */
  }
  paint();
  if (loginRequired()) openGate();
  note('Signed out.', 'info');
}

export async function initAuth({ base = '', cfg, onChange } = {}) {
  auth.cfg = {
    requireLogin: Boolean(cfg?.requireLogin),
    portalUrl: String(cfg?.portalUrl || ''),
    live: cfg?.live !== false,
  };
  auth.base = base;
  auth.onChange = onChange || null;
  paint();

  if (!loginRequired()) return;
  if (auth.cfg.live === false) {
    auth.checked = true;
    paint();
    return;
  }
  const ok = await verify();
  if (!ok) await openGate();

  clearInterval(clock);
  clock = setInterval(() => {
    if (loginRequired() && !signedIn()) {
      auth.user = null;
      paint();
      openGate();
    }
  }, 45000);
}

export function accountEmail() {
  return auth.user?.email || '';
}
