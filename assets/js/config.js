/* ══════════════════════════════════════════════
   config.js — live site settings
   The admin console (Cloudflare) writes one config
   document; the app reads it here: support contacts,
   Google sign-in rules, enabled characters, awareness
   defaults and the announcement banner.
   ══════════════════════════════════════════════ */

const CACHE_KEY = 'seas.site.v1';

export const DEFAULT_SITE = {
  support: {
    whatsapp: '923126417088',
    calls: ['0312-6417088', '0320-8450372'],
    email: 'infobukharibrothertechsolution@gmail.com',
    site: 'https://bukharibrotherstechsolutions.com/',
    hours: 'Mon – Sat · 10:00 – 19:00 PKT',
  },
  auth: { requireLogin: true, googleClientId: '', portalUrl: '' },
  modes: {
    enabled: ['jarvis', 'assistant', 'mentor', 'friend', 'listener', 'gf'],
    default: 'jarvis',
  },
  awareness: { greet: true, idle: true, idleMin: 4, follow: true, wellness: true, clock: true },
  announcement: { active: false, text: '' },
};

export const site = structuredClone(DEFAULT_SITE);

const merge = (base, extra) => {
  if (!extra || typeof extra !== 'object') return base;
  for (const [k, v] of Object.entries(extra)) {
    if (v == null) continue;
    if (Array.isArray(v)) base[k] = v.slice();
    else if (typeof v === 'object') base[k] = merge(base[k] && typeof base[k] === 'object' ? base[k] : {}, v);
    else base[k] = v;
  }
  return base;
};

export function applySite(cfg) {
  merge(site, cfg);
  return site;
}

/** Same-origin worker first, the published worker for the desktop shell. */
export async function loadSite() {
  const bases = [''];
  try {
    const cfg = await (await fetch('cloud.json', { cache: 'no-store' })).json();
    const url = String(cfg?.url || '').replace(/\/+$/, '');
    if (url && !location.origin.startsWith(url)) bases.push(url);
  } catch {
    /* no cloud.json (web build) */
  }
  if (!/^https?:$/.test(location.protocol) && !bases.includes('https://seas-ai-local.syedarida1673.workers.dev')) {
    bases.push('https://seas-ai-local.syedarida1673.workers.dev');
  }

  for (const base of bases) {
    try {
      const res = await fetch(`${base}/api/site-config`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) continue;
      const data = await res.json();
      if (!data || typeof data !== 'object' || data.error) continue;
      applySite(data);
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(site));
      } catch {
        /* private mode */
      }
      return { base, cfg: site, live: true };
    } catch {
      /* try the next origin */
    }
  }

  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (cached) applySite(cached);
  } catch {
    /* first run, no cache */
  }
  return { base: bases[bases.length - 1] || '', cfg: site, live: false };
}
