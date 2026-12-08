import sys, pathlib

p = pathlib.Path('assets/js/avatar.js')
src = p.read_text(encoding='utf-8')

start = '  drawHairFront(g, L, female, t, P) {'
end = '  /* ── hologram look ── */'
i = src.find(start)
j = src.find(end)
if i < 0 or j < 0:
    sys.exit('front hair not found')

new = '''  drawHairFront(g, L, female, t, P) {
    const shine = female ? 'rgba(255,235,255,.26)' : 'rgba(210,238,255,.24)';
    const line = (pts, width, color, alpha, sway) => {
      const path = [];
      const n = pts.length;
      for (let i = 0; i < n - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        for (let k = 0; k <= 10; k++) {
          const u = k / 10;
          const off = Math.sin(t * 1.1 + i + u + sway) * sway * 1.2 * u * u;
          path.push([a[0] + (b[0] - a[0]) * u + off, a[1] + (b[1] - a[1]) * u]);
        }
      }
      g.save();
      g.globalAlpha = alpha;
      g.strokeStyle = color;
      g.lineWidth = width;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(path[0][0], path[0][1]);
      for (let i = 1; i < path.length; i++) g.lineTo(path[i][0], path[i][1]);
      g.stroke();
      g.restore();
    };

    g.save();
    if (female) {
      // one clean crown + fringe shape
      g.beginPath();
      g.moveTo(-58, 8);
      g.bezierCurveTo(-64, -36, -54, -76, -28, -92);
      g.bezierCurveTo(-12, -101, 14, -101, 30, -91);
      g.bezierCurveTo(56, -76, 64, -36, 58, 8);
      g.bezierCurveTo(54, -16, 48, -28, 42, -33);
      g.bezierCurveTo(34, -37, 26, -31, 18, -28);
      g.bezierCurveTo(10, -36, 2, -42, -8, -40);
      g.bezierCurveTo(-20, -36, -32, -29, -38, -31);
      g.bezierCurveTo(-46, -33, -54, -14, -58, 8);
      g.closePath();
      const cg = g.createLinearGradient(0, -104, 0, 8);
      cg.addColorStop(0, L.hair[1]);
      cg.addColorStop(0.45, L.hair[0]);
      cg.addColorStop(1, L.hair[1]);
      g.fillStyle = cg;
      g.fill();

      // volume light on the crown
      const hl = g.createRadialGradient(-18, -72, 2, -18, -72, 58);
      hl.addColorStop(0, 'rgba(255,235,255,.3)');
      hl.addColorStop(1, 'rgba(255,235,255,0)');
      g.fillStyle = hl;
      g.beginPath();
      g.ellipse(-12, -70, 56, 40, -0.2, 0, TAU);
      g.fill();

      // strands of the fringe
      line([[-8, -80], [-26, -64], [-40, -48], [-50, -28]], 9, shine, 0.1, 1.2);
      line([[-8, -80], [-26, -64], [-40, -48], [-50, -28]], 2.4, shine, 0.45, 1.2);
      line([[-3, -82], [8, -66], [18, -50], [23, -34]], 2.2, shine, 0.4, 0.8);
      line([[3, -84], [24, -66], [40, -50], [50, -30]], 9, shine, 0.1, 1.6);
      line([[3, -84], [24, -66], [40, -50], [50, -30]], 2.4, shine, 0.42, 1.6);
      line([[-16, -76], [-32, -60], [-42, -44], [-44, -32]], 1.8, shine, 0.32, 0.6);

      // the part
      line([[-9, -86], [-13, -68], [-11, -50]], 2.2, 'rgba(255,225,255,.3)', 0.6, 0.4);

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
      // short silver hair: a swept crown with deep fringe points
      g.beginPath();
      g.moveTo(-60, 6);
      g.bezierCurveTo(-64, -36, -50, -78, -22, -94);
      g.bezierCurveTo(-6, -102, 14, -102, 30, -92);
      g.bezierCurveTo(56, -74, 64, -36, 60, 6);
      g.lineTo(54, -24);
      g.lineTo(46, -46);
      g.lineTo(39, -26);
      g.lineTo(30, -48);
      g.lineTo(21, -28);
      g.lineTo(11, -50);
      g.lineTo(3, -30);
      g.lineTo(-8, -48);
      g.lineTo(-16, -28);
      g.lineTo(-26, -46);
      g.lineTo(-35, -26);
      g.lineTo(-45, -44);
      g.lineTo(-53, -22);
      g.closePath();
      const cg = g.createLinearGradient(0, -106, 0, 8);
      cg.addColorStop(0, L.hair[1]);
      cg.addColorStop(0.5, L.hair[0]);
      cg.addColorStop(1, L.hair[1]);
      g.fillStyle = cg;
      g.fill();

      // volume light
      const hl = g.createRadialGradient(-14, -76, 2, -14, -76, 56);
      hl.addColorStop(0, 'rgba(255,255,255,.32)');
      hl.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = hl;
      g.beginPath();
      g.ellipse(-10, -72, 52, 34, -0.15, 0, TAU);
      g.fill();

      // swept spikes
      const spikes = [
        [[-32, -86], [-58, -98], [-76, -88]],
        [[-14, -92], [-24, -112], [-36, -120]],
        [[2, -95], [8, -116], [20, -122]],
        [[22, -92], [44, -108], [62, -104]],
        [[38, -78], [62, -86], [76, -72]],
      ];
      spikes.forEach((s, i) => {
        this.lock(g, s, 14, 1.5, i * 0.7, t, 1.2);
        const sg = g.createLinearGradient(0, -126, 0, -76);
        sg.addColorStop(0, L.hair[1]);
        sg.addColorStop(1, L.hair[0]);
        g.fillStyle = sg;
        g.fill();
        this.sheen(g, shine, 1.1);
      });

      // fringe strands
      line([[-10, -84], [12, -70], [34, -54], [50, -30]], 10, shine, 0.1, 1.2);
      line([[-10, -84], [12, -70], [34, -54], [50, -30]], 2.4, shine, 0.5, 1.2);
      line([[-20, -78], [-30, -60], [-36, -40], [-34, -28]], 2, shine, 0.35, 0.8);
      line([[4, -82], [16, -66], [22, -48], [24, -32]], 1.8, shine, 0.3, 0.6);

      // sideburns
      for (const sx of [-1, 1]) {
        this.lock(g, [[54, -20], [58, -2], [53, 14]].map(([x, y]) => [x * sx, y]), 7, 2, sx > 0 ? 0.4 : 0, t, 0.8);
        g.fillStyle = L.hair[0];
        g.fill();
      }

      // headband with a light strip
      g.fillStyle = '#07090e';
      g.beginPath();
      g.moveTo(-56, -46);
      g.quadraticCurveTo(0, -60, 56, -46);
      g.lineTo(55, -36);
      g.quadraticCurveTo(0, -50, -55, -36);
      g.closePath();
      g.fill();
      g.strokeStyle = hexA(this.accent(), 0.85);
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(-52, -41);
      g.quadraticCurveTo(0, -55, 52, -41);
      g.stroke();
      g.fillStyle = hexA(this.accent(), 0.9);
      this.ell(g, 0, -48, 2.2, 2.2);
      g.fill();
    }
    g.restore();
  }

'''

src = src[:i] + new + src[j:]
p.write_text(src, encoding='utf-8')
print('front hair replaced', len(src))
