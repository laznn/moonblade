'use strict';

// 场景：前 8 关沿用 moon / realms / eclipse 三张图集；后 8 关用渲染导出的手绘宽景（STAGE_URLS）。
// v15：战场加宽到 1152、视野 960×540（原 768×432），背景按整幅 1152×540 绘制、随镜头横向滚动；地面线统一对齐 FLOOR=426。
const SCENE_FLOOR = 0.76; // 旧图集的地面线（占原图高度比例）
const STAGE_FLOORS = {}; // 新舞台图的地面线（export 时回报，缺省 0.785）
const STAGE_IDS = [8, 9, 10, 11, 12, 13, 14, 15];
const STAGE_URLS = {
  8: 'assets/stages/stage-08.webp',
  9: 'assets/stages/stage-09-v20.webp',
  10: 'assets/stages/stage-10.webp',
  11: 'assets/stages/stage-11.webp',
  12: 'assets/stages/stage-12.webp',
  13: 'assets/stages/stage-13.webp',
  14: 'assets/stages/stage-14-v20.webp',
  15: 'assets/stages/stage-15-v20.webp',
};
const STAGE_WEATHER = {
  8: { color: '#ff5a6e', mode: 'rise', speed: 14, size: 2.1 },
  9: { color: '#ff9a4a', mode: 'rise', speed: 30, size: 1.8 },
  10: { color: '#e8fbff', mode: 'snow', speed: 12, size: 1.4 },
  11: { color: '#ff4a5e', mode: 'fall', speed: 26, size: 2.6 },
  12: { color: '#ffe08a', mode: 'rise', speed: 16, size: 1.7 },
  13: { color: '#c39bff', mode: 'streak', speed: 34, size: 2.2 },
  14: { color: '#6ff2c8', mode: 'rise', speed: 18, size: 2.2 },
  15: { color: '#ffe27a', mode: 'rise', speed: 13, size: 2.0 },
};
class Scenery {
  async load() {
    this.images = await Promise.all(
      ['assets/moon.webp', 'assets/realms.webp', 'assets/eclipse.webp'].map(async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
      }),
    );
    this.stages = {};
    await Promise.all(
      STAGE_IDS.map(async (id) => {
        try {
          const image = new Image();
          image.src = STAGE_URLS[id];
          await image.decode();
          this.stages[id] = image;
        } catch {
          this.stages[id] = null;
        }
      }),
    );
  }
  // 16:9 缩略图（选关卡片）
  paint(canvas, id) {
    const g = canvas.getContext('2d');
    const w = canvas.width,
      h = canvas.height;
    g.imageSmoothingEnabled = w < 1000;
    const plate=Forge.realm(id);
    if(plate){g.drawImage(plate,96,0,960,540,0,0,w,h);return}
    const st = this.stages[id];
    if (st) {
      const s = Math.max(w / st.naturalWidth, h / st.naturalHeight);
      g.drawImage(st, (w - st.naturalWidth * s) / 2, (h - st.naturalHeight * s) / 2, st.naturalWidth * s, st.naturalHeight * s);
      return;
    }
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
  // 宽景：pan 模式铺满 1152×540 世界（canvas 2× = 2304×1080，地面线对齐 FLOOR）；
  // v18：view 模式（巨型 Boss 关 sceneK>1）按 VIEW_W×VIEW_H 整幅 16:9 铺满（canvas 2×），不镜像、不平移。
  paintWide(canvas, id) {
    const g = canvas.getContext('2d');
    const view = typeof VIEW_W !== 'undefined' && VIEW_W > VW + 0.5;
    const W = stageWorldW(),
      H = 540,
      s = 2; // 后备分辨率倍率
    const Wc = view ? VIEW_W : W,
      Hc = view ? VIEW_H : H;
    if (canvas.width !== Wc * s || canvas.height !== Hc * s) {
      canvas.width = Wc * s;
      canvas.height = Hc * s;
    }
    const plate=Forge.realm(id);
    if(plate){g.imageSmoothingEnabled=false;g.drawImage(plate,0,0,canvas.width,canvas.height);return}
    g.imageSmoothingEnabled = true;
    g.fillStyle = '#0e0915';
    g.fillRect(0, 0, canvas.width, canvas.height);
    const st = this.stages[id];
    // 后八关：渲染导出的 1920×1080 整幅手绘宽景。中间 960×540（=1920×1080 @2×）整幅显示，
    // 左右各 96 world（=192px @2×）用镜像延展 —— 既保留整幅画面（日月/宫殿/花海），又给宽战场留出滚动空间。
    // v15：sideW = (1152−960)/2 = 96 world；centerW = 2304 − 2×192 = 1920px（正好 960 world）。
    if (st && id >= 8) {
      if (view) {
        // v18：整幅 1920×1080 舞台图铺满 VIEW_W×VIEW_H（16:9 整幅不裁切、无镜像，地面对齐 FLOOR≈0.789H）
        const cwv = canvas.width,
          chv = canvas.height;
        g.imageSmoothingEnabled = true;
        g.drawImage(st, 0, 0, st.naturalWidth, st.naturalHeight, 0, 0, cwv, chv);
        const wthv = STAGE_WEATHER[id];
        g.save();
        g.globalCompositeOperation = 'soft-light';
        g.globalAlpha = 0.16;
        g.fillStyle = wthv ? wthv.color : '#ffffff';
        g.fillRect(0, 0, cwv, chv);
        g.restore();
        return;
      }
      const cw = canvas.width,
        ch = canvas.height;
      const sideW = Math.round(((W - VW) / 2) * s); // 96*2 = 192
      const centerW = cw - sideW * 2;
      const srcSide = Math.round((sideW / centerW) * st.naturalWidth); // 镜像用的源宽度
      g.imageSmoothingEnabled = true;
      g.drawImage(st, 0, 0, st.naturalWidth, st.naturalHeight, sideW, 0, centerW, ch);
      g.save();
      g.translate(sideW, 0);
      g.scale(-1, 1);
      g.drawImage(st, 0, 0, srcSide, st.naturalHeight, 0, 0, sideW, ch);
      g.restore();
      g.save();
      g.translate(cw, 0);
      g.scale(-1, 1);
      g.drawImage(st, st.naturalWidth - srcSide, 0, srcSide, st.naturalHeight, 0, 0, sideW, ch);
      g.restore();
      // 两侧压暗，视觉重心留在中央 16:9 构图
      for (const [x0, x1] of [
        [0, sideW + 60],
        [cw, cw - sideW - 60],
      ]) {
        const gr = g.createLinearGradient(x0, 0, x1, 0);
        gr.addColorStop(0, 'rgba(8,4,12,0.62)');
        gr.addColorStop(1, 'rgba(8,4,12,0)');
        g.fillStyle = gr;
        g.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), ch);
      }
      const wth = STAGE_WEATHER[id];
      g.save();
      g.globalCompositeOperation = 'soft-light';
      g.globalAlpha = 0.14;
      g.fillStyle = wth ? wth.color : '#ffffff';
      g.fillRect(0, 0, cw, ch);
      g.restore();
      return;
    }
    let img = null,
      sx = 0,
      sy = 0,
      sw = 0,
      sh = 0,
      floor = SCENE_FLOOR;
    if (st) {
      img = st;
      sw = st.naturalWidth;
      sh = st.naturalHeight;
      floor = STAGE_FLOORS[id] || 0.785;
    } else if (id === 5 || id === 7) {
      img = this.images[2];
      sw = img.naturalWidth;
      sh = img.naturalHeight;
      floor = 0.74;
    } else if (id < 1) {
      img = this.images[0];
      sw = img.naturalWidth;
      sh = img.naturalHeight;
      floor = 0.76;
    } else if (id <= 7) {
      img = this.images[1];
      const col = (id - 1) % 2,
        row = id > 2 ? 1 : 0;
      sx = 836 * col + 1;
      sy = row ? 472 : 0;
      sw = 834;
      sh = row ? 469 : 470;
      floor = 0.755;
    }
    if (!img) return;
    // 后八关若舞台图尚未就绪：用旧图 + 滤镜临时顶替（不影响运行）
    if (!st && id >= 8) {
      const map = { 8: 0, 9: 4, 10: 2, 11: 0, 12: 5, 13: 3, 14: 1, 15: 7 };
      const base = map[id];
      return this.paintWideTinted(canvas, base, id);
    }
    const drawW = Wc * s;
    const drawH = (sh * drawW) / sw;
    const targetFloor = FLOOR * s; // v18：地面随 sceneK（426 / 532.5 / 639）；pan 模式=426 同 v17
    const dy = targetFloor - floor * drawH;
    g.drawImage(img, sx, sy, sw, sh, 0, dy, drawW, drawH);
    // 后八关叠一层主题氛围色（很淡），让 exported 舞台与像素角色更融洽
    if (id >= 8) {
      const w = STAGE_WEATHER[id];
      g.save();
      g.globalCompositeOperation = 'soft-light';
      g.globalAlpha = 0.16;
      g.fillStyle = w ? w.color : '#ffffff';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.restore();
    }
  }
  paintWideTinted(canvas, id, targetId) {
    // 临时代替：用旧图 + hue 滤镜画宽景（舞台 PNG 缺失时）
    const g = canvas.getContext('2d');
    const filter = ['hue-rotate(320deg) saturate(1.15) brightness(0.9)', 'hue-rotate(24deg) saturate(1.35)', 'hue-rotate(190deg) saturate(1.15) brightness(1.05)', 'hue-rotate(330deg) saturate(1.3) brightness(0.92)', 'hue-rotate(150deg) saturate(1.2)', 'hue-rotate(250deg) saturate(1.25) brightness(0.96)', 'hue-rotate(280deg) saturate(1.2) brightness(0.9)', 'hue-rotate(30deg) saturate(1.1) brightness(1.1)'][targetId - 8];
    g.save();
    try {
      g.filter = filter || 'none';
    } catch {}
    const st = this.stages[id];
    this.paintWide(canvas, id);
    g.restore();
    if (!st) return;
  }
  // 天气：前 8 关不变；后 8 关按主题用不同粒子（落樱/火星/雪/落叶/星屑/鬼火/金尘）。
  weather(c, t, id, dust) {
    c.save();
    const ember = { 1: '#c3ff86', 4: '#ff8332', 5: '#ffdf80', 6: '#ff5566', 7: '#ffe9a8' }[id] || '#ffdf80';
    // v18：天气粒子 x 覆盖世界宽 W（1152），y 覆盖当前世界视野高度带（YB = FLOOR+24；sceneK=1 → 450 同 v17）。
    const W = stageWorldW(),
      YB = FLOOR + 24;
    if (id >= 8) {
      const w = STAGE_WEATHER[id] || { color: '#ffe9a8', mode: 'rise', speed: 16, size: 2 };
      for (const q of dust) {
        const n = (q.a % 3) + 1;
        if (w.mode === 'snow') {
          const x = (q.x + Math.sin(q.a + t) * 16 + t * 6) % W;
          const y = (q.y + t * (10 + n * 9)) % YB;
          c.fillStyle = w.color;
          c.globalAlpha = 0.34 + Math.sin(q.a + 2 * t) * 0.3;
          c.fillRect(x | 0, y | 0, n * 0.7, n * 0.7);
          c.globalAlpha = 0.5;
          c.fillRect(((x + 380) % W) | 0, ((y + 170) % YB) | 0, 1.2, 1.2);
        } else if (w.mode === 'streak') {
          const x = (q.x + W * 2 + t * (80 + n * 30) * 1.6) % W;
          const y = (q.y + YB + t * 70) % YB;
          c.strokeStyle = w.color;
          c.globalAlpha = 0.4 + Math.sin(q.a + t * 3) * 0.3;
          c.lineWidth = 1 + n * 0.5;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x - 22 - n * 8, y - 12 - n * 5);
          c.stroke();
          c.fillStyle = '#ffffff';
          c.fillRect(x | 0, y | 0, 1.6, 1.6);
        } else if (w.mode === 'fall') {
          const x = (q.x + Math.sin(q.a + t * 1.4) * 20 + t * 10) % W;
          const y = (q.y + YB + t * (26 + n * 14)) % YB;
          c.fillStyle = w.color;
          c.globalAlpha = 0.45 + Math.sin(q.a + 2 * t) * 0.35;
          c.save();
          c.translate(x | 0, y | 0);
          c.rotate(Math.sin(q.a + t * 2.2) * 1.5);
          c.fillRect(-4, -1, 8, 2.4);
          c.fillRect(-1, -4, 2.2, 8);
          c.restore();
        } else {
          // rise：从地面缓缓升起的余烬/鬼火/金尘
          const x = (q.x + t * 7 + Math.cos(q.a + t) * 14) % W;
          const y = (q.y + YB - 4 - ((t * w.speed * n) % (YB - 4))) % YB;
          c.fillStyle = w.color;
          c.globalAlpha = 0.42 + Math.sin(q.a + 2.4 * t) * 0.4;
          c.fillRect(x | 0, y | 0, n * w.size * 0.5, n * w.size * 0.5);
          if (id === 14 || id === 8) {
            c.globalAlpha *= 0.5;
            c.fillRect((x + 6) | 0, (y - 4) | 0, 1.4, 5 + n * 2);
          }
        }
      }
      c.restore();
      return;
    }
    for (const q of dust) {
      const n = (q.a % 3) + 1;
      if (id === 3) {
        c.strokeStyle = '#cce6ff80';
        c.lineWidth = 0.52;
        for (let k = 0; k < 3; k++) {
          const x = (q.x + 6200 + k * 179 - ((t * 110) % W)) % W,
            y = (q.y + 394 * k + t * 240 * n) % (FLOOR + 8);
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x - 4, y + n * 5);
          c.stroke();
        }
      } else if (id === 2) {
        c.fillStyle = '#ffffffbd';
        const y = (q.y + t * n * 13) % (FLOOR + 10),
          x = q.x + Math.sin(q.a + t) * 9;
        c.fillRect(x | 0, y | 0, n * 0.68, n * 0.68);
        c.fillRect(((x + 341) % W) | 0, ((y + 147) % (FLOOR + 10)) | 0, 1.5, 1.5);
      } else if (id === 7) {
        // 太虚：缓缓上升的星屑与斜落的光尘
        const x = (q.x + t * 9 + Math.cos(q.a + t) * 15) % W;
        const y = (q.y + YB - 4 - ((t * 15 * n) % (YB - 4))) % YB;
        c.fillStyle = ember;
        c.globalAlpha = 0.42 + Math.sin(q.a + 2 * t) * 0.42;
        c.fillRect(x | 0, y | 0, n * 0.9, n * 0.9);
        c.globalAlpha = 0.5;
        c.fillRect(((x + 290 + t * 24) % W) | 0, (y + 120) % YB, 1, 6 + n * 2);
      } else {
        const x = (q.x + t * 7 + Math.cos(q.a + t) * 13) % W;
        const y = (q.y + YB - 4 - ((t * (id === 4 || id === 6 ? 31 : 8) * n) % (YB - 4))) % YB;
        c.fillStyle = ember;
        c.globalAlpha = 0.54 + Math.sin(q.a + 3 * t) * 0.44;
        c.fillRect(x | 0, y | 0, 2, id === 4 || id === 6 ? n * 1.6 : 2);
        if (id === 6) {
          // 无间：下坠的灰烬
          c.fillStyle = '#d8c3c8';
          c.globalAlpha = 0.28;
          c.fillRect(((x + 190) % W) | 0, (y + 170 + t * 9 * n) % YB, 1.6, 1.6);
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
    // v18：view 模式（sceneK>1）竖直方向等比放大，预警线/光柱在屏幕上保持与 v17 相同高度（地面仍对齐 FLOOR）。
    if (VIEW_H > 540.5) c.scale(1, VIEW_H / 540);
    const teal = h.color;
    const light = '#fffbd2';
    if (t < 0) {
      const progress = h.age / h.wait;
      const r = h.radius || 33;
      if (h.speed) {
        c.scale(h.dir, 1);
        c.fillStyle = teal + '33';
        c.fillRect(0, -20, 1300, 20);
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
        c.fillRect(-46, -6, 34, 2);
      } else if (h.kind === 'ghost') {
        // 鬼火：幽绿火球拖尾
        stage.glow(0, -38, 54, teal + 'b8');
        c.fillStyle = teal + '55';
        c.beginPath();
        c.moveTo(40, -38);
        c.quadraticCurveTo(-10, -64, -56, -34);
        c.quadraticCurveTo(-14, -26, 40, -38);
        c.fill();
        for (let i = 0; i < 4; i++) {
          const rx = 14 - i * 3 + Math.sin(stage.clock * 12 + i) * 3;
          c.fillStyle = [teal + '66', teal, '#eafff9', '#ffffff'][i];
          c.beginPath();
          c.ellipse(-6, -38 - i * 4, rx, rx * 1.25, 0, 0, Math.PI * 2);
          c.fill();
        }
      } else if (h.kind === 'quake') {
        // 震地波：贴地犁开的土石与冲击弧
        stage.glow(0, -14, 52, teal + 'aa');
        c.strokeStyle = teal;
        c.lineWidth = 5;
        c.globalAlpha = 0.8;
        c.beginPath();
        c.arc(26, 0, 34, Math.PI * 1.05, Math.PI * 1.95);
        c.stroke();
        c.lineWidth = 2.5;
        c.strokeStyle = light;
        c.beginPath();
        c.arc(26, 0, 44, Math.PI * 1.08, Math.PI * 1.9);
        c.stroke();
        for (let i = 0; i < 6; i++) {
          c.fillStyle = i % 2 ? teal : light;
          c.fillRect(10 + i * 8, -8 - (i % 3) * 5, 4, 7 + (i % 3) * 3);
        }
        c.fillStyle = '#2a1a1ecc';
        c.beginPath();
        c.ellipse(0, -2, 34, 7, 0, 0, Math.PI * 2);
        c.fill();
      } else if (h.kind === 'gear') {
        // 机关刃：旋转的铜锯
        c.save();
        c.translate(4, -34);
        c.rotate(stage.clock * 22 * h.dir);
        stage.glow(0, 0, 46, teal + 'aa');
        c.fillStyle = teal;
        for (let i = 0; i < 10; i++) {
          c.rotate(Math.PI / 5);
          c.beginPath();
          c.moveTo(0, -16);
          c.lineTo(8, -34);
          c.lineTo(-8, -34);
          c.fill();
        }
        c.fillStyle = '#fff2c8';
        c.beginPath();
        c.arc(0, 0, 20, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#7a5a2c';
        c.beginPath();
        c.arc(0, 0, 12, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = light;
        c.beginPath();
        c.arc(0, 0, 5, 0, Math.PI * 2);
        c.fill();
        c.restore();
      } else if (h.kind === 'arrow') {
        // 箭雨：齐射的流光箭矢
        stage.glow(0, -22, 40, teal + '9a');
        for (let i = 0; i < 3; i++) {
          c.fillStyle = [teal + '66', teal, light][i];
          c.beginPath();
          c.moveTo(-46 - i * 8, -20);
          c.lineTo(18, -22);
          c.lineTo(34, -22 + i * 0.5);
          c.lineTo(18, -26 + i * 0.5);
          c.closePath();
          c.fill();
        }
        c.fillStyle = '#2a1c10';
        c.fillRect(-44, -24, 22, 2);
        c.fillStyle = light;
        c.beginPath();
        c.moveTo(34, -22);
        c.lineTo(46, -26);
        c.lineTo(46, -18);
        c.fill();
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
      } else if (h.kind === 'lily') {
        // 彼岸花：地面绽开血红花丛
        stage.glow(0, -40, 90, teal + 'aa');
        for (let i = 0; i < 7; i++) {
          const bx = (i - 3) * 15,
            bh = 62 + (i % 3) * 22,
            bl = Math.sin(stage.clock * 2 + i) * 4;
          c.strokeStyle = '#245c3f';
          c.lineWidth = 3;
          c.beginPath();
          c.moveTo(bx, 0);
          c.quadraticCurveTo(bx + bl, -bh * 0.6, bx + bl * 2, -bh);
          c.stroke();
          c.fillStyle = i % 2 ? '#ff4a6a' : '#ff2e52';
          for (let k = 0; k < 6; k++) {
            const a = -Math.PI / 2 + (k - 2.5) * 0.36 + bl * 0.03;
            c.beginPath();
            c.ellipse(bx + bl * 2 + Math.cos(a) * 11, -bh + Math.sin(a) * 11, 8, 2.4, a, 0, Math.PI * 2);
            c.fill();
          }
          c.fillStyle = '#ffe9a0';
          c.fillRect(bx + bl * 2 - 1.5, -bh - 1.5, 3, 3);
        }
        c.fillStyle = teal + '44';
        c.beginPath();
        c.ellipse(0, -4, 62, 12, 0, 0, Math.PI * 2);
        c.fill();
      } else if (h.kind === 'blossom') {
        // 血樱：炸开的血色花瓣
        stage.glow(0, -44, 84, teal + 'aa');
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2 + stage.clock * 1.6,
            r = 18 + ((i * 17) % 34);
          c.save();
          c.translate(Math.cos(a) * r, -40 + Math.sin(a) * r * 0.72);
          c.rotate(a);
          c.fillStyle = i % 3 ? teal : '#ffd0d8';
          c.beginPath();
          c.moveTo(-9, 0);
          c.quadraticCurveTo(0, -6, 9, 0);
          c.quadraticCurveTo(0, 3, -9, 0);
          c.fill();
          c.restore();
        }
        c.fillStyle = '#ffe9a0';
        c.beginPath();
        c.arc(0, -40, 5 + Math.sin(stage.clock * 18) * 1.5, 0, Math.PI * 2);
        c.fill();
      } else if (h.kind === 'meteor') {
        // 陨石：坠落的火岩 + 冲击环
        c.globalAlpha = 1;
        stage.glow(0, -60, 118, '#ff8a3acc');
        c.fillStyle = '#ffcf8a55';
        c.fillRect(-h.radius * 1.2, -330, h.radius * 2.4, 330);
        c.fillStyle = '#ff8a3a';
        c.beginPath();
        c.moveTo(-h.radius * 0.62, -150);
        c.lineTo(0, -260);
        c.lineTo(h.radius * 0.62, -150);
        c.lineTo(h.radius * 0.4, -40);
        c.lineTo(-h.radius * 0.4, -40);
        c.fill();
        c.fillStyle = '#ffe6b8';
        c.beginPath();
        c.moveTo(-h.radius * 0.34, -150);
        c.lineTo(0, -230);
        c.lineTo(h.radius * 0.34, -150);
        c.lineTo(h.radius * 0.2, -70);
        c.lineTo(-h.radius * 0.2, -70);
        c.fill();
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2,
            r = 40 + (stage.clock * 140 + i * 13) % 70;
          c.fillStyle = i % 2 ? '#ffb347' : '#fff1c1';
          c.fillRect(Math.cos(a) * r, Math.sin(a) * r * 0.42 - 8, 4, 4);
        }
        c.strokeStyle = '#ffe6b8';
        c.lineWidth = 4;
        c.beginPath();
        c.ellipse(0, -5, h.radius * 0.9, 14, 0, 0, Math.PI * 2);
        c.stroke();
      } else if (h.kind === 'sun') {
        // 日蚀光柱：从天而降的金色光柱
        stage.glow(0, -110, 140, teal + 'bb');
        c.fillStyle = teal + '44';
        c.fillRect(-h.radius * 1.2, -360, h.radius * 2.4, 360);
        c.fillStyle = teal + 'aa';
        c.fillRect(-h.radius * 0.7, -360, h.radius * 1.4, 360);
        c.fillStyle = '#fffbe8';
        c.fillRect(-h.radius * 0.28, -360, h.radius * 0.56, 360);
        for (let i = 0; i < 9; i++) {
          const yy = -((i * 44 + stage.clock * 200) % 340);
          c.fillStyle = '#fff8d8';
          c.fillRect(-h.radius * 0.5 + Math.sin(i * 4 + stage.clock * 6) * 14, yy, 4, 22);
        }
        c.fillStyle = '#ffe27a';
        c.beginPath();
        c.ellipse(0, -6, h.radius * 1.05, 16, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#fffbe8';
        c.beginPath();
        c.ellipse(0, -6, h.radius * 0.55, 9, 0, 0, Math.PI * 2);
        c.fill();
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
function stageWorldW() {
  return typeof W !== 'undefined' ? W : 1152;
}
