'use strict';

const $ = (selector) => document.querySelector(selector);
const rnd = (a, b) => a + (b - a) * Math.random();
const FLOOR = 341,
  W = 1152,
  H = 432;
const VW = 768; // 视野宽（16:9 画面）；世界宽 W=1152，镜头横向跟随
const lowMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五', '十六'];
const rgba = (hex, a) => {
  const h = String(hex || '#ffffff').replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h, 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
};
const bitmaps = [
  '11111/10001/10001/10001/10001/10001/11111',
  '00110/01110/00110/00110/00110/00110/01111',
  '11111/00001/00001/11111/10000/10000/11111',
  '11111/00001/00001/01111/00001/00001/11111',
  '10001/10001/10001/11111/00001/00001/00001',
  '11111/10000/10000/11111/00001/00001/11111',
  '11111/10000/10000/11111/10001/10001/11111',
  '11111/00001/00011/00110/01100/01100/01100',
  '11111/10001/10001/11111/10001/10001/11111',
  '11111/10001/10001/11111/00001/00001/11111',
];
function clockFace(n) {
  const c = $('#time'),
    ctx = c.getContext('2d');
  c.setAttribute('aria-label', '剩余' + n + '秒');
  ctx.clearRect(0, 0, 31, 19);
  for (const [shadow, color] of [
    [2, '#542738'],
    [1, '#bb713b'],
    [0, n <= 10 ? '#ff5946' : '#fff1c1'],
  ]) {
    String(n)
      .padStart(2, '0')
      .split('')
      .forEach((d, i) => {
        bitmaps[d].split('/').forEach((row, y) => {
          for (let x = 0; x < 5; x++)
            if (row[x] === '1') {
              ctx.fillStyle = color;
              ctx.fillRect(2 + i * 15 + x * 2, y * 2 + 2 + shadow, 4, 2);
            }
        });
      });
  }
}
class HUD {
  constructor() {
    this.sides = [...document.querySelectorAll('.fighter')].map((area) => ({
      hp: area.querySelector('.life'),
      current: area.querySelector('em'),
      ghost: area.querySelector('.track i'),
      power: area.querySelector('.power'),
      pips: area.querySelectorAll('.wins i'),
      stamina: area.querySelector('.gauge.stamina'),
      posture: area.querySelector('.gauge.posture'),
      prev: {},
    }));
  }
  render(d) {
    const sec = Math.ceil(d.seconds);
    if (sec !== this.lastSec) {
      clockFace(sec);
      this.lastSec = sec;
    }
    if (
      this.round !== d.round ||
      this.level !== d.level ||
      this.awake !== d.awake ||
      this.enrage !== d.enrage ||
      this.practice !== d.practice
    ) {
      this.round = d.round;
      this.level = d.level;
      this.awake = d.awake;
      this.enrage = d.enrage;
      this.practice = d.practice;
      $('#round').textContent = d.practice
        ? '训练模式'
        : d.encounter
          ? '第' + (CN_NUM[d.level] || String(d.level + 1)) + '关'
          : '第' + '一二三'[d.round - 1] + '回合';
      $('#boss-stage').textContent = d.encounter?.boss
        ? d.enrage
          ? '终焉'
          : d.awake
            ? '二阶段'
            : '一阶段'
        : '';
    }
    d.units.forEach((f, i) => {
      const { prev, hp, current, ghost, power, pips } = this.sides[i];
      if (prev.hp !== f.hp) {
        hp.setAttribute('aria-valuenow', f.hp);
        current.style.transform = 'scaleX(' + f.hp / f.maxHp + ')';
        prev.hp = f.hp;
      }
      if (prev.ghost !== f.ghost) {
        ghost.style.transform = 'scaleX(' + f.ghost / f.maxHp + ')';
        prev.ghost = f.ghost;
      }
      if (prev.energy !== f.energy) {
        power.style.setProperty('--level', f.energy + '%');
        power.setAttribute('aria-valuenow', Math.floor(f.energy));
        power.classList.toggle('ready', f.energy >= 100);
        if (!i) {
          $('.ultimate').classList.toggle('ready', f.energy >= 100);
          $('#touchpad [data-key=ult]').classList.toggle('ready', f.energy >= 100);
        }
        prev.energy = f.energy;
      }
      if (prev.wins !== d.wins[i]) {
        pips.forEach((el, j) => el.classList.toggle('won', j < d.wins[i]));
        pips[0].parentNode.setAttribute('aria-label', (i ? '赤鬼' : '白夜') + '胜' + d.wins[i] + '局');
        prev.wins = d.wins[i];
      }
      const { stamina, posture } = this.sides[i];
      if (stamina && prev.stamina !== f.stamina) {
        stamina.style.setProperty('--level', f.stamina + '%');
        stamina.setAttribute('aria-valuenow', Math.floor(f.stamina));
        stamina.classList.toggle('low', f.stamina < 34);
        stamina.classList.toggle('empty', f.stamina < 14);
        prev.stamina = f.stamina;
      }
      if (posture && (prev.posture !== f.posture || prev.staggered !== f.staggered)) {
        posture.style.setProperty('--level', f.posture + '%');
        posture.setAttribute('aria-valuenow', Math.floor(f.posture));
        posture.classList.toggle('full', f.posture >= 85);
        posture.classList.toggle('broken', (f.staggered || 0) > 0);
        prev.posture = f.posture;
        prev.staggered = f.staggered;
      }
    });
    const value = d.stats.combo >= 2 && d.phase === 'fight' ? d.stats.combo : 0;
    if (this.combo !== value) {
      this.combo = value;
      $('#combo').hidden = !value;
      $('#combo').innerHTML = '<b>' + value + '</b>连斩';
    }
  }
}

