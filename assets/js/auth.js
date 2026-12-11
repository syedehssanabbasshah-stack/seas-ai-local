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
  cfg: { requireLogin: false, portalUrl: '', googleClientId: '', live: true },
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
  const nameRow = document.querySelector('#acctName');
  if (nameRow) nameRow.textContent = auth.user ? auth.user.name || auth.user.email : '—';
  const idRow = document.querySelector('#acctId');
  if (idRow) idRow.textContent = auth.user?.id || '—';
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

/* Google Identity Services: the account already open in the browser signs in
   with one click. The verified email becomes this app's profile. */
const GIS_SRC = 'https://accounts.google.com/gsi/client';
let gisLoading = null;

function loadGis() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gisLoading) return gisLoading;
  gisLoading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GIS_SRC;
    s.async = true;
    s.defer = true;
    /* A blocked or slow network must not freeze the sign-in button forever:
       give the script 9 seconds, then fall back to the email link. */
    const timer = setTimeout(() => reject(new Error('Google script load nahi hua (timeout).')), 9000);
    s.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    s.onerror = () => {
      clearTimeout(timer);
      reject(new Error('Google script load nahi hua.'));
    };
    document.head.appendChild(s);
  }).catch((error) => {
    gisLoading = null;
    throw error;
  });
  return gisLoading;
}

async function googleSignIn(credential) {
  const res = await fetch(`${auth.base}/api/auth/google`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ credential }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) throw new Error(data.error || 'Google sign-in nahi ho saka.');
  // The portal session becomes the app session, and the app opens signed in.
  location.href = `${auth.base}/api/sso/start`;
}

/* The PC app opens the site's own login page in a small window, so Google and
   email + password both work there and the app gets the same member id as the
   browser. A Google popup is useless here (Electron blocks popups), so this
   path stays first. */
function mountDesktopLogin(holder) {
  const api = window.seasDesktop?.auth;
  if (!api?.openLogin) return false;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'solid-btn';
  button.textContent = 'SIGN IN — Google ya email';
  button.style.cssText =
    'display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:12px 22px;border-radius:999px;border:0;cursor:pointer;background:#f4f4f5;color:#09090b;font-weight:600;font-size:13.5px';
  button.addEventListener('click', async () => {
    note('Login page khul gaya — account bana kar sign in karein.', 'info');
    try {
      const reply = await api.openLogin();
      if (reply && reply.error) note(reply.error, 'warn');
    } catch {
      note('Login page khul nahi saka. Dobara koshish karein.', 'error');
    }
  });
  holder.appendChild(button);

  const link = document.createElement('a');
  const url = signInUrl();
  if (url) {
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'ya browser mein sign in karein';
    link.style.cssText = 'display:block;margin-top:10px;color:#6ee7ff;font-size:12.5px;text-decoration:none';
    holder.appendChild(link);
  }

  note('Sign in karein — account hi aap ka profile banta hai, aur offline AI sign in ke baad download hota hai.', 'info');

  /* The main process reloads the window after login; this keeps a page that
     stayed open in step as well. */
  api.onSignedIn?.(() => {
    note('Sign in ho gaya — app khul raha hai.', 'info');
    setTimeout(() => location.reload(), 400);
  });
  return true;
}

async function mountButton() {
  const holder = document.querySelector('#googleBtn');
  if (!holder) return;
  holder.innerHTML = '';
  if (mountDesktopLogin(holder)) return;

  const url = signInUrl();
  const clientId = String(auth.cfg.googleClientId || '');

  if (clientId) {
    const box = document.createElement('div');
    box.style.cssText = 'display:flex;justify-content:center;min-height:44px';
    holder.appendChild(box);
    try {
      await loadGis();
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (resp) => {
          if (!resp?.credential) return;
          note('Google account check ho raha hai…', 'info');
          try {
            await googleSignIn(resp.credential);
          } catch (err) {
            note(err.message, 'error');
          }
        },
      });
      window.google.accounts.id.renderButton(box, {
        type: 'standard',
        theme: 'filled_black',
        size: 'large',
        text: 'continue_with',
        shape: 'pill',
        logo_alignment: 'left',
        width: 300,
      });
    } catch {
      note('Google button load nahi hua — email ya password se sign in karein.', 'warn');
    }
  }

  if (!url) {
    note('Sign-in link abhi ban nahi raha. Support se rabta karein.', 'warn');
    return;
  }
  const a = document.createElement('a');
  a.href = url;
  a.textContent = clientId ? 'Email ya password se sign in' : 'Google ya email se sign in';
  a.className = 'solid-btn';
  a.style.cssText =
    'display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:12px 22px;border-radius:999px;text-decoration:none;background:#f4f4f5;color:#09090b;font-weight:600;font-size:13.5px';
  holder.appendChild(a);
  note(
    auth.cfg.live === false
      ? 'Server jawab nahi de raha — Cloudflare par naya deployment karein.'
      : clientId
        ? 'Google account se sign in karein, ya email aur password use karein.'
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
      auth.user = data.email
        ? { name: data.name || '', email: data.email, id: data.id || '', plan: data.plan || '', picture: '' }
        : null;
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
    googleClientId: String(cfg?.googleClientId || ''),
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
