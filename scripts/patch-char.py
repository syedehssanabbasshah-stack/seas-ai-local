import sys, pathlib

p = pathlib.Path('assets/js/avatar.js')
src = p.read_text(encoding='utf-8')


def span(start, end, repl, label):
    global src
    i = src.find(start)
    if i < 0:
        sys.exit('start not found: ' + label)
    if src.find(start, i + 1) >= 0:
        sys.exit('start not unique: ' + label)
    j = src.find(end, i + len(start))
    if j < 0:
        sys.exit('end not found: ' + label)
    src = src[:i] + repl + src[j:]


def once(old, new, label):
    global src
    if src.count(old) != 1:
        sys.exit('not exactly once (%d): %s' % (src.count(old), label))
    src = src.replace(old, new, 1)


# 1 ── the two palettes, exactly as the Seas character uses them ──
span('const LOOK = {', '\nconst HOLO = {', r'''const LOOK = {
  female: {
    hair: ['#3b2a78', '#7a58dc', '#ffb6ec'], tips: true, skin: ['#fff0e6', '#f6cdb8'],
    eye: '#8d7bff', eyeLo: '#2a1a66', lash: 5.2, eyeW: 16.5, eyeH: 19,
    face: { cheek: 54, chin: 82, jaw: 30 }, cloth: ['#1c2150', '#3a3f8f'], brow: '#4a3a8a', blush: 0.55, glow: 0,
  },
  male: {
    hair: ['#dfe6f2', '#f6f9ff', '#a9cdff'], tips: false, skin: ['#fde7d9', '#edc2a8'],
    eye: '#4cc2ff', eyeLo: '#0d3b9a', lash: 3.2, eyeW: 13.5, eyeH: 13.5,
    face: { cheek: 56, chin: 92, jaw: 42 }, cloth: ['#090b11', '#1c2230'], brow: '#b9c6de', blush: 0.08, glow: 1,
  },
};
''', 'LOOK')

# 2 ── the head rotates about the neck, exactly like the original ──
once('''  applyHead(g, H) {
    g.translate(H.x, H.y);
    g.rotate(H.a);
  }''', '''  applyHead(g, H) {
    g.translate(H.x, 70 + H.y);
    g.rotate(H.a);
    g.translate(0, -70);
  }''', 'applyHead')

# 3 ── body ──
span('  drawBody(g, L, H, acc, breath, glow) {', '  /* ── face ── */', r'''  drawBody(g, L, H, acc, breath, glow) {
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

''', 'drawBody')

# 4 ── face ──
span('  drawFace(g, L, P, acc, female) {', '  drawEye(g, L, sx, P, acc, female) {', r'''  drawFace(g, L, P, acc, female) {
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

''', 'drawFace')

# 5 ── eyes ──
span('  drawEye(g, L, sx, P, acc, female) {', '  drawMouth(g, L, P, female) {', r'''  drawEye(g, L, sx, P, acc, female) {
    const ex = sx * 26;
    const ey = 4;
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
      const ir = hh * 0.82;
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
      this.ell(g, ix, iy + 1, ir * 0.36, ir * 0.5, 0);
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
    if (female && o > 0.3) {
      g.strokeStyle = 'rgba(120,70,120,.35)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(-w + sx * 27, up - 3);
      g.quadraticCurveTo(ex, up - 8, w + sx * 25, up - 3);
      g.stroke();
    }
    // brow
    {
      const by = -hh * 1.5 - 9 - P.brow;
      const outerX = ex + sx * w * 1.05;
      const innerX = ex - sx * w * 1.05;
      const outerY = by + 3;
      const innerY = by - P.btilt * 1.1 + (female ? 0 : 2);
      g.save();
      g.strokeStyle = L.brow;
      g.lineCap = 'round';
      g.lineWidth = female ? 3 : 4.4;
      g.globalAlpha = 0.95;
      g.beginPath();
      g.moveTo(innerX, innerY);
      g.quadraticCurveTo(ex, by - 5, outerX, outerY);
      g.stroke();
      g.restore();
    }
  }

''', 'drawEye')

# 6 ── mouth ──
span('  drawMouth(g, L, P, female) {', '  drawHeadset(g, acc, glow, t, front, H) {', r'''  drawMouth(g, L, P, female) {
    const open = P.mouth;
    const s = P.smile;
    const w = 10 + open * 3.5 + s * 3;
    const cy = 52;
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

''', 'drawMouth')

