'use strict';

// The four middle stages share a 2 × 2 atlas. Keep one pixel clear of its seams.
class Scenery {
  async load() {
    this.images = await Promise.all(
      ['assets/moon.png', 'assets/realms.png', 'assets/eclipse.png'].map(async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
      }),
    );
  }
  paint(canvas, id) {
    const g = canvas.getContext('2d');
    const w = canvas.width,
      h = canvas.height;
    g.imageSmoothingEnabled = w < 1000;
    if (id < 1 || id === 5) g.drawImage(this.images[id === 5 ? 2 : 0], 0, 0, w, h);
    else {
      const col = (id - 1) % 2,
        row = id > 2 ? 1 : 0;
      g.fillStyle = '#0e0915';
      g.fillRect(0, 0, w, h);
      g.drawImage(
        this.images[1],
        836 * col + 1,
        row ? 472 : 0,
        834,
        row ? 469 : 470,
        0,
        0,
        w,
        row ? h : Math.round(h * 0.967),
      );
    }
  }
  // Mid-air snow, drifting ash and slanting rain each move at different depths.
  weather(c, t, id, dust) {
    c.save();
    for (const q of dust) {
      const n = (q.a % 3) + 1;
      if (id === 3) {
        c.strokeStyle = '#cce6ff80';
        c.lineWidth = 0.52;
        for (let k = 0; k < 3; k++) {
          const x = (q.x + 6200 + k * 179 - ((t * 110) % 780)) % 780,
            y = (q.y + 394 * k + t * 240 * n) % 348;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x - 4, y + n * 5);
          c.stroke();
        }
      } else if (id === 2) {
        c.fillStyle = '#ffffffbd';
        const y = (q.y + t * n * 13) % 351,
          x = q.x + Math.sin(q.a + t) * 9;
        c.fillRect(x | 0, y | 0, n * 0.68, n * 0.68);
        c.fillRect(((x + 341) % 768) | 0, ((y + 147) % 351) | 0, 1.5, 1.5);
      } else {
        const x = (q.x + t * 7 + Math.cos(q.a + t) * 13) % W;
        const y = (q.y + 356 - ((t * (id === 4 ? 31 : 8) * n) % 356)) % 356;
        c.fillStyle = id === 1 ? '#c3ff86' : id === 4 ? '#ff8332' : '#ffdf80';
        c.globalAlpha = 0.54 + Math.sin(q.a + 3 * t) * 0.44;
        c.fillRect(x | 0, y | 0, 2, id === 4 ? n * 1.6 : 2);
      }
    }
    c.restore();
  }
  hazard(stage, h) {
    const c = stage.ctx,
      t = h.age - h.wait,
      x = Math.round(h.x);
    if (h.age < 0) return;
    c.save();
    c.translate(x, FLOOR);
    const teal = h.color;
    const light = '#fffbd2';
    if (t < 0) {
      const progress = h.age / h.wait;
      const r = h.radius || 33;
      if (h.speed) {
        c.scale(h.dir, 1);
        c.fillStyle = teal + '33';
        c.fillRect(0, -20, 768, 20);
        for (let i = 0; i < 10; i++) {
          const dx = i * 86 + ((progress * 95) | 0);
          c.fillStyle = teal;
          c.beginPath();
          c.moveTo(dx, -17);
          c.lineTo(dx + 12, -10);
          c.lineTo(dx, -3);
          c.fill();
        }
      } else {
        c.fillStyle = teal + '31';
        c.fillRect(-r, -235, 2 * r, 238);
        c.fillStyle = '#220c32dc';
        c.fillRect(-r, -6, 2 * r, 12);
        c.fillStyle = teal;
        c.fillRect(-r, -5, 2 * r, 9);
        c.fillStyle = light;
        c.fillRect(-r * progress, -3, r * 2 * progress, 5);
        c.strokeStyle = teal;
        c.lineWidth = 2;
        for (const sign of [-1, 1]) {
          c.fillRect(r * sign - 1, -19, 2, 25);
          c.strokeRect(sign * r, -235, 1, 229);
        }
        const dy = -168 + progress * 39;
        stage.glow(0, dy, 32, teal + 'bb');
        c.fillStyle = '#2e0e31';
        c.beginPath();
        c.moveTo(-13, dy - 17);
        c.lineTo(13, dy - 17);
        c.lineTo(0, dy + 8);
        c.fill();
        c.fillStyle = light;
        c.beginPath();
        c.moveTo(-9, dy - 14);
        c.lineTo(9, dy - 14);
        c.lineTo(0, dy + 5);
        c.fill();
      }
    } else if (h.speed) {
      c.scale(h.dir, 1);
      stage.glow(0, -29, 46, teal + 'b5');
      for (let i = 0; i < 3; i++) {
        c.fillStyle = [teal + '72', teal, light][i];
        c.beginPath();
        c.moveTo(-65, -2);
        c.quadraticCurveTo(39 - i * 6, -7, -22, -69);
        c.quadraticCurveTo(22 - i * 9, -14, -65, -2);
        c.fill();
      }
      c.fillRect(-59, -7, 57, 2);
    } else {
      c.globalAlpha = clamp((0.38 - t) * 5, 0, 1);
      if (h.kind === 'ice' || h.kind === 'frost') {
        c.scale(1, Math.min(1, t * 28 + 0.33));
        for (const side of [-1, 1, 0]) {
          const base = side * 28,
            y = side ? -83 : -138;
          c.fillStyle = '#2866c9';
          c.beginPath();
          c.moveTo(base - 21, 0);
          c.lineTo(base * 1.58, y);
          c.lineTo(base + 23, 0);
          c.fill();
          c.fillStyle = '#9bf7ff';
          c.beginPath();
          c.moveTo(base - 21, 0);
          c.lineTo(base * 1.58, y);
          c.lineTo(base + 8, -24);
          c.fill();
          c.strokeStyle = '#faffff';
          c.lineWidth = 3;
          c.stroke();
        }
      } else if (h.kind === 'bolt') {
        c.beginPath();
        c.moveTo(0, 0);
        for (let k = 1; k <= 18; k++) c.lineTo(Math.cos(k * 56) * 16, -k * 21);
        for (const [w, color] of [
          [22, '#aa45ff77'],
          [9, teal],
          [3, 'white'],
        ]) {
          c.lineWidth = w;
          c.strokeStyle = color;
          c.stroke();
        }
      } else {
        c.fillStyle = '#b43aff9c';
        c.fillRect(-h.radius, -280, 2 * h.radius, 280);
        c.fillStyle = teal;
        c.fillRect(-31, -173, 62, 9);
        c.fillRect(-6, -212, 12, 46);
        c.beginPath();
        c.moveTo(-15, -165);
        c.lineTo(0, 0);
        c.lineTo(15, -165);
        c.fill();
        c.fillStyle = 'white';
        c.fillRect(-3, -169, 6, 157);
      }
      stage.glow(0, -13, 74, teal + 'b6');
    }
    c.restore();
  }
  aura(stage, f) {
    const c = stage.ctx,
      t = stage.clock;
    c.save();
    const color = stage.level.hue;
    stage.glow(0, -74, 101, color + '86');
    c.translate(0, -79);
    c.rotate(lowMotion ? 0 : t * 0.76);
    c.strokeStyle = color;
    c.lineWidth = 1.5;
    for (let j = 0; j < 2; j++) {
      c.beginPath();
      c.arc(0, 0, 84 + j * 5, 0, 2 * Math.PI);
      c.stroke();
    }
    c.fillStyle = color;
    for (let i = 0; i < 12; i++) {
      c.rotate(Math.PI / 6);
      c.beginPath();
      c.moveTo(-4, 85);
      c.lineTo(0, 99);
      c.lineTo(4, 85);
      c.lineTo(0, 80);
      c.fill();
    }
    c.restore();
  }
}
