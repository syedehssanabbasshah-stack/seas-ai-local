/* ══════════════════════════════════════════════
   avatar.js — the character core
   The male and the female character from the
   Seas AI page, redrawn for this theme:
   three looks (hologram / character / dots),
   hair physics, blinking, breathing, lip-sync,
   eye tracking, listening and thinking cues.
   ══════════════════════════════════════════════ */

import { voiceSync } from './voice.js?v=8';

const TAU = Math.PI * 2;
const rnd = Math.random;
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (x, a, b) => (Number.isFinite(x) ? Math.max(a, Math.min(b, x)) : 0);

function hexA(hex, alpha) {
  const m = String(hex || '#2bd7f0').trim().match(/^#([\da-f]{6})$/i);
  if (!m) return `rgba(43,215,240,${alpha})`;
  const n = parseInt(m[1], 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/* ─────────────── the two characters ─────────────── */

const LOOK = {
  female: {
    hair: ['#3a2580', '#7a5ae0', '#ff9fe0'], tips: true, skin: ['#fff0e6', '#f6cdb8'],
    eye: '#8d7bff', eyeLo: '#2a1a66', lash: 4.4, eyeW: 14.5, eyeH: 16.5,
    face: { cheek: 46, chin: 72, jaw: 28 }, cloth: ['#171b40', '#2f3572'], brow: '#3a2a70', blush: 0.42, glow: 0,
  },
  male: {
    hair: ['#c9d6ea', '#f4f9ff', '#9fc2ff'], tips: false, skin: ['#fde7d9', '#edc2a8'],
    eye: '#4cc2ff', eyeLo: '#0d3b9a', lash: 3.4, eyeW: 13.5, eyeH: 13,
    face: { cheek: 56, chin: 82, jaw: 44 }, cloth: ['#090b11', '#1c2230'], brow: '#b9c6de', blush: 0.08, glow: 1,
  },
};

const HOLO = {
  female: { mid: '#ff9de6', warm: '#ffb36b', glow: '#9a5cff', cool: '#c9a8ff', deep: '#1a0b3a', face: ['#1d1042', '#341d78'], cheek: 50, chin: 78, jaw: 28 },
  male: { mid: '#8fe3ff', warm: '#cfe9ff', glow: '#4a86ff', cool: '#7fb0ff', deep: '#06122e', face: ['#0a1a3c', '#16306b'], cheek: 54, chin: 84, jaw: 40 },
};

const BODY = {
  female: [
    ['M', -15, 68, 'C', -15, 84, -16, 94, -17, 100],
    ['M', -17, 100, 'C', -40, 110, -95, 116, -124, 150, 'C', -140, 170, -146, 235, -152, 300],
    ['M', -100, 128, 'C', -112, 170, -116, 235, -118, 300],
    ['M', -17, 100, 'C', -22, 130, -14, 160, 0, 196],
    ['M', -20, 128, 'C', -52, 128, -74, 150, -70, 176, 'C', -66, 196, -40, 204, 0, 196],
    ['M', -14, 150, 'C', -34, 152, -48, 166, -44, 184, 'C', -40, 198, -22, 206, 0, 206],
    ['M', -70, 176, 'C', -84, 210, -88, 250, -90, 300],
    ['M', -40, 104, 'C', -58, 118, -70, 136, -74, 150],
    ['M', 0, 206, 'L', 0, 300],
  ],
  male: [
    ['M', -18, 64, 'C', -18, 84, -20, 94, -20, 98],
    ['M', -20, 98, 'C', -50, 108, -110, 112, -146, 146, 'C', -164, 166, -170, 230, -172, 300],
    ['M', -20, 64, 'L', -38, 70, 'L', -44, 112, 'L', -12, 150],
    ['M', 0, 104, 'L', 0, 300],
    ['M', -12, 150, 'C', -50, 150, -80, 160, -100, 190],
    ['M', -116, 126, 'C', -130, 176, -134, 236, -136, 300],
    ['M', -12, 196, 'C', -46, 196, -70, 210, -84, 236],
    ['M', -90, 150, 'L', -110, 200],
  ],
};

/* ─────────────── hair: chains that really swing ─────────────── */

function mkStrand(o) {
  const s = Object.assign({ n: 8, stiff: 0.08, w: 20, layer: 'back' }, o);
  s.p = [];
  s.o = [];
  s.init = false;
  return s;
}

function buildHoloHair(kind) {
  const S = [];
  if (kind === 'female') {
    for (let i = 0; i < 34; i++) {
      const x = -54 + i * 3.2;
      S.push(mkStrand({ layer: 'back', rx: x, ry: -70 + Math.abs(x) * 0.32, len: 190 + rnd() * 80, n: 11, dir: (x / 54) * 0.42 + (rnd() - 0.5) * 0.1, stiff: 0.04 + rnd() * 0.025, tone: rnd(), wv: 1 }));
    }
    for (const sx of [-1, 1]) {
      for (let j = 0; j < 10; j++) {
        S.push(mkStrand({ layer: 'side', rx: sx * (36 + j * 2.2), ry: -52 + j * 2.5, len: 130 + rnd() * 70, n: 10, dir: sx * (0.12 + j * 0.02), stiff: 0.06, tone: rnd(), wv: 1 }));
      }
    }
    for (let i = 0; i < 14; i++) {
      const x = -30 + i * 4.6;
      S.push(mkStrand({ layer: 'fringe', rx: x, ry: -66, len: 40 + rnd() * 26, n: 7, dir: (x >= 0 ? 1 : -1) * (0.12 + (Math.abs(x) / 30) * 0.3), stiff: 0.16, grav: 0.22, tone: rnd(), wv: 1 }));
    }
  } else {
    for (let i = 0; i < 34; i++) {
      const x = -60 + i * 3.5;
      S.push(mkStrand({ layer: 'spike', rx: x, ry: -66 + Math.abs(x) * 0.2, len: 36 + rnd() * 44, n: 5, dir: Math.PI - (x / 60) * 1.15 + (rnd() - 0.5) * 0.35, stiff: 0.3, grav: 0.04, tone: rnd() }));
    }
    for (const sx of [-1, 1]) {
      for (let j = 0; j < 6; j++) {
        S.push(mkStrand({ layer: 'side', rx: sx * (54 + j), ry: -40 + j * 6, len: 26 + rnd() * 18, n: 4, dir: sx * (0.9 - j * 0.1), stiff: 0.3, grav: 0.02, tone: rnd() }));
      }
    }
    for (let i = 0; i < 8; i++) {
      const x = -28 + i * 8;
      S.push(mkStrand({ layer: 'fringe', rx: x, ry: -62, len: 34 + rnd() * 14, n: 5, dir: (x / 28) * 0.5, stiff: 0.22, tone: rnd() }));
    }
  }
  return S;
}

/* ─────────────── dot cloud: the same face, drawn in light points ─────────────── */

function buildDots(kind) {
  const pts = [];
  const female = kind === 'female';
  const add = (x, y, t) => pts.push({ x, y, t, s: 0.8 + rnd() * 1.7, o: 0.35 + rnd() * 0.65 });
  const rx = female ? 54 : 56;
  const ry = female ? 74 : 78;
  for (let i = 0; i < 700; i++) {
    const a = rnd() * TAU;
    const r = Math.sqrt(rnd());
    const x = Math.cos(a) * rx * r;
    const y = Math.sin(a) * ry * r - 4;
    if (y > 66) continue; // keep the chin line clean
    add(x, y, 0);
  }
  // hair shell
  for (let i = 0; i < 700; i++) {
    const a = Math.PI + rnd() * Math.PI;
    const rx2 = rx + (female ? 12 : 8) + rnd() * (female ? 34 : 22);
    const ry2 = ry + (female ? 20 : 12) + rnd() * (female ? 40 : 24);
    const x = Math.cos(a) * rx2;
    const y = Math.sin(a) * ry2 - (female ? 14 : 18) - rnd() * 22;
    if (y > 10) continue;
    add(x, y, 1);
  }
  // long side hair
  const lock = female ? 320 : 120;
  for (let i = 0; i < lock; i++) {
    const side = rnd() < 0.5 ? -1 : 1;
    const t = rnd();
    const spread = 1 + Math.sin(t * 4 + side) * 0.22;
    add(side * (rx + 10 + t * 26) * spread, -30 + t * (female ? 250 : 110), 1);
  }
  // shoulders
  for (let i = 0; i < 620; i++) {
    const x = (rnd() - 0.5) * 330;
    const edge = 96 + Math.abs(x) * 0.28;
    const y = edge + rnd() * (300 - edge);
    add(x, y, 2);
  }
  return pts;
}

export class Avatar {
  constructor(canvas, { gender = 'female', look = 'holo' } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.gender = gender === 'male' ? 'male' : 'female';
    this.look = ['holo', 'char', 'dots'].includes(look) ? look : 'holo';
    this.mode = 'idle';
    this.mood = '';
    this.holoHair = { female: buildHoloHair('female'), male: buildHoloHair('male') };
    this.dots = { female: buildDots('female'), male: buildDots('male') };
    this.sm = { smile: 0.3, brow: 0, btilt: 0, eyeOpen: 1, mouth: 0, blush: 0.3, gx: 0, gy: 0, tilt: 0 };
    this.t0 = performance.now();
    this.last = this.t0;
    this.blinkAt = 1.5;
    this.blinkT = -1;
    this.dbl = false;
    this.mx = 0;
    this.my = 0;
    this.mouseAt = 0;
    this.sacc = 0;
    this.sacX = 0;
    this.sacY = 0;
    this.react = 0;
    this.reactAt = 0;
    this.prev = 'idle';
    this.nod = 0;
    this.env = 0;
    this.envT = 0;
    this.w = 0;
    this.h = 0;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    if (canvas.parentElement) {
      canvas.parentElement.addEventListener('pointermove', (e) => this.pointer(e));
      canvas.parentElement.addEventListener('pointerdown', (e) => {
        if (e.target.closest && e.target.closest('button')) return;
        this.react = 1;
        this.reactAt = performance.now();
        this.blinkT = 0;
      });
    }
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  pointer(e) {
    const host = this.canvas.parentElement;
    if (!host) return;
    const r = host.getBoundingClientRect();
    if (r.width < 20 || r.height < 20) return;
    this.mx = clamp((e.clientX - (r.left + r.width / 2)) / (r.width / 2), -1.4, 1.4);
    this.my = clamp((e.clientY - (r.top + r.height * 0.35)) / (r.height / 2), -1.2, 1.2);
    this.mouseAt = performance.now();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || 320;
    const h = this.canvas.clientHeight || 300;
    this.canvas.width = Math.max(80, Math.round(w * dpr));
    this.canvas.height = Math.max(80, Math.round(h * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w;
    this.h = h;
    this.dpr = dpr;
  }

  setGender(gender) {
    this.gender = gender === 'male' ? 'male' : 'female';
  }

  setLook(look) {
    this.look = ['holo', 'char', 'dots'].includes(look) ? look : 'holo';
  }

  setMode(mode) {
    this.mode = ['idle', 'listening', 'thinking', 'speaking', 'sleep'].includes(mode) ? mode : 'idle';
  }

  setMood(mood) {
    this.mood = mood || '';
  }

  accent() {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--cyan').trim();
    return v || '#2bd7f0';
  }

  /* ── head transform helper ── */
  headMap(H, x, y) {
    const px = x;
    const py = y - 70;
    const c = Math.cos(H.a);
    const s = Math.sin(H.a);
    return [px * c - py * s + H.x, px * s + py * c + 70 + H.y];
  }

  /* the head sits on the neck, not inside the chest */
  applyHead(g, H) {
    g.translate(H.x, 70 + H.y);
    g.rotate(H.a);
    g.translate(0, -70);
  }

  /* one tapered lock of hair through a list of anchors */
  lock(g, pts, w0, w1, phase = 0, t = 0, sway = 0) {
    const n = pts.length;
    const anchors = pts.map((p, i) => {
      const u = i / (n - 1);
      const sw = Math.sin(t * 1.1 + phase + i * 0.6) * sway * u * u;
      const sv = Math.cos(t * 0.9 + phase + i * 0.4) * sway * 0.25 * u * u;
      return [p[0] + sw, p[1] + sv];
    });
    const out = [];
    const seg = 14;
    const cr = (a, b, c, d, u) => {
      const u2 = u * u, u3 = u2 * u;
      return 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
    };
    for (let i = 0; i < n - 1; i++) {
      const p0 = anchors[i - 1] || anchors[i];
      const p1 = anchors[i];
      const p2 = anchors[i + 1];
      const p3 = anchors[i + 2] || anchors[i + 1];
      for (let j = 0; j <= seg; j++) {
        if (i > 0 && j === 0) continue;
        const u = j / seg;
        out.push([cr(p0[0], p1[0], p2[0], p3[0], u), cr(p0[1], p1[1], p2[1], p3[1], u)]);
      }
    }
    const N = out.length;
    const left = [], right = [];
    for (let i = 0; i < N; i++) {
      const a = out[Math.max(0, i - 1)];
      const b = out[Math.min(N - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const d = Math.hypot(dx, dy) || 1;
      const nx = -dy / d, ny = dx / d;
      const u = i / (N - 1);
      const w = w0 + (w1 - w0) * Math.pow(u, 0.75);
      left.push([out[i][0] + nx * w, out[i][1] + ny * w]);
      right.push([out[i][0] - nx * w, out[i][1] - ny * w]);
    }
    g.beginPath();
    g.moveTo(left[0][0], left[0][1]);
    for (let i = 1; i < N; i++) g.lineTo(left[i][0], left[i][1]);
    for (let i = N - 1; i >= 0; i--) g.lineTo(right[i][0], right[i][1]);
    g.closePath();
    this._lockMid = out;
  }

  sheen(g, color, width) {
    const p = this._lockMid;
    if (!p) return;
    g.save();
    g.globalAlpha = 0.5;
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length; i++) g.lineTo(p[i][0], p[i][1]);
    g.stroke();
    g.restore();
  }

  /* ── physics ── */
  stepStrand(g, s, H, wind, k) {
    const root = this.headMap(H, s.rx, s.ry);
    const seg = s.len / (s.n - 1);
    const th = s.dir + H.a;
    const tx = (i) => root[0] + Math.sin(th) * seg * i;
    const ty = (i) => root[1] + Math.cos(th) * seg * i;

    if (!s.init) {
      for (let i = 0; i < s.n; i++) {
        s.p[i] = [tx(i), ty(i)];
        s.o[i] = [tx(i), ty(i)];
      }
      s.init = true;
    }
    s.p[0] = root;
    s.o[0] = root.slice();

    const grav = s.grav != null ? s.grav : s.layer === 'ahoge' ? -0.08 : s.layer === 'fringe' ? 0.14 : 0.34;
    for (let i = 1; i < s.n; i++) {
      const p = s.p[i];
      const o = s.o[i];
      const vx = (p[0] - o[0]) * 0.93;
      const vy = (p[1] - o[1]) * 0.93;
      o[0] = p[0];
      o[1] = p[1];
      p[0] += vx + wind * (0.25 + i / s.n) * (s.layer === 'fringe' ? 0.5 : 1);
      p[1] += vy + grav;
      const q = s.stiff * (1 - (0.45 * i) / s.n) * k;
      p[0] += (tx(i) - p[0]) * q;
      p[1] += (ty(i) - p[1]) * q;
    }
    for (let it = 0; it < 3; it++) {
      for (let i = 1; i < s.n; i++) {
        const a = s.p[i - 1];
        const b = s.p[i];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const d = Math.hypot(dx, dy) || 1;
        const diff = (d - seg) / d;
        if (i === 1) {
          b[0] -= dx * diff;
          b[1] -= dy * diff;
        } else {
          a[0] += dx * diff * 0.5;
          a[1] += dy * diff * 0.5;
          b[0] -= dx * diff * 0.5;
          b[1] -= dy * diff * 0.5;
        }
      }
    }
  }

  /* ── filled hair strand (character look) ── */
  drawStrand(g, s, L) {
    const n = s.n;
    const P = s.p;
    const left = [];
    const right = [];
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)];
      const b = P[Math.min(n - 1, i + 1)];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const d = Math.hypot(dx, dy) || 1;
      const nx = -dy / d;
      const ny = dx / d;
      const w = s.w * Math.pow(1 - i / (n - 1), 1.05) * 0.5 + 0.35;
      left.push([P[i][0] + nx * w, P[i][1] + ny * w]);
      right.push([P[i][0] - nx * w, P[i][1] - ny * w]);
    }
    g.beginPath();
    g.moveTo(left[0][0], left[0][1]);
    for (let i = 1; i < n; i++) {
      const mx = (left[i - 1][0] + left[i][0]) / 2;
      const my = (left[i - 1][1] + left[i][1]) / 2;
      g.quadraticCurveTo(left[i - 1][0], left[i - 1][1], mx, my);
    }
    g.lineTo(left[n - 1][0], left[n - 1][1]);
    g.lineTo(right[n - 1][0], right[n - 1][1]);
    for (let i = n - 1; i > 0; i--) {
      const mx = (right[i][0] + right[i - 1][0]) / 2;
      const my = (right[i][1] + right[i - 1][1]) / 2;
      g.quadraticCurveTo(right[i][0], right[i][1], mx, my);
    }
    g.lineTo(right[0][0], right[0][1]);
    g.closePath();
    const gr = g.createLinearGradient(P[0][0], P[0][1], P[n - 1][0], P[n - 1][1]);
    gr.addColorStop(0, L.hair[0]);
    gr.addColorStop(0.55, s.tone > 0.55 ? L.hair[1] : L.hair[0]);
    gr.addColorStop(1, L.tips || s.tone > 0.7 ? L.hair[2] : L.hair[1]);
    g.fillStyle = gr;
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.10)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(P[0][0], P[0][1]);
    for (let i = 1; i < n; i++) g.lineTo(P[i][0], P[i][1]);
    g.stroke();
  }

  ell(g, x, y, rx, ry, rot) {
    g.beginPath();
    g.ellipse(x, y, rx, ry, rot || 0, 0, TAU);
  }

  /* ── body (character look) ── */
  drawBody(g, L, H, acc, breath, glow) {
    g.save();
    g.translate(0, breath);
    const nk = g.createLinearGradient(0, 60, 0, 110);
    nk.addColorStop(0, L.skin[1]);
    nk.addColorStop(1, L.skin[1]);
    g.fillStyle = nk;
    g.beginPath();
    g.moveTo(-17, 52);
    g.lineTo(-19, 104);
    g.lineTo(19, 104);
    g.lineTo(17, 52);
    g.closePath();
    g.fill();

    const hg = g.createLinearGradient(0, 96, 0, 300);
    hg.addColorStop(0, L.cloth[1]);
    hg.addColorStop(1, L.cloth[0]);
    g.fillStyle = hg;
    g.beginPath();
    g.moveTo(-170, 300);
    g.lineTo(-146, 176);
    g.bezierCurveTo(-120, 122, -62, 104, -22, 98);
    g.lineTo(22, 98);
    g.bezierCurveTo(62, 104, 120, 122, 146, 176);
    g.lineTo(170, 300);
    g.closePath();
    g.fill();
    g.strokeStyle = hexA(acc, 0.55);
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(-146, 176);
    g.bezierCurveTo(-120, 122, -62, 104, -22, 98);
    g.moveTo(22, 98);
    g.bezierCurveTo(62, 104, 120, 122, 146, 176);
    g.stroke();

    if (L.glow) {
      // black high-collar jacket
      g.fillStyle = '#07090e';
      for (const sx of [-1, 1]) {
        g.beginPath();
        g.moveTo(sx * 10, 60);
        g.lineTo(sx * 40, 66);
        g.lineTo(sx * 50, 112);
        g.lineTo(sx * 14, 150);
        g.lineTo(sx * 10, 100);
        g.closePath();
        g.fill();
      }
      g.strokeStyle = 'rgba(120,160,255,.35)';
      g.lineWidth = 1.6;
      for (const sx of [-1, 1]) {
        g.beginPath();
        g.moveTo(sx * 40, 66);
        g.lineTo(sx * 50, 112);
        g.lineTo(sx * 14, 150);
        g.stroke();
      }
      g.strokeStyle = 'rgba(255,255,255,.18)';
      g.beginPath();
      g.moveTo(0, 104);
      g.lineTo(0, 300);
      g.stroke();
      g.fillStyle = hexA(acc, 0.7);
      for (const y of [150, 190, 230]) {
        this.ell(g, 0, y, 2.6, 2.6);
        g.fill();
      }
    } else {
      g.fillStyle = L.skin[1];
      g.beginPath();
      g.moveTo(-24, 98);
      g.quadraticCurveTo(0, 140, 24, 98);
      g.closePath();
      g.fill();
      g.strokeStyle = hexA(acc, 0.8);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-26, 99);
      g.quadraticCurveTo(0, 146, 26, 99);
      g.stroke();
      // ribbon bow at the neckline
      g.fillStyle = '#ff7fc8';
      g.beginPath();
      g.moveTo(0, 122);
      g.quadraticCurveTo(-26, 100, -30, 126);
      g.quadraticCurveTo(-18, 132, 0, 122);
      g.fill();
      g.beginPath();
      g.moveTo(0, 122);
      g.quadraticCurveTo(26, 100, 30, 126);
      g.quadraticCurveTo(18, 132, 0, 122);
      g.fill();
      g.fillStyle = '#ff4fae';
      this.ell(g, 0, 122, 6, 6);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.55)';
      this.ell(g, -2, 120, 2.2, 2.2);
      g.fill();
    }

    // circuit lines on the chest (glow with activity)
    g.strokeStyle = hexA(acc, 0.25 + glow * 0.5);
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(-90, 200);
    g.lineTo(-60, 200);
    g.lineTo(-48, 214);
    g.lineTo(-30, 214);
    g.moveTo(90, 200);
    g.lineTo(60, 200);
    g.lineTo(48, 214);
    g.lineTo(30, 214);
    g.stroke();
    g.fillStyle = hexA(acc, 0.5 + glow * 0.5);
    for (const [x, y] of [[-30, 214], [30, 214], [-90, 200], [90, 200]]) {
      this.ell(g, x, y, 2.6, 2.6);
      g.fill();
    }
    g.restore();
  }

  /* ── face ── */
  drawFace(g, L, P, acc, female) {
    const f = L.face;
    g.save();
    // ears
    g.fillStyle = L.skin[1];
    for (const sx of [-1, 1]) {
      this.ell(g, sx * (f.cheek + 1), 6, 6, 10, 0);
      g.fill();
    }
    g.beginPath();
    g.moveTo(0, -74);
    g.bezierCurveTo(46, -74, f.cheek + 4, -36, f.cheek, -4);
    g.bezierCurveTo(f.cheek - 2, f.jaw, 30, f.chin - 4, 0, f.chin);
    g.bezierCurveTo(-30, f.chin - 4, -f.cheek + 2, f.jaw, -f.cheek, -4);
    g.bezierCurveTo(-f.cheek - 4, -36, -46, -74, 0, -74);
    g.closePath();
    const sk = g.createLinearGradient(-50, -60, 50, 80);
    sk.addColorStop(0, L.skin[0]);
    sk.addColorStop(1, L.skin[1]);
    g.fillStyle = sk;
    g.fill();

    g.save();
    g.clip();
    const rim = g.createLinearGradient(30, 0, 70, 0);
    rim.addColorStop(0, 'rgba(0,0,0,0)');
    rim.addColorStop(1, hexA(acc, 0.28));
    g.fillStyle = rim;
    g.fillRect(20, -80, 60, 170);
    const sh = g.createLinearGradient(0, 40, 0, 90);
    sh.addColorStop(0, 'rgba(120,60,50,0)');
    sh.addColorStop(1, 'rgba(120,60,50,.22)');
    g.fillStyle = sh;
    g.fillRect(-70, 30, 140, 70);
    g.restore();

    if (P.blush > 0.02) {
      for (const sx of [-1, 1]) {
        const b = g.createRadialGradient(sx * 36, 28, 0, sx * 36, 28, 17);
        b.addColorStop(0, 'rgba(255,110,130,' + P.blush * 0.55 + ')');
        b.addColorStop(1, 'rgba(255,110,130,0)');
        g.fillStyle = b;
        this.ell(g, sx * 36, 28, 18, 10);
        g.fill();
      }
    }

    g.strokeStyle = 'rgba(150,80,70,.42)';
    g.lineWidth = 1.8;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-1, 22);
    g.quadraticCurveTo(-4, 30, 1, 32);
    g.stroke();
    g.restore();
  }

  drawEye(g, L, sx, P, acc, female) {
    const ex = sx * 22;
    const ey = 2;
    const w = L.eyeW;
    const hh = L.eyeH;
    const o = P.eyeOpen;
    if (L.glow) {
      const gl = g.createRadialGradient(ex, ey, 2, ex, ey, 34);
      gl.addColorStop(0, hexA('#6fd0ff', 0.3 + P.mouth * 0.25));
      gl.addColorStop(1, 'rgba(111,208,255,0)');
      g.fillStyle = gl;
      this.ell(g, ex, ey, 34, 28);
      g.fill();
    }
    g.save();
    g.translate(ex, ey);
    const up = -hh * 1.5 * o - 1;
    const lo = hh * 0.85 * (0.55 + 0.45 * o);
    const path = () => {
      g.beginPath();
      g.moveTo(-w, 1);
      g.bezierCurveTo(-w * 0.6, up, w * 0.6, up, w, 1);
      g.bezierCurveTo(w * 0.6, lo, -w * 0.6, lo, -w, 1);
      g.closePath();
    };
    if (o > 0.08) {
      path();
      g.fillStyle = '#fff';
      g.fill();
      g.save();
      path();
      g.clip();
      const ir = hh * 0.92;
      const ix = clamp(P.gx * 5, -6, 6);
      const iy = clamp(P.gy * 4, -5, 4) - 1;
      const gr = g.createLinearGradient(0, iy - ir, 0, iy + ir);
      gr.addColorStop(0, L.eyeLo || '#14233a');
      gr.addColorStop(0.38, L.eye);
      gr.addColorStop(1, '#e8fdff');
      g.fillStyle = gr;
      this.ell(g, ix, iy, ir * 0.82, ir, 0);
      g.fill();
      g.fillStyle = '#0a1220';
      this.ell(g, ix, iy + 1, ir * 0.46, ir * 0.58, 0);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.96)';
      this.ell(g, ix - ir * 0.3, iy - ir * 0.38, ir * 0.25, ir * 0.28, 0);
      g.fill();
      this.ell(g, ix + ir * 0.3, iy + ir * 0.34, ir * 0.12, ir * 0.12, 0);
      g.fill();
      if (female) {
        g.beginPath();
        const sx0 = ix + ir * 0.38;
        const sy0 = iy - ir * 0.2;
        g.moveTo(sx0, sy0 - ir * 0.2);
        g.lineTo(sx0 + ir * 0.06, sy0 - ir * 0.05);
        g.lineTo(sx0 + ir * 0.2, sy0);
        g.lineTo(sx0 + ir * 0.06, sy0 + ir * 0.05);
        g.lineTo(sx0, sy0 + ir * 0.2);
        g.lineTo(sx0 - ir * 0.06, sy0 + ir * 0.05);
        g.lineTo(sx0 - ir * 0.2, sy0);
        g.lineTo(sx0 - ir * 0.06, sy0 - ir * 0.05);
        g.closePath();
        g.fill();
      }
      g.strokeStyle = 'rgba(20,30,60,.35)';
      g.lineWidth = 1;
      this.ell(g, ix, iy, ir * 0.82, ir, 0);
      g.stroke();
      // eyelid shadow
      const ls = g.createLinearGradient(0, up, 0, up + hh * 0.8);
      ls.addColorStop(0, 'rgba(40,20,40,.25)');
      ls.addColorStop(1, 'rgba(40,20,40,0)');
      g.fillStyle = ls;
      g.fillRect(-w - 2, up - 2, w * 2 + 4, hh * 0.9);
      g.restore();
    }
    // lashes / lid line
    g.strokeStyle = female ? '#241a55' : '#27324f';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = L.lash * (o > 0.08 ? 1 : 1.1);
    g.beginPath();
    g.moveTo(-w - 1, 1.5);
    g.bezierCurveTo(-w * 0.6, up, w * 0.6, up, w + 1, 1.5);
    g.stroke();
    if (female) {
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(sx * (w + 1), 1);
      g.lineTo(sx * (w + 8), -5 - 3 * o);
      g.stroke();
      g.beginPath();
      g.moveTo(sx * (w - 3), up * 0.7 + 1);
      g.lineTo(sx * (w + 3), up * 0.85 - 4);
      g.stroke();
      g.lineWidth = 1.2;
      g.strokeStyle = 'rgba(27,23,64,.55)';
      g.beginPath();
      g.moveTo(-w + 2, 1);
      g.bezierCurveTo(-w * 0.6, lo, w * 0.6, lo, w - 2, 1);
      g.stroke();
    }
    g.restore();
    // brow
    {
      const by = -hh * 1.5 - 13 - P.brow;
      const outerX = ex + sx * w * 1.05;
      const innerX = ex - sx * w * 1.05;
      const outerY = by + 3;
      const innerY = by - P.btilt * 1.1 + (female ? 0 : 2);
      g.save();
      g.strokeStyle = L.brow;
      g.lineCap = 'round';
      g.lineWidth = female ? 2.2 : 4.6;
      g.globalAlpha = 0.95;
      g.beginPath();
      g.moveTo(innerX, innerY);
      g.quadraticCurveTo(ex, by - 5, outerX, outerY);
      g.stroke();
      g.restore();
    }
  }

  drawMouth(g, L, P, female) {
    const open = P.mouth;
    const s = P.smile;
    const w = 8.5 + open * 3 + s * 2.6;
    const cy = 48;
    const cor = -s * 3.2;
    const corR = female ? cor : -s * 5.2;
    const corL = female ? cor : -s * 1.4;
    g.save();
    g.translate(0, cy);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (open < 0.07) {
      g.strokeStyle = female ? '#c2555e' : '#9a4a48';
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(-w, corL);
      g.quadraticCurveTo(0, 3 + s * 8, w, corR);
      g.stroke();
      if (female) {
        g.strokeStyle = 'rgba(255,255,255,.55)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(-w * 0.5, cor + 3.4);
        g.quadraticCurveTo(0, 4 + s * 8, w * 0.4, cor + 3.2);
        g.stroke();
      }
    } else {
      const dn = 3 + open * 15;
      g.beginPath();
      g.moveTo(-w, cor);
      g.quadraticCurveTo(0, -2, w, cor);
      g.quadraticCurveTo(0, dn + s * 4, -w, cor);
      g.closePath();
      g.fillStyle = '#6a1f2c';
      g.fill();
      g.save();
      g.clip();
      g.fillStyle = '#ff8e9b';
      this.ell(g, 0, dn * 0.9, w * 0.55, dn * 0.5);
      g.fill();
      g.fillStyle = '#fff';
      g.fillRect(-w, -3, w * 2, Math.min(4, open * 7));
      g.restore();
      g.strokeStyle = female ? '#c2555e' : '#9a4a48';
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(-w, cor);
      g.quadraticCurveTo(0, -2, w, cor);
      g.quadraticCurveTo(0, dn + s * 4, -w, cor);
      g.stroke();
    }
    g.restore();
  }

  /* ── character hair ── */
  hairGrad(g, L, x0, y0, x1, y1, pink) {
    const grad = g.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, L.hair[0]);
    grad.addColorStop(0.55, L.hair[1]);
    grad.addColorStop(1, pink ? L.hair[2] : L.hair[1]);
    return grad;
  }

  drawCharHairBack(g, L, female, t, H) {
    g.save();
    this.applyHead(g, H);
    const sway = Math.sin(t * 0.9) * 1.4;
    if (female) {
      g.fillStyle = this.hairGrad(g, L, -60, -110, 60, 210, true);
      g.beginPath();
      g.moveTo(0, -100);
      g.bezierCurveTo(60, -100, 92, -62, 98, -4);
      g.bezierCurveTo(102, 58, 96 + sway, 140, 104 + sway, 190);
      g.quadraticCurveTo(64, 200, 48, 168);
      g.lineTo(-48, 168);
      g.quadraticCurveTo(-64, 200, -104 + sway, 190);
      g.bezierCurveTo(-96 + sway, 140, -102, 58, -98, -4);
      g.bezierCurveTo(-92, -62, -60, -100, 0, -100);
      g.closePath();
      g.fill();
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 2; i++) {
          const pts = [
            [sx * (56 + i * 10), -40],
            [sx * (78 + i * 8), 50],
            [sx * (84 + i * 6) + sway, 140],
            [sx * (76 + i * 8) + sway, 196 - i * 20],
          ];
          g.fillStyle = this.hairGrad(g, L, sx * 56, -40, sx * 84, 190, true);
          this.lock(g, pts, 12 - i * 3, 1.4, sx * (1 + i * 0.6), t, 2);
          g.fill();
        }
      }
    } else {
      g.fillStyle = this.hairGrad(g, L, -60, -100, 60, 30, false);
      g.beginPath();
      g.moveTo(0, -102);
      g.bezierCurveTo(44, -102, 64, -72, 66, -16);
      g.lineTo(64, 6);
      g.quadraticCurveTo(40, -4, 30, 14);
      g.lineTo(-30, 14);
      g.quadraticCurveTo(-40, -4, -64, 6);
      g.lineTo(-66, -16);
      g.bezierCurveTo(-64, -72, -44, -102, 0, -102);
      g.closePath();
      g.fill();
    }
    g.restore();
  }

  drawCharHairFront(g, L, female, t) {
    const sway = Math.sin(t * 1.05) * 1.5;
    g.save();
    if (female) {
      const cg = g.createLinearGradient(-64, -104, 64, -10);
      cg.addColorStop(0, L.hair[1]);
      cg.addColorStop(0.42, L.hair[0]);
      cg.addColorStop(0.72, L.hair[0]);
      cg.addColorStop(1, L.hair[1]);
      g.fillStyle = cg;
      g.beginPath();
      g.moveTo(-86, -8);
      g.bezierCurveTo(-88, -64, -44, -100, 0, -100);
      g.bezierCurveTo(44, -100, 88, -64, 86, -8);
      g.bezierCurveTo(76, -20, 58, -44, 32, -52);
      g.quadraticCurveTo(10, -56, 0, -54);
      g.quadraticCurveTo(-10, -56, -32, -52);
      g.bezierCurveTo(-58, -44, -76, -20, -86, -8);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(18,9,44,.35)';
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(0, -104);
      g.lineTo(0, -58);
      g.stroke();

      for (const sx of [-1, 1]) {
        const pts = [
          [sx * 68, -36],
          [sx * 80, 20],
          [sx * 78 + sway * 0.4, 92],
          [sx * 62 + sway * 0.8, 158],
        ];
        g.fillStyle = this.hairGrad(g, L, sx * 68, -36, sx * 62, 158, true);
        this.lock(g, pts, 20, 3, sx * 1.2, t, 1.4);
        g.fill();
        const pts2 = [
          [sx * 58, -30],
          [sx * 64, 40],
          [sx * 62 + sway * 0.6, 108],
        ];
        g.fillStyle = this.hairGrad(g, L, sx * 58, -30, sx * 62, 108, true);
        this.lock(g, pts2, 6, 1.2, sx * 2, t, 1.2);
        g.fill();
      }

      const hl = g.createLinearGradient(-46, -96, 46, -60);
      hl.addColorStop(0, 'rgba(255,255,255,0)');
      hl.addColorStop(0.5, 'rgba(214,190,255,.30)');
      hl.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = hl;
      g.beginPath();
      g.moveTo(-42, -82);
      g.quadraticCurveTo(0, -102, 42, -82);
      g.quadraticCurveTo(0, -88, -42, -82);
      g.fill();

      // bangs: a centre part with a solid sweep to each side
      for (const sx of [-1, 1]) {
        const bg = g.createLinearGradient(0, -96, sx * 60, -18);
        bg.addColorStop(0, L.hair[0]);
        bg.addColorStop(0.65, L.hair[0]);
        bg.addColorStop(1, L.hair[1]);
        g.fillStyle = bg;
        g.beginPath();
        g.moveTo(sx * 10, -104);
        g.bezierCurveTo(sx * 30, -102, sx * 54, -84, sx * 66, -56);
        g.bezierCurveTo(sx * 70, -42, sx * 68, -30, sx * 60, -24);
        g.bezierCurveTo(sx * 44, -32, sx * 26, -40, sx * 12, -50);
        g.bezierCurveTo(sx * 5, -60, sx * 8, -82, sx * 10, -104);
        g.closePath();
        g.fill();
        // strand texture inside the fringe
        g.strokeStyle = hexA(L.hair[1], 0.45);
        g.lineWidth = 1.4;
        g.lineCap = 'round';
        for (const off of [0.35, 0.62, 0.85]) {
          g.beginPath();
          g.moveTo(sx * (4 + off * 8), -92 + off * 6);
          g.quadraticCurveTo(sx * (22 + off * 20), -70 + off * 10, sx * (38 + off * 14), -34 + off * 4);
          g.stroke();
        }
      }

      const fsh = g.createLinearGradient(0, -60, 0, -22);
      fsh.addColorStop(0, 'rgba(110,60,90,.10)');
      fsh.addColorStop(1, 'rgba(110,60,90,0)');
      g.fillStyle = fsh;
      g.beginPath();
      g.moveTo(-40, -60);
      g.quadraticCurveTo(0, -66, 40, -60);
      g.lineTo(34, -22);
      g.quadraticCurveTo(0, -16, -34, -22);
      g.closePath();
      g.fill();

      // pale side panels with a magenta edge, like the reference
      for (const sx of [-1, 1]) {
        const pg = g.createLinearGradient(sx * 40, -60, sx * 80, 140);
        pg.addColorStop(0, 'rgba(214,190,255,0)');
        pg.addColorStop(0.5, 'rgba(206,178,255,.42)');
        pg.addColorStop(0.85, 'rgba(255,150,222,.5)');
        pg.addColorStop(1, 'rgba(255,150,222,0)');
        g.fillStyle = pg;
        g.beginPath();
        g.moveTo(sx * 62, -34);
        g.bezierCurveTo(sx * 74, 6, sx * 78, 70, sx * 70, 128);
        g.lineTo(sx * 56, 120);
        g.bezierCurveTo(sx * 62, 64, sx * 60, 14, sx * 52, -28);
        g.closePath();
        g.fill();
      }
    } else {
      // short silver hair with a centre-parted fringe
      const cg = g.createLinearGradient(-70, -104, 70, -16);
      cg.addColorStop(0, '#f7fbff');
      cg.addColorStop(0.45, '#dbe6f6');
      cg.addColorStop(1, '#b6d2ff');
      g.fillStyle = cg;
      g.beginPath();
      g.moveTo(-78, -8);
      g.bezierCurveTo(-80, -64, -40, -100, 0, -100);
      g.bezierCurveTo(40, -100, 80, -64, 78, -8);
      g.bezierCurveTo(70, -20, 54, -44, 30, -52);
      g.quadraticCurveTo(10, -56, 0, -54);
      g.quadraticCurveTo(-10, -56, -30, -52);
      g.bezierCurveTo(-54, -44, -70, -20, -78, -8);
      g.closePath();
      g.fill();

      const hs = g.createLinearGradient(-30, -100, 40, -58);
      hs.addColorStop(0, 'rgba(255,255,255,0)');
      hs.addColorStop(0.5, 'rgba(255,255,255,.75)');
      hs.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = hs;
      g.beginPath();
      g.moveTo(-32, -84);
      g.quadraticCurveTo(0, -100, 32, -84);
      g.quadraticCurveTo(0, -90, -32, -84);
      g.fill();

      for (const sx of [-1, 1]) {
        const bg = g.createLinearGradient(sx * 6, -100, sx * 58, -26);
        bg.addColorStop(0, L.hair[0]);
        bg.addColorStop(0.6, L.hair[1]);
        bg.addColorStop(1, L.hair[2]);
        g.fillStyle = bg;
        g.beginPath();
        g.moveTo(sx * 8, -102);
        g.bezierCurveTo(sx * 28, -100, sx * 50, -84, sx * 60, -58);
        g.bezierCurveTo(sx * 64, -46, sx * 62, -34, sx * 54, -28);
        g.bezierCurveTo(sx * 38, -34, sx * 22, -42, sx * 12, -50);
        g.bezierCurveTo(sx * 6, -60, sx * 7, -82, sx * 8, -102);
        g.closePath();
        g.fill();
        g.strokeStyle = hexA(L.hair[2], 0.45);
        g.lineWidth = 1.3;
        g.lineCap = 'round';
        for (const off of [0.35, 0.7]) {
          g.beginPath();
          g.moveTo(sx * (8 + off * 10), -92 + off * 8);
          g.quadraticCurveTo(sx * (24 + off * 18), -72 + off * 12, sx * (42 + off * 10), -40 + off * 4);
          g.stroke();
        }
      }

      for (const sx of [-1, 1]) {
        g.fillStyle = L.hair[0];
        g.beginPath();
        g.moveTo(sx * 64, -34);
        g.lineTo(sx * 67, 2);
        g.lineTo(sx * 58, -4);
        g.closePath();
        g.fill();
      }

      // textured locks break up the silhouette
      const locks = [
        [-64, -44, -58, -72, -38, -88, 8],
        [-46, -54, -34, -84, -14, -96, 8],
        [-18, -58, -4, -88, 14, -102, 8],
        [8, -58, 24, -84, 44, -94, 7],
        [30, -54, 46, -74, 62, -74, 6],
        [48, -44, 58, -60, 70, -48, 5],
      ];
      for (const [x0, y0, x1, y1, x2, y2, w0] of locks) {
        g.fillStyle = this.hairGrad(g, L, x0, y0, x2, y2, false);
        this.lock(g, [[x0, y0], [x1, y1], [x2, y2]], w0, 0.8, 0, t, 0.35);
        g.fill();
      }
    }
    g.restore();
  }

  /* headset — the band hugs the skull, the cups cover the ears, the boom
     reaches the mouth, so it reads as a worn headset from every angle */
  drawCharHeadset(g, acc, glow, dy = 0) {
    g.save();
    g.globalCompositeOperation = 'source-over';
    g.translate(0, dy);
    const cy = -4;
    const rx = 62;
    const ry = 84;

    // halo behind the set so it reads against dark hair
    for (const sx of [-1, 1]) {
      const hg = g.createRadialGradient(sx * rx, cy + 2, 2, sx * rx, cy + 2, 30);
      hg.addColorStop(0, hexA(acc, 0.2 + glow * 0.3));
      hg.addColorStop(1, hexA(acc, 0));
      g.fillStyle = hg;
      this.ell(g, sx * rx, cy + 2, 28, 30);
      g.fill();
    }

    // headband over the top of the head
    const band = () => {
      g.beginPath();
      g.ellipse(0, cy, rx, ry, 0, Math.PI * 1.04, Math.PI * 1.96);
    };
    g.lineCap = 'round';
    g.strokeStyle = '#141b2b';
    g.lineWidth = 9;
    band();
    g.stroke();
    g.strokeStyle = hexA(acc, 0.92);
    g.lineWidth = 2.1;
    band();
    g.stroke();

    // padded inner band
    g.strokeStyle = 'rgba(9,13,22,.92)';
    g.lineWidth = 4;
    g.beginPath();
    g.ellipse(0, cy, rx - 6, ry - 6, 0, Math.PI * 1.08, Math.PI * 1.92);
    g.stroke();

    for (const sx of [-1, 1]) {
      // slider between band and cup
      g.strokeStyle = '#141b2b';
      g.lineWidth = 6.5;
      g.beginPath();
      g.moveTo(sx * (rx - 1), cy - 34);
      g.lineTo(sx * (rx - 1), cy + 4);
      g.stroke();
      g.strokeStyle = hexA(acc, 0.65);
      g.lineWidth = 1.3;
      g.stroke();

      // ear cup
      g.fillStyle = '#101728';
      g.strokeStyle = hexA(acc, 0.95);
      g.lineWidth = 3;
      this.ell(g, sx * (rx + 1), cy + 2, 16.5, 23.5, 0);
      g.fill();
      g.stroke();

      g.fillStyle = '#0a1020';
      this.ell(g, sx * (rx + 1), cy + 2, 11, 17, 0);
      g.fill();

      g.fillStyle = hexA(acc, 0.5 + glow * 0.45);
      this.ell(g, sx * (rx + 1), cy + 2, 5, 9, 0);
      g.fill();

      g.fillStyle = 'rgba(255,255,255,.42)';
      this.ell(g, sx * (rx + 1) - 4.5, cy - 6, 2, 3.6, 0);
      g.fill();
    }

    // boom mic to the corner of the mouth
    g.strokeStyle = '#141b2b';
    g.lineWidth = 3.4;
    g.beginPath();
    g.moveTo(-(rx + 1), cy + 16);
    g.quadraticCurveTo(-52, cy + 46, -17, cy + 47);
    g.stroke();
    g.strokeStyle = hexA(acc, 0.7);
    g.lineWidth = 1.3;
    g.stroke();
    g.fillStyle = '#101728';
    g.strokeStyle = hexA(acc, 0.85);
    g.lineWidth = 1.7;
    this.ell(g, -15, cy + 47, 5.6, 4.2, 0);
    g.fill();
    g.stroke();
    g.restore();
  }

  /* ── hologram look ── */
  trace(g, cmds, mirror) {
    g.beginPath();
    let i = 0;
    const X = (x) => (mirror ? -x : x);
    while (i < cmds.length) {
      const c = cmds[i++];
      if (c === 'M') {
        g.moveTo(X(cmds[i]), cmds[i + 1]);
        i += 2;
      } else if (c === 'L') {
        g.lineTo(X(cmds[i]), cmds[i + 1]);
        i += 2;
      } else if (c === 'C') {
        g.bezierCurveTo(X(cmds[i]), cmds[i + 1], X(cmds[i + 2]), cmds[i + 3], X(cmds[i + 4]), cmds[i + 5]);
        i += 6;
      }
    }
  }

  glowStroke(g, draw, pal, k, w) {
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = hexA(pal.glow, 0.12 * k);
    g.lineWidth = 9 * w;
    draw();
    g.stroke();
    g.strokeStyle = hexA(pal.mid, 0.32 * k);
    g.lineWidth = 3.6 * w;
    draw();
    g.stroke();
    g.strokeStyle = `rgba(255,255,255,${0.85 * k})`;
    g.lineWidth = 1.25 * w;
    draw();
    g.stroke();
  }

  strandDraw(g, s, pal, k, female) {
    let P = s.p;
    const n = s.n;
    if (s.wv) {
      const tt = performance.now() / 1000;
      P = s.p.map((q, i) => [q[0] + Math.sin(i * 0.85 + tt * 1.5 + s.tone * 6) * 2.8 * (i / n), q[1]]);
    }
    const path = () => {
      g.beginPath();
      g.moveTo(P[0][0], P[0][1]);
      for (let i = 1; i < n - 1; i++) g.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2);
      g.lineTo(P[n - 1][0], P[n - 1][1]);
    };
    const col = female ? (s.tone < 0.16 ? pal.warm : s.tone < 0.6 ? pal.mid : pal.cool) : s.tone < 0.35 ? pal.warm : s.tone < 0.75 ? pal.mid : pal.cool;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = hexA(pal.glow, 0.09 * k);
    g.lineWidth = 7;
    path();
    g.stroke();
    g.strokeStyle = hexA(col, 0.34 * k);
    g.lineWidth = 2.6;
    path();
    g.stroke();
    g.strokeStyle = `rgba(255,255,255,${0.62 * k})`;
    g.lineWidth = 0.9;
    path();
    g.stroke();
  }

  drawHolo(g, o) {
    const { kind, H, P, t, glow, sp, li, th, wind, dt, breath } = o;
    const pal = HOLO[kind];
    const female = kind === 'female';
    const strands = this.holoHair[kind];
    const k = 0.82 + glow * 0.4;
    const fl = Math.sin(t * 41) > 0.985 ? 0.78 : 1;
    const steps = Math.max(1, Math.min(3, Math.round(dt / 0.0166)));
    for (let q = 0; q < steps; q++) {
      for (const s of strands) this.stepStrand(g, s, H, wind + Math.sin(t * 2.3 + s.rx * 0.05) * 0.07, 1);
    }
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = fl;

    const au = g.createRadialGradient(0, 60, 10, 0, 60, 260);
    au.addColorStop(0, hexA(pal.glow, 0.3 + glow * 0.16));
    au.addColorStop(0.6, hexA(pal.glow, 0.1));
    au.addColorStop(1, hexA(pal.glow, 0));
    g.fillStyle = au;
    g.fillRect(-320, -220, 640, 640);
    for (const sx of [-1, 1]) {
      const sg = g.createLinearGradient(0, -120, 0, 280);
      sg.addColorStop(0, hexA(pal.mid, 0));
      sg.addColorStop(0.4, hexA('#ffffff', 0.45));
      sg.addColorStop(1, hexA(pal.mid, 0));
      g.fillStyle = sg;
      g.fillRect(sx * 176 - 1.2, -120, 2.4, 400);
      g.fillStyle = hexA(pal.glow, 0.12);
      g.fillRect(sx * 176 - 6, -120, 12, 400);
    }

    for (const s of strands) if (s.layer === 'back') this.strandDraw(g, s, pal, k, female);

    g.save();
    g.translate(0, breath);
    const bg = g.createLinearGradient(0, 60, 0, 300);
    bg.addColorStop(0, hexA(pal.glow, 0.2));
    bg.addColorStop(1, hexA(pal.glow, 0.04));
    g.fillStyle = bg;
    g.beginPath();
    if (female) {
      g.moveTo(-17, 100);
      g.bezierCurveTo(-40, 110, -95, 116, -124, 150);
      g.bezierCurveTo(-140, 170, -146, 235, -152, 300);
      g.lineTo(152, 300);
      g.bezierCurveTo(146, 235, 140, 170, 124, 150);
      g.bezierCurveTo(95, 116, 40, 110, 17, 100);
    } else {
      g.moveTo(-20, 98);
      g.bezierCurveTo(-50, 108, -110, 112, -146, 146);
      g.bezierCurveTo(-164, 166, -170, 230, -172, 300);
      g.lineTo(172, 300);
      g.bezierCurveTo(170, 230, 164, 166, 146, 146);
      g.bezierCurveTo(110, 112, 50, 108, 20, 98);
    }
    g.closePath();
    g.fill();

    const lines = BODY[kind];
    for (const c of lines) {
      for (const m of [false, true]) this.glowStroke(g, () => this.trace(g, c, m), pal, k, 1);
    }
    g.setLineDash([10, 46]);
    g.lineDashOffset = -t * 74;
    g.strokeStyle = 'rgba(255,255,255,.85)';
    g.lineWidth = 2.1;
    g.lineCap = 'round';
    for (const c of lines) {
      for (const m of [false, true]) {
        this.trace(g, c, m);
        g.stroke();
      }
    }
    g.setLineDash([]);

    {
      const cy = female ? 190 : 204;
      const rad = 21;
      this.glowStroke(g, () => {
        g.beginPath();
        g.arc(0, cy, rad, 0, TAU);
      }, pal, k, 1);
      const cg = g.createRadialGradient(0, cy, 0, 0, cy, 30 + glow * 34);
      cg.addColorStop(0, hexA('#ffffff', 0.55 + glow * 0.3));
      cg.addColorStop(0.4, hexA(pal.mid, 0.28 + glow * 0.2));
      cg.addColorStop(1, hexA(pal.glow, 0));
      g.fillStyle = cg;
      g.beginPath();
      g.arc(0, cy, 34 + glow * 34, 0, TAU);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,.9)';
      g.lineWidth = 2;
      g.lineCap = 'round';
      for (let q = 0; q < 3; q++) {
        const a = t * (sp ? 1.8 : 0.8) + q * 2.094;
        g.beginPath();
        g.arc(0, cy, 13, a, a + 1.25);
        g.stroke();
      }
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(0, cy, 3.4 + glow * 2, 0, TAU);
      g.fill();
      if (sp) {
        const u = (t * 1.5) % 1;
        g.strokeStyle = hexA(pal.mid, (1 - u) * 0.5);
        g.lineWidth = 2;
        g.beginPath();
        g.arc(0, cy, rad + u * 80, 0, TAU);
        g.stroke();
      }
    }
    g.restore();

    g.save();
    g.translate(H.x, 70 + H.y);
    g.rotate(H.a);
    g.translate(0, -70);
    const f = pal;
    const face = () => {
      g.beginPath();
      g.moveTo(0, -74);
      g.bezierCurveTo(46, -74, f.cheek + 4, -36, f.cheek, -4);
      g.bezierCurveTo(f.cheek - 2, f.jaw, 28, f.chin - 4, 0, f.chin);
      g.bezierCurveTo(-28, f.chin - 4, -f.cheek + 2, f.jaw, -f.cheek, -4);
      g.bezierCurveTo(-f.cheek - 4, -36, -46, -74, 0, -74);
      g.closePath();
    };
    g.globalCompositeOperation = 'source-over';
    face();
    const fg = g.createLinearGradient(-40, -70, 40, 80);
    fg.addColorStop(0, f.face[1]);
    fg.addColorStop(1, f.face[0]);
    g.globalAlpha = 0.9 * fl;
    g.fillStyle = fg;
    g.fill();
    g.globalAlpha = fl;
    g.globalCompositeOperation = 'lighter';
    this.glowStroke(g, face, pal, k, 1);
    for (const sx of [-1, 1]) {
      this.glowStroke(g, () => {
        g.beginPath();
        g.arc(sx * (f.cheek + 8), 6, 8, 0, TAU);
      }, pal, k * 0.8, 0.8);
    }
    g.strokeStyle = hexA(pal.mid, 0.22 * k);
    g.lineWidth = 1.2;
    for (const sx of [-1, 1]) {
      g.beginPath();
      g.moveTo(sx * 40, 20);
      g.quadraticCurveTo(sx * 34, 48, sx * 16, 68);
      g.stroke();
    }

    const ew = female ? 12 : 10.5;
    const eo = P.eyeOpen;
    for (const sx of [-1, 1]) {
      const ex = sx * 24;
      const ey = 6;
      if (eo > 0.07) {
        const eg = g.createRadialGradient(ex, ey, 1, ex, ey, 26);
        eg.addColorStop(0, hexA(pal.mid, 0.55));
        eg.addColorStop(1, hexA(pal.mid, 0));
        g.fillStyle = eg;
        g.beginPath();
        g.arc(ex, ey, 26, 0, TAU);
        g.fill();
        const eh = (female ? 7.2 : 6) * eo;
        const gx = clamp(P.gx * 3.2, -4, 4);
        const gy = clamp(P.gy * 2, -2.4, 2.4);
        const al = () => {
          g.beginPath();
          g.moveTo(ex - ew, ey + 1);
          g.quadraticCurveTo(ex, ey - eh * 1.7, ex + ew, ey + 1);
          g.quadraticCurveTo(ex, ey + eh * 1.1, ex - ew, ey + 1);
          g.closePath();
        };
        al();
        g.fillStyle = 'rgba(255,255,255,.92)';
        g.fill();
        g.save();
        al();
        g.clip();
        g.fillStyle = hexA(pal.deep, 0.85);
        g.beginPath();
        g.ellipse(ex + gx, ey + gy, 3.6, Math.max(1.2, eh * 0.9), 0, 0, TAU);
        g.fill();
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(ex + gx - 1.2, ey + gy - 1.4, 1.1, 0, TAU);
        g.fill();
        g.restore();
        this.glowStroke(g, () => {
          g.beginPath();
          g.moveTo(ex - ew - 1, ey + 1);
          g.quadraticCurveTo(ex, ey - eh * 1.8, ex + ew + 1, ey + 1);
        }, pal, k * 0.8, 0.8);
      } else {
        this.glowStroke(g, () => {
          g.beginPath();
          g.moveTo(ex - ew, ey + 1);
          g.quadraticCurveTo(ex, ey + 4, ex + ew, ey + 1);
        }, pal, k, 0.8);
      }
      const by = ey - 14 - P.brow;
      const inner = P.btilt;
      this.glowStroke(g, () => {
        g.beginPath();
        g.moveTo(ex - sx * ew * 1.1, by - inner * 1.1);
        g.quadraticCurveTo(ex, by - 4, ex + sx * ew * 1.1, by + 2);
      }, pal, k * 0.75, 0.6);
    }

    g.strokeStyle = hexA(pal.mid, 0.28 * k);
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(0, 22);
    g.quadraticCurveTo(-3, 30, 1, 33);
    g.stroke();
    {
      const open = P.mouth;
      const s = P.smile;
      const w = 9 + open * 3 + s * 3;
      const cy = 52;
      const cor = -s * 3;
      if (open < 0.07) {
        this.glowStroke(g, () => {
          g.beginPath();
          g.moveTo(-w, cor);
          g.quadraticCurveTo(0, 3 + s * 7, w, cor);
        }, pal, k, 0.8);
      } else {
        const dn = 3 + open * 14;
        g.fillStyle = hexA(pal.deep, 0.9);
        g.globalCompositeOperation = 'source-over';
        g.beginPath();
        g.moveTo(-w, cor);
        g.quadraticCurveTo(0, -2, w, cor);
        g.quadraticCurveTo(0, dn + s * 3, -w, cor);
        g.fill();
        g.globalCompositeOperation = 'lighter';
        this.glowStroke(g, () => {
          g.beginPath();
          g.moveTo(-w, cor);
          g.quadraticCurveTo(0, -2, w, cor);
          g.quadraticCurveTo(0, dn + s * 3, -w, cor);
        }, pal, k, 0.8);
      }
    }
    if (female && P.blush > 0.1) {
      for (const sx of [-1, 1]) {
        const b = g.createRadialGradient(sx * 34, 30, 0, sx * 34, 30, 15);
        b.addColorStop(0, hexA('#ff7fc8', P.blush * 0.28));
        b.addColorStop(1, hexA('#ff7fc8', 0));
        g.fillStyle = b;
        g.beginPath();
        g.arc(sx * 34, 30, 15, 0, TAU);
        g.fill();
      }
    }
    g.restore();

    for (const s of strands) if (s.layer !== 'back') this.strandDraw(g, s, pal, k, female);

    if (th) {
      for (let i = 0; i < 3; i++) {
        g.fillStyle = `rgba(255,255,255,${0.3 + 0.7 * Math.max(0, Math.sin(t * 4 - i * 0.9))})`;
        g.beginPath();
        g.arc(96 + i * 13, -84 - i * 8, 3.4 + i * 1.2, 0, TAU);
        g.fill();
      }
    }
    if (li) {
      g.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const u = (t * 1.1 + i / 3) % 1;
        g.strokeStyle = hexA(pal.mid, (1 - u) * 0.6);
        g.beginPath();
        g.arc(-(f.cheek + 8), 6, 12 + u * 26, Math.PI * 0.7, Math.PI * 1.3);
        g.stroke();
      }
    }
    this.drawHoloHeadset(g, pal, k, glow);

    g.fillStyle = 'rgba(255,255,255,.05)';
    const off = (t * 26) % 7;
    for (let y = -110 + off; y < 300; y += 7) g.fillRect(-190, y, 380, 1);
    g.restore();
  }

  /* wireframe headset for the hologram look */
  drawHoloHeadset(g, pal, k, glow) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    const band = () => {
      g.beginPath();
      g.ellipse(0, -4, 62, 84, 0, Math.PI * 1.04, Math.PI * 1.96);
    };
    this.glowStroke(g, band, pal, k * 1.15, 1.3);
    g.setLineDash([7, 7]);
    g.lineDashOffset = -performance.now() * 0.02;
    g.strokeStyle = 'rgba(255,255,255,.72)';
    g.lineWidth = 1.4;
    band();
    g.stroke();
    g.setLineDash([]);
    for (const sx of [-1, 1]) {
      this.glowStroke(g, () => {
        g.beginPath();
        g.ellipse(sx * 64, 0, 17, 24, 0, 0, TAU);
      }, pal, k * 1.05, 1.2);
      g.strokeStyle = hexA(pal.mid, 0.5 + glow * 0.3);
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(sx * 64, 0, 11, 17, 0, 0, TAU);
      g.stroke();
    }
    this.glowStroke(g, () => {
      g.beginPath();
      g.moveTo(-64, 18);
      g.quadraticCurveTo(-58, 40, -30, 42);
    }, pal, k * 0.9, 0.9);
    g.fillStyle = hexA(pal.glow, 0.9);
    g.beginPath();
    g.arc(-28, 42, 3.4, 0, TAU);
    g.fill();
    g.restore();
  }

  /* ── dot cloud look ── */
  drawDots(g, { kind, P, t, glow, sp, li, th }) {
    const female = kind === 'female';
    const acc = female ? '#c9a8ff' : this.accent();
    const alt = female ? '#ff9de6' : '#7ff0ff';
    const pts = this.dots[kind];
    const breath = Math.sin(t * 1.7) * 2.4;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const au = g.createRadialGradient(0, 40, 10, 0, 40, 230);
    au.addColorStop(0, hexA(acc, 0.18 + glow * 0.16));
    au.addColorStop(1, hexA(acc, 0));
    g.fillStyle = au;
    g.fillRect(-300, -220, 600, 620);

    // faint outline of the same face, so the dots read as a head
    g.strokeStyle = hexA(acc, 0.2 + glow * 0.14);
    g.lineWidth = 1;
    g.beginPath();
    g.ellipse(0, -4 + breath, female ? 56 : 58, female ? 76 : 80, 0, 0, TAU);
    g.stroke();

    for (const p of pts) {
      const wave = Math.sin(t * 1.6 + p.x * 0.05 + p.y * 0.03) * 1.6;
      const x = p.x;
      const y = p.y + breath + wave;
      const lit = p.t === 1 ? alt : p.t === 2 ? acc : female ? '#e6d8ff' : '#d6f4ff';
      g.globalAlpha = p.o * (0.42 + glow * 0.4);
      g.fillStyle = lit;
      g.beginPath();
      g.arc(x, y, p.s * (p.t === 1 ? 1.2 : 0.95), 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;

    // eyes
    const eo = P.eyeOpen;
    for (const sx of [-1, 1]) {
      const ex = sx * 24;
      const ey = 2 + breath;
      if (eo > 0.1) {
        const eh = (female ? 7 : 6) * eo;
        const gx = clamp(P.gx * 3, -3, 3);
        const gy = clamp(P.gy * 2, -2, 2);
        const eg = g.createRadialGradient(ex, ey, 1, ex, ey, 22);
        eg.addColorStop(0, hexA(acc, 0.5));
        eg.addColorStop(1, hexA(acc, 0));
        g.fillStyle = eg;
        g.beginPath();
        g.arc(ex, ey, 22, 0, TAU);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,.95)';
        g.beginPath();
        g.moveTo(ex - 12, ey + 1);
        g.quadraticCurveTo(ex, ey - eh * 1.7, ex + 12, ey + 1);
        g.quadraticCurveTo(ex, ey + eh * 1.1, ex - 12, ey + 1);
        g.closePath();
        g.fill();
        g.fillStyle = female ? '#2a1a66' : '#0b3f7a';
        g.beginPath();
        g.arc(ex + gx, ey + gy, Math.max(1.6, eh * 0.62), 0, TAU);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,.9)';
        g.beginPath();
        g.arc(ex + gx - 1.4, ey + gy - 1.6, 1.3, 0, TAU);
        g.fill();
      } else {
        g.strokeStyle = 'rgba(255,255,255,.75)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(ex - 11, ey + 1);
        g.quadraticCurveTo(ex, ey + 5, ex + 11, ey + 1);
        g.stroke();
      }
    }

    // mouth
    const open = P.mouth;
    const smile = P.smile;
    const w = 9 + open * 3 + smile * 3;
    const cy = 48 + breath;
    g.strokeStyle = 'rgba(255,255,255,.8)';
    g.lineWidth = 2;
    g.beginPath();
    if (open < 0.07) {
      g.moveTo(-w, -smile * 3);
      g.quadraticCurveTo(0, 3 + smile * 7, w, -smile * 3);
    } else {
      const dn = 3 + open * 14;
      g.moveTo(-w, -smile * 3);
      g.quadraticCurveTo(0, -2, w, -smile * 3);
      g.quadraticCurveTo(0, dn + smile * 3, -w, -smile * 3);
    }
    g.stroke();

    // cheeks
    if (P.blush > 0.05) {
      for (const sx of [-1, 1]) {
        const b = g.createRadialGradient(sx * 34, 26 + breath, 0, sx * 34, 26 + breath, 16);
        b.addColorStop(0, `rgba(255,127,200,${P.blush * 0.5})`);
        b.addColorStop(1, 'rgba(255,127,200,0)');
        g.fillStyle = b;
        g.beginPath();
        g.arc(sx * 34, 26 + breath, 16, 0, TAU);
        g.fill();
      }
    }

    if (th) {
      for (let i = 0; i < 3; i++) {
        g.fillStyle = `rgba(255,255,255,${0.3 + 0.7 * Math.max(0, Math.sin(t * 4 - i * 0.9))})`;
        g.beginPath();
        g.arc(92 + i * 13, -80 - i * 8, 3.4 + i * 1.2, 0, TAU);
        g.fill();
      }
    }
    if (li) {
      g.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const u = (t * 1.1 + i / 3) % 1;
        g.strokeStyle = hexA(acc, (1 - u) * 0.6);
        g.beginPath();
        g.arc(-70, 4, 12 + u * 26, Math.PI * 0.7, Math.PI * 1.3);
        g.stroke();
      }
    }
    if (sp) {
      const u = (t * 1.2) % 1;
      g.strokeStyle = hexA(acc, (1 - u) * 0.35);
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, 4, 90 + u * 90, 0, TAU);
      g.stroke();
    }
    this.drawCharHeadset(g, acc, glow, breath);

    g.globalCompositeOperation = 'source-over';
    g.restore();
  }

  /* ── frame ── */
  _loop(now) {
    requestAnimationFrame(this._loop);
    if (document.hidden) return;
    const g = this.ctx;
    const W = this.w * (this.dpr || 1);
    const Hh = this.h * (this.dpr || 1);
    if (!W || !Hh) {
      this.resize();
      return;
    }
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const t = (now - this.t0) / 1000;
    const kind = this.gender;
    const female = kind === 'female';
    const acc = this.accent();
    const mode = this.mode;
    const sp = mode === 'speaking';
    const th = mode === 'thinking';
    const li = mode === 'listening';
    const sleep = mode === 'sleep';

    if (mode !== this.prev) {
      if (mode === 'thinking') this.nod = 0.35;
      if (mode === 'speaking') this.nod = 0.2;
      this.prev = mode;
    }

    const L = LOOK[kind];
    const T = { smile: female ? 0.32 : 0.5, brow: 0, btilt: 0, eyeOpen: sleep ? 0.1 : 1, blush: L.blush, tilt: 0, gx: 0, gy: 0 };
    if (li) {
      T.brow = 3;
      T.eyeOpen = 1.08;
      T.tilt = 0.05;
      T.smile = 0.2;
    }
    if (th) {
      T.btilt = 3;
      T.smile = 0.02;
      T.gx = 0.7;
      T.gy = -0.8;
      T.tilt = -0.05;
      T.brow = 1;
    }
    if (sp) {
      T.smile = 0.45;
      T.brow = 1.5;
    }
    if (sleep) {
      T.eyeOpen = 0.05;
      T.smile = 0.15;
    }
    if (this.mood === 'caring') {
      T.smile = Math.max(T.smile, 0.28);
      T.btilt = 4.5;
      T.blush = Math.max(T.blush, 0.62);
      T.tilt += 0.04;
    } else if (this.mood === 'cheerful') {
      T.smile = 1;
      T.brow = 3;
      T.blush = Math.max(T.blush, 0.6);
    }
    if (this.react && now - this.reactAt < 1400) {
      T.smile = 1;
      T.blush = 0.85;
      T.brow = 3;
      T.tilt += Math.sin((now - this.reactAt) / 110) * 0.05;
    } else this.react = 0;

    if (now - this.mouseAt < 3500 && !th) {
      T.gx = this.mx;
      T.gy = this.my * 0.8;
    } else if (!th) {
      this.sacc -= dt;
      if (this.sacc <= 0) {
        this.sacc = 1.4 + rnd() * 2.6;
        this.sacX = (rnd() - 0.5) * 1.1;
        this.sacY = (rnd() - 0.5) * 0.6;
      }
      T.gx = this.sacX;
      T.gy = this.sacY;
    }

    if (sp) {
      this.envT -= dt;
      if (this.envT <= 0) {
        this.envT = 0.07 + rnd() * 0.12;
        const pause = rnd() < 0.14 ? 1 : 0;
        this.env = pause ? 0 : 0.35 + rnd() * 0.65;
      }
    } else this.env = 0;

    const k = 1 - Math.pow(0.0008, dt);
    for (const key of ['smile', 'brow', 'btilt', 'eyeOpen', 'blush', 'tilt', 'gx', 'gy']) {
      if (!Number.isFinite(this.sm[key])) this.sm[key] = 0;
      this.sm[key] = lerp(this.sm[key], T[key], key === 'gx' || key === 'gy' ? 1 - Math.pow(0.002, dt) : k * 0.7);
    }
    /* the mouth is driven by the audio that is actually playing, so the lips
       start and stop with the voice instead of running ahead of the sound */
    const voiceLevel = clamp(voiceSync.level, 0, 1);
    const mouthTarget = sp && voiceSync.active ? clamp(voiceLevel * 1.35, 0, 1) : 0;
    this.sm.mouth = lerp(this.sm.mouth, mouthTarget, 1 - Math.pow(0.00002, dt));

    this.blinkAt -= dt;
    if (this.blinkAt <= 0 && this.blinkT < 0) {
      this.blinkT = 0;
      this.blinkAt = 2.2 + rnd() * 3.6;
      this.dbl = rnd() < 0.2;
    }
    let blink = 0;
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      const d = 0.17;
      const x = this.blinkT / d;
      blink = x < 1 ? Math.sin(x * Math.PI) : 0;
      if (x >= 1) {
        if (this.dbl) {
          this.dbl = false;
          this.blinkT = 0;
        } else this.blinkT = -1;
      }
    }
    const P = {
      smile: this.sm.smile,
      brow: this.sm.brow,
      btilt: this.sm.btilt,
      blush: this.sm.blush,
      mouth: this.sm.mouth,
      gx: this.sm.gx,
      gy: this.sm.gy,
      eyeOpen: sleep ? 0.05 : clamp(this.sm.eyeOpen * (1 - blink * 0.97), 0, 1.2),
    };

    const breath = Math.sin(t * 1.7) * 1.8;
    const floatY = Math.sin(t * 0.8) * 3.5;
    this.nod = Math.max(0, this.nod - dt * 0.9);
    const H = {
      a: Math.sin(t * 0.6) * 0.022 + this.sm.tilt + Math.sin(this.nod * 9) * 0.03 * this.nod + (sp ? Math.sin(t * 3.1) * 0.012 * this.env : 0),
      x: Math.sin(t * 0.45) * 2 + this.sm.gx * 2.5,
      y: breath * 0.6 + (sp ? Math.sin(t * 6.5) * 1.2 * this.env : 0),
    };
    const gust = Math.sin(t * 0.6) * 0.5 + Math.sin(t * 1.7) * 0.25 + 0.15;
    const wind = gust * 0.55 + (sp ? Math.sin(t * 5) * 0.05 : 0);
    const glow = sp ? 0.5 + this.env * 0.5 : li ? 0.5 + 0.4 * Math.sin(t * 6) : th ? 0.3 + 0.3 * Math.sin(t * 3) : 0.15;

    const scale = this.dpr || 1;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, this.w, this.h);

    const holo = this.look === 'holo';
    const dots = this.look === 'dots';
    const ex0 = female ? 0 : holo ? 40 : 58;
    let S;
    let yo;
    if (dots) {
      const topU = female ? 104 : 180;
      S = Math.min((this.h * (female ? 0.9 : 0.94)) / (topU + 300), this.w / 380);
      yo = female ? this.h * 0.1 + 100 * S : this.h * 0.06 + topU * S;
    } else {
      S = Math.min((this.h * 0.95) / (340 + ex0), this.w / 330);
      yo = this.h * 0.05 + (100 + ex0) * S;
    }
    g.setTransform(S * scale, 0, 0, S * scale, (this.w / 2) * scale, (yo + floatY * S) * scale);

    if (dots) {
      this.drawDots(g, { kind, P, t, glow, sp, li, th });
      g.setTransform(scale, 0, 0, scale, 0, 0);
      return;
    }

    if (holo) {
      this.drawHolo(g, { kind, H, P, t, glow, sp, li, th, wind, dt, breath });
      g.setTransform(scale, 0, 0, scale, 0, 0);
      return;
    }

    /* character look */
    g.save();
    const au = g.createRadialGradient(0, 40, 10, 0, 40, 230);
    au.addColorStop(0, hexA(acc, 0.2 + glow * 0.14));
    au.addColorStop(1, hexA(acc, 0));
    g.fillStyle = au;
    g.fillRect(-300, -200, 600, 600);
    g.strokeStyle = hexA(acc, 0.2);
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(0, 40, 196 + Math.sin(t * 1.2) * 3, 0, TAU);
    g.stroke();
    g.setLineDash([3, 9]);
    g.strokeStyle = hexA(acc, 0.28);
    g.beginPath();
    g.arc(0, 40, 214, t * 0.12, t * 0.12 + TAU);
    g.stroke();
    g.setLineDash([]);
    g.restore();

    // sparkles
    if (!this._spk) {
      this._spk = [];
      for (let i = 0; i < 46; i++) this._spk.push({ x: rnd(), y: rnd(), s: rnd(), o: rnd() });
    }
    g.save();
    for (const p of this._spk) {
      const u = (t * 0.045 * (0.4 + p.s) + p.o) % 1;
      const x = (p.x - 0.5) * 360 + Math.sin(t + p.o * 20) * 8;
      const y = 210 - u * 340;
      g.globalAlpha = Math.sin(u * Math.PI) * 0.7;
      g.fillStyle = hexA(acc, 1);
      this.ell(g, x, y, 0.9 + p.s * 1.8, 0.9 + p.s * 1.8);
      g.fill();
    }
    g.restore();
    g.globalAlpha = 1;

    // hair behind the body, then the body
    this.drawCharHairBack(g, L, female, t, H);
    this.drawBody(g, L, H, acc, breath, glow);

    // head (rotates about the neck)
    g.save();
    this.applyHead(g, H);
    this.drawFace(g, L, P, acc, female);
    this.drawEye(g, L, -1, P, acc, female);
    this.drawEye(g, L, 1, P, acc, female);
    this.drawMouth(g, L, P, female);
    this.drawCharHairFront(g, L, female, t);
    // the headset sits on the head, over the hair
    this.drawCharHeadset(g, acc, glow);
    g.restore();

    // thinking bubbles / listening waves
    if (th) {
      g.fillStyle = hexA(acc, 0.9);
      for (let i = 0; i < 3; i++) {
        g.globalAlpha = 0.35 + 0.65 * Math.max(0, Math.sin(t * 4 - i * 0.9));
        this.ell(g, 96 + i * 13, -84 - i * 8, 3.6 + i * 1.2, 3.6 + i * 1.2);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    if (li) {
      g.strokeStyle = hexA(acc, 0.6);
      g.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const u = (t * 1.1 + i / 3) % 1;
        g.globalAlpha = (1 - u) * 0.6;
        g.beginPath();
        g.arc(-84, 8, 10 + u * 26, Math.PI * 0.7, Math.PI * 1.3);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    if (this.react && now - this.reactAt < 1400) {
      const u = (now - this.reactAt) / 1400;
      g.fillStyle = '#ff6b9a';
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        const rr = 40 + u * 120;
        g.globalAlpha = 1 - u;
        g.font = '16px sans-serif';
        g.fillText('\u2665', Math.cos(a) * rr - 6, -30 + Math.sin(a) * rr * 0.6 - u * 50);
      }
      g.globalAlpha = 1;
    }
    g.setTransform(scale, 0, 0, scale, 0, 0);
  }
}