# 7 ── headset ──
span('  drawHeadset(g, acc, glow, t, front, H) {', '  /* ── the hair ── */', r'''  drawHeadset(g, acc, glow, t, front, H) {
    g.save();
    if (!front) {
      const a = this.headMap(H, -66, -8);
      const b = this.headMap(H, 0, -98);
      const c = this.headMap(H, 66, -8);
      g.strokeStyle = hexA(acc, 0.85);
      g.lineWidth = 5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.quadraticCurveTo(b[0], b[1] - 4, c[0], c[1]);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.18)';
      g.lineWidth = 1.6;
      g.stroke();
    } else {
      for (const sx of [-1, 1]) {
        const p = this.headMap(H, sx * 66, 6);
        const gr = g.createRadialGradient(p[0], p[1], 2, p[0], p[1], 22);
        gr.addColorStop(0, hexA(acc, 0.35 + glow * 0.5));
        gr.addColorStop(1, hexA(acc, 0));
        g.fillStyle = gr;
        this.ell(g, p[0], p[1], 24, 24);
        g.fill();
        g.fillStyle = '#0f1b33';
        g.strokeStyle = hexA(acc, 0.9);
        g.lineWidth = 2.4;
        this.ell(g, p[0], p[1], 11, 15, H.a);
        g.fill();
        g.stroke();
        g.fillStyle = hexA(acc, 0.5 + glow * 0.5);
        this.ell(g, p[0], p[1], 4.5, 6.5, H.a);
        g.fill();
      }
      const m0 = this.headMap(H, 64, 18);
      const m1 = this.headMap(H, 38, 64);
      g.strokeStyle = '#0f1b33';
      g.lineWidth = 3.4;
      g.beginPath();
      g.moveTo(m0[0], m0[1]);
      g.quadraticCurveTo(m0[0] - 6, m1[1] + 4, m1[0], m1[1]);
      g.stroke();
      g.strokeStyle = hexA(acc, 0.7);
      g.lineWidth = 1.2;
      g.stroke();
      g.fillStyle = hexA(acc, 0.7 + glow * 0.3);
      this.ell(g, m1[0], m1[1], 4, 3);
      g.fill();
    }
    g.restore();
  }

''', 'drawHeadset')

# 8 ── hair: the solid back sheet (body space, follows the head) ──
span('  drawHairBack(g, L, female, t, P) {', '  drawHairFront(g, L, female, t, P) {', r'''  drawHairBack(g, L, female, H) {
    if (!female) return;
    g.save();
    g.fillStyle = L.hair[0];
    g.beginPath();
    const m = this.headMap(H, -60, -44);
    g.moveTo(m[0], m[1]);
    const c1 = this.headMap(H, -72, 60);
    const c2 = this.headMap(H, -80, 150);
    const e1 = this.headMap(H, -70, 170);
    g.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], e1[0], e1[1]);
    const e2 = this.headMap(H, 70, 170);
    const d1 = this.headMap(H, 80, 150);
    const d2 = this.headMap(H, 72, 60);
    const m2 = this.headMap(H, 60, -44);
    g.lineTo(e2[0], e2[1]);
    g.bezierCurveTo(d1[0], d1[1], d2[0], d2[1], m2[0], m2[1]);
    const top = this.headMap(H, 0, -100);
    g.quadraticCurveTo(top[0], top[1], m[0], m[1]);
    g.fill();
    g.restore();
  }

''', 'drawHairBack')

