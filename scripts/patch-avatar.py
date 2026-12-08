import sys, pathlib

p = pathlib.Path('assets/js/avatar.js')
src = p.read_text(encoding='utf-8')

def span(start_marker, end_marker, repl, label):
    """Replace from start_marker up to (not including) end_marker."""
    global src
    i = src.find(start_marker)
    if i < 0:
        sys.exit('start not found: ' + label)
    if src.find(start_marker, i + 1) >= 0:
        sys.exit('start not unique: ' + label)
    j = src.find(end_marker, i + len(start_marker))
    if j < 0:
        sys.exit('end not found: ' + label)
    src = src[:i] + repl + src[j:]

def once(old, new, label):
    global src
    if src.count(old) != 1:
        sys.exit('not exactly once (%d): %s' % (src.count(old), label))
    src = src.replace(old, new, 1)

# ── 1. palettes ─────────────────────────────────────────────
span('const LOOK = {', '};\n\nconst HOLO', '''const LOOK = {
  female: {
    hair: ['#2a1a52', '#6a44c8', '#ffb6ec'], tips: true, skin: ['#fff3ea', '#f4c9b4'],
    eye: '#8f6bff', eyeLo: '#241145', lash: 5, eyeW: 15.5, eyeH: 17,
    face: { cheek: 53, chin: 86, jaw: 28 }, cloth: ['#171c46', '#333a86'], brow: '#4a3a8a', blush: 0.5, glow: 0,
  },
  male: {
    hair: ['#cfd9ea', '#eef4ff', '#a9cdff'], tips: false, skin: ['#fde9db', '#ecc4a9'],
    eye: '#4cc2ff', eyeLo: '#0b2f70', lash: 3.2, eyeW: 13.2, eyeH: 13.6,
    face: { cheek: 56, chin: 92, jaw: 40 }, cloth: ['#090b11', '#1c2230'], brow: '#aebbcf', blush: 0.06, glow: 1,
  },
};

''', 'LOOK')

# ── 2. helpers: head pose + tapered hair locks ──────────────
once('''    return [px * c - py * s + H.x, px * s + py * c + 70 + H.y];
  }
''', '''    return [px * c - py * s + H.x, px * s + py * c + 70 + H.y];
  }

  /* the head sits on the neck, not inside the chest */
  applyHead(g, H) {
    g.translate(H.x, H.y);
    g.rotate(H.a);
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
''', 'headMap helpers')

# ── 3. neck ─────────────────────────────────────────────────
span('''    const nk = g.createLinearGradient(0, 60, 0, 110);''', '''    const hg = g.createLinearGradient(0, 96, 0, 300);''', '''    const nk = g.createLinearGradient(0, 56, 0, 118);
    nk.addColorStop(0, L.skin[1]);
    nk.addColorStop(0.62, L.skin[1]);
    nk.addColorStop(1, 'rgba(120,60,50,.4)');
    g.fillStyle = nk;
    g.beginPath();
    g.moveTo(-16, 54);
    g.lineTo(-20, 118);
    g.lineTo(20, 118);
    g.lineTo(16, 54);
    g.closePath();
    g.fill();
    const cs = g.createRadialGradient(0, 84, 2, 0, 88, 32);
    cs.addColorStop(0, 'rgba(120,60,50,.26)');
    cs.addColorStop(1, 'rgba(120,60,50,0)');
    g.fillStyle = cs;
    g.fillRect(-28, 72, 56, 40);

''', 'neck')

