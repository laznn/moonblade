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
    if (id === 5 || id === 7) g.drawImage(this.images[2], 0, 0, w, h);
    else if (id < 1) g.drawImage(this.images[0], 0, 0, w, h);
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
    const ember = { 1: '#c3ff86', 4: '#ff8332', 5: '#ffdf80', 6: '#ff5566', 7: '#ffe9a8' }[id] || '#ffdf80';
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
      } else if (id === 7) {
        // 太虚：缓缓上升的星屑与斜落的光尘
        const x = (q.x + t * 9 + Math.cos(q.a + t) * 15) % W;
        const y = (q.y + 356 - ((t * 15 * n) % 356)) % 356;
        c.fillStyle = ember;
        c.globalAlpha = 0.42 + Math.sin(q.a + 2 * t) * 0.42;
        c.fillRect(x | 0, y | 0, n * 0.9, n * 0.9);
        c.globalAlpha = 0.5;
        c.fillRect(((x + 290 + t * 24) % W) | 0, (y + 120) % 356, 1, 6 + n * 2);
      } else {
        const x = (q.x + t * 7 + Math.cos(q.a + t) * 13) % W;
        const y = (q.y + 356 - ((t * (id === 4 || id === 6 ? 31 : 8) * n) % 356)) % 356;
        c.fillStyle = ember;
        c.globalAlpha = 0.54 + Math.sin(q.a + 3 * t) * 0.44;
        c.fillRect(x | 0, y | 0, 2, id === 4 || id === 6 ? n * 1.6 : 2);
        if (id === 6) {
          // 无间：下坠的灰烬
          c.fillStyle = '#d8c3c8';
          c.globalAlpha = 0.28;
          c.fillRect(((x + 190) % W) | 0, (y + 170 + t * 9 * n) % 356, 1.6, 1.6);
        }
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
        if (h.jump > 200) {
          // 光束预警：整条竖线都在发亮
          c.fillStyle = teal + '2e';
          c.fillRect(0, -340, 2 * 30, 340);
          c.fillRect(0, -340, 3 * (h.dir || 1), 340);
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
      if (h.kind === 'beam') {
        // 蚀月光束：一道贯穿天地的月白色光墙
        stage.glow(0, -120, 150, teal + 'aa');
        for (const [w, color, alpha] of [
          [54, teal + '55', 0.9],
          [30, teal + 'cc', 1],
          [11, light, 1],
        ]) {
          c.globalAlpha = alpha;
          c.fillStyle = color;
          c.fillRect(-w / 2, -360, w, 360);
        }
        c.globalAlpha = 1;
        for (let i = 0; i < 14; i++) {
          const y = -((i * 61 + stage.clock * 420) % 360);
          c.fillStyle = light;
          c.fillRect(-18 + Math.sin(i * 7 + stage.clock * 8) * 12, y, 4, 26);
        }
        c.fillStyle = teal;
        c.fillRect(-34, -12, 68, 12);
        c.fillStyle = light;
        c.fillRect(-22, -8, 44, 4);
      } else if (h.kind === 'blade') {
        // 飞羽刃：细长、飞快
        stage.glow(0, -25, 38, teal + 'b5');
        for (let i = 0; i < 3; i++) {
          c.fillStyle = [teal + '88', teal, light][i];
          c.beginPath();
          c.moveTo(-48, -3);
          c.quadraticCurveTo(24 - i * 5, -9, -14, -42 + i * 7);
          c.quadraticCurveTo(8 - i * 6, -14, -48, -3);
          c.fill();
        }
        c.fillRect(-44, -6, 34, 2);
      } else {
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
      }
    } else {
      c.globalAlpha = clamp((0.38 - t) * 5, 0, 1);
      if (h.kind === 'ice' || h.kind === 'frost' || h.kind === 'shard') {
        c.scale(1, Math.min(1, t * 28 + 0.33));
        const count = h.kind === 'shard' ? 2 : 3;
        for (const side of count === 2 ? [-1, 1] : [-1, 1, 0]) {
          const base = side * (h.kind === 'shard' ? 18 : 28),
            y = side ? -(h.kind === 'shard' ? 96 : 83) : -138;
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
      } else if (h.kind === 'bolt' || h.kind === 'chain') {
        c.beginPath();
        c.moveTo(0, 0);
        for (let k = 1; k <= 18; k++) c.lineTo(Math.cos(k * 56) * 16, -k * 21);
        for (const [w, color] of [
          [22, h.kind === 'chain' ? '#ff7b2e77' : '#aa45ff77'],
          [9, teal],
          [3, 'white'],
        ]) {
          c.lineWidth = w;
          c.strokeStyle = color;
          c.stroke();
        }
        if (h.kind === 'chain') {
          stage.glow(0, -30, 58, '#ff9a3cbb');
        }
      } else if (h.kind === 'lava') {
        // 熔岩喷发：烧红的光柱与飞溅的火星
        stage.glow(0, -90, 104, '#ff5a1cc0');
        c.fillStyle = '#ff4a1a55';
        c.fillRect(-h.radius * 0.6, -300, h.radius * 1.2, 300);
        c.fillStyle = '#ff8a2e';
        c.fillRect(-h.radius * 0.42, -220, h.radius * 0.84, 220);
        c.fillStyle = '#ffe9a0';
        c.fillRect(-h.radius * 0.2, -190, h.radius * 0.4, 190);
        for (let i = 0; i < 8; i++) {
          const yy = -((i * 37 + stage.clock * 260) % 240);
          c.fillStyle = i % 2 ? '#ffb347' : '#ff6a2a';
          c.fillRect(Math.sin(i * 5 + stage.clock * 9) * 26, yy, 3, 9);
        }
      } else if (h.kind === 'star') {
        // 落星雨：拖尾的星芒
        stage.glow(0, -40, 66, teal + 'bb');
        c.fillStyle = light;
        c.beginPath();
        c.moveTo(-6, -26);
        c.lineTo(0, -44);
        c.lineTo(6, -26);
        c.lineTo(0, -20);
        c.fill();
        c.strokeStyle = teal;
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(0, -44);
        c.lineTo(0, -6);
        c.stroke();
        c.lineWidth = 2;
        c.strokeStyle = light;
        c.beginPath();
        c.moveTo(-14, -30);
        c.lineTo(14, -30);
        c.stroke();
      } else {
        // 落星剑：垂落的剑影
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
    const final = !!stage.enrage;
    stage.glow(0, -74, final ? 128 : 101, color + (final ? 'aa' : '86'));
    c.translate(0, -79);
    c.rotate(lowMotion ? 0 : t * (final ? 1.24 : 0.76));
    c.strokeStyle = color;
    c.lineWidth = 1.5;
    const rings = final ? 3 : 2;
    for (let j = 0; j < rings; j++) {
      c.beginPath();
      c.arc(0, 0, 84 + j * 5, 0, 2 * Math.PI);
      c.stroke();
    }
    c.fillStyle = color;
    const spikes = final ? 16 : 12;
    for (let i = 0; i < spikes; i++) {
      c.rotate((Math.PI * 2) / spikes);
      c.beginPath();
      c.moveTo(-4, 85);
      c.lineTo(0, 99 + (final ? 12 : 0));
      c.lineTo(4, 85);
      c.lineTo(0, 80);
      c.fill();
    }
    if (final) {
      c.strokeStyle = '#fff4c8';
      c.lineWidth = 1;
      c.beginPath();
      c.arc(0, 0, 108 + Math.sin(t * 5) * 5, 0, 2 * Math.PI);
      c.stroke();
    }
    c.restore();
  }
}