# 9 ── hair: the dome, the ribbon / headband (head space) ──
span('  drawHairFront(g, L, female, t, P) {', '  /* ── hologram look ── */', r'''  drawHairFront(g, L, female, t) {
    const acc = this.accent();
    g.save();
    const dw = female ? 64 : 62;
    const dh = female ? 100 : 96;
    g.fillStyle = L.hair[0];
    g.beginPath();
    g.moveTo(-dw, -6);
    g.bezierCurveTo(-dw - 8, -74, -34, -dh, 0, -dh);
    g.bezierCurveTo(36, -dh, dw + 8, -74, dw, -6);
    g.bezierCurveTo(dw - 4, -34, 40, -52, 0, -58);
    g.bezierCurveTo(-40, -52, -dw + 4, -34, -dw, -6);
    g.closePath();
    g.fill();

    const hl = g.createLinearGradient(-40, -100, 40, -60);
    hl.addColorStop(0, 'rgba(255,255,255,0)');
    hl.addColorStop(0.5, female ? 'rgba(255,255,255,.38)' : 'rgba(120,160,255,.28)');
    hl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hl;
    g.beginPath();
    g.moveTo(-44, -86);
    g.quadraticCurveTo(0, -104, 44, -86);
    g.quadraticCurveTo(0, -92, -44, -86);
    g.fill();

    if (!female) {
      // black headband pushed up on the forehead, with a blue light strip
      g.fillStyle = '#07090e';
      g.beginPath();
      g.moveTo(-64, -40);
      g.quadraticCurveTo(0, -56, 64, -40);
      g.lineTo(63, -26);
      g.quadraticCurveTo(0, -42, -63, -26);
      g.closePath();
      g.fill();
      g.strokeStyle = hexA(acc, 0.85);
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(-60, -33);
      g.quadraticCurveTo(0, -49, 60, -33);
      g.stroke();
    } else {
      // hair ribbon + glowing earrings
      g.fillStyle = '#ff7fc8';
      g.beginPath();
      g.moveTo(-50, -64);
      g.quadraticCurveTo(-72, -84, -76, -60);
      g.quadraticCurveTo(-64, -56, -50, -64);
      g.fill();
      g.beginPath();
      g.moveTo(-50, -64);
      g.quadraticCurveTo(-48, -92, -68, -90);
      g.quadraticCurveTo(-62, -72, -50, -64);
      g.fill();
      g.fillStyle = '#ff4fae';
      this.ell(g, -51, -64, 5.5, 5.5);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.55)';
      this.ell(g, -53, -66, 2, 2);
      g.fill();
      for (const sx of [-1, 1]) {
        const gl = g.createRadialGradient(sx * (L.face.cheek + 3), 22, 0, sx * (L.face.cheek + 3), 22, 9);
        gl.addColorStop(0, hexA(acc, 0.95));
        gl.addColorStop(1, hexA(acc, 0));
        g.fillStyle = gl;
        this.ell(g, sx * (L.face.cheek + 3), 22, 9, 9);
        g.fill();
      }
    }
    g.restore();
  }

''', 'drawHairFront')

# 10 ── the frame: exactly the original drawing order ──
span('    /* character look */\n', '    g.setTransform(scale, 0, 0, scale, 0, 0);\n  }\n}', r'''    /* character look */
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

    // hair physics
    const Hd = { a: H.a, x: H.x, y: H.y - 70 };
    const strands = this.hair[kind];
    const steps = Math.max(1, Math.min(3, Math.round(dt / 0.0166)));
    for (let q = 0; q < steps; q++) {
      for (const s of strands) this.stepStrand(g, s, Hd, wind + Math.sin(t * 2.3 + s.rx * 0.05) * 0.07, 1);
    }

    // back hair sheet, then the strands that hang behind
    this.drawHairBack(g, L, female, Hd);
    for (const s of strands) if (s.layer === 'back') this.drawStrand(g, s, L);
    this.drawHeadset(g, acc, glow, t, false, Hd);
    this.drawBody(g, L, H, acc, breath, glow);

    // head (rotates about the neck)
    g.save();
    this.applyHead(g, H);
    this.drawFace(g, L, P, acc, female);
    this.drawEye(g, L, -1, P, acc, female);
    this.drawEye(g, L, 1, P, acc, female);
    this.drawMouth(g, L, P, female);
    this.drawHairFront(g, L, female, t);
    g.restore();

    // fringe, side locks, ahoge, spikes
    for (const s of strands) if (s.layer !== 'back') this.drawStrand(g, s, L);
    this.drawHeadset(g, acc, glow, t, true, Hd);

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
}''', 'frame')

# 11 ── the character is framed the way the original framed it ──
once('''    const ex0 = female ? 0 : holo ? 40 : 16;
    const S = Math.min((this.h * 0.95) / (holo ? 340 + ex0 : 356), this.w / 330);''',
     '''    const ex0 = female ? 0 : holo ? 40 : 58;
    const S = Math.min((this.h * 0.95) / (340 + ex0), this.w / 330);''', 'framing')

p.write_text(src, encoding='utf-8')
print('patched', len(src), 'bytes')