# ── 4. face ─────────────────────────────────────────────────
span('''  /* ── face ── */
  drawFace(g, L, P, acc) {''', '''  drawEye(g, L, sx, P, acc, female) {''', '''  /* ── face ── */
  drawFace(g, L, P, acc, female) {
    const f = L.face;
    g.save();

    // ears
    for (const sx of [-1, 1]) {
      g.fillStyle = L.skin[1];
      this.ell(g, sx * (f.cheek - 2), 12, 7, 12, sx * 0.12);
      g.fill();
      g.strokeStyle = 'rgba(150,90,80,.3)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(sx * (f.cheek - 1), 12, 3.2, 6.6, sx * 0.12, 0, TAU);
      g.stroke();
    }

    const outline = () => {
      g.beginPath();
      g.moveTo(0, -80);
      g.bezierCurveTo(38, -80, 52, -52, f.cheek - 1, -14);
      g.bezierCurveTo(f.cheek + 1, 14, f.jaw + 18, f.jaw + 34, 22, f.chin - 12);
      g.bezierCurveTo(13, f.chin - 4, 6, f.chin, 0, f.chin);
      g.bezierCurveTo(-6, f.chin, -13, f.chin - 4, -22, f.chin - 12);
      g.bezierCurveTo(-(f.jaw + 18), f.jaw + 34, -(f.cheek + 1), 14, -(f.cheek - 1), -14);
      g.bezierCurveTo(-52, -52, -38, -80, 0, -80);
      g.closePath();
    };
    outline();
    const sk = g.createLinearGradient(-46, -70, 46, f.chin);
    sk.addColorStop(0, L.skin[0]);
    sk.addColorStop(0.62, L.skin[0]);
    sk.addColorStop(1, L.skin[1]);
    g.fillStyle = sk;
    g.fill();

    g.save();
    outline();
    g.clip();
    const fh = g.createRadialGradient(-12, -46, 2, -12, -46, 62);
    fh.addColorStop(0, 'rgba(255,255,255,.32)');
    fh.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = fh;
    g.fillRect(-60, -90, 120, 120);
    const rim = g.createLinearGradient(26, 0, 58, 0);
    rim.addColorStop(0, 'rgba(120,60,60,0)');
    rim.addColorStop(1, 'rgba(120,60,60,.22)');
    g.fillStyle = rim;
    g.fillRect(20, -80, 44, 180);
    const sh = g.createLinearGradient(0, 40, 0, f.chin + 6);
    sh.addColorStop(0, 'rgba(120,60,50,0)');
    sh.addColorStop(1, 'rgba(120,60,50,.18)');
    g.fillStyle = sh;
    g.fillRect(-60, 36, 120, 60);
    g.restore();

    if (P.blush > 0.02) {
      for (const sx of [-1, 1]) {
        const b = g.createRadialGradient(sx * 34, 36, 0, sx * 34, 36, 19);
        b.addColorStop(0, `rgba(255,110,140,${P.blush * 0.5})`);
        b.addColorStop(1, 'rgba(255,110,140,0)');
        g.fillStyle = b;
        this.ell(g, sx * 34, 36, 19, 11);
        g.fill();
      }
    }

    g.strokeStyle = 'rgba(150,80,70,.35)';
    g.lineWidth = 1.8;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-1, 26);
    g.quadraticCurveTo(-4, 34, 1, 36);
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.35)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(1.5, 24);
    g.quadraticCurveTo(3.6, 30, 2.4, 33);
    g.stroke();
    g.restore();
  }

''', 'face')

