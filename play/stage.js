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
      // v14：架势条按 postureMax 归一化（敌方 140–420，己方 100）；满 ≥84% 高亮，破势/失衡变红。
      // hero 的 .gauge.posture 由 index.html 增加，这里按侧自动读取；敌方无 stamina 时跳过。
      if (posture) {
        const pmax = Math.max(1, f.postureMax || 100);
        const pcur = Math.max(0, Math.min(pmax, f.posture || 0));
        const ppct = (pcur / pmax) * 100;
        const stag = (f.staggered || 0) > 0;
        if (prev.posture !== pcur || prev.postureMax !== pmax || prev.staggered !== stag) {
          posture.style.setProperty('--level', ppct.toFixed(2) + '%');
          posture.setAttribute('aria-valuenow', Math.floor(pcur));
          posture.setAttribute('aria-valuemax', Math.round(pmax));
          posture.classList.toggle('full', ppct >= 84 && !stag);
          posture.classList.toggle('broken', stag);
          posture.classList.toggle('pulse', ppct >= 84 && !stag);
          posture.classList.toggle('hero', !i);
          prev.posture = pcur;
          prev.postureMax = pmax;
          prev.staggered = stag;
        }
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
// ============================================================================
// v12 武器视觉 / 动作 / 特效系统（只改 stage.js）
// 1) 每个角色按 f.weapon 在手中绘制对应武器道具（assets/weapon-props.png，缺图时程序化回退）；
// 2) 每个招式按「攻击 key + 武器形态」映射到不同的挥砍类型（横斩/重劈/上挑/突刺/横扫/回旋/钩拉/
//    飞扇/射击/剑气/重砸/奥义），不再是统一的向下月牙；
// 3) 18 把武器 + 16 个 Boss 共用同一套「招式 → 动作/特效」映射，按武器 id / 家族 / 特性出专属轨迹与粒子；
// 4) 飞行道具（箭/弩矢/飞扇/剑气/焰浪/震波/日轮）按武器画出不同样子。判定逻辑完全不变。
// ============================================================================
const PROP_URL = 'assets/weapon-props.png';
const PROP_W = 192;
const PROP_H = 64;
const PROP_GX = 24; // 握点（道具格内坐标）
const PROP_GY = 32;
const TAU = Math.PI * 2;

// 每把武器在画面上的目标长度（从握点到武器尖端，脚底局部像素；再乘角色体量系数）与握持微调。
const WEAPON_VIEW = {
  katana: { len: 88, da: 0 },
  fan: { len: 80, dx: 2, dy: -2, da: 0, down: 1.02 },
  onimaru: { len: 110 },
  karasu: { len: 66, dy: -1 },
  shimotsuki: { len: 92 },
  raikiri: { len: 94 },
  gokuen: { len: 106 },
  eclipse: { len: 98 },
  meiyaku: { len: 108 },
  eclipseTrue: { len: 112 },
  onibi: { len: 140 },
  rekkigan: { len: 102 },
  shimohane: { len: 112, dy: -2, down: 1.1 },
  yofukuro: { len: 76 },
  suzaku: { len: 100, dy: -1, down: 1.1 },
  ryusei: { len: 144 },
  kyuyu: { len: 108 },
  amaterasu: { len: 104 },
};
// 角色体量系数（武器随角色大小缩放；锚点本身已按各角色原图握点换算）。
const BODY_K = [1, 1.03, 1.06, 1.1, 1.16];

// 每角色 × 9 帧的握点锚点 [x, y, 角度]（相对脚底；x 朝面向为正，y 向上为负；角度 0=向前平指，负=上扬）。
// 由各角色旧持刀姿势的握点/刀尖推导：0 待机 / 1、2 跑(2 跳) / 3 举械 / 4 突刺 / 5 下劈 / 6 格挡 / 7 受击 / 8 倒地。
const GRIP = [
  // ronin 白夜
  [
    [10.3, -57.6, -0.78],
    [-25.4, -62.9, 2.83],
    [-20.6, -64.3, 2.87],
    [12.9, -113.1, -3.13],
    [55.2, -72.7, -0.07],
    [-11.9, -25, 0.2],
    [10.3, -74.6, -1.6],
    [-16.7, -59.6, 2.38],
    [59.9, -72.3, 1.57],
  ],
  // oni 赤鬼系
  [
    [4.8, -60, -0.63],
    [-30.2, -73.1, 2.92],
    [-21.9, -58.3, 2.96],
    [14.9, -126.1, 3.0],
    [65.7, -78, 0.01],
    [10.9, -28.9, 0.23],
    [14, -81.5, -1.59],
    [-21, -68.3, 2.39],
    [42.9, -84.5, 1.57],
  ],
  // raven 影鸦系
  [
    [-1.3, -65.6, -0.62],
    [-32.8, -68.7, 2.72],
    [-29.6, -65.6, 2.76],
    [8.1, -131.6, 3.11],
    [72.7, -82.6, 0.05],
    [2.2, -39.5, 0.31],
    [10.3, -83.5, -1.57],
    [-26.5, -68.7, 2.34],
    [48.9, -66, 1.57],
  ],
  // fox 霜牙/夜叉系
  [
    [29.6, -73.1, -0.8],
    [-17.2, -77, 2.76],
    [-22, -72.2, 2.76],
    [6.7, -148.2, 3.03],
    [84.1, -90.8, 0],
    [-6.2, -42.1, 0.31],
    [16.7, -92.5, -1.56],
    [-37.3, -73.6, 0.83],
    [48.8, -75, 1.57],
  ],
  // emperor 蚀日/铜雀/星陨系
  [
    [22.9, -74.6, -0.65],
    [-52.8, -73, 2.84],
    [-46.9, -67.7, 2.97],
    [-2.7, -146, 3.04],
    [91.1, -88.5, -0.12],
    [6.4, -24.5, 0.16],
    [17.1, -89.5, -1.57],
    [-29.3, -82.6, 0.81],
    [54.4, -82.1, 1.57],
  ],
];

const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - (1 - clamp(t, 0, 1)) ** 2;
const easeIn = (t) => clamp(t, 0, 1) ** 2;
const easeInOut = (t) => {
  t = clamp(t, 0, 1);
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
};

// —— 招式 → 挥砍类型 ——（同一 key 在不同武器形态下可以是不同动作）
// 可用类型：slash 横/斜斩、overhead 重劈、smash 重砸、uppercut 上挑、thrust 突刺、sweep 横扫、
// twin* 双持连斩、hook* 钩镰、fan* 飞扇、shoot* 射击、wave 剑气/波、spin* 回旋、ult* 奥义、grab 擒拿、dive 下劈。
function moveOf(f, a) {
  const w = WEAPONS[f.weapon] || WEAPONS.katana;
  const k = f.attack;
  const fam = w.family;
  const twin = fam === 'twin';
  const pole = fam === 'polearm';
  const scy = fam === 'scythe';
  const heavy = fam === 'heavy';
  const ranged = fam === 'ranged';
  // 奥义
  if (k === 'moon') return { kind: 'ultslash', moon: true };
  if (k === 'gale') return { kind: 'fanult' };
  if (k === 'pierce') return { kind: 'thrustult' };
  if (k === 'quake') return { kind: 'smashult' };
  if (k === 'reap') return { kind: 'spinult' };
  if (k === 'volley') return { kind: 'shootult' };
  if (k === 'solar' || k === 'judgment') return { kind: 'solarult' };
  if (k === 'inferno') return { kind: 'smashult', fire: true };
  if (k === 'tempest') return { kind: 'spinult' };
  if (k === 'glacier') return scy ? { kind: 'spinult', ice: true } : { kind: 'ultslash', ice: true };
  if (k === 'grab') return { kind: 'grab' };
  if (k === 'dive') return { kind: 'dive' };
  // —— v14：快慢刀 / 新动作键（斜斩、回身斩、蹲斩、跳斩、闪身斩）——
  const slowKey = ['slowCut', 'slowChop', 'slowStab', 'slowDiag', 'slowBack'].includes(k);
  const fastKey = ['fastCut', 'fastStab', 'fastDiag', 'fastBack', 'fastCrouch'].includes(k);
  // 敌人用弓/弩时：近战键全部表现成「射击」——保持近战判定位置，但画面是弓弦/弩机/箭形轨迹。
  // v14：快刀 = 快射（快横斩/快蹲斩双箭），慢刀 = 蓄力重射（大箭 + 蓄力环），仍不画大弯刀。
  if (ranged && f.id) {
    if (slowKey) return { kind: 'shootbig', slow: true };
    if (fastKey) return { kind: 'shoot', multi: k === 'fastCut' || k === 'fastCrouch' ? 2 : 1, fast: true };
    if (k === 'heavy' || k === 'breaker') return { kind: 'shootbig' };
    if (k === 'sweep') return { kind: 'shoot', multi: 3 };
    return { kind: 'shoot', multi: 1 };
  }
  // 新动作（player & boss 共用；快/慢变体映射到对应基础动作并带 fast/slow 标志）
  if (k === 'diag') return { kind: 'diag' };
  if (k === 'fastDiag') return { kind: 'diag', fast: true };
  if (k === 'slowDiag') return { kind: 'diag', heavy: true, slow: true };
  if (k === 'back') return { kind: 'backhand' };
  if (k === 'fastBack') return { kind: 'backhand', fast: true };
  if (k === 'slowBack') return { kind: 'backhand', heavy: true, slow: true };
  if (k === 'crouch') return { kind: 'crouch' };
  if (k === 'fastCrouch') return { kind: 'crouch', fast: true };
  if (k === 'jumpcut') return { kind: 'jumpcut' };
  if (k === 'blinkcut' || k === 'blinkCut') return { kind: 'blinkcut' };
  if (k === 'fastCut') return { kind: 'slash', fast: true };
  if (k === 'fastStab') return { kind: 'thrust', fast: true };
  if (k === 'slowCut') return { kind: 'slash', heavy: true, slow: true };
  if (k === 'slowChop') return { kind: 'overhead', heavy: true, slow: true };
  if (k === 'slowStab') return { kind: 'thrust', slow: true, long: pole };
  if (k === 'shotA' || k === 'shotB' || k === 'shotC') return { kind: 'shoot', real: true };
  if (k === 'fanslash' || k === 'fanflick') return { kind: 'fan' };
  if (k === 'fanthrow') return { kind: 'fanthrow' };
  if (k === 'beam' || k === 'frostwave' || k === 'infernowave') return { kind: 'wave', key: k };
  if (k === 'tslash') return twin ? { kind: 'twin' } : { kind: 'slash', fast: true };
  if (k === 'tstab') return twin ? { kind: 'twinthrust' } : { kind: 'thrust' };
  if (k === 'tsweep') return twin ? { kind: 'twinsweep' } : { kind: 'slash' };
  if (k === 'scut') return twin ? { kind: 'twinhook' } : { kind: 'hook', pull: true };
  if (k === 'ssweep') return twin ? { kind: 'twinsweep', pull: true } : scy ? { kind: 'hooksweep', pull: true } : { kind: 'sweep' };
  if (k === 'cut') return { kind: 'slash' };
  // 重武器连段：hcut 重横斩 → hchop 重劈 → hslam 崩地（避免三连全是下劈）。
  if (k === 'hcut') return { kind: 'slash', heavy: true, wide: true };
  if (k === 'chop') return { kind: 'overhead' };
  if (k === 'hchop') return { kind: 'overhead', heavy: true };
  // hslam 是多数重武器连段的收尾；kyuyu 的「崩地→崩地」用最终段强化（双震环+更大弧）。
  if (k === 'hslam') return { kind: 'smash', final: !f.chain };
  if (k === 'cleave') return { kind: 'sweep', wide: true };
  if (k === 'rise') return { kind: 'uppercut', heavy, twin };
  if (k === 'thrust' || k === 'stab' || k === 'lunge' || k === 'pthrust' || k === 'pthrust2' || k === 'blink') return { kind: 'thrust', long: pole || k === 'pthrust2', blink: k === 'blink' };
  if (k === 'execute') return { kind: 'thrust', execute: true };
  if (k === 'counter' || k === 'riposte') return { kind: 'slash', counter: true };
  if (k === 'heavy' || k === 'breaker') {
    if (twin) return { kind: 'twin', big: true };
    if (scy) return { kind: 'hooksweep', big: true };
    if (pole) return { kind: 'smash', heavy: true };
    return { kind: 'overhead', heavy: true, guard: k === 'breaker' };
  }
  if (k === 'sweep' || k === 'psweep') {
    if (pole) return { kind: 'sweep', long: true };
    if (heavy) return { kind: 'sweep', heavy: true };
    return { kind: 'slash' };
  }
  if (k === 'charge' || k === 'chargeMax') return { kind: 'overhead', heavy: true, charge: k === 'chargeMax' };
  return { kind: 'slash' };
}

// 动作进行到 live 段时换用的身体帧（只影响画面；不改 atlas / 判定）。
// v13：只有重劈/重砸/终焉大斩/下劈举刀过头（3），其余持械戒备（6）。
// v14：diag/backhand/blinkcut→4，crouch→5（蹲），jumpcut 起跳举刀→空中劈地（3→5）；
//      慢刀在 windup 举刀蓄力（frame 3）强化读招；快刀保持短促不举刀；既有横斩低平/重劈竖弧等不回归。
function visualPose(f) {
  const base = pose(f);
  const a = attacks[f.attack];
  if (!a || f.act !== 'attack') return base;
  const mv = moveOf(f, a);
  const k = mv.kind;
  if (k === 'shoot' || k === 'shootbig' || k === 'shootult') return 4; // 弓/弩：全程平举瞄准
  const slow = !!a.slow;
  if (f.age < a.wind) {
    if (k === 'crouch') return 5; // 蹲斩：起手就压低身体
    const raiseWind =
      k === 'overhead' ||
      k === 'smash' ||
      k === 'smashult' ||
      k === 'solarult' ||
      k === 'ultslash' ||
      k === 'dive' ||
      k === 'jumpcut' ||
      (slow && (k === 'slash' || k === 'diag' || k === 'backhand'));
    return raiseWind ? 3 : 6;
  }
  if (f.age > a.wind + a.live + 0.055) return base;
  if (
    k === 'slash' ||
    k === 'twin' ||
    k === 'hook' ||
    k === 'twinhook' ||
    k === 'spin' ||
    k === 'spinult' ||
    k === 'thrust' ||
    k === 'twinthrust' ||
    k === 'thrustult' ||
    k === 'fan' ||
    k === 'fanthrow' ||
    k === 'fanult' ||
    k === 'diag' ||
    k === 'backhand' ||
    k === 'blinkcut'
  )
    return 4;
  if (k === 'wave') return f.attack === 'infernowave' ? 5 : 4;
  // 横扫/旋扫：前探身位 + 压低武器低平扫过（不再蹲成下劈）
  if (k === 'sweep' || k === 'twinsweep' || k === 'hooksweep') return 4;
  if (k === 'crouch' || k === 'jumpcut') return 5;
  return base;
}

// —— 小工具：调色 / 粒子 / 弧线 ——
function wxTone(w, key) {
  if (key === 'frost') return ['#d8fbff', '#7fe6ff', '#ffffff'];
  if (key === 'lightning') return ['#e8d4ff', '#b47bff', '#ffffff'];
  if (key === 'fire') return ['#ffd27a', '#ff6a2a', '#fff3c8'];
  if (key === 'void') return ['#b58bff', '#7a3bd0', '#fff0b8'];
  if (key === 'ghost') return ['#b8fff4', '#7fffe0', '#ffffff'];
  if (key === 'rock') return ['#ffe0b0', '#c98b5a', '#fff4d6'];
  if (key === 'sun') return ['#fff6c8', '#ffd25a', '#ffae37'];
  if (key === 'feather') return ['#ffd7d7', '#ff5a6e', '#ffffff'];
  if (key === 'chain') return ['#ffe9c2', '#ffb15c', '#fff6e0'];
  if (key === 'star') return ['#f2e8ff', '#c39bff', '#ffffff'];
  return [(w && w.color) || '#8ee8ff', (w && w.color) || '#8ee8ff', (w && w.color2) || '#ffffff'];
}

function fxGlow(c, x, y, r, color, a = 1) {
  if (r <= 0) return;
  c.save();
  c.globalAlpha = a;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}
function fxSpark(c, x, y, r, color) {
  if (r <= 0) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x + r * 0.14, y - r * 0.14, x + r, y);
  c.quadraticCurveTo(x + r * 0.14, y + r * 0.14, x, y + r);
  c.quadraticCurveTo(x - r * 0.14, y + r * 0.14, x - r, y);
  c.quadraticCurveTo(x - r * 0.14, y - r * 0.14, x, y - r);
  c.fill();
  c.restore();
}
function fxLine(c, x1, y1, x2, y2, color, lw, alpha = 1) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha;
  c.strokeStyle = color;
  c.lineWidth = lw;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
  c.restore();
}
function fxZig(c, x1, y1, x2, y2, color, lw = 2, amp = 9, seed = 1, n = 6) {
  const dx = x2 - x1,
    dy = y2 - y1,
    len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len,
    ny = dx / len;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineJoin = 'round';
  c.lineCap = 'round';
  for (const [col, w] of [
    [color, lw],
    ['#ffffff', lw * 0.42],
  ]) {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x1, y1);
    for (let i = 1; i < n; i++) {
      const v = i / n;
      const off = Math.sin(seed * 5.7 + i * 2.3) * amp * Math.sin(v * Math.PI);
      c.lineTo(x1 + dx * v + nx * off, y1 + dy * v + ny * off);
    }
    c.lineTo(x2, y2);
    c.stroke();
  }
  c.restore();
}
function fxDiamond(c, x, y, r, color, rot = 0, alpha = 1) {
  c.save();
  c.globalAlpha = alpha;
  c.translate(x, y);
  c.rotate(rot);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, -r * 1.5);
  c.lineTo(r * 0.62, 0);
  c.lineTo(0, r * 1.5);
  c.lineTo(-r * 0.62, 0);
  c.closePath();
  c.fill();
  c.restore();
}
function fxFeather(c, x, y, len, rot, color, alpha = 1) {
  c.save();
  c.globalAlpha = alpha;
  c.translate(x, y);
  c.rotate(rot);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(-len * 0.5, 0);
  c.quadraticCurveTo(0, -len * 0.36, len * 0.5, 0);
  c.quadraticCurveTo(0, len * 0.24, -len * 0.5, 0);
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.45)';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(-len * 0.45, 0);
  c.lineTo(len * 0.45, 0);
  c.stroke();
  c.restore();
}
function fxRingLocal(c, x, y, rx, ry, color, lw = 3, alpha = 1) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha;
  c.strokeStyle = color;
  c.lineWidth = lw;
  c.beginPath();
  c.ellipse(x, y, Math.max(1, rx), Math.max(1, ry), 0, 0, TAU);
  c.stroke();
  c.restore();
}
function fxSunRays(c, x, y, r, n, color, alpha = 0.9, rot = 0) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha;
  c.strokeStyle = color;
  c.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU;
    const r0 = r * 0.42,
      r1 = r * (i % 2 ? 0.95 : 1.25);
    c.lineWidth = i % 2 ? 2 : 3.4;
    c.beginPath();
    c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0 * 0.92);
    c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1 * 0.92);
    c.stroke();
  }
  c.restore();
}
function fxMist(c, x, y, r, color, alpha = 0.6) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.beginPath();
  c.ellipse(x, y, r, r * 0.55, 0, 0, TAU);
  c.fill();
  c.restore();
}

// —— 通用月牙弧：a0→a1 为挥砍方向（-π/2 上、0 前、+π/2 下、π 后）；p 为 live 进度 ——
function fxArc(c, o) {
  const {
    cx = 0,
    cy = -64,
    r = 150,
    hh = 50,
    a0 = -1.2,
    a1 = 0.8,
    thick = 44,
    tilt = 0,
    pal = ['#ffffff', '#ffffff', '#ffffff'],
    p = 1,
    alpha = 1,
    grow = 3.0,
    tail = 0.22,
    sharp = 1,
  } = o;
  const span = a1 - a0;
  const head = a0 + span * clamp(p * grow, 0, 1);
  const tailA = a0 + span * clamp((p - tail) / (1 - tail), 0, 1);
  if (Math.abs(head - tailA) < 0.025) return { head, hx: cx + Math.cos(head) * r, hy: cy + hh * Math.sin(head), pts: [] };
  const diff = head - tailA;
  const N = 26;
  c.save();
  c.translate(cx, cy);
  c.rotate(tilt);
  c.globalCompositeOperation = 'lighter';
  const A = clamp(2.4 * (1 - p), 0, 1) * alpha;
  c.globalAlpha = A;
  for (let j = 0; j < 3; j++) {
    c.fillStyle = pal[j];
    c.beginPath();
    for (let i = 0; i <= N; i++) {
      const v = i / N,
        th = tailA + diff * v;
      c.lineTo(Math.round(Math.cos(th) * r), Math.round(hh * Math.sin(th)));
    }
    const T = [thick, thick * 0.46, thick * 0.15][j];
    for (let i = N; i >= 0; i--) {
      const v = i / N,
        th = tailA + diff * v;
      const th2 = T * Math.pow(Math.sin(v * Math.PI), 0.85) * Math.min(1, Math.abs(diff) * 0.8) * sharp;
      c.lineTo(Math.round(Math.cos(th) * (r - th2)), Math.round((hh - th2 * 0.72) * Math.sin(th)));
    }
    c.closePath();
    c.fill();
  }
  // 刃口高光
  c.strokeStyle = pal[2];
  c.lineWidth = 2.4;
  c.globalAlpha = A * 0.92;
  c.beginPath();
  for (let i = 0; i <= N; i++) {
    const v = i / N,
      th = tailA + diff * v;
    const rr = r - 1.5;
    if (i) c.lineTo(Math.cos(th) * rr, hh * Math.sin(th) * 0.975);
    else c.moveTo(Math.cos(th) * rr, hh * Math.sin(th) * 0.975);
  }
  c.stroke();
  c.restore();
  // 轨迹采样点（供武器特效挂点）
  const pts = [];
  const ct = Math.cos(tilt),
    st = Math.sin(tilt);
  for (let i = 0; i <= 8; i++) {
    const v = i / 8,
      th = tailA + diff * v;
    const dx = Math.cos(th) * r * 0.9,
      dy = hh * Math.sin(th) * 0.9;
    pts.push([cx + ct * dx - st * dy, cy + st * dx + ct * dy]);
  }
  // 注意：刀尖点要应用与弧线相同的倾角，否则闪光会落到地面附近。
  const hdx = Math.cos(head) * r * 0.93,
    hdy = hh * Math.sin(head) * 0.93;
  return {
    head,
    tail: tailA,
    pts,
    hx: cx + ct * hdx - st * hdy,
    hy: cy + st * hdx + ct * hdy,
  };
}

