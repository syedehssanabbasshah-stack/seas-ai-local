/* Seas AI Access Portal — public pages */
(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const page = document.body.dataset.page || 'home';
  const esc = (v) =>
    String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function api(path, options = {}) {
    const res = await fetch(path, {
      method: options.method || 'GET',
      credentials: 'same-origin',
      headers: options.body ? { 'content-type': 'application/json' } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    let data = {};
    try {
      data = await res.json();
    } catch {
      data = {};
    }
    if (!res.ok || data.ok === false) {
      const missingApi = res.status === 404 && !data.error;
      const fallback = missingApi
        ? 'Server API nahi mil raha (404) — is deployment mein _worker.js shamil nahi hai. Site ko zip/_worker.js ke sath dobara deploy karein.'
        : `Request failed (${res.status})`;
      const err = new Error(data.error || fallback);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  const fmtDate = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const toast = (message, kind = '') => {
    const el = document.createElement('div');
    el.className = `toast ${kind}`.trim();
    el.textContent = message;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3800);
  };

  let config = null;

  async function loadConfig() {
    try {
      config = await api('/api/config');
    } catch {
      config = {
        aiUrl: 'https://seas-ai-agent.pages.dev',
        signupOpen: true,
        support: {
          whatsapp: '0312-6417088',
          calls: ['0312-6417088', '0320-8450372'],
          email: 'infobukharibrothertechsolution@gmail.com',
          site: 'https://bukharibrotherstechsolutions.com/',
        },
      };
    }
    paintConfig();
    return config;
  }

  function paintConfig() {
    // The AI app is only reachable through a signed-in, approved handoff.
    $$('[data-ai-url]').forEach((el) => {
      el.href = '/api/sso/start';
    });
    const support = config.support || {};
    const wa = (support.whatsapp || '').replace(/[^0-9]/g, '');
    $$('[data-support]').forEach((el) => {
      const key = el.dataset.support;
      if (key === 'whatsapp' && wa) {
        el.href = `https://wa.me/${wa.replace(/^0+/, '92')}`;
        el.textContent = support.whatsapp;
      }
      if (key === 'calls' && support.calls) {
        el.innerHTML = support.calls
          .map((n) => `<a href="tel:${n.replace(/[^0-9+]/g, '')}">${n}</a>`)
          .join('<span class="dim"> · </span>');
      }
      if (key === 'email' && support.email) {
        el.href = `mailto:${support.email}`;
        el.textContent = support.email;
      }
      if (key === 'site' && support.site) {
        el.href = support.site;
        el.textContent = support.site.replace(/^https?:\/\//, '').replace(/\/$/, '');
      }
    });
    if (config.signupOpen === false) {
      $$('[data-signup-cta]').forEach((el) => {
        el.classList.add('hidden');
      });
      const banner = $('[data-closed-banner]');
      if (banner) banner.classList.remove('hidden');
    }
  }

  function alertBox(host, message, kind = 'error') {
    if (!host) return;
    host.className = `alert ${kind}`;
    host.textContent = message;
    host.classList.remove('hidden');
  }

  function hideAlert(host) {
    if (host) host.classList.add('hidden');
  }

  function bindTabs() {
    const tabs = $$('[data-tab]');
    const panes = $$('[data-pane]');
    if (!tabs.length) return;
    const show = (name) => {
      tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
      panes.forEach((p) => p.classList.toggle('hidden', p.dataset.pane !== name));
      const first = $(`[data-pane="${name}"] input`);
      if (first) first.focus({ preventScroll: true });
    };
    tabs.forEach((t) =>
      t.addEventListener('click', (event) => {
        event.preventDefault();
        show(t.dataset.tab);
      }),
    );
    const wanted = new URLSearchParams(location.search).get('mode');
    show(wanted === 'signin' ? 'signin' : 'signup');
  }

  /* Password eye buttons + "remember me" on the one sign-in form. */
  function initAuthUi() {
    $$('[data-eye]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = document.getElementById(btn.dataset.eye);
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.textContent = show ? 'hide' : 'show';
        btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      });
    });

    const remember = $('#rememberMe');
    const emailInput = $('#signinEmail');
    if (!remember || !emailInput) return;
    const saved = localStorage.getItem('seas.remember') || '';
    if (saved) {
      emailInput.value = saved;
      remember.checked = true;
    }
    const keep = () => {
      const value = emailInput.value.trim();
      if (remember.checked && value) localStorage.setItem('seas.remember', value);
      else localStorage.removeItem('seas.remember');
    };
    remember.addEventListener('change', keep);
    emailInput.addEventListener('change', keep);
  }

  /* "Continue with Google": one click with the account already open in the
     browser. The verified email becomes the member's Seas AI profile. */
  const GIS_SRC = 'https://accounts.google.com/gsi/client';
  let gisLoading = null;
  function loadGis() {
    if (window.google && window.google.accounts && window.google.accounts.id) return Promise.resolve();
    if (gisLoading) return gisLoading;
    gisLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = GIS_SRC;
      s.async = true;
      s.defer = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Google script load nahi hua.'));
      document.head.appendChild(s);
    });
    return gisLoading;
  }

  async function initGoogleSignIn() {
    const host = $('#googleHost');
    if (!host) return;
    let info = {};
    try {
      info = await api('/api/auth/providers');
    } catch {
      info = {};
    }
    if (!info.google || !info.googleClientId) {
      host.innerHTML = '<p class="au-googlenote">Google sign-in abhi set nahi hua — email aur password se sign in karein.</p>';
      return;
    }
    try {
      await loadGis();
    } catch {
      host.innerHTML = '<p class="au-googlenote">Google button load nahi hua — email aur password se sign in karein.</p>';
      return;
    }
    const btn = document.createElement('div');
    host.appendChild(btn);
    window.google.accounts.id.initialize({
      client_id: info.googleClientId,
      callback: async (resp) => {
        if (!resp || !resp.credential) return;
        const alertHost = $('#signinAlert');
        hideAlert(alertHost);
        host.innerHTML = '<p class="au-googlenote">Google account check ho raha hai…</p>';
        try {
          await api('/api/auth/google', { method: 'POST', body: { credential: resp.credential } });
          location.replace('/api/sso/start');
        } catch (err) {
          alertBox(alertHost, err.message);
          host.innerHTML = '';
          host.appendChild(btn);
        }
      },
    });
    window.google.accounts.id.renderButton(btn, {
      type: 'standard',
      theme: 'filled_black',
      size: 'large',
      text: 'continue_with',
      shape: 'pill',
      logo_alignment: 'left',
      width: 300,
    });
  }

  async function initAccess() {
    bindTabs();
    initAuthUi();
    initGoogleSignIn();
    try {
      await api('/api/me');
      location.replace('/dashboard');
      return;
    } catch {
      /* not signed in */
    }

    const signupForm = $('#signupForm');
    if (signupForm) {
      signupForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const host = $('#signupAlert');
        const btn = $('#signupBtn');
        hideAlert(host);
        btn.disabled = true;
        btn.textContent = 'Creating your ID…';
        try {
          await api('/api/signup', {
            method: 'POST',
            body: {
              name: $('#signupName').value,
              email: $('#signupEmail').value,
              password: $('#signupPassword').value,
            },
          });
          location.replace('/dashboard?new=1');
        } catch (err) {
          alertBox(host, err.message);
          btn.disabled = false;
          btn.textContent = 'Create my access ID';
        }
      });
    }

    const signinForm = $('#signinForm');
    if (signinForm) {
      signinForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const host = $('#signinAlert');
        const btn = $('#signinBtn');
        hideAlert(host);
        btn.disabled = true;
        btn.textContent = 'Checking…';
        try {
          const res = await api('/api/signin', {
            method: 'POST',
            body: { email: $('#signinEmail').value, password: $('#signinPassword').value },
          });
          if (res.admin) location.replace(res.redirect || '/panel-9f4c/');
          else if (res.sso && res.sso.url) location.replace(res.sso.url);
          else location.replace('/dashboard');
        } catch (err) {
          alertBox(host, err.message);
          btn.disabled = false;
          btn.textContent = 'Sign in';
        }
      });
    }
  }

  async function initDashboard() {
    const box = $('#dashBody');
    let me;
    try {
      me = await api('/api/me');
    } catch {
      location.replace('/access?mode=signin');
      return;
    }
    if (box) box.classList.remove('hidden');

    const user = me.user || {};
    const fill = (key, value) => {
      $$(`[data-member="${key}"]`).forEach((el) => {
        el.textContent = value;
      });
    };
    fill('name', user.name || '');
    fill('email', user.email || '');
    fill('id', user.id || '—');
    fill('plan', user.plan || 'Founder');
    fill('joined', fmtDate(user.joined));
    fill('last', fmtDate(user.lastLogin));
    fill('status', (user.status || 'active').toUpperCase());
    fill('initial', (user.name || 'S').trim().charAt(0).toUpperCase());

    const statusTag = $('[data-member="statusTag"]');
    if (statusTag) {
      statusTag.textContent = user.status === 'suspended' ? 'Suspended' : 'Active';
      statusTag.className = `tag ${user.status === 'suspended' ? 'suspended' : 'active'}`;
    }

    $$('[data-ai-url]').forEach((el) => {
      el.href = '/api/sso/start';
    });

    const pending = (user.status || 'active') === 'pending';
    const pendingNote = $('#pendingNote');
    if (pendingNote) pendingNote.classList.toggle('hidden', !pending);
    if (pending) {
      $$('[data-ai-url]').forEach((el) => {
        el.href = '/dashboard';
        el.classList.add('disabled');
        el.setAttribute('aria-disabled', 'true');
        el.textContent = 'Awaiting approval';
      });
    }

    const copy = $('#copyId');
    if (copy) {
      copy.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(user.id || '');
          copy.textContent = 'Copied';
          setTimeout(() => (copy.textContent = 'Copy ID'), 1600);
        } catch {
          toast('Copy failed — ID manually select karein.', 'err');
        }
      });
    }

    const out = $('#signOut');
    if (out) {
      out.addEventListener('click', async () => {
        try {
          await api('/api/signout', { method: 'POST', body: {} });
        } finally {
          location.replace('/access?mode=signin');
        }
      });
    }

    if (new URLSearchParams(location.search).get('new') === '1') {
      toast(
        pending ? `ID ${user.id} bana di gayi — admin approval ke baad AI khul jaye ga.` : `Welcome aboard — your access ID is ${user.id}`,
        'ok',
      );
    }
  }

  /* ── languages + currencies (the public site) ────────────────────────────
     Prices are written once in USD; every other currency is converted from it.
     Every string lives in the language file next to this one, so a new
     language is a single dictionary entry. */
  const PLAN_USD = { starter: 0, basic: 15, power: 39, lifetime: 149 };
  const SITE = window.SEAS_SITE || {
    languages: [{ code: 'en', label: 'English', locale: 'en-US', dir: 'ltr' }],
    currencies: [['USD', 1]],
    strings: {},
  };
  const storeGet = (key, fallback) => {
    try {
      return localStorage.getItem(key) || fallback;
    } catch {
      return fallback;
    }
  };
  const storeSet = (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* private mode */
    }
  };

  const langByCode = (code) => SITE.languages.find((l) => l.code === code) || SITE.languages[0];
  const curByCode = (code) => SITE.currencies.find((c) => c[0] === code) || SITE.currencies[0];

  function detectLang() {
    const saved = storeGet('seas.lang', '');
    if (saved && SITE.languages.some((l) => l.code === saved)) return saved;
    const nav = (navigator.languages || [navigator.language || 'en']).map((l) => String(l).toLowerCase());
    for (const code of nav) {
      const hit = SITE.languages.find((l) => code === l.code || code.startsWith(l.code + '-'));
      if (hit) return hit.code;
    }
    return 'en';
  }

  function detectCurrency() {
    const saved = storeGet('seas.cur', '').toUpperCase();
    if (saved && SITE.currencies.some((c) => c[0] === saved)) return saved;
    const nav = String(navigator.language || '').split('-')[1];
    if (nav && SITE.currencies.some((c) => c[0] === nav.toUpperCase())) return nav.toUpperCase();
    return 'USD';
  }

  const site = { lang: 'en', cur: 'USD' };

  function t(key) {
    const dict = SITE.strings[site.lang] || {};
    const fallback = SITE.strings.en || {};
    return dict[key] || fallback[key] || '';
  }

  /** A USD price in the visitor's currency, rounded to something readable. */
  function money(usd, code = site.cur, locale = langByCode(site.lang).locale) {
    const rate = curByCode(code)[1];
    const raw = usd * rate;
    /* USD is the real price, so it is never rounded; converted amounts get a
       readable step so PKR does not read like 4,185. */
    const step = code === 'USD' ? 1 : raw >= 100000 ? 1000 : raw >= 10000 ? 500 : raw >= 1000 ? 100 : raw >= 100 ? 5 : 1;
    const value = Math.max(step, Math.round(raw / step) * step);
    try {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: code,
        maximumFractionDigits: 0,
        numberingSystem: 'latn',
      }).format(value);
    } catch {
      return `${code} ${value}`;
    }
  }

  function paintPrices() {
    $$('[data-price]').forEach((el) => {
      const usd = PLAN_USD[el.dataset.price];
      if (usd === undefined) return;
      el.textContent = usd === 0 ? t('p.free') : money(usd);
    });
    $$('[data-usd]').forEach((el) => {
      const usd = PLAN_USD[el.dataset.usd];
      el.textContent = !usd || site.cur === 'USD' ? '' : `≈ ${money(usd, 'USD', 'en-US')} USD`;
    });
    $$('.st-plan .st-price').forEach((row) => {
      const usd = PLAN_USD[(row.querySelector('[data-price]') || {}).dataset?.price];
      const per = row.querySelector('.st-per');
      if (per) per.hidden = usd === 0;
    });
  }

  function fillSelects() {
    $$('[data-lang-select]').forEach((sel) => {
      sel.innerHTML = SITE.languages
        .map((l) => `<option value="${l.code}">${l.label}</option>`)
        .join('');
      sel.value = site.lang;
      sel.addEventListener('change', () => applyLang(sel.value));
    });
    $$('[data-cur-select]').forEach((sel) => {
      sel.innerHTML = SITE.currencies.map((c) => `<option value="${c[0]}">${c[0]}</option>`).join('');
      sel.value = site.cur;
      sel.addEventListener('change', () => applyCurrency(sel.value));
    });
    /* Keep the nav select and the pricing select on the same currency. */
    $$('[data-lang-select], [data-cur-select]').forEach((sel) => {
      sel.dataset.bound = '1';
    });
  }

  function applyLang(code) {
    const lang = langByCode(code);
    site.lang = lang.code;
    storeSet('seas.lang', site.lang);
    document.documentElement.lang = site.lang;
    document.documentElement.dir = lang.dir;
    $$('[data-i18n]').forEach((el) => {
      const value = t(el.dataset.i18n);
      if (value) el.textContent = value;
    });
    $$('[data-i18n-html]').forEach((el) => {
      const value = t(el.dataset.i18nHtml);
      if (value) el.innerHTML = value;
    });
    $$('[data-feats]').forEach((ul) => {
      const value = t(ul.dataset.feats);
      if (!value) return;
      ul.innerHTML = value.split('|').map((line) => `<li>${line.trim()}</li>`).join('');
    });
    $$('[data-lang-select]').forEach((sel) => (sel.value = site.lang));
    paintPrices();
  }

  function applyCurrency(code) {
    site.cur = curByCode(String(code).toUpperCase())[0];
    storeSet('seas.cur', site.cur);
    $$('[data-cur-select]').forEach((sel) => (sel.value = site.cur));
    paintPrices();
  }

  function initSiteLocale() {
    if (!window.SEAS_SITE) return;
    site.cur = detectCurrency();
    fillSelects();
    applyLang(detectLang());
  }

  function initInstallButton() {
    const btn = $('[data-install]');
    if (!btn) return;
    let prompt = null;
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      prompt = event;
      btn.hidden = false;
    });
    btn.addEventListener('click', async () => {
      if (!prompt) return;
      prompt.prompt();
      try {
        await prompt.userChoice;
      } catch {
        /* dismissed */
      }
      prompt = null;
      btn.hidden = true;
    });
    window.addEventListener('appinstalled', () => (btn.hidden = true));
  }

  /* Admin-managed prices, exchange rates, homepage cards and downloads. */
  function applyRemoteConfig() {
    if (!config) return;
    const pricing = config.pricing || {};
    Object.keys(PLAN_USD).forEach((plan) => {
      const value = Number(pricing[plan]);
      if (Number.isFinite(value) && value >= 0) PLAN_USD[plan] = value;
    });
    const rates = config.rates || {};
    SITE.currencies.forEach((currency) => {
      const value = Number(rates[currency[0]]);
      if (currency[0] !== 'USD' && Number.isFinite(value) && value > 0) currency[1] = value;
    });
    paintPrices();
    paintHomeStats();
  }

  function paintHomeStats() {
    const host = $('[data-home-stats]');
    if (!host || !config) return;
    const cards = Array.isArray(config.homeStats) ? config.homeStats.filter((c) => c && (c.label || c.value)) : [];
    if (!cards.length) return;
    host.innerHTML = cards
      .slice(0, 6)
      .map((c) => `<div class="st-statcard"><b>${esc(c.value || '—')}</b><span>${esc(c.label || '')}</span>${c.note ? `<em>${esc(c.note)}</em>` : ''}</div>`)
      .join('');
  }

  async function loadDownloads() {
    const host = $('#dlList');
    if (!host) return;
    try {
      const data = await api('/api/files');
      const files = (data.files || []).filter((f) => f && f.id);
      if (!files.length) return;
      const cards = files
        .slice(0, 12)
        .map((f) => {
          const mb = Number(f.size) / 1048576;
          return `<article class="st-dl">
            <span class="st-dl-badge">${esc(String(f.platform || f.folder || 'FILE').slice(0, 3).toUpperCase())}</span>
            <h3>${esc(f.name)}</h3>
            <p>${f.version ? `v${esc(f.version)} · ` : ''}${mb >= 1 ? mb.toFixed(1) : Math.max(0.01, mb).toFixed(2)} MB</p>
            <a class="st-dl-link" href="/download/${encodeURIComponent(f.id)}" download>Download ↓</a>
          </article>`;
        })
        .join('');
      host.innerHTML = cards || '<p class="st-fine">Abhi koi file publish nahi hui — admin panel se upload karne par yahan aa jayegi.</p>';
    } catch {
      host.innerHTML = '<p class="st-fine">Download list load nahi ho saki — page refresh karein.</p>';
    }
  }

  function initQuoteForm() {
    const form = $('#quoteForm');
    if (!form) return;
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const note = $('#quoteNote');
      const btn = form.querySelector('button[type="submit"]');
      if (note) note.textContent = '';
      btn.disabled = true;
      btn.textContent = 'Sending…';
      try {
        const data = Object.fromEntries(new FormData(form).entries());
        await api('/api/quote', { method: 'POST', body: data });
        form.reset();
        if (note) note.textContent = 'Shukriya! Team ek working day mein rabta karegi.';
        toast('Quote request bhej di gayi — team rabta karegi.', 'ok');
      } catch (err) {
        if (note) note.textContent = err.message;
      } finally {
        btn.disabled = false;
        btn.textContent = 'Send request';
      }
    });
  }

  async function initHome() {
    initSiteLocale();
    initInstallButton();
    await loadConfig();
    applyRemoteConfig();
    initQuoteForm();
    await loadDownloads();
    const year = $('#year');
    if (year) year.textContent = new Date().getFullYear();
    // Live check: if the visitor already has a session, the header offers the dashboard.
    try {
      const me = await api('/api/me');
      $$('[data-session-link]').forEach((el) => {
        el.textContent = 'My dashboard';
        el.href = '/dashboard';
      });
      const hello = $('[data-session-name]');
      if (hello && me.user) hello.textContent = me.user.name;
    } catch {
      /* anonymous visitor */
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    if (page === 'home') await initHome();
    if (page === 'access') {
      await loadConfig();
      await initAccess();
    }
    if (page === 'dash') {
      await loadConfig();
      await initDashboard();
    }
  });
})();