# ── 5. eyes ─────────────────────────────────────────────────
span('''  drawEye(g, L, sx, P, acc, female) {''', '''  drawMouth(g, L, P, female) {''', '''  drawEye(g, L, sx, P, acc, female) {
    const ex = sx * 25;
    const ey = 8;
    const w = L.eyeW;
    const hh = L.eyeH;
    const o = P.eyeOpen;
    if (L.glow) {
      const gl = g.createRadialGradient(ex, ey, 2, ex, ey, 34);
      gl.addColorStop(0, hexA('#6fd0ff', 0.26 + P.mouth * 0.24));
      gl.addColorStop(1, 'rgba(111,208,255,0)');
      g.fillStyle = gl;
      this.ell(g, ex, ey, 34, 28);
      g.fill();
    }
    g.save();
    g.translate(ex, ey);
    const up = -hh * 1.28 * o - 1;
    const lo = hh * 0.92 * (0.42 + 0.58 * o);
    const lid = () => {
      g.beginPath();
      g.moveTo(-w, 2);
      g.bezierCurveTo(-w * 0.62, up, w * 0.56, up * 0.99, w, 0);
      g.bezierCurveTo(w * 0.54, lo, -w * 0.54, lo, -w, 2);
      g.closePath();
    };
    if (o > 0.07) {
      lid();
      g.fillStyle = '#fffdfa';
      g.fill();
      g.save();
      lid();
      g.clip();
      const ir = hh * 0.96;
      const ix = clamp(P.gx * 5, -5.5, 5.5);
      const iy = clamp(P.gy * 3.2, -3.6, 3.6) + 1;
      const gr = g.createLinearGradient(0, iy - ir, 0, iy + ir);
      gr.addColorStop(0, L.eyeLo);
      gr.addColorStop(0.42, L.eye);
      gr.addColorStop(1, female ? '#f0e2ff' : '#e2f8ff');
      g.fillStyle = gr;
      this.ell(g, ix, iy, ir * 0.86, ir, 0);
      g.fill();
      g.strokeStyle = 'rgba(22,14,44,.5)';
      g.lineWidth = 1;
      this.ell(g, ix, iy, ir * 0.86, ir, 0);
      g.stroke();
      g.fillStyle = '#0b0a16';
      this.ell(g, ix, iy + ir * 0.14, ir * 0.35, ir * 0.5, 0);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.96)';
      this.ell(g, ix - ir * 0.32, iy - ir * 0.42, ir * 0.26, ir * 0.28, 0);
      g.fill();
      this.ell(g, ix + ir * 0.34, iy + ir * 0.3, ir * 0.11, ir * 0.11, 0);
      g.fill();
      g.strokeStyle = female ? 'rgba(255,190,240,.6)' : 'rgba(190,235,255,.55)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(ix, iy + ir * 0.1, ir * 0.6, Math.PI * 0.2, Math.PI * 0.8);
      g.stroke();
      const shadow = g.createLinearGradient(0, up, 0, up + hh * 0.75);
      shadow.addColorStop(0, 'rgba(40,20,50,.32)');
      shadow.addColorStop(1, 'rgba(40,20,50,0)');
      g.fillStyle = shadow;
      g.fillRect(-w - 2, up - 3, w * 2 + 4, hh * 0.8);
      g.restore();
    }
    g.strokeStyle = female ? '#1d1338' : '#1e2a3e';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = L.lash * (o > 0.07 ? 1 : 1.1);
    g.beginPath();
    g.moveTo(-w - 1, 2.4);
    g.bezierCurveTo(-w * 0.62, up, w * 0.56, up * 0.99, w + 1, 0.4);
    g.stroke();
    if (female) {
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(sx * w * 0.85, -0.5);
      g.quadraticCurveTo(sx * (w + 3), -7, sx * (w + 9), -4.5);
      g.stroke();
      g.lineWidth = 1.2;
      g.strokeStyle = 'rgba(40,26,70,.5)';
      g.beginPath();
      g.moveTo(-w + 2, 2);
      g.bezierCurveTo(-w * 0.54, lo, w * 0.54, lo, w - 2, 1);
      g.stroke();
    }
    g.restore();

    {
      const by = ey - hh * 1.66 - 12 - P.brow;
      const tilt = P.btilt;
      g.save();
      g.strokeStyle = L.brow;
      g.globalAlpha = 0.92;
      g.lineCap = 'round';
      g.lineWidth = female ? 3.2 : 4.6;
      g.beginPath();
      g.moveTo(sx * 6, by + 4 + tilt * 0.5);
      g.quadraticCurveTo(sx * w * 0.62, by - 4, sx * (w + 8), by - 2 + tilt * 0.16);
      g.stroke();
      g.restore();
    }
  }

''', 'eyes')

# ── 6. mouth position / width ───────────────────────────────
once('''    const w = 10 + open * 3.5 + s * 3;
    const cy = 52;''', '''    const w = (female ? 9.5 : 8.5) + open * 3.2 + s * 2.6;
    const cy = 56;''', 'mouth')