// 地面落点冲击：尘环 + 冲击环 + 裂纹（重劈/重砸用）。
function fxGround(c, x, p, w, o = {}) {
  if (p < 0.42) return;
  const big = o.big || 1;
  const q = clamp((p - 0.42) / 0.58, 0, 1);
  const c1 = w.color || '#ffd27a',
    c2 = w.color2 || '#ffffff';
  const heavy = w.family === 'heavy' || w.family === 'polearm';
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = clamp(1.25 - q, 0, 1);
  const rx = 26 + (heavy ? 112 : 82) * q * big,
    ry = 5 + (heavy ? 16 : 11) * q;
  c.strokeStyle = c1;
  c.lineWidth = (heavy ? 5 : 3.5) * (1 - q * 0.6);
  c.beginPath();
  c.ellipse(x, 0, rx, ry, 0, 0, TAU);
  c.stroke();
  c.strokeStyle = c2;
  c.lineWidth = 1.8;
  c.beginPath();
  c.ellipse(x, 0, rx * 0.64, ry * 0.64, 0, 0, TAU);
  c.stroke();
  // 裂纹
  c.strokeStyle = c1;
  c.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const dx = (i - 2) * 22 * big;
    c.lineWidth = 2.2 - (i % 2) * 0.8;
    c.beginPath();
    c.moveTo(x + dx * 0.25, -1);
    c.lineTo(x + dx * 0.8, -4 - (i % 3) * 2.5);
    c.lineTo(x + dx * 1.35, -2 - (i % 2) * 4);
    c.stroke();
  }
  c.restore();
  // 尘土 / 碎屑
  for (let i = 0; i < 7; i++) {
    const v = i / 6;
    const dx = x + (v - 0.5) * (heavy ? 150 : 110) * big * (0.4 + q * 0.8);
    const dy = -4 - Math.abs(Math.sin(i * 2.3 + 0.7)) * (16 + 18 * q) * (heavy ? 1.25 : 1);
    const rr = 4 + (i % 3) * 2.4 + q * 5;
    c.save();
    c.globalAlpha = clamp(0.5 - q * 0.35, 0, 1) * 0.9;
    c.fillStyle = i % 2 ? '#c9a27a' : '#8a6a4a';
    c.beginPath();
    c.arc(dx, dy, rr, 0, TAU);
    c.fill();
    c.restore();
  }
}

// 通用：弧线轨迹上的武器风格粒子（按武器 id 区分：干净银弧/冰晶/电弧/火焰/虚空/鬼火/星屑/金环…）。
// pts 为轨迹采样点（从尾到头），head 为当前刀尖位置；调用方已处于「角色局部坐标」。
function fxAccent(c, w, o) {
  const { kind = 'arc', pts = [], head = [0, -60], p = 1, arc = null, big = 1 } = o;
  const id = w.id;
  const c1 = w.color || '#8ee8ff',
    c2 = w.color2 || '#ffffff';
  const fade = clamp(2.6 * (1 - p), 0, 1);
  const pick = (i) => pts[Math.min(pts.length - 1, Math.max(0, i))] || head;
  // 通用刀尖闪光
  if (head) {
    fxGlow(c, head[0], head[1], 26 + 18 * (1 - p), c1 + 'cc');
    fxSpark(c, head[0], head[1], (10 + 9 * (1 - p)) * Math.min(1.6, big), c2);
  }
  // 低动态模式：只保留主弧与刀尖闪光，跳过武器专属粒子（不报错、少闪烁）。
  if (lowMotion) return;
  const n = pts.length;
  if (id === 'katana') {
    // 干净银弧：细白刃线 + 少量速度线
    for (let i = 0; i < 3; i++) {
      const [x, y] = pick(1 + i * 2);
      fxLine(c, x - 34, y + 6, x + 12, y - 3, c2, 1.6, 0.55 * fade);
    }
  } else if (id === 'shimotsuki' || w.trait === 'frost') {
    for (let i = 0; i < 6; i++) {
      const [x, y] = pick(1 + i);
      fxDiamond(c, x + Math.sin(i * 4.1) * 14, y + Math.cos(i * 2.7) * 12, 3 + (i % 3), i % 2 ? '#eaffff' : '#8feaff', i * 0.7 + p * 2, 0.85 * fade);
    }
    for (let i = 0; i < 5; i++) {
      const [x, y] = pick(i + 2);
      c.save();
      c.globalAlpha = 0.75 * fade;
      c.fillStyle = '#ffffff';
      c.fillRect(x + Math.sin(i * 3.3) * 22, y + Math.cos(i * 1.7) * 16, 2, 2);
      c.restore();
    }
    fxMist(c, head[0], head[1], 46, '#9fefff66', 0.5 * fade);
  } else if (id === 'raikiri' || w.trait === 'lightning') {
    for (let i = 0; i < 3; i++) {
      const [x, y] = pick(2 + i * 2);
      fxZig(c, head[0], head[1], x, y, i ? '#b47bff' : '#f0e2ff', 2.4 - i * 0.4, 10, i + 2, 6);
    }
    for (let i = 0; i < 4; i++) {
      const [x, y] = pick(i + 3);
      fxSpark(c, x + Math.sin(i * 5) * 10, y + Math.cos(i * 4) * 9, 5 + (i % 2) * 3, i % 2 ? '#ffffff' : '#d9b8ff');
    }
  } else if (id === 'gokuen' || id === 'onimaru' || (w.trait === 'heavy' && id !== 'kyuyu' && id !== 'rekkigan')) {
    // 火焰重劈 / 厚红金
    for (let i = 0; i < 6; i++) {
      const [x, y] = pick(1 + i);
      const fl = 10 + (i % 3) * 6;
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.8 * fade;
      c.fillStyle = i % 2 ? '#ffb347' : '#ff6a2a';
      c.beginPath();
      c.moveTo(x - fl * 0.5, y + 4);
      c.quadraticCurveTo(x + 2, y - fl * 1.4, x + fl * 0.7, y - fl * 0.2);
      c.quadraticCurveTo(x + 2, y + 2, x - fl * 0.5, y + 4);
      c.fill();
      c.restore();
    }
    for (let i = 0; i < 5; i++) {
      const [x, y] = pick(i + 2);
      c.save();
      c.globalAlpha = 0.75 * fade;
      c.fillStyle = '#ffe08a';
      c.fillRect(x + Math.sin(i * 7) * 24, y - 10 - (i % 3) * 8, 2, 2);
      c.restore();
    }
    if (id === 'onimaru') {
      fxRingLocal(c, head[0] * 0.55, head[1] * 0.55 - 8, 26 + 26 * (1 - p), 18 + 16 * (1 - p), c2, 2.4, 0.5 * fade);
    }
  } else if (id === 'eclipse' || id === 'eclipseTrue') {
    // 蚀日：暗紫虚空 + 金弧；真·蚀日：黑金双层弧 + 蚀日环
    const gold = id === 'eclipseTrue' ? '#ffe08a' : '#ffd98a';
    if (arc && kind !== 'thrust' && kind !== 'line') {
      const dark = { ...arc, r: (arc.r || 150) * 0.82, hh: (arc.hh || 50) * 0.82, thick: (arc.thick || 44) * 0.7, pal: ['rgba(120,66,220,0.35)', 'rgba(150,90,255,0.6)', '#e6ccff'], p: clamp(p + 0.06, 0, 1), tilt: (arc.tilt || 0) - 0.12 };
      fxArc(c, dark);
    }
    for (let i = 0; i < 6; i++) {
      const [x, y] = pick(1 + i);
      fxDiamond(c, x + Math.sin(i * 3.1) * 16, y + Math.cos(i * 2.3) * 14, 2.6 + (i % 2), i % 2 ? '#c9a3ff' : '#ffd27a', i + p * 3, 0.8 * fade);
    }
    if (id === 'eclipseTrue') {
      fxRingLocal(c, head[0] * 0.75, head[1] * 0.62, 18 + 22 * (1 - p), 18 + 22 * (1 - p), gold, 3, 0.75 * fade);
      fxRingLocal(c, head[0] * 0.75, head[1] * 0.62, 10 + 12 * (1 - p), 10 + 12 * (1 - p), '#9a6cff', 2, 0.7 * fade);
      fxSunRays(c, head[0] * 0.75, head[1] * 0.62, 26 + 16 * (1 - p), 8, gold, 0.6 * fade, p * 2);
    } else {
      fxRingLocal(c, head[0] * 0.8, head[1] * 0.66, 14 + 16 * (1 - p), 14 + 16 * (1 - p), '#ffd98a', 2.4, 0.6 * fade);
    }
  } else if (id === 'amaterasu' || w.trait === 'sun') {
    fxSunRays(c, head[0] * 0.8, head[1] * 0.75, 30 + 22 * (1 - p), 10, '#ffe27a', 0.75 * fade, p * 2.4);
    fxRingLocal(c, head[0] * 0.8, head[1] * 0.75, 18 + 20 * (1 - p), 18 + 20 * (1 - p), '#fff6c8', 2.6, 0.7 * fade);
    for (let i = 0; i < 5; i++) {
      const [x, y] = pick(1 + i);
      fxSpark(c, x, y, 6 + (i % 2) * 4, '#fff3c0');
    }
  } else if (id === 'meiyaku') {
    for (let i = 0; i < 5; i++) {
      const [x, y] = pick(1 + i);
      fxGlow(c, x, y, 16, '#ffb15c99', 0.7 * fade);
    }
  } else if (id === 'onibi') {
    for (let i = 0; i < 6; i++) {
      const [x, y] = pick(1 + i);
      const r = 12 + (i % 3) * 5;
      fxGlow(c, x, y - 4, r * 2, '#7fffe088', 0.8 * fade);
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.85 * fade;
      c.fillStyle = i % 2 ? '#d6fff8' : '#7fffe0';
      c.beginPath();
      c.moveTo(x - r * 0.4, y + 2);
      c.quadraticCurveTo(x, y - r * 1.3, x + r * 0.45, y + 2);
      c.quadraticCurveTo(x, y, x - r * 0.4, y + 2);
      c.fill();
      c.restore();
    }
  } else if (id === 'rekkigan') {
    for (let i = 0; i < 6; i++) {
      const [x, y] = pick(1 + i);
      fxDiamond(c, x + Math.sin(i * 4.4) * 18, y + Math.cos(i * 2.1) * 14, 3 + (i % 3) * 1.4, i % 2 ? '#ffe0b0' : '#c98b5a', i * 0.8 + p * 2, 0.9 * fade);
    }
    for (let i = 0; i < 5; i++) {
      const [x, y] = pick(i + 3);
      c.save();
      c.globalAlpha = 0.55 * fade;
      c.fillStyle = '#c9a27a';
      c.fillRect(x + (i - 2) * 14, y + 10 + (i % 3) * 8, 3, 3);
      c.restore();
    }
  } else if (id === 'kyuyu') {
    // 战锤：震波 + 碎岩
    fxRingLocal(c, head[0] * 0.7, head[1] * 0.75, 30 + 34 * (1 - p), 20 + 22 * (1 - p), '#9fffe8', 3, 0.65 * fade);
    for (let i = 0; i < 6; i++) {
      const [x, y] = pick(1 + i);
      fxDiamond(c, x + Math.sin(i * 5.1) * 20, y + Math.cos(i * 2.9) * 16, 3 + (i % 3) * 1.6, i % 2 ? '#c9fff2' : '#5fd6bb', i + p * 2, 0.85 * fade);
    }
  } else if (id === 'ryusei') {
    for (let i = 0; i < 7; i++) {
      const [x, y] = pick(1 + i);
      fxSpark(c, x + Math.sin(i * 3.7) * 16, y + Math.cos(i * 2.3) * 12, 5 + (i % 3) * 3, i % 2 ? '#f2e8ff' : '#c39bff');
    }
    fxGlow(c, head[0], head[1], 40, '#c39bffaa', 0.7 * fade);
  } else if (id === 'karasu') {
    for (let i = 0; i < 5; i++) {
      const [x, y] = pick(1 + i);
      fxFeather(c, x + Math.sin(i * 4.3) * 18, y + Math.cos(i * 2.6) * 14, 14 + (i % 2) * 4, i * 0.9 + p * 2.4, i % 2 ? '#0e1b14' : '#53ffba', 0.85 * fade);
    }
  } else if (id === 'yofukuro') {
    for (let i = 0; i < 5; i++) {
      const [x, y] = pick(1 + i);
      fxFeather(c, x + Math.sin(i * 4.3) * 18, y + Math.cos(i * 2.6) * 14, 15 + (i % 2) * 5, i * 0.9 + p * 2.4, i % 2 ? '#2a0a12' : '#ff8a98', 0.85 * fade);
    }
  } else if (id === 'suzaku') {
    for (let i = 0; i < 4; i++) {
      const [x, y] = pick(1 + i);
      fxRingLocal(c, x, y, 8 + (i % 2) * 4, 8 + (i % 2) * 4, '#a8ffe0', 2, 0.7 * fade);
    }
  } else if (id === 'fan') {
    for (let i = 0; i < 5; i++) {
      const [x, y] = pick(1 + i);
      fxFeather(c, x + Math.sin(i * 3.9) * 18, y + Math.cos(i * 2.2) * 12, 12 + (i % 2) * 4, i * 0.8 + p * 3, i % 2 ? '#fff3c8' : '#ffd76c', 0.85 * fade);
    }
  } else {
    // 兜底：少量速度线 + 火星
    for (let i = 0; i < 4; i++) {
      const [x, y] = pick(1 + i);
      fxSpark(c, x, y, 4 + (i % 2) * 3, c2);
    }
  }
}

