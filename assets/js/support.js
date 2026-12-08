/* ══════════════════════════════════════════════
   support.js — the real support desk
   Every contact comes from the live site config, so
   the admin console can change numbers without a
   rebuild: WhatsApp, two phone lines, email, website.
   ══════════════════════════════════════════════ */

import { site } from './config.js';

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const digits = (s) => String(s || '').replace(/[^\d]/g, '');

export function supportInfo() {
  const s = site.support || {};
  const rawCalls = Array.isArray(s.calls) ? s.calls : [s.calls];
  const calls = rawCalls.map((c) => String(c || '').trim()).filter(Boolean);
  const wa = digits(s.whatsapp || calls[0]);
  const email = String(s.email || '').trim();
  return {
    wa,
    waLink: wa
      ? `https://wa.me/${wa}?text=${encodeURIComponent('Assalam o Alaikum — Seas AI ke bare mein baat karni hai.')}`
      : '',
    calls: calls.map((c) => ({ label: c, href: `tel:+${digits(c)}` })),
    email,
    mailLink: email ? `mailto:${email}?subject=${encodeURIComponent('Seas AI support')}` : '',
    site: String(s.site || '').trim(),
    hours: String(s.hours || '').trim(),
  };
}

export function renderSupport() {
  const grid = document.querySelector('#supportGrid');
  if (!grid) return;
  const info = supportInfo();

  const cards = [
    info.waLink && { k: 'WhatsApp', v: info.wa, href: info.waLink, ic: 'WA', note: 'Sab se tez — seedha chat karein' },
    ...info.calls.map((c, i) => ({
      k: i ? `Call ${i + 1}` : 'Call',
      v: c.label,
      href: c.href,
      ic: '☎',
      note: i ? 'Doosra number' : 'Direct line',
    })),
    info.mailLink && { k: 'Email', v: info.email, href: info.mailLink, ic: '@', note: 'Details, documents, invoices' },
    info.site && {
      k: 'Website',
      v: info.site.replace(/^https?:\/\//, '').replace(/\/$/, ''),
      href: info.site,
      ic: 'WEB',
      note: 'Bukhari Brothers Tech Solutions',
    },
  ].filter(Boolean);

  grid.innerHTML = cards
    .map(
      (c) => `<a class="support-card" href="${esc(c.href)}"${c.href.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>
        <i>${esc(c.ic)}</i>
        <div><b>${esc(c.k)}</b><span>${esc(c.v)}</span><em>${esc(c.note)}</em></div>
      </a>`
    )
    .join('');

  const hours = document.querySelector('#supportHours');
  if (hours) hours.textContent = info.hours ? `Support hours: ${info.hours} · WhatsApp par message 24/7` : '';

  const footMail = document.querySelector('#supportMail');
  if (footMail && info.mailLink) {
    footMail.href = info.mailLink;
    footMail.classList.remove('is-hidden');
  }
  const gateWa = document.querySelector('#gateWa');
  if (gateWa && info.waLink) gateWa.href = info.waLink;
}

export function bindSupport() {
  renderSupport();
}