// Art-specified rectangles and ground pivots keep feet planted between poses.
// Each row stores left, top, right, bottom, pivot x and baseline.
const atlas = [
  [
    [42, 4, 452, 326, 244, 319],
    [531, 8, 915, 324, 755, 317],
    [1058, 8, 1436, 326, 1248, 317],
    [36, 334, 393, 665, 244, 661],
    [522, 363, 1034, 667, 704, 661],
    [1069, 365, 1513, 668, 1250, 661],
    [42, 668, 379, 1013, 244, 1005],
    [505, 694, 902, 1012, 746, 1003],
    [1056, 733, 1376, 1001, 1221, 994],
  ],
  [
    [42, 5, 454, 332, 237, 325],
    [520, 4, 911, 331, 765, 325],
    [1048, 5, 1456, 331, 1252, 307],
    [64, 344, 393, 668, 248, 666],
    [509, 361, 1028, 665, 693, 658],
    [1065, 369, 1524, 667, 1237, 656],
    [39, 671, 387, 1013, 244, 1006],
    [517, 691, 909, 1011, 763, 1004],
    [1104, 717, 1412, 1014, 1280, 1005],
  ],
  [
    [30, 19, 459, 318, 260, 311],
    [551, 29, 900, 319, 776, 312],
    [1083, 34, 1455, 318, 1263, 312],
    [47, 345, 404, 670, 259, 663],
    [486, 394, 1030, 671, 700, 662],
    [1052, 398, 1511, 672, 1250, 663],
    [28, 676, 396, 1010, 252, 1001],
    [522, 701, 926, 1012, 767, 1001],
    [1081, 764, 1396, 1015, 1265, 1007],
  ],
  [
    [26, 8, 454, 325, 244, 317],
    [532, 3, 907, 325, 731, 318],
    [1058, 3, 1459, 325, 1249, 317],
    [37, 338, 411, 660, 254, 659],
    [513, 354, 1030, 666, 694, 660],
    [1057, 362, 1523, 666, 1255, 658],
    [35, 660, 406, 1014, 246, 1006],
    [535, 687, 924, 1015, 772, 1006],
    [1065, 727, 1385, 1015, 1260, 1005],
  ],
  [
    [10, 1, 477, 315, 250, 308],
    [531, 4, 938, 310, 775, 302],
    [1060, 5, 1496, 311, 1288, 302],
    [12, 324, 403, 653, 257, 646],
    [485, 356, 1027, 644, 701, 636],
    [1033, 365, 1526, 646, 1250, 636],
    [9, 654, 408, 1014, 255, 1006],
    [492, 663, 960, 1014, 760, 1005],
    [1040, 714, 1450, 1006, 1276, 998],
  ],
];
const frames = { ronin: 0, oni: 1, raven: 2, fox: 3, emperor: 4 };
// 不同招式的刀光形状：半径、弧高、张角、厚度、翻转、直线拖尾长度。
const SLASH = {
  lunge: { r: 148, h: 34, span: 2.1, thick: 26, dir: 1, bar: 210 },
  counter: { r: 162, h: 64, span: 2.8, thick: 52, dir: 1, bar: 150 },
  rise: { r: 128, h: 108, span: 2.1, thick: 36, dir: 1 },
  cleave: { r: 152, h: 78, span: 2.9, thick: 50, dir: 1, bar: 120 },
  charge: { r: 144, h: 84, span: 2.7, thick: 44, dir: 1, bar: 110 },
  chargeMax: { r: 168, h: 88, span: 3.0, thick: 58, dir: 1, bar: 150 },
  breaker: { r: 152, h: 82, span: 2.7, thick: 48, dir: 1 },
  grab: { skip: true },
  blink: { r: 152, h: 36, span: 2.1, thick: 28, dir: 1, bar: 160 },
  dive: { r: 132, h: 92, span: 2.4, thick: 42, dir: 1 },
  execute: { r: 166, h: 48, span: 2.7, thick: 52, dir: 1, bar: 235 },
  // —— 新武器招式刀光 ——
  hcut: { r: 150, h: 76, span: 2.5, thick: 42, dir: 1 },
  hchop: { r: 162, h: 84, span: 2.85, thick: 52, dir: 1, bar: 110 },
  hslam: { r: 176, h: 94, span: 2.95, thick: 60, dir: 1, bar: 130 },
  psweep: { r: 196, h: 46, span: 2.25, thick: 32, dir: 1, bar: 160 },
  pthrust: { r: 180, h: 30, span: 1.9, thick: 26, dir: 1, bar: 230 },
  pthrust2: { r: 192, h: 32, span: 1.9, thick: 30, dir: 1, bar: 255 },
  tslash: { r: 122, h: 58, span: 2.45, thick: 26, dir: 1 },
  tstab: { r: 142, h: 26, span: 1.75, thick: 22, dir: 1, bar: 180 },
  tsweep: { r: 142, h: 56, span: 2.65, thick: 28, dir: 1 },
  scut: { r: 178, h: 58, span: 2.6, thick: 36, dir: 1, bar: 180 },
  ssweep: { r: 190, h: 64, span: 2.9, thick: 42, dir: 1, bar: 150 },
  beam: { r: 156, h: 74, span: 2.7, thick: 46, dir: 1, bar: 110 },
  pierce: { r: 214, h: 32, span: 1.8, thick: 42, dir: 1, bar: 300 },
  quake: { r: 204, h: 86, span: 3.0, thick: 62, dir: 1, bar: 150 },
  reap: { r: 194, h: 72, span: 3.0, thick: 48, dir: 1, bar: 170 },
  solar: { r: 196, h: 88, span: 3.0, thick: 60, dir: 1, bar: 170 },
  // —— 扇子 / 新末段刀光 ——
  fanslash: { r: 140, h: 64, span: 2.55, thick: 34, dir: 1, bar: 80 },
  fanflick: { r: 150, h: 58, span: 2.8, thick: 36, dir: 1, bar: 90 },
  fanthrow: { r: 166, h: 70, span: 2.95, thick: 44, dir: 1, bar: 120 },
  gale: { r: 204, h: 86, span: 3.0, thick: 58, dir: 1, bar: 160 },
  frostwave: { r: 158, h: 76, span: 2.8, thick: 44, dir: 1, bar: 100 },
  infernowave: { r: 172, h: 84, span: 3.0, thick: 50, dir: 1, bar: 130 },
  shotA: { skip: true },
  shotB: { skip: true },
  shotC: { skip: true },
  volley: { skip: true },
};
// 每把武器出刀时的三色刀光（由武器主色/副色推导）
function weaponPalette(w) {
  const wc = (w && w.color) || '#8ee8ff';
  const wc2 = (w && w.color2) || '#ffffff';
  return [rgba(wc, 0.5), rgba(wc, 0.82), wc2];
}
const SPRITE_URLS = {
  ronin: 'assets/ronin.png',
  oni: 'assets/oni.png',
  raven: 'assets/raven.png',
  fox: 'assets/fox.png',
  emperor: 'assets/emperor.png',
};
// 派生角色立绘（保持与底图相同的 3×3 布局；单文件构建时会被内联）
const CHAR_URLS = {
  raven_thunder: 'assets/chars/raven_thunder.png',
  oni_hell: 'assets/chars/oni_hell.png',
  fox_yaksha: 'assets/chars/fox_yaksha.png',
  emperor_true: 'assets/chars/emperor_true.png',
  fox_onibi: 'assets/chars/fox_onibi.png',
  oni_rekkigan: 'assets/chars/oni_rekkigan.png',
  raven_shimohane: 'assets/chars/raven_shimohane.png',
  raven_yofukuro: 'assets/chars/raven_yofukuro.png',
  emperor_suzaku: 'assets/chars/emperor_suzaku.png',
  emperor_ryusei: 'assets/chars/emperor_ryusei.png',
  oni_kyuyu: 'assets/chars/oni_kyuyu.png',
  fox_amaterasu: 'assets/chars/fox_amaterasu.png',
};
// 敌方头像裁切（按底图；派生角色沿用底图布局）
const PORTRAIT = {
  oni: [80, 5, 48],
  raven: [84, 5, 51],
  fox: [84, 5, 51],
  emperor: [108, 10, 62],
};
function cropSheet(img, id, elite = false, ownPalette = false) {
  return atlas[id].map(([l, t, r, b, x, y]) => {
    const scale = [0.397, 0.438, 0.449, 0.478, 0.533][id] * (elite ? 1.055 : 1);
    const frame = document.createElement('canvas');
    frame.width = Math.round((r - l) * scale);
    frame.height = Math.round((b - t) * scale);
    const c = frame.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.filter = id ? 'contrast(1.10) brightness(1.23) saturate(1.08)' : 'contrast(1.10) brightness(1.10)';
    if (elite && !ownPalette)
      c.filter +=
        id === 2
          ? ' hue-rotate(140deg) brightness(1.23)'
          : id === 4
            ? ' hue-rotate(-18deg) saturate(1.4) brightness(1.09) contrast(1.06)'
            : ' hue-rotate(22deg) saturate(1.45)';
    c.drawImage(img, l, t, r - l, b - t, 0, 0, frame.width, frame.height);
    const white = document.createElement('canvas');
    white.width = frame.width;
    white.height = frame.height;
    const s = white.getContext('2d');
    s.drawImage(frame, 0, 0);
    s.globalCompositeOperation = 'source-in';
    s.fillStyle = '#fff3d7';
    s.fillRect(0, 0, frame.width, frame.height);
    return { frame, white, x: Math.round((x - l) * scale), y: Math.round((y - t) * scale) };
  });
}
function loadSprites(name, id, elite = false) {
  const img = new Image();
  img.src = SPRITE_URLS[name];
  return img.decode().then(() => cropSheet(img, id, elite));
}
// 派生角色图（布局与底图一致，直接沿用底图 atlas/pivot/头像裁切）
function loadCharSheet(file, baseId) {
  const img = new Image();
  img.src = CHAR_URLS[file] || SPRITE_URLS.oni;
  return img.decode().then(() => cropSheet(img, baseId, false, true));
}
function pose(f) {
  switch (f.act) {
    case 'down':
      return f.age < 0.35 ? 7 : 8;
    case 'recoil':
    case 'block':
      return 6;
    case 'charge':
      return 3;
    case 'perceive':
      return 4;
    case 'hurt':
    case 'stun':
      return 7;
    case 'run':
      return f.y ? 2 : 1 + (Math.floor(f.walk * 9) % 2);
    case 'dash':
      return 2;
    case 'cast':
      return f.age < f.duration - 0.44 || !f.duration ? 3 : 5;
    case 'attack': {
      const a = attacks[f.attack];
      if (f.attack === 'dive' && f.y > 0) return a.pose;
      if (f.age < a.wind) return a.pose === 4 && !a.ult ? 6 : 3;
      if (f.age > a.end - 0.127) return a.pose === 4 ? 5 : 6;
      return a.pose;
    }
    default:
      return f.y ? 2 : 0;
  }
}
class Stage {
  constructor() {
    this.ctx = $('#action').getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.hud = new HUD();
    this.clock = 0;
    // Preserve the sprites' proportions on both landscape and portrait screens.
    this.resize = () => {
      const box = $('#arena').getBoundingClientRect();
      const stretch = VW / H / (box.width / box.height);
      this.sx = clamp(Math.sqrt(stretch), 0.9, 1.23);
      this.sy = this.sx / stretch;
    };
    this.resize();
    new ResizeObserver(this.resize).observe($('#arena'));
    this.worldW = W;
    this.camX = W / 2 - VW / 2;
    this.camY = 0;
    this.leaves = Array.from({ length: 40 }, (_, i) => ({
      x: rnd(0, W + 20),
      y: rnd(0, 350),
      s: rnd(0.36, 1.28),
      a: i * 5,
      drift: rnd(8, 35),
    }));
    this.dust = Array.from({ length: 64 }, () => ({ x: rnd(0, W), y: rnd(0, 356), a: rnd(0, 19) }));
    this.clear();
  }
  async load() {
    this.scenery = new Scenery();
    const [base] = await Promise.all([
      Promise.all(Object.keys(frames).map((name) => loadSprites(name, frames[name]))),
      this.scenery.load(),
    ]);
    this.library = base;
    this.hero = base[0];
    this.art = [this.hero, base[1]];
    // 16 关各有自己的对手：优先载入派生角色立绘（CHAR_URLS），
    // 缺图时退回底图（老 4 个精英用旧色相变体兜底）。
    this.levelArt = await Promise.all(
      route.map(async (lvl) => {
        if (!lvl.sheet) return null;
        try {
          return await loadCharSheet(lvl.sheet, frames[lvl.unit]);
        } catch {
          return null;
        }
      }),
    );
    this.variants = await Promise.all([
      loadSprites('raven', 2, true),
      loadSprites('oni', 1, true),
      loadSprites('fox', 3, true),
      loadSprites('emperor', 4, true),
    ]);
    const elite = { 3: 0, 4: 1, 6: 2, 7: 3 };
    route.forEach((lvl, i) => {
      if (this.levelArt[i]) return;
      this.levelArt[i] = i in elite ? this.variants[elite[i]] : this.library[frames[lvl.unit]];
    });
  }
  enter(d) {
    this.id = d.level;
    this.level = d.encounter || route[0];
    this.scenery.paintWide($('#landscape'), d.level);
    const lv = d.level >= 0 ? d.level : 0;
    this.art = [this.hero, this.levelArt[lv] || this.levelArt[0]];
    this.camX = clamp((d.units[0].x + d.units[1].x) / 2 - VW / 2, 0, W - VW);
    const hero = this.level;
    for (const side of this.hud.sides) side.prev = {};
    $('#place').textContent = d.practice ? '训练场' : d.encounter ? hero.place : '经典对决';
    $('.rival .info b').textContent = d.practice ? '木桩' : hero.name;
    $('.rival .badge').textContent = d.practice ? '陪练' : hero.boss ? 'BOSS' : d.level >= 3 ? '精英' : 'CPU';
    $('.rival .life').setAttribute('aria-valuemax', hero.hp && d.encounter ? hero.hp : 100);
    $('.rival .life').setAttribute('aria-label', (d.practice ? '木桩' : hero.name) + '生命值');
    $('.rival .power').setAttribute('aria-label', (d.practice ? '木桩' : hero.name) + '剑气');
    $('#action').setAttribute('aria-label', '白夜与' + (d.practice ? '木桩' : hero.name) + '的对决');
    $('#game').classList.toggle('campaign', !!d.encounter);
    $('#game').classList.toggle('boss', !!hero.boss && !d.practice);
    $('#game').style.setProperty('--tone', d.practice ? '#7fd9d0' : hero.hue);
    const face = $('#face');
    face.hidden = d.level < 1;
    if (!face.hidden) {
      const g = face.getContext('2d');
      const [x, y, size] = PORTRAIT[hero.unit] || PORTRAIT.oni;
      g.save();
      g.fillStyle = '#190f24';
      g.fillRect(0, 0, 100, 100);
      g.fillStyle = hero.hue + '60';
      for (let i = 0; i < 8; i++) g.fillRect(0, i * 13, 100, 6);
      g.translate(100, 0);
      g.scale(-1, 1);
      g.drawImage(this.art[1][0].frame, x, y, size, size, 0, 0, 100, 100);
      g.restore();
    }
  }
  clear() {
    this.particles = [];
    this.trails = [];
    this.labels = [];
    this.rings = [];
    this.bolts = [];
    this.stars = [];
    this.lines = [];
    this.finisher = null;
    $('#messages').replaceChildren();
    this.shake = this.flash = this.nextGhost = this.zoom = 0;
  }
  label(f, msg, color, life = 0.64, large = false) {
    const el = document.createElement('span');
    el.className = 'callout' + (large ? ' danger' : '') + (f.id ? '' : ' ice');
    el.textContent = msg;
    el.style.color = color;
    $('#messages').append(el);
    const rise = this.labels.filter((l) => l.f === f && l.age < 0.5).length * 26;
    this.labels.push({
      el,
      x: f.x,
      y: Math.max(93, FLOOR - f.y - (f.id ? this.art[1][0].y + 24 : 143) * this.sy - rise),
      age: 0,
      life,
      large,
      f,
    });
  }
  burst(x, y, count, colors, speed = 1, kind = 'spark') {
    for (let i = 0; i < count; i++) {
      const a = rnd(-3.5, 0.48),
        v = rnd(50, 320) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: kind === 'shard' ? rnd(0.3, 0.62) : rnd(0.12, 0.44),
        size: kind === 'shard' ? rnd(1.4, 3.4) : rnd(0.6, 2.2),
        color: colors[i % colors.length],
        kind,
        rot: rnd(0, 6.28),
        spin: rnd(-14, 14),
      });
    }
  }
  ring(x, y, color, r1 = 90, life = 0.32, width = 4) {
    this.rings.push({ x, y, color, r1, life, width, t: 0 });
  }
  bolt(x1, y1, x2, y2, color, life = 0.17) {
    const pts = [];
    for (let i = 0; i <= 8; i++) {
      const v = i / 8;
      pts.push([
        x1 + (x2 - x1) * v + (i && i < 8 ? rnd(-14, 14) : 0),
        y1 + (y2 - y1) * v + (i && i < 8 ? rnd(-12, 12) : 0),
      ]);
    }
    this.bolts.push({ pts, color, life, t: 0 });
  }
  echo(f) {
    this.trails.push({ x: f.x, y: f.y, art: this.art[f.id][pose(f)], dir: f.face, t: 0.148 });
  }
  impactStar(x, y, color, size = 40) {
    this.stars.push({ x, y, color, size, t: 0, life: 0.2, rot: rnd(0, Math.PI) });
  }
  speedLines(x, y, count = 14, color = '#ffffff', life = 0.24) {
    this.lines.push({ x, y, count, color, t: 0, life, seed: rnd(0, 100) });
  }
  event(name, target, source, data) {
    if (name === 'reset') return this.clear();
    const gold = ['#fff7cd', '#ffab39', '#ffdc74', '#ffc045'];
    const cyan = ['#f4fffc', '#71f9ff', '#3dc9f1'];
    const red = ['#ffd869', '#ff6341', '#ff3326'];
    const f = target;
    const fy = FLOOR - (f?.y || 0);
    switch (name) {
      case 'hit': {
        const crit = data.ult || data.key === 'counter' || data.key === 'execute';
        const big =
          crit ||
          data.key === 'chargeMax' ||
          data.key === 'cleave' ||
          data.key === 'hslam' ||
          data.key === 'hchop' ||
          data.key === 'infernowave' ||
          data.key === 'frostwave' ||
          data.key === 'fanthrow' ||
          data.guardBreak;
        const sx = f.x - 15 * source.face;
        const sy = fy - 68 * this.sy;
        const wp = WEAPONS[source.weapon] || WEAPONS.katana;
        const wc = wp.color,
          wc2 = wp.color2 || '#ffffff';
        // 打击感：越重的招式 → 越大的镜头冲击、闪白、顿帧缩放与放射线
        const weight = data.ult
          ? 1.6
          : data.execute
            ? 1.5
            : data.key === 'counter'
              ? 1.25
              : data.key === 'hslam'
                ? 1.15
                : data.key === 'hchop'
                  ? 0.92
                  : data.grab
                    ? 0.95
                    : data.damage > 13
                      ? 1.0
                      : data.damage > 8
                        ? 0.68
                        : data.shot
                          ? 0.42
                          : data.damage > 5
                            ? 0.5
                            : 0.4;
        this.shake = Math.max(this.shake, 4 + weight * 9);
        this.flash = Math.max(this.flash, 0.1 + weight * 0.17);
        this.zoom = Math.max(this.zoom, 0.014 + weight * 0.036);
        this.impactStar(sx, sy, wc, 24 + weight * 30);
        if (weight >= 0.5) this.speedLines(sx, sy, 10 + Math.round(weight * 8), wc, 0.18 + weight * 0.07);
        if (crit && !data.shot) this.finisher = { x: f.x, y: fy - 66 * this.sy, dir: source.face, id: source.id, t: 0 };
        this.burst(
          sx,
          sy,
          data.ult ? 72 : data.grab ? 22 : data.shot ? 14 : 32,
          [wc, wc2, '#ffffff'],
          data.ult ? 1.6 : 1,
        );
        if (big) this.burst(sx, sy, 16, ['#ffffff', wc2], 1.9, 'shard');
        this.ring(
          sx,
          sy,
          data.grab ? '#ff9b6a' : wc,
          data.ult ? 150 : data.grab ? 78 : data.shot ? 58 : 96,
          0.34,
          data.ult ? 7 : 4,
        );
        if (data.ult) this.ring(sx, sy, '#ffffff', 190, 0.42, 3);
        // 武器特性/招式专属命中特效：冰屑、日轮金环、扇羽、锁镰/双镰的锁链拉拽。
        const trait = data.trait || wp.trait || '';
        if (trait === 'frost') this.burst(sx, sy, 10, ['#d8fbff', '#7fe6ff', '#ffffff'], 1.15, 'shard');
        if (trait === 'sun') {
          this.ring(sx, sy, '#ffe08a', 120, 0.34, 4);
          this.burst(sx, sy, 8, ['#fff6c8', '#ffd25a'], 1.0, 'shard');
        }
        if (trait === 'fan') this.burst(sx, sy, 10, ['#fff6d8', '#ffd76c', '#ffeaa8'], 1.15, 'shard');
        if (data.pull) this.bolt(source.x + 16 * source.face, FLOOR - (source.y || 0) - 62 * this.sy, sx, sy, wc, 0.2);
        this.label(
          f,
          (data.execute ? '处决 −' : data.grab ? '擒 −' : '−') + data.damage,
          data.execute ? '#ffe9b0' : data.grab ? '#ffc4a1' : data.armor ? '#ffce97' : '#fff4c5',
          data.ult || data.execute ? 0.55 : 0.42,
        );
        if (data.grab) this.label(f, '擒拿', '#ffb27a', 0.62, true);
        if (data.execute) this.label(f, '处决', '#fff0b8', 0.9, true);
        if (data.key === 'counter') this.label(f, '反击', '#fff0b8', 0.9, true);
        break;
      }
      case 'zap': {
        // 雷切：第 3 击引来的落雷
        const zx = f.x + rnd(-10, 10),
          zy = fy - 64 * this.sy;
        this.bolt(f.x + rnd(-36, 36), FLOOR - f.y - 268, zx, zy, '#d9b8ff', 0.22);
        this.bolt(f.x + rnd(-60, 60), FLOOR - f.y - 300, zx, zy, '#ffffff', 0.16);
        this.burst(zx, zy, 26, ['#ffffff', '#e8d4ff', '#b47bff'], 1.5);
        this.ring(zx, zy, '#cfb0ff', 74, 0.28, 4);
        this.impactStar(zx, zy, '#e8d4ff', 46);
        this.shake = Math.max(this.shake, 9);
        this.flash = Math.max(this.flash, 0.24);
        this.zoom = Math.max(this.zoom, 0.03);
        this.label(f, '雷 −' + (data?.damage || 0), '#e8d4ff', 0.5);
        break;
      }
      case 'guard':
      case 'parry': {
        const gx = f.x + 18 * f.face,
          gy = FLOOR - f.y - 61 * this.sy;
        this.burst(gx, gy, name === 'guard' ? 22 : 64, name === 'guard' ? gold : cyan, name === 'parry' ? 1.25 : 1);
        if (name === 'parry') this.burst(gx, gy, 14, ['#ffffff', '#aefbff'], 1.7, 'shard');
        this.ring(gx, gy, name === 'guard' ? '#ffd27a' : '#9ffcff', name === 'guard' ? 54 : 130, name === 'guard' ? 0.24 : 0.4, name === 'guard' ? 3 : 6);
        if (name === 'guard' && f.id) this.label(f, '反击', '#ffdd95', 0.38);
        if (name === 'parry') {
          this.shake = Math.max(this.shake, 12);
          this.flash = Math.max(this.flash, 0.36);
          this.zoom = Math.max(this.zoom, 0.05);
          this.impactStar(gx, gy, '#9ffcff', 62);
          this.speedLines(gx, gy, 16, '#d2fbff', 0.28);
          if (f.id) {
            // 敌人弹反白夜：提示真正的应对方式，别再误标成「完美弹反 / 追击·J」。
            this.label(f, '弹反!', '#ffd27a', 0.8, true);
            if (source) {
              this.label(source, '被弹反 · K 弹反 / L 闪避', '#ffe2b8', 1.0);
              this.ring(source.x + 12 * source.face, FLOOR - (source.y || 0) - 62 * this.sy, '#ffd27a', 76, 0.34, 4);
            }
          } else {
            this.label(f, '完美弹反', '#96ffff', 0.75);
            this.label(f, '追击 · J', '#ffe9a8', 1.0);
            this.bolt(f.x - 40 * f.face, FLOOR - f.y - 60, f.x + 70 * f.face, FLOOR - f.y - 120, '#b8fbff');
          }
        } else {
          this.zoom = Math.max(this.zoom, 0.018);
        }
        break;
      }
      case 'guardbreak': {
        const gy = fy - 62 * this.sy;
        this.burst(f.x, gy, 40, ['#fff3c0', '#ffb14a', '#ff5a36'], 1.35);
        this.burst(f.x, gy, 16, ['#ffe9b0', '#c88a52'], 1.6, 'shard');
        this.ring(f.x, gy, '#ffcf6a', 110, 0.34, 5);
        this.shake = Math.max(this.shake, 12);
        this.flash = Math.max(this.flash, 0.24);
        this.zoom = Math.max(this.zoom, 0.042);
        this.impactStar(f.x, gy, '#ffcf6a', 56);
        this.speedLines(f.x, gy, 12, '#ffe4ae', 0.24);
        this.label(f, '破防', '#ffd27a', 0.74, true);
        this.label(f, '−' + data.damage, '#ffe4ae', 0.5);
        break;
      }
      case 'clash': {
        const mx = (f.x + source.x) / 2,
          my = FLOOR - (f.y + source.y) / 2 - 66 * this.sy;
        this.burst(mx, my, 66, ['#ffffff', '#ffe9a8', '#ffb347'], 1.6);
        this.burst(mx, my, 20, ['#ffffff', '#ffd27a'], 1.9, 'shard');
        this.ring(mx, my, '#fff3c9', 176, 0.42, 8);
        this.ring(mx, my, '#ffffff', 112, 0.3, 4);
        this.bolt(f.x, my, source.x, my - 20, '#ffe9a8');
        // 拼刀是一个「互相试探」的节拍：镜头冲击更重、滞留更久
        this.shake = Math.max(this.shake, 16);
        this.flash = Math.max(this.flash, 0.28);
        this.zoom = Math.max(this.zoom, 0.06);
        this.impactStar(mx, my, '#ffe9a8', 78);
        this.speedLines(mx, my, 22, '#fff3c9', 0.36);
        this.label(f, '拼刀', '#fff7cd', 0.9, true);
        this.label(f, '追击 · J', '#ffe9a8', 1.0);
        break;
      }
      case 'slam': {
        const sy = FLOOR;
        this.burst(f.x, sy, 30, ['#ffb07a', '#d9805a', '#ffe0b0'], 1.05);
        this.burst(f.x, sy, 18, ['#ffe4bd', '#c98b6b'], 1.2, 'shard');
        this.ring(f.x, sy, '#ffd9a0', 122, 0.3, 5);
        this.ring(f.x, sy, '#ffffff', 70, 0.22, 3);
        this.shake = Math.max(this.shake, 10);
        this.zoom = Math.max(this.zoom, 0.03);
        this.impactStar(f.x, sy - 6, '#ffd9a0', 44);
        this.speedLines(f.x, sy - 6, 10, '#ffe4bd', 0.2);
        break;
      }
      case 'jump':
        this.burst(
          f.x,
          FLOOR - f.y - 1,
          data?.air ? 14 : 9,
          data?.air ? cyan : ['#ff9865', '#c36255', '#ffc286'],
          0.45,
        );
        if (data?.air) this.ring(f.x, FLOOR - f.y - 10, '#bff7ff', 46, 0.22, 3);
        break;
      case 'land':
      case 'dash':
        this.burst(
          f.x,
          FLOOR - f.y - 1,
          name === 'dash' ? 18 : 9,
          name === 'dash' ? cyan : ['#ff9865', '#c36255', '#ffc286'],
          0.45,
        );
        break;
      case 'feint': {
        const bait = !!(data && data.bait);
        this.burst(f.x + 28 * f.face, fy - 64 * this.sy, bait ? 22 : 12, bait ? ['#ffe9a8', '#ffc45c', '#fff6d8'] : ['#c9b8d8', '#8f7fa6'], bait ? 0.8 : 0.5);
        if (bait) {
          this.ring(f.x + 30 * f.face, fy - 64 * this.sy, '#ffe08a', 82, 0.32, 4);
          this.impactStar(f.x + 30 * f.face, fy - 64 * this.sy, '#ffe9a8', 44);
        }
        this.label(f, bait ? '骗招成功' : '虚招', bait ? '#ffe9a8' : '#d9c9ea', bait ? 0.72 : 0.42, bait);
        break;
      }
      case 'blink':
        this.burst(f.x, fy - 62 * this.sy, 26, ['#b48cff', '#e8d6ff', '#5a2a9a'], 1.1);
        this.ring(f.x, fy - 62 * this.sy, '#c9a3ff', 86, 0.28, 4);
        this.flash = Math.max(this.flash, 0.12);
        break;
      case 'chargeStart':
        this.ring(f.x + 20 * f.face, fy - 62 * this.sy, '#9ff6ff', 44, 0.3, 3);
        break;
      case 'charged':
        this.label(f, '奥义就绪', '#ffe06c', 0.84);
        break;
      case 'empty':
        this.label(f, '剑气不足', '#ffe8bb', 0.45);
        break;
      case 'warning': {
        const label = data?.label || '破';
        const tone = label === '投' ? '#ffd6a8' : label === '突' ? '#c8f0ff' : label === '反' ? '#ffe2b8' : '#fff4d9';
        this.label(f, label, tone, label === '突' ? 0.5 : 0.62, label !== '突');
        if (label === '投') this.ring(f.x + 26 * f.face, fy - 62 * this.sy, '#ff9b6a', 62, 0.3, 3);
        if (label === '突') this.ring(f.x + 26 * f.face, fy - 62 * this.sy, '#8fe6ff', 54, 0.26, 3);
        if (label === '反') {
          // 弹反/格挡后的反击斩：给玩家清楚的读招提示（可弹反、可闪避、可拼刀）。
          this.ring(f.x + 26 * f.face, fy - 62 * this.sy, '#ffd27a', 74, 0.3, 4);
          this.speedLines(f.x + 26 * f.face, fy - 62 * this.sy, 8, '#ffe9c2', 0.18);
        }
        break;
      }
      case 'awaken':
        this.clear();
        this.shake = data?.final ? 16 : 10;
        this.flash = data?.final ? 0.36 : 0.2;
        this.zoom = data?.final ? 0.07 : 0.045;
        this.burst(f.x, FLOOR - 50, data?.final ? 96 : 68, [this.level.hue, '#fff6b3'], 1.42);
        this.ring(f.x, FLOOR - 70, this.level.hue, data?.final ? 240 : 180, 0.6, data?.final ? 9 : 6);
        this.speedLines(f.x, FLOOR - 80, data?.final ? 22 : 14, '#fff0b0', data?.final ? 0.42 : 0.3);
        if (data?.final) this.bolt(f.x - 200, FLOOR - 200, f.x + 200, 40, '#fff0b0');
        break;
      case 'cast':
        this.label(f, trials[source].name, this.level.hue, 0.73, true);
        this.ring(f.x, FLOOR - 60, this.level.hue, 60, 0.3, 3);
        break;
      case 'eruption': {
        const bigKind = ['meteor', 'sun', 'quake', 'lily', 'blossom', 'lava', 'star', 'sword', 'rain', 'chain'].includes(f.kind);
        this.burst(f.x, FLOOR, bigKind ? 36 : 24, [f.color, 'white'], bigKind ? 1.05 : 0.74);
        this.ring(f.x, FLOOR - 8, f.color, bigKind ? 86 : 62, bigKind ? 0.32 : 0.26, bigKind ? 4 : 3);
        if (f.kind === 'meteor' || f.kind === 'sun' || f.kind === 'quake') {
          this.shake = Math.max(this.shake, 8);
          this.flash = Math.max(this.flash, 0.16);
        }
        break;
      }
      case 'super': {
        for (const l of this.labels) if (l.f === f && l.el.textContent === '奥义就绪') l.life = 0;
        const pwp = WEAPONS[f.weapon] || WEAPONS.katana;
        const hue = f.id ? this.level.hue : pwp.color;
        const hue2 = f.id ? '#ffe4ae' : pwp.color2 || '#ffffff';
        this.ring(f.x, fy - 64 * this.sy, hue, 120, 0.45, 5);
        this.zoom = Math.max(this.zoom, f.id ? 0.03 : 0.055);
        this.speedLines(f.x, fy - 64 * this.sy, f.id ? 12 : 20, hue2, f.id ? 0.26 : 0.38);
        this.label(f, f.id ? this.level.skill : pwp.ultName || '月影一闪', hue2, f.id ? 0.81 : 0.52, true);
        break;
      }
      case 'perceive': {
        const py = FLOOR - f.y - 60 * this.sy;
        this.burst(f.x, py, 34, ['#ffffff', '#aefbff', '#6fdcff'], 1.4);
        this.burst(f.x, py, 14, ['#ffffff', '#c8f4ff'], 1.7, 'shard');
        this.ring(f.x, py, '#aefbff', 130, 0.36, 6);
        this.ring(f.x, py, '#ffffff', 86, 0.26, 3);
        this.bolt(source.x, FLOOR - source.y - 60, f.x, FLOOR - f.y - 70, '#c8f4ff');
        this.ring(f.x, FLOOR - 6, '#aefbff', 90, 0.3, 4);
        this.shake = Math.max(this.shake, 13);
        this.flash = Math.max(this.flash, 0.3);
        this.zoom = Math.max(this.zoom, 0.05);
        this.impactStar(f.x, py, '#aefbff', 62);
        this.speedLines(f.x, py, 16, '#c8f4ff', 0.3);
        this.label(f, '识破', '#aefbff', 0.86, true);
        break;
      }
      case 'stagger': {
        const sy = fy - 64 * this.sy;
        this.burst(f.x, sy, 48, ['#fff3c0', '#ffb14a', '#ff6a3a'], 1.45);
        this.burst(f.x, sy, 20, ['#ffe9b0', '#ffd27a'], 1.7, 'shard');
        this.ring(f.x, sy, '#ffd27a', 150, 0.42, 7);
        this.ring(f.x, sy, '#ffffff', 100, 0.3, 3);
        this.shake = Math.max(this.shake, 15);
        this.flash = Math.max(this.flash, 0.3);
        this.zoom = Math.max(this.zoom, 0.058);
        this.impactStar(f.x, sy, '#ffd27a', 72);
        this.speedLines(f.x, sy, 18, '#ffe9a8', 0.34);
        this.label(f, '破势', '#ffe9a8', 1.0, true);
        break;
      }
      case 'evade': {
        const py = FLOOR - f.y - 60 * this.sy;
        this.ring(f.x, py, '#c8f4ff', 126, 0.38, 6);
        this.ring(f.x, py, '#ffffff', 78, 0.26, 3);
        this.burst(f.x, py, 38, ['#ffffff', '#aefbff', '#6fdcff'], 1.35);
        this.burst(f.x, py, 12, ['#ffffff', '#c8f4ff'], 1.7, 'shard');
        this.impactStar(f.x, py, '#aefbff', 56);
        this.speedLines(f.x, py, 14, '#c8f4ff', 0.3);
        this.shake = Math.max(this.shake, 11);
        this.flash = Math.max(this.flash, 0.24);
        this.zoom = Math.max(this.zoom, 0.05);
        this.label(f, '完美闪避', '#c8f4ff', 0.9);
        this.label(f, '追击 · J', '#ffe9a8', 1.0);
        break;
      }
      case 'tired':
        this.label(f, '精力不足', '#ffe8bb', 0.5);
        break;
      case 'revive':
        this.burst(f.x, FLOOR - 60, 20, ['#9df06a', '#ffffff'], 0.9);
        break;
      case 'dummyReset':
        this.burst(f.x, FLOOR - 60, 16, ['#c9b8d8', '#8f7fa6'], 0.8);
        break;
      case 'finish':
        this.shake = 6;
        break;
    }
  }
  update(dt, d) {
    this.clock += dt;
    if (this.finisher && (this.finisher.t += dt) > 0.48) this.finisher = null;
    // 镜头横向跟随两人中点（限制在 0…W-VW）
    if (d && d.units) {
      const mid = (d.units[0].x + d.units[1].x) / 2;
      const target = clamp(mid - VW / 2, 0, W - VW);
      if (Math.abs(target - this.camX) > 170) this.camX = target;
      else this.camX += (target - this.camX) * (1 - Math.exp(-6.5 * Math.max(0.001, dt)));
    }
    const time = this.clock;
    this.shake = Math.max(0, this.shake - dt * 32);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    this.zoom = Math.max(0, this.zoom - dt * 0.62);
    for (const s of this.stars) s.t += dt;
    for (const l of this.lines) l.t += dt;
    this.stars = this.stars.filter((s) => s.t < s.life);
    this.lines = this.lines.filter((l) => l.t < l.life);
    this.nextGhost -= dt;
    if (this.nextGhost <= 0 && d.freeze <= 0) {
      for (const f of d.units) {
        const ta = attacks[f.attack];
        if (
          f.act === 'dash' ||
          f.act === 'perceive' ||
          (f.act === 'charge' && f.charge > 0.45) ||
          (ta && ['lunge', 'counter', 'blink', 'chargeMax', 'judgment', 'execute'].includes(f.attack) && f.age >= ta.wind - 0.06 && f.age < ta.wind + 0.14) ||
          (ta?.ult && f.age >= ta.wind - 0.08 && f.age < ta.wind + 0.13) ||
          (f.act === 'attack' && ['chop', 'cleave', 'sweep', 'heavy', 'breaker'].includes(f.attack) && f.age >= ta.wind && f.age < ta.wind + ta.live) ||
          (f.act === 'charge' && f.charge > 0.8)
        )
          this.echo(f);
      }
      this.nextGhost = 0.032;
    }
    for (const z of this.leaves) {
      z.x += dt * (z.drift + 9 * Math.cos(time * 2 + z.a));
      z.y += dt * (z.s * 22 + 6 * Math.sin(time * 2 + z.a));
      if (z.y > 354 || z.x > W + 19) {
        z.x = rnd(-60, W);
        z.y = rnd(-70, -10);
      }
    }
    for (const p of this.particles) {
      p.x += dt * p.vx;
      p.y += dt * p.vy;
      p.vy += (p.kind === 'shard' ? 480 : 590) * dt;
      p.vx *= Math.exp(-0.8 * dt);
      p.life -= dt;
      if (p.spin) p.rot = (p.rot || 0) + p.spin * dt;
    }
    for (const r of this.rings) r.t += dt;
    for (const b of this.bolts) b.t += dt;
    for (const g of this.trails) g.t -= dt;
    for (const l of this.labels) {
      l.age += dt;
      if (l.age >= l.life) {
        l.el.remove();
        continue;
      }
      l.el.style.opacity = Math.min(1, (l.life - l.age) * 7);
      l.el.style.left = clamp((((l.large ? l.f.x : l.x) - this.camX) / VW) * 100, 6, 94) + '%';
      l.el.style.top = ((l.y - (17 * l.age) / l.life) / H) * 100 + '%';
    }
    this.labels = this.labels.filter((l) => l.life > l.age);
    this.trails = this.trails.filter((g) => g.t > 0);
    this.rings = this.rings.filter((r) => r.t < r.life);
    this.bolts = this.bolts.filter((b) => b.t < b.life);
    this.particles = this.particles.filter((p) => p.life > 0);
  }
  ambience(front) {
    const c = this.ctx,
      t = this.clock;
    if (this.id > 0) {
      if (!front) this.scenery.weather(c, t, this.id, this.dust);
      return;
    }
    if (!front) {
      c.fillStyle = '#ffe6a1';
      for (const p of this.dust) {
        const x = ((p.x + t * (p.a + 1)) % W) | 0,
          y = ((p.y + 360 - ((t * 10) % 360)) % 360) | 0;
        c.globalAlpha = Math.max(0, Math.cos(t * 2 + p.a)) * 0.74;
        c.fillRect(x, y, p.a > 14 ? 2 : 1, 1);
      }
    }
    for (const p of this.leaves) {
      if (front !== p.s > 1.03) continue;
      const angle = p.a + t * 2.12,
        s = p.s;
      c.save();
      c.translate(Math.round(p.x), Math.round(p.y));
      c.rotate(Math.sin(angle) * 1.45);
      c.scale(s, s * (0.25 + 0.75 * Math.abs(Math.cos(angle))));
      c.globalAlpha = Math.min(1, s * 1.12) * clamp((354 - p.y) / 18, 0, 1);
      c.fillStyle = '#990a2f';
      c.fillRect(-3, -1, 7, 3);
      c.fillRect(0, 2, 1, 3);
      c.fillStyle = '#ef2633';
      c.fillRect(-2, -2, 5, 4);
      c.fillRect(-4, -3, 2, 2);
      c.fillRect(3, -3, 2, 3);
      c.fillRect(-1, -5, 2, 4);
      c.fillRect(-4, 0, 2, 1);
      c.fillStyle = '#ff6941';
      c.fillRect(0, -4, 1, 3);
      c.fillRect(2, -2, 1, 1);
      c.restore();
    }
    c.globalAlpha = 1;
  }
  glow(x, y, r, color) {
    const c = this.ctx;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + '00');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  shadow(f) {
    const c = this.ctx;
    c.save();
    c.translate(f.x, FLOOR + 1);
    c.scale(1 - f.y / 310, 1);
    for (let i = 0; i < 4; i++) {
      c.fillStyle = '#13091965';
      c.beginPath();
      c.ellipse(0, 0, 78 - i * 11, 7 - i, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }
  actor(f) {
    const c = this.ctx,
      t = this.clock,
      frame = pose(f),
      art = this.art[f.id][frame];
    const breath = frame === 0 ? Math.round(Math.sin(t * 3.9 + f.id * 3) * 1.6) : 0;
    const hop = f.act === 'run' && !f.y ? Math.round(4 * Math.abs(Math.sin(f.walk * 28))) : 0;
    c.save();
    c.translate(Math.round(f.x), Math.round(FLOOR - f.y) - hop);
    c.scale(f.face * this.sx, this.sy);
    const w = WEAPONS[f.weapon] || WEAPONS.katana;
    const wc = w.color,
      wc2 = w.color2 || '#ffffff';
    if (f.id && this.awake) this.scenery.aura(this, f);
    if (f.act === 'dash') c.globalAlpha = 0.62;
    if (f.act === 'stun') c.translate(Math.sin(f.age * 32) * 2, 0);
    const a = attacks[f.attack];
    if (a && f.age < a.wind && (a.armor || a.ult || a.unblockable)) {
      const power = f.age / a.wind;
      this.glow(0, -61, 87, wc + 'ea');
      c.fillStyle = wc;
      for (let i = 0; i < 24; i++) {
        const r = power * 90 + i * 13;
        c.fillRect(Math.floor(Math.cos(i * 11) * 56), -Math.floor(r % 122), 2, 7);
      }
      if (power > 0.6) c.translate(Math.round(Math.sin(f.age * 107) * 1.5), 0);
    }
    if (f.act === 'charge') {
      // 蓄力：盘旋的气旋与越来越亮的剑光
      const p = f.charge;
      this.glow(0, -64, 44 + 54 * p, wc + 'b8');
      if (p >= 0.9) this.glow(0, -64, 92, wc2 + 'cc');
      for (let i = 0; i < 12; i++) {
        const ang = t * 6.4 + i * 0.52,
          rr = 26 + ((t * 96 + i * 17) % 48) * (0.45 + p);
        c.fillStyle = i % 2 ? wc2 : wc;
        c.fillRect(Math.cos(ang) * rr, -64 + Math.sin(ang) * rr * 0.7, 2 + p * 2, 2 + p * 2);
      }
      if (p >= 0.9) c.translate(Math.round(Math.sin(t * 96) * 1.4), 0);
    }
    if (f.counterWindow > 0) this.glow(24, -62, 26 + Math.sin(t * 21) * 5, '#aefcffcc');
    if (f.energy >= 100) this.glow(3, -51, 66 + Math.sin(t * 7) * 6, '#ffb12368');
    c.drawImage(art.frame, -art.x, -art.y + breath, art.frame.width, art.frame.height - breath);
    if (f.glow > 0) {
      c.globalAlpha = f.glow * 6;
      c.drawImage(art.white, -art.x, -art.y);
      c.globalAlpha = 1;
    }
    if (frame === 0 && (!f.id || this.id <= 0)) {
      const u = (t * 0.46 + f.id * 0.56) % 1,
        shine = 1 - Math.abs(u * 2 - 1);
      const x = f.id ? 25 + 64 * u : 24 + 55 * u;
      const y = f.id ? -62 - 52 * u + Math.sin(u * Math.PI) * 4 : -60 - 51 * u + Math.sin(u * Math.PI) * 2;
      c.globalCompositeOperation = 'lighter';
      this.glow(x, y + breath, 12, wc + '8a');
      if (shine > 0.48) {
        const len = Math.round((shine - 0.48) * 13);
        c.fillStyle = wc2;
        c.fillRect(Math.round(x - len), Math.round(y + breath), len * 2 + 1, 1);
        c.fillRect(Math.round(x), Math.round(y + breath - len), 1, len * 2 + 1);
      }
    }
    if (f.act === 'block' && f.guardWindow > 0) this.glow(17, -65, 44, '#6affffac');
    if (f.id && a && f.age < a.wind && !lowMotion) {
      // 起手刀光：快招从第一帧就亮，慢招在落下前约 0.3 秒出现，方便读招。
      const left = a.wind - f.age;
      const lead = Math.min(0.2, a.wind * 0.8);
      const size = Math.round(15 * Math.max(0, 1 - Math.abs(left - lead) * 11));
      if (size > 0) {
        const [x, y] = frame === 3 ? [-16, -131] : [22, -114];
        const glint = a.warn === '突' ? '#5ad8ff' : a.warn ? '#ff5a2e' : '#ffae37';
        this.glow(x, y, size * 2, glint + 'f7');
        c.fillStyle = a.warn === '突' ? '#e6f8ff' : a.warn ? '#ffe6cc' : '#fffcd6';
        c.fillRect(x - size, y - 1, size * 2, 2);
        c.fillRect(x - 1, y - size, 2, size * 2);
      }
    }
    if (a && !(a.ult && f.hit) && f.age >= a.wind - 0.018 && f.age < a.wind + a.live + 0.085) {
      this.slash(f, a, clamp((f.age - a.wind + 0.018) / (a.live + 0.103), 0, 1));
    }
    c.restore();
  }
  slash(f, a, p) {
    const c = this.ctx;
    if (a.melee === false) return;
    const w = WEAPONS[f.weapon] || WEAPONS.katana;
    const st = SLASH[f.attack] || {};
    if (st.skip) return;
    const pal = weaponPalette(w);
    const boost = (a.ult ? 1.4 : 1) * (w.family === 'heavy' ? 1.08 : 1);
    const dir = st.dir || (a.pose === 4 ? -1 : 1);
    const r = st.r || (a.pose === 4 ? 142 : 126);
    const hh = st.h || 79;
    const span = st.span || 2.62;
    const depth = (st.thick || 39) / 39;
    const start0 = -span * 0.64;
    const end = start0 + span * Math.min(1, p * 2.8);
    const start = start0 + span * Math.max(0, (p - 0.19) / 0.81);
    c.save();
    c.translate(0, -64);
    c.scale(boost, dir * boost);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = Math.min(1, 2.3 * (1 - p));
    for (let j = 0; j < 3; j++) {
      c.fillStyle = pal[j];
      c.beginPath();
      for (let i = 0; i <= 34; i++) {
        const v = i / 34,
          theta = start + (end - start) * v;
        c.lineTo(Math.round(Math.cos(theta) * r), Math.round(hh * Math.sin(theta)));
      }
      for (let i = 34; i >= 0; i--) {
        const v = i / 34,
          theta = start + (end - start) * v,
          thick = [39, 17, 5][j] * depth * Math.sin(v * Math.PI) * Math.min(1, (end - start) * 0.68);
        c.lineTo(Math.round(Math.cos(theta) * (r - thick)), Math.round((hh - thick * 0.7) * Math.sin(theta)));
      }
      c.fill();
    }
    if (st.bar || a.pose === 4) c.fillRect(21, -8, st.bar || 131, 3);
    c.restore();
  }
  specialBackdrop(d) {
    const c = this.ctx;
    if (lowMotion) return;
    for (const f of d.units) {
      const a = attacks[f.attack];
      if (!a?.ult) continue;
      const charge = clamp(f.age / a.wind, 0, 1);
      const alpha = charge * clamp(1 - (f.age - a.wind) * 2.4, 0, 1);
      c.save();
      c.globalAlpha = alpha;
      const wc = (WEAPONS[f.weapon] || WEAPONS.katana).color;
      c.fillStyle = f.id ? '#26000d89' : '#080f2bc2';
      c.fillRect(0, 0, VW, H);
      c.fillStyle = f.id ? '#ff7747' : wc;
      for (let i = 0; i < 45; i++) {
        const y = (i * 139) % 338;
        const len = (i * 11 + this.clock * 320) % 155;
        c.globalAlpha = (i % 5) * 0.1 * alpha;
        c.fillRect(i % 2 ? 0 : VW - len, y, len, (i % 3) + 1);
      }
      c.restore();
    }
  }
  specialCut() {
    if (!this.finisher) return;
    const c = this.ctx,
      { x, y, id, dir, t } = this.finisher;
    const colors = id ? ['#ff351b50', '#ff933a98', '#fff6ca'] : ['#27bcff55', '#56f3ff9f', '#efffff'];
    c.save();
    c.translate(x, y);
    c.scale(dir, 1);
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const progress = (t - i * 0.053) / 0.35;
      if (progress <= 0 || progress > 1) continue;
      c.save();
      c.rotate([-0.19, 0.42, -0.92][i]);
      const length = Math.min(1, 0.3 + progress * 5) * (i === 0 ? 510 : 195);
      c.globalAlpha = (1 - progress) * (lowMotion ? 0.4 : 1);
      for (let j = 0; j < 3; j++) {
        const thickness = [22, 7, 3][j] * (1 - progress);
        c.fillStyle = colors[j];
        c.beginPath();
        c.moveTo(-length, 0);
        c.lineTo(0, -thickness);
        c.lineTo(length, 0);
        c.lineTo(0, thickness);
        c.fill();
      }
      c.restore();
    }
    c.restore();
  }
  // 白夜的飞行道具：箭矢、剑气（霜月波 / 双焰浪 / 日轮剑气）、飞扇（去程 + 回程）。
  // duel 会生成 shots 并结算伤害；像素层（2D 与 3D 舞台共用）在这里把它们真正画出来。
  drawShots(d) {
    const list = d && d.shots;
    if (!list || !list.length) return;
    const c = this.ctx;
    const k = this.sy;
    for (const s of list) {
      if (s.delay > 0 || s.done || s.life <= 0) continue;
      const w = WEAPONS[s.weapon] || WEAPONS.katana;
      const col = s.color || w.color || '#9ffcff';
      const col2 = s.color2 || w.color2 || '#ffffff';
      const gy = FLOOR - ((s.y || 60) + 14) * k;
      const dir = s.dir || 1;
      c.save();
      c.globalCompositeOperation = 'lighter';
      if (s.kind === 'fan') {
        // 飞扇：旋着的折扇；回程反向旋转并拖出金色风痕。
        const b = s.big ? 1.45 : 1.1;
        c.globalAlpha = s.returning ? 0.95 : 1;
        c.translate(s.x, gy);
        this.glow(0, 0, 50 * b, col + '80');
        c.globalAlpha = 0.5;
        c.strokeStyle = col;
        c.lineWidth = 3;
        c.beginPath();
        c.arc(-dir * 18, 0, 28 * b, -1.15, 1.15);
        c.stroke();
        c.beginPath();
        c.arc(-dir * 30, 0, 22 * b, -0.9, 0.9);
        c.stroke();
        c.globalAlpha = 1;
        c.rotate(s.spin || 0);
        const R = 25 * b;
        c.fillStyle = col;
        c.beginPath();
        c.moveTo(0, 0);
        c.arc(0, 0, R, -0.95, 0.95);
        c.closePath();
        c.fill();
        c.fillStyle = col2;
        c.beginPath();
        c.moveTo(0, 0);
        c.arc(0, 0, R * 0.8, -0.86, 0.86);
        c.closePath();
        c.fill();
        c.strokeStyle = '#3a2410';
        c.lineWidth = 1.6;
        for (let i = -3; i <= 3; i++) {
          const ang = (i / 3) * 0.9;
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(Math.cos(ang) * R, Math.sin(ang) * R);
          c.stroke();
        }
        c.fillStyle = '#3a2410';
        c.beginPath();
        c.arc(0, 0, 5 * b, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#ffec9e';
        c.beginPath();
        c.arc(0, 0, 2.4 * b, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = col2;
        for (let i = -2; i <= 2; i++) {
          const ang = (i / 2) * 0.86;
          c.beginPath();
          c.arc(Math.cos(ang) * R * 0.92, Math.sin(ang) * R * 0.92, 1.5 * b, 0, Math.PI * 2);
          c.fill();
        }
      } else if (s.kind === 'wave') {
        // 剑气：月牙形刀波；重击 / 奥义更大更亮。
        const b = (s.big ? 1.32 : 1) * (s.ult ? 1.14 : 1);
        c.translate(s.x, gy);
        c.scale(dir, 1);
        c.globalAlpha = 0.9;
        for (let i = 0; i < 3; i++) {
          c.fillStyle = [rgba(col, 0.3), rgba(col, 0.72), col2][i];
          c.beginPath();
          c.arc(-16 * b - i * 4, 0, (36 - i * 8) * b, -1.28, 1.28);
          c.arc(-2 * b - i * 4, 0, (26 - i * 7) * b, 1.06, -1.06, true);
          c.closePath();
          c.fill();
        }
        c.globalAlpha = 0.6;
        c.strokeStyle = col2;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(-14 * b, 0, 32 * b, -1.16, 1.16);
        c.stroke();
        this.glow(8 * b, 0, 34 * b, col + '88');
      } else {
        // 箭矢：拖尾 + 箭杆 + 箭头 + 箭羽。
        const b = s.big ? 1.35 : 1;
        c.translate(s.x, gy);
        c.scale(dir, 1);
        const grad = c.createLinearGradient(-72 * b, 0, 16 * b, 0);
        grad.addColorStop(0, rgba(col, 0));
        grad.addColorStop(0.65, rgba(col, 0.55));
        grad.addColorStop(1, col);
        c.strokeStyle = grad;
        c.lineWidth = 3.4 * b;
        c.beginPath();
        c.moveTo(-70 * b, 0);
        c.lineTo(10 * b, 0);
        c.stroke();
        c.strokeStyle = col2;
        c.lineWidth = 2.2 * b;
        c.beginPath();
        c.moveTo(-22 * b, 0);
        c.lineTo(22 * b, 0);
        c.stroke();
        c.fillStyle = col2;
        c.beginPath();
        c.moveTo(30 * b, 0);
        c.lineTo(17 * b, -5.5 * b);
        c.lineTo(20 * b, 0);
        c.lineTo(17 * b, 5.5 * b);
        c.closePath();
        c.fill();
        c.fillStyle = col;
        c.beginPath();
        c.moveTo(-24 * b, 0);
        c.lineTo(-35 * b, -6 * b);
        c.lineTo(-29 * b, 0);
        c.closePath();
        c.fill();
        c.beginPath();
        c.moveTo(-24 * b, 0);
        c.lineTo(-35 * b, 6 * b);
        c.lineTo(-29 * b, 0);
        c.closePath();
        c.fill();
        this.glow(22 * b, 0, 18 * b, col + '88');
      }
      c.restore();
    }
  }
  drawImpact(c) {
    for (const l of this.lines) {
      const v = l.t / l.life;
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.translate(l.x, l.y);
      c.globalAlpha = Math.max(0, 1 - v) * 0.85;
      c.strokeStyle = l.color;
      for (let i = 0; i < l.count; i++) {
        const a = (i / l.count) * Math.PI * 2 + l.seed + Math.sin(i * 3.7) * 0.2;
        const r0 = 52 + (i % 3) * 26 + v * 34;
        const r1 = r0 + 72 + ((i * 37) % 5) * 32 + v * 130;
        c.lineWidth = 1.2 + ((i * 13) % 3) * 1.2;
        c.beginPath();
        c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 0.78);
        c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1 * 0.78);
        c.stroke();
      }
      c.restore();
    }
    for (const s of this.stars) {
      const v = s.t / s.life;
      const size = s.size * (0.4 + 0.6 * (1 - (1 - v) ** 2));
      c.save();
      c.translate(s.x, s.y);
      c.rotate(s.rot + v * 0.5);
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = Math.max(0, 1 - v * v);
      for (const k of [1, 0]) {
        c.fillStyle = k ? s.color : '#ffffff';
        const r = k ? size * 1.55 : size;
        const w = k ? size * 0.2 : size * 0.13;
        c.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + (k ? Math.PI / 8 : 0);
          const rr = i % 2 ? w : r;
          const px = Math.cos(a) * rr;
          const py = Math.sin(a) * rr * 0.82;
          if (i) c.lineTo(px, py);
          else c.moveTo(px, py);
        }
        c.closePath();
        c.fill();
      }
      c.restore();
    }
  }
  draw(d) {
    const c = this.ctx;
    this.awake = d.awake;
    this.enrage = d.enrage;
    const signal = $('#signal');
    const hazard = d.hazards.find((h) => !h.spent && h.age < h.wait);
    signal.hidden = !hazard;
    if (hazard) {
      let hint;
      if (hazard.speed) hint = hazard.jump > 200 ? '闪避或格挡（跳不过）' : '跳跃、弹反或闪避';
      else if (hazard.jump > 200) hint = '只能闪避（无敌帧）';
      else hint = hazard.jump ? '跳跃或横移' : '横移躲避';
      const text = hazard.name + '　' + hint;
      if (signal.textContent !== text) signal.textContent = text;
    }
    c.clearRect(0, 0, VW, H);
    // 宽景背景随镜头横移（像素模式；3D 模式 #landscape 被隐藏，由 WebGL 绘景负责）
    const land = $('#landscape');
    if (land) land.style.transform = 'translateX(' + ((-this.camX / W) * 100).toFixed(3) + '%)';
    const shake = !lowMotion && this.shake > 0;
    const zoom = lowMotion ? 0 : this.zoom;
    $('#world').style.transform =
      shake || zoom
        ? 'scale(' +
          (1.02 + (shake ? 0.007 : 0) + zoom).toFixed(4) +
          ') translate(' +
          (shake ? rnd(-this.shake, this.shake) : 0) +
          'px,' +
          (shake ? rnd(-this.shake, this.shake) : 0) +
          'px)'
        : '';
    $('#flash').style.opacity = lowMotion ? 0 : this.flash;
    // 屏幕空间：奥义暗场（铺满整个视野）
    this.specialBackdrop(d);
    // —— 世界空间：整体随镜头平移、裁剪到 768×432 视野 ——
    c.save();
    c.beginPath();
    c.rect(0, 0, VW, H);
    c.clip();
    c.translate(-this.camX, 0);
    this.ambience(false);
    for (const h of d.hazards) if (h.age < h.wait) this.scenery.hazard(this, h);
    for (const f of d.units) this.shadow(f);
    for (const g of this.trails) {
      c.save();
      c.globalAlpha = g.t * 2.7;
      c.translate(g.x, FLOOR - g.y);
      c.scale(g.dir * this.sx, this.sy);
      c.drawImage(g.art.frame, -g.art.x, -g.art.y);
      c.restore();
    }
    const [p, e] = d.units;
    if (e.act === 'attack') {
      this.actor(p);
      this.actor(e);
    } else {
      this.actor(e);
      this.actor(p);
    }
    this.drawShots(d);
    for (const h of d.hazards) if (h.age >= h.wait) this.scenery.hazard(this, h);
    this.drawImpact(c);
    this.specialCut();
    for (const r of this.rings) {
      const v = r.t / r.life;
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = Math.max(0, 1 - v) * 0.9;
      c.strokeStyle = r.color;
      c.lineWidth = Math.max(1, r.width * (1 - v));
      c.beginPath();
      c.arc(r.x, r.y, 10 + (r.r1 - 10) * (1 - (1 - v) ** 2), 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }
    for (const b of this.bolts) {
      const v = b.t / b.life;
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = Math.max(0, 1 - v);
      c.strokeStyle = b.color;
      c.lineWidth = 3;
      c.beginPath();
      b.pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
      c.lineWidth = 1;
      c.strokeStyle = '#ffffff';
      c.stroke();
      c.restore();
    }
    for (const q of this.particles) {
      c.globalAlpha = Math.min(1, 7 * q.life);
      if (q.kind === 'shard') {
        c.save();
        c.translate(q.x, q.y);
        c.rotate(q.rot || 0);
        c.fillStyle = q.color;
        c.beginPath();
        c.moveTo(-q.size * 1.5, 0);
        c.lineTo(0, -q.size * 2.7);
        c.lineTo(q.size * 1.5, 0);
        c.lineTo(0, q.size * 1.7);
        c.fill();
        c.restore();
      } else {
        c.strokeStyle = q.color;
        c.lineWidth = q.size;
        c.beginPath();
        c.moveTo(q.x, q.y);
        c.lineTo(q.x - q.vx * 0.039, q.y - q.vy * 0.039);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
    this.ambience(true);
    c.restore();
    this.hud.render(d);
  }
}