// —— 程序化回退武器道具（assets/weapon-props.png 未到位/解码失败时使用；18 把造型各异，握点 (24,32)）——
function propWhite(cv) {
  const w = document.createElement('canvas');
  w.width = cv.width;
  w.height = cv.height;
  const s = w.getContext('2d');
  s.drawImage(cv, 0, 0);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = '#fff3d7';
  s.fillRect(0, 0, w.width, w.height);
  return w;
}
function fallbackProp(id, w) {
  const cv = document.createElement('canvas');
  cv.width = PROP_W;
  cv.height = PROP_H;
  const c = cv.getContext('2d');
  const L = WEAPON_VIEW[id] ? WEAPON_VIEW[id].len : 90;
  const c1 = w.color || '#8ee8ff',
    c2 = w.color2 || '#ffffff';
  const OUT = '#160f1c';
  const GOLD = '#e8b955',
    GOLD_D = '#99661f',
    STEEL = '#e9eef6',
    STEEL_D = '#8d99ad',
    WOOD = '#3a2723',
    DARK = '#241a2c';
  const rect = (x, y, ww, hh, col) => {
    c.fillStyle = col;
    c.fillRect(x, y, ww, hh);
  };
  const poly = (pts, fill, stroke = OUT, lw = 2.6) => {
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = lw;
      c.lineJoin = 'round';
      c.stroke();
    }
  };
  const line = (pts, col, lw = 2, alpha = 1) => {
    c.save();
    c.globalAlpha = alpha;
    c.strokeStyle = col;
    c.lineWidth = lw;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
    c.restore();
  };
  const grad = (x0, y0, x1, y1, a, b, d) => {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, a);
    if (d) g.addColorStop(0.5, d);
    g.addColorStop(1, b);
    return g;
  };
  const glow = (x, y, r, col) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  const hilt = (x0, x1, col = DARK, wrap = GOLD) => {
    rect(x0, 29, x1 - x0, 7, col);
    rect(x0, 29, x1 - x0, 2, 'rgba(255,255,255,0.16)');
    for (let x = x0 + 4; x < x1 - 2; x += 8) rect(x, 30, 3, 5, wrap);
    c.strokeStyle = OUT;
    c.lineWidth = 1.6;
    c.strokeRect(x0, 29, x1 - x0, 7);
  };
  const guard = (x, ry = 10, col = GOLD) => {
    rect(x - 2, 32 - ry, 5, ry * 2, col);
    rect(x - 1, 32 - ry, 2, ry * 2, '#fff2c0');
    c.strokeStyle = OUT;
    c.lineWidth = 1.4;
    c.strokeRect(x - 2, 32 - ry, 5, ry * 2);
  };
  // 通用银刃（可加弧度/颜色）
  const blade = (x0, x1, curve, top, col1, col2, edge = '#ffffff') => {
    const hw = top;
    const pts = [
      [x0, 32 - hw * 0.45],
      [x0 + (x1 - x0) * 0.55, 32 - hw * 0.45 - curve * 0.5],
      [x1, 32 - hw * 0.45 - curve],
      [x1, 32 - hw * 0.05 - curve],
      [x0 + (x1 - x0) * 0.55, 32 + hw * 0.55 - curve * 0.5],
      [x0, 32 + hw * 0.55],
    ];
    poly(pts, grad(x0, 32 - hw, x1, 32, col1, col2, col2), OUT, 2.4);
    line(
      [
        [x0 + 3, 32 - hw * 0.38],
        [x0 + (x1 - x0) * 0.55, 32 - hw * 0.38 - curve * 0.5],
        [x1 - 2, 32 - hw * 0.4 - curve],
      ],
      edge,
      1.6,
      0.9,
    );
  };

  if (id === 'katana') {
    hilt(2, 28, '#1c2438', '#3fa9b8');
    guard(29, 9);
    blade(32, 24 + L, 11, 8, '#f4f8ff', '#b9c9dd', '#ffffff');
    c.fillStyle = '#7fe6f7';
    c.fillRect(32, 26, 3, 2);
  } else if (id === 'fan') {
    // 折扇：握点在手，扇面朝前展开
    rect(0, 30, 34, 5, '#5a1b28');
    rect(0, 30, 34, 1, '#ffe7a8');
    rect(22, 29, 5, 7, GOLD);
    const R = L + 6;
    for (let j = 0; j < 3; j++) {
      const a = 0.86 - j * 0.08;
      c.beginPath();
      c.moveTo(30, 32);
      c.arc(30, 32, R - j * 7, -a, a);
      c.closePath();
      c.fillStyle = ['#b3402f', '#f3d27a', '#fff4d0'][j];
      c.fill();
    }
    for (let i = -4; i <= 4; i++) {
      const a = (i / 4) * 0.82;
      line(
        [
          [30, 32],
          [30 + Math.cos(a) * R, 32 + Math.sin(a) * R],
        ],
        i % 2 ? '#7a2a1e' : GOLD_D,
        1.4,
        0.85,
      );
    }
    c.beginPath();
    c.arc(30, 32, R, -0.86, 0.86);
    c.strokeStyle = '#7a2a1e';
    c.lineWidth = 2.4;
    c.stroke();
    c.beginPath();
    c.arc(30, 32, 4.5, 0, TAU);
    c.fillStyle = GOLD;
    c.fill();
  } else if (id === 'onimaru') {
    hilt(0, 34, '#3a1418', '#e8b955');
    guard(35, 13);
    // 大太刀：厚、宽、红金
    poly(
      [
        [38, 23],
        [38 + L * 0.55, 12],
        [38 + L, 4],
        [38 + L + 2, 15],
        [38 + L * 0.58, 30],
        [38, 37],
      ],
      grad(38, 8, 38 + L, 32, '#ffd9a0', '#ff7654', '#b32a22'),
      OUT,
      3,
    );
    line(
      [
        [42, 24],
        [38 + L * 0.55, 14],
        [38 + L - 2, 8],
      ],
      '#fff2d0',
      2.2,
      0.9,
    );
    for (let i = 0; i < 4; i++) line([[52 + i * 18, 24 - i * 2.4], [56 + i * 18, 31 - i * 2.4]], '#5a1a12', 2, 0.8);
    glow(38 + L * 0.8, 14, 16, '#ff765455');
  } else if (id === 'karasu') {
    hilt(0, 30, '#16302a', '#53ffba');
    rect(28, 28, 4, 8, '#b9ffdf');
    // 双短刃：上下两把，从同一握点向前散开
    for (const dir of [-1, 1]) {
      const yy = 32 + dir * 7;
      poly(
        [
          [32, yy - 3],
          [32 + L * 0.7, yy - 4 - dir * 7],
          [32 + L, yy - dir * 12],
          [32 + L * 0.72, yy + 2 - dir * 6],
          [32, yy + 3],
        ],
        grad(32, yy - 8, 32 + L, yy, '#d6ffe9', '#53ffba', '#1d8a62'),
        OUT,
        2.4,
      );
      line(
        [
          [36, yy - 2],
          [32 + L * 0.72, yy - 6 - dir * 7],
        ],
        '#ffffff',
        1.4,
        0.85,
      );
    }
    c.beginPath();
    c.arc(30, 32, 5, 0, TAU);
    c.fillStyle = '#53ffba';
    c.fill();
  } else if (id === 'shimotsuki') {
    hilt(2, 28, '#22304a', '#8feaff');
    guard(29, 10, '#bfefff');
    blade(32, 24 + L, 12, 8.5, '#f4feff', '#8fdcff', '#ffffff');
    // 冰晶棱面
    for (let i = 0; i < 4; i++) {
      const x = 44 + i * 16;
      fxDiamond(c, x, 29 - i * 2.4, 3.2, i % 2 ? '#d8fbff' : '#7fe6ff', 0.4, 0.9);
    }
    glow(24 + L, 12, 15, '#80eaff66');
  } else if (id === 'raikiri') {
    hilt(2, 28, '#241a3a', '#cf9aff');
    guard(29, 10, '#cf9aff');
    // 锯齿雷刃
    const pts = [[32, 27]];
    for (let i = 0; i < 5; i++) {
      pts.push([40 + i * 14, 25 - i * 1.8]);
      pts.push([44 + i * 14, 19 - i * 2.2]);
    }
    pts.push([24 + L, 8], [24 + L, 15], [38, 37]);
    poly(pts, grad(32, 16, 24 + L, 30, '#f6ecff', '#cf9aff', '#7b4bd6'), OUT, 2.4);
    line(
      [
        [36, 27],
        [24 + L - 8, 12],
      ],
      '#ffffff',
      1.6,
      0.9,
    );
    for (let i = 0; i < 3; i++) {
      fxZig(c, 42 + i * 18, 26 - i * 2, 82 + i * 12, 16 - i * 2, '#e8d4ff', 1.6, 5, i + 1, 5);
    }
    glow(24 + L, 11, 16, '#cf9aff66');
  } else if (id === 'gokuen') {
    // 鬼金棒：粗铁棒 + 金钉 + 赤热前端
    hilt(0, 26, '#2a1418', '#ff9248');
    poly(
      [
        [26, 24],
        [26 + L * 0.72, 20],
        [26 + L, 15],
        [26 + L + 2, 32],
        [26 + L, 49],
        [26 + L * 0.72, 44],
        [26, 40],
      ],
      grad(30, 20, 26 + L, 48, '#7a4a42', '#40262a', '#241418'),
      OUT,
      3,
    );
    for (let i = 0; i < 8; i++) {
      const x = 38 + i * ((L - 18) / 8);
      const yy = 32 - Math.min(9, i * 0.3);
      c.fillStyle = i >= 6 ? '#ffd27a' : GOLD;
      c.beginPath();
      c.arc(x, yy - 8 + (i % 2) * 2, 2.6, 0, TAU);
      c.fill();
      c.beginPath();
      c.arc(x, yy + 8 - (i % 2) * 2, 2.6, 0, TAU);
      c.fill();
    }
    glow(26 + L, 32, 22, '#ff924888');
    rect(24 + L - 10, 28, 12, 8, '#ffb15c');
  } else if (id === 'eclipse') {
    hilt(0, 28, '#2a1a38', '#ffc559');
    // 蚀日轮
    c.beginPath();
    c.arc(38, 32, 13, 0, TAU);
    c.fillStyle = '#241638';
    c.fill();
    c.strokeStyle = '#ffc559';
    c.lineWidth = 3;
    c.stroke();
    c.beginPath();
    c.arc(38, 32, 13, -1.2, 1.2);
    c.strokeStyle = '#fff4d6';
    c.lineWidth = 1.6;
    c.stroke();
    // 金紫阔剑
    poly(
      [
        [46, 24],
        [46 + L * 0.62, 13],
        [46 + L, 6],
        [46 + L + 2, 17],
        [46 + L * 0.64, 32],
        [46, 40],
      ],
      grad(46, 8, 46 + L, 34, '#fff4d6', '#ffc559', '#7a3bd0'),
      OUT,
      2.6,
    );
    line(
      [
        [50, 24],
        [46 + L - 6, 9],
      ],
      '#ffffff',
      2,
      0.9,
    );
    c.fillStyle = '#7a3bd0';
    c.fillRect(52, 30, L - 26, 3);
    glow(46 + L, 11, 16, '#ffc55977');
  } else if (id === 'meiyaku') {
    // 锁镰：短柄 + 锁链 + 弯钩刃
    hilt(0, 44, '#2a1c16', '#ffb15c');
    for (let i = 0; i < 6; i++) {
      const x = 46 + i * 7,
        y = 32 + Math.sin(i * 1.1) * 5 - i * 0.8;
      c.beginPath();
      c.ellipse(x, y, 4, 2.6, 0.4, 0, TAU);
      c.strokeStyle = i % 2 ? '#ffb15c' : '#ffe9c2';
      c.lineWidth = 1.8;
      c.stroke();
    }
    poly(
      [
        [86, 24],
        [98, 8],
        [24 + L, 14],
        [24 + L - 4, 26],
        [104, 28],
        [96, 27],
      ],
      grad(88, 10, 24 + L, 28, '#fff2d6', '#ffb15c', '#a85a1c'),
      OUT,
      2.6,
    );
    line(
      [
        [92, 22],
        [100, 10],
        [24 + L - 4, 16],
      ],
      '#ffffff',
      1.8,
      0.9,
    );
    glow(24 + L, 18, 14, '#ffb15c77');
  } else if (id === 'eclipseTrue') {
    hilt(0, 30, '#1a1226', '#ffe08a');
    // 黑金终焉神剑 + 蚀日环
    c.beginPath();
    c.arc(40, 32, 14, 0, TAU);
    c.fillStyle = '#120c1e';
    c.fill();
    c.strokeStyle = '#ffe08a';
    c.lineWidth = 3.4;
    c.stroke();
    c.beginPath();
    c.arc(40, 32, 14, -1.1, 1.1);
    c.strokeStyle = '#ffffff';
    c.lineWidth = 1.6;
    c.stroke();
    poly(
      [
        [48, 22],
        [48 + L * 0.58, 10],
        [48 + L, 2],
        [48 + L + 3, 15],
        [48 + L * 0.6, 32],
        [48, 42],
      ],
      grad(48, 6, 48 + L, 36, '#5b3a8f', '#1a1027', '#0d0916', '#ffe08a'),
      '#ffe08a',
      2.2,
    );
    poly(
      [
        [52, 25],
        [48 + L * 0.62, 14],
        [48 + L - 6, 8],
        [48 + L * 0.64, 21],
        [52, 33],
      ],
      grad(52, 12, 48 + L, 32, '#fff4d6', '#ffe08a', '#b98a3c'),
      '#2a1a10',
      1.6,
    );
    glow(48 + L, 10, 18, '#ffe08a88');
    fxDiamond(c, 48 + L * 0.45, 28, 3, '#9a6cff', 0.6, 0.9);
  } else if (id === 'onibi') {
    // 长枪：长杆 + 苍白鬼火枪头
    rect(0, 30, 16, 5, '#183a38');
    rect(16, 30, 24 + 118, 5, grad(16, 30, 150, 35, '#4a8a84', '#1d3a3a', '#7fffe0'));
    for (let i = 0; i < 6; i++) rect(30 + i * 18, 30, 4, 5, '#eafff9');
    poly(
      [
        [24 + L - 28, 32],
        [24 + L - 10, 22],
        [24 + L, 32],
        [24 + L - 10, 42],
      ],
      grad(24 + L - 28, 22, 24 + L, 42, '#eafff9', '#7fffe0', '#1d8a7a'),
      OUT,
      2.4,
    );
    line(
      [
        [24 + L - 24, 32],
        [24 + L - 4, 32],
      ],
      '#ffffff',
      1.8,
      0.9,
    );
    rect(24 + L - 34, 28, 8, 8, GOLD);
    glow(24 + L - 6, 32, 20, '#7fffe088');
    for (let i = 0; i < 3; i++) {
      fxGlow(c, 24 + L - 30 + i * 8, 20 - i * 4, 10, '#b8fff488', 0.9);
    }
  } else if (id === 'rekkigan') {
    // 战斧：木铁长柄 + 宽斧刃
    hilt(0, 46, '#2a1e18', '#ffb060');
    rect(46, 30, 44, 5, grad(46, 30, 90, 35, '#8a6a4a', '#4a3424'));
    c.strokeStyle = OUT;
    c.lineWidth = 1.6;
    c.strokeRect(46, 30, 44, 5);
    // 主斧刃
    poly(
      [
        [84, 27],
        [100, 10],
        [118, 6],
        [24 + L - 2, 30],
        [118, 54],
        [100, 50],
        [84, 37],
      ],
      grad(86, 8, 24 + L, 54, '#ffe7c4', '#ffb060', '#a35a1c'),
      OUT,
      3,
    );
    line(
      [
        [102, 12],
        [118, 9],
        [24 + L - 6, 30],
      ],
      '#fff6e0',
      2,
      0.9,
    );
    // 后小刃
    poly(
      [
        [84, 27],
        [74, 20],
        [78, 32],
        [74, 44],
        [84, 37],
      ],
      '#c98b5a',
      OUT,
      2,
    );
    rect(84, 29, 6, 9, GOLD);
  } else if (id === 'shimohane') {
    // 长弓：握把 + 冰蓝弓臂 + 弓弦
    rect(0, 30, 24, 5, '#22303a');
    rect(18, 28, 8, 9, GOLD);
    const BX = 40,
      R = L + 12;
    c.save();
    c.strokeStyle = '#1b3a4a';
    c.lineWidth = 10;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(BX + 8, 6);
    c.quadraticCurveTo(BX + R * 0.82, 8, BX + R * 0.78, 32);
    c.quadraticCurveTo(BX + R * 0.82, 56, BX + 8, 58);
    c.stroke();
    c.strokeStyle = grad(BX, 6, BX + R, 58, '#f4feff', '#bfe9ff', '#5fb4e8');
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(BX + 8, 6);
    c.quadraticCurveTo(BX + R * 0.82, 8, BX + R * 0.78, 32);
    c.quadraticCurveTo(BX + R * 0.82, 56, BX + 8, 58);
    c.stroke();
    c.restore();
    // 弓弦
    line(
      [
        [BX + 8, 6],
        [BX + 8, 58],
      ],
      '#e8f6ff',
      1.6,
      0.9,
    );
    // 弓梢冰晶
    fxDiamond(c, BX + 8, 5, 3.4, '#d8fbff', 0.3, 0.95);
    fxDiamond(c, BX + 8, 59, 3.4, '#d8fbff', -0.3, 0.95);
    // 雪花
    for (let i = 0; i < 3; i++) fxSpark(c, 26 + i * 8, 42 + i * 4, 4, '#bfe9ff');
    glow(BX + R * 0.7, 32, 16, '#bfe9ff55');
  } else if (id === 'yofukuro') {
    // 双镰：两把弯镰从握点向前探出
    hilt(0, 30, '#2a1016', '#ff5a6e');
    for (const dir of [-1, 1]) {
      const ys = 32 + dir * 8;
      poly(
        [
          [30, ys - 3],
          [30 + L * 0.55, ys - 6 - dir * 5],
          [30 + L, ys - dir * 18],
          [30 + L - 8, ys - dir * 8],
          [30 + L * 0.56, ys + 3 - dir * 5],
          [30, ys + 3],
        ],
        grad(30, ys - 10, 30 + L, ys + 8, '#ffd7d7', '#ff5a6e', '#8f1d2c'),
        OUT,
        2.6,
      );
      line(
        [
          [34, ys - 2],
          [30 + L * 0.6, ys - 5 - dir * 5],
          [30 + L - 4, ys - dir * 16],
        ],
        '#ffffff',
        1.6,
        0.85,
      );
      c.beginPath();
      c.arc(30 + L * 0.58, ys - dir * 5, 3, 0, TAU);
      c.fillStyle = GOLD;
      c.fill();
    }
  } else if (id === 'suzaku') {
    // 连弩：弩身 + 弓臂 + 弦 + 箭槽 + 铜齿轮
    rect(0, 29, 26, 7, WOOD);
    rect(24, 27, 62, 11, grad(24, 27, 86, 38, '#8a6a4a', '#3a2a20'));
    c.strokeStyle = OUT;
    c.lineWidth = 1.6;
    c.strokeRect(24, 27, 62, 11);
    rect(44, 25, 26, 4, '#7fe0b0');
    rect(44, 37, 26, 4, '#7fe0b0');
    // 弓臂
    c.save();
    c.strokeStyle = '#3a2a20';
    c.lineWidth = 9;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(84, 8);
    c.quadraticCurveTo(24 + L * 0.82, 10, 24 + L * 0.78, 32);
    c.quadraticCurveTo(24 + L * 0.82, 54, 84, 56);
    c.stroke();
    c.strokeStyle = grad(84, 8, 24 + L, 56, '#f0fff5', '#7fe0b0', '#2a7a5a');
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(84, 8);
    c.quadraticCurveTo(24 + L * 0.82, 10, 24 + L * 0.78, 32);
    c.quadraticCurveTo(24 + L * 0.82, 54, 84, 56);
    c.stroke();
    c.restore();
    // 弦
    line(
      [
        [84, 8],
        [78, 32],
        [84, 56],
      ],
      '#f0fff5',
      1.6,
      0.9,
    );
    // 弩箭
    line(
      [
        [44, 32],
        [24 + L + 6, 32],
      ],
      '#d8ffe8',
      3,
      0.95,
    );
    poly(
      [
        [24 + L + 16, 32],
        [24 + L + 4, 27],
        [24 + L + 6, 32],
        [24 + L + 4, 37],
      ],
      '#7fe0b0',
      OUT,
      1.8,
    );
    // 铜齿轮
    c.beginPath();
    c.arc(52, 38, 8, 0, TAU);
    c.fillStyle = GOLD;
    c.fill();
    c.strokeStyle = OUT;
    c.lineWidth = 2;
    c.stroke();
    c.beginPath();
    c.arc(52, 38, 3.2, 0, TAU);
    c.fillStyle = '#3a2a20';
    c.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      rect(52 + Math.cos(a) * 9 - 1.5, 38 + Math.sin(a) * 9 - 1.5, 3, 3, GOLD);
    }
  } else if (id === 'ryusei') {
    // 方天戟：长杆 + 月牙侧刃 + 星芒枪头
    hilt(0, 30, '#2a2038', '#c39bff');
    rect(30, 30, 112, 5, grad(30, 30, 142, 35, '#5a4a7a', '#2a2038', '#c39bff'));
    for (let i = 0; i < 5; i++) rect(44 + i * 20, 30, 4, 5, GOLD);
    // 侧月牙
    poly(
      [
        [24 + L - 42, 26],
        [24 + L - 30, 8],
        [24 + L - 14, 4],
        [24 + L - 24, 24],
        [24 + L - 16, 40],
        [24 + L - 32, 46],
        [24 + L - 42, 34],
      ],
      grad(24 + L - 44, 6, 24 + L - 12, 46, '#f2e8ff', '#c39bff', '#5a3a9a'),
      OUT,
      2.4,
    );
    // 枪头
    poly(
      [
        [24 + L - 14, 32],
        [24 + L + 2, 20],
        [24 + L + 20, 32],
        [24 + L + 2, 44],
      ],
      grad(24 + L - 14, 20, 24 + L + 20, 44, '#ffffff', '#c39bff', '#6a48b8'),
      OUT,
      2.4,
    );
    line(
      [
        [24 + L - 10, 32],
        [24 + L + 14, 32],
      ],
      '#ffffff',
      2,
      0.9,
    );
    rect(24 + L - 20, 28, 7, 8, GOLD);
    glow(24 + L + 6, 32, 20, '#c39bff88');
    for (let i = 0; i < 3; i++) fxSpark(c, 24 + L - 24 + i * 12, 18 - i * 4, 4, '#f2e8ff');
  } else if (id === 'kyuyu') {
    // 战锤：长柄 + 巨型方锤头
    hilt(0, 40, '#1e2a2a', '#6ff2c8');
    rect(40, 30, 48, 5, grad(40, 30, 88, 35, '#4a6a62', '#20302e', '#6ff2c8'));
    for (let i = 0; i < 4; i++) rect(48 + i * 10, 30, 3, 5, GOLD);
    poly(
      [
        [82, 22],
        [96, 8],
        [24 + L - 10, 6],
        [24 + L + 2, 18],
        [24 + L + 2, 46],
        [24 + L - 10, 58],
        [96, 56],
        [82, 42],
      ],
      grad(88, 6, 24 + L, 58, '#d6fff4', '#3a8a7a', '#12201f', '#6ff2c8'),
      OUT,
      3.2,
    );
    rect(24 + L - 26, 6, 8, 52, GOLD);
    for (let i = 0; i < 3; i++) {
      rect(24 + L - 18, 8 + i * 4, 14, 2, 'rgba(255,255,255,0.55)');
      rect(24 + L - 18, 48 + i * 2, 14, 2, 'rgba(0,0,0,0.3)');
    }
    fxDiamond(c, 24 + L + 4, 32, 5, '#c9fff2', 0, 0.95);
    fxDiamond(c, 90, 10, 4, '#c9fff2', 0.2, 0.9);
    fxDiamond(c, 90, 54, 4, '#c9fff2', -0.2, 0.9);
    glow(24 + L - 22, 32, 22, '#6ff2c866');
  } else if (id === 'amaterasu') {
    // 日轮神剑：金白刃 + 日轮 + 日辉
    hilt(0, 26, '#2a1e1a', '#ffe27a');
    // 日轮
    glow(40, 32, 24, '#ffe27a88');
    c.beginPath();
    c.arc(40, 32, 12, 0, TAU);
    c.fillStyle = '#ffd25a';
    c.fill();
    c.strokeStyle = '#fffbe8';
    c.lineWidth = 2.4;
    c.stroke();
    fxSunRays(c, 40, 32, 18, 10, '#ffe27a', 0.95, 0.2);
    c.beginPath();
    c.arc(40, 32, 6, 0, TAU);
    c.fillStyle = '#fffbe8';
    c.fill();
    // 神剑
    poly(
      [
        [50, 22],
        [50 + L * 0.58, 10],
        [50 + L, 3],
        [50 + L + 2, 15],
        [50 + L * 0.6, 32],
        [50, 42],
      ],
      grad(50, 4, 50 + L, 36, '#fffbe8', '#ffe27a', '#d98a1f'),
      OUT,
      2.8,
    );
    line(
      [
        [54, 23],
        [50 + L - 6, 7],
      ],
      '#ffffff',
      2.2,
      0.95,
    );
    for (let i = 0; i < 3; i++) fxSpark(c, 70 + i * 16, 20 - i * 3, 5, '#fff6c8');
    glow(50 + L, 9, 20, '#ffe27a99');
  }
  // 统一加一圈极淡的环境边光，让道具在暗底上更亮
  c.save();
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = 'rgba(255,240,210,0.06)';
  c.fillRect(0, 0, PROP_W, PROP_H);
  c.restore();
  return { canvas: cv, white: propWhite(cv), len: L, real: false };
}

function buildFallbackProps() {
  const map = {};
  for (const id of WEAPON_ORDER) {
    const w = WEAPONS[id];
    if (w) map[id] = fallbackProp(id, w);
  }
  return map;
}

// 读取 assets/weapon-props.png（单行 18 格 × 192×64，顺序 = WEAPON_ORDER）；缺图/解码失败 → 程序化回退。
async function loadWeaponProps() {
  try {
    const img = new Image();
    img.src = PROP_URL;
    await img.decode();
    const n = WEAPON_ORDER.length;
    if (img.naturalWidth >= n * 64 && img.naturalHeight >= 32) {
      const cw = img.naturalWidth / n;
      const map = {};
      for (let i = 0; i < n; i++) {
        const id = WEAPON_ORDER[i];
        const cv = document.createElement('canvas');
        cv.width = PROP_W;
        cv.height = PROP_H;
        const c = cv.getContext('2d');
        c.imageSmoothingEnabled = false;
        c.drawImage(img, cw * i, 0, cw, img.naturalHeight, 0, 0, PROP_W, PROP_H);
        let maxX = PROP_GX + 10,
          minX = PROP_GX,
          has = false;
        try {
          const d = c.getImageData(0, 0, PROP_W, PROP_H).data;
          for (let y = 0; y < PROP_H; y++)
            for (let x = 0; x < PROP_W; x++)
              if (d[(y * PROP_W + x) * 4 + 3] > 26) {
                has = true;
                if (x > maxX) maxX = x;
                if (x < minX) minX = x;
              }
        } catch {}
        map[id] = { canvas: cv, white: propWhite(cv), len: Math.max(20, has ? maxX - PROP_GX : 100), real: true };
      }
      return map;
    }
  } catch {}
  return null;
}

// 武器道具的握持长度（脚底局部像素）
function propLength(wp) {
  return wp ? wp.target : 0;
}

