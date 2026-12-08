import sys, pathlib

p = pathlib.Path('assets/js/avatar.js')
src = p.read_text(encoding='utf-8')

start = '  /* ── the hair ── */'
end = '  /* ── hologram look ── */'
i = src.find(start)
j = src.find(end)
if i < 0 or j < 0:
    sys.exit('hair block not found')

new = '''  /* ── the hair ── */
  drawHairBack(g, L, female, t, P) {
    g.save();
    if (female) {
      g.beginPath();
      g.moveTo(0, -104);
      g.bezierCurveTo(-50, -106, -80, -70, -86, -16);
      g.bezierCurveTo(-92, 24, -100, 70, -104, 118);
      g.bezierCurveTo(-108, 168, -102, 222, -94, 262);
      g.bezierCurveTo(-90, 282, -84, 294, -76, 302);
      g.lineTo(76, 302);
      g.bezierCurveTo(84, 294, 90, 282, 94, 262);
      g.bezierCurveTo(102, 222, 108, 168, 104, 118);
      g.bezierCurveTo(100, 70, 92, 24, 86, -16);
      g.bezierCurveTo(80, -70, 50, -106, 0, -104);
      g.closePath();
      const bg = g.createLinearGradient(0, -104, 0, 302);
      bg.addColorStop(0, L.hair[0]);
      bg.addColorStop(0.35, L.hair[1]);
      bg.addColorStop(0.8, L.hair[0]);
      bg.addColorStop(1, L.hair[2]);
      g.fillStyle = bg;
      g.fill();

      const sets = [
        { pts: [[44, -92], [82, -46], [98, 26], [94, 108], [84, 198], [76, 292]], w: [30, 12], a: 0.95, tone: 0 },
        { pts: [[32, -90], [66, -36], [80, 44], [72, 126], [60, 216], [50, 288]], w: [25, 9], a: 0.8, tone: 1 },
        { pts: [[20, -86], [46, -26], [56, 54], [46, 136], [36, 216], [26, 280]], w: [20, 7], a: 0.9, tone: 0 },
      ];
      for (const sx of [-1, 1]) {
        sets.forEach((set, i) => {
          const pts = set.pts.map(([x, y]) => [x * sx, y]);
          this.lock(g, pts, set.w[0], set.w[1], i * 1.7 + (sx > 0 ? 2.4 : 0), t, 3.6);
          const lg = g.createLinearGradient(0, -90, 0, 300);
          lg.addColorStop(0, set.tone ? L.hair[1] : L.hair[0]);
          lg.addColorStop(0.45, set.tone ? L.hair[2] : L.hair[1]);
          lg.addColorStop(1, set.tone ? L.hair[2] : L.hair[0]);
          g.fillStyle = lg;
          g.globalAlpha = set.a;
          g.fill();
          g.globalAlpha = 1;
          this.sheen(g, 'rgba(255,255,255,.2)', 1.6);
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
    const shine = female ? 'rgba(255,255,255,.32)' : 'rgba(200,232,255,.26)';
    g.save();
    if (female) {
      // the cap of hair: crown + fringe in one shaped sheet
      g.beginPath();
      g.moveTo(-58, 8);
      g.bezierCurveTo(-64, -36, -54, -76, -28, -92);
      g.bezierCurveTo(-12, -101, 14, -101, 30, -91);
      g.bezierCurveTo(56, -76, 64, -36, 58, 8);
      g.bezierCurveTo(54, -18, 48, -30, 42, -35);
      g.bezierCurveTo(34, -39, 26, -31, 18, -27);
      g.bezierCurveTo(10, -37, 2, -45, -8, -43);
      g.bezierCurveTo(-20, -39, -32, -29, -38, -31);
      g.bezierCurveTo(-46, -33, -54, -16, -58, 8);
      g.closePath();
      const cg = g.createLinearGradient(0, -104, 0, 8);
      cg.addColorStop(0, L.hair[1]);
      cg.addColorStop(0.5, L.hair[0]);
      cg.addColorStop(1, L.hair[1]);
      g.fillStyle = cg;
      g.fill();

      // locks over the fringe
      const bangs = [
        { pts: [[-8, -88], [-26, -74], [-44, -50], [-56, -24]], w: [16, 2] },
        { pts: [[-5, -90], [-18, -70], [-24, -46], [-21, -31]], w: [12, 2] },
        { pts: [[-2, -92], [10, -72], [22, -50], [31, -33]], w: [14, 2] },
        { pts: [[6, -90], [30, -72], [46, -48], [56, -26]], w: [15, 2] },
        { pts: [[-16, -86], [-34, -66], [-46, -42], [-48, -30]], w: [11, 2] },
      ];
      bangs.forEach((b, i) => {
        this.lock(g, b.pts, b.w[0], b.w[1], i * 0.9, t, 1.8);
        const bg = g.createLinearGradient(0, -92, 0, -24);
        bg.addColorStop(0, i % 2 ? L.hair[0] : L.hair[1]);
        bg.addColorStop(1, i % 2 ? L.hair[1] : L.hair[2]);
        g.fillStyle = bg;
        g.globalAlpha = 0.95;
        g.fill();
        g.globalAlpha = 1;
        this.sheen(g, shine, 1.2);
      });

      // the part
      g.strokeStyle = 'rgba(20,10,40,.5)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(-9, -90);
      g.quadraticCurveTo(-13, -70, -10, -50);
      g.stroke();

      // long locks framing the face
      for (const sx of [-1, 1]) {
        const pts = [[50, -32], [60, 6], [56, 58], [64, 112], [58, 158]].map(([x, y]) => [x * sx, y]);
        this.lock(g, pts, 12, 5, sx > 0 ? 1.4 : 0, t, 2.6);
        const fg = g.createLinearGradient(0, -30, 0, 160);
        fg.addColorStop(0, L.hair[1]);
        fg.addColorStop(0.62, L.hair[0]);
        fg.addColorStop(1, L.hair[2]);
        g.fillStyle = fg;
        g.fill();
        this.sheen(g, shine, 1.1);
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
      // short silver hair: crown with a spiked fringe
      g.beginPath();
      g.moveTo(-60, 6);
      g.bezierCurveTo(-64, -36, -50, -78, -22, -94);
      g.bezierCurveTo(-6, -102, 14, -102, 30, -92);
      g.bezierCurveTo(56, -74, 64, -36, 60, 6);
      g.lineTo(53, -18);
      g.lineTo(45, -40);
      g.lineTo(38, -27);
      g.lineTo(30, -44);
      g.lineTo(22, -29);
      g.lineTo(12, -46);
      g.lineTo(4, -30);
      g.lineTo(-6, -44);
      g.lineTo(-14, -28);
      g.lineTo(-24, -42);
      g.lineTo(-33, -26);
      g.lineTo(-43, -40);
      g.lineTo(-52, -17);
      g.closePath();
      const cg = g.createLinearGradient(0, -106, 0, 8);
      cg.addColorStop(0, L.hair[1]);
      cg.addColorStop(0.55, L.hair[0]);
      cg.addColorStop(1, L.hair[1]);
      g.fillStyle = cg;
      g.fill();

      // swept spikes above the crown
      const spikes = [
        [[-30, -88], [-56, -102], [-72, -92]],
        [[-16, -94], [-28, -116], [-40, -124]],
        [[0, -97], [4, -122], [16, -130]],
        [[18, -95], [38, -114], [56, -112]],
        [[32, -84], [56, -94], [70, -82]],
        [[-6, -96], [0, -114], [10, -120]],
      ];
      spikes.forEach((s, i) => {
        this.lock(g, s, 13, 1.5, i * 0.7, t, 1.2);
        const sg = g.createLinearGradient(0, -132, 0, -80);
        sg.addColorStop(0, L.hair[1]);
        sg.addColorStop(1, L.hair[0]);
        g.fillStyle = sg;
        g.fill();
        this.sheen(g, shine, 1);
      });

      // jagged fringe locks
      const fr = [
        [[-42, -54], [-50, -34], [-48, -18]],
        [[-22, -56], [-22, -36], [-16, -22]],
        [[2, -58], [14, -40], [18, -24]],
        [[26, -54], [38, -36], [42, -18]],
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
        this.lock(g, [[54, -20], [58, -2], [53, 14]].map(([x, y]) => [x * sx, y]), 7, 2, sx > 0 ? 0.4 : 0, t, 0.8);
        g.fillStyle = L.hair[0];
        g.fill();
      }

      // headband with a light strip
      g.fillStyle = '#07090e';
      g.beginPath();
      g.moveTo(-56, -40);
      g.quadraticCurveTo(0, -56, 56, -40);
      g.lineTo(55, -30);
      g.quadraticCurveTo(0, -46, -55, -30);
      g.closePath();
      g.fill();
      g.strokeStyle = hexA(this.accent(), 0.85);
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(-52, -35);
      g.quadraticCurveTo(0, -51, 52, -35);
      g.stroke();
      g.fillStyle = hexA(this.accent(), 0.9);
      this.ell(g, 0, -42, 2.2, 2.2);
      g.fill();
    }
    g.restore();
  }

'''

src = src[:i] + new + src[j:]
p.write_text(src, encoding='utf-8')
print('hair replaced', len(src))