# ── 7. headset + hair ───────────────────────────────────────
span('''  drawHeadset(g, acc, glow, t, front, H) {''', '''  /* ── hologram look ── */''', '''  drawHeadset(g, acc, glow, t, front, H) {
    g.save();
    if (!front) {
      const a = this.headMap(H, -70, 2);
      const b = this.headMap(H, 0, -102);
      const c = this.headMap(H, 70, 2);
      g.lineCap = 'round';
      g.strokeStyle = '#0a0f1e';
      g.lineWidth = 10;
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.quadraticCurveTo(b[0], b[1] - 6, c[0], c[1]);
      g.stroke();
      g.strokeStyle = hexA(acc, 0.8);
      g.lineWidth = 2.6;
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.2)';
      g.lineWidth = 1;
      g.stroke();
    } else {
      for (const sx of [-1, 1]) {
        const p = this.headMap(H, sx * 62, 12);
        const gr = g.createRadialGradient(p[0], p[1], 2, p[0], p[1], 28);
        gr.addColorStop(0, hexA(acc, 0.3 + glow * 0.45));
        gr.addColorStop(1, hexA(acc, 0));
        g.fillStyle = gr;
        this.ell(g, p[0], p[1], 28, 28);
        g.fill();

        g.save();
        g.translate(p[0], p[1]);
        g.rotate(H.a);
        g.fillStyle = '#0a1222';
        this.ell(g, 0, 0, 12, 17, 0);
        g.fill();
        g.strokeStyle = hexA(acc, 0.9);
        g.lineWidth = 2.2;
        g.stroke();
        g.fillStyle = hexA(acc, 0.16);
        this.ell(g, 0, 1, 7.4, 12, 0);
        g.fill();
        g.fillStyle = hexA(acc, 0.5 + glow * 0.45);
        this.ell(g, 0, 1, 3.2, 6.6, 0);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,.6)';
        this.ell(g, -3.4, -7, 1.6, 2.4, 0);
        g.fill();
        g.restore();
      }
      const m0 = this.headMap(H, -60, 30);
      const m1 = this.headMap(H, -44, 58);
      const m2 = this.headMap(H, -20, 60);
      g.lineCap = 'round';
      g.strokeStyle = '#0a1222';
      g.lineWidth = 4.6;
      g.beginPath();
      g.moveTo(m0[0], m0[1]);
      g.quadraticCurveTo(m1[0], m1[1], m2[0], m2[1]);
      g.stroke();
      g.strokeStyle = hexA(acc, 0.75);
      g.lineWidth = 1.4;
      g.stroke();
      g.fillStyle = hexA(acc, 0.85);
      this.ell(g, m2[0], m2[1], 3.6, 3.6);
      g.fill();
    }
    g.restore();
  }

  /* ── the hair ── */
  drawHairBack(g, L, female, t, P) {
    g.save();
    if (female) {
      g.beginPath();
      g.moveTo(0, -102);
      g.bezierCurveTo(-48, -104, -78, -66, -84, -14);
      g.bezierCurveTo(-90, 46, -106, 108, -112, 176);
      g.bezierCurveTo(-116, 226, -106, 268, -92, 302);
      g.lineTo(92, 302);
      g.bezierCurveTo(106, 268, 116, 226, 112, 176);
      g.bezierCurveTo(106, 108, 90, 46, 84, -14);
      g.bezierCurveTo(78, -66, 48, -104, 0, -102);
      g.closePath();
      const bg = g.createLinearGradient(0, -100, 0, 302);
      bg.addColorStop(0, L.hair[0]);
      bg.addColorStop(0.5, L.hair[1]);
      bg.addColorStop(1, L.hair[0]);
      g.fillStyle = bg;
      g.fill();

      const sets = [
        { pts: [[58, -70], [92, -6], [104, 84], [106, 176], [94, 274]], w: [30, 12], a: 0.9 },
        { pts: [[44, -64], [74, 4], [84, 96], [74, 186], [60, 268]], w: [26, 10], a: 0.7 },
        { pts: [[32, -58], [56, 16], [60, 108], [48, 190], [34, 258]], w: [22, 8], a: 0.85 },
      ];
      for (const sx of [-1, 1]) {
        sets.forEach((set, i) => {
          const pts = set.pts.map(([x, y]) => [x * sx, y]);
          this.lock(g, pts, set.w[0], set.w[1], i * 1.7 + (sx > 0 ? 2.4 : 0), t, 3.4);
          const lg = g.createLinearGradient(0, -80, 0, 300);
          lg.addColorStop(0, i === 1 ? L.hair[1] : L.hair[0]);
          lg.addColorStop(0.55, i === 1 ? L.hair[2] : L.hair[1]);
          lg.addColorStop(1, i === 1 ? L.hair[2] : L.hair[0]);
          g.fillStyle = lg;
          g.globalAlpha = set.a;
          g.fill();
          g.globalAlpha = 1;
          this.sheen(g, 'rgba(255,255,255,.22)', 1.6);
        });
      }
    } else {
      g.beginPath();
      g.moveTo(-52, -30);
      g.bezierCurveTo(-56, 10, -40, 34, -18, 36);
      g.lineTo(18, 36);
      g.bezierCurveTo(40, 34, 56, 10, 52, -30);
      g.closePath();
      const ng = g.createLinearGradient(0, -30, 0, 36);
      ng.addColorStop(0, L.hair[0]);
      ng.addColorStop(1, L.hair[1]);
      g.fillStyle = ng;
      g.fill();
    }
    g.restore();
  }

  drawHairFront(g, L, female, t, P) {
    const shine = female ? 'rgba(255,255,255,.34)' : 'rgba(190,225,255,.26)';
    g.save();
    if (female) {
      // crown
      g.beginPath();
      g.moveTo(-58, 10);
      g.bezierCurveTo(-66, -32, -56, -74, -30, -92);
      g.bezierCurveTo(-14, -101, 16, -101, 32, -91);
      g.bezierCurveTo(58, -72, 66, -32, 58, 10);
      g.bezierCurveTo(54, -20, 46, -40, 28, -50);
      g.bezierCurveTo(14, -57, 0, -56, -8, -44);
      g.bezierCurveTo(-24, -50, -46, -30, -58, 10);
      g.closePath();
      const cg = g.createLinearGradient(0, -102, 0, 10);
      cg.addColorStop(0, L.hair[1]);
      cg.addColorStop(0.55, L.hair[0]);
      cg.addColorStop(1, L.hair[1]);
      g.fillStyle = cg;
      g.fill();

      // bangs
      const bangs = [
        { pts: [[-10, -74], [-30, -70], [-48, -46], [-58, -16]], w: [17, 3] },
        { pts: [[-8, -76], [-26, -62], [-40, -38], [-46, -12]], w: [15, 3] },
        { pts: [[-6, -78], [-10, -58], [-6, -38], [2, -20]], w: [11, 2] },
        { pts: [[-4, -80], [16, -70], [36, -46], [52, -18]], w: [17, 3] },
        { pts: [[2, -81], [26, -70], [44, -48], [58, -22]], w: [15, 3] },
        { pts: [[6, -80], [24, -64], [32, -44], [34, -30]], w: [10, 2] },
      ];
      bangs.forEach((b, i) => {
        this.lock(g, b.pts, b.w[0], b.w[1], i * 0.9, t, 1.8);
        const bg = g.createLinearGradient(0, -82, 0, -12);
        bg.addColorStop(0, i % 2 ? L.hair[0] : L.hair[1]);
        bg.addColorStop(1, L.hair[2]);
        g.fillStyle = bg;
        g.globalAlpha = 0.96;
        g.fill();
        g.globalAlpha = 1;
        this.sheen(g, shine, 1.2);
      });

      // face-framing locks
      for (const sx of [-1, 1]) {
        const pts = [[52, -30], [62, 12], [66, 78], [58, 142]].map(([x, y]) => [x * sx, y]);
        this.lock(g, pts, 14, 5, sx > 0 ? 1.4 : 0, t, 2.6);
        const fg = g.createLinearGradient(0, -30, 0, 150);
        fg.addColorStop(0, L.hair[1]);
        fg.addColorStop(0.7, L.hair[0]);
        fg.addColorStop(1, L.hair[2]);
        g.fillStyle = fg;
        g.fill();
        this.sheen(g, shine, 1.2);
      }

      // ahoge
      this.lock(g, [[2, -96], [8, -112], [18, -120], [24, -112]], 6, 1, 0.6, t, 1.4);
      g.fillStyle = L.hair[1];
      g.fill();

      // ribbon bow
      const rx = -56, ry = -58;
      g.fillStyle = '#ff7fc8';
      g.beginPath();
      g.moveTo(rx, ry);
      g.bezierCurveTo(rx - 18, ry - 16, rx - 30, ry - 2, rx - 22, ry + 10);
      g.bezierCurveTo(rx - 12, ry + 10, rx - 4, ry + 4, rx, ry);
      g.fill();
      g.beginPath();
      g.moveTo(rx, ry);
      g.bezierCurveTo(rx - 10, ry - 18, rx - 2, ry - 28, rx + 10, ry - 20);
      g.bezierCurveTo(rx + 12, ry - 10, rx + 6, ry - 2, rx, ry);
      g.fill();
      g.fillStyle = '#ff4fae';
      this.ell(g, rx, ry, 5, 5);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.5)';
      this.ell(g, rx - 1.5, ry - 1.5, 1.8, 1.8);
      g.fill();
    } else {
      // crown
      g.beginPath();
      g.moveTo(-60, 8);
      g.bezierCurveTo(-64, -34, -50, -76, -22, -92);
      g.bezierCurveTo(-6, -100, 14, -100, 30, -90);
      g.bezierCurveTo(56, -72, 64, -34, 60, 8);
      g.bezierCurveTo(54, -22, 44, -44, 22, -54);
      g.bezierCurveTo(6, -60, -8, -56, -16, -46);
      g.bezierCurveTo(-34, -52, -52, -28, -60, 8);
      g.closePath();
      const cg = g.createLinearGradient(0, -104, 0, 10);
      cg.addColorStop(0, L.hair[1]);
      cg.addColorStop(0.6, L.hair[0]);
      cg.addColorStop(1, L.hair[1]);
      g.fillStyle = cg;
      g.fill();

      // swept spikes
      const spikes = [
        [[-26, -88], [-52, -100], [-70, -92]],
        [[-14, -94], [-26, -114], [-38, -122]],
        [[0, -97], [4, -120], [14, -128]],
        [[16, -95], [34, -112], [52, -110]],
        [[30, -85], [52, -94], [66, -84]],
        [[-8, -96], [-2, -112], [8, -116]],
      ];
      spikes.forEach((s, i) => {
        this.lock(g, s, 13, 1.5, i * 0.7, t, 1.2);
        const sg = g.createLinearGradient(0, -130, 0, -80);
        sg.addColorStop(0, L.hair[1]);
        sg.addColorStop(1, L.hair[0]);
        g.fillStyle = sg;
        g.fill();
        this.sheen(g, shine, 1);
      });

      // fringe
      const fr = [
        [[-38, -56], [-48, -36], [-44, -18]],
        [[-18, -58], [-16, -38], [-10, -24]],
        [[8, -58], [20, -42], [26, -22]],
        [[30, -54], [42, -36], [46, -16]],
      ];
      fr.forEach((f, i) => {
        this.lock(g, f, 11, 2.5, i * 0.5, t, 1);
        g.fillStyle = i % 2 ? L.hair[0] : L.hair[1];
        g.globalAlpha = 0.95;
        g.fill();
        g.globalAlpha = 1;
        this.sheen(g, shine, 1);
      });

      // sideburns
      for (const sx of [-1, 1]) {
        this.lock(g, [[54, -22], [58, -4], [54, 12]].map(([x, y]) => [x * sx, y]), 7, 2, sx > 0 ? 0.4 : 0, t, 0.8);
        g.fillStyle = L.hair[0];
        g.fill();
      }

      // headband with a light strip
      g.fillStyle = '#07090e';
      g.beginPath();
      g.moveTo(-58, -44);
      g.quadraticCurveTo(0, -62, 58, -44);
      g.lineTo(57, -32);
      g.quadraticCurveTo(0, -50, -57, -32);
      g.closePath();
      g.fill();
      g.strokeStyle = hexA(this.accent(), 0.85);
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(-54, -38);
      g.quadraticCurveTo(0, -56, 54, -38);
      g.stroke();
      g.fillStyle = hexA(this.accent(), 0.9);
      this.ell(g, 0, -47, 2.4, 2.4);
      g.fill();
    }
    g.restore();
  }

''', 'headset + hair')