// 计算某帧的武器姿态：锚点 / 角度 / 缩放 / 隐藏 / 残影数量。
// 基础锚点来自 GRIP（9 帧姿势），出招时在 live 段按动作类型驱动武器挥动方向。
function weaponPose(stage, f, frame, a) {
  const w = WEAPONS[f.weapon] || WEAPONS.katana;
  if (!w || (f.id && stage.practice)) return null;
  const v = WEAPON_VIEW[w.id] || WEAPON_VIEW.katana;
  const unit = BODY_K[f.id] ?? 1;
  const g = (GRIP[f.id] || GRIP[0])[frame] || [0, -60, 0];
  let x = g[0] + (v.dx || 0) * unit;
  let y = g[1] + (v.dy || 0) * unit;
  let ang = g[2] + (v.da || 0);
  let lenK = 1;
  let hide = false;
  let ghosts = 0;
  let flash = 0;
  const mv = a && f.act === 'attack' ? moveOf(f, a) : null;
  // 倒地时武器杵地；扇/弓/弩放低
  if (frame === 8) ang = v.down || 1.52;
  if (mv) {
    const kind = mv.kind;
    const t = f.age - a.wind;
    const live = Math.max(0.04, a.live);
    const q = clamp(t / live, 0, 1);
    const e = easeOut(q);
    const active = t >= -0.02 && t <= live + 0.05;
    const pW = clamp(f.age / Math.max(0.01, a.wind), 0, 1);
    const slow = !!a.slow;
    const fast = !!a.fast;
    if (kind === 'shoot' || kind === 'shootbig' || kind === 'shootult') {
      // 弓/弩：全程平举瞄准；蓄力略后拉，释放后坐（slow=蓄力重射拉得更满）
      const back = slow ? 10 : 5;
      const kick0 = slow ? 6 : 4;
      if (f.age < a.wind) {
        x -= back * pW * unit;
        ang = -0.06 - (slow ? 0.11 : 0.05) * pW;
      } else {
        const kick = Math.sin(clamp(q * 5, 0, 1) * Math.PI);
        x += kick0 * unit * kick - 2 * q;
        ang = -0.06 + (slow ? 0.16 : 0.1) * kick - 0.05 * q;
      }
    } else if (f.age < a.wind) {
      const pw = pW;
      if (slow) {
        // v14：慢刀蓄势——举刀/收刀蓄力（配合 frame 3 与 actor 里的蓄力大环）
        if (kind === 'thrust' || kind === 'twinthrust') {
          x -= 16 * pw * unit;
          y += 2 * pw * unit;
          ang = lerp(-1.45, -0.62, pw);
        } else {
          x -= 6 * pw * unit;
          y -= 5 * pw * unit;
          ang = lerp(-0.9, -1.38, pw);
        }
      } else if (kind === 'thrust' || kind === 'twinthrust' || kind === 'thrustult') {
        x -= 9 * pw * unit;
        ang = lerp(-1.35, -0.82, pw);
      } else if (kind === 'uppercut') {
        y += 9 * pw * unit;
        ang = lerp(0.25, 0.55, pw);
      } else if (kind === 'spin' || kind === 'spinult') {
        x -= 6 * pw * unit;
        ang = lerp(-1.5, -0.85, pw);
      } else if (kind === 'sweep' || kind === 'twinsweep' || kind === 'hooksweep') {
        x -= 7 * pw * unit;
        y += 5 * pw * unit;
        ang = lerp(-0.2, -0.45, pw);
      } else if (kind === 'crouch') {
        x -= 5 * pw * unit;
        y += 6 * pw * unit;
        ang = lerp(-0.1, -0.35, pw);
      } else if (kind === 'backhand') {
        x -= 14 * pw * unit;
        y += 2 * pw * unit;
        ang = lerp(1.6, 2.5, pw); // 收刀到身后，准备回身
      } else if (kind === 'diag') {
        x -= 8 * pw * unit;
        y -= 3 * pw * unit;
        ang = lerp(-0.8, -1.25, pw);
      } else if (kind === 'jumpcut') {
        x -= 6 * pw * unit;
        y -= 7 * pw * unit;
        ang = lerp(-1.0, -1.42, pw);
      } else if (kind === 'blinkcut') {
        x -= 10 * pw * unit;
        ang = lerp(-1.3, -0.7, pw);
      } else {
        x -= 7 * pw * unit;
        y -= 2 * pw * unit;
        ang = lerp(-0.4, -0.95, pw);
      }
    } else if (active && (kind === 'slash' || kind === 'twin')) {
      // 横斩 / 重横斩：不举过头，从斜上平扫到前下（低平弧光+前冲；重横斩推得更远）
      // v14：慢横斩大幅挥扫、快横斩短促。
      const heavyCut = !!mv.heavy || !!mv.wide;
      x += (kind === 'twin' ? 9 : slow ? 18 : heavyCut ? 15 : fast ? 8 : 11) * unit * e;
      y += -3 + 2 * e;
      ang = lerp(kind === 'twin' ? -0.58 : slow ? -0.98 : heavyCut ? -0.76 : fast ? -0.42 : -0.66, slow ? 0.26 : fast ? 0.06 : 0.12, e);
    } else if (active && kind === 'diag') {
      // 斜斩：武器从斜上劈到斜下（约 -1.15 → +0.35）
      x += (slow ? 14 : fast ? 8 : 12) * unit * e;
      y += -3 + 3 * e;
      ang = lerp(slow ? -1.3 : fast ? -0.95 : -1.15, slow ? 0.36 : fast ? 0.28 : 0.35, e);
    } else if (active && kind === 'backhand') {
      // 回身斩：武器从背后（身后低位）绕过身侧扫到身前
      x = lerp(g[0] - 42 * unit, g[0] + 6 * unit, e);
      y = g[1] - 7 * unit;
      ang = lerp(2.46, slow ? 0.38 : 0.34, e);
      ghosts = slow ? 3 : 2;
    } else if (active && kind === 'crouch') {
      // 蹲斩：低姿态，武器贴地前扫
      x += 8 * unit * e;
      y = g[1] - 3 * unit;
      ang = lerp(-0.16, fast ? 0.34 : 0.46, e);
    } else if (active && kind === 'jumpcut') {
      // 跳斩：空中高举→下劈
      x += 5 * unit * e;
      y = lerp(g[1] - 10 * unit, g[1], e);
      ang = lerp(-1.42, 0.24, e);
      ghosts = 2;
    } else if (active && kind === 'blinkcut') {
      // 闪身斩：落点背刺斜斩
      x += 12 * unit * e;
      ang = lerp(-1.32, 0.32, e);
      ghosts = 1;
    } else if (active && (kind === 'sweep' || kind === 'twinsweep' || kind === 'hooksweep')) {
      // 横扫：压低武器、贴着身前平扫（低平弧光 + 身体前压）
      x += 14 * unit * e;
      y += 4 * e;
      ang = lerp(-0.3, 0.44, e);
    } else if (active && kind === 'uppercut') {
      // 上挑：由低到高
      x += 6 * unit * e;
      y = lerp(g[1] - 8 * unit, g[1] - 25 * unit, e);
      ang = lerp(0.58, -1.26, e);
    } else if (active && (kind === 'overhead' || kind === 'smash' || kind === 'smashult' || kind === 'solarult' || kind === 'ultslash')) {
      // 重劈 / 重砸 / 大奥义斩：高举→砸下；live 段从举高角度扫到落点
      if (frame === 4) {
        x += 6 * unit * e;
        ang = lerp(-1.36, 0.5, e);
      } else {
        x += (slow ? 8 : 3) * unit * e;
        y = lerp(g[1] - (slow ? 8 : 6) * unit, g[1], e);
        ang = lerp(-1.4, kind === 'smash' || kind === 'smashult' ? 0.26 : 0.2, e);
      }
    } else if (active && (kind === 'thrust' || kind === 'twinthrust' || kind === 'thrustult')) {
      // 突刺：平推；长枪/长戟推得更远；慢突刺更远、快突刺更短
      const push = (kind === 'thrustult' ? 28 : kind === 'twinthrust' ? 12 : slow ? 26 : fast ? 12 : 16) * unit;
      x += push * e;
      ang = lerp(slow ? -0.12 : -0.07, slow ? 0.04 : 0.02, e);
    } else if (active && (kind === 'hook' || kind === 'twinhook')) {
      x += 8 * unit * e;
      y += -2;
      ang = lerp(-0.56, 0.3, e);
    } else if (active && (kind === 'fan' || kind === 'fanthrow' || kind === 'fanult')) {
      x += 8 * unit * e;
      if (frame === 5) y -= 14 * unit;
      ang = lerp(-0.58, 0.34, e);
      if ((kind === 'fanthrow' || kind === 'fanult') && t > 0.05) hide = true;
    } else if (active && kind === 'wave') {
      if (f.attack === 'infernowave') {
        y = lerp(g[1] - 6 * unit, g[1], e);
        ang = lerp(-1.05, 0.28, e);
      } else {
        x += 10 * unit * e;
        ang = lerp(-0.62, 0.24, e);
      }
    } else if (active && (kind === 'spin' || kind === 'spinult')) {
      // 回旋：整圈甩动（live 段转满 360°），带残影
      const rot = easeInOut(clamp(t / (live + 0.06), 0, 1));
      const sa = -1.35 + TAU * rot;
      x = 16 * unit + Math.sin(sa) * 7 * unit;
      y = -66 * unit + Math.cos(sa) * 5 * unit;
      ang = sa;
      ghosts = 4;
    } else if (active && kind === 'dive') {
      x += 6 * unit * e;
      y -= 8 * unit;
      ang = lerp(0.72, 1.18, e);
    } else if (active && kind === 'grab') {
      x += 6 * unit * e;
      y -= 2;
      ang = lerp(0.1, 0.32, e);
    }
  }
  // 目标长度与地面限位（武器尖不深插入地面；倒地/下劈时略收）
  let target = (v.len || 90) * unit * lenK;
  const tipY = y + Math.sin(ang) * target;
  if (tipY > 14 && Math.sin(ang) > 0.22) {
    const lim = (14 - y) / Math.sin(ang);
    if (lim > 0) target = Math.max(target * 0.42, Math.min(target, lim));
  }
  return { id: w.id, x, y, ang, target, hide, ghosts, frame };
}

// 在给定局部变换（角色脚底原点、面向已镜像）中画武器道具（含白闪剪影）。
function drawWeaponLocal(stage, c, wp, flash = 0) {
  if (!wp || wp.hide) return;
  const prop = stage.props[wp.id] || stage.props.katana;
  if (!prop) return;
  const s = wp.target / Math.max(12, prop.len);
  c.save();
  c.translate(wp.x, wp.y);
  c.rotate(wp.ang);
  c.drawImage(prop.canvas, -PROP_GX * s, -PROP_GY * s, PROP_W * s, PROP_H * s);
  if (flash > 0) {
    c.globalAlpha = Math.min(1, flash);
    c.drawImage(prop.white, -PROP_GX * s, -PROP_GY * s, PROP_W * s, PROP_H * s);
  }
  c.restore();
}

// —— 通用特效片段：尘、光刃、锁链、扇面、箭矢 ——
function fxDust(c, x, p, color, n = 6, spread = 80) {
  if (lowMotion) return;
  for (let i = 0; i < n; i++) {
    const v = i / Math.max(1, n - 1);
    const dx = x + (v - 0.5) * spread + (p - 0.5) * 18 * (i % 2 ? 1 : -1);
    const dy = -4 - Math.abs(Math.sin(i * 2.1 + 0.5)) * (8 + 16 * p);
    c.save();
    c.globalAlpha = clamp(0.55 - p * 0.32, 0, 1) * 0.9;
    c.fillStyle = i % 2 ? '#c9a27a' : '#8a6a4a';
    c.beginPath();
    c.arc(dx, dy, 3 + (i % 3) * 2 + p * 3, 0, TAU);
    c.fill();
    c.restore();
  }
}
function fxBeam(c, x1, y1, x2, y2, col1, col2, thick = 6, alpha = 1, tip = true) {
  if (Math.hypot(x2 - x1, y2 - y1) < 2) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  for (const [col, w, a] of [
    [col1, thick * 3.4, 0.22],
    [col1, thick * 1.9, 0.5],
    [col2, thick * 0.95, 0.9],
    ['#ffffff', Math.max(1.4, thick * 0.38), 1],
  ]) {
    c.strokeStyle = col;
    c.globalAlpha = alpha * a;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
  }
  c.restore();
  if (tip) {
    fxGlow(c, x2, y2, 28 + thick * 1.6, col1 + 'cc', alpha);
    fxSpark(c, x2, y2, 14 + thick * 0.9, '#ffffff');
  }
}
function fxChain(c, x1, y1, x2, y2, col, col2, alpha = 1, sag = 18, links = 9) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha;
  let px = x1,
    py = y1;
  for (let i = 1; i <= links; i++) {
    const v = i / links;
    const x = lerp(x1, x2, v),
      y = lerp(y1, y2, v) + Math.sin(v * Math.PI) * sag;
    const len = Math.hypot(x - px, y - py) || 1;
    c.strokeStyle = i % 2 ? col2 : col;
    c.lineWidth = 2.4;
    c.beginPath();
    c.ellipse((px + x) / 2, (py + y) / 2, len * 0.56, 2.8, Math.atan2(y - py, x - px), 0, TAU);
    c.stroke();
    px = x;
    py = y;
  }
  c.restore();
}
// 半透明折扇扇面：内淡外浓的径向渐变 + 金扇骨 + 外缘描边 + 扇面纹路（不遮住角色）。
function fxFanWedge(c, x, y, R, a0, a1, pal, alpha = 1, ribs = 6) {
  if (R <= 2 || Math.abs(a1 - a0) < 0.05) return;
  c.save();
  c.translate(x, y);
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha;
  // 扇面：靠近手的位置几乎透明，越靠外缘越亮
  const g = c.createRadialGradient(0, 0, R * 0.16, 0, 0, R);
  g.addColorStop(0, pal[0]);
  g.addColorStop(0.55, pal[1]);
  g.addColorStop(1, pal[2]);
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, 0);
  c.arc(0, 0, R, a0, a1);
  c.closePath();
  c.fill();
  // 扇面内圈纹路
  c.strokeStyle = 'rgba(255,244,214,0.5)';
  c.lineWidth = 1.2;
  c.beginPath();
  c.arc(0, 0, R * 0.86, a0 + 0.1, a1 - 0.1);
  c.stroke();
  // 金色扇骨
  c.strokeStyle = 'rgba(255,238,190,0.85)';
  c.lineWidth = 1.7;
  for (let i = 0; i <= ribs; i++) {
    const aa = lerp(a0, a1, i / ribs);
    c.beginPath();
    c.moveTo(Math.cos(aa) * R * 0.12, Math.sin(aa) * R * 0.12);
    c.lineTo(Math.cos(aa) * R, Math.sin(aa) * R);
    c.stroke();
  }
  // 外缘金边
  c.strokeStyle = '#ffe9a8';
  c.lineWidth = 2.8;
  c.beginPath();
  c.arc(0, 0, R, a0, a1);
  c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.75)';
  c.lineWidth = 1;
  c.beginPath();
  c.arc(0, 0, R - 4, a0 + 0.06, a1 - 0.06);
  c.stroke();
  c.restore();
}
// 扇面配色：半透明金（由武器色推导），不再用整块不透明 color2。
function fanPalette(w) {
  const c1 = (w && w.color) || '#ffe08a',
    c2 = (w && w.color2) || '#fff8d8';
  return [rgba(c1, 0.1), rgba(c1, 0.34), rgba(c2, 0.72)];
}
// 箭矢 / 弩矢（尖端在 x, y，朝 +x）
function fxArrow(c, x, y, w, o = {}) {
  const { big = false, kind = 'arrow', alpha = 1, trail = 0 } = o;
  const c1 = w.color || '#bfe9ff',
    c2 = w.color2 || '#ffffff';
  const b = big ? 1.55 : 1;
  const bolt = kind === 'bolt' || w.id === 'suzaku';
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha;
  if (trail > 0) {
    const g = c.createLinearGradient(x - trail, 0, x, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, c1 + 'dd');
    c.strokeStyle = g;
    c.lineWidth = 5 * b;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x - trail, y);
    c.lineTo(x - 2, y);
    c.stroke();
    fxGlow(c, x, y, 26 * b, c1 + '99');
  }
  c.restore();
  c.save();
  c.globalAlpha = alpha;
  const shaftLen = bolt ? 34 * b : 62 * b;
  c.strokeStyle = bolt ? '#3a2a1c' : '#e8f6ff';
  c.lineWidth = (bolt ? 3.6 : 2.6) * b;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x - shaftLen, y);
  c.lineTo(x - 8 * b, y);
  c.stroke();
  c.strokeStyle = c1;
  c.lineWidth = 1.4 * b;
  c.beginPath();
  c.moveTo(x - shaftLen * 0.8, y);
  c.lineTo(x - 10 * b, y);
  c.stroke();
  c.fillStyle = c2;
  c.beginPath();
  if (bolt) {
    c.moveTo(x + 13 * b, y);
    c.lineTo(x - 2 * b, y - 5.4 * b);
    c.lineTo(x + 2 * b, y);
    c.lineTo(x - 2 * b, y + 5.4 * b);
  } else {
    c.moveTo(x + 15 * b, y);
    c.lineTo(x, y - 5.8 * b);
    c.lineTo(x + 4 * b, y);
    c.lineTo(x, y + 5.8 * b);
  }
  c.closePath();
  c.fill();
  c.fillStyle = c1;
  c.beginPath();
  c.moveTo(x + 7 * b, y);
  c.lineTo(x + 1 * b, y - 2.4 * b);
  c.lineTo(x + 1 * b, y + 2.4 * b);
  c.closePath();
  c.fill();
  c.fillStyle = bolt ? '#7fe0b0' : c1;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(x - shaftLen + 6 * b, y);
    c.lineTo(x - shaftLen - 7 * b, y + s * 7.5 * b);
    c.lineTo(x - shaftLen + 14 * b, y + s * 1.6 * b);
    c.closePath();
    c.fill();
  }
  if (bolt) {
    c.fillStyle = '#e8b955';
    c.beginPath();
    c.moveTo(x - shaftLen - 2 * b, y);
    c.lineTo(x - shaftLen + 8 * b, y - 5 * b);
    c.lineTo(x - shaftLen + 8 * b, y + 5 * b);
    c.closePath();
    c.fill();
    c.strokeStyle = c1;
    c.lineWidth = 1.6;
    c.globalAlpha = alpha * 0.7;
    c.beginPath();
    c.arc(x - shaftLen * 0.55, y, 7 * b, 0, TAU);
    c.stroke();
  }
  if (w.id === 'shimohane' && trail > 0) {
    for (let i = 0; i < 4; i++)
      fxDiamond(c, x - shaftLen * (0.3 + i * 0.2), y + Math.sin(i * 3.1 + x * 0.12) * 7, 2.4 + (i % 2), i % 2 ? '#eaffff' : '#bfe9ff', x * 0.02 + i, 0.8);
  }
  c.restore();
}

// 静态月牙（飞行道具用；与 fxArc 同一几何，但整段显示、不随进度淡出）。
function fxCrescent(c, x, y, r, hh, pal, thick = 28, alpha = 1, tilt = 0, a0 = -1.28, a1 = 1.28) {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha;
  for (let j = 0; j < 3; j++) {
    c.fillStyle = pal[j];
    c.beginPath();
    for (let i = 0; i <= 20; i++) {
      const th = lerp(a0, a1, i / 20);
      c.lineTo(Math.cos(th) * r, Math.sin(th) * hh);
    }
    const T = [thick, thick * 0.46, thick * 0.15][j];
    for (let i = 20; i >= 0; i--) {
      const th = lerp(a0, a1, i / 20);
      const t2 = T * Math.pow(Math.sin((i / 20) * Math.PI), 0.8);
      c.lineTo(Math.cos(th) * (r - t2), (hh - t2 * 0.72) * Math.sin(th));
    }
    c.closePath();
    c.fill();
  }
  c.restore();
}

// 命中时按武器补一点小差异（不改变原 hit 的闪白/速度线/冲击星/法阵/伤害逻辑）。
function weaponHitFlavor(stage, wid, f, source, sx, sy, wc, wc2, data) {
  const fy = FLOOR;
  switch (wid) {
    case 'raikiri':
      stage.bolt(sx - 26, sy - 30, sx + 24, sy + 22, '#e8d4ff', 0.16);
      stage.burst(sx, sy, 8, ['#ffffff', '#e8d4ff'], 1.3);
      break;
    case 'gokuen':
    case 'onimaru':
    case 'rekkigan':
    case 'kyuyu':
      stage.burst(sx, sy, 8, ['#ffe0b0', '#c98b5a'], 0.9, 'shard');
      stage.burst(f.x, fy - 2, 8, ['#c9a27a', '#8a6a4a'], 0.5);
      break;
    case 'eclipse':
    case 'eclipseTrue':
      stage.ring(sx, sy, '#9a6cff', 86, 0.3, 3);
      stage.burst(sx, sy, 8, ['#c9a3ff', '#ffe08a'], 1.1, 'shard');
      break;
    case 'amaterasu':
      stage.ring(sx, sy, '#ffe27a', 132, 0.36, 4);
      stage.burst(sx, sy, 9, ['#fff6c8', '#ffd25a'], 1.1, 'shard');
      break;
    case 'onibi':
      stage.ring(sx, sy, '#7fffe0', 88, 0.3, 3);
      stage.burst(sx, sy, 8, ['#d6fff8', '#7fffe0'], 0.9);
      break;
    case 'karasu':
      stage.burst(sx, sy, 8, ['#0e1b14', '#53ffba'], 1.1, 'shard');
      break;
    case 'yofukuro':
      stage.burst(sx, sy, 8, ['#2a0a12', '#ff8a98'], 1.1, 'shard');
      break;
    case 'shimohane':
      stage.burst(sx, sy, 8, ['#eaffff', '#bfe9ff'], 1.0);
      break;
    case 'suzaku':
      stage.ring(sx, sy, '#e8b955', 76, 0.26, 3);
      stage.burst(sx, sy, 8, ['#d8ffe8', '#e8b955'], 1.1, 'shard');
      break;
    case 'ryusei':
      stage.burst(sx, sy, 8, ['#f2e8ff', '#c39bff'], 1.2, 'shard');
      break;
    case 'fan':
      stage.burst(sx, sy, 8, ['#fff3c8', '#ffd76c'], 1.0, 'shard');
      break;
    default:
      break;
  }
}

// 重武器/长兵判定：横扫更大更重
function heavyish(w) {
  return w.family === 'heavy' || w.family === 'polearm';
}

