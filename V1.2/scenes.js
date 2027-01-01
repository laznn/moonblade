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
// v30：全部 16 关的环境大气层（背景染色 / 斜射天光 / 主题光源 / 地雾 / 浮游光尘 / 前景虚焦）。
// 这一层是场景氛围，和普通战斗特效的 50% 减量相反：它只让舞台更深、更有呼吸感，不参与判定。
const SCENE_ATMO = [
  {
    label: '赤月枫台·金烬',
    sky: ['#ff9d72', '#2b0717'], skyA: 0.16,
    fog: { c: '#ff735d', a: 0.14, h: 0.62 },
    rays: { c: '#ffd49a', a: 0.08, n: 4, tilt: 0.26, w: 46 },
    glows: [
      { x: 730, y: 115, r: 310, c: '#ffd19a', a: 0.22, ph: 0 },
      { x: 280, y: 385, r: 230, c: '#ff4c3d', a: 0.1, ph: 1.7 },
    ],
    motes: { c: '#ffe3a8', n: 46, s: 1.7, v: 15, sway: 22 },
    front: { c: '#ffb37a', n: 9, s: 3.2, v: 5, sway: 24 },
  },
  {
    label: '幽篁谷·萤火竹雾',
    sky: ['#5de0aa', '#071a1a'], skyA: 0.15,
    fog: { c: '#58d9b0', a: 0.13, h: 0.58 },
    rays: { c: '#b7ffd9', a: 0.07, n: 5, tilt: 0.18, w: 42 },
    glows: [
      { x: 550, y: 170, r: 270, c: '#9fffd0', a: 0.18, ph: 0 },
      { x: 330, y: 330, r: 170, c: '#c3ff86', a: 0.1, ph: 1.3 },
    ],
    motes: { c: '#c3ff86', n: 44, s: 1.6, v: 13, sway: 20 },
    front: { c: '#b7ffd9', n: 8, s: 2.8, v: 4, sway: 22 },
  },
  {
    label: '雪见神社·霜蓝',
    sky: ['#bcd9ff', '#0c1226'], skyA: 0.18,
    fog: { c: '#cfe4ff', a: 0.16, h: 0.66 },
    rays: { c: '#eaf4ff', a: 0.09, n: 4, tilt: 0.18, w: 40 },
    glows: [
      { x: 660, y: 130, r: 300, c: '#cfe8ff', a: 0.22, ph: 0 },
      { x: 300, y: 340, r: 180, c: '#ffb36a', a: 0.09, ph: 1.2 },
    ],
    motes: { c: '#eaf6ff', n: 52, s: 1.8, v: 18, sway: 22, fall: true },
    front: { c: '#d8ecff', n: 10, s: 3, v: 8, sway: 20 },
  },
  {
    label: '雷鸦场·紫电',
    sky: ['#8f7bff', '#12091e'], skyA: 0.18,
    fog: { c: '#7c63c7', a: 0.12, h: 0.55 },
    rays: { c: '#c9b7ff', a: 0.07, n: 3, tilt: 0.1, w: 50 },
    glows: [
      { x: 600, y: 150, r: 340, c: '#9a7bff', a: 0.22, ph: 0 },
      { x: 260, y: 360, r: 180, c: '#66d9ff', a: 0.1, ph: 1.5 },
    ],
    motes: { c: '#cdbcff', n: 38, s: 1.8, v: 22, sway: 18 },
    front: { c: '#9fd6ff', n: 7, s: 3.4, v: 9, sway: 26 },
    storm: { c: '#e3d7ff', period: 2.6, x: 610 },
  },
  {
    label: '焚城关·火星烟尘',
    sky: ['#ff9b45', '#170508'], skyA: 0.18,
    fog: { c: '#ff7a2e', a: 0.16, h: 0.68 },
    rays: { c: '#ffc06a', a: 0.09, n: 4, tilt: 0.12, w: 44 },
    glows: [
      { x: 620, y: 280, r: 330, c: '#ff7a2e', a: 0.22, ph: 0 },
      { x: 900, y: 320, r: 230, c: '#ffb347', a: 0.12, ph: 1.2 },
    ],
    motes: { c: '#ffc36b', n: 50, s: 2, v: 26, sway: 20 },
    front: { c: '#ffdb9a', n: 11, s: 3.6, v: 10, sway: 22 },
  },
  {
    label: '蚀日天宫·日蚀金尘',
    sky: ['#ffd87a', '#08040c'], skyA: 0.16,
    fog: { c: '#d5a957', a: 0.1, h: 0.6 },
    rays: { c: '#ffe7a6', a: 0.1, n: 5, tilt: 0.22, w: 38 },
    glows: [
      { x: 576, y: 165, r: 330, c: '#ffd56a', a: 0.24, ph: 0 },
      { x: 820, y: 300, r: 210, c: '#b36bff', a: 0.1, ph: 1.4 },
    ],
    motes: { c: '#ffe6a8', n: 44, s: 1.8, v: 16, sway: 18 },
    front: { c: '#ffd56a', n: 8, s: 3, v: 5, sway: 20 },
  },
  {
    label: '无间渊·幽青光雾',
    sky: ['#47b9ac', '#090716'], skyA: 0.15,
    fog: { c: '#4fbcae', a: 0.14, h: 0.64 },
    rays: { c: '#8ff4e0', a: 0.07, n: 3, tilt: 0.22, w: 44 },
    glows: [
      { x: 520, y: 255, r: 320, c: '#6fd9c8', a: 0.18, ph: 0 },
      { x: 830, y: 340, r: 230, c: '#7a52c9', a: 0.12, ph: 1.6 },
    ],
    motes: { c: '#9fffe4', n: 40, s: 1.8, v: 17, sway: 22 },
    front: { c: '#6fd9c8', n: 8, s: 3, v: 5, sway: 24 },
  },
  {
    label: '太虚之巅·星屑流光',
    sky: ['#b88cff', '#07030e'], skyA: 0.16,
    fog: { c: '#7f5cc4', a: 0.1, h: 0.6 },
    rays: { c: '#d8bcff', a: 0.09, n: 5, tilt: 0.26, w: 44 },
    glows: [
      { x: 640, y: 160, r: 330, c: '#c9a8ff', a: 0.22, ph: 0 },
      { x: 400, y: 300, r: 250, c: '#ffe08a', a: 0.1, ph: 1.1 },
    ],
    motes: { c: '#e8d8ff', n: 48, s: 1.9, v: 15, sway: 22 },
    front: { c: '#caa8ff', n: 9, s: 3.2, v: 5, sway: 26 },
    meteors: { c: '#f0e2ff', n: 2, period: 6, v: 220 },
  },
  {
    label: '三途川·渡灯冷雾',
    sky: ['#7dd8ff', '#041018'], skyA: 0.15,
    fog: { c: '#58bfdc', a: 0.15, h: 0.68 },
    rays: { c: '#bdf2ff', a: 0.07, n: 4, tilt: 0.1, w: 42 },
    glows: [
      { x: 420, y: 300, r: 230, c: '#7fffe0', a: 0.16, ph: 0 },
      { x: 820, y: 320, r: 230, c: '#ffb35c', a: 0.14, ph: 1.2 },
    ],
    motes: { c: '#b4fff2', n: 46, s: 1.7, v: 14, sway: 24 },
    front: { c: '#6fe0ff', n: 9, s: 3, v: 4, sway: 26 },
  },
  {
    label: '黑铁狱·熔炉烟尘',
    sky: ['#ff8a42', '#100406'], skyA: 0.16,
    fog: { c: '#c66b3a', a: 0.15, h: 0.7 },
    rays: { c: '#ffcb8a', a: 0.07, n: 3, tilt: 0.08, w: 48 },
    glows: [
      { x: 620, y: 280, r: 300, c: '#ff6b2e', a: 0.22, ph: 0 },
      { x: 300, y: 340, r: 210, c: '#ffdd88', a: 0.1, ph: 1.5 },
    ],
    motes: { c: '#ffd08a', n: 52, s: 2, v: 30, sway: 18 },
    front: { c: '#ff9a5a', n: 12, s: 3.5, v: 12, sway: 24 },
  },
  {
    label: '镜月湖·冰镜流光',
    sky: ['#b8dcff', '#050a15'], skyA: 0.16,
    fog: { c: '#bfe1ff', a: 0.16, h: 0.66 },
    rays: { c: '#e4f4ff', a: 0.08, n: 4, tilt: 0.2, w: 40 },
    glows: [
      { x: 760, y: 145, r: 320, c: '#bfe9ff', a: 0.22, ph: 0 },
      { x: 420, y: 360, r: 240, c: '#8fd4ff', a: 0.1, ph: 1.2 },
    ],
    motes: { c: '#e4f6ff', n: 52, s: 1.8, v: 20, sway: 22, fall: true },
    front: { c: '#cfeaff', n: 10, s: 3.2, v: 8, sway: 22 },
  },
  {
    label: '血枫林·赤雾',
    sky: ['#ff6c6c', '#1b0307'], skyA: 0.16,
    fog: { c: '#b33c3c', a: 0.14, h: 0.65 },
    rays: { c: '#ffb0a0', a: 0.07, n: 4, tilt: 0.22, w: 42 },
    glows: [
      { x: 700, y: 145, r: 320, c: '#ff5a5e', a: 0.22, ph: 0 },
      { x: 360, y: 350, r: 250, c: '#ffb04a', a: 0.1, ph: 1.4 },
    ],
    motes: { c: '#ff9a8a', n: 50, s: 1.8, v: 18, sway: 22, fall: true },
    front: { c: '#ff8070', n: 11, s: 3.4, v: 6, sway: 24 },
  },
  {
    label: '铜雀台·铜辉机括',
    sky: ['#ffd97a', '#120b02'], skyA: 0.15,
    fog: { c: '#9a7a44', a: 0.1, h: 0.58 },
    rays: { c: '#ffe6a6', a: 0.08, n: 4, tilt: 0.14, w: 40 },
    glows: [
      { x: 640, y: 150, r: 300, c: '#ffd36a', a: 0.2, ph: 0 },
      { x: 400, y: 320, r: 230, c: '#fff0b0', a: 0.1, ph: 1.3 },
    ],
    motes: { c: '#fff0b0', n: 42, s: 1.7, v: 16, sway: 18 },
    front: { c: '#ffdc7a', n: 8, s: 3, v: 5, sway: 22 },
  },
  {
    label: '星陨原·紫电流星',
    sky: ['#9e7bff', '#06030e'], skyA: 0.16,
    fog: { c: '#7355c2', a: 0.12, h: 0.6 },
    rays: { c: '#d2baff', a: 0.08, n: 5, tilt: 0.3, w: 42 },
    glows: [
      { x: 700, y: 180, r: 320, c: '#c39bff', a: 0.22, ph: 0 },
      { x: 380, y: 300, r: 250, c: '#6ff2c8', a: 0.1, ph: 1.6 },
    ],
    motes: { c: '#d8c8ff', n: 48, s: 1.8, v: 20, sway: 22 },
    front: { c: '#c9a8ff', n: 9, s: 3.2, v: 6, sway: 26 },
    meteors: { c: '#e9dcff', n: 3, period: 4.8, v: 260 },
  },
  {
    label: '九幽鬼门·碧火',
    sky: ['#6fffaf', '#04110b'], skyA: 0.16,
    fog: { c: '#3e8e68', a: 0.16, h: 0.7 },
    rays: { c: '#a0ffd0', a: 0.07, n: 3, tilt: 0.08, w: 44 },
    glows: [
      { x: 580, y: 280, r: 330, c: '#7fffb0', a: 0.2, ph: 0 },
      { x: 850, y: 350, r: 230, c: '#3d9a78', a: 0.1, ph: 1.6 },
    ],
    motes: { c: '#9fffc8', n: 46, s: 1.9, v: 24, sway: 20 },
    front: { c: '#6fffaf', n: 10, s: 3.4, v: 9, sway: 24 },
  },
  {
    label: '高天原·日辉',
    sky: ['#fff0a8', '#1a0b02'], skyA: 0.17,
    fog: { c: '#ffcf7a', a: 0.12, h: 0.64 },
    rays: { c: '#fff4c4', a: 0.11, n: 5, tilt: 0.18, w: 38 },
    glows: [
      { x: 576, y: 180, r: 340, c: '#fff0a8', a: 0.26, ph: 0 },
      { x: 300, y: 300, r: 250, c: '#ffb45a', a: 0.12, ph: 1.2 },
    ],
    motes: { c: '#fff0b8', n: 54, s: 2, v: 18, sway: 22 },
    front: { c: '#ffe6a0', n: 12, s: 3.6, v: 6, sway: 24 },
  },
];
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
  // v30：浮游光尘/虚焦光点（全部关卡共用，按主题色/密度）。
  sceneMotes(c, t, o, front, id) {
    if (!o) return;
    const W = stageWorldW(),
      YB = FLOOR + 24,
      low = lowMotion;
    const n = Math.max(1, Math.ceil(o.n * (low ? 0.5 : 1)));
    const amp = low ? 0.55 : 1;
    const span = YB + 12;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const baseX = ((i * 137.5 + id * 71.3 + 29) % W + W) % W;
      const baseY = ((i * 97.1 + id * 43.7 + 17) % span + span) % span;
      const drift = (o.v || 12) * (0.6 + ((i * 7) % 5) / 5);
      const x = ((baseX + Math.sin(t * 0.32 + i * 1.7 + id) * (o.sway || 14)) % W + W) % W;
      const y = o.fall ? (baseY + t * drift) % span : ((baseY - t * drift) % span + span) % span;
      const size = (o.s || 1.8) * (0.65 + ((i * 13) % 7) / 7);
      const a = (front ? 0.42 : 0.28) * (0.65 + 0.35 * Math.sin(t * (o.fall ? 1.05 : 1.4) + i * 2.1 + id)) * amp;
      c.globalAlpha = Math.max(0, a);
      c.fillStyle = o.c;
      if (front) {
        c.beginPath();
        c.arc(x, y, size * 2.4, 0, TAU);
        c.fill();
        c.globalAlpha = Math.max(0, a * 1.6);
        c.beginPath();
        c.arc(x, y, size, 0, TAU);
        c.fill();
      } else {
        c.fillRect(x, y, size, size);
      }
    }
    c.restore();
  }
  // v30：全关卡场景大气层。背景层（tint/天光/光源/雾/光尘）在人物之前，前景层（虚焦光点/低雾）在人物之后。
  atmosphere(c, t, id, front) {
    const A = SCENE_ATMO[id];
    if (!A) return;
    const W = stageWorldW(),
      YB = FLOOR + 24,
      low = lowMotion;
    const amp = low ? 0.55 : 1;
    c.save();
    if (!front) {
      // 背景色调：只用 soft-light，保留原画细节。
      if (A.sky) {
        const g = c.createLinearGradient(0, 0, 0, FLOOR + 26);
        g.addColorStop(0, A.sky[0]);
        g.addColorStop(0.56, A.sky[1]);
        g.addColorStop(1, A.sky[1]);
        c.save();
        c.globalCompositeOperation = 'soft-light';
        c.globalAlpha = (A.skyA || 0.14) * amp;
        c.fillStyle = g;
        c.fillRect(0, 0, W, FLOOR + 34);
        c.restore();
      }
      // 斜射天光。
      if (A.rays && !low) {
        const ry = A.rays;
        c.save();
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < ry.n; i++) {
          const x = (W * (i + 0.5)) / ry.n + Math.sin(t * 0.12 + i * 1.7) * 34;
          const w = ry.w * (0.68 + 0.32 * Math.sin(i * 1.9 + 0.6));
          const xb = x + ry.tilt * (FLOOR + 50);
          c.globalAlpha = ry.a * (0.75 + 0.25 * Math.sin(t * 0.5 + i * 2.1)) * amp;
          c.fillStyle = ry.c;
          c.beginPath();
          c.moveTo(x - w, -30);
          c.lineTo(x + w, -30);
          c.lineTo(xb + w * 3.4, FLOOR - 18);
          c.lineTo(xb - w * 3.4, FLOOR - 18);
          c.closePath();
          c.fill();
        }
        c.restore();
      }
      // 主题光源（日月/炉火/灯笼/鬼门/星核）。
      if (A.glows) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        for (const gl of A.glows) {
          const alpha = gl.a * (0.82 + 0.18 * Math.sin(t * 0.62 + gl.ph)) * amp;
          const gr = c.createRadialGradient(gl.x, gl.y, 0, gl.x, gl.y, gl.r);
          gr.addColorStop(0, rgba(gl.c, alpha));
          gr.addColorStop(0.42, rgba(gl.c, alpha * 0.42));
          gr.addColorStop(1, rgba(gl.c, 0));
          c.fillStyle = gr;
          c.fillRect(gl.x - gl.r, gl.y - gl.r, gl.r * 2, gl.r * 2);
        }
        c.restore();
      }
      // 雷暴：周期性的紫电，先闪过天幕再落两道折线。
      if (A.storm && !low) {
        const st = A.storm;
        const period = st.period || 2.8;
        const cyc = (t + id * 0.43) % period;
        if (cyc < 0.13) {
          const k = 1 - cyc / 0.13;
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.fillStyle = rgba(st.c, 0.055 * k);
          c.fillRect(0, 0, W, FLOOR + 20);
          c.globalAlpha = 0.72 * k;
          c.strokeStyle = st.c;
          c.lineCap = 'round';
          c.lineJoin = 'round';
          for (let b = 0; b < 2; b++) {
            let x = (st.x ?? W * 0.56) + (b ? 92 : -64);
            let y = -22;
            c.beginPath();
            c.moveTo(x, y);
            c.lineWidth = b ? 1.5 : 2.3;
            for (let s = 0; s < 6; s++) {
              x += Math.sin(t * 3 + b * 4 + s * 2) * 34 + (b ? 12 : -9);
              y += 37;
              c.lineTo(x, y);
            }
            c.stroke();
          }
          c.restore();
        }
      }
      // 流星：慢速斜落的光点与拖尾。
      if (A.meteors && !low) {
        const mt = A.meteors;
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.lineCap = 'round';
        for (let i = 0; i < mt.n; i++) {
          const per = mt.period || 5;
          const ph = (t + (i * per) / mt.n + id * 0.31) % per;
          const p = ph / per;
          if (p > 0.24) continue;
          const q = p / 0.24;
          const x = W * (0.16 + 0.68 * (((i * 0.37 + id * 0.11) % 1 + 1) % 1)) + q * mt.v * 0.8;
          const y = 18 + ((((i * 0.53 + id * 0.17) % 1) + 1) % 1) * 150 + q * mt.v * 0.52;
          c.globalAlpha = (1 - q) * 0.8;
          c.strokeStyle = mt.c;
          c.lineWidth = 1.7;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x - 58, y - 36);
          c.stroke();
          c.fillStyle = '#ffffff';
          c.beginPath();
          c.arc(x, y, 2.1, 0, TAU);
          c.fill();
        }
        c.restore();
      }
      // 低处雾带（从主题雾色向透明过渡）。
      if (A.fog) {
        const fg = A.fog;
        const top = YB - YB * (fg.h || 0.6);
        const g = c.createLinearGradient(0, top, 0, YB);
        g.addColorStop(0, rgba(fg.c, 0));
        g.addColorStop(0.55, rgba(fg.c, fg.a * 0.5));
        g.addColorStop(1, rgba(fg.c, fg.a));
        c.save();
        c.globalAlpha = (0.88 + 0.12 * Math.sin(t * 0.29 + id)) * amp;
        c.translate(Math.sin(t * 0.06 + id * 1.3) * 34, 0);
        c.fillStyle = g;
        c.fillRect(-80, top, W + 160, YB - top);
        c.restore();
      }
      this.sceneMotes(c, t, A.motes, false, id);
    } else {
      // 前景：虚焦浮尘 + 低处薄雾，让人物像站在舞台里，而不是贴在背景上。
      this.sceneMotes(c, t, A.front, true, id);
      if (A.fog) {
        const fg = A.fog;
        const top = YB - YB * 0.24;
        const g = c.createLinearGradient(0, top, 0, YB);
        g.addColorStop(0, rgba(fg.c, 0));
        g.addColorStop(1, rgba(fg.c, fg.a * 0.34));
        c.save();
        c.globalAlpha = (0.86 + 0.14 * Math.sin(t * 0.24 + id * 1.1)) * amp;
        c.translate(-Math.sin(t * 0.045 + id) * 52, 0);
        c.fillStyle = g;
        c.fillRect(-96, top, W + 192, YB - top);
        c.restore();
      }
    }
    c.restore();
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