# ── 8. frame: head on the neck ──────────────────────────────
span('''    g.save();
    g.translate(H.x, 70 + H.y);
    g.rotate(H.a);
    g.translate(0, -70);
    g.fillStyle = L.skin[1];''', '''    this.drawMouth(g, L, P, female);''', '''    g.save();
    this.applyHead(g, H);
    this.drawFace(g, L, P, acc, female);
    this.drawEye(g, L, -1, P, acc, female);
    this.drawEye(g, L, 1, P, acc, female);
''', 'frame head')

# ── 9. frame: back hair before the body, drop the old dome ──
span('''    const strands = this.hair[kind];''', '''    g.save();
    this.applyHead(g, H);''', '''    const Hd = { a: H.a, x: H.x, y: H.y - 70 };
    g.save();
    this.applyHead(g, H);
    this.drawHairBack(g, L, female, t, P);
    g.restore();
    this.drawHeadset(g, acc, glow, t, false, Hd);
    this.drawBody(g, L, H, acc, breath, glow);

''', 'frame back hair')

# ── 10. frame: new hair in front ───────────────────────────
span('''    {
      const dw = female ? 64 : 62;''', '''    if (th) {
      g.fillStyle = hexA(acc, 0.9);''', '''    this.drawHairFront(g, L, female, t, P);
    g.restore();
    this.drawHeadset(g, acc, glow, t, true, Hd);

''', 'frame front hair')

# ── 11. framing / scale ─────────────────────────────────────
once('''    const ex0 = female ? 0 : holo ? 40 : 58;
    const S = Math.min((this.h * 0.95) / (340 + ex0), this.w / 330);''', '''    const ex0 = female ? 0 : holo ? 40 : 0;
    const S = Math.min((this.h * 0.95) / (holo ? 340 + ex0 : 356), this.w / 330);''', 'scale')

p.write_text(src, encoding='utf-8')
print('patched', len(src))