const SPRITE_URLS = {
  ronin: 'assets/ronin.webp',
  oni: 'assets/oni.webp',
  raven: 'assets/raven.webp',
  fox: 'assets/fox.webp',
  emperor: 'assets/emperor.webp',
};
// 派生角色立绘（保持与底图相同的 3×3 布局；单文件构建时会被内联）
const CHAR_URLS = {
  raven_thunder: 'assets/chars/raven_thunder.webp',
  oni_hell: 'assets/chars/oni_hell.webp',
  fox_yaksha: 'assets/chars/fox_yaksha.webp',
  emperor_true: 'assets/chars/emperor_true.webp',
  fox_onibi: 'assets/chars/fox_onibi.webp',
  oni_rekkigan: 'assets/chars/oni_rekkigan.webp',
  raven_shimohane: 'assets/chars/raven_shimohane.webp',
  raven_yofukuro: 'assets/chars/raven_yofukuro.webp',
  emperor_suzaku: 'assets/chars/emperor_suzaku.webp',
  emperor_ryusei: 'assets/chars/emperor_ryusei.webp',
  oni_kyuyu: 'assets/chars/oni_kyuyu.webp',
  fox_amaterasu: 'assets/chars/fox_amaterasu.webp',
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
    const [base, , loadedProps] = await Promise.all([
      Promise.all(Object.keys(frames).map((name) => loadSprites(name, frames[name]))),
      this.scenery.load(),
      loadWeaponProps(),
    ]);
    // 武器道具：优先 assets/weapon-props.png；缺图/解码失败时用程序化回退（18 把造型各异）。
    this.props = loadedProps || buildFallbackProps();
    this.props.loaded = !!loadedProps;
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
    this.practice = !!d.practice;
    this.level = d.encounter || route[0];
    this.scenery.paintWide($('#landscape'), d.level);
    const lv = d.level >= 0 ? d.level : 0;
    this.art = [this.hero, this.levelArt[lv] || this.levelArt[0]];
    this.camX = clamp((d.units[0].x + d.units[1].x) / 2 - VW / 2, 0, W - VW);
    this.prevX = null;
    this._jc = {};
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
    // v14：跳斩落地缓存；prevX（瞬移前位置）不在这里清——它每帧在 update() 末尾刷新，
    // 清掉会让「出招前先 clear()」的 blink 事件拿不到旧位置（残影会落到错误处）。
    this._jc = {};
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
    const frame = visualPose(f);
    const a = attacks[f.attack];
    const wp = weaponPose(this, f, frame, a);
    if (wp) {
      wp.ghosts = 0;
      wp.hide = false;
    }
    this.trails.push({ x: f.x, y: f.y, art: this.art[f.id][frame], dir: f.face, t: 0.148, wp });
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
        // v14：快慢刀按招式表取 slow/fast 标志（不依赖 duel 额外字段）；慢刀命中更重、快刀更轻。
        const kDef = attacks[data.key] || {};
        const slowHit = !!kDef.slow;
        const fastHit = !!kDef.fast;
        const big =
          crit ||
          slowHit ||
          data.key === 'jumpcut' ||
          data.key === 'blinkcut' ||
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
              : slowHit
                ? 1.22
                : fastHit
                  ? 0.52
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
        // v12：按武器补一点命中差异（不改变原有闪白/速度线/冲击星/法阵逻辑）
        weaponHitFlavor(this, data.weapon || wp.id || 'katana', f, source, sx, sy, wc, wc2, data);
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
        const postureBreak = !!(data && data.posture);
        const self = !f.id;
        if (postureBreak || self) {
          // v14：己方架势打满（breakPlayerPosture）→「架势失衡」；data.damage 可能缺省，不能再拼出 NaN。
          this.burst(f.x, gy, 36, ['#ffe9b0', '#ffb14a', '#ff6a3a'], 1.25);
          this.burst(f.x, gy, 14, ['#ffe9b0', '#c88a52'], 1.5, 'shard');
          this.ring(f.x, gy, '#ffcf6a', 118, 0.36, 6);
          this.ring(f.x, gy, '#ff5a4e', 76, 0.28, 3);
          this.shake = Math.max(this.shake, 11);
          this.flash = Math.max(this.flash, 0.22);
          this.zoom = Math.max(this.zoom, 0.04);
          this.impactStar(f.x, gy, '#ffcf6a', 54);
          this.speedLines(f.x, gy, 12, '#ffe4ae', 0.24);
          this.label(f, self ? '架势失衡' : '破势', '#ffe9a8', 0.95, true);
          if (self) this.label(f, '破绽 · 受伤 +50%', '#ffd27a', 0.82);
          if (data && typeof data.damage === 'number' && data.damage > 0) this.label(f, '−' + data.damage, '#ffe4ae', 0.5);
        } else {
          this.burst(f.x, gy, 40, ['#fff3c0', '#ffb14a', '#ff5a36'], 1.35);
          this.burst(f.x, gy, 16, ['#ffe9b0', '#c88a52'], 1.6, 'shard');
          this.ring(f.x, gy, '#ffcf6a', 110, 0.34, 5);
          this.shake = Math.max(this.shake, 12);
          this.flash = Math.max(this.flash, 0.24);
          this.zoom = Math.max(this.zoom, 0.042);
          this.impactStar(f.x, gy, '#ffcf6a', 56);
          this.speedLines(f.x, gy, 12, '#ffe4ae', 0.24);
          this.label(f, '破防', '#ffd27a', 0.74, true);
          if (data && typeof data.damage === 'number') this.label(f, '−' + data.damage, '#ffe4ae', 0.5);
        }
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
        {
          // v12：重武器落地额外震波（战锤/战斧/大太刀/长戟）
          const sw = WEAPONS[f.weapon] || WEAPONS.katana;
          if (sw.family === 'heavy' || sw.family === 'polearm') {
            this.ring(f.x, FLOOR, sw.color, 168, 0.36, 6);
            this.ring(f.x, FLOOR, sw.color2 || '#ffffff', 104, 0.26, 3);
            this.burst(f.x, FLOOR - 4, 12, [sw.color, sw.color2 || '#ffffff'], 0.8);
            this.shake = Math.max(this.shake, 12);
            this.zoom = Math.max(this.zoom, 0.03);
          }
        }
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
      case 'land': {
        // v14：跳斩落地（f.attack 已收招时用 _jc 兜底）→ 大尘环 + 冲击环 + 震屏，和普通落地区分。
        const jc = this._jc && this._jc[f.id];
        const jumpLand = f.attack === 'jumpcut' || (jc && this.clock - jc.t < 1.0 && jc.y > 24);
        this.burst(
          f.x,
          FLOOR - f.y - 1,
          jumpLand ? 20 : 9,
          jumpLand ? ['#ffe0b0', '#c98b5a', '#ffcf6a'] : ['#ff9865', '#c36255', '#ffc286'],
          jumpLand ? 0.55 : 0.45,
        );
        if (jumpLand) {
          const sw = WEAPONS[f.weapon] || WEAPONS.katana;
          if (this._jc) this._jc[f.id] = null;
          this.burst(f.x, FLOOR - 4, 16, [sw.color, sw.color2 || '#ffffff', '#ffe0b0'], 0.9);
          this.burst(f.x, FLOOR - 4, 8, ['#fff6e0', sw.color2 || '#ffffff'], 1.35, 'shard');
          this.ring(f.x, FLOOR - 4, sw.color, 136, 0.32, 5);
          this.ring(f.x, FLOOR - 4, '#ffffff', 80, 0.22, 3);
          this.impactStar(f.x, FLOOR - 10, sw.color2 || '#ffffff', 42);
          this.speedLines(f.x, FLOOR - 8, 10, '#ffe4bd', 0.22);
          this.shake = Math.max(this.shake, 9);
          this.zoom = Math.max(this.zoom, 0.026);
        }
        break;
      }
      case 'dash':
        this.burst(f.x, FLOOR - f.y - 1, 18, cyan, 0.45);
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
      case 'blink': {
        // v14：闪身斩/瞬移——在「瞬移前位置」画暗烟 + 剪影残影 + 闪现线；落点由 slash(blinkcut) 画背刺弧。
        const wb = WEAPONS[f.weapon] || WEAPONS.katana;
        const isCut = f.attack === 'blinkcut' || f.attack === 'blinkCut' || !!(attacks[f.attack] && attacks[f.attack].blink);
        const wc = isCut ? wb.color : '#b48cff';
        const wc2 = isCut ? wb.color2 || '#ffffff' : '#e8d6ff';
        const oldX = this.prevX && typeof this.prevX[f.id] === 'number' ? this.prevX[f.id] : null;
        const fromX = oldX != null && Math.abs(oldX - f.x) > 2 ? oldX : f.x - 42 * (f.face || 1);
        const cy = fy - 58 * this.sy;
        this.burst(fromX, cy, isCut ? 34 : 24, isCut ? ['#1a0f26', '#3b2a5a', wc, '#e8d6ff'] : ['#b48cff', '#e8d6ff', '#5a2a9a'], 1.15);
        if (isCut) this.burst(fromX, cy, 10, ['#0d0814', '#241638', '#b48cff'], 1.35, 'shard');
        this.ring(fromX, cy, isCut ? '#7a4bd6' : '#c9a3ff', isCut ? 104 : 84, 0.3, 4);
        if (isCut) {
          // 原位暗影残影（翻转身体，随 t 淡出）
          const art = this.art[f.id] && this.art[f.id][4];
          if (art) this.trails.push({ x: fromX, y: f.y || 0, art, dir: -(f.face || 1), t: 0.24, wp: null, dark: true });
          // 闪现线：旧位置 → 落点 + 落点小环/速度线
          this.bolt(fromX, cy, f.x, cy, wc, 0.13);
          this.speedLines(f.x, fy - 62 * this.sy, 10, wc, 0.2);
          this.ring(f.x, fy - 62 * this.sy, wc, 72, 0.24, 3);
          this.ring(f.x, fy - 62 * this.sy, wc2, 40, 0.18, 2);
          this.burst(f.x, cy, 12, ['#1a0f26', wc, wc2], 0.9);
          this.flash = Math.max(this.flash, 0.17);
          this.shake = Math.max(this.shake, 5);
        } else {
          this.flash = Math.max(this.flash, 0.12);
        }
        break;
      }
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
        const slowWarn = !!(attacks[f.attack] && attacks[f.attack].slow);
        const tone = label === '投' ? '#ffd6a8' : label === '突' ? '#c8f0ff' : label === '反' ? '#ffe2b8' : '#fff4d9';
        this.label(f, label, tone, label === '突' ? (slowWarn ? 0.72 : 0.5) : slowWarn ? 0.95 : 0.62, label !== '突' || slowWarn);
        if (label === '投') this.ring(f.x + 26 * f.face, fy - 62 * this.sy, '#ff9b6a', 62, 0.3, 3);
        if (label === '突') this.ring(f.x + 26 * f.face, fy - 62 * this.sy, '#8fe6ff', slowWarn ? 86 : 54, slowWarn ? 0.42 : 0.26, slowWarn ? 5 : 3);
        if (slowWarn) {
          // v14 慢刀起手：外扩警示环 + 地面警示环（看到大环就知道是慢刀：可弹反/闪避/识破，别硬挡）。
          this.ring(f.x + 22 * f.face, fy - 62 * this.sy, '#ffcf6a', 116, 0.42, 5);
          this.ring(f.x, FLOOR - 4, '#ff5a2e', 96, 0.36, 3);
        }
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
        const self = !f.id;
        // v14：敌方「破势」→ 长僵直、可处决；己方若被 send('stagger') 也走同一表现（标签改「失衡」），不报错。
        this.burst(f.x, sy, 48, self ? ['#e6f8ff', '#8fe6ff', '#ffd27a'] : ['#fff3c0', '#ffb14a', '#ff6a3a'], 1.45);
        this.burst(f.x, sy, 20, self ? ['#ffffff', '#c8f4ff'] : ['#ffe9b0', '#ffd27a'], 1.7, 'shard');
        this.ring(f.x, sy, self ? '#8fe6ff' : '#ffd27a', 150, 0.42, 7);
        this.ring(f.x, sy, '#ffffff', 100, 0.3, 3);
        this.shake = Math.max(this.shake, 15);
        this.flash = Math.max(this.flash, 0.3);
        this.zoom = Math.max(this.zoom, 0.058);
        this.impactStar(f.x, sy, self ? '#c8f4ff' : '#ffd27a', 72);
        this.speedLines(f.x, sy, 18, self ? '#d2fbff' : '#ffe9a8', 0.34);
        this.label(f, self ? '失衡' : '破势', self ? '#c8f4ff' : '#ffe9a8', 1.0, true);
        if (!self) this.label(f, '可处决 · J', '#ffd27a', 0.86);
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
          (ta && f.act === 'attack' && ['chop', 'cleave', 'sweep', 'heavy', 'breaker', 'diag', 'fastDiag', 'slowDiag', 'crouch', 'fastCrouch', 'jumpcut', 'blinkcut', 'fastCut', 'slowCut'].includes(f.attack) && f.age >= ta.wind && f.age < ta.wind + ta.live) ||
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
    // v14：记录本帧结束时的位置；下一帧若发生 blink 瞬移（duel.tick 内 send('blink')），
    // 事件里用 prevX 还原「瞬移前位置」来画残影/黑烟/闪现线。
    if (d && d.units) this.prevX = [d.units[0].x, d.units[1].x];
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
      t = this.clock;
    const a = attacks[f.attack];
    // v14：记录最近一次跳斩时刻/高度，供落地事件（攻击可能已收招）识别「跳斩落地」。
    if (a && f.act === 'attack' && f.attack === 'jumpcut') {
      this._jc = this._jc || {};
      this._jc[f.id] = { t: this.clock, y: f.y || 0 };
    }
    const frame = visualPose(f);
    const art = this.art[f.id][frame];
    const breath = frame === 0 ? Math.round(Math.sin(t * 3.9 + f.id * 3) * 1.6) : 0;
    const hop = f.act === 'run' && !f.y ? Math.round(4 * Math.abs(Math.sin(f.walk * 28))) : 0;
    c.save();
    c.translate(Math.round(f.x), Math.round(FLOOR - f.y) - hop);
    c.scale(f.face * this.sx, this.sy);
    // v13：按动作类型给身体一个前冲/压低/后坐的位移（只影响画面；判定仍按 f.x），让连招的每一招体感不同。
    // v14：新增斜斩/回身/蹲/跳/闪身；慢刀前冲更重，快刀更轻；蹲斩身体下压 8–10px。
    if (a && f.act === 'attack') {
      const mv = moveOf(f, a);
      const tt = clamp((f.age - a.wind) / Math.max(0.04, a.live), 0, 1);
      const e = easeOut(tt);
      const k = mv.kind;
      const slowM = !!a.slow;
      const fastM = !!a.fast;
      if (k === 'slash' || k === 'twin' || k === 'hook' || k === 'twinhook' || k === 'fan' || k === 'fanthrow' || k === 'fanult' || k === 'wave') {
        c.translate((slowM ? 15 : fastM ? 7 : 10) * e, 0);
      } else if (k === 'diag') {
        c.translate((slowM ? 15 : fastM ? 9 : 12) * e, 0);
      } else if (k === 'backhand') {
        c.translate((slowM ? 12 : 8) * e, 0);
      } else if (k === 'crouch') {
        c.translate(4 * e, (fastM ? 8 : 9) * (0.35 + 0.65 * e));
      } else if (k === 'jumpcut') {
        c.translate(8 * e, 0);
      } else if (k === 'blinkcut') {
        c.translate(12 * e, 0);
      } else if (k === 'sweep' || k === 'twinsweep' || k === 'hooksweep') {
        c.translate(13 * e, 5 * e);
      } else if (k === 'thrust' || k === 'twinthrust' || k === 'thrustult') {
        c.translate((slowM ? 22 : 18) * e, 0);
      } else if (k === 'overhead' || k === 'smash' || k === 'smashult' || k === 'solarult' || k === 'ultslash') {
        c.translate((slowM ? 11 : 7) * e, 2 * e);
      } else if (k === 'uppercut') {
        c.translate(8 * e, -5 * Math.sin(tt * Math.PI));
      } else if (k === 'spin' || k === 'spinult') {
        c.translate(10 * e, 0);
      } else if (k === 'shoot' || k === 'shootbig' || k === 'shootult') {
        c.translate(-3 * (1 - e), 0);
      } else if (k === 'dive') {
        c.translate(6 * e, 0);
      }
    }
    const w = WEAPONS[f.weapon] || WEAPONS.katana;
    const wc = w.color,
      wc2 = w.color2 || '#ffffff';
    if (f.id && this.awake) this.scenery.aura(this, f);
    if (f.act === 'dash') c.globalAlpha = 0.62;
    if (f.act === 'stun') c.translate(Math.sin(f.age * 32) * 2, 0);
    // v14：慢刀蓄力（红/金大环 + 旋转刻度 + 上升火星 + 抖动）；越接近落刀越亮，读招清晰。
    if (a && f.age < a.wind && a.slow) {
      const pw = clamp(f.age / a.wind, 0, 1);
      const tone = a.warn === '突' ? '#6fe0ff' : a.warn === '破' ? '#ff5a2e' : '#ffcf6a';
      const gold = '#ffe08a';
      this.glow(0, -64, 82 + 56 * pw, tone + 'bb');
      this.glow(0, -64, 40 + 30 * pw, gold + 'dd');
      c.save();
      // 暗色衬底大环：在亮背景（日轮/蚀日）上也能看清「慢刀蓄力」。
      c.globalCompositeOperation = 'source-over';
      c.strokeStyle = 'rgba(26,8,14,0.62)';
      c.lineWidth = 9 + 7 * pw;
      c.beginPath();
      c.ellipse(0, -64, 126 - 68 * pw, (126 - 68 * pw) * 0.82, 0, 0, TAU);
      c.stroke();
      c.beginPath();
      c.ellipse(0, -64, 156 - 62 * pw, (156 - 62 * pw) * 0.8, 0, 0, TAU);
      c.stroke();
      c.beginPath();
      c.ellipse(0, 0, 74 - 22 * pw, 11, 0, 0, TAU);
      c.stroke();
      c.globalCompositeOperation = 'lighter';
      // 收缩大环（由大到小汇聚到身体）
      c.strokeStyle = tone;
      c.globalAlpha = 0.45 + 0.55 * pw;
      c.lineWidth = 5 + 4.5 * pw;
      c.beginPath();
      c.ellipse(0, -64, 122 - 68 * pw, (122 - 68 * pw) * 0.82, 0, 0, TAU);
      c.stroke();
      c.strokeStyle = gold;
      c.globalAlpha = 0.4 + 0.55 * pw;
      c.lineWidth = 3 + 2 * pw;
      c.beginPath();
      c.ellipse(0, -64, 152 - 62 * pw, (152 - 62 * pw) * 0.8, 0, 0, TAU);
      c.stroke();
      // 内圈金环 + 地面环
      c.strokeStyle = '#fff6d8';
      c.globalAlpha = 0.35 + 0.45 * pw;
      c.lineWidth = 2.4;
      c.beginPath();
      c.ellipse(0, -64, 86 - 44 * pw, (86 - 44 * pw) * 0.86, 0, 0, TAU);
      c.stroke();
      c.strokeStyle = tone;
      c.globalAlpha = 0.55 + 0.4 * pw;
      c.lineWidth = 3.4;
      c.beginPath();
      c.ellipse(0, 0, 72 - 22 * pw, 10, 0, 0, TAU);
      c.stroke();
      // 旋转蓄力刻度（4 段弧，越近落刀转得越快）
      for (let i = 0; i < 4; i++) {
        const a0 = t * (2.4 + pw * 4.6) + i * (TAU / 4);
        c.strokeStyle = i % 2 ? gold : tone;
        c.globalAlpha = 0.55 + 0.4 * pw;
        c.lineWidth = 5 + 2.6 * pw;
        c.beginPath();
        c.arc(0, -64, 44 + 32 * pw + i * 7, a0, a0 + 1.05);
        c.stroke();
      }
      if (!lowMotion) {
        // 环绕火星 + 垂直上升粒子（低动态下省略粒子，仅保留大环）
        for (let i = 0; i < 14; i++) {
          const aa = i * 0.63 + t * 0.9;
          const rr = 28 + ((t * 96 + i * 23) % 78);
          c.fillStyle = i % 2 ? gold : tone;
          c.globalAlpha = (0.35 + 0.6 * pw) * (1 - rr / 118);
          c.fillRect(Math.cos(aa) * rr, -64 + Math.sin(aa) * rr * 0.8 - ((t * 42 + i * 9) % 24), 2.5 + pw * 2.5, 2.5 + pw * 2.5);
        }
        for (let i = 0; i < 10; i++) {
          const xx = -54 + i * 12;
          const yy = -6 - ((t * 130 + i * 31) % 118);
          c.fillStyle = i % 2 ? '#ffd27a' : tone;
          c.globalAlpha = 0.42 + 0.5 * pw;
          c.fillRect(xx + Math.sin(i * 2.1 + t * 4.2) * 7, yy, 2.5, 6 + pw * 7);
        }
        // 向心汇聚的短光刺（读招：力量向武器汇聚）
        for (let i = 0; i < 6; i++) {
          const aa = i * (TAU / 6) + t * 1.4;
          const r1 = 96 - 32 * pw,
            r0 = r1 - 16 - 10 * pw;
          fxLine(c, Math.cos(aa) * r0, -64 + Math.sin(aa) * r0 * 0.82, Math.cos(aa) * r1, -64 + Math.sin(aa) * r1 * 0.82, i % 2 ? gold : tone, 2.6, 0.5 + 0.4 * pw);
        }
      }
      c.restore();
      // 抖动：越接近落刀越明显
      if (pw > 0.32) c.translate(Math.round(Math.sin(t * 88) * (0.9 + 2.4 * pw)), Math.round(Math.cos(t * 71) * 0.7 * pw));
    } else if (a && f.age < a.wind && (a.armor || a.ult || a.unblockable)) {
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
    // v14：回身斩的翻转虚影（先于本体绘制；慢回身斩更明显）；低动态下省略
    if (a && f.act === 'attack' && !lowMotion && f.age >= a.wind - 0.02) {
      const mvG = moveOf(f, a);
      if (mvG.kind === 'backhand') {
        const ttG = clamp((f.age - a.wind) / Math.max(0.05, a.live), 0, 1);
        const ea = easeOut(ttG);
        c.save();
        c.globalAlpha = (a.slow ? 0.42 : 0.32) * (1 - ea * 0.45);
        c.translate(-28 - 10 * ea, 0);
        c.scale(-1, 1);
        c.drawImage(art.frame, -art.x, -art.y);
        c.restore();
        c.save();
        c.globalAlpha = (a.slow ? 0.22 : 0.15) * (1 - ea * 0.45);
        c.translate(16 + 8 * ea, 0);
        c.drawImage(art.frame, -art.x, -art.y);
        c.restore();
      }
    }
    c.drawImage(art.frame, -art.x, -art.y + breath, art.frame.width, art.frame.height - breath);
    if (f.glow > 0) {
      c.globalAlpha = f.glow * 6;
      c.drawImage(art.white, -art.x, -art.y);
      c.globalAlpha = 1;
    }
    // —— v12：手持武器道具（玩家当前武器 / 各 Boss 本关武器；训练木桩不画）——
    const wp = weaponPose(this, f, frame, a);
    if (wp) {
      if (frame === 0) wp.y += breath;
      if (wp.ghosts) {
        for (let g = wp.ghosts; g >= 1; g--) {
          const gh = { ...wp, ang: wp.ang - g * 0.46, ghosts: 0 };
          c.save();
          c.globalAlpha = (0.22 * (wp.ghosts - g + 1)) / wp.ghosts;
          drawWeaponLocal(this, c, gh, 0);
          c.restore();
        }
      }
      drawWeaponLocal(this, c, wp, f.glow > 0 ? Math.min(1, f.glow * 6) : 0);
      // 弓/弩蓄力：搭箭微光 + 拉满提示（玩家与 Boss 共用）
      if (a && f.act === 'attack' && f.age < a.wind) {
        const mv = moveOf(f, a);
        if (mv.kind === 'shoot' || mv.kind === 'shootbig' || mv.kind === 'shootult') {
          const k = clamp(f.age / Math.max(0.01, a.wind), 0, 1);
          const u = BODY_K[f.id] ?? 1;
          const hx = 58 * u,
            hy = -76 * u;
          this.glow(hx + 14, hy, 14 + 22 * k, wc + 'cc');
          if (k > 0.32 || a.ult || mv.kind === 'shootbig') {
            fxArrow(c, hx + 20 + 8 * k, hy, w, { big: mv.kind === 'shootbig' || !!a.ult, kind: w.id === 'suzaku' ? 'bolt' : 'arrow', alpha: 0.5 + 0.45 * k, trail: 18 + 34 * k });
          }
          this.glow(hx + 12, hy, 30 + 34 * k, wc2 + '99');
          if (k > 0.5 && (mv.kind === 'shootbig' || a.ult)) fxRingLocal(c, hx + 10, hy, 18 + 40 * k, 18 + 40 * k, wc2, 2.4, (k - 0.5) * 1.4);
        }
      }
    }
    // 待机时武器流光（沿武器尖端移动）
    if (frame === 0 && (!f.id || this.id <= 0)) {
      const u = (t * 0.46 + f.id * 0.56) % 1,
        shine = 1 - Math.abs(u * 2 - 1);
      let x = f.id ? 25 + 64 * u : 24 + 55 * u;
      let y = f.id ? -62 - 52 * u + Math.sin(u * Math.PI) * 4 : -60 - 51 * u + Math.sin(u * Math.PI) * 2;
      if (wp) {
        const L = wp.target;
        x = lerp(wp.x, wp.x + Math.cos(wp.ang) * L * 0.86, u);
        y = lerp(wp.y, wp.y + Math.sin(wp.ang) * L * 0.86, u);
      }
      c.globalCompositeOperation = 'lighter';
      this.glow(x, y + breath, 12, wc + '8a');
      if (shine > 0.48) {
        const len = Math.round((shine - 0.48) * 13);
        c.fillStyle = wc2;
        c.fillRect(Math.round(x - len), Math.round(y + breath), len * 2 + 1, 1);
        c.fillRect(Math.round(x), Math.round(y + breath - len), 1, len * 2 + 1);
      }
      c.globalCompositeOperation = 'source-over';
    }
    if (f.act === 'block' && f.guardWindow > 0) this.glow(17, -65, 44, '#6affffac');
    if ((f.id || (a && a.slow)) && a && f.age < a.wind && (!lowMotion || a.slow)) {
      // 起手刀光：落在武器尖端，方便读招。
      // v13：快招从第一帧就亮，慢招在落下前约 0.3 秒出现；
      // v14：慢刀 lead 提前到 ~0.5s 且更大（外加刀尖双环），快刀更小更短。
      const left = a.wind - f.age;
      const lead = a.slow ? Math.min(0.55, a.wind * 0.7) : Math.min(0.2, a.wind * 0.8);
      const sharp = a.slow ? 5.6 : a.fast ? 13 : 11;
      const baseSize = a.slow ? 26 : a.fast ? 11 : 15;
      // v14：慢刀刀尖闪光提前到 ~0.5s 出现，并保持/增大到落刀（不再中途熄灭）；普通/快刀仍是短促一瞬。
      const fac = a.slow
        ? left > lead
          ? Math.max(0, 1 - (left - lead) * sharp)
          : Math.min(1.3, 1 + 0.35 * (1 - left / Math.max(0.01, lead)))
        : Math.max(0, 1 - Math.abs(left - lead) * sharp);
      const size = Math.round(baseSize * fac);
      if (size > 0) {
        let x = frame === 3 ? -16 : 22,
          y = frame === 3 ? -131 : -114;
        if (wp) {
          x = wp.x + Math.cos(wp.ang) * wp.target * 0.92;
          y = wp.y + Math.sin(wp.ang) * wp.target * 0.92;
          if (y > -22) y = -22;
          if (y < -160) y = -160;
        }
        const glint = a.warn === '突' ? '#5ad8ff' : a.warn ? '#ff5a2e' : '#ffae37';
        this.glow(x, y, size * 2, glint + 'f7');
        c.fillStyle = a.warn === '突' ? '#e6f8ff' : a.warn ? '#ffe6cc' : '#fffcd6';
        c.fillRect(x - size, y - 1, size * 2, 2);
        c.fillRect(x - 1, y - size, 2, size * 2);
        if (a.slow) {
          const k = clamp(1 - left / Math.max(0.01, a.wind), 0, 1);
          // 斜向十字星 + 双环：慢刀起手更醒目
          c.save();
          c.translate(x, y);
          c.rotate(Math.PI / 4);
          c.fillStyle = 'rgba(255,246,216,0.9)';
          c.fillRect(-size * 0.72, -1.4, size * 1.44, 2.8);
          c.fillRect(-1.4, -size * 0.72, 2.8, size * 1.44);
          c.restore();
          fxRingLocal(c, x, y, size * 2.2 + 10 * k, size * 2.2 + 10 * k, glint, 2.4, 0.6 * k);
          fxRingLocal(c, x, y, size * 3.2 + 20 * k, size * 3.2 + 20 * k, '#fff6d8', 1.6, 0.45 * k);
        }
      }
    }
    if (a && !(a.ult && f.hit) && f.age >= a.wind - 0.018 && f.age < a.wind + a.live + 0.085) {
      this.slash(f, a, clamp((f.age - a.wind + 0.018) / (a.live + 0.103), 0, 1));
    }
    c.restore();
  }
// —— 每个招式的挥砍 / 轨迹 / 冲击。actor 已把坐标系设为「脚底原点、面向镜像」——
  slash(f, a, p) {
  const c = this.ctx;
  const w = WEAPONS[f.weapon] || WEAPONS.katana;
  const pal = weaponPalette(w);
  const c1 = w.color || '#8ee8ff',
    c2 = w.color2 || '#ffffff';
  const mv = moveOf(f, a);
  const kind = mv.kind;
  const fam = w.family;
  // v14：快慢刀标志（来自 attacks[key].slow/.fast）；慢刀整体更重更大、快刀更短更轻。
  const slow = !!a.slow,
    fast = !!a.fast;
  const warnTone = a.warn === '突' ? '#6fe0ff' : a.warn === '破' ? '#ff5a2e' : '#ffcf6a';
  const big = a.ult ? 1.26 : slow ? 1.12 : 1;
  const unit = BODY_K[f.id] ?? 1;
  const u = unit;
  const arcFx = (o, pp = p) => {
    const opt = { ...o, p: pp, pal: o.pal || pal };
    const res = fxArc(c, opt);
    if (res && res.pts && res.pts.length)
      fxAccent(c, w, { kind, p: pp, pts: res.pts, head: [res.hx, res.hy], arc: opt, big: big * (o.big || 1) });
    return res;
  };

  if (kind === 'diag') {
    // v14 斜斩：斜向大弧（-1.16→0.64，椭圆倾斜约 40°）+ 斜劈速度线；慢版更大更厚并裂地，快版更短。
    const r = (slow ? 196 : fast ? 150 : 176) * (fam === 'heavy' ? 1.06 : 1);
    const base = { cx: 0, cy: -60, r, hh: slow ? 88 : fast ? 46 : 68, a0: -1.16, a1: slow ? 0.72 : 0.64, thick: slow ? 68 : fast ? 40 : 54, tilt: -0.55 };
    arcFx(base, clamp(p * (fast ? 1.16 : 1), 0, 1));
    if (slow) {
      arcFx({ ...base, r: r - 28, hh: base.hh - 16, thick: 30, tilt: -0.63, alpha: 0.86 }, clamp(p * 1.2 - 0.1, 0, 1));
      fxGround(c, 84 * u, p, w, { big: 1.22 });
      if (p > 0.45) {
        const q = clamp((p - 0.45) / 0.55, 0, 1);
        fxRingLocal(c, 94 * u, -46, 22 + 70 * q, 15 + 44 * q, warnTone, 3.2, clamp(1.3 - p, 0, 1));
        fxRingLocal(c, 94 * u, -46, 12 + 38 * q, 8 + 22 * q, c2, 2.2, clamp(1.15 - p, 0, 1));
        for (let i = 0; i < 4; i++) fxSpark(c, 80 + i * 20, -84 + i * 14, 7 + (i % 2) * 4, i % 2 ? c2 : warnTone);
      }
    } else if (!fast && p > 0.6) fxDust(c, 70 * u, p, c1, 4, 80);
    // 斜向速度线（跟随 -0.55 斜角）
    const nL = fast ? 2 : slow ? 5 : 4;
    for (let i = 0; i < nL; i++) fxLine(c, 18 + i * 10, -102 + i * 15, 112 + i * 8, -52 + i * 13, c2, fast ? 1.6 : 2.2, (fast ? 0.42 : 0.5) * (1 - p));
    if (fast) for (let i = 0; i < 2; i++) fxLine(c, -10 - i * 8, -84 + i * 14, 56 + i * 9, -64 + i * 12, c2, 1.6, 0.45 * (1 - p));
  } else if (kind === 'backhand') {
    // v14 回身斩：身后低弧（从背后扫出）+ 反向大弧（绕身到前）＋翻转虚影（actor 里画）；慢版更大并震地。
    const r = slow ? 198 : fast ? 160 : 178;
    const hh = slow ? 86 : fast ? 60 : 74;
    const thick = slow ? 68 : fast ? 42 : 54;
    // 主弧：由身后上方绕过身侧扫到身前（反向宽弧）
    arcFx({ cx: 0, cy: -58, r, hh, a0: -2.35, a1: 0.36, thick, tilt: -0.26 }, clamp(p * 1.02, 0, 1));
    // 身后低弧：从背后扫向身前，强调「回身」
    arcFx({ cx: -8, cy: -54, r: r * 0.84, hh: hh * 1.04, a0: 2.92, a1: 1.0, thick: thick * 0.7, tilt: 0.34 }, clamp(p * 1.12, 0, 1));
    // 转身风 / 反向速度线
    for (let i = 0; i < (fast ? 2 : 4); i++) fxLine(c, -82 + i * 9, -94 + i * 13, 34 + i * 10, -86 + i * 13, c2, 1.9, 0.4 * (1 - p));
    if (slow) {
      fxGround(c, 84 * u, p, w, { big: 1.3 });
      if (p > 0.42) {
        const q = clamp((p - 0.42) / 0.58, 0, 1);
        fxRingLocal(c, 26 * u, -58, 34 + 82 * q, 28 + 62 * q, c2, 3.4, clamp(1.3 - p, 0, 1));
        fxRingLocal(c, 26 * u, -58, 58 + 104 * q, 48 + 84 * q, warnTone, 2.6, clamp(1.12 - p, 0, 1) * 0.85);
        for (let i = 0; i < 4; i++) fxSpark(c, -54 + i * 36, -96 - i * 8, 7 + (i % 2) * 4, i % 2 ? c2 : warnTone);
      }
      for (let i = 0; i < 3; i++) {
        const aa = Math.PI - 0.5 + i * 0.3 - p * 1.1;
        fxArc(c, { cx: 0, cy: -56, r: r * 0.64, hh: hh * 0.8, a0: aa, a1: aa + 0.8, thick: 18, tilt: 0.2, pal, p: 0.6, grow: 1, alpha: 0.55 * (1 - p) });
      }
    } else if (p > 0.5) {
      fxDust(c, 78 * u, p, c1, fast ? 3 : 5, 100);
      fxRingLocal(c, 18 * u, -58, 22 + 44 * (p - 0.5), 20 + 34 * (p - 0.5), c2, 2.4, clamp(1.35 - p * 1.2, 0, 1) * 0.8);
    }
  } else if (kind === 'crouch') {
    // v14 蹲斩：贴地低平短弧 + 地面尘（与 sweep 的大横掠区分：更短、更低、身体压低）。
    const r = fast ? 134 : 152;
    arcFx({ cx: 0, cy: -26, r, hh: fast ? 20 : 26, a0: -0.95, a1: 0.98, thick: fast ? 34 : 42, tilt: 0.02 });
    arcFx({ cx: 0, cy: -20, r: r * 0.72, hh: 16, a0: -0.8, a1: 0.86, thick: 18, tilt: 0.06 }, clamp(p * 1.18, 0, 1));
    for (let i = 0; i < 4; i++) fxLine(c, 20 + i * 10, -14 + i * 3, 94 + i * 8, -12 + i * 3, c2, 2, 0.5 * (1 - p));
    for (let i = 0; i < 5; i++) fxLine(c, 10 + i * 10, -8, r * 0.82, -8, c1, 2.6, 0.45 * (1 - p));
    fxDust(c, 52 * u, p, c1, 7, 110);
    if (p > 0.35) fxDust(c, 96 * u, p, c1, 5, 70);
    fxRingLocal(c, 62 * u, -8, 16 + 44 * p, 5 + 12 * p, c2, 2.2, clamp(1.35 - p * 1.2, 0, 1) * 0.8);
    if (fast) for (let i = 0; i < 2; i++) fxLine(c, -14 - i * 8, -30 + i * 8, 60 + i * 10, -26 + i * 8, c2, 1.6, 0.5 * (1 - p));
  } else if (kind === 'jumpcut') {
    // v14 跳斩：空中下劈大弧 + 下坠线 + 落点（地面在 actor 局部 y=air 处）尘环/冲击；
    // 起跳/落地由物理处理，event('land') 补落地大尘环（用 _jc 兜底识别）。
    const air = Math.max(0, f.y || 0);
    arcFx({ cx: 0, cy: -46, r: 174, hh: 94, a0: -1.9, a1: 1.22, thick: 58, tilt: -0.08 });
    for (let i = 0; i < 5; i++) fxLine(c, -44 + i * 20, -128, -36 + i * 22, -18, c2, 2, 0.42 * (1 - p));
    if (p < 0.5) fxLine(c, 0, -164, 0, -6, c2, 2.6, 0.35 * (1 - p));
    // 落点（地面）效果：翻译到 local y=air
    c.save();
    c.translate(0, air);
    fxGround(c, 72 * u, Math.max(p, 0.62), w, { big: 1.16 });
    if (p > 0.42) {
      const q = clamp((p - 0.42) / 0.58, 0, 1);
      fxRingLocal(c, 72 * u, -2, 24 + 98 * q, 8 + 28 * q, c1, 4, clamp(1.3 - q, 0, 1));
      fxRingLocal(c, 72 * u, -2, 14 + 60 * q, 5 + 16 * q, c2, 2.4, clamp(1.15 - q, 0, 1));
    }
    if (air < 110) fxDust(c, 66 * u, p, c1, 8, 130);
    if (air < 40 && p > 0.3) fxRingLocal(c, 64 * u, -3, 18 + 74 * p, 6 + 20 * p, c2, 3, clamp(1.2 - p, 0, 1));
    c.restore();
  } else if (kind === 'blinkcut') {
    // v14 闪身斩：瞬移（event('blink') 画原位残影/黑烟）后，落点以背刺斜弧 + 贯穿细线 + 闪现竖线出手。
    arcFx({ cx: 0, cy: -60, r: 168, hh: 58, a0: -1.32, a1: 0.5, thick: 40, tilt: -0.52 });
    arcFx({ cx: 0, cy: -60, r: 142, hh: 44, a0: 0.62, a1: -0.9, thick: 24, tilt: 0.34, pal: ['rgba(30,16,48,0.55)', 'rgba(88,52,150,0.8)', '#e8d6ff'] }, clamp(p * 1.15 - 0.08, 0, 1));
    fxBeam(c, 26 * u, -68 * u, 26 * u + 150 * u * easeOut(clamp(p * 2.4, 0, 1)), -68 * u, c1, c2, 4.5, 0.95, true);
    if (p < 0.5) {
      fxLine(c, 2, -150, 2, 14, c2, 2.6, 0.6 * (1 - p * 2));
      fxGlow(c, 0, -64, 56, '#b48cff88', 0.7 * (1 - p * 2));
    }
    for (let i = 0; i < 5; i++) fxLine(c, -38 - i * 9, -98 + i * 12, 24, -86 + i * 12, '#b48cff', 2, 0.5 * (1 - p));
    for (let i = 0; i < 6; i++) fxDiamond(c, 40 + Math.sin(i * 2.6 + p * 5) * 44, -70 + Math.cos(i * 1.9) * 34, 3 + (i % 2), i % 2 ? '#1a0f26' : c2, i + p * 3, 0.72 * (1 - p));
    fxDust(c, 74 * u, p, c1, 5, 90);
    if (p > 0.4) fxRingLocal(c, 80 * u, -58, 18 + 54 * (p - 0.4), 16 + 40 * (p - 0.4), c2, 2.6, clamp(1.4 - p * 1.2, 0, 1));
  } else if (kind === 'slash' || kind === 'twin') {
    const isTwin = kind === 'twin';
    // 重横斩（hcut）/大斜斩：更宽、更厚、带地面尘与气环；普通横斩保持干净利落。
    const heavySlash = !isTwin && (!!mv.heavy || (fam === 'heavy' && !mv.counter));
    // v13 低平宽弧；v14 慢横斩更大更厚、快横斩更窄更短。
    const r = isTwin ? 150 : mv.counter ? 182 : slow ? 200 : fast ? 146 : mv.wide ? 190 : heavySlash ? 180 : 168;
    const base = {
      cx: 0,
      cy: -56,
      r,
      hh: isTwin ? 42 : mv.counter ? 74 : slow ? 66 : fast ? 34 : mv.wide ? 56 : heavySlash ? 50 : 44,
      a0: -0.72,
      a1: 0.72,
      thick: isTwin ? 36 : mv.counter ? 58 : slow ? 76 : fast ? 36 : mv.wide ? 66 : heavySlash ? 60 : 50,
      tilt: -0.1,
    };
    if (isTwin) {
      arcFx(base);
      const a2 = { ...base, a0: 0.76, a1: -0.72, hh: 34, r: r - 16, thick: 28, tilt: 0.14 };
      arcFx(a2, clamp(p * 1.12 - 0.06, 0, 1));
    } else {
      arcFx(base);
      for (let i = 0; i < 2; i++) fxLine(c, 16 + i * 10, -74 + i * 13, 106 + i * 12, -70 + i * 13, c2, 2, 0.4 * (1 - p));
      if (mv.counter) {
        arcFx(
          { ...base, r: r + 16, hh: base.hh + 8, thick: 14, a0: -1.26, a1: 0.96, tilt: -0.38, pal: [rgba('#ffffff', 0.35), rgba('#ffffff', 0.78), '#ffffff'] },
          clamp(p * 1.05, 0, 1),
        );
        fxRingLocal(c, 42, -64, 36 + 62 * p, 30 + 48 * p, '#ffffff', 3, clamp(1.4 - p * 1.2, 0, 1));
        for (let i = 0; i < 5; i++) fxLine(c, -34 - i * 8, -98 + i * 13, 42 + i * 7, -98 + i * 13, c2, 1.6, 0.5 * (1 - p));
      }
    }
    if (mv.fast) {
      for (let i = 0; i < 3; i++) fxLine(c, -6 - i * 8, -84 + i * 16, 66 + i * 10, -84 + i * 16, c2, 1.6, 0.45 * (1 - p));
    }
    if (slow) {
      // 慢横斩：更大弧 + 地面尘/裂地 + 落点气环（和快刀形成明显快慢对比）。
      fxGround(c, 88 * u, p, w, { big: 1.3 });
      if (p > 0.42) {
        const q = clamp((p - 0.42) / 0.58, 0, 1);
        fxRingLocal(c, 98 * u, -44, 26 + 84 * q, 16 + 48 * q, c2, 3.4, clamp(1.3 - p, 0, 1));
        fxRingLocal(c, 98 * u, -44, 14 + 48 * q, 9 + 26 * q, warnTone, 2.4, clamp(1.15 - p, 0, 1));
        for (let i = 0; i < 4; i++) fxSpark(c, 86 + i * 22, -74 + i * 10, 7 + (i % 2) * 4, i % 2 ? c2 : warnTone);
      }
      for (let i = 0; i < 5; i++) fxLine(c, 26 + i * 12, -104 + i * 12, 128 + i * 10, -86 + i * 12, c2, 2.2, 0.46 * (1 - p));
    } else if (heavySlash || mv.wide) {
      // 重横斩：地面被刀风带起的尘与前方气环，和「重劈」的竖向落点冲击区分开。
      fxDust(c, 74 * u, p, c1, heavySlash ? 7 : 6, 130);
      if (p > 0.45) {
        const q = clamp((p - 0.45) / 0.55, 0, 1);
        fxRingLocal(c, 92 * u, -38, 18 + 64 * q, 12 + 38 * q, c2, 2.8, clamp(1.35 - p * 1.25, 0, 1));
        fxRingLocal(c, 92 * u, -38, 10 + 38 * q, 8 + 22 * q, c1, 2, clamp(1.2 - p * 1.2, 0, 1));
      }
      for (let i = 0; i < 4; i++) fxLine(c, 30 + i * 12, -96 + i * 12, 116 + i * 10, -84 + i * 12, c2, 2, 0.42 * (1 - p));
    }
  } else if (kind === 'overhead') {
    const heavy = !!mv.heavy;
    const bigO = slow ? 1.16 : 1;
    const arc = { cx: 0, cy: -62, r: (heavy ? 168 : 150) * bigO, hh: (heavy ? 98 : 88) * bigO, a0: -1.96, a1: 1.22, thick: (heavy ? 58 : 46) * bigO, tilt: -0.06 };
    arcFx(arc, clamp(p * (slow ? 1.06 : 1), 0, 1));
    if (slow) {
      // 慢重劈：更宽的双层弧 + 落点大冲击/裂地 + 气环 + 飞溅碎屑（与快刀形成明显对比）。
      arcFx({ ...arc, r: arc.r - 30, hh: arc.hh - 16, thick: 36, tilt: 0.12, alpha: 0.88 }, clamp(p * 1.2 - 0.1, 0, 1));
      fxGround(c, 90 * u, p, w, { big: 1.48 });
      if (p > 0.46) {
        const q = clamp((p - 0.46) / 0.54, 0, 1);
        fxRingLocal(c, 92 * u, -4, 26 + 128 * q, 9 + 34 * q, c2, 4.4, clamp(1.3 - q, 0, 1));
        fxRingLocal(c, 92 * u, -4, 16 + 78 * q, 6 + 20 * q, warnTone, 2.8, clamp(1.15 - q, 0, 1));
        for (let i = 0; i < 7; i++) {
          const aa = -2.7 + i * 0.46;
          fxLine(c, 90 * u + Math.cos(aa) * 24, -8, 90 * u + Math.cos(aa) * (60 + 70 * q), -6 + Math.sin(aa) * 16, c2, 2.4, 0.55 * clamp(1.2 - q, 0, 1));
        }
        for (let i = 0; i < 5; i++) fxSpark(c, 70 + i * 16, -70 - (i % 3) * 14, 8 + (i % 2) * 5, i % 2 ? c2 : warnTone);
      }
      fxDust(c, 88 * u, p, c1, 9, 165);
    } else if (heavy || mv.charge) fxGround(c, 76 * u, p, w, { big: mv.charge ? 1.24 : 1 });
    else if (p > 0.7) fxDust(c, 62, p, c1, 5, 70);
    if (mv.charge || slow) {
      fxRingLocal(c, 28, -64, 50 + 86 * p, 44 + 74 * p, c2, 3, 0.8 * (1 - p));
      for (let i = 0; i < 4; i++) fxLine(c, 38 + i * 8, -108 + i * 10, 88 + i * 8, -108 + i * 10, c2, 2, 0.5 * (1 - p));
    }
    if (w.id === 'eclipseTrue' || w.id === 'amaterasu') {
      const q = clamp((p - 0.45) / 0.55, 0, 1);
      if (q > 0) fxSunRays(c, 82, -14, 34 + 28 * q, 10, c2, 0.7 * (1 - q * 0.6), p * 2);
    }
  } else if (kind === 'smash' || kind === 'smashult') {
    const ult = kind === 'smashult';
    const fin = !ult && !!mv.final; // 连段收尾的「崩地」：更大弧 + 双震环
    const arc = { cx: 0, cy: -64, r: ult ? 206 : fin ? 194 : 178, hh: ult ? 104 : fin ? 100 : 94, a0: -2.05, a1: 1.26, thick: ult ? 74 : fin ? 68 : 60, tilt: -0.05 };
    arcFx(arc, clamp(p * 1.02, 0, 1));
    if (ult || fin) arcFx({ ...arc, r: fin ? 164 : 176, hh: fin ? 82 : 86, thick: 34, tilt: 0.12, a0: -1.7, a1: 1.1, alpha: 0.9 }, clamp(p * 1.18 - 0.1, 0, 1));
    const gx = (ult ? 92 : fin ? 86 : 78) * u;
    fxGround(c, gx, p, w, { big: ult ? 1.55 : fin ? 1.36 : 1.18 });
    if (p > 0.48) {
      const q = clamp((p - 0.48) / 0.52, 0, 1);
      fxRingLocal(c, gx, -4, 22 + 108 * q, 8 + 28 * q, c1, 4, clamp(1.25 - q, 0, 1));
      fxRingLocal(c, gx, -4, 14 + 66 * q, 5 + 16 * q, c2, 2.4, clamp(1.1 - q, 0, 1));
      if (ult || fin) {
        fxRingLocal(c, gx, -4, 40 + 160 * q, 12 + 44 * q, c1, 3, clamp(1.1 - q, 0, 1) * 0.8);
        for (let i = 0; i < 6; i++) {
          const aa = -2.7 + i * 0.5;
          fxLine(c, gx + Math.cos(aa) * 26, -6, gx + Math.cos(aa) * (58 + 60 * q), -8 + Math.sin(aa) * 16, c2, 2.4, 0.55 * clamp(1.2 - q, 0, 1));
        }
      }
    }
    if (mv.fire || w.id === 'gokuen' || w.id === 'onimaru') {
      for (let i = 0; i < 7; i++) {
        const fx0 = gx + (i - 3) * 15 * u,
          fl = 16 + (i % 3) * 10;
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = clamp(1.2 - p, 0, 1) * 0.85;
        c.fillStyle = i % 2 ? '#ffb347' : '#ff6a2a';
        c.beginPath();
        c.moveTo(fx0 - fl * 0.5, 2);
        c.quadraticCurveTo(fx0 + 2, -fl * 1.8, fx0 + fl * 0.7, -fl * 0.2);
        c.quadraticCurveTo(fx0 + 2, 2, fx0 - fl * 0.5, 2);
        c.fill();
        c.restore();
      }
    }
    if (w.id === 'kyuyu') {
      for (let i = 0; i < 6; i++) {
        const aa = -2.6 + i * 0.55;
        fxDiamond(c, gx + Math.cos(aa) * (40 + 40 * p), -6 + Math.sin(aa) * (10 + 8 * p), 4 + (i % 2) * 2, i % 2 ? '#c9fff2' : '#6ff2c8', aa, 0.85 * (1 - p * 0.7));
      }
    }
    if (w.id === 'rekkigan') {
      for (let i = 0; i < 7; i++) {
        const aa = -2.8 + i * 0.45;
        fxDiamond(c, gx + Math.cos(aa) * (36 + 36 * p), -8 + Math.sin(aa) * (8 + 7 * p), 4 + (i % 3), i % 2 ? '#ffe0b0' : '#c98b5a', aa, 0.85 * (1 - p * 0.7));
      }
    }
  } else if (kind === 'uppercut') {
    const arc = { cx: 0, cy: -58, r: fam === 'polearm' ? 174 : 148, hh: 92, a0: 1.02, a1: -1.22, thick: 46, tilt: -0.16 };
    arcFx(arc);
    fxDust(c, 46 * u, Math.min(0.9, 0.35 + p * 0.6), c1, 6, 76);
    for (let i = 0; i < 5; i++) fxLine(c, 20 + i * 9, -6, 34 + i * 11, -88 - i * 10, c2, 1.8, 0.55 * (1 - p));
    fxRingLocal(c, 44, -74, 14 + 26 * p, 40 + 40 * p, c2, 2.4, clamp(1.2 - p, 0, 1) * 0.65);
    for (let i = 0; i < 3; i++) fxSpark(c, 62 + i * 14, -96 - i * 22, 6 + (i % 2) * 3, i % 2 ? c2 : c1);
  } else if (kind === 'sweep' || kind === 'twinsweep' || kind === 'hooksweep') {
    const twin = kind === 'twinsweep';
    const hook = kind === 'hooksweep';
    const r = twin ? 178 : mv.long ? 208 : mv.wide ? 198 : heavyish(w) ? 192 : 184;
    const base = { cx: 0, cy: -42, r, hh: 38, a0: -1.08, a1: 1.0, thick: 44, tilt: 0.02 };
    if (twin) {
      arcFx({ ...base, hh: 50, tilt: -0.16 });
      arcFx({ ...base, hh: 42, r: r - 18, a0: 0.85, a1: -1.0, tilt: 0.26 }, clamp(p * 1.15 - 0.08, 0, 1));
    } else {
      arcFx({ ...base, hh: fam === 'heavy' || mv.heavy ? 48 : 38 });
      if (hook) fxChain(c, 26 * u, -52, 148 * u, -46, '#ffb15c', '#ffe9c2', 0.85 * clamp(1.5 - p * 1.2, 0, 1), 14, 11);
      if (mv.long) {
        for (let i = 0; i < 3; i++) fxLine(c, 34 * u, -58 + i * 12, r * 0.94, -52 + i * 10, c2, 1.8, 0.5 * (1 - p));
      }
      if (p > 0.32) fxDust(c, r * 0.52, p, c1, mv.heavy ? 8 : 5, r * 0.86);
      if (mv.wide || mv.heavy || mv.big) {
        if (p > 0.5) fxRingLocal(c, r * 0.68, -40, 20 + 60 * (p - 0.5), 14 + 42 * (p - 0.5), c2, 2.6, clamp(1.4 - p * 1.3, 0, 1));
      }
      if (hook) {
        // 钩镰末端弯刃
        const hx = 148 * u + 14;
        fxArc(c, { cx: hx, cy: -48, r: 40, hh: 40, a0: -1.15, a1: 0.95, thick: 22, tilt: -0.28, pal, p: clamp(p * 1.25, 0, 1), grow: 3.4 });
      }
    }
  } else if (kind === 'hook' || kind === 'twinhook') {
    const twin = kind === 'twinhook';
    const base = { cx: 0, cy: -60, r: 150, hh: 64, a0: -0.98, a1: 0.86, thick: 40, tilt: -0.22 };
    if (twin) {
      arcFx(base);
      arcFx({ ...base, a0: 0.95, a1: -0.8, hh: 52, tilt: 0.2, r: 136 }, clamp(p * 1.15 - 0.06, 0, 1));
      for (let i = 0; i < 3; i++) fxLine(c, 30, -78 + i * 15, 140, -74 + i * 13, c2, 1.6, 0.45 * (1 - p));
    } else {
      arcFx(base);
      fxChain(c, 24 * u, -64, 130 * u, -58, '#ffb15c', '#ffe9c2', 0.9 * clamp(1.5 - p * 1.1, 0, 1), 22, 11);
      fxArc(c, { cx: 140 * u, cy: -58, r: 48, hh: 46, a0: -1.2, a1: 1.0, thick: 26, tilt: -0.3, pal, p: clamp(p * 1.3, 0, 1), grow: 3.6 });
      if (p > 0.55) fxRingLocal(c, 140 * u, -58, 14 + 34 * (p - 0.55), 14 + 34 * (p - 0.55), c2, 2.4, clamp(1.4 - p * 1.2, 0, 1));
    }
  } else if (kind === 'fan' || kind === 'fanthrow' || kind === 'fanult') {
    if (kind === 'fanult') {
      const fpal = fanPalette(w);
      const bx = 6 * u,
        by = -48 * u;
      for (let k = 0; k < 3; k++) {
        const pp = clamp(p * 1.35 - k * 0.14, 0, 1);
        if (pp <= 0) continue;
        const R = (98 + 60 * easeOut(pp)) * u;
        fxFanWedge(c, bx + k * 8, by - k * 6, R, -0.96 + k * 0.17 - pp * 0.34, 0.56 + k * 0.15 - pp * 0.2, fpal, clamp(1.45 - pp * 1.1, 0, 1) * 0.78);
      }
      fxRingLocal(c, 24 * u, -56 * u, 28 + 112 * p, 24 + 96 * p, c2, 3.6, clamp(1.25 - p, 0, 1));
      fxRingLocal(c, 24 * u, -56 * u, 40 + 152 * p, 34 + 122 * p, c1, 2.4, clamp(1.05 - p, 0, 1));
      for (let i = 0; i < 12; i++) {
        const aa = -2.2 + i * 0.42 + p * 1.4;
        const rr = 40 + (i % 4) * 26 + 64 * p;
        fxFeather(c, 24 * u + Math.cos(aa) * rr, -58 * u + Math.sin(aa) * rr * 0.62, 14 + (i % 3) * 4, aa + 0.9, i % 2 ? '#fff3c8' : '#ffd76c', clamp(1.2 - p, 0, 1) * 0.9);
      }
      fxDust(c, 84 * u, p, c1, 7, 150);
    } else {
      const fpal = fanPalette(w);
      const pose4 = a.pose === 4;
      const bx = (pose4 ? 42 : 4) * u,
        by = (pose4 ? -72 : -46) * u;
      // 扇面缩小到约 0.8 倍并半透明：角色始终可见；fanthrow 的扇面更小，主要靠飞出去的扇道具表现。
      const R = (kind === 'fanthrow' ? 92 : pose4 ? 100 : 112) * u * (0.62 + 0.38 * easeOut(clamp(p * 1.6, 0, 1)));
      const aa0 = -0.96 + p * 0.2,
        aa1 = 0.64 + p * 0.14;
      fxFanWedge(c, bx, by, R, aa0, aa1, fpal, clamp(1.55 - p * 1.35, 0, 1) * 0.82);
      fxFanWedge(c, bx, by, R * 0.62, aa0 + 0.12, aa1 - 0.08, [fpal[0], fpal[1], fpal[2]], clamp(1.35 - p * 1.35, 0, 1) * 0.7);
      // 羽
      for (let i = 0; i < 5; i++) {
        const aa = lerp(aa0, aa1, (i + 0.5) / 5);
        const rr = R * (0.72 + 0.2 * ((i * 3) % 2));
        fxFeather(c, bx + Math.cos(aa) * rr, by + Math.sin(aa) * rr, 13 + (i % 2) * 5, aa + 0.8 + p, i % 2 ? '#fff3c8' : '#ffd76c', clamp(1.3 - p * 1.2, 0, 1) * 0.9);
      }
      if (kind === 'fanthrow') {
        // 掷出的扇：离手残影 + 金色风痕（真实飞扇由 drawShots 用扇道具旋转绘制）
        const q = clamp(p * 1.5, 0, 1);
        fxFanWedge(c, bx + 90 + 110 * q, by - 4 + 8 * q, (26 + 12 * q) * u, -0.9, 0.9, fpal, clamp(1.2 - p, 0, 1) * 0.8, 4);
        fxRingLocal(c, bx + 30 + 40 * q, by, 22 + 30 * q, 22 + 30 * q, c2, 2.4, clamp(1.2 - p, 0, 1) * 0.8);
      }
      fxRingLocal(c, bx + 18, by, 18 + 34 * p, 18 + 34 * p, c2, 2.4, clamp(1.25 - p, 0, 1) * 0.65);
      if (p > 0.65) fxDust(c, 72 * u, p, c1, 4, 70);
    }
  } else if (kind === 'thrust' || kind === 'twinthrust' || kind === 'thrustult') {
    if (kind === 'thrustult') {
      const L = clamp((a.reach || 250) * 1.04, 200, 360) * u;
      const done = easeOut(clamp(p * 2.1, 0, 1));
      const y0 = -68 * u;
      fxBeam(c, 30 * u, y0, 30 * u + L * done, y0, c1, c2, fam === 'polearm' ? 11 : 9, 1, true);
      fxBeam(c, 30 * u, y0 - 8 * u, 30 * u + L * done * 0.96, y0 - 8 * u, c2, '#ffffff', 2.4, 0.6, false);
      fxBeam(c, 30 * u, y0 + 8 * u, 30 * u + L * done * 0.96, y0 + 8 * u, c1, c2, 2.4, 0.5, false);
      for (let i = 0; i < 4; i++) {
        const xx = 60 * u + i * 54 * u;
        if (xx < 30 * u + L * done) fxRingLocal(c, xx, y0, 14 + 8 * Math.sin(p * 6 + i), 30 + 12 * Math.sin(p * 5 + i), c2, 2.6, 0.75 * (1 - p * 0.7));
      }
      for (let i = 0; i < 8; i++) fxLine(c, 16 - i * 6, -112 + i * 11, 60 + L * done * 0.72, -112 + i * 11, c2, 1.8, 0.38 * (1 - p));
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const v = i / 8;
        pts.push([30 * u + L * done * v, y0 + (i % 2 ? -5 : 5)]);
      }
      fxAccent(c, w, { kind, p, pts, head: [30 * u + L * done, y0], big: 1.7 });
      fxGround(c, Math.min(130, 30 + L * done * 0.42), p, w, { big: 1.2 });
      fxRingLocal(c, 30 * u, y0, 28 + 64 * p, 28 + 64 * p, c2, 3, clamp(1.2 - p, 0, 1));
      fxDust(c, 84 * u, p, c1, 8, 160);
    } else {
      const twin = kind === 'twinthrust';
      // v14：慢突刺更长更粗（贯穿线 + 落点气环/裂地），快突刺更短更细、收得更快。
      const L = clamp((a.reach || 160) * (twin ? 0.82 : 0.98) + (a.step || 0) * 0.34, 110, 270) * (mv.long ? 1.08 : 1) * (slow ? 1.08 : fast ? 0.9 : 1);
      const done = easeOut(clamp(p * (slow ? 2.0 : fast ? 2.7 : 2.35), 0, 1));
      const y0 = -70 * u;
      const x0 = 36 * u;
      const x1 = x0 + L * done;
      if (twin) {
        fxBeam(c, x0, y0 - 9, x1 - 6, y0 - 9, c1, c2, 5.5, 1, true);
        fxBeam(c, x0, y0 + 9, x1, y0 + 9, c1, c2, 5.5, 1, true);
      } else {
        fxBeam(c, x0, y0, x1, y0, c1, c2, mv.long ? 8 : mv.execute ? 9 : fam === 'heavy' ? 8 : slow ? 9 : fast ? 4.6 : 6, 1, true);
      }
      // 速度线
      for (let i = 0; i < 5; i++) fxLine(c, 8 - i * 5, -108 + i * 12, x0 + L * done * 0.62, -108 + i * 12, c2, 1.6, 0.36 * (1 - p));
      // 突刺根部的气环
      fxRingLocal(c, x0 + 6, y0, 14 + 24 * p, 22 + 34 * p, c2, 2.4, clamp(1.3 - p, 0, 1) * 0.8);
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const v = i / 8;
        pts.push([x0 + L * done * v, y0 + (twin ? (i % 2 ? -9 : 9) : 0)]);
      }
      fxAccent(c, w, { kind, p, pts, head: [x1, y0], big: mv.execute ? 1.5 : 1.15 });
      if (mv.blink) {
        for (let i = 0; i < 4; i++) fxLine(c, -46 - i * 10, -92 + i * 10, 20, -92 + i * 10, '#c9a3ff', 2, 0.55 * (1 - p));
        fxGlow(c, 10, -62, 44, '#b48cff88', 0.8 * (1 - p));
      }
      if (mv.execute) {
        fxArc(c, { cx: 8, cy: -68, r: 176, hh: 62, a0: -0.92, a1: 0.92, thick: 30, tilt: -0.52, pal: ['rgba(255,220,150,0.4)', 'rgba(255,190,90,0.8)', '#fff8e0'], p, grow: 4 });
        fxArc(c, { cx: 8, cy: -68, r: 168, hh: 58, a0: 0.92, a1: -0.92, thick: 26, tilt: 0.52, pal: ['rgba(255,220,150,0.35)', 'rgba(255,190,90,0.7)', '#fff8e0'], p: clamp(p * 1.05, 0, 1), grow: 4 });
        fxRingLocal(c, x0 + L * done * 0.72, -70, 62 + 44 * p, 48 + 34 * p, '#ffe9b0', 4, clamp(1.25 - p, 0, 1));
      }
      if (slow) {
        // 慢突刺：更长更粗的贯穿线 + 落点气环/裂地 + 冲刺残影
        fxRingLocal(c, x1 - 10, y0, 22 + 50 * p, 36 + 46 * p, c2, 3.4, clamp(1.3 - p, 0, 1));
        fxRingLocal(c, x1 - 10, y0, 12 + 28 * p, 20 + 26 * p, warnTone, 2.6, clamp(1.15 - p, 0, 1));
        fxGround(c, Math.min(126, x0 + L * 0.6), p, w, { big: 1.24 });
        for (let i = 0; i < 5; i++) fxLine(c, 8 - i * 6, -112 + i * 12, x0 + L * done * 0.7, -112 + i * 12, c2, 2, 0.4 * (1 - p));
        for (let i = 0; i < 4; i++) fxSpark(c, x1 - 8 + (i % 2) * 14, y0 - 18 + i * 12, 8 + (i % 2) * 4, i % 2 ? c2 : warnTone);
      } else if (fast) {
        for (let i = 0; i < 3; i++) fxLine(c, 2 - i * 6, -100 + i * 16, x0 + L * done * 0.65, -100 + i * 16, c2, 1.6, 0.5 * (1 - p));
      }
    }
  } else if (kind === 'wave') {
    if (f.attack === 'infernowave') {
      arcFx({ cx: 0, cy: -62, r: 176, hh: 100, a0: -1.98, a1: 1.22, thick: 60, tilt: -0.05 });
      fxGround(c, 86 * u, p, w, { big: 1.26 });
      const q = easeOut(clamp(p * 1.7, 0, 1));
      for (let k = 0; k < 2; k++) {
        const qq = clamp(q - k * 0.16, 0, 1);
        if (qq <= 0) continue;
        fxArc(c, { cx: 84 + (30 + 70 * qq) * k, cy: -54 - k * 8, r: 52 + 26 * qq, hh: 62 + 24 * qq, a0: -1.1, a1: 1.1, thick: 32, tilt: -0.1, pal: ['rgba(255,150,60,0.4)', 'rgba(255,140,60,0.85)', '#fff0c8'], p: clamp(qq * 1.05, 0, 1), grow: 2.2 });
      }
      for (let i = 0; i < 7; i++) {
        const aa = -2.4 + i * 0.42;
        fxLine(c, 84 * u, -20, 84 * u + Math.cos(aa) * (70 + 50 * p), -20 + Math.sin(aa) * (34 + 22 * p), '#ffb347', 2.6, 0.55 * (1 - p));
      }
      fxRingLocal(c, 90 * u, -50, 26 + 78 * p, 22 + 62 * p, '#ffb347', 3.4, clamp(1.25 - p, 0, 1));
    } else {
      arcFx({ cx: 0, cy: -62, r: 160, hh: 62, a0: -1.12, a1: 0.84, thick: 48, tilt: -0.28 });
      const q = easeOut(clamp(p * 1.8, 0, 1));
      const wx = 100 * u + 34 * q,
        wy = -64 * u;
      fxRingLocal(c, wx, wy, 16 + 34 * q, 28 + 42 * q, c2, 3, clamp(1.4 - p, 0, 1));
      fxSpark(c, wx + 16, wy, 12 + 10 * q, c2);
      if (f.attack === 'frostwave' || w.trait === 'frost') {
        for (let i = 0; i < 7; i++) {
          const aa = -1.2 + i * 0.36;
          fxDiamond(c, wx + Math.cos(aa) * (26 + 24 * q), wy + Math.sin(aa) * (34 + 20 * q), 3.4 + (i % 2) * 2, i % 2 ? '#eaffff' : '#8feaff', aa + p, 0.9 * clamp(1.3 - p, 0, 1));
        }
        fxMist(c, wx, wy, 54, '#9fefff77', 0.7 * clamp(1.2 - p, 0, 1));
      } else if (w.id === 'amaterasu' || w.trait === 'sun') {
        fxSunRays(c, wx, wy, 38 + 16 * q, 10, '#ffe27a', 0.85 * clamp(1.3 - p, 0, 1), p * 2.4);
      } else if (w.id === 'eclipse' || w.id === 'eclipseTrue') {
        fxRingLocal(c, wx + 8, wy, 20 + 24 * q, 20 + 24 * q, '#9a6cff', 2.6, 0.8 * clamp(1.3 - p, 0, 1));
        for (let i = 0; i < 5; i++) fxDiamond(c, wx + Math.sin(i * 3.1) * 26, wy + Math.cos(i * 2.3) * 24, 3 + (i % 2), i % 2 ? '#c9a3ff' : '#ffd98a', i + p * 2, 0.85 * clamp(1.3 - p, 0, 1));
      } else {
        fxArc(c, { cx: wx, cy: wy, r: 46, hh: 44, a0: -1.2, a1: 1.2, thick: 26, tilt: 0, pal, p: clamp(q * 1.1, 0, 1), grow: 2.2 });
      }
    }
  } else if (kind === 'shoot' || kind === 'shootbig' || kind === 'shootult') {
    const hx = 58 * u,
      hy = -76 * u;
    const bolt = w.id === 'suzaku';
    const q = easeOut(clamp(p * 2.4, 0, 1));
    // 松弦 / 机括闪光
    if (bolt) {
      fxRingLocal(c, hx + 8, hy, 14 + 20 * q, 14 + 20 * q, '#7fe0b0', 2.6, clamp(1.4 - p * 1.3, 0, 1));
      fxRingLocal(c, hx + 8, hy, 24 + 26 * q, 24 + 26 * q, '#e8b955', 2, clamp(1.2 - p * 1.2, 0, 1) * 0.8);
      for (let i = 0; i < 4; i++) fxSpark(c, hx + 16 + i * 8, hy + Math.sin(i * 2.2 + p * 5) * 10, 4 + (i % 2) * 2, '#d8ffe8');
    } else {
      fxRingLocal(c, hx + 10, hy, 12 + 22 * q, 20 + 30 * q, c2, 2.4, clamp(1.4 - p * 1.3, 0, 1));
      fxSpark(c, hx + 26, hy, 9 + 8 * q, c2);
      for (let i = 0; i < 5; i++) fxDiamond(c, hx + 20 + i * 12, hy + Math.sin(i * 2.6) * 12, 2.6 + (i % 2), i % 2 ? '#eaffff' : '#bfe9ff', i + p * 2, 0.85 * clamp(1.3 - p, 0, 1));
    }
    if (f.id) {
      // 敌方弓/弩：在近战判定范围内画箭/弩矢轨迹（视觉箭，不参与判定）；箭雨奥义则画一排箭。
      const multi = mv.multi || (kind === 'shootult' ? (bolt ? 5 : 4) : 1);
      const travel = kind === 'shootult' ? 210 : (a.reach || 150) * 0.76;
      for (let i = 0; i < multi; i++) {
        const pp = clamp(p * 1.9 - i * 0.16, 0, 1);
        if (pp <= 0) continue;
        const x = hx + 10 + travel * easeOut(pp);
        const y = hy + (multi > 1 ? (i - (multi - 1) / 2) * 13 : 0) - (f.attack === 'rise' ? 12 : 0);
        fxArrow(c, x, y, w, { big: kind === 'shootbig', kind: bolt ? 'bolt' : 'arrow', alpha: clamp(1.6 - pp * 1.3, 0, 1), trail: 30 + 46 * pp });
      }
      if (kind === 'shootbig' || kind === 'shootult') {
        fxRingLocal(c, hx + 6, hy, 22 + 40 * q, 22 + 40 * q, c2, 3, clamp(1.3 - p, 0, 1));
        fxGlow(c, hx + 20, hy, 42, c1 + 'aa', 0.8 * clamp(1.4 - p, 0, 1));
        for (let i = 0; i < 6; i++) fxLine(c, hx - 10 - i * 6, -112 + i * 12, hx + 40, -112 + i * 12, c2, 1.6, 0.4 * (1 - p));
      }
      if (kind === 'shootult' && bolt) {
        for (let i = 0; i < 5; i++) fxRingLocal(c, hx + 34 + i * 30, hy - 10 + i * 6, 12 + i * 2, 12 + i * 2, '#e8b955', 2, 0.6 * clamp(1.2 - p, 0, 1));
      }
    } else {
      // 玩家：真正箭矢由 drawShots 绘制；这里画蓄力/松弦/后坐。
      if (kind === 'shootult') {
        fxRingLocal(c, hx + 10, hy, 30 + 80 * p, 30 + 80 * p, c2, 3.4, clamp(1.3 - p, 0, 1));
        fxRingLocal(c, hx + 10, hy, 22 + 54 * p, 22 + 54 * p, c1, 3, clamp(1.15 - p, 0, 1));
        fxGlow(c, hx + 16, hy, 56, c1 + 'aa', 0.9 * clamp(1.4 - p, 0, 1));
        for (let i = 0; i < 7; i++) fxLine(c, hx - 16 - i * 5, -114 + i * 12, hx + 50, -114 + i * 12, c2, 1.8, 0.42 * (1 - p));
      } else if (a.shot && (a.shot.count || 1) > 1) {
        fxRingLocal(c, hx + 8, hy, 16 + 34 * q, 22 + 36 * q, c2, 2.4, clamp(1.3 - p, 0, 1) * 0.85);
      }
    }
  } else if (kind === 'grab') {
    const gpal = ['rgba(255,155,106,0.35)', 'rgba(255,140,90,0.75)', '#fff2dc'];
    fxArc(c, { cx: 0, cy: -52, r: 98, hh: 58, a0: -0.84, a1: 0.78, thick: 34, tilt: -0.1, pal: gpal, p, grow: 3.2 });
    fxGlow(c, 46, -58, 34, '#ff9b6aaa', 0.9 * (1 - p * 0.6));
    for (let i = 0; i < 3; i++) {
      const a2 = -0.5 + i * 0.5;
      fxLine(c, 20, -58, 20 + Math.cos(a2) * 80, -58 + Math.sin(a2) * 56, '#ffd0ae', 2.6, 0.8 * (1 - p));
    }
    if (w.id === 'shimohane' || w.id === 'suzaku') {
      fxChain(c, 30, -62, 110, -56, '#ffd6a8', '#ff9b6a', 0.85 * (1 - p * 0.6), -8);
      fxRingLocal(c, 116, -56, 15, 15, '#ffd6a8', 2.4, 0.85 * (1 - p * 0.6));
    } else if (fam === 'scythe') {
      fxChain(c, 30, -62, 112, -60, '#ffb15c', '#ffe9c2', 0.85 * (1 - p * 0.5), 12);
      fxArc(c, { cx: 100, cy: -60, r: 38, hh: 36, a0: -1.2, a1: 1.0, thick: 20, tilt: -0.2, pal: gpal, p: clamp(p * 1.3, 0, 1), grow: 3.4 });
    }
    fxRingLocal(c, 56, -56, 22 + 32 * p, 20 + 26 * p, '#ff9b6a', 3, clamp(1.3 - p * 1.2, 0, 1));
  } else if (kind === 'dive') {
    arcFx({ cx: 0, cy: -54, r: 128, hh: 86, a0: -1.7, a1: 1.0, thick: 46, tilt: -0.08 });
    for (let i = 0; i < 4; i++) fxLine(c, -8 + i * 12, -112, 12 + i * 15, 0, c2, 2, 0.42 * (1 - p));
    if (f.y < 34) fxGround(c, 66 * u, Math.max(0.55, p), w, { big: 0.92 });
  } else if (kind === 'ultslash') {
    const arc = { cx: 0, cy: -64, r: 216, hh: 88, a0: -1.56, a1: 1.12, thick: 74, tilt: -0.32 };
    arcFx(arc, clamp(p * 1.04, 0, 1));
    arcFx({ ...arc, r: 184, hh: 74, a0: -1.2, a1: 0.96, thick: 34, tilt: -0.22, alpha: 0.9 }, clamp(p * 1.22 - 0.08, 0, 1));
    const hx = 30,
      hy = -74;
    fxRingLocal(c, hx, hy, 46 + 86 * p, 40 + 68 * p, c2, 3.6, clamp(1.25 - p, 0, 1));
    fxRingLocal(c, hx, hy, 66 + 104 * p, 56 + 86 * p, c1, 2.6, clamp(1.05 - p, 0, 1) * 0.8);
    fxGlow(c, hx, hy, 96, c1 + '88', 0.65 * (1 - p * 0.5));
    if (mv.moon) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.85 * (1 - p * 0.55);
      c.fillStyle = c2;
      c.beginPath();
      c.arc(26, -80, 25, 0.5, Math.PI * 2 - 0.5);
      c.arc(39, -84, 21, Math.PI * 2 - 0.5, 0.5, true);
      c.fill();
      c.restore();
      fxSunRays(c, 26, -80, 40, 8, c2, 0.5 * (1 - p), p * 1.6);
    }
    if (mv.ice || w.id === 'shimotsuki') {
      fxMist(c, 40, -70, 120, '#9fefff66', 0.65 * (1 - p * 0.6));
      for (let i = 0; i < 9; i++) {
        const aa = -2.5 + i * 0.52;
        fxDiamond(c, 40 + Math.cos(aa) * (76 + 46 * p), -68 + Math.sin(aa) * (54 + 34 * p), 4 + (i % 3), i % 2 ? '#eaffff' : '#8feaff', aa + p, 0.85 * clamp(1.2 - p, 0, 1));
      }
    }
    if (w.id === 'raikiri') {
      for (let i = 0; i < 5; i++) fxZig(c, 64 + i * 26, -152 + i * 10, 94 + i * 24, -36 + i * 9, '#e8d4ff', 2.6, 13, i + 3, 6);
    }
    fxDust(c, 96, p, c1, 8, 150);
    if (p > 0.55) fxRingLocal(c, 70, -4, 30 + 90 * (p - 0.55), 8 + 22 * (p - 0.55), c1, 3, clamp(1.4 - p * 1.3, 0, 1));
  } else if (kind === 'solarult') {
    const arc = { cx: 0, cy: -64, r: 220, hh: 92, a0: -1.62, a1: 1.14, thick: 78, tilt: -0.28 };
    arcFx(arc, clamp(p * 1.03, 0, 1));
    arcFx({ ...arc, r: 186, hh: 78, thick: 36, tilt: -0.18, a0: -1.3, a1: 0.98, alpha: 0.9 }, clamp(p * 1.22 - 0.08, 0, 1));
    const hx = 46,
      hy = -80;
    const dark = w.id === 'eclipseTrue';
    fxGlow(c, hx, hy, 76, c1 + 'aa', 0.85 * (1 - p * 0.5));
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = clamp(1.35 - p, 0, 1);
    c.fillStyle = c2;
    c.beginPath();
    c.arc(hx, hy, 22 + 12 * (1 - p), 0, TAU);
    c.fill();
    c.restore();
    c.save();
    c.globalAlpha = clamp(1.35 - p, 0, 1);
    c.fillStyle = dark ? '#241638' : '#fff6c8';
    c.beginPath();
    c.arc(hx, hy, 12 + 7 * (1 - p), 0, TAU);
    c.fill();
    c.restore();
    fxSunRays(c, hx, hy, 48 + 26 * (1 - p), 16, c2, 0.9 * clamp(1.45 - p, 0, 1), p * 2.2);
    fxRingLocal(c, hx, hy, 42 + 64 * p, 36 + 54 * p, dark ? '#ffe08a' : c2, 3.8, clamp(1.35 - p, 0, 1));
    fxRingLocal(c, hx, hy, 68 + 74 * p, 60 + 64 * p, dark ? '#9a6cff' : '#ffe08a', 2.6, clamp(1.15 - p, 0, 1) * (dark ? 0.95 : 0.55));
    for (let i = 0; i < 10; i++) {
      const a2 = -2.6 + i * 0.42;
      fxLine(c, hx + Math.cos(a2) * 30, hy + Math.sin(a2) * 28, hx + Math.cos(a2) * (66 + 32 * p), hy + Math.sin(a2) * (60 + 28 * p), c2, 2.2, 0.55 * (1 - p));
    }
    for (let i = 0; i < 7; i++) {
      const a2 = -2.4 + i * 0.5;
      fxDiamond(c, hx + Math.cos(a2) * (56 + 44 * p), hy + Math.sin(a2) * (46 + 36 * p), 3 + (i % 3), dark ? (i % 2 ? '#ffe08a' : '#b58bff') : '#fff6c8', a2 + p, 0.85 * clamp(1.2 - p, 0, 1));
    }
    fxDust(c, 96, p, c1, 8, 155);
    if (dark) fxRingLocal(c, hx, hy, 26 + 44 * p, 26 + 44 * p, '#1a1027', 6, 0.5 * clamp(1.3 - p, 0, 1));
  } else if (kind === 'spinult') {
    const r = fam === 'scythe' ? 196 : 182;
    const arcA = { cx: 8, cy: -62, r, hh: 76, a0: -1.7, a1: 1.2, thick: 50, tilt: -0.25 };
    const arcB = { cx: 8, cy: -62, r: r - 22, hh: 64, a0: 1.45, a1: 4.5, thick: 40, tilt: 0.28 };
    arcFx(arcA, clamp(p * 1.1, 0, 1));
    arcFx(arcB, clamp(p * 1.15 - 0.1, 0, 1));
    for (let k = 0; k < 2; k++) {
      const pp = clamp(p * 1.3 - k * 0.18, 0, 1);
      if (pp <= 0) continue;
      fxArc(c, { cx: 8, cy: -62, r: r - 50, hh: 52, a0: -0.6 + k * 2.9 + pp * 1.2, a1: 0.9 + k * 2.9 + pp * 1.2, thick: 30, tilt: 0.2, pal, p: pp, grow: 2.4 });
    }
    fxRingLocal(c, 6, -62, 40 + 132 * p, 36 + 112 * p, c2, 3.8, clamp(1.25 - p, 0, 1));
    fxRingLocal(c, 6, -62, 26 + 92 * p, 24 + 78 * p, c1, 3, clamp(1.15 - p, 0, 1));
    for (let i = 0; i < 8; i++) {
      const aa = i * 0.8 + p * 2.6;
      const rr = 64 + 56 * p;
      if (i % 2) fxFeather(c, 8 + Math.cos(aa) * rr, -62 + Math.sin(aa) * rr * 0.78, 14, aa + 1, w.id === 'yofukuro' ? '#ff8a98' : w.id === 'karasu' ? '#53ffba' : c2, 0.8 * clamp(1.2 - p, 0, 1));
      else fxSpark(c, 8 + Math.cos(aa) * rr, -62 + Math.sin(aa) * rr * 0.78, 7, c2);
    }
    if (mv.ice || w.id === 'shimotsuki') {
      for (let i = 0; i < 8; i++) {
        const aa = i * 0.8 + p * 2;
        fxDiamond(c, 8 + Math.cos(aa) * (70 + 62 * p), -62 + Math.sin(aa) * (56 + 46 * p) * 0.8, 4 + (i % 2) * 2, i % 2 ? '#eaffff' : '#8feaff', aa + p, 0.8 * clamp(1.2 - p, 0, 1));
      }
      fxMist(c, 8, -62, 116, '#9fefff66', 0.55 * (1 - p));
    }
    if (w.id === 'raikiri' || w.trait === 'lightning') {
      for (let i = 0; i < 5; i++) {
        const aa = i * 1.25 + p * 3;
        fxZig(c, 8, -62, 8 + Math.cos(aa) * 174, -62 + Math.sin(aa) * 122, '#e8d4ff', 2.4, 13, i + 5, 6);
      }
    }
    if (fam === 'scythe') {
      for (let i = 0; i < 8; i++) {
        const aa = i * 0.8 + p * 2;
        fxChain(c, 8, -62, 8 + Math.cos(aa) * (84 + 44 * p), -62 + Math.sin(aa) * (62 + 36 * p), '#ffb15c', '#ffe9c2', 0.72 * (1 - p * 0.5), 0, 6);
      }
    }
    fxDust(c, 64, p, c1, 9, 165);
  }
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
  // 白夜的飞行道具：箭矢 / 弩矢 / 剑气 / 焰浪 / 震波 / 日轮 / 飞扇 —— 每把武器对应自己的样子。
  // duel 会生成 shots 并结算伤害；像素层只负责把它们画出来（判定字段不变）。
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
      const id = s.weapon || w.id;
      c.save();
      if (s.kind === 'fan') {
        // 飞扇：直接用折扇道具旋转；回程反向并拖金色风痕与羽。
        const b = s.big ? 1.5 : 1.15;
        const prop = this.props.fan;
        c.translate(s.x, gy);
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = s.returning ? 0.95 : 1;
        this.glow(0, 0, 54 * b, col + '80');
        for (let j = 0; j < 2; j++) {
          c.save();
          c.globalAlpha = 0.52 - j * 0.14;
          c.strokeStyle = j ? col2 : col;
          c.lineWidth = 3 - j;
          c.beginPath();
          c.arc(-dir * (18 + j * 13), 0, (28 + j * 9) * b, -1.2, 1.2);
          c.stroke();
          c.restore();
        }
        for (let i = 0; i < 4; i++) fxFeather(c, -dir * (28 + i * 13), Math.sin(i * 2.1 + (s.spin || 0)) * 10, 12 + i * 2, (s.spin || 0) * 0.5 + i, i % 2 ? '#fff3c8' : '#ffd76c', 0.5);
        c.save();
        c.globalAlpha = 0.7;
        c.strokeStyle = col2;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(0, 0, 29 * b, 0, TAU);
        c.stroke();
        c.restore();
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = 1;
        if (prop) {
          const L = prop.len;
          const sc = (s.big ? 88 : 72) / Math.max(20, L);
          c.save();
          c.rotate((s.spin || 0) + (s.returning ? Math.PI : 0));
          c.scale(dir, 1);
          c.drawImage(prop.canvas, -(PROP_GX + L * 0.46) * sc, -PROP_GY * sc, PROP_W * sc, PROP_H * sc);
          c.restore();
        } else {
          fxFanWedge(c, 0, 0, 26 * b, -0.9, 0.9, [rgba(col, 0.4), rgba(col, 0.8), col2], 0.95);
        }
      } else if (s.kind === 'wave') {
        const b = (s.big ? 1.3 : 1) * (s.ult ? 1.14 : 1);
        c.translate(s.x, gy);
        c.scale(dir, 1);
        if (id === 'shimotsuki' || w.trait === 'frost') {
          fxMist(c, -6, 0, 56 * b, '#9fefff88', 0.7);
          fxCrescent(c, -8 * b, 0, 40 * b, 42 * b, ['#bff6ff', '#7fe6ff', '#ffffff'], 25 * b, 0.95);
          this.glow(10 * b, 0, 34 * b, col + '88');
          for (let i = 0; i < 5; i++) fxDiamond(c, 8 * b + Math.sin(i * 2.1) * 16 * b, Math.cos(i * 1.7 + s.x * 0.05) * 22 * b, 3 + (i % 2), i % 2 ? '#eaffff' : '#8feaff', i + s.x * 0.04, 0.9);
          for (let i = 0; i < 4; i++) {
            c.save();
            c.globalAlpha = 0.7;
            c.fillStyle = '#ffffff';
            c.fillRect(-30 * b - i * 14, Math.sin(i * 3 + s.x * 0.1) * 16, 2, 2);
            c.restore();
          }
        } else if (id === 'eclipseTrue') {
          // 黑金双层弧 + 蚀日环
          fxCrescent(c, -10 * b, 0, 46 * b, 46 * b, ['rgba(40,20,60,0.8)', 'rgba(90,50,160,0.85)', '#c9a3ff'], 30 * b, 0.9, 0.06);
          fxCrescent(c, 2 * b, 0, 40 * b, 44 * b, ['rgba(255,224,138,0.4)', 'rgba(255,224,138,0.85)', '#fffbe8'], 22 * b, 0.95, -0.06);
          this.glow(10 * b, 0, 38 * b, '#ffe08a99');
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = 0.9;
          c.fillStyle = '#ffe08a';
          c.beginPath();
          c.arc(6 * b, 0, 20 * b, 0, TAU);
          c.fill();
          c.restore();
          c.save();
          c.fillStyle = '#1a1027';
          c.beginPath();
          c.arc(6 * b, 0, 11 * b, 0, TAU);
          c.fill();
          c.restore();
          fxSunRays(c, 6 * b, 0, 32 * b, 10, '#ffe08a', 0.65, s.x * 0.03);
          for (let i = 0; i < 6; i++) fxDiamond(c, -14 * b + Math.sin(i * 2.2) * 20 * b, Math.cos(i * 1.9 + s.x * 0.05) * 26 * b, 3 + (i % 2), i % 2 ? '#c9a3ff' : '#ffe08a', i + s.x * 0.03, 0.85);
        } else if (id === 'eclipse') {
          fxCrescent(c, -10 * b, 0, 42 * b, 44 * b, ['rgba(120,66,220,0.35)', 'rgba(160,100,255,0.7)', '#e6ccff'], 26 * b, 0.85, 0.06);
          fxCrescent(c, 2 * b, 0, 38 * b, 42 * b, ['rgba(255,197,89,0.4)', 'rgba(255,197,89,0.85)', '#fff4d6'], 22 * b, 0.95, -0.06);
          this.glow(10 * b, 0, 36 * b, '#ffc55999');
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = 0.85;
          c.strokeStyle = '#ffc559';
          c.lineWidth = 3;
          c.beginPath();
          c.arc(4 * b, 0, 18 * b, 0, TAU);
          c.stroke();
          c.restore();
          for (let i = 0; i < 8; i++) fxDiamond(c, -10 * b + Math.sin(i * 2.2) * 20 * b, Math.cos(i * 1.9 + s.x * 0.05) * 26 * b, 3 + (i % 3), i % 2 ? '#c9a3ff' : '#ffd98a', i + s.x * 0.03, 0.85);
        } else if (id === 'amaterasu') {
          // 日轮剑气
          fxCrescent(c, -8 * b, 0, 44 * b, 46 * b, ['rgba(255,226,122,0.38)', 'rgba(255,226,122,0.85)', '#fffbe8'], 28 * b, 0.95);
          this.glow(8 * b, 0, 42 * b, '#ffe27a99');
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = 0.9;
          c.fillStyle = '#fffbe8';
          c.beginPath();
          c.arc(4 * b, 0, 16 * b, 0, TAU);
          c.fill();
          c.restore();
          fxSunRays(c, 4 * b, 0, 36 * b, 12, '#ffe27a', 0.8, s.x * 0.03);
          for (let i = 0; i < 6; i++) fxSpark(c, -12 * b + Math.sin(i * 2.2) * 22 * b, Math.cos(i * 1.9 + s.x * 0.05) * 26 * b, 5 + (i % 2) * 3, '#fff6c8');
        } else if (id === 'kyuyu' || id === 'rekkigan') {
          // 震地波：岩屑与震环
          fxCrescent(c, -8 * b, 0, 44 * b, 36 * b, ['rgba(255,205,140,0.35)', 'rgba(255,205,140,0.8)', '#fff0c8'], 28 * b, 0.9);
          this.glow(8 * b, 0, 40 * b, col + '99');
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.strokeStyle = col;
          c.lineWidth = 3;
          c.beginPath();
          c.ellipse(4 * b, 22 * b, 28 * b, 9 * b, 0, 0, TAU);
          c.stroke();
          c.restore();
          for (let i = 0; i < 7; i++) fxDiamond(c, -10 * b + Math.sin(i * 2.1) * 22 * b, Math.cos(i * 1.7 + s.x * 0.04) * 26 * b, 3 + (i % 3), i % 2 ? '#ffe0b0' : '#c98b5a', i + s.x * 0.04, 0.9);
        } else if (id === 'gokuen' || id === 'onimaru') {
          // 火焰冲击波
          fxCrescent(c, -14 * b, 0, 46 * b, 46 * b, ['rgba(255,120,40,0.35)', 'rgba(255,140,50,0.8)', '#ffe0a0'], 30 * b, 0.9, 0.08);
          fxCrescent(c, 0, 0, 38 * b, 44 * b, ['rgba(255,170,70,0.4)', 'rgba(255,170,70,0.85)', '#fff6d8'], 22 * b, 0.95, -0.05);
          this.glow(8 * b, 0, 40 * b, '#ff924888');
          for (let i = 0; i < 6; i++) {
            const yy = (i - 2.5) * 11 * b;
            c.save();
            c.globalCompositeOperation = 'lighter';
            c.globalAlpha = 0.8;
            c.fillStyle = i % 2 ? '#ffb347' : '#ff6a2a';
            c.beginPath();
            c.moveTo(-34 * b, yy);
            c.quadraticCurveTo(-10 * b, yy - 10 * b, 4 * b, yy);
            c.quadraticCurveTo(-12 * b, yy + 6 * b, -34 * b, yy);
            c.fill();
            c.restore();
          }
          for (let i = 0; i < 5; i++) {
            c.save();
            c.globalAlpha = 0.8;
            c.fillStyle = '#ffe08a';
            c.fillRect(-40 * b - i * 16, Math.sin(i * 2.3 + s.x * 0.08) * 28 * b, 2, 2);
            c.restore();
          }
        } else {
          fxCrescent(c, -12 * b, 0, 38 * b, 40 * b, [rgba(col, 0.32), rgba(col, 0.78), col2], 24 * b, 0.9);
          fxCrescent(c, -2 * b, 0, 32 * b, 36 * b, [rgba(col, 0.3), rgba(col, 0.7), col2], 14 * b, 0.9, 0, -1.2, 1.2);
          this.glow(8 * b, 0, 34 * b, col + '88');
        }
      } else {
        // 箭矢 / 弩矢：拖尾 + 箭杆 + 箭头 + 箭羽
        c.translate(s.x, gy);
        c.scale(dir, 1);
        fxArrow(c, 0, 0, w, { big: !!s.big, kind: id === 'suzaku' ? 'bolt' : 'arrow', trail: s.big ? 78 : 58, alpha: 1 });
        if (id === 'suzaku') {
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = 0.6;
          c.strokeStyle = '#e8b955';
          c.lineWidth = 2;
          c.beginPath();
          c.arc(-30, 0, 14, 0, TAU);
          c.stroke();
          c.restore();
        } else if (id === 'shimohane') {
          fxMist(c, -30, 0, 30, '#bfe9ff66', 0.6);
        }
        if (s.ult) {
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = 0.7;
          c.strokeStyle = col2;
          c.lineWidth = 2;
          c.beginPath();
          c.arc(-40, 0, 22, -1.2, 1.2);
          c.stroke();
          c.restore();
        }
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
    // 宽景背景随镜头横移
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
      // v14：闪身斩原位残影偏暗（黑烟剪影），与本体/普通残影区分。
      if (g.dark) {
        c.globalAlpha = g.t * 2.1;
        c.filter = 'brightness(0.32) saturate(0.45)';
      }
      c.translate(g.x, FLOOR - g.y);
      c.scale(g.dir * this.sx, this.sy);
      c.drawImage(g.art.frame, -g.art.x, -g.art.y);
      if (g.wp) drawWeaponLocal(this, c, g.wp, 0);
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
