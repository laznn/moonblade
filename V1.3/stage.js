'use strict';

const $ = (selector) => document.querySelector(selector);
const rnd = (a, b) => a + (b - a) * Math.random();
// v18：巨型 Boss 关场景放大（L5/L10/L15=1.25×、L16=1.5×）：世界视野 VIEW_W/VIEW_H、地面 FLOOR 随 sceneK 变化；
// 屏幕尺寸仍为 VW=960×H=540（HUD/屏幕层/清屏不变）。sceneK=1 时与 v17 完全一致（FLOOR=426、VIEW=960×540）。
const BASE_FLOOR = 426,
  W = 1152,
  H = 540;
let FLOOR = BASE_FLOOR; // v18：= 426 × sceneK（L5/L10/L15=532.5、L16=639）；其余 426
const VW = 960; // 屏幕宽（16:9 画面）；世界宽 W=1152
let VIEW_W = 960,
  VIEW_H = 540; // v18：世界视野尺寸 = VW/H × sceneK；sceneK=1 时同 v17
// v15：Boss 体型（1.0–3.0× 主角，按「渲染后的站姿身高 = size × 主角身高」验收）。
// 各角色底图原始身高不同（赤鬼 138 / 霜牙 146 / 蚀日 164 / 白夜 124 世界像素），
// 因此 bodyK(f) = size × 主角站姿身高 / 该角色底图站姿身高 → 渲染高度比精确等于 route[i].size。
// 外部环/星/文字的放大系数 = bodyK^0.82（柔和放大，3× → 约 2.1×）。
const CAM_BIG_BIAS = 16; // 巨型 Boss 给右侧留出的镜头余量（camX 0..192 内），保证 3× Boss 不越右缘
// 量一张站姿图（frame 0）不透明像素的包围盒高度；用于体型归一化（与 QA 像素测量同一基准）。
function frameBodyH(art) {
  const f = art && art[0];
  if (!f || !f.frame) return 0;
  try {
    const cv = f.frame;
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let y0 = 1e9, y1 = -1;
    for (let y = 0; y < cv.height; y++)
      for (let x = 0; x < cv.width; x++)
        if (d[(y * cv.width + x) * 4 + 3] > 24) { if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return y1 >= y0 ? y1 - y0 + 1 : 0;
  } catch {
    return 0;
  }
}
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
      // v15：单局制已删除 .wins 胜局点（index.html 不再有该元素）；保留空集合仅为兼容，渲染时容错跳过。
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
      this.practice !== d.practice ||
      this.practiceTrack !== d.practiceTrack
    ) {
      this.round = d.round;
      this.level = d.level;
      this.awake = d.awake;
      this.enrage = d.enrage;
      this.practice = d.practice;
      this.practiceTrack = d.practiceTrack;
      // v15/v33：单局制——闯关显示「第X关」、训练按轨道显示「新手教程 / 进阶教程」。
      $('#round').textContent = d.practice
        ? d.practiceTrack === 'advanced'
          ? '进阶教程'
          : '新手教程'
        : d.encounter
          ? '第' + (CN_NUM[d.level] || String(d.level + 1)) + '关'
          : '对战';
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
      if (!i && d.v12) {
        const rallyOn = !!(f.rallyHp > 0 && f.rallyClock > 0);
        if (prev.rally !== rallyOn) {
          hp.classList.toggle('rally', rallyOn);
          prev.rally = rallyOn;
        }
        const artReady = (f.artCD || 0) <= 0 && (f.stamina || 0) >= 20;
        if (prev.artReady !== artReady || prev.artW !== f.weapon) {
          const skBtn = $('#deck .binding.skill');
          const tSk = $('#touchpad [data-key=skill]');
          const info = typeof d.weaponArtInfo === 'function' ? d.weaponArtInfo() : null;
          if (skBtn) {
            skBtn.classList.toggle('ready', artReady);
            skBtn.classList.toggle('cd', (f.artCD || 0) > 0);
            if (info) skBtn.title = '战技「' + info.name + '」（U 或 防御中 K+J，消耗 20 精力）· ' + info.desc;
          }
          if (tSk) tSk.classList.toggle('ready', artReady);
          prev.artReady = artReady;
          prev.artW = f.weapon;
        }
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
      // v15：单局制——已移除胜局点 .wins；元素不存在时整段跳过（不访问 pips[0].parentNode，避免 TypeError）。
      if (pips && pips.length && d.wins && prev.wins !== d.wins[i]) {
        pips.forEach((el, j) => el.classList.toggle('won', j < d.wins[i]));
        if (pips[0].parentNode) pips[0].parentNode.setAttribute('aria-label', (i ? '赤鬼' : '白夜') + '胜' + d.wins[i] + '局');
        prev.wins = d.wins[i];
      }
      const { stamina, posture } = this.sides[i];
      if (stamina && (prev.stamina !== f.stamina || prev.staminaMax !== f.staminaMax)) {
        const smax = Math.max(1, f.staminaMax || 100);
        const spct = Math.max(0, Math.min(100, (f.stamina / smax) * 100));
        stamina.style.setProperty('--level', spct + '%');
        stamina.setAttribute('aria-valuenow', Math.floor(f.stamina));
        stamina.setAttribute('aria-valuemax', smax);
        stamina.setAttribute('title', '白夜精力 ' + Math.floor(f.stamina) + '/' + smax + '（L4/L8/L12/L16 每档 +10）');
        stamina.classList.toggle('low', spct < 34);
        stamina.classList.toggle('empty', spct < 14);
        prev.stamina = f.stamina;
        prev.staminaMax = smax;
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
    const sm = $('#style-meter');
    if (sm && d.v12) {
      const show = d.phase === 'fight' && (d.style || 0) >= 12;
      sm.hidden = !show;
      if (show) {
        const tier = d.styleTier();
        const rank = tier[1] || 'D';
        const title = tier[2] || '钝';
        const stMul = tier[3] || 1;
        const poMul = tier[4] || 1;
        const col = tier[6] || '#ffe98a';
        const prog = Math.round(d.styleProgress() * 100);
        const key = rank + '/' + prog;
        if (this.styleKey !== key) {
          this.styleKey = key;
          sm.style.setProperty('--sc', col);
          sm.style.setProperty('--sp', prog + '%');
          sm.dataset.rank = rank;
          const b = sm.querySelector('.sm-rank');
          const n = sm.querySelector('.sm-name');
          const m = sm.querySelector('.sm-buff');
          if (b && b.textContent !== rank) b.textContent = rank;
          if (n && n.textContent !== title) n.textContent = title;
          if (m) {
            const st = Math.round((stMul - 1) * 100);
            const po = Math.round((poMul - 1) * 100);
            const txt = st > 0 || po > 0 ? '回精+' + st + '% 破势+' + po + '%' : '连击提势';
            if (m.textContent !== txt) m.textContent = txt;
          }
        }
      }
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
  chargePerfect: { r: 186, h: 92, span: 3.0, thick: 64, dir: 1, bar: 210 },
  airCut: { r: 138, h: 64, span: 2.45, thick: 34, dir: 1, bar: 90 },
  airSpin: { r: 154, h: 74, span: 2.85, thick: 44, dir: 1, bar: 120 },
  artBlade: { r: 188, h: 48, span: 2.6, thick: 48, dir: 1, bar: 245 },
  artFan: { r: 164, h: 76, span: 3.0, thick: 46, dir: 1, bar: 140 },
  artHeavy: { r: 194, h: 96, span: 3.0, thick: 66, dir: 1, bar: 165 },
  artTwin: { r: 150, h: 64, span: 2.9, thick: 38, dir: 1, bar: 170 },
  artScythe: { r: 198, h: 74, span: 3.0, thick: 48, dir: 1, bar: 185 },
  artPolearm: { r: 210, h: 36, span: 2.0, thick: 38, dir: 1, bar: 270 },
  artRanged: { skip: true },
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
// v30：普通攻防（非奥义/处决/反击）的招式特效密度基准；50% 留白，让刀光、人物和预警更清楚。
const NORMAL_FX = 0.5;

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
// ============================================================================
// v20：18 把武器各自的持械/待机姿态（WEAPON_REST）。
// 生效条件：非攻击且 f.act ∈ idle/run/dash/jump（初始站位、待机、移动、冲刺；跳跃沿用）→ 替换默认「竖持」；
// 攻击/格挡/蓄力/受击/施法/处决/倒地仍走原 WEAPON_VIEW/GRIP + MOVE_STYLE 逻辑；不改判定。
// 坐标同 GRIP/WEAPON_VIEW：相对脚底局部像素，x 向前为正、y 向上为负；ang 弧度（0=前平指、负=上扬、正=下压、π=朝后）；
// len = WEAPON_VIEW[id].len 的倍率（实际握点→尖端长度）。拄地/点地/垂地类运行时把尖端限位到地面局部 y=+2（不穿地）。
// Boss 与玩家共用本表（随 bodyK 缩放；L10 巨斧=L10 拄地、L15 巨锤=L15 拄地、L16 日轮=L16 斜举过顶，均在安全区内）。
// family：vertical/chest/shoulder/reverse/plantdiag/trail/waist/chain/raise/upright/plant/sidelow/duallow/hold/halberd（15 类）。
// ============================================================================
const WEAPON_REST = {
  katana: { label: '居合竖持', family: 'vertical', x: 11, y: -62, ang: -1.42, len: 0.95, glow: { color: '#bfe9ff', r: 16, a: 0.22 } },
  fan: { label: '胸前斜开', family: 'chest', x: 16, y: -66, ang: -0.52, len: 0.95, glow: { color: '#ffe08a', r: 15, a: 0.22 } },
  onimaru: { label: '扛肩搭刀', family: 'shoulder', x: 2, y: -84, ang: -2.18, len: 0.86, glow: { color: '#ff9a5e', r: 17, a: 0.24 } },
  karasu: { label: '反手低垂', family: 'reverse', x: 10, y: -58, ang: 0.95, len: 1.0, glow: { color: '#53ffba', r: 13, a: 0.22 } },
  shimotsuki: { label: '斜点地', family: 'plantdiag', x: 6, y: -74, ang: 1.0, len: 1.0, glow: { color: '#9fefff', r: 15, a: 0.26 } },
  raikiri: { label: '斜背后拖', family: 'trail', x: 8, y: -60, ang: 2.55, len: 0.98, glow: { color: '#cf9aff', r: 14, a: 0.26 } },
  gokuen: { label: '扛肩巨棒', family: 'shoulder', x: 8, y: -82, ang: -2.62, len: 0.82, glow: { color: '#ff9248', r: 18, a: 0.26 } },
  eclipse: { label: '横持腰前', family: 'waist', x: 0, y: -58, ang: -0.08, len: 0.9, glow: { color: '#ffc559', r: 15, a: 0.24 } },
  meiyaku: { label: '垂链低持', family: 'chain', x: 12, y: -70, ang: 0.9, len: 0.85, glow: { color: '#b07cff', r: 14, a: 0.24 } },
  eclipseTrue: { label: '斜举向天', family: 'raise', x: 12, y: -84, ang: -1.18, len: 0.82, glow: { color: '#ffe08a', r: 18, a: 0.28 } },
  onibi: { label: '竖拄长枪', family: 'upright', x: 30, y: -80, ang: 1.5, len: 0.6, glow: { color: '#7fffe0', r: 16, a: 0.26 } },
  rekkigan: { label: '战斧拄地', family: 'plant', x: 8, y: -88, ang: 1.28, len: 0.95, glow: { color: '#ffb060', r: 18, a: 0.28 } },
  shimohane: { label: '弓侧低垂', family: 'sidelow', x: 20, y: -70, ang: 0.78, len: 0.95, glow: { color: '#bfe9ff', r: 14, a: 0.22 } },
  yofukuro: { label: '双镰低展', family: 'duallow', x: 8, y: -60, ang: 0.48, len: 0.85, glow: { color: '#ff8a98', r: 14, a: 0.24 } },
  suzaku: { label: '连弩抱持', family: 'hold', x: 14, y: -70, ang: -0.32, len: 0.78, glow: { color: '#e8b955', r: 14, a: 0.22 } },
  ryusei: { label: '斜立长戟', family: 'halberd', x: 8, y: -66, ang: -1.28, len: 0.9, glow: { color: '#c39bff', r: 16, a: 0.26 } },
  kyuyu: { label: '战锤拄地', family: 'plant', x: 8, y: -92, ang: 1.34, len: 0.92, glow: { color: '#6ff2c8', r: 18, a: 0.28 } },
  amaterasu: { label: '斜举过顶', family: 'raise', x: 14, y: -86, ang: -1.08, len: 0.72, glow: { color: '#ffe27a', r: 22, a: 0.34 } },
};
// v20/v26：后段 Boss 入场名号/执念 + 气场特性表（L9–L16；v26 补 L9 鬼灯与 L11–L14）。
// 纯视觉：不锁操作、不改判定；lowMotion 简化（小字、无划变/强闪/震屏）。
const BOSS_INTRO = {
  8: { name: '鬼灯', sub: '三途川的引渡人', kicker: '第九关 · 三途川', color: '#8fffe0', color2: '#eaffff' },
  9: { name: '铁牛', sub: '黑铁狱的铸兵匠', kicker: '第十关 · 黑铁狱', color: '#ffb060', color2: '#fff0c8' },
  10: { name: '白露', sub: '镜月湖的画师', kicker: '第十一关 · 镜月湖', color: '#bfe9ff', color2: '#ffffff' },
  11: { name: '夜枭', sub: '血枫林的清账人', kicker: '第十二关 · 血枫林', color: '#ff7a86', color2: '#ffe8ee' },
  12: { name: '铜雀', sub: '铜雀台的记名官', kicker: '第十三关 · 铜雀台', color: '#e8b955', color2: '#fff1c1' },
  13: { name: '星陨', sub: '陨星原的观星官', kicker: '第十四关 · 陨星原', color: '#c39bff', color2: '#fff1d2' },
  14: { name: '阎罗', sub: '收最后一笔账的人', kicker: '第十五关 · 九幽鬼门', color: '#7fffe0', color2: '#eafff8' },
  15: { name: '天照', sub: '绝不赊账的日轮', kicker: '第十六关 · 高天原', color: '#ffe08a', color2: '#fffbe8' },
};
const BOSS_ATMO = {
  9: ['furnace-glow', 'embers', 'gears', 'heat-haze', 'bull-eyes', 'boss-aura', 'molten-hit'],
  14: ['door-glow', 'ghost-gate', 'ghost-fires', 'talismans', 'mist', 'boss-aura', 'green-hit'],
  15: ['corona', 'sun-ring', 'swords16', 'petals', 'gold-dust', 'floor-gold', 'boss-aura', 'gold-hit'],
};
// 角色体量系数（武器随角色大小缩放；锚点本身已按各角色原图握点换算）。
// v15：BODY_K 全设 1——角色体型统一由 f.size 在 actor 上下文缩放（避免二次放大）；weaponPose 的 unit 仍取 1。
const BODY_K = [1, 1, 1, 1, 1];

// v29：16 个 Boss 各自的挥砍/张弓全身动作（纯视觉，不改判定）。
// coil=蓄势后撤 / drive=压上距离 / after=收势余步 / lean=躯干前倾剪切 /
// crouch=蓄势下沉 / stretch=出招伸展 / twist=肩胯扭转 / hop=跃起 /
// limb=程序化 Boss 的手臂与腿脚放大；lift/follow=兵器起落角度增幅；
// windFrame/strikeFrame/followFrame=现有 0–8 帧的姿势安排。
// v29 不再让 L1–L8 / L16 的挥剑只挪一点手臂；每个 Boss 一组独立数值。
const BOSS_CHOREO = [
  { label: '赤鬼·大上段', coil: 10, drive: 26, after: 8, lean: 0.24, crouch: 0.06, stretch: 0.04, twist: 0.04, hop: 0, limb: 1.14, lift: 0.34, follow: 0.24, ghosts: 2, windFrame: 3, strikeFrame: 4, followFrame: 5 },
  { label: '影鸦·双刃旋身', coil: 14, drive: 34, after: 10, lean: 0.18, crouch: 0.035, stretch: 0.03, twist: 0.12, hop: 2, limb: 1.05, lift: 0.28, follow: 0.30, ghosts: 2, windFrame: 6, strikeFrame: 4, followFrame: 5 },
  { label: '霜牙·冰刃大横断', coil: 16, drive: 36, after: 12, lean: 0.26, crouch: 0.055, stretch: 0.035, twist: 0.06, hop: 0, limb: 1.08, lift: 0.34, follow: 0.30, ghosts: 2, windFrame: 3, strikeFrame: 5, followFrame: 6 },
  { label: '雷鸦·紫电跃斩', coil: 14, drive: 32, after: 10, lean: 0.22, crouch: 0.04, stretch: 0.03, twist: 0.06, hop: 8, limb: 1.05, lift: 0.38, follow: 0.26, ghosts: 2, windFrame: 3, strikeFrame: 4, followFrame: 5 },
  { label: '狱鬼·鬼棒碎地', coil: 20, drive: 24, after: 8, lean: 0.28, crouch: 0.08, stretch: 0.05, twist: 0.04, hop: 0, limb: 1.22, lift: 0.32, follow: 0.32, ghosts: 3, windFrame: 3, strikeFrame: 4, followFrame: 5 },
  { label: '蚀日天君·蚀日横断', coil: 15, drive: 34, after: 14, lean: 0.22, crouch: 0.045, stretch: 0.03, twist: 0.08, hop: 3, limb: 1.04, lift: 0.30, follow: 0.28, ghosts: 2, windFrame: 3, strikeFrame: 4, followFrame: 6 },
  { label: '夜叉·锁镰回旋', coil: 12, drive: 30, after: 12, lean: 0.20, crouch: 0.04, stretch: 0.025, twist: 0.14, hop: 4, limb: 1.10, lift: 0.28, follow: 0.32, ghosts: 3, windFrame: 6, strikeFrame: 4, followFrame: 5 },
  { label: '蚀日·真·终焉大上段', coil: 20, drive: 36, after: 12, lean: 0.32, crouch: 0.07, stretch: 0.04, twist: 0.05, hop: 0, limb: 1.12, lift: 0.36, follow: 0.30, ghosts: 3, windFrame: 3, strikeFrame: 5, followFrame: 5 },
  { label: '鬼灯·幽枪滑步', coil: 8, drive: 44, after: 16, lean: 0.24, crouch: 0.035, stretch: 0.03, twist: 0.05, hop: 0, limb: 1.12, lift: 0.32, follow: 0.24, ghosts: 2, windFrame: 6, strikeFrame: 4, followFrame: 5 },
  { label: '铁牛·崩山重斧', coil: 24, drive: 22, after: 6, lean: 0.36, crouch: 0.10, stretch: 0.07, twist: 0.03, hop: 0, limb: 1.36, lift: 0.38, follow: 0.38, ghosts: 3, windFrame: 3, strikeFrame: 4, followFrame: 5 },
  { label: '白露·霜羽满弓', range: 'longbow', coil: 18, drive: 12, after: 4, lean: 0.28, crouch: 0.055, stretch: 0, twist: 0, hop: 0, limb: 1.12, lift: 0, follow: 0, ghosts: 0, windFrame: 6, strikeFrame: 4, followFrame: 4 },
  { label: '夜枭·血镰掠影', coil: 14, drive: 36, after: 14, lean: 0.20, crouch: 0.04, stretch: 0.025, twist: 0.12, hop: 5, limb: 1.14, lift: 0.30, follow: 0.32, ghosts: 3, windFrame: 6, strikeFrame: 4, followFrame: 5 },
  { label: '铜雀·机括后坐', range: 'crossbow', coil: 4, drive: 7, after: 0, lean: 0.06, crouch: 0.015, stretch: 0, twist: 0, hop: 0, limb: 1.08, lift: 0, follow: 0, ghosts: 0, windFrame: 6, strikeFrame: 4, followFrame: 4 },
  { label: '星陨·陨星回旋', coil: 16, drive: 38, after: 14, lean: 0.24, crouch: 0.045, stretch: 0.03, twist: 0.12, hop: 5, limb: 1.16, lift: 0.32, follow: 0.34, ghosts: 3, windFrame: 6, strikeFrame: 4, followFrame: 5 },
  { label: '阎罗·九幽坠锤', coil: 24, drive: 22, after: 8, lean: 0.32, crouch: 0.11, stretch: 0.05, twist: 0.05, hop: 0, limb: 1.32, lift: 0.32, follow: 0.40, ghosts: 3, windFrame: 3, strikeFrame: 4, followFrame: 5 },
  { label: '天照·日轮圆舞', coil: 18, drive: 40, after: 14, lean: 0.26, crouch: 0.05, stretch: 0.04, twist: 0.12, hop: 6, limb: 1.20, lift: 0.34, follow: 0.34, ghosts: 3, windFrame: 3, strikeFrame: 4, followFrame: 6 },
];

// 玩家弓/弩的拉弦、后坐（v29）；与 Boss 表分开，避免玩家被 Boss 的体型动作带着跑。
const PLAYER_RANGED_CHOREO = {
  shimohane: { coil: 11, drive: 8, after: 0, lean: 0.18, crouch: 0.035, stretch: 0, twist: 0, hop: 0, label: '霜羽·拉满后坐' },
  suzaku: { coil: 4, drive: 8, after: 0, lean: 0.07, crouch: 0.015, stretch: 0, twist: 0, hop: 0, label: '铜雀·机括后坐' },
};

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
  if (k === 'charge' || k === 'chargeMax' || k === 'chargePerfect') return { kind: 'overhead', heavy: true, charge: k !== 'charge', big: k === 'chargePerfect' };
  if (k === 'airCut') return { kind: 'diag', fast: true };
  if (k === 'airSpin') return { kind: 'backhand', heavy: true };
  if (k === 'artBlade') return { kind: 'blinkcut', heavy: true };
  if (k === 'artFan') return { kind: 'fanthrow', big: true };
  if (k === 'artHeavy') return { kind: 'smash', heavy: true, final: true };
  if (k === 'artTwin') return { kind: 'twin', big: true };
  if (k === 'artScythe') return { kind: 'hooksweep', pull: true, big: true };
  if (k === 'artPolearm') return { kind: 'thrust', long: true, blink: true };
  if (k === 'artRanged') return { kind: 'shootbig', multi: 3, real: true };
  return { kind: 'slash' };
}

// 动作进行到 live 段时换用的身体帧（只影响画面；不改 atlas / 判定）。
// v13：只有重劈/重砸/终焉大斩/下劈举刀过头（3），其余持械戒备（6）。
// v14：diag/backhand/blinkcut→4，crouch→5（蹲），jumpcut 起跳举刀→空中劈地（3→5）；
//      慢刀在 windup 举刀蓄力（frame 3）强化读招；快刀保持短促不举刀；既有横斩低平/重劈竖弧等不回归。
function visualPose(f, bossId = -1) {
  const base = pose(f);
  const a = attackOf(f);
  if (!a || f.act !== 'attack') return base;
  const mv = moveOf(f, a);
  const k = mv.kind;
  if (k === 'shoot' || k === 'shootbig' || k === 'shootult') return 4; // 弓/弩：平举瞄准（v29 的拉弦/手臂由 weaponPose 与弓臂驱动）
  // v29：Boss 的挥砍/劈砸用各自的三段姿势（蓄势→出招→收势），不再统一贴同一个“攻击帧”。
  const style = f.id && bossId >= 0 ? BOSS_CHOREO[bossId] : null;
  if (
    style &&
    !style.range &&
    !a.ult &&
    ['slash', 'twin', 'hook', 'twinhook', 'sweep', 'twinsweep', 'hooksweep', 'diag', 'backhand', 'overhead', 'smash', 'uppercut', 'spin'].includes(k)
  ) {
    if (f.age < a.wind) return style.windFrame;
    if (f.age < a.wind + a.live + 0.055) return style.strikeFrame;
    if (f.age < a.end) return style.followFrame;
  }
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
        map[id] = { canvas: cv, white: propWhite(cv), len: Math.max(20, has ? maxX - PROP_GX : ([161,167,163,123,161,167,167,165,153,167,167,167,167,167,167,167,167,167][i]||100)), real: true };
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
  let bowPull = 0;
  const mv = a && f.act === 'attack' ? moveOf(f, a) : null;
  // v20：非攻击的待机/移动/冲刺/跳跃 → 每把武器专属持械姿态（攻击/格挡/蓄力/受击/施法/处决/倒地不生效）。
  const restRec = !mv && (f.act === 'idle' || f.act === 'run' || f.act === 'dash' || f.act === 'jump') ? WEAPON_REST[w.id] || null : null;
  // 倒地时武器杵地；扇/弓/弩放低
  if (frame === 8) ang = v.down || 1.52;
  // v24：喝药时把兵器收起（画面由举瓶/进度环接管），避免刀光盖住药瓶。
  if (f.act === 'drink') hide = true;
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
      // v29：弦/箭真正被拉回，再在出弦瞬间弹回；玩家与 Boss 共用。
      if (f.age < a.wind) bowPull = easeInOut(pW);
      else bowPull = 1 - easeOut(clamp((f.age - a.wind) / 0.045, 0, 1));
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
  // v17：MOVE_STYLE.swing 覆盖挥砍轨迹（角度/位移；仅视觉，不改判定）
  const recS = a && f.attack && MOVE_STYLE[w.id] && MOVE_STYLE[w.id][f.attack];
  if (recS && recS.swing && f.age >= a.wind - 0.02) {
    const ee = easeOut(clamp((f.age - a.wind) / Math.max(0.04, a.live), 0, 1));
    if (recS.swing.a0 != null) ang = lerp(recS.swing.a0, recS.swing.a1 ?? recS.swing.a0, ee);
    if (recS.swing.dx != null) x += recS.swing.dx * unit * ee;
    if (recS.swing.dy != null) y += recS.swing.dy * unit * ee;
  }
  // v29：Boss 的兵器随各自风格起得更高、追得更低，并多留挥砍残影；
  // 弓/弩由 bowPull 驱动，不在此叠角度。
  const bossStyle = f.id && stage && stage.id >= 0 && BOSS_CHOREO[stage.id] ? BOSS_CHOREO[stage.id] : null;
  if (bossStyle && !bossStyle.range && a && f.act === 'attack' && !a.ult) {
    const bk = mv.kind;
    const kf = ['slash', 'twin', 'hook', 'twinhook', 'sweep', 'twinsweep', 'hooksweep', 'diag', 'backhand'].includes(bk)
      ? 1
      : ['overhead', 'smash', 'uppercut'].includes(bk)
        ? 0.82
        : ['thrust', 'twinthrust', 'thrustult'].includes(bk)
          ? 0.25
          : 0.55;
    if (f.age < a.wind) ang -= bossStyle.lift * kf * easeOut(clamp(f.age / Math.max(0.01, a.wind), 0, 1));
    else ang += bossStyle.follow * kf * easeOut(clamp((f.age - a.wind) / Math.max(0.04, a.live), 0, 1));
    ghosts = Math.max(ghosts, bossStyle.ghosts || 0);
  }
  // v20：待机/移动持械姿态覆盖（局部 x/y/ang/len；Boss 同表随 bodyK 缩放；不改判定）
  if (restRec) {
    x = restRec.x;
    y = restRec.y;
    ang = restRec.ang;
    lenK = restRec.len || 1;
  }
  // 目标长度与地面限位（武器尖不深插入地面；倒地/下劈时略收）
  // v15：大 Boss 的武器随身体 k 放大，但略收一点（k^-0.22），避免 3× Boss 的兵器过度出框/遮挡。
  const bodyScale = stage && stage.bodyK ? stage.bodyK(f) : f.size || 1;
  const sizeDamp = bodyScale > 1 ? Math.pow(bodyScale, -0.22) : 1;
  // v20：rest 姿态用设计长度（不乘 sizeDamp，保持持械比例）；拄地类把尖端限位到地面局部 y=+2（不穿地）。
  let target = (v.len || 90) * unit * lenK * (restRec ? 1 : sizeDamp);
  let tipY = y + Math.sin(ang) * target;
  if (restRec) {
    if (tipY > 2 && Math.sin(ang) > 0.15) {
      const lim = (2 - y) / Math.sin(ang);
      if (lim > 0) target = Math.max(target * 0.35, Math.min(target, lim));
    }
  } else if (tipY > 14 && Math.sin(ang) > 0.22) {
    const lim = (14 - y) / Math.sin(ang);
    if (lim > 0) target = Math.max(target * 0.42, Math.min(target, lim));
  }
  tipY = y + Math.sin(ang) * target;
  // v20：轻量 rest glow（尖端/刃光呼吸；lowMotion 关闭）
  let restGlow = null;
  if (restRec && restRec.glow && !lowMotion) {
    const cl = stage && stage.clock ? stage.clock : 0;
    const pl = 0.72 + 0.28 * Math.sin(cl * 2.6 + (restRec.glow.ph || 0));
    restGlow = {
      x: x + Math.cos(ang) * target + (restRec.glow.dx || 0),
      y: tipY + (restRec.glow.dy || 0),
      r: (restRec.glow.r || 18) * (0.9 + 0.14 * pl),
      color: restRec.glow.color,
      a: (restRec.glow.a || 0.28) * (0.55 + 0.55 * pl),
    };
  }
  return { id: w.id, x, y, ang, target, hide, ghosts, frame, bowPull, restId: restRec ? w.id : null, restLabel: restRec ? restRec.label : null, restFamily: restRec ? restRec.family : null, restGlow };
}

// v29：弓的拉弦手与手臂。弓身/弦由 Forge.custom 画；这只手随 bowPull 从弦上被拉回，
// 让「站桩放箭」变成看得见的拉满弓、松弦。只影响弓，不改判定。
function drawBowArm(stage, c, f, wp) {
  if (!wp || wp.id !== 'shimohane' || wp.hide || f.id) return;
  const pull = clamp(wp.bowPull || 0, 0, 1);
  if (pull <= 0.02) return;
  const k = wp.target / 70;
  const nock = -20 - 14 * pull;
  const nockY = -10 * pull;
  const hx = wp.x + (Math.cos(wp.ang) * nock - Math.sin(wp.ang) * nockY) * k;
  const hy = wp.y + (Math.sin(wp.ang) * nock + Math.cos(wp.ang) * nockY) * k;
  const boss = !!f.id;
  const sx = boss ? -6 : 2;
  const sy = boss ? -88 : -80;
  const ex = sx + (hx - sx) * 0.45 + 2;
  const ey = sy + (hy - sy) * 0.45 - 9;
  c.save();
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.strokeStyle = '#171220';
  c.lineWidth = boss ? 7 : 7.4;
  c.beginPath();
  c.moveTo(sx, sy);
  c.lineTo(ex, ey);
  c.lineTo(hx, hy);
  c.stroke();
  c.strokeStyle = boss ? '#587894' : '#c8d7d9';
  c.lineWidth = boss ? 4.4 : 4.8;
  c.beginPath();
  c.moveTo(sx, sy);
  c.lineTo(ex, ey);
  c.stroke();
  c.strokeStyle = boss ? '#a8c8dd' : '#f3f0e6';
  c.lineWidth = boss ? 3.6 : 4;
  c.beginPath();
  c.moveTo(ex, ey);
  c.lineTo(hx, hy);
  c.stroke();
  c.strokeStyle = boss ? '#d8f7ff' : '#5ec9cc';
  c.lineWidth = boss ? 1.3 : 1.5;
  c.beginPath();
  c.moveTo(ex, ey);
  c.lineTo(hx, hy);
  c.stroke();
  c.fillStyle = '#171220';
  c.beginPath();
  c.arc(hx, hy, boss ? 4.8 : 4.4, 0, TAU);
  c.fill();
  c.fillStyle = boss ? '#c7e7f2' : '#d4bd9c';
  c.beginPath();
  c.arc(hx + 0.6, hy - 0.4, boss ? 3.1 : 2.8, 0, TAU);
  c.fill();
  c.strokeStyle = boss ? '#8fb2c8' : '#8b6a4a';
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(hx - 2.4, hy - 1.4);
  c.lineTo(hx + 2.4, hy + 1.2);
  c.stroke();
  c.restore();
}

// 在给定局部变换（角色脚底原点、面向已镜像）中画武器道具（含白闪剪影）。
function drawWeaponLocal(stage, c, wp, flash = 0) {
  if (!wp || wp.hide) return;
  if(Forge.custom(c,wp,flash)) return;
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
  // v20：rest 姿态的轻量刃光/尖端余韵（局部坐标；已在角色缩放上下文中）
  if (wp.restGlow) {
    const g = wp.restGlow;
    c.save();
    c.globalCompositeOperation = 'lighter';
    fxGlow(c, g.x, g.y, g.r, g.color, g.a);
    c.restore();
  }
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
  const kx = Math.pow(stage && stage.bodyK ? stage.bodyK(f) : 1, 0.82); // v15：命中附带的环随目标（归一化）体型放大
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
      stage.ring(sx, sy, '#9a6cff', 86 * kx, 0.3, 3);
      stage.burst(sx, sy, 8, ['#c9a3ff', '#ffe08a'], 1.1, 'shard');
      break;
    case 'amaterasu':
      stage.ring(sx, sy, '#ffe27a', 132 * kx, 0.36, 4);
      stage.burst(sx, sy, 9, ['#fff6c8', '#ffd25a'], 1.1, 'shard');
      break;
    case 'onibi':
      stage.ring(sx, sy, '#7fffe0', 88 * kx, 0.3, 3);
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
      stage.ring(sx, sy, '#e8b955', 76 * kx, 0.26, 3);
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
  // v16：每把武器命中签名（与 slash 签名呼应；奥义命中由 ULT_STYLE/event hit 处理，避免过载）。
  if (data && data.ult) return;
  switch (wid) {
    case 'katana':
      stage.burst(sx, sy, 7, ['#ffd7e6', '#ffffff'], 0.9, 'shard');
      break;
    case 'onimaru':
      stage.burst(sx, sy, 7, ['#ff7a3a', '#ffe0a0'], 0.95);
      stage.ring(sx, sy, '#ff8a3a', 68 * kx, 0.24, 2.6);
      break;
    case 'shimotsuki':
      stage.burst(sx, sy, 8, ['#eaffff', '#8feaff'], 0.95, 'shard');
      stage.ring(sx, sy, '#bff6ff', 74 * kx, 0.26, 2.4);
      break;
    case 'meiyaku':
      stage.bolt(sx + 30, sy - 16, sx - 34, sy + 20, '#b07cff', 0.16);
      stage.burst(sx, sy, 7, ['#b07cff', '#ffb15c'], 0.95, 'shard');
      break;
    case 'eclipseTrue':
      stage.ring(sx, sy, '#ffe08a', 92 * kx, 0.3, 3);
      stage.burst(sx, sy, 8, ['#ffe08a', '#b58bff'], 1.05, 'shard');
      break;
    case 'rekkigan':
      stage.burst(sx, sy, 8, ['#c98b5a', '#ffe0b0'], 0.9, 'shard');
      stage.burst(sx, FLOOR - 4, 6, ['#8a6a4a', '#c9a27a'], 0.5);
      break;
    case 'kyuyu':
      stage.ring(sx, sy, '#6ff2c8', 78 * kx, 0.26, 2.6);
      stage.burst(sx, sy, 8, ['#6ff2c8', '#d8fff8'], 0.95, 'shard');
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
  fox_onibi: 'assets/chars/fox_onibi_v26.webp',
  oni_rekkigan: 'assets/chars/oni_rekkigan_v26.webp',
  raven_shimohane: 'assets/chars/raven_shimohane_v26.webp',
  raven_yofukuro: 'assets/chars/raven_yofukuro_v26.webp',
  emperor_suzaku: 'assets/chars/emperor_suzaku_v26.webp',
  emperor_ryusei: 'assets/chars/emperor_ryusei_v26.webp',
  oni_kyuyu: 'assets/chars/oni_kyuyu_v26.webp',
  fox_amaterasu: 'assets/chars/fox_amaterasu_v26.webp',
};
// 敌方头像裁切（按底图；派生角色沿用底图布局）
const PORTRAIT = {
  oni: [80, 5, 48],
  raven: [84, 5, 51],
  fox: [84, 5, 51],
  emperor: [108, 10, 62],
};
// v18：scaleOverride 用于高清 Boss 重绘（从 1536×1024 母版按 baseScale×bodyK 重新裁切 → 1 美术像素≈1 世界像素）。
function cropSheet(img, id, elite = false, ownPalette = false, scaleOverride = 0) {
  const baseScale = [0.397, 0.438, 0.449, 0.478, 0.533][id] * (elite ? 1.055 : 1);
  const sheet = atlas[id].map(([l, t, r, b, x, y]) => {
    const scale = scaleOverride || baseScale;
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
  // v18：附带来源母版与基础缩放，供高清重裁（cropSheet 直接调用时不带这些字段也不影响）。
  sheet.source = img;
  sheet.baseScale = baseScale;
  sheet.ownPalette = !!ownPalette;
  return sheet;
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
    case 'retreat':
      // v27：后撤/后跃只用现有 0–8 帧。后跃/后滑显示腾空帧；重步后撤交替跑动帧。
      return f.y ? 2 : f.retreatKind === 'stride' ? 1 + (Math.floor(f.age * 13) % 2) : 2;
    case 'drink':
      // v24：用“格挡/举械”那一帧的抬手姿态，收起兵器后读作举瓶饮药。
      return 6;
    case 'cast':
      return f.age < f.duration - 0.44 || !f.duration ? 3 : 5;
    case 'attack': {
      const a = attackOf(f);
      if (f.attack === 'dive' && f.y > 0) return a.pose;
      // v17：MOVE_STYLE.pose 可覆盖出招/收招身体帧（仅用现有 0–8 帧）
      const recP = MOVE_STYLE[f.weapon] && MOVE_STYLE[f.weapon][f.attack];
      if (recP && recP.pose != null && f.age >= a.wind - 0.02) return recP.pose;
      if (f.age < a.wind) return a.pose === 4 && !a.ult ? 6 : 3;
      if (f.age > a.end - 0.127) return a.pose === 4 ? 5 : 6;
      return a.pose;
    }
    default:
      return f.y ? 2 : 0;
  }
}
// ============================================================================
// v16：18 把武器奥义专属演出配置（按武器 id；tier 越后越华丽：1 精炼 2 多层 3 全屏+二段 4 天照级）。
// tier 驱动：屏闪/震屏/暗场强度、全屏要素、二段爆发；weapon id 驱动各自专属组合（见 drawUltWorld / specialBackdrop）。
// ============================================================================
const ULT_STYLE = {
  katana: { tier: 4, kind: 'taito', dim: '#05060f', dimA: 0.78, c1: '#eaf6ff', c2: '#bfe9ff', screen: 'moon', world: ['taito'] },
  fan: { tier: 1, dim: '#1a1420', dimA: 0.34, c1: '#ffe9a8', c2: '#fff6d8', world: ['fanstorm'] },
  onimaru: { tier: 1, dim: '#241008', dimA: 0.42, c1: '#ff7a3a', c2: '#ffe0a0', world: ['pillars', 'cracks', 'ember'] },
  karasu: { tier: 2, dim: '#0c1210', dimA: 0.46, c1: '#53ffba', c2: '#ff3d4d', world: ['shadowcuts', 'feathers'] },
  shimotsuki: { tier: 2, dim: '#0a1424', dimA: 0.46, c1: '#bfe9ff', c2: '#ffffff', world: ['icemoon', 'frost'] },
  raikiri: { tier: 2, dim: '#120e24', dimA: 0.46, c1: '#e8d4ff', c2: '#ffffff', world: ['thunder', 'arcs'] },
  gokuen: { tier: 2, dim: '#220c08', dimA: 0.5, c1: '#ff8a2e', c2: '#ffe9a0', world: ['pillars', 'cracks', 'firering', 'ember'] },
  eclipse: { tier: 3, dim: '#120a24', dimA: 0.56, c1: '#c9a3ff', c2: '#ffe08a', screen: 'void', world: ['rifts', 'pillars', 'crosscuts'] },
  meiyaku: { tier: 2, dim: '#140c22', dimA: 0.5, c1: '#b07cff', c2: '#ffb15c', world: ['chains', 'soulring'] },
  eclipseTrue: { tier: 4, dim: '#06040e', dimA: 0.66, c1: '#ffe08a', c2: '#b58bff', screen: 'blackhole', world: ['blackhole', 'bigarcs', 'rifts', 'pillars'] },
  onibi: { tier: 3, dim: '#06181a', dimA: 0.52, c1: '#7fffe0', c2: '#fff6c0', world: ['spears', 'ghostfire', 'starburst'] },
  rekkigan: { tier: 3, dim: '#1e140a', dimA: 0.5, c1: '#ffcf8a', c2: '#c98b5a', world: ['spikes', 'cracks', 'rockfall', 'shockring'] },
  shimohane: { tier: 3, dim: '#081422', dimA: 0.5, c1: '#bfe9ff', c2: '#ffffff', world: ['arrowrain', 'icering', 'bigarrow'] },
  yofukuro: { tier: 3, dim: '#1c0810', dimA: 0.52, c1: '#ff8a98', c2: '#ffd0d8', world: ['vortex', 'bloodfeathers', 'rings'] },
  suzaku: { tier: 3, dim: '#1a1408', dimA: 0.5, c1: '#e8b955', c2: '#d8ffe8', world: ['gears', 'arrowrain', 'bolts'] },
  ryusei: { tier: 3, dim: '#100a1e', dimA: 0.54, c1: '#c39bff', c2: '#fff1c1', world: ['meteors', 'halberd', 'starring', 'explosion'] },
  kyuyu: { tier: 3, dim: '#061514', dimA: 0.56, c1: '#6ff2c8', c2: '#d8fff8', world: ['tripleslam', 'ghostpillars', 'cracks', 'shockring'] },
  amaterasu: { tier: 4, dim: '#1a0e04', dimA: 0.64, c1: '#ffe27a', c2: '#fffbe8', screen: 'eclipse', world: ['sun', 'pillars', 'solarblades', 'explosion', 'ember'] },
};
// v17：奥义题字副题（≤10 字；太刀主标题=「一闪」、副题=「月影一闪」；L16 双行「天照·日蚀 / 终焉 · 日蚀」）。
const ULT_SUB = {
  katana: '月影一闪',
  fan: '千羽回风',
  onimaru: '赤焰裂地',
  karasu: '千羽乱舞',
  shimotsuki: '冰月霜华',
  raikiri: '奔雷落尽',
  gokuen: '焚天震地',
  eclipse: '紫金天罚',
  meiyaku: '轮回锁狱',
  eclipseTrue: '黑金裂空',
  onibi: '穿魂鬼火',
  rekkigan: '岩柱崩天',
  shimohane: '霜羽箭雨',
  yofukuro: '血羽旋舞',
  suzaku: '连弩倾泻',
  ryusei: '星坠陨群',
  kyuyu: '三震青焰',
  amaterasu: '终焉 · 日蚀',
};

// ===== v16：奥义世界空间 helper（岩刺 / 光柱 / 陨石 / 齿轮 / 落箭 / 星爆）=====
function postV(age, a) {
  return clamp((age - (a.wind + a.live + 0.1)) / 0.32, 0, 1);
}
function fxBigStar(c, x, y, r, col, col2, alpha = 1, rot = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha;
  for (const [rr, w, fill] of [[r, r * 0.16, col], [r * 0.62, r * 0.1, col2]]) {
    c.fillStyle = fill;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const r2 = i % 2 ? w : rr;
      if (i) c.lineTo(Math.cos(a) * r2, Math.sin(a) * r2 * 0.82);
      else c.moveTo(Math.cos(a) * r2, Math.sin(a) * r2 * 0.82);
    }
    c.closePath();
    c.fill();
  }
  c.restore();
}
function fxPillar(c, x, baseY, p, w, h, col, col2, alpha = 1) {
  if (p <= 0) return;
  const e = easeOut(clamp(p, 0, 1));
  const hh = h * e;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha * Math.min(1, p * 2.2);
  const g = c.createLinearGradient(0, baseY - hh, 0, baseY);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.25, rgba(col, 0.45));
  g.addColorStop(0.8, rgba(col, 0.85));
  g.addColorStop(1, rgba(col2, 0.95));
  c.fillStyle = g;
  c.fillRect(x - w * 0.7, baseY - hh, w * 1.4, hh);
  c.fillStyle = rgba(col2, 0.9);
  c.fillRect(x - w * 0.28, baseY - hh, w * 0.56, hh);
  c.fillRect(x - w * 0.1, baseY - hh, w * 0.2, hh);
  c.globalAlpha = alpha * 0.9 * e;
  c.fillStyle = rgba(col, 0.6);
  c.beginPath();
  c.ellipse(x, baseY, w * 2.2, w * 0.5, 0, 0, TAU);
  c.fill();
  for (let i = 0; i < 5; i++) {
    c.fillStyle = i % 2 ? col : col2;
    c.fillRect(x + Math.sin(i * 2.1 + baseY * 0.1) * w * 0.9, baseY - hh - (i % 2) * 12, 3, 6);
  }
  c.restore();
}
function fxSpike(c, x, baseY, p, h, w, col, col2, alpha = 1) {
  if (p <= 0) return;
  const e = easeOut(clamp(p, 0, 1));
  const hh = h * e;
  c.save();
  c.globalAlpha = alpha * Math.min(1, p * 2.6);
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(x - w, baseY);
  c.lineTo(x - w * 0.55, baseY - hh * 0.55);
  c.lineTo(x - w * 0.16, baseY - hh);
  c.lineTo(x + w * 0.3, baseY - hh * 0.72);
  c.lineTo(x + w * 0.5, baseY - hh * 0.42);
  c.lineTo(x + w, baseY);
  c.closePath();
  c.fill();
  c.fillStyle = col2;
  c.beginPath();
  c.moveTo(x - w * 0.32, baseY);
  c.lineTo(x - w * 0.08, baseY - hh * 0.82);
  c.lineTo(x + w * 0.12, baseY - hh * 0.66);
  c.lineTo(x + w * 0.28, baseY);
  c.closePath();
  c.fill();
  c.restore();
}
function fxMeteor(c, x, y, p, size, col, col2, alpha = 1) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha;
  const ang = -0.9;
  for (let i = 1; i <= 5; i++) {
    const d = i * size * 1.2;
    c.fillStyle = i < 3 ? col : col2;
    c.globalAlpha = alpha * (0.36 - i * 0.05);
    c.beginPath();
    c.ellipse(x - Math.cos(ang) * d, y - Math.sin(ang) * d, size * (1.1 - i * 0.12), size * (0.6 - i * 0.07), ang, 0, TAU);
    c.fill();
  }
  c.globalAlpha = alpha;
  const g = c.createRadialGradient(x - size * 0.2, y - size * 0.2, size * 0.1, x, y, size * 1.5);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.35, col2);
  g.addColorStop(0.75, col);
  g.addColorStop(1, rgba(col, 0));
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, size * 1.5, 0, TAU);
  c.fill();
  c.fillStyle = col;
  c.beginPath();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    const rr = size * (0.62 + (i % 2) * 0.3);
    if (i) c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    else c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath();
  c.fill();
  c.restore();
}
function fxGearShape(c, x, y, r, rot, col, col2, alpha = 1) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.globalAlpha = alpha;
  c.fillStyle = col;
  for (let i = 0; i < 12; i++) {
    c.rotate(TAU / 12);
    c.beginPath();
    c.moveTo(-r * 0.24, -r * 0.78);
    c.lineTo(0, -r * 1.08);
    c.lineTo(r * 0.24, -r * 0.78);
    c.closePath();
    c.fill();
  }
  c.beginPath();
  c.arc(0, 0, r * 0.8, 0, TAU);
  c.fill();
  c.fillStyle = col2;
  c.beginPath();
  c.arc(0, 0, r * 0.56, 0, TAU);
  c.fill();
  c.fillStyle = '#3a2a16';
  c.beginPath();
  c.arc(0, 0, r * 0.42, 0, TAU);
  c.fill();
  for (let i = 0; i < 6; i++) {
    c.rotate(TAU / 6);
    c.fillStyle = rgba(col2, 0.85);
    c.fillRect(-r * 0.07, -r * 0.4, r * 0.14, r * 0.2);
  }
  c.fillStyle = col2;
  c.beginPath();
  c.arc(0, 0, r * 0.12, 0, TAU);
  c.fill();
  c.restore();
}
function fxArrowFall(c, x, y, p, len, col, col2, alpha = 1) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha;
  c.strokeStyle = col;
  c.lineWidth = 2.4;
  c.beginPath();
  c.moveTo(x, y - len * 1.7);
  c.lineTo(x, y);
  c.stroke();
  c.strokeStyle = col2;
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(x, y - len * 1.6);
  c.lineTo(x, y - len * 0.2);
  c.stroke();
  c.fillStyle = col2;
  c.beginPath();
  c.moveTo(x - 5, y - 9);
  c.lineTo(x, y + 3);
  c.lineTo(x + 5, y - 9);
  c.closePath();
  c.fill();
  c.fillStyle = col;
  c.fillRect(x - 4, y - len * 1.55, 8, 4);
  c.fillStyle = col2;
  c.fillRect(x - 1, y - len * 1.6, 2, len * 1.5);
  c.restore();
}

// ============================================================================
// v16：每把武器招式签名（WEAPON_SIG，18 项）—— 每次出招由 weaponSig() 叠加专属元素（月白樱瓣/金羽/赤焰余烬/
// 黑羽双影/冰晶霜雾/电弧雷花/火舌火星/虚空裂痕/锁链残影/黑金裂空/青焰枪线鬼火/碎石岩尘/冰羽箭尾/血羽红弧/
// 齿轮铜屑/星屑星轨/青焰裂纹/日辉日珥），并对 1–2 个招牌招额外强化（sig 列表）。仅视觉，不改判定。
// ============================================================================
const WEAPON_SIG = {
  katana: { c: '#ffd7e6', c2: '#ffffff', petal: 'sakura', sig: ['cut', 'fastCut', 'slowCut', 'back', 'fastBack', 'slowBack'] },
  fan: { c: '#ffe6a8', c2: '#fff6d8', petal: 'feather', sig: ['fanslash', 'fanflick', 'fanthrow'] },
  onimaru: { c: '#ff7a3a', c2: '#ffd9a0', petal: 'ember', sig: ['hcut', 'hslam', 'slowChop'] },
  karasu: { c: '#53ffba', c2: '#0e1b14', petal: 'blackfeather', sig: ['cut', 'blinkcut', 'tslash', 'tsweep'] },
  shimotsuki: { c: '#bfe9ff', c2: '#ffffff', petal: 'ice', sig: ['cut', 'diag', 'frostwave'] },
  raikiri: { c: '#e8d4ff', c2: '#ffffff', petal: 'bolt', sig: ['thrust', 'hchop', 'tstab'] },
  gokuen: { c: '#ff8a2e', c2: '#ffe9a0', petal: 'flame', sig: ['hslam', 'hchop', 'infernowave'] },
  eclipse: { c: '#c9a3ff', c2: '#ffe08a', petal: 'void', sig: ['cut', 'beam', 'blinkcut'] },
  meiyaku: { c: '#b07cff', c2: '#e9dcff', petal: 'chain', sig: ['ssweep', 'scut', 'crouch'] },
  eclipseTrue: { c: '#ffe08a', c2: '#b58bff', petal: 'rift', sig: ['beam', 'hchop', 'back'] },
  onibi: { c: '#7fffe0', c2: '#fff6c0', petal: 'ghost', sig: ['pthrust', 'pthrust2', 'psweep', 'crouch'] },
  rekkigan: { c: '#ffcf8a', c2: '#c98b5a', petal: 'rock', sig: ['jumpcut', 'hslam', 'hchop'] },
  shimohane: { c: '#bfe9ff', c2: '#ffffff', petal: 'icefeather', sig: ['shotA', 'shotB', 'shotC'] },
  yofukuro: { c: '#ff8a98', c2: '#ffd0d8', petal: 'blood', sig: ['ssweep', 'scut', 'crouch'] },
  suzaku: { c: '#e8b955', c2: '#d8ffe8', petal: 'gear', sig: ['shotA', 'shotB', 'shotC', 'psweep'] },
  ryusei: { c: '#c39bff', c2: '#fff1c1', petal: 'star', sig: ['jumpcut', 'psweep', 'pthrust2', 'hslam'] },
  kyuyu: { c: '#6ff2c8', c2: '#d8fff8', petal: 'cyanflame', sig: ['hslam', 'hcut', 'jumpcut'] },
  amaterasu: { c: '#ffe27a', c2: '#fffbe8', petal: 'sun', sig: ['diag', 'beam', 'hchop', 'psweep'] },
};

// ============================================================================
// v16：武器招式签名绘制（在 slash() 末尾调用；actor 本地坐标：脚底原点、面向已镜像、已按体型缩放）。
// 每次出招叠加该武器专属元素；招牌招（WEAPON_SIG[id].sig）额外强化。仅视觉，不改判定。
// ============================================================================
function weaponSig(stage, f, w, a, p, kind, mv) {
  const c = stage.ctx;
  const sg = WEAPON_SIG[w.id];
  if (!sg) return;
  const key = f.attack || '';
  const isSig = sg.sig.includes(key);
  const e = easeOut(clamp(p, 0, 1));
  const q = 1 - p;
  const low = lowMotion;
  const N = (n) => (low ? Math.ceil(n * 0.4) : Math.max(1, Math.ceil(n * NORMAL_FX)));
  const c1 = sg.c, c2 = sg.c2;
  switch (w.id) {
    case 'katana': {
      // 月白细弧 + 樱瓣 + 收刀残月；招牌：cut 居合闪线 / back 收刀残月
      for (let i = 0; i < N(isSig ? 10 : 5); i++) fxFeather(c, 26 + i * 16 * e + Math.sin(i * 2.1) * 10, -62 + Math.cos(i * 1.7) * 26 - i * 3, 9 + (i % 2) * 3, i * 0.8 + p * 2, i % 2 ? c1 : c2, 0.85 * q);
      fxLine(c, -18, -66, 30 + 150 * e, -68, '#eaf6ff', 1.6, 0.55 * q);
      if (isSig && (key === 'cut' || key === 'fastCut' || key === 'slowCut')) {
        // 居合：极细银白闪线 + 刀尖亮星 + 樱瓣爆散
        fxLine(c, -34, -62, 40 + 176 * e, -64, '#ffffff', 2.6, 0.9 * q);
        fxLine(c, 4, -56, 60 + 150 * e, -56, '#bfe9ff', 1.4, 0.7 * q);
        fxGlow(c, 44 + 150 * e, -64, 26, '#ffffff', 0.75 * q);
        for (let i = 0; i < N(8); i++) fxFeather(c, 62 + i * 12 * e, -74 + Math.sin(i * 1.9) * 22, 11, i + p * 3, i % 2 ? '#ffd7e6' : '#ffffff', 0.9 * q);
      }
      if (isSig && (key === 'back' || key === 'fastBack' || key === 'slowBack')) {
        // 收刀残月：身后一弯细月牙 + 慢收刀樱瓣
        fxCrescent(c, -46, -58, 48 + 16 * e, 42 + 12 * e, ['rgba(255,215,230,0.25)', 'rgba(255,240,246,0.78)', '#ffffff'], 12, 0.92 * q, 0.62);
        for (let i = 0; i < N(6); i++) fxFeather(c, -24 - i * 10 * e, -86 + Math.cos(i * 1.4) * 18, 10, i * 0.9, '#ffd7e6', 0.8 * q);
      }
      break;
    }
    case 'fan': {
      // 金骨扇风 + 羽片；招牌 fanthrow/fanslash：金羽旋涡
      for (let i = 0; i < N(isSig ? 9 : 4); i++) {
        const aa = -0.9 + i * 0.22 + p * 0.4;
        fxFeather(c, 42 + Math.cos(aa) * (46 + 26 * e) + (i % 2) * 16, -56 + Math.sin(aa) * (38 + 20 * e), 12 + (i % 3) * 3, aa + 1.1 + p * 2, i % 2 ? c1 : c2, 0.88 * q);
      }
      for (let i = 0; i < 3; i++) fxLine(c, 26, -64 + i * 10, 42 + (90 + i * 14) * e, -58 + i * 12, c1, 1.8, 0.5 * q);
      if (key === 'fanthrow') fxRingLocal(c, 74 + 60 * e, -72, 22 + 34 * e, 22 + 34 * e, c2, 2.4, 0.75 * q);
      break;
    }
    case 'onimaru': {
      // 赤焰重弧 + 余烬 + 地尘；招牌 hslam/hcut：地面裂纹 + 赤焰余烬爆
      for (let i = 0; i < N(isSig ? 11 : 6); i++) fxSpark(c, 40 + i * 13 * e + Math.sin(i * 2.3) * 10, -58 + Math.cos(i * 1.6) * 34 - 8, 5 + (i % 3) * 2, i % 2 ? '#ffb347' : '#ffe9a0');
      if (isSig) {
        for (let i = 0; i < N(5); i++) fxLine(c, 58 + i * 8, -4, 76 + i * 12 + 28 * e, -6 + (i % 2 ? 5 : -3), i % 2 ? '#ff8a3a' : '#ffd9a0', 2.4, 0.7 * q);
        fxArc(c, { cx: 58 + 40 * e, cy: -56, r: 92, hh: 74, a0: -1.7, a1: 1.0, thick: 28, tilt: -0.1, pal: ['rgba(255,140,60,0.25)', 'rgba(255,150,70,0.65)', '#fff0c8'], p, grow: 2.4 });
        for (let i = 0; i < N(6); i++) fxDiamond(c, 96 + i * 12 * e, -8 - (i % 3) * 10 - 10 * e, 3 + (i % 2), '#c98b5a', i + p * 2, 0.8 * q);
      }
      break;
    }
    case 'karasu': {
      // 黑羽 + 双影 + 双弧；招牌 cut/blinkcut/tsweep：黑羽双影 + 青绿/赤红双弧
      for (let i = 0; i < N(isSig ? 11 : 6); i++) fxFeather(c, 36 + i * 14 * e + Math.sin(i * 2.2) * 12, -62 + Math.cos(i * 1.8) * 26, 13 + (i % 2) * 4, i * 0.8 + p * 2.4, i % 2 ? '#0e1b14' : '#2a3a30', 0.9 * q);
      for (let i = 0; i < N(isSig ? 7 : 3); i++) fxDiamond(c, 46 + i * 15 * e, -64 + Math.sin(i * 1.7) * 28, 2.6 + (i % 2), i % 2 ? '#53ffba' : '#ff5a6a', i + p * 3, 0.85 * q);
      if (isSig) {
        fxCrescent(c, 22, -66, 112 + 26 * e, 58 + 14 * e, ['rgba(10,18,14,0.4)', 'rgba(20,30,26,0.7)', '#53ffba'], 16, 0.8 * q, -0.32);
        fxCrescent(c, 10, -58, 96 + 20 * e, 48 + 10 * e, ['rgba(255,60,80,0.2)', 'rgba(255,80,96,0.6)', '#ff5a6a'], 12, 0.8 * q, 0.3);
        fxGlow(c, 84 + 40 * e, -62, 34, '#53ffba', 0.5 * q);
      }
      break;
    }
    case 'shimotsuki': {
      // 冰晶 + 霜雾 + 冻星光；招牌 cut/diag/frostwave：冰晶爆裂 + 冻星
      fxMist(c, 48 + 30 * e, -60, 52, '#9fefff66', 0.55 * q);
      for (let i = 0; i < N(isSig ? 10 : 5); i++) fxDiamond(c, 36 + i * 15 * e + Math.sin(i * 2.1) * 12, -60 + Math.cos(i * 1.7) * 30, 3.4 + (i % 3), i % 2 ? '#eaffff' : '#8feaff', i + p * 2.4, 0.9 * q);
      if (isSig) {
        for (let i = 0; i < N(5); i++) fxLine(c, 70 + 30 * e, -62, 70 + 30 * e + Math.cos(i * 1.25) * 26, -62 + Math.sin(i * 1.25) * 26, '#ffffff', 1.8, 0.8 * q);
        fxRingLocal(c, 70 + 36 * e, -62, 18 + 26 * e, 18 + 26 * e, '#bff6ff', 2.2, 0.75 * q);
      }
      break;
    }
    case 'raikiri': {
      // 电弧 + 雷花；招牌 thrust/hchop/tstab：多道电弧 + 雷花星爆
      for (let i = 0; i < N(isSig ? 5 : 2); i++) fxZig(c, 30 + i * 14, -84 + i * 10, 80 + i * 18 * e + 30 * e, -62 + i * 6, i % 2 ? '#e8d4ff' : '#ffffff', 2.2, 11, i + 2, 5);
      for (let i = 0; i < N(isSig ? 8 : 4); i++) fxSpark(c, 50 + i * 16 * e, -64 + Math.sin(i * 2.1) * 26, 6 + (i % 2) * 3, i % 2 ? '#e8d4ff' : '#ffffff');
      if (isSig) fxBigStar(c, 90 + 44 * e, -64, 26 + 16 * e, '#e8d4ff', '#ffffff', 0.85 * q, p * 2);
      break;
    }
    case 'gokuen': {
      // 火舌 + 火星 + 焦痕；招牌 hslam/hchop/infernowave：火舌弧 + 地面焦痕
      for (let i = 0; i < N(isSig ? 11 : 6); i++) fxSpark(c, 42 + i * 13 * e, -60 + Math.cos(i * 1.7) * 32 - 8, 5 + (i % 3) * 2, i % 2 ? '#ffb347' : '#ffe9a0');
      if (isSig) {
        for (let i = 0; i < 4; i++) {
          const aa = -1.9 + i * 0.42 + p * 0.5;
          fxLine(c, 64 + Math.cos(aa) * 22, -56 + Math.sin(aa) * 20, 64 + Math.cos(aa) * (74 + 28 * e), -56 + Math.sin(aa) * (54 + 24 * e), i % 2 ? '#ff8a2e' : '#ffd166', 2.6, 0.72 * q);
        }
        fxArc(c, { cx: 58 + 34 * e, cy: -54, r: 86, hh: 68, a0: -1.6, a1: 1.0, thick: 30, tilt: -0.08, pal: ['rgba(255,130,50,0.28)', 'rgba(255,150,70,0.68)', '#fff0c8'], p, grow: 2.6 });
        c.save();
        c.globalAlpha = 0.35 * q;
        c.fillStyle = '#2a140c';
        c.beginPath();
        c.ellipse(70 + 30 * e, -3, 44, 7, 0, 0, TAU);
        c.fill();
        c.restore();
      }
      break;
    }
    case 'eclipse': {
      // 虚空裂痕 + 金紫星屑；招牌 cut/beam/blinkcut：虚空裂口 + 紫金环
      for (let i = 0; i < N(isSig ? 10 : 5); i++) fxDiamond(c, 38 + i * 15 * e, -62 + Math.cos(i * 1.8) * 28, 3.6 + (i % 2), i % 2 ? '#ffe08a' : '#c9a3ff', i + p * 2.4, 0.88 * q);
      if (isSig) {
        c.save();
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = 0.75 * q;
        c.strokeStyle = '#1a0c2e';
        c.lineWidth = 10;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(56, -86);
        c.quadraticCurveTo(84 + 20 * e, -60, 62 + 16 * e, -30);
        c.stroke();
        c.restore();
        fxRingLocal(c, 66 + 38 * e, -60, 26 + 38 * e, 22 + 32 * e, '#ffe08a', 2.6, 0.8 * q);
        fxRingLocal(c, 66 + 38 * e, -60, 38 + 54 * e, 32 + 44 * e, '#b58bff', 1.8, 0.65 * q);
      }
      break;
    }
    case 'meiyaku': {
      // 锁链残影 + 暗雾；招牌 ssweep/scut/crouch：锁链环 + 暗紫环
      fxMist(c, 56 + 30 * e, -58, 54, '#6a3bb088', 0.55 * q);
      for (let i = 0; i < N(3); i++) fxChain(c, 26 + i * 12, -58 + i * 6, 74 + i * 22 * e + 40 * e, -56 - i * 12, i % 2 ? '#b07cff' : '#ffb15c', '#e9dcff', 0.72 * q, 12, 6);
      if (isSig) {
        for (let i = 0; i < N(5); i++) {
          const aa = -2.2 + i * 0.55 + p * 1.2;
          fxChain(c, 34, -58, 34 + Math.cos(aa) * (70 + 40 * e), -58 + Math.sin(aa) * (54 + 30 * e), '#b07cff', '#e9dcff', 0.62 * q, 10, 5);
        }
        fxRingLocal(c, 62 + 34 * e, -58, 30 + 46 * e, 26 + 38 * e, '#b07cff', 2.6, 0.78 * q);
      }
      break;
    }
    case 'eclipseTrue': {
      // 黑金裂空 + 金环；招牌 beam/hchop/back：黑金裂空弧 + 金环 + 金紫星屑
      for (let i = 0; i < N(isSig ? 10 : 5); i++) fxDiamond(c, 40 + i * 16 * e, -62 + Math.cos(i * 1.7) * 30, 3.4 + (i % 2), i % 2 ? '#ffe08a' : '#b58bff', i + p * 2.4, 0.88 * q);
      if (isSig) {
        fxCrescent(c, 26, -64, 108 + 30 * e, 62 + 16 * e, ['rgba(30,18,54,0.58)', 'rgba(255,224,138,0.78)', '#fffbe8'], 22, 0.88 * q, -0.3);
        fxCrescent(c, 14, -58, 88 + 22 * e, 48 + 12 * e, ['rgba(181,139,255,0.24)', 'rgba(181,139,255,0.66)', '#e9dcff'], 12, 0.82 * q, 0.28);
        fxRingLocal(c, 70 + 40 * e, -62, 28 + 42 * e, 24 + 36 * e, '#ffe08a', 3, 0.85 * q);
        for (let i = 0; i < N(8); i++) fxSpark(c, 50 + i * 15 * e, -64 + Math.sin(i * 2.1) * 30, 6, i % 2 ? '#ffe08a' : '#ffffff');
      }
      break;
    }
    case 'onibi': {
      // 青焰枪线 + 鬼火 + 多段枪影；招牌 pthrust/pthrust2/psweep/crouch：多段枪线 / 地火枪扫
      for (let i = 0; i < N(isSig ? 8 : 4); i++) fxGlow(c, 46 + i * 18 * e, -64 + Math.sin(i * 2.1) * 18, 12 + (i % 2) * 4, i % 2 ? '#7fffe088' : '#fff6c088', 0.7 * q);
      for (let i = 0; i < N(isSig ? 8 : 4); i++) fxDiamond(c, 50 + i * 17 * e, -66 + Math.cos(i * 1.7) * 22, 3.4 + (i % 2), i % 2 ? '#7fffe0' : '#fff6c0', i + p * 2.4, 0.88 * q);
      if (isSig && (key === 'pthrust' || key === 'pthrust2' || key === 'thrust' || key === 'fastStab' || key === 'slowStab')) {
        for (let i = 0; i < N(3); i++) {
          const yy = -70 + (i - 1) * 9;
          const xx = -20 + (i === 0 ? 0 : 10) + (i === 0 ? 0 : 0);
          fxLine(c, 18 + i * 4, yy, 30 + 190 * e + i * 14, yy, i === 1 ? '#ffffff' : '#7fffe0', i === 1 ? 1.8 : 2.6, 0.85 * q);
        }
        fxGlow(c, 40 + 190 * e, -70, 26, '#7fffe0', 0.7 * q);
      }
      if (isSig && (key === 'crouch' || key === 'psweep' || key === 'fastCrouch')) {
        for (let i = 0; i < N(6); i++) {
          const xx = 40 + i * 26 * e;
          fxGlow(c, xx, -8, 14, i % 2 ? '#7fffe088' : '#fff6c088', 0.7 * q);
          fxLine(c, xx, -4, xx + 16 + 20 * e, -8 - (i % 3) * 5, '#7fffe0', 2.2, 0.7 * q);
        }
      }
      break;
    }
    case 'rekkigan': {
      // 碎石 + 岩尘 + 裂地；招牌 jumpcut：落地岩刺；hslam/hchop：碎石岩尘 + 裂纹
      for (let i = 0; i < N(isSig ? 10 : 5); i++) fxDiamond(c, 42 + i * 14 * e, -34 - (i % 4) * 14 - 12 * e, 4 + (i % 3) * 2, i % 2 ? '#c98b5a' : '#ffe0b0', i + p * 2, 0.85 * q);
      if (key === 'jumpcut') {
        // 落点岩刺（起跳/下落阶段随进度冒出）
        if (p > 0.42) {
          for (let i = 0; i < N(4); i++) fxSpike(c, 54 + i * 26, 0, clamp((p - 0.42) / 0.4 - i * 0.08, 0, 1), 34 + (i % 2) * 16, 10, '#8a6a4a', '#ffcf8a', 0.95);
        }
      }
      if (isSig && (key === 'hslam' || key === 'hchop' || key === 'slowChop')) {
        for (let i = 0; i < N(5); i++) fxLine(c, 58 + i * 6, -4, 70 + i * 10 + 26 * e, -6 + (i % 2 ? 5 : -3), i % 2 ? '#c98b5a' : '#ffcf8a', 2.4, 0.68 * q);
        for (let i = 0; i < N(6); i++) fxDiamond(c, 78 + i * 10 * e, -10 - (i % 3) * 12 - 8 * e, 4 + (i % 2), '#c98b5a', i, 0.8 * q);
      }
      break;
    }
    case 'shimohane': {
      // 冰羽 + 箭尾霜迹；招牌 shotA/B/C：霜迹 + 冰羽
      for (let i = 0; i < N(6); i++) fxFeather(c, 52 + i * 16 * e, -70 + Math.sin(i * 1.9) * 20, 11 + (i % 3) * 3, i * 0.7 + p * 2, i % 2 ? '#eaffff' : '#bfe9ff', 0.85 * q);
      fxMist(c, 70 + 40 * e, -74, 40, '#bfe9ff88', 0.55 * q);
      if (isSig) {
        for (let i = 0; i < N(4); i++) fxDiamond(c, 84 + i * 16 * e, -74 + (i % 2 ? -12 : 10), 3.6 + (i % 2), i % 2 ? '#ffffff' : '#8feaff', i + p * 2, 0.86 * q);
        fxRingLocal(c, 74 + 46 * e, -74, 18 + 26 * e, 20 + 30 * e, '#bfe9ff', 2.2, 0.68 * q);
      }
      break;
    }
    case 'yofukuro': {
      // 血羽 + 红弧 + 旋影；招牌 ssweep：血羽旋 + 红弧；scut：红弧
      for (let i = 0; i < N(isSig ? 11 : 5); i++) fxFeather(c, 44 + i * 13 * e + Math.sin(i * 2.2) * 14, -62 + Math.cos(i * 1.8) * 30, 12 + (i % 3) * 4, i * 0.9 + p * 3, i % 2 ? '#ff8a98' : '#ffd0d8', 0.9 * q);
      if (isSig && (key === 'ssweep' || key === 'tsweep' || key === 'twinsweep')) {
        for (let i = 0; i < N(8); i++) {
          const aa = i * 0.8 + p * 4.2;
          fxFeather(c, 54 + Math.cos(aa) * (56 + 34 * e), -58 + Math.sin(aa) * (42 + 26 * e), 13 + (i % 2) * 4, aa + 1.5, i % 2 ? '#ff5a6a' : '#ffd0d8', 0.88 * q);
        }
        fxCrescent(c, 26, -58, 120 + 24 * e, 58 + 12 * e, ['rgba(255,90,110,0.22)', 'rgba(255,110,126,0.62)', '#ffd0d8'], 18, 0.82 * q, 0.34 + p * 0.4);
      } else if (isSig) {
        fxCrescent(c, 24, -60, 102 + 20 * e, 50 + 10 * e, ['rgba(255,90,110,0.22)', 'rgba(255,110,126,0.6)', '#ffd0d8'], 14, 0.82 * q, 0.3);
      }
      break;
    }
    case 'suzaku': {
      // 齿轮 + 铜屑 + 机括火花；招牌 shotC/shotA/shotB/psweep：齿轮环 + 铜屑火花
      for (let i = 0; i < N(isSig ? 9 : 4); i++) fxSpark(c, 48 + i * 13 * e, -74 + Math.cos(i * 1.8) * 26, 4 + (i % 2) * 2, i % 2 ? '#e8b955' : '#d8ffe8');
      if (isSig) {
        const gx = key === 'psweep' ? 70 + 34 * e : 74 + 34 * e;
        fxGearShape(c, gx, -74, 20 + 8 * e, p * 5, '#e8b955', '#fff2c8', 0.88 * q);
        fxRingLocal(c, gx, -74, 30 + 18 * e, 30 + 18 * e, '#e8b955', 2.2, 0.75 * q);
        for (let i = 0; i < N(6); i++) fxDiamond(c, gx + Math.cos(i * 1.1) * (34 + 12 * e), -74 + Math.sin(i * 1.1) * (28 + 10 * e), 3 + (i % 2), i % 2 ? '#e8b955' : '#fff2c8', i + p * 2, 0.86 * q);
      }
      break;
    }
    case 'ryusei': {
      // 星屑 + 陨石尘 + 星轨；招牌 jumpcut：陨石落点；psweep/pthrust2：星轨
      for (let i = 0; i < N(isSig ? 9 : 5); i++) fxDiamond(c, 42 + i * 14 * e, -62 + Math.cos(i * 1.8) * 30, 3.4 + (i % 2), i % 2 ? '#f2e8ff' : '#c39bff', i + p * 2.4, 0.88 * q);
      if (isSig && key === 'jumpcut') {
        if (p > 0.4) {
          fxMeteor(c, 62 + 16 * e, -20 - 46 * (1 - e), p, 14 + 4 * e, '#c39bff', '#fff1c1', 0.92);
          fxRingLocal(c, 72, -3, 26 + 34 * e, 8 + 12 * e, '#c39bff', 2.6, 0.8 * q);
        }
      } else if (isSig) {
        for (let i = 0; i < N(3); i++) {
          const aa = -0.4 + i * 0.5;
          fxLine(c, 36, -64, 36 + Math.cos(aa) * (88 + 24 * e), -64 + Math.sin(aa) * (60 + 16 * e), i % 2 ? '#c39bff' : '#fff1c1', 2.2, 0.72 * q);
        }
        fxBigStar(c, 84 + 40 * e, -64, 22 + 12 * e, '#c39bff', '#ffffff', 0.82 * q, p * 2);
      }
      break;
    }
    case 'kyuyu': {
      // 青焰 + 鬼火 + 裂纹；招牌 hslam/hcut/jumpcut：青焰地裂 + 鬼火
      for (let i = 0; i < N(isSig ? 10 : 5); i++) {
        fxGlow(c, 44 + i * 14 * e, -58 + Math.cos(i * 1.7) * 30 - 6, 14 + (i % 2) * 5, i % 2 ? '#6ff2c888' : '#d8fff888', 0.72 * q);
        fxDiamond(c, 44 + i * 14 * e, -58 + Math.cos(i * 1.7) * 30 - 6, 3.6 + (i % 2), i % 2 ? '#6ff2c8' : '#d8fff8', i + p * 2.4, 0.85 * q);
      }
      if (isSig) {
        for (let i = 0; i < N(5); i++) fxLine(c, 58 + i * 7, -4, 72 + i * 11 + 30 * e, -6 + (i % 2 ? 5 : -3), i % 2 ? '#6ff2c8' : '#d8fff8', 2.4, 0.7 * q);
        for (let i = 0; i < N(4); i++) fxPillar(c, 66 + i * 24, 0, clamp(p * 1.4 - i * 0.12, 0, 1), 9, 46 + (i % 2) * 16, '#2bd6b8', '#d8fff8', 0.62 * q);
        fxRingLocal(c, 72 + 26 * e, -4, 28 + 46 * e, 8 + 12 * e, '#6ff2c8', 2.8, 0.82 * q);
      }
      break;
    }
    case 'amaterasu': {
      // 日辉 + 金环 + 日珥；招牌 diag：日珥弧；beam：日辉金环
      fxGlow(c, 48 + 34 * e, -62, 42 + 12 * e, '#ffe27a99', 0.75 * q);
      for (let i = 0; i < N(isSig ? 11 : 5); i++) {
        const aa = -2.2 + i * 0.42 + p * 0.6;
        fxDiamond(c, 48 + Math.cos(aa) * (48 + 30 * e), -62 + Math.sin(aa) * (38 + 22 * e), 3.6 + (i % 2), i % 2 ? '#fffbe8' : '#ffe27a', aa + p * 2, 0.9 * q);
      }
      fxRingLocal(c, 52 + 34 * e, -62, 26 + 38 * e, 24 + 34 * e, '#ffe27a', 2.6, 0.78 * q);
      if (key === 'diag' || key === 'slowDiag' || key === 'fastDiag') {
        // 日珥弧：金焰弧 + 日冕射线 + 金环
        fxCrescent(c, 30, -64, 118 + 26 * e, 62 + 14 * e, ['rgba(255,226,122,0.28)', 'rgba(255,210,90,0.72)', '#fffbe8'], 20, 0.88 * q, -0.5);
        fxSunRays(c, 84 + 38 * e, -64, 36 + 18 * e, 12, '#fff3c0', 0.8 * q, p * 2.2);
        fxRingLocal(c, 84 + 38 * e, -64, 20 + 26 * e, 20 + 26 * e, '#fffbe8', 2.2, 0.82 * q);
      } else if (isSig) {
        fxSunRays(c, 76 + 40 * e, -64, 34 + 16 * e, 10, '#fff3c0', 0.72 * q, p * 2);
        for (let i = 0; i < N(4); i++) fxLine(c, 30, -86 + i * 12, 42 + 150 * e, -84 + i * 12, '#ffe27a', 2, 0.6 * q);
      }
      break;
    }
    default:
      break;
  }
}


// ============================================================================
// v17：每把武器每一招「单独设计」配方（MOVE_STYLE[weaponId][attackKey]）。
// 覆盖/叠加专属弧光几何（arcs）、挥砍直/折线（lines/zigs/chains）、弧面（wedges）、月牙（crescents）、
// 环（rings）、星/日冕（stars/rays）、地尘（ground/dust）、终结步余韵（after 0.28–0.38s）、
// 武器挥砍轨迹（swing）与身体帧（pose，仅用现有 0–8 帧）。v16 WEAPON_SIG 粒子仍在其后叠加；不改判定。
// 每个武器覆盖其连招全部唯一键（18 武器共 80 键）；连招最后一步为终结式（带 after）。
// ============================================================================
const MA = (r, hh, thick, a0, a1, tilt = 0, o = {}) => ({ r, hh, thick, a0, a1, tilt, ...o });
const ML = (x1, y1, x2, y2, w = 2, tone = 'silver', o = {}) => ({ x1, y1, x2, y2, w, tone, ...o });
const MR = (x, y, r, tone = 'silver', o = {}) => ({ x, y, r, ...o, tone });
const MOVE_TONES = {
  silver: () => ['rgba(170,205,255,0.28)', 'rgba(215,235,255,0.72)', '#ffffff'],
  white: () => ['rgba(255,255,255,0.24)', 'rgba(255,246,224,0.74)', '#ffffff'],
  ice: () => ['rgba(120,215,255,0.28)', 'rgba(170,240,255,0.72)', '#ffffff'],
  fire: () => ['rgba(255,120,40,0.3)', 'rgba(255,160,70,0.78)', '#fff0c8'],
  blood: () => ['rgba(255,60,80,0.26)', 'rgba(255,100,116,0.68)', '#ffe0e4'],
  gold: () => ['rgba(255,220,130,0.3)', 'rgba(255,230,160,0.78)', '#fffbe8'],
  cyan: () => ['rgba(110,255,230,0.26)', 'rgba(140,255,236,0.7)', '#ffffff'],
  void: () => ['rgba(120,70,200,0.3)', 'rgba(170,110,255,0.7)', '#ffe08a'],
  dark: () => ['rgba(30,18,48,0.55)', 'rgba(255,224,138,0.7)', '#fffbe8'],
  thunder: () => ['rgba(200,160,255,0.28)', 'rgba(230,210,255,0.72)', '#ffffff'],
  rock: () => ['rgba(255,200,130,0.28)', 'rgba(255,214,160,0.72)', '#fff4dc'],
  green: () => ['rgba(60,255,190,0.22)', 'rgba(120,255,214,0.62)', '#f0fff8'],
  copper: () => ['rgba(255,210,120,0.28)', 'rgba(255,228,170,0.72)', '#fff8e0'],
};
const MOVE_STYLE = {
  katana: {
    cut: { tone: 'silver', pose: 4, swing: { a0: -0.55, a1: 0.1 }, arcs: [MA(200, 26, 10, -0.5, 0.5, -0.06, { p: 1.7 })], lines: [ML(-44, -66, 206, -70, 2.2, 'silver'), ML(-8, -58, 170, -58, 1.1, 'silver', { alpha: 0.7 })], shards: { n: 6, tone: 'silver', x: 90, y: -64, spread: 70 } },
    thrust: { tone: 'silver', arcs: [MA(86, 22, 8, -0.45, 0.45, 0, { alpha: 0.5 })], lines: [ML(18, -68, 238, -70, 2.6, 'silver'), ML(8, -61, 206, -61, 1.2, 'silver', { alpha: 0.65 })] },
    chop: { tone: 'silver', swing: { a0: -1.4, a1: 0.25 }, arcs: [MA(176, 94, 20, -1.95, 1.15, -0.06)], lines: [ML(10, -130, 70, -10, 1.8, 'silver', { alpha: 0.7 })], dust: { x: 70, n: 4 } },
    rise: { tone: 'silver', arcs: [MA(158, 88, 24, 1.05, -1.2, -0.16)], lines: [ML(40, -6, 64, -112, 1.8, 'silver', { alpha: 0.7 })], shards: { n: 5, tone: 'silver', x: 70, y: -80, spread: 60 } },
    cleave: { tone: 'silver', pose: 5, swing: { a0: -1.9, a1: 0.5 }, arcs: [MA(224, 76, 34, -1.72, 1.12, -0.18), MA(190, 58, 16, 1.35, 4.3, 0.2, { alpha: 0.85 })], rings: [MR(84, -58, 150, 'silver', { flat: 0.72, delay: 0.2 })], lines: [ML(-30, -60, 130, -50, 1.6, 'silver', { alpha: 0.65 })], shards: { n: 10, tone: 'silver', x: 100, y: -64, spread: 120 }, dust: { x: 80, n: 5 }, after: { life: 0.34 } },
  },
  fan: {
    fanslash: { tone: 'gold', wedges: [{ R: 118, a0: -0.96, a1: 0.6, x: 6, y: -48, ribs: 6 }], arcs: [MA(176, 52, 26, -0.8, 0.72, -0.08, { tone: 'gold', alpha: 0.7 })], shards: { n: 5, tone: 'gold', x: 80, y: -58, spread: 60 } },
    fanflick: { tone: 'gold', wedges: [{ R: 104, a0: 0.68, a1: -0.86, x: 14, y: -52, ribs: 6 }], arcs: [MA(186, 46, 22, 0.86, -0.74, 0.12, { tone: 'gold', alpha: 0.72 })], shards: { n: 5, tone: 'gold', x: 84, y: -56, spread: 50 } },
    fanthrow: { tone: 'gold', pose: 4, wedges: [{ R: 98, a0: -0.96, a1: 0.64, x: 10, y: -50, ribs: 7 }], arcs: [MA(196, 56, 26, 0.9, -0.8, 0.16, { tone: 'gold', alpha: 0.72 })], rings: [MR(84, -58, 130, 'gold', { flat: 0.78, delay: 0.18 })], shards: { n: 9, tone: 'gold', x: 96, y: -60, spread: 110 }, after: { life: 0.34 } },
  },
  onimaru: {
    hcut: { tone: 'fire', swing: { a0: -0.55, a1: 0.35 }, arcs: [MA(214, 56, 44, -0.86, 0.86, -0.08)], ground: { x: 86, big: 1.3 }, dust: { x: 80, n: 8, spread: 120 }, flames: [{ x: 80, y: -52, r: 54 }] },
    hchop: { tone: 'fire', arcs: [MA(184, 100, 36, -1.94, 1.2, -0.06), MA(160, 84, 16, -1.7, 1.0, 0.1, { alpha: 0.85 })], ground: { x: 84, big: 1.25 }, dust: { x: 78, n: 6 } },
    hslam: { tone: 'fire', pose: 5, swing: { a0: -1.5, a1: 0.42 }, arcs: [MA(214, 104, 44, -2.02, 1.24, -0.05), MA(186, 86, 18, -1.74, 1.08, 0.12, { alpha: 0.85 })], ground: { x: 90, big: 1.55 }, rings: [MR(90, -4, 176, 'fire', { flat: 0.24, delay: 0.12 }), MR(90, -4, 110, 'gold', { flat: 0.22, delay: 0.2 })], shards: { n: 8, tone: 'fire', x: 90, y: -20, spread: 120 }, after: { life: 0.36 } },
  },
  karasu: {
    tslash: { tone: 'green', arcs: [MA(156, 34, 14, -0.7, 0.7, -0.12, { tone: 'green' }), MA(146, 30, 10, 0.74, -0.68, 0.14, { tone: 'blood', alpha: 0.8 })], lines: [ML(-10, -64, 150, -58, 1.4, 'green', { alpha: 0.7 })] },
    tstab: { tone: 'green', arcs: [MA(120, 26, 10, -0.5, 0.5, 0, { tone: 'green', alpha: 0.5 })], rings: [MR(96, -64, 110, 'green', { flat: 0.8, delay: 0.1 })], lines: [ML(14, -68, 190, -68, 2.4, 'green'), ML(10, -58, 176, -58, 2, 'blood')], after: { life: 0.34 } },
    back: { tone: 'green', arcs: [MA(168, 52, 16, -2.35, 0.36, -0.26, { tone: 'green' }), MA(142, 44, 12, 2.92, 1.0, 0.34, { tone: 'blood', alpha: 0.75 })], crescents: [{ x: -42, y: -56, r: 52, hh: 44, thick: 10, tone: 'green', alpha: 0.8 }] },
    tsweep: { tone: 'green', arcs: [MA(200, 34, 20, -1.04, 1.0, 0.02, { tone: 'green' }), MA(180, 28, 10, 0.92, -0.9, 0.12, { tone: 'blood', alpha: 0.72 })], lines: [ML(20, -40, 190, -38, 1.4, 'green', { alpha: 0.55 })], dust: { x: 80, n: 4 } },
    blinkcut: { tone: 'green', arcs: [MA(170, 54, 18, -1.3, 0.5, -0.5, { tone: 'green' }), MA(148, 42, 12, 0.62, -0.9, 0.36, { tone: 'blood', alpha: 0.8 })], lines: [ML(10, -70, 190, -62, 1.6, 'green'), ML(10, -62, 190, -70, 1.3, 'blood')], after: { life: 0.3 } },
  },
  shimotsuki: {
    cut: { tone: 'ice', swing: { a0: -0.62, a1: 0.16 }, arcs: [MA(198, 42, 24, -0.66, 0.68, -0.08, { tone: 'ice' }), MA(170, 30, 10, -0.5, 0.55, -0.04, { tone: 'white', alpha: 0.8 })], mist: { x: 64, y: -58, r: 64 }, shards: { n: 7, tone: 'ice', x: 90, y: -60, spread: 70 } },
    diag: { tone: 'ice', arcs: [MA(182, 74, 26, -1.16, 0.68, -0.5, { tone: 'ice' }), MA(150, 54, 12, -1.0, 0.5, -0.44, { tone: 'white', alpha: 0.8 })], mist: { x: 74, y: -58, r: 60 }, shards: { n: 8, tone: 'ice', x: 96, y: -70, spread: 80 } },
    thrust: { tone: 'ice', arcs: [MA(84, 22, 8, -0.42, 0.42, 0, { tone: 'ice', alpha: 0.5 })], lines: [ML(18, -68, 226, -70, 2.2, 'ice')], shards: { n: 6, tone: 'ice', x: 140, y: -68, spread: 50 } },
    rise: { tone: 'ice', arcs: [MA(156, 88, 24, 1.02, -1.2, -0.16, { tone: 'ice' })], crescents: [{ x: 40, y: -84, r: 44, hh: 52, thick: 14, tone: 'white', tilt: -0.4, alpha: 0.85 }], mist: { x: 50, y: -70, r: 50 } },
    frostwave: { tone: 'ice', pose: 5, arcs: [MA(202, 62, 30, -1.1, 0.86, -0.26, { tone: 'ice' }), MA(168, 48, 14, 0.86, -0.8, 0.1, { tone: 'white', alpha: 0.8 })], rings: [MR(100, -60, 130, 'ice', { delay: 0.16 })], mist: { x: 90, y: -58, r: 86 }, shards: { n: 10, tone: 'ice', x: 104, y: -60, spread: 120 }, after: { life: 0.34 } },
  },
  raikiri: {
    tslash: { tone: 'thunder', arcs: [MA(160, 38, 16, -0.68, 0.7, -0.1, { tone: 'thunder' })], zigs: [{ x1: 30, y1: -82, x2: 150, y2: -46, w: 2.2, amp: 12, n: 5, seed: 3 }], sparks: { n: 5, tone: 'thunder', x: 100, y: -64, spread: 50 } },
    thrust: { tone: 'thunder', arcs: [MA(86, 20, 8, -0.4, 0.4, 0, { tone: 'thunder', alpha: 0.45 })], lines: [ML(18, -68, 232, -70, 2.6, 'thunder')], zigs: [{ x1: 40, y1: -58, x2: 200, y2: -72, w: 2, amp: 10, n: 5, seed: 5 }] },
    hchop: { tone: 'thunder', arcs: [MA(182, 98, 30, -1.94, 1.2, -0.06, { tone: 'thunder' }), MA(158, 84, 14, -1.7, 1.0, 0.1, { tone: 'white', alpha: 0.8 })], zigs: [{ x1: 60, y1: -150, x2: 110, y2: -20, w: 2.6, amp: 14, n: 6, seed: 2 }], rings: [MR(78, -6, 120, 'thunder', { flat: 0.26, delay: 0.16 })], dust: { x: 74, n: 5 } },
    back: { tone: 'thunder', pose: 5, arcs: [MA(176, 54, 18, -2.35, 0.36, -0.26, { tone: 'thunder' }), MA(150, 44, 12, 2.92, 1.0, 0.34, { tone: 'white', alpha: 0.78 })], zigs: [{ x1: -40, y1: -70, x2: 120, y2: -104, w: 2, amp: 12, n: 5, seed: 7 }], rings: [MR(26, -58, 130, 'thunder', { delay: 0.18 })], sparks: { n: 7, tone: 'thunder', x: 60, y: -64, spread: 80 }, after: { life: 0.34 } },
  },
  gokuen: {
    hcut: { tone: 'fire', arcs: [MA(212, 54, 42, -0.86, 0.86, -0.08)], ground: { x: 86, big: 1.32 }, flames: [{ x: 92, y: -50, r: 60 }], dust: { x: 80, n: 8, spread: 120 } },
    hchop: { tone: 'fire', arcs: [MA(186, 100, 38, -1.94, 1.2, -0.06), MA(162, 84, 16, -1.7, 1.0, 0.1, { tone: 'gold', alpha: 0.82 })], ground: { x: 86, big: 1.28 }, flames: [{ x: 88, y: -44, r: 66 }], shards: { n: 8, tone: 'fire', x: 86, y: -40, spread: 100 } },
    hslam: { tone: 'fire', pose: 5, arcs: [MA(214, 104, 44, -2.02, 1.24, -0.05), MA(186, 86, 18, -1.74, 1.08, 0.12, { tone: 'gold', alpha: 0.85 })], ground: { x: 90, big: 1.56 }, rings: [MR(90, -4, 170, 'fire', { flat: 0.24, delay: 0.12 }), MR(90, -4, 106, 'gold', { flat: 0.22, delay: 0.2 })], flames: [{ x: 90, y: -36, r: 74 }], after: { life: 0.34 } },
    infernowave: { tone: 'fire', pose: 5, swing: { a0: -1.3, a1: 0.32 }, arcs: [MA(200, 92, 34, -1.96, 1.2, -0.06), MA(176, 78, 16, -1.7, 1.04, 0.12, { tone: 'gold', alpha: 0.85 })], ground: { x: 88, big: 1.4 }, rings: [MR(96, -58, 150, 'fire', { delay: 0.16 }), MR(96, -58, 96, 'gold', { delay: 0.24 })], flames: [{ x: 100, y: -58, r: 70 }, { x: 64, y: -48, r: 48 }], after: { life: 0.36 } },
  },
  eclipse: {
    cut: { tone: 'void', arcs: [MA(196, 38, 16, -0.6, 0.62, -0.08, { tone: 'void' }), MA(168, 26, 8, -0.46, 0.5, -0.04, { tone: 'gold', alpha: 0.7 })], lines: [ML(20, -64, 180, -66, 1.4, 'void')] },
    beam: { tone: 'void', arcs: [MA(210, 70, 26, -1.24, 0.92, -0.24, { tone: 'void' }), MA(176, 54, 12, -1.0, 0.74, -0.18, { tone: 'gold', alpha: 0.82 })], rings: [MR(100, -64, 120, 'gold', { delay: 0.14 })], shards: { n: 8, tone: 'void', x: 104, y: -64, spread: 90 }, after: { life: 0.36 } },
    blinkcut: { tone: 'void', arcs: [MA(172, 52, 18, -1.32, 0.5, -0.52, { tone: 'void' }), MA(146, 40, 12, 0.62, -0.9, 0.34, { tone: 'gold', alpha: 0.82 })], lines: [ML(12, -72, 190, -62, 1.6, 'void'), ML(12, -62, 190, -72, 1.2, 'gold')], after: { life: 0.3 } },
    rise: { tone: 'void', arcs: [MA(160, 88, 22, 1.02, -1.22, -0.16, { tone: 'void' }), MA(140, 72, 10, 1.02, -1.06, -0.12, { tone: 'gold', alpha: 0.78 })], shards: { n: 7, tone: 'void', x: 66, y: -84, spread: 70 } },
  },
  meiyaku: {
    scut: { tone: 'void', arcs: [MA(170, 42, 18, -0.76, 0.66, -0.12, { tone: 'void' }), MA(140, 32, 10, -2.2, 0.3, -0.3, { tone: 'blood', alpha: 0.7 })], chains: [{ x1: 28, y1: -62, x2: 136, y2: -54, sag: 14, links: 8 }], after: { life: 0.28 } },
    crouch: { tone: 'void', arcs: [MA(154, 22, 26, -0.96, 0.96, 0.02, { tone: 'void' }), MA(112, 16, 14, -0.8, 0.82, 0.06, { tone: 'blood', alpha: 0.75 })], chains: [{ x1: 22, y1: -24, x2: 142, y2: -16, sag: -8, links: 9 }], dust: { x: 60, n: 6 }, ground: { x: 64, big: 1.05 } },
    ssweep: { tone: 'void', pose: 5, arcs: [MA(196, 44, 22, -1.08, 1.0, 0.02, { tone: 'void' }), MA(170, 34, 12, 0.86, -0.96, 0.14, { tone: 'blood', alpha: 0.78 })], chains: [{ x1: 20, y1: -56, x2: 150, y2: -46, sag: 16, links: 9 }, { x1: 10, y1: -70, x2: 100, y2: -98, sag: -10, links: 7 }], rings: [MR(64, -58, 140, 'void', { delay: 0.16 })], after: { life: 0.36 } },
  },
  eclipseTrue: {
    cut: { tone: 'dark', arcs: [MA(206, 44, 24, -0.62, 0.64, -0.08, { tone: 'dark' }), MA(176, 32, 10, -0.48, 0.52, -0.04, { tone: 'gold', alpha: 0.82 })], rings: [MR(78, -64, 92, 'gold', { delay: 0.18 })] },
    beam: { tone: 'dark', swing: { a0: -1.3, a1: 0.28 }, arcs: [MA(214, 74, 30, -1.26, 0.94, -0.24, { tone: 'dark' }), MA(180, 58, 14, -1.02, 0.76, -0.18, { tone: 'gold', alpha: 0.86 })], rings: [MR(104, -64, 130, 'gold', { delay: 0.14 })], shards: { n: 8, tone: 'gold', x: 106, y: -64, spread: 90 }, after: { life: 0.36 } },
    hchop: { tone: 'dark', arcs: [MA(192, 102, 34, -1.94, 1.2, -0.06, { tone: 'dark' }), MA(166, 86, 16, -1.7, 1.0, 0.1, { tone: 'gold', alpha: 0.86 })], rings: [MR(84, -8, 136, 'gold', { flat: 0.26, delay: 0.14 })], ground: { x: 86, big: 1.35 }, shards: { n: 7, tone: 'gold', x: 84, y: -30, spread: 100 } },
    back: { tone: 'dark', arcs: [MA(184, 58, 24, -2.35, 0.36, -0.26, { tone: 'dark' }), MA(156, 46, 12, 2.92, 1.0, 0.34, { tone: 'gold', alpha: 0.84 })], crescents: [{ x: -46, y: -58, r: 58, hh: 48, thick: 14, tone: 'gold', alpha: 0.82 }], rings: [MR(20, -58, 112, 'gold', { delay: 0.16 })] },
  },
  onibi: {
    pthrust: { tone: 'cyan', pose: 4, swing: { a0: -0.1, a1: 0.02 }, arcs: [MA(74, 18, 8, -0.4, 0.4, 0, { tone: 'cyan', alpha: 0.45 })], flames: [{ x: 150, y: -68, r: 38 }], lines: [ML(14, -72, 220, -74, 2.4, 'cyan'), ML(10, -64, 206, -66, 2, 'cyan', { alpha: 0.85 })], after: { life: 0.28 } },
    pthrust2: { tone: 'cyan', pose: 4, swing: { a0: -0.12, a1: 0.02 }, arcs: [MA(84, 20, 9, -0.42, 0.42, 0, { tone: 'cyan', alpha: 0.48 })], rings: [MR(168, -70, 96, 'cyan', { flat: 0.82, delay: 0.14 })], flames: [{ x: 176, y: -70, r: 52 }], lines: [ML(14, -76, 244, -78, 2.6, 'cyan'), ML(10, -68, 232, -70, 2.2, 'cyan', { alpha: 0.9 }), ML(10, -60, 214, -62, 1.8, 'white', { alpha: 0.8 })], after: { life: 0.34 } },
    psweep: { tone: 'cyan', arcs: [MA(210, 36, 26, -1.04, 0.98, 0.02, { tone: 'cyan' }), MA(180, 26, 12, 0.9, -0.92, 0.12, { tone: 'white', alpha: 0.75 })], lines: [ML(24, -40, 196, -36, 2, 'cyan')], flames: [{ x: 120, y: -34, r: 34 }], dust: { x: 82, n: 5 } },
    crouch: { tone: 'cyan', arcs: [MA(152, 26, 26, -0.94, 0.96, 0.02, { tone: 'cyan' }), MA(112, 18, 14, 0.86, -0.84, 0.06, { tone: 'white', alpha: 0.75 })], lines: [ML(20, -12, 182, -8, 2.2, 'cyan')], flames: [{ x: 60, y: -14, r: 38 }, { x: 120, y: -14, r: 38 }, { x: 170, y: -14, r: 32 }], ground: { x: 70, big: 1.12 }, after: { life: 0.3 } },
  },
  rekkigan: {
    hchop: { tone: 'rock', arcs: [MA(194, 102, 38, -1.94, 1.2, -0.06, { tone: 'rock' }), MA(168, 86, 16, -1.7, 1.0, 0.1, { tone: 'gold', alpha: 0.8 })], ground: { x: 88, big: 1.4 }, shards: { n: 9, tone: 'rock', x: 88, y: -30, spread: 110 }, dust: { x: 84, n: 8, spread: 130 } },
    psweep: { tone: 'rock', pose: 5, arcs: [MA(210, 40, 28, -1.08, 1.0, 0.02, { tone: 'rock' }), MA(182, 30, 13, 0.9, -0.94, 0.14, { tone: 'gold', alpha: 0.78 })], ground: { x: 92, big: 1.5 }, rings: [MR(92, -4, 150, 'rock', { flat: 0.26, delay: 0.14 })], shards: { n: 11, tone: 'rock', x: 104, y: -26, spread: 130 }, dust: { x: 86, n: 9, spread: 140 }, after: { life: 0.36 } },
    jumpcut: { tone: 'rock', pose: 5, swing: { a0: -1.45, a1: 0.28 }, arcs: [MA(180, 96, 34, -1.9, 1.22, -0.08, { tone: 'rock' }), MA(154, 78, 14, -1.66, 1.04, 0.08, { tone: 'gold', alpha: 0.8 })], lines: [ML(-40, -132, -28, -16, 2, 'gold', { alpha: 0.6 }), ML(20, -132, 30, -16, 2, 'gold', { alpha: 0.6 })], ground: { x: 80, big: 1.2, air: true }, after: { life: 0.34 } },
    hslam: { tone: 'rock', pose: 5, arcs: [MA(216, 106, 44, -2.02, 1.24, -0.05, { tone: 'rock' }), MA(188, 88, 18, -1.74, 1.08, 0.12, { tone: 'gold', alpha: 0.84 })], ground: { x: 92, big: 1.6 }, rings: [MR(92, -4, 182, 'rock', { flat: 0.24, delay: 0.12 }), MR(92, -4, 112, 'gold', { flat: 0.22, delay: 0.2 })], shards: { n: 10, tone: 'rock', x: 92, y: -26, spread: 130 }, after: { life: 0.36 } },
  },
  shimohane: {
    shotA: { tone: 'ice', arcs: [MA(96, 32, 12, -0.5, 0.5, -0.1, { tone: 'ice', alpha: 0.55 })], rings: [MR(74, -74, 52, 'ice', { flat: 0.9, delay: 0 })], shards: { n: 5, tone: 'ice', x: 96, y: -74, spread: 50 } },
    shotB: { tone: 'ice', arcs: [MA(110, 38, 14, -0.56, 0.56, -0.12, { tone: 'ice', alpha: 0.6 })], rings: [MR(78, -74, 62, 'ice', { flat: 0.9, delay: 0 })], shards: { n: 6, tone: 'ice', x: 104, y: -74, spread: 56 } },
    shotC: { tone: 'ice', arcs: [MA(126, 44, 16, -0.6, 0.6, -0.14, { tone: 'ice', alpha: 0.68 })], rings: [MR(82, -74, 74, 'ice', { flat: 0.9, delay: 0 }), MR(82, -74, 48, 'white', { flat: 0.9, delay: 0.1 })], shards: { n: 9, tone: 'ice', x: 112, y: -74, spread: 80 }, after: { life: 0.36 } },
  },
  yofukuro: {
    tslash: { tone: 'blood', arcs: [MA(158, 36, 16, -0.72, 0.72, -0.12, { tone: 'blood' }), MA(146, 30, 10, 0.76, -0.68, 0.14, { tone: 'white', alpha: 0.7 })], shards: { n: 6, tone: 'blood', x: 96, y: -62, spread: 64 } },
    crouch: { tone: 'blood', arcs: [MA(154, 24, 26, -0.96, 0.96, 0.02, { tone: 'blood' }), MA(114, 18, 14, 0.86, -0.84, 0.06, { tone: 'white', alpha: 0.7 })], ground: { x: 66, big: 1.1 }, shards: { n: 6, tone: 'blood', x: 80, y: -20, spread: 70 } },
    scut: { tone: 'blood', arcs: [MA(172, 44, 20, -0.78, 0.68, -0.12, { tone: 'blood' }), MA(140, 34, 10, -2.2, 0.3, -0.3, { tone: 'white', alpha: 0.72 })], chains: [{ x1: 26, y1: -62, x2: 132, y2: -54, sag: 12, links: 8 }], after: { life: 0.28 } },
    back: { tone: 'blood', arcs: [MA(172, 54, 18, -2.35, 0.36, -0.26, { tone: 'blood' }), MA(146, 44, 12, 2.92, 1.0, 0.34, { tone: 'white', alpha: 0.72 })], crescents: [{ x: -44, y: -58, r: 54, hh: 46, thick: 12, tone: 'blood', alpha: 0.82 }], shards: { n: 7, tone: 'blood', x: 10, y: -62, spread: 80 } },
    ssweep: { tone: 'blood', pose: 5, arcs: [MA(202, 44, 24, -1.08, 1.0, 0.02, { tone: 'blood' }), MA(172, 34, 12, 0.86, -0.96, 0.16, { tone: 'white', alpha: 0.75 })], rings: [MR(60, -56, 140, 'blood', { delay: 0.14 }), MR(60, -56, 92, 'white', { delay: 0.22 })], shards: { n: 12, tone: 'blood', x: 96, y: -56, spread: 120 }, after: { life: 0.36 } },
  },
  suzaku: {
    shotA: { tone: 'copper', arcs: [MA(98, 34, 12, -0.5, 0.5, -0.1, { tone: 'copper', alpha: 0.55 })], rings: [MR(72, -74, 54, 'copper', { flat: 0.9, delay: 0 })], sparks: { n: 5, tone: 'copper', x: 96, y: -74, spread: 50 } },
    shotB: { tone: 'copper', arcs: [MA(112, 40, 14, -0.56, 0.56, -0.12, { tone: 'copper', alpha: 0.6 })], rings: [MR(76, -74, 64, 'copper', { flat: 0.9, delay: 0 }), MR(76, -72, 36, 'gold', { flat: 0.9, delay: 0.08 })], sparks: { n: 6, tone: 'copper', x: 104, y: -74, spread: 56 }, after: { life: 0.34 } },
    shotC: { tone: 'copper', arcs: [MA(128, 44, 16, -0.6, 0.6, -0.14, { tone: 'copper', alpha: 0.68 })], rings: [MR(80, -74, 78, 'copper', { flat: 0.9, delay: 0 }), MR(80, -74, 50, 'gold', { flat: 0.9, delay: 0.1 })], sparks: { n: 8, tone: 'copper', x: 112, y: -74, spread: 80 } },
    psweep: { tone: 'copper', arcs: [MA(206, 38, 26, -1.06, 1.0, 0.02, { tone: 'copper' }), MA(178, 28, 12, 0.9, -0.94, 0.12, { tone: 'gold', alpha: 0.75 })], rings: [MR(70, -58, 90, 'copper', { delay: 0.12 })], sparks: { n: 7, tone: 'copper', x: 110, y: -40, spread: 80 }, dust: { x: 82, n: 5 } },
  },
  ryusei: {
    pthrust2: { tone: 'void', arcs: [MA(84, 20, 9, -0.42, 0.42, 0, { tone: 'void', alpha: 0.48 })], lines: [ML(14, -74, 236, -76, 2.4, 'void'), ML(10, -66, 222, -68, 2, 'white', { alpha: 0.82 })], stars: [{ x: 170, y: -72, r: 24, tone: 'void' }], after: { life: 0.28 } },
    psweep: { tone: 'void', arcs: [MA(210, 38, 26, -1.06, 1.0, 0.02, { tone: 'void' }), MA(182, 28, 12, 0.9, -0.94, 0.12, { tone: 'gold', alpha: 0.78 })], shards: { n: 9, tone: 'void', x: 110, y: -40, spread: 110 }, stars: [{ x: 150, y: -46, r: 22, tone: 'void' }] },
    jumpcut: { tone: 'void', swing: { a0: -1.45, a1: 0.28 }, arcs: [MA(182, 96, 34, -1.9, 1.22, -0.08, { tone: 'void' }), MA(156, 78, 14, -1.66, 1.04, 0.08, { tone: 'gold', alpha: 0.82 })], lines: [ML(-36, -132, -24, -16, 1.8, 'gold', { alpha: 0.6 })], ground: { x: 78, big: 1.16, air: true }, after: { life: 0.34 } },
    hslam: { tone: 'void', pose: 5, arcs: [MA(216, 106, 44, -2.02, 1.24, -0.05, { tone: 'void' }), MA(188, 88, 18, -1.74, 1.08, 0.12, { tone: 'gold', alpha: 0.86 })], ground: { x: 90, big: 1.56 }, rings: [MR(90, -4, 176, 'void', { flat: 0.24, delay: 0.12 }), MR(90, -4, 112, 'gold', { flat: 0.22, delay: 0.2 })], stars: [{ x: 90, y: -30, r: 44, tone: 'void' }], after: { life: 0.36 } },
  },
  kyuyu: {
    hcut: { tone: 'cyan', arcs: [MA(212, 54, 40, -0.86, 0.86, -0.08, { tone: 'cyan' }), MA(182, 40, 16, -0.72, 0.74, -0.04, { tone: 'white', alpha: 0.78 })], ground: { x: 86, big: 1.32 }, flames: [{ x: 90, y: -46, r: 52 }, { x: 132, y: -40, r: 36 }], dust: { x: 80, n: 6 } },
    jumpcut: { tone: 'cyan', pose: 5, arcs: [MA(182, 96, 34, -1.9, 1.22, -0.08, { tone: 'cyan' }), MA(156, 78, 14, -1.66, 1.04, 0.08, { tone: 'white', alpha: 0.8 })], ground: { x: 80, big: 1.2, air: true }, flames: [{ x: 80, y: -20, r: 44 }], after: { life: 0.34 } },
    hslam: { tone: 'cyan', pose: 5, swing: { a0: -1.5, a1: 0.42 }, arcs: [MA(216, 106, 44, -2.02, 1.24, -0.05, { tone: 'cyan' }), MA(188, 88, 18, -1.74, 1.08, 0.12, { tone: 'white', alpha: 0.84 })], ground: { x: 92, big: 1.58 }, rings: [MR(92, -4, 184, 'cyan', { flat: 0.24, delay: 0.1 }), MR(92, -4, 120, 'white', { flat: 0.22, delay: 0.18 })], flames: [{ x: 92, y: -30, r: 64 }, { x: 52, y: -20, r: 40 }, { x: 134, y: -20, r: 40 }], after: { life: 0.38 } },
  },
  amaterasu: {
    diag: { tone: 'gold', pose: 5, swing: { a0: -1.2, a1: 0.36 }, arcs: [MA(188, 80, 28, -1.16, 0.68, -0.5, { tone: 'gold' }), MA(156, 58, 12, -1.0, 0.5, -0.44, { tone: 'white', alpha: 0.82 })], rays: [{ x: 88, y: -68, r: 46, n: 12, rot: 0.6 }], rings: [MR(88, -68, 84, 'gold', { delay: 0.16 })], shards: { n: 8, tone: 'gold', x: 100, y: -70, spread: 80 } },
    beam: { tone: 'gold', pose: 5, swing: { a0: -1.3, a1: 0.28 }, arcs: [MA(214, 74, 30, -1.26, 0.94, -0.24, { tone: 'gold' }), MA(180, 58, 14, -1.02, 0.76, -0.18, { tone: 'white', alpha: 0.86 })], rings: [MR(104, -64, 128, 'gold', { delay: 0.12 })], rays: [{ x: 104, y: -64, r: 54, n: 14, rot: 0.4 }], shards: { n: 9, tone: 'gold', x: 108, y: -64, spread: 96 }, after: { life: 0.38 } },
    hchop: { tone: 'gold', pose: 5, arcs: [MA(196, 102, 36, -1.94, 1.2, -0.06, { tone: 'gold' }), MA(170, 86, 16, -1.7, 1.0, 0.1, { tone: 'white', alpha: 0.86 })], ground: { x: 88, big: 1.42 }, rings: [MR(88, -6, 140, 'gold', { flat: 0.26, delay: 0.12 })], rays: [{ x: 88, y: -60, r: 60, n: 14, rot: 0.2 }], shards: { n: 9, tone: 'gold', x: 88, y: -34, spread: 100 } },
    psweep: { tone: 'gold', arcs: [MA(210, 38, 26, -1.06, 1.0, 0.02, { tone: 'gold' }), MA(182, 28, 12, 0.9, -0.94, 0.12, { tone: 'white', alpha: 0.8 })], ground: { x: 88, big: 1.3 }, rays: [{ x: 96, y: -44, r: 48, n: 12, rot: 0.8 }], shards: { n: 8, tone: 'gold', x: 108, y: -42, spread: 90 } },
  },
};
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
    // v18：场景/视野状态（enter 时按大型 Boss 更新；默认与 v17 一致）
    this.sceneK = 1;
    this.viewW = VW;
    this.viewH = H;
    this.fixedCam = false;
    this.floorWorld = FLOOR;
    this.viewScale = 1;
    this.landscapeMode = 'pan';
    this.enemyHi = null;
    this.enemyHiInfo = null;
    this.hiArt = {};
    this.potionFx = [];
    // v26：Boss 专属落败演出（finish 时建立，stage.enter/clear 清空）。
    this.defeat = null;
    // v20：持械姿态（18 项，WEAPON_ORDER 顺序）/ 最近实际绘制姿态 / 后段气场状态
    this.lastRest = null;
    this.lastBossRest = null;
    // v20：后段气场/入场名号/落点余韵状态
    this.bossFx = [];
    this.bossPhase = 0;
    this.bossAwakenT = 0;
    this.bossIntro = null;
    this._introCache = null;
    this._d = null;
    this.bossAtmo = { level: -1, tier: null, active: false, phase: 0, intro: false, ambient: [] };
    this.restPoses = (typeof WEAPON_ORDER !== 'undefined' ? WEAPON_ORDER : Object.keys(WEAPON_REST)).map((id) => this.restPose(id));
    // v15：环境粒子 y 范围跟随新地面（FLOOR=426 / 画面高 540）；x 仍为世界宽 W。
    this.leaves = Array.from({ length: 40 }, (_, i) => ({
      x: rnd(0, W + 20),
      y: rnd(0, FLOOR + 9),
      s: rnd(0.36, 1.28),
      a: i * 5,
      drift: rnd(8, 35),
    }));
    this.dust = Array.from({ length: 64 }, () => ({ x: rnd(0, W), y: rnd(0, 450), a: rnd(0, 19) }));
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
    // v15：记录主角与 16 关 Boss 的站姿身高（世界像素，art 裁剪后的 alpha 包围盒高）。
    Forge.helms(this.levelArt);
    this.bodyRef = {
      hero: frameBodyH(this.hero)||124,
      bosses: this.levelArt.map((a,i) => frameBodyH(a)||[138,127,146,131,139,163,148,165,150,140,130,132,164,167,138,149][i]),
    };
  }
  // v15：角色整体缩放系数（围绕脚底）。渲染后站姿身高 = bodyK × 底图身高 = size × 主角身高。
  // 供 actor / event / label / shadow / echo / camera / weaponPose 共用，也便于 QA 用几何校验。
  bodyK(f) {
    const sz = (f && f.size) || 1;
    const ref = this.bodyRef;
    if (!ref || !ref.hero || !f) return sz;
    const base = f.id ? this.enemyArtH || ref.hero : ref.hero;
    return base > 0 ? (sz * ref.hero) / base : sz;
  }
  // 某个角色在当前视野中的「站姿屏幕高度（CSS px）」与体型信息（QA 量测辅助，不参与逻辑）。
  sizeInfo(f) {
    const k = this.bodyK(f);
    const ref = this.bodyRef || { hero: 124, bosses: [] };
    const base = f.id ? this.enemyArtH || ref.hero : ref.hero;
    const bodyH = base * k;
    // v18：viewScale = VW/VIEW_W（1 / 0.8 / 0.6667）；screenH = worldH × viewScale × sy（画布像素高）；worldH/pxRatio 不变。
    const viewScale = VW / Math.max(1, VIEW_W);
    return { id: f.id, size: f.size || 1, k: +k.toFixed(4), baseWorldH: base, worldH: +bodyH.toFixed(1), viewScale: +viewScale.toFixed(4), screenH: +(bodyH * viewScale * this.sy).toFixed(1), pxRatio: +(bodyH / (ref.hero || 1)).toFixed(3) };
  }
  // ===== v20：持械姿态查询（供 QA/图鉴；与运行时同一套限位）=====
  restPose(id) {
    const def = WEAPON_REST[id] || WEAPON_REST.katana;
    const vlen = (WEAPON_VIEW[id] && WEAPON_VIEW[id].len) || 90;
    let target = vlen * (def.len || 1);
    let tipX = def.x + Math.cos(def.ang) * target;
    let tipY = def.y + Math.sin(def.ang) * target;
    if (tipY > 2 && Math.sin(def.ang) > 0.15) {
      target = Math.max(target * 0.35, Math.min(target, (2 - def.y) / Math.sin(def.ang)));
      tipX = def.x + Math.cos(def.ang) * target;
      tipY = 2;
    }
    return {
      id: WEAPON_REST[id] ? id : 'katana',
      label: def.label,
      family: def.family,
      x: def.x,
      y: def.y,
      ang: def.ang,
      len: def.len,
      lenPx: +target.toFixed(1),
      tipX: +tipX.toFixed(1),
      tipY: +tipY.toFixed(1),
      angleDeg: +((def.ang * 180) / Math.PI).toFixed(1),
    };
  }
  enter(d) {
    this.id = d.level;
    this.practice = !!d.practice;
    this.level = d.encounter || route[0];
    // ===== v20：后段 Boss 入场名号 + 气场状态（L10/L15/L16；纯视觉，不锁操作）=====
    this._d = d;
    this.defeat = null;
    this.bossFx = [];
    this.bossPhase = 0;
    this.bossAwakenT = 0;
    this._introCache = null;
    this.bossIntro = null;
    {
      const tier = this.id === 9 ? 'L10' : this.id === 14 ? 'L15' : this.id === 15 ? 'L16' : null;
      const bi = this.practice ? null : BOSS_INTRO[this.id];
      this.bossAtmo = { level: this.id, tier, active: !!tier, phase: 0, intro: !!bi, ambient: (BOSS_ATMO[this.id] || []).slice() };
      if (bi) {
        this.bossIntro = { level: this.id, tier, name: bi.name, sub: bi.sub, kicker: bi.kicker, color: bi.color, color2: bi.color2, t: 0, life: 1.36 };
        if (!lowMotion) {
          this.shake = Math.max(this.shake || 0, 5);
          this.flash = Math.max(this.flash || 0, 0.1);
        }
      }
    }
    // ===== v18 B：巨型 Boss 场景放大（L5/L10/L15 1.25×、L16 1.5×；其余 1× 与 v17 完全一致）=====
    const enc = d.encounter && !d.practice ? d.encounter : null;
    const encSize = enc ? enc.size || 1 : 1;
    const sceneK = encSize >= 2.8 ? 1.5 : encSize >= 1.75 ? 1.25 : 1;
    this.sceneK = sceneK;
    VIEW_W = VW * sceneK;
    VIEW_H = H * sceneK;
    FLOOR = BASE_FLOOR * sceneK;
    this.viewW = VIEW_W;
    this.viewH = VIEW_H;
    this.floorWorld = FLOOR;
    this.fixedCam = sceneK > 1;
    this.viewScale = VW / VIEW_W;
    this.landscapeMode = this.fixedCam ? 'view' : 'pan';
    // 环境粒子按新地面重新播种（离开大 Boss 关时恢复 426 范围）
    this.leaves = Array.from({ length: 40 }, (_, i) => ({ x: rnd(0, W + 20), y: rnd(0, FLOOR + 9), s: rnd(0.36, 1.28), a: i * 5, drift: rnd(8, 35) }));
    this.dust = Array.from({ length: 64 }, () => ({ x: rnd(0, W), y: rnd(0, FLOOR + 24), a: rnd(0, 19) }));
    const landEl = $('#landscape');
    if (landEl) {
      landEl.style.width = this.fixedCam ? '100%' : '120%';
      landEl.style.transform = this.fixedCam ? 'none' : '';
    }
    this.scenery.paintWide(landEl, d.level);
    const lv = d.level >= 0 ? d.level : 0;
    this.art = [this.hero, this.levelArt[lv] || this.levelArt[0]];
    // v15：当前敌方立绘的站姿身高（供 bodyK 归一化；注意 f.id 只区分玩家/敌方，Boss 关卡由 lv 决定）。
    this.enemyArtH = (this.bodyRef && this.bodyRef.bosses && this.bodyRef.bosses[lv]) || 0;
    // ===== v18 C：Boss 高清重绘（bodyK>1.02 的 6 个放大 Boss：L01/L05/L08/L10/L15/L16）=====
    this.enemyHi = null;
    this.enemyHiInfo = null;
    const hiK = enc ? ((enc.size || 1) * (this.bodyRef.hero || 124)) / (this.enemyArtH || 1) : 1;
    if (enc && hiK > 1.02) {
      this.hiArt = this.hiArt || {};
      let hi = this.hiArt[lv];
      if (!hi) {
        const src = this.levelArt[lv];
        if (src && src.source && src.baseScale) {
          const scale = src.baseScale * hiK;
          hi = cropSheet(src.source, frames[route[lv].unit] || 0, false, !!src.ownPalette, scale);
          hi.source = src.source;
          hi.baseScale = scale;
          this.hiArt[lv] = hi;
        }
      }
      if (hi && hi.length) {
        this.enemyHi = hi;
        this.enemyHiInfo = {
          lv,
          k: +hiK.toFixed(4),
          scale: +(hi.baseScale || 0).toFixed(4),
          artPxH: frameBodyH(hi),
          basePxH: this.enemyArtH,
          worldH: +(this.enemyArtH * hiK).toFixed(1),
          frames: hi.length,
        };
      }
    }
    // v15：巨型 Boss 给镜头右侧留余量（3× → +32）；v18：大 Boss 关固定镜头（camX=-24/-144），view 模式整场可见。
    const bigK = Math.max(this.bodyK(d.units[0]), this.bodyK(d.units[1]));
    if (this.fixedCam) {
      this.camX = W / 2 - VIEW_W / 2;
    } else {
      const camBias = Math.max(0, bigK - 1) * CAM_BIG_BIAS;
      this.camX = clamp((d.units[0].x + d.units[1].x) / 2 - VIEW_W / 2 + camBias, 0, W - VIEW_W);
    }
    this.prevX = null;
    this._jc = {};
    const hero = this.level;
    for (const side of this.hud.sides) side.prev = {};
    // v15：单局制只剩闯关 + 训练；无 encounter（训练/测试对手）显示「训练场」，不再出现「经典对决」。
    $('#place').textContent = d.encounter && !d.practice ? hero.place : '训练场';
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
      if(lv>=8 && lv<=14)Forge.portrait(g,lv);
      else g.drawImage(this.art[1][0].frame, x, y, size, size, 0, 0, 100, 100);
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
    // v27：命中确认——方向性斩痕 + 受击目标视觉后坐（不改命中/动作状态）。
    this.cuts = [];
    this.hitJolt = {};
    this.finisher = null;
    // v16：太刀一闪 / 命中延迟爆 状态（每帧在 update 里推进）。
    this.taito = null;
    this.moonBurst = null;
    // v17：奥义题字 / 二段观测 / 转向提示 / 终结余韵 / 巨型 Boss 绘制顺序。
    this.ultBanner = null;
    this._bannerCache = null;
    this.ultSecond = null;
    this.turnCue = null;
    this._eFace = null;
    this.moveAfter = [];
    this._afterSeen = {};
    this.bigBoss = false;
    this.drawOrder = '';
    this.potionFx = [];
    this.defeat = null;
    // v20：落点专属余韵清空；入场名号不因 awaken/clear 被清掉（只有 enter/超时清）
    this.bossFx = [];
    // v14：跳斩落地缓存；prevX（瞬移前位置）不在这里清——它每帧在 update() 末尾刷新，
    // 清掉会让「出招前先 clear()」的 blink 事件拿不到旧位置（残影会落到错误处）。
    this._jc = {};
    $('#messages').replaceChildren();
    this.shake = this.flash = this.nextGhost = this.zoom = 0;
  }
  // v26：Boss 专属落败演出的数据展开与计时。只读 BOSS_DEFEAT（campaign.js），不动胜负/存档。
  startBossDefeat(d) {
    const style = typeof BOSS_DEFEAT !== 'undefined' && BOSS_DEFEAT[this.id] ? BOSS_DEFEAT[this.id] : null;
    const f = d && d.units && d.units[1];
    if (!style || !f || this.defeat) return;
    const bk = this.bodyK(f);
    const H = Math.max(64, (this.enemyArtH || 124) * bk);
    const k = Math.sqrt(Math.max(0.12, bk));
    const parts = [];
    // 固定种子：同一关每次重试的落败演出都稳定，而不是每次换一种随机图案。
    let seed = (0x9e3779b9 ^ ((this.id + 1) * 0x45d9f3b)) >>> 0;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const rr = (a, b) => a + (b - a) * rand();
    for (const em of style.parts || []) {
      const n = Math.max(1, em.n | 0);
      const colors = Array.isArray(em.colors) && em.colors.length ? em.colors : ['#ffffff'];
      const spread = (em.spread == null ? 0.42 : em.spread) * H;
      const lift = em.lift || [0.25, 1.05];
      const vx = em.vx || [-35, 35];
      const vy = em.vy || [-45, 15];
      const life = em.life || [0.4, 1.2];
      const delay = em.delay || [0, 0.4];
      const size = em.size || [2, 5];
      const spin = em.spin || [-2.5, 2.5];
      for (let i = 0; i < n; i++) {
        parts.push({
          kind: em.kind,
          x: f.x + (rand() * 2 - 1) * spread,
          y: FLOOR - rr(lift[0], lift[1]) * H,
          vx: rr(vx[0], vx[1]) * k,
          vy: rr(vy[0], vy[1]) * k,
          g: (em.g == null ? 65 : em.g) * k,
          life: rr(life[0], life[1]),
          delay: rr(delay[0], delay[1]),
          size: rr(size[0], size[1]) * Math.pow(k, 0.45),
          rot: rand() * TAU,
          vr: rr(spin[0], spin[1]),
          phase: rand() * TAU,
          seed: rand() * 100,
          color: colors[(rand() * colors.length) | 0],
        });
      }
    }
    this.defeat = {
      id: this.id,
      style,
      t: 0,
      bx: f.x,
      H,
      k,
      parts,
      hidden: false,
      frame: style.frames[0][1],
      motion: { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, a: 1 },
      bodyAlpha: 1,
      shadow: 1,
    };
    this.shake = Math.max(this.shake || 0, style.shake || 6);
    this.applyBossDefeatState();
  }
  stepBossDefeat(dt) {
    if (!this.defeat) return;
    this.defeat.t += dt;
    this.applyBossDefeatState();
  }
  applyBossDefeatState() {
    const D = this.defeat;
    if (!D) return;
    const style = D.style;
    const t = D.t;
    let fi = 0;
    while (fi + 1 < style.frames.length && t >= style.frames[fi + 1][0]) fi++;
    D.frame = style.frames[fi][1];
    const m = style.motion;
    let mi = 0;
    while (mi + 1 < m.length && t >= m[mi + 1][0]) mi++;
    let cur;
    if (mi >= m.length - 1) {
      const q = m[m.length - 1];
      cur = { dx: q[1], dy: q[2], rot: q[3], sx: q[4], sy: q[5], a: q[6] };
    } else {
      const a = m[mi];
      const b = m[mi + 1];
      const u = clamp((t - a[0]) / Math.max(0.0001, b[0] - a[0]), 0, 1);
      cur = {
        dx: lerp(a[1], b[1], u),
        dy: lerp(a[2], b[2], u),
        rot: lerp(a[3], b[3], u),
        sx: lerp(a[4], b[4], u),
        sy: lerp(a[5], b[5], u),
        a: lerp(a[6], b[6], u),
      };
    }
    D.motion = cur;
    D.hidden = !!(style.hideAt != null && t >= style.hideAt);
    D.bodyAlpha = D.hidden ? 0 : Math.max(0, cur.a);
    // 飘起来 / 沉下去时影子渐小；彻底消散后连影子一起收走。
    D.shadow = D.hidden
      ? 0
      : Math.max(0.16, Math.min(1, 1 + Math.min(0, cur.dy) / (D.H * 0.9))) * Math.max(0, cur.a);
  }
  label(f, msg, color, life = 0.64, large = false) {
    const el = document.createElement('span');
    el.className = 'callout' + (large ? ' danger' : '') + (f.id ? '' : ' ice');
    el.textContent = msg;
    el.style.color = color;
    $('#messages').append(el);
    const nearCount = this.labels.filter((l) => l.f === f && l.age < 0.55).length;
    const rise = nearCount * 30;
    const xJitter = nearCount ? (nearCount % 2 ? 1 : -1) * Math.min(34, 16 * nearCount) : 0;
    // v15/v33：头顶文字随体型上移并做水平微错位，避免多条浮字（战技/回夺/伤害）糊成一团。
    const k = this.bodyK(f);
    const rawY = FLOOR - f.y - (f.id ? (this.enemyArtH*({8:1.83,9:1.19,10:1.82,11:1.72,12:1.96,13:1.65})[this.id] || this.art[1][0].y) + 24 : 143) * this.sy * k - rise;
    // v18：HUD 下沿安全区（屏幕 93/540 ≈ 17.2%）随 view 视野换算为世界 y；sceneK=1 时为 93（同 v17）。
    const safeY = 93 * (VIEW_H / H);
    this.labels.push({
      el,
      x: f.x + xJitter,
      y: rawY < safeY ? safeY + Math.round(rise * 0.96) : rawY,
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
    const frame = visualPose(f, this.id);
    const a = attackOf(f);
    const wp = weaponPose(this, f, frame, a);
    if (wp) {
      wp.ghosts = 0;
      wp.hide = false;
    }
    // v15：残影记录体型 k，绘制时与本体同倍率缩放。
    this.trails.push({ x: f.x, y: f.y, art: this.art[f.id][frame], dir: f.face, t: 0.148, wp, k: this.bodyK(f) });
  }
  impactStar(x, y, color, size = 40) {
    this.stars.push({ x, y, color, size, t: 0, life: 0.2, rot: rnd(0, Math.PI) });
  }
  speedLines(x, y, count = 14, color = '#ffffff', life = 0.24) {
    this.lines.push({ x, y, count, color, t: 0, life, seed: rnd(0, 100) });
  }
  // v27：在命中点留下一道有方向的刃痕；重击/反击/处决/奥义会多一道交叉。
  // 纯世界空间视觉（在角色之后绘制），不改变命中判定或连段节奏。
  hitCut(x, y, source, kDef, weight, wc, wc2, data, fkx = 1) {
    if (!source || !data) return;
    const dir = source.face || 1;
    const k = moveOf({ ...source, attack: data.key }, kDef || {}).kind;
    if (data.grab || k === 'grab') return;
    const mirror = (a) => (dir > 0 ? a : Math.PI - a);
    let ang = mirror(-0.55);
    let len = 64 + weight * 58;
    let width = 2.1 + weight * 2.5;
    let cross = false;
    if (k === 'thrust' || k === 'blinkcut' || k === 'dive') {
      ang = mirror(-0.09);
      len *= 1.14;
      width *= 0.82;
    } else if (k === 'overhead' || k === 'smash' || k === 'smashult' || k === 'ultslash' || k === 'solarult') {
      ang = mirror(Math.PI / 2 - 0.18);
      width *= 1.16;
    } else if (k === 'sweep' || k === 'twinsweep' || k === 'hooksweep' || k === 'spin' || k === 'spinult') {
      ang = mirror(0.16);
      len *= 1.22;
      width *= 1.05;
    } else if (k === 'diag' || k === 'backhand' || k === 'jumpcut') {
      ang = mirror(-0.88);
    } else if (k === 'shoot' || k === 'shootbig' || k === 'shootult' || k === 'fanthrow') {
      ang = mirror(-0.04);
      len *= 0.62;
      width *= 0.7;
    }
    if (data.ult || data.key === 'counter' || data.key === 'execute' || weight >= 1.1) cross = true;
    const life = 0.11 + Math.min(0.075, weight * 0.045);
    const c2 = wc2 || '#ffffff';
    const c1 = wc || c2;
    this.cuts.push({ x, y, ang, len: len * fkx, width, color: c2, color2: c1, life, t: 0, weight, cross, dir });
    // 突刺：多一道更短的平行白线，让“戳进去”与“划过去”可区分。
    if (k === 'thrust' || k === 'blinkcut' || k === 'dive') {
      this.cuts.push({ x, y: y - 7 * fkx, ang, len: len * 0.72 * fkx, width: width * 0.5, color: '#ffffff', color2: c1, life: life * 0.9, t: 0, weight, cross: false, dir });
    }
    if (cross) {
      this.cuts.push({ x, y, ang: ang + (dir > 0 ? 0.95 : -0.95), len: len * 0.7 * fkx, width: width * 0.78, color: c2, color2: c1, life: life * 1.05, t: 0, weight: weight * 0.9, cross: false, dir });
    }
  }
  event(name, target, source, data) {
    if (name === 'reset') return this.clear();
    const gold = ['#fff7cd', '#ffab39', '#ffdc74', '#ffc045'];
    const cyan = ['#f4fffc', '#71f9ff', '#3dc9f1'];
    const red = ['#ffd869', '#ff6341', '#ff3326'];
    const f = target;
    const fy = FLOOR - (f?.y || 0);
    // v15：目标/来源体型系数——外部提示环、命中星、速度线、终结十字随 Boss 体型放大并上移到胸口。
    const fk = f ? this.bodyK(f) : 1;
    const fkx = Math.pow(fk, 0.72);
    switch (name) {
      case 'hit': {
        const crit = data.ult || data.key === 'counter' || data.key === 'execute';
        // v30：普通命中的装饰粒子/速度线减半；白闪、后坐、刃痕、冲击环和重击的顿帧保留，保证确认感。
        const fxK = data.ult || data.execute || data.key === 'counter' ? 1 : NORMAL_FX;
        const fxCount = (n) => Math.max(1, Math.ceil(n * fxK));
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
          data.key === 'chargePerfect' ||
          /^art/.test(data.key || '') ||
          data.key === 'cleave' ||
          data.key === 'hslam' ||
          data.key === 'hchop' ||
          data.key === 'infernowave' ||
          data.key === 'frostwave' ||
          data.key === 'fanthrow' ||
          data.guardBreak;
        const srcK = this.bodyK(source);
        const sx = f.x - 15 * source.face * srcK;
        const sy = fy - 68 * this.sy * fk;
        const wp = WEAPONS[source.weapon] || WEAPONS.katana;
        const wc = wp.color,
          wc2 = wp.color2 || '#ffffff';
        // v20：后段 Boss 重击落点专属余韵（L10 熔渣裂纹 / L15 青焰裂纹 / L16 金焰日纹；纯视觉）
        if (
          source &&
          source.id &&
          (this.id === 9 || this.id === 14 || this.id === 15) &&
          (big || data.ult || ['psweep', 'pthrust2', 'quake', 'solar', 'reap', 'volley', 'hcut', 'beam', 'hslam', 'hchop'].includes(data.key))
        ) {
          this.bossFx.push({ kind: this.id === 9 ? 'molten' : this.id === 14 ? 'ghost' : 'solar', x: f.x - 14 * source.face, y: FLOOR, t: 0, life: 0.72, k: srcK, dir: source.face });
        }
        // v17：太刀一闪命中——降一档白团/白闪（更利落、白夜与敌人轮廓可读）。
        const isTaitoHit = data.ult && (data.weapon || wp.id) === 'katana' && data.key === 'moon';
        // 打击感：越重的招式 → 越大的镜头冲击、闪白、顿帧缩放与放射线
        const weight = data.ult
          ? 1.6
          : data.execute
            ? 1.5
            : data.key === 'chargePerfect'
              ? 1.32
              : data.key === 'counter'
                ? 1.25
                : /^art/.test(data.key || '')
                  ? 1.16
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
        // v27：打击感不只靠震屏/音效 —— 命中点做四层确认：
        // ① 目标白闪（比原来的 0.108s 更亮更久）；② 目标短暂视觉后坐；③ 有方向的刃痕/突刺线；
        // ④ 命中点小冲击环；这些都不改命中判定与受击硬直。
        const awayWorld = Math.sign(f.x - source.x) || source.face || f.face || 1;
        this.hitJolt[f.id] = { at: this.clock, local: awayWorld * (f.face || 1), power: weight };
        if (f.glow !== undefined) f.glow = Math.max(f.glow || 0, 0.112 + Math.min(0.1, weight * 0.065));
        this.hitCut(sx, sy, source, kDef, weight, wc, wc2, data, fkx);
        this.ring(sx, sy, wc2, (44 + weight * 38) * fkx, 0.12 + weight * 0.05, 2 + weight * 2.2);
        this.impactStar(sx, sy, wc, (isTaitoHit ? 44 : 24 + weight * 30) * fkx);
        this.speedLines(sx, sy, fxCount(7 + Math.round(weight * 7)), wc, 0.15 + weight * 0.06);
        if (crit && !data.shot) this.finisher = { x: f.x, y: fy - 66 * this.sy * fk, dir: source.face, id: source.id, t: 0, k: fk };
        // v16：奥义命中按 tier 提升屏闪/震屏/镜头冲击；太刀「月影一闪」走专属：细白一闪 + 延迟十字/月环 + 银白残影。
        const ust = data.ult ? ULT_STYLE[data.weapon || wp.id] : null;
        if (ust) {
          const tb = (ust.tier || 1) - 1;
          this.flash = Math.max(this.flash, 0.34 + tb * 0.045);
          this.shake = Math.max(this.shake, 14 + tb * 2.6);
          this.zoom = Math.max(this.zoom, 0.052 + tb * 0.009);
        }
        if (data.ult && (data.weapon || wp.id) === 'katana' && data.key === 'moon') {
          // 巨型 Boss 目标时略收屏闪/环径，避免整屏过曝（仍保持极亮/利落）。
          const bigT = fk > 1.6;
          this.flash = Math.max(this.flash, bigT ? 0.26 : 0.34);
          this.shake = Math.max(this.shake, bigT ? 12 : 14);
          this.zoom = Math.max(this.zoom, 0.07);
          if (this.finisher) this.finisher.moon = true;
          this.moonBurst = { x: f.x, y: fy - 66 * this.sy * fk, k: fk, dir: source.face, t: 0, life: 0.95 };
          if (this.taito) { this.taito.fired = true; this.taito.hitAt = this.taito.t; }
          const artT = this.art[source.id] && this.art[source.id][4];
          if (artT) this.trails.push({ x: source.x - 30 * source.face, y: source.y || 0, art: artT, dir: source.face, t: 0.42, wp: null, silver: true, k: srcK });
          this.speedLines(sx, sy, bigT ? 9 : 13, '#eaf6ff', 0.38);
          this.bolt(f.x - 150 * source.face * srcK, sy, f.x + 150 * source.face * srcK, sy, '#eaf6ff', 0.2);
          this.ring(f.x, sy, '#ffffff', (bigT ? 120 : 150) * fkx, 0.46, 2.2);
          this.ring(f.x, sy, '#9fc4ff', (bigT ? 76 : 92) * fkx, 0.36, 3.6);
          this.ring(f.x, sy, '#0b0714', 72 * fkx, 0.3, 6);
        }
        // v17：奥义命中镜头冲击收一档（zoom/shake 过大时 #world 的 CSS 变换在软件合成下会把 FPS 拉到 ~90；
        // 实测 zoom≤0.045 / shake≤11 时 FPS 165；普通命中不受影响，仍保留 v15/v16 手感）。
        if (data.ult) {
          this.zoom = Math.min(this.zoom, 0.045);
          this.shake = Math.min(this.shake, 11);
        }
        this.burst(
          sx,
          sy,
          fxCount(isTaitoHit ? 38 : data.ult ? 72 : data.grab ? 22 : data.shot ? 14 : 32),
          [wc, wc2, '#ffffff'],
          data.ult ? 1.6 : 1,
        );
        if (big) this.burst(sx, sy, fxCount(16), ['#ffffff', wc2], 1.9, 'shard');
        this.ring(
          sx,
          sy,
          data.grab ? '#ff9b6a' : wc,
          (data.ult ? 150 : data.grab ? 78 : data.shot ? 58 : 96) * fkx,
          0.34,
          data.ult ? 7 : 4,
        );
        if (data.ult) this.ring(sx, sy, '#ffffff', (isTaitoHit ? 110 : 190) * fkx, isTaitoHit ? 0.36 : 0.42, isTaitoHit ? 2 : 3);
        // 武器特性/招式专属命中特效：冰屑、日轮金环、扇羽、锁镰/双镰的锁链拉拽。
        const trait = data.trait || wp.trait || '';
        if (trait === 'frost') this.burst(sx, sy, fxCount(10), ['#d8fbff', '#7fe6ff', '#ffffff'], 1.15, 'shard');
        if (trait === 'sun') {
          this.ring(sx, sy, '#ffe08a', 120, 0.34, 4);
          this.burst(sx, sy, fxCount(8), ['#fff6c8', '#ffd25a'], 1.0, 'shard');
        }
        if (trait === 'fan') this.burst(sx, sy, fxCount(10), ['#fff6d8', '#ffd76c', '#ffeaa8'], 1.15, 'shard');
        if (data.pull) this.bolt(source.x + 16 * source.face * srcK, FLOOR - (source.y || 0) - 62 * this.sy * srcK, sx, sy, wc, 0.2);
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
        if (data.key === 'chargePerfect') this.label(f, '极意破防', '#ffe99a', 0.88, true);
        break;
      }
      case 'zap': {
        // 雷切：第 3 击引来的落雷
        const zx = f.x + rnd(-10, 10),
          zy = fy - 64 * this.sy * fk;
        this.bolt(f.x + rnd(-36, 36), FLOOR - f.y - 268, zx, zy, '#d9b8ff', 0.22);
        this.bolt(f.x + rnd(-60, 60), FLOOR - f.y - 300, zx, zy, '#ffffff', 0.16);
        this.burst(zx, zy, 26, ['#ffffff', '#e8d4ff', '#b47bff'], 1.5);
        this.ring(zx, zy, '#cfb0ff', 74 * fkx, 0.28, 4);
        this.impactStar(zx, zy, '#e8d4ff', 46 * fkx);
        this.shake = Math.max(this.shake, 9);
        this.flash = Math.max(this.flash, 0.24);
        this.zoom = Math.max(this.zoom, 0.03);
        this.label(f, '雷 −' + (data?.damage || 0), '#e8d4ff', 0.5);
        break;
      }
      case 'guard':
      case 'parry': {
        const gx = f.x + 18 * f.face * fk,
          gy = FLOOR - f.y - 61 * this.sy * fk;
        this.burst(gx, gy, name === 'guard' ? 22 : 64, name === 'guard' ? gold : cyan, name === 'parry' ? 1.25 : 1);
        if (name === 'parry') this.burst(gx, gy, 14, ['#ffffff', '#aefbff'], 1.7, 'shard');
        this.ring(gx, gy, name === 'guard' ? '#ffd27a' : '#9ffcff', (name === 'guard' ? 54 : 130) * fkx, name === 'guard' ? 0.24 : 0.4, name === 'guard' ? 3 : 6);
        if (name === 'guard' && f.id) this.label(f, '反击', '#ffdd95', 0.38);
        if (name === 'parry') {
          this.shake = Math.max(this.shake, 12);
          this.flash = Math.max(this.flash, 0.36);
          this.zoom = Math.max(this.zoom, 0.05);
          this.impactStar(gx, gy, '#9ffcff', 62 * fkx);
          this.speedLines(gx, gy, 16, '#d2fbff', 0.28);
          if (f.id) {
            // 敌人弹反白夜：提示真正的应对方式，别再误标成「完美弹反 / 追击·J」。
            this.label(f, '弹反!', '#ffd27a', 0.8, true);
            if (source) {
              this.label(source, '被弹反 · K 弹反 / L 闪避', '#ffe2b8', 1.0);
              this.ring(source.x + 12 * source.face * this.bodyK(source), FLOOR - (source.y || 0) - 62 * this.sy * this.bodyK(source), '#ffd27a', 76 * Math.pow(this.bodyK(source), 0.82), 0.34, 4);
            }
          } else {
            this.label(f, '完美弹反', '#96ffff', 0.75);
            // v27：完美弹反只挡刀、涨架势，不会直接停住首领连段；只有把架势打满（破势）才会打断。
            // 别再标「追击 · J」诱导贪刀：连段未尽标备战，末段未破势也明确标「架势未破」。
            for (const l of this.labels) if (l.f === f && l.el.textContent.indexOf('连段未尽') === 0) l.life = 0;
            if (data && data.reflected) {
              this.label(f, '弹反返波', '#96ffff', 0.9, true);
            } else if (data && data.opening) {
              this.label(f, '弹反破绽 · 按 J 反击', '#ffe99a', 0.95, true);
              this.ring(gx, gy, '#ffe08a', 154 * fkx, 0.42, 5);
            } else if (data && data.continues) this.label(f, '连段未尽 · 备战', '#ffbd78', 0.9);
            else if (data && !data.postureBreak) this.label(f, '架势未破', '#ffe9a8', 0.86);
            this.bolt(f.x - 40 * f.face, FLOOR - f.y - 60, f.x + 70 * f.face, FLOOR - f.y - 120, '#b8fbff');
          }
        } else {
          this.zoom = Math.max(this.zoom, 0.018);
        }
        break;
      }
      case 'guardbreak': {
        const gy = fy - 62 * this.sy * fk;
        const postureBreak = !!(data && data.posture);
        const self = !f.id;
        if (postureBreak || self) {
          // v14：己方架势打满（breakPlayerPosture）→「架势失衡」；data.damage 可能缺省，不能再拼出 NaN。
          this.burst(f.x, gy, 36, ['#ffe9b0', '#ffb14a', '#ff6a3a'], 1.25);
          this.burst(f.x, gy, 14, ['#ffe9b0', '#c88a52'], 1.5, 'shard');
          this.ring(f.x, gy, '#ffcf6a', 118 * fkx, 0.36, 6);
          this.ring(f.x, gy, '#ff5a4e', 76 * fkx, 0.28, 3);
          this.shake = Math.max(this.shake, 11);
          this.flash = Math.max(this.flash, 0.22);
          this.zoom = Math.max(this.zoom, 0.04);
          this.impactStar(f.x, gy, '#ffcf6a', 54 * fkx);
          this.speedLines(f.x, gy, 12, '#ffe4ae', 0.24);
          this.label(f, self ? '架势失衡' : '破势', '#ffe9a8', 0.95, true);
          if (self) this.label(f, '破绽 · 受伤 +50%', '#ffd27a', 0.82);
          if (data && typeof data.damage === 'number' && data.damage > 0) this.label(f, '−' + data.damage, '#ffe4ae', 0.5);
        } else {
          this.burst(f.x, gy, 40, ['#fff3c0', '#ffb14a', '#ff5a36'], 1.35);
          this.burst(f.x, gy, 16, ['#ffe9b0', '#c88a52'], 1.6, 'shard');
          this.ring(f.x, gy, '#ffcf6a', 110 * fkx, 0.34, 5);
          this.shake = Math.max(this.shake, 12);
          this.flash = Math.max(this.flash, 0.24);
          this.zoom = Math.max(this.zoom, 0.042);
          this.impactStar(f.x, gy, '#ffcf6a', 56 * fkx);
          this.speedLines(f.x, gy, 12, '#ffe4ae', 0.24);
          this.label(f, '破防', '#ffd27a', 0.74, true);
          if (data && typeof data.damage === 'number') this.label(f, '−' + data.damage, '#ffe4ae', 0.5);
        }
        break;
      }
      case 'slam': {
        const sy = FLOOR;
        this.burst(f.x, sy, 30, ['#ffb07a', '#d9805a', '#ffe0b0'], 1.05);
        this.burst(f.x, sy, 18, ['#ffe4bd', '#c98b6b'], 1.2, 'shard');
        this.ring(f.x, sy, '#ffd9a0', 122 * fkx, 0.3, 5);
        this.ring(f.x, sy, '#ffffff', 70 * fkx, 0.22, 3);
        this.shake = Math.max(this.shake, 10);
        this.zoom = Math.max(this.zoom, 0.03);
        this.impactStar(f.x, sy - 6, '#ffd9a0', 44 * fkx);
        this.speedLines(f.x, sy - 6, 10, '#ffe4bd', 0.2);
        {
          // v12：重武器落地额外震波（战锤/战斧/大太刀/长戟）
          const sw = WEAPONS[f.weapon] || WEAPONS.katana;
          if (sw.family === 'heavy' || sw.family === 'polearm') {
            this.ring(f.x, FLOOR, sw.color, 168 * fkx, 0.36, 6);
            this.ring(f.x, FLOOR, sw.color2 || '#ffffff', 104 * fkx, 0.26, 3);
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
        if (data?.air) this.ring(f.x, FLOOR - f.y - 10, '#bff7ff', 46 * fkx, 0.22, 3);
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
          this.ring(f.x, FLOOR - 4, sw.color, 136 * fkx, 0.32, 5);
          this.ring(f.x, FLOOR - 4, '#ffffff', 80 * fkx, 0.22, 3);
          this.impactStar(f.x, FLOOR - 10, sw.color2 || '#ffffff', 42 * fkx);
          this.speedLines(f.x, FLOOR - 8, 10, '#ffe4bd', 0.22);
          this.shake = Math.max(this.shake, 9);
          this.zoom = Math.max(this.zoom, 0.026);
        }
        break;
      }
      case 'dash':
        this.burst(f.x, FLOOR - f.y - 1, 18, cyan, 0.45);
        if (data && data.air) this.ring(f.x, FLOOR - f.y - 46 * this.sy, '#9ffcff', 66 * fkx, 0.24, 3);
        break;
      case 'art': {
        const aw = WEAPONS[f.weapon] || WEAPONS.katana;
        const ay = fy - 62 * this.sy * fk;
        this.ring(f.x + 14 * f.face, ay, aw.color || '#ffe08a', 112 * fkx, 0.34, 5);
        this.ring(f.x + 14 * f.face, ay, aw.color2 || '#ffffff', 66 * fkx, 0.24, 2.5);
        this.burst(f.x + 18 * f.face, ay, 24, [aw.color || '#ffe08a', aw.color2 || '#ffffff', '#ffffff'], 1.15);
        this.speedLines(f.x + 16 * f.face, ay, 10, aw.color2 || '#ffe9b0', 0.22);
        if (!lowMotion) this.echo(f);
        this.zoom = Math.max(this.zoom, 0.032);
        this.flash = Math.max(this.flash, 0.14);
        this.label(f, '战技 · ' + ((data && data.name) || '绝技'), aw.color2 || '#ffe9b0', 0.82, true);
        break;
      }
      case 'stomp': {
        const sty = FLOOR - f.y - 12;
        this.ring(f.x, sty, '#ffe08a', 96 * fkx, 0.3, 5);
        this.ring(f.x, sty, '#9ffcff', 58 * fkx, 0.22, 3);
        this.burst(f.x, sty, 24, ['#ffe9a8', '#9ffcff', '#ffffff'], 1.05);
        this.impactStar(f.x, sty, '#ffe9a8', 46 * fkx);
        this.shake = Math.max(this.shake, 9);
        this.zoom = Math.max(this.zoom, 0.034);
        this.label(f, data && data.lowBonus ? '踏破下段！' : '踏破！', '#ffe9a8', 0.82, true);
        break;
      }
      case 'kipulse': {
        const kw = WEAPONS[(data && data.weapon) || f.weapon] || WEAPONS.katana;
        const ky = fy - 58 * this.sy * fk;
        this.ring(f.x, ky, '#9ffcff', 92 * fkx, 0.3, 4);
        this.ring(f.x, ky, kw.color || '#ffe08a', 56 * fkx, 0.24, 3);
        this.burst(f.x, ky, 20, ['#9ffcff', kw.color || '#ffe08a', '#ffffff'], 0.9);
        if (!lowMotion) this.echo(f);
        this.label(f, '流转 · ' + kw.name, '#9ffcff', 0.78, true);
        break;
      }
      case 'reflect': {
        const ry = fy - 62 * this.sy * fk;
        this.ring(f.x + 22 * f.face, ry, '#8ffcff', 138 * fkx, 0.38, 6);
        this.ring(f.x + 22 * f.face, ry, '#ffe08a', 82 * fkx, 0.28, 3);
        this.burst(f.x + 22 * f.face, ry, 34, ['#9ffcff', '#ffe9a8', '#ffffff'], 1.3);
        this.speedLines(f.x + 22 * f.face, ry, 14, '#aefbff', 0.28);
        this.shake = Math.max(this.shake, 10);
        this.flash = Math.max(this.flash, 0.24);
        this.label(f, '弹反返波！', '#96ffff', 0.9, true);
        break;
      }
      case 'rally': {
        const rly = fy - 54 * this.sy * fk;
        const h = (data && data.heal) || 0;
        this.burst(f.x, rly, 10, ['#ff8f7a', '#ffd27a', '#fff6d8'], 0.65);
        this.ring(f.x, rly, '#ff9878', 48 * fkx, 0.24, 2.5);
        if (h > 0) this.label(f, '回夺 +' + h, '#ffb899', 0.56);
        break;
      }
      case 'chargeFlash': {
        const cy = fy - 68 * this.sy * fk;
        this.ring(f.x + 16 * f.face, cy, '#ffe06c', 96 * fkx, 0.28, 4.5);
        this.impactStar(f.x + 16 * f.face, cy, '#fff8c8', 52 * fkx);
        this.burst(f.x + 16 * f.face, cy, 16, ['#fff8c8', '#ffe06c', '#ffffff'], 0.95);
        this.label(f, '极意！松开 S', '#ffe99a', 0.45);
        break;
      }
      case 'styleUp': {
        const sm = $('#style-meter');
        if (sm) {
          sm.classList.remove('pop');
          void sm.offsetWidth;
          sm.classList.add('pop');
        }
        break;
      }
      case 'styleBreak':
        break;
      case 'retreat': {
        // v27：Boss 连段收尾后主动拉开距离——按后撤方式给尘土/速度线/残影，让“退开再压回来”读得出来。
        const kind = (data && data.kind) || f.retreatKind || 'slide';
        const sw = (typeof WEAPONS !== 'undefined' && WEAPONS[f.weapon]) || (typeof WEAPONS !== 'undefined' ? WEAPONS.katana : null);
        const cols =
          kind === 'blink'
            ? ['#c39bff', '#e8d4ff', '#7a4bd6']
            : kind === 'stride'
              ? ['#ffd9a0', '#d7a06a', '#8a6a4a']
              : [sw ? sw.color : '#9fe7ff', sw ? sw.color2 || '#ffffff' : '#ffffff', '#ffffff'];
        this.burst(f.x, FLOOR - f.y - 2, kind === 'stride' ? 14 : 10, cols, 0.46);
        this.speedLines(f.x, FLOOR - f.y - 56 * this.sy * fk, 9, cols[0], 0.22);
        if (kind !== 'blink' && !lowMotion) this.echo(f);
        if (kind === 'hop' || kind === 'slide') {
          this.ring(f.x, FLOOR - f.y - 2, cols[0], (52 + 16 * (data && data.dist ? Math.min(1, data.dist / 140) : 0.5)) * fkx, 0.22, 2);
        }
        break;
      }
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
        const isCut = f.attack === 'blinkcut' || f.attack === 'blinkCut' || !!(attackOf(f) && attackOf(f).blink);
        const wc = isCut ? wb.color : '#b48cff';
        const wc2 = isCut ? wb.color2 || '#ffffff' : '#e8d6ff';
        const oldX = this.prevX && typeof this.prevX[f.id] === 'number' ? this.prevX[f.id] : null;
        const fromX = oldX != null && Math.abs(oldX - f.x) > 2 ? oldX : f.x - 42 * (f.face || 1);
        const cy = fy - 58 * this.sy * fk;
        this.burst(fromX, cy, isCut ? 34 : 24, isCut ? ['#1a0f26', '#3b2a5a', wc, '#e8d6ff'] : ['#b48cff', '#e8d6ff', '#5a2a9a'], 1.15);
        if (isCut) this.burst(fromX, cy, 10, ['#0d0814', '#241638', '#b48cff'], 1.35, 'shard');
        this.ring(fromX, cy, isCut ? '#7a4bd6' : '#c9a3ff', (isCut ? 104 : 84) * fkx, 0.3, 4);
        if (isCut) {
          // 原位暗影残影（翻转身体，随 t 淡出）
          const art = this.art[f.id] && this.art[f.id][4];
          if (art) this.trails.push({ x: fromX, y: f.y || 0, art, dir: -(f.face || 1), t: 0.24, wp: null, dark: true, k: fk });
          // 闪现线：旧位置 → 落点 + 落点小环/速度线
          this.bolt(fromX, cy, f.x, cy, wc, 0.13);
          this.speedLines(f.x, fy - 62 * this.sy * fk, 10, wc, 0.2);
          this.ring(f.x, fy - 62 * this.sy * fk, wc, 72 * fkx, 0.24, 3);
          this.ring(f.x, fy - 62 * this.sy * fk, wc2, 40 * fkx, 0.18, 2);
          this.burst(f.x, cy, 12, ['#1a0f26', wc, wc2], 0.9);
          this.flash = Math.max(this.flash, 0.17);
          this.shake = Math.max(this.shake, 5);
        } else {
          this.flash = Math.max(this.flash, 0.12);
        }
        // v16：太刀奥义「月影一闪」——起手瞬身：原位黑烟/残影 → 银白闪现线 → 背后现身（暗场由 specialBackdrop 压暗）。
        if (isCut && wb.id === 'katana' && f.attack === 'moon') {
          const foeX = this.prevX && typeof this.prevX[1 - (f.id || 0)] === 'number' ? this.prevX[1 - (f.id || 0)] : f.x + 92 * (f.face || 1);
          this.taito = { t: 0, life: 1.15, fromX, toX: f.x, tx: foeX, y: cy, face: f.face || 1, k: fk, fired: false, hitAt: 0 };
          // 背后现身的白夜银色剪影（衣带残影由 drawTaito 画）
          const artS = this.art[f.id] && this.art[f.id][4];
          if (artS) this.trails.push({ x: f.x - 30 * (f.face || 1), y: f.y || 0, art: artS, dir: f.face, t: 0.5, wp: null, silver: true, k: fk });
          this.burst(fromX, cy, 34, ['#07050d', '#1a1026', '#3a2a58', '#8f7fb8'], 1.35);
          this.burst(fromX, cy, 16, ['#07050d', '#241638'], 1.75, 'shard');
          this.ring(fromX, cy, '#0b0714', 146 * fkx, 0.38, 9);
          this.ring(fromX, cy, '#a9c4f5', 116 * fkx, 0.32, 2.5);
          const artB = this.art[f.id] && this.art[f.id][4];
          if (artB) this.trails.push({ x: fromX, y: f.y || 0, art: artB, dir: -(f.face || 1), t: 0.4, wp: null, dark: true, k: fk });
          this.bolt(fromX, cy, f.x, cy, '#ffffff', 0.22);
          this.bolt(fromX, cy - 10, f.x, cy - 10, '#bfe9ff', 0.16);
          this.speedLines(f.x, cy, 18, '#eaf6ff', 0.3);
          this.ring(f.x, cy, '#ffffff', 94 * fkx, 0.3, 2.5);
          this.ring(f.x, cy, '#8fa8d8', 152 * fkx, 0.26, 4);
          this.flash = Math.max(this.flash, 0.28);
          this.shake = Math.max(this.shake, 8);
          this.zoom = Math.max(this.zoom, 0.05);
        }
        break;
      }
      case 'chargeStart':
        this.ring(f.x + 20 * f.face * fk, fy - 62 * this.sy * fk, '#9ff6ff', 44 * fkx, 0.3, 3);
        break;
      case 'charged':
        this.label(f, '奥义就绪', '#ffe06c', 0.84);
        break;
      case 'empty':
        this.label(f, '剑气不足', '#ffe8bb', 0.45);
        break;
      case 'warning': {
        const label = data?.label || '破';
        const slowWarn = !!(attackOf(f) && attackOf(f).slow);
        const tone = label === '投' ? '#ffd6a8' : label === '突' ? '#c8f0ff' : label === '反' ? '#ffe2b8' : '#fff4d9';
        this.label(f, label, tone, label === '突' ? (slowWarn ? 0.72 : 0.5) : slowWarn ? 0.95 : 0.62, label !== '突' || slowWarn);
        // v15：读招环/文字随体型上移到胸口并放大（大 Boss 的「破/突/反」不会掉在脚边）。
        const wy = fy - 62 * this.sy * fk;
        if (label === '投') this.ring(f.x + 26 * f.face * fk, wy, '#ff9b6a', 62 * fkx, 0.3, 3);
        if (label === '突') this.ring(f.x + 26 * f.face * fk, wy, '#8fe6ff', (slowWarn ? 86 : 54) * fkx, slowWarn ? 0.42 : 0.26, slowWarn ? 5 : 3);
        if (slowWarn) {
          // v14 慢刀起手：外扩警示环 + 地面警示环（看到大环就知道是慢刀：可弹反/闪避/识破，别硬挡）。
          this.ring(f.x + 22 * f.face * fk, wy, '#ffcf6a', 116 * fkx, 0.42, 5);
          this.ring(f.x, FLOOR - 4, '#ff5a2e', 96 * fkx, 0.36, 3);
        }
        if (label === '反') {
          // 弹反/格挡后的反击斩：给玩家清楚的读招提示（可弹反、可闪避）。
          this.ring(f.x + 26 * f.face * fk, wy, '#ffd27a', 74 * fkx, 0.3, 4);
          this.speedLines(f.x + 26 * f.face * fk, wy, 8, '#ffe9c2', 0.18);
        }
        break;
      }
      case 'awaken':
        this.clear();
        this.shake = data?.final ? 16 : 10;
        this.flash = data?.final ? 0.36 : 0.2;
        this.zoom = data?.final ? 0.07 : 0.045;
        this.burst(f.x, FLOOR - 50 * fk, data?.final ? 96 : 68, [this.level.hue, '#fff6b3'], 1.42);
        this.ring(f.x, FLOOR - 70 * fk, this.level.hue, (data?.final ? 240 : 180) * fkx, 0.6, data?.final ? 9 : 6);
        this.speedLines(f.x, FLOOR - 80 * fk, data?.final ? 22 : 14, '#fff0b0', data?.final ? 0.42 : 0.3);
        if (data?.final) this.bolt(f.x - 200 * fk, FLOOR - 200 * fk, f.x + 200 * fk, 40, '#fff0b0');
        // v20：L10/L15/L16 半血觉醒 / 残血狂暴专属爆燃（炉心爆燃 / 鬼门开缝 / 日蚀加深）
        if (this.id === 9 || this.id === 14 || this.id === 15) {
          const cols = this.id === 9 ? ['#ffb060', '#ff6a2a', '#ffe9b0', '#fff6d8'] : this.id === 14 ? ['#7fffe0', '#a8ff7a', '#ff5a6e', '#ffffff'] : ['#ffe08a', '#fff6c8', '#ff7ad0', '#ffffff'];
          const fin = !!data?.final;
          this.burst(f.x, FLOOR - 70 * fk, fin ? 92 : 66, cols, 1.55);
          this.burst(f.x, FLOOR - 60 * fk, fin ? 22 : 14, cols.slice(0, 2), 1.8, 'shard');
          this.ring(f.x, FLOOR - 60 * fk, cols[0], (fin ? 260 : 190) * fkx, 0.62, fin ? 9 : 6);
          this.ring(f.x, FLOOR - 60 * fk, cols[1], (fin ? 170 : 124) * fkx, 0.5, 4);
          this.impactStar(f.x, FLOOR - 84 * fk, cols[2], (fin ? 98 : 72) * fkx);
          this.speedLines(f.x, FLOOR - 90 * fk, fin ? 22 : 14, cols[0], fin ? 0.44 : 0.32);
          this.bossFx.push({ kind: this.id === 9 ? 'molten' : this.id === 14 ? 'ghost' : 'solar', x: f.x, y: FLOOR, t: 0, life: fin ? 1.15 : 0.95, k: fk, dir: f.face || 1 });
          if (this.id === 9 || this.id === 14) {
            for (let i = 0; i < 3; i++) this.bolt(f.x + (i - 1) * 90 * fk, FLOOR - 6, f.x + (i - 1) * 150 * fk + (i - 1) * 30, FLOOR - 150 * fk, cols[i % 2]);
          }
          this.bossAwakenT = 0;
        }
        break;
      case 'cast':
        this.label(f, trials[source].name, this.level.hue, 0.73, true);
        this.ring(f.x, FLOOR - 60 * fk, this.level.hue, 60 * fkx, 0.3, 3);
        break;
      case 'eruption': {
        const bigKind = ['meteor', 'sun', 'quake', 'lily', 'blossom', 'lava', 'star', 'sword', 'rain', 'chain'].includes(f.kind);
        this.burst(f.x, FLOOR, bigKind ? 36 : 24, [f.color, 'white'], bigKind ? 1.05 : 0.74);
        this.ring(f.x, FLOOR - 8, f.color, (bigKind ? 86 : 62) * fkx, bigKind ? 0.32 : 0.26, bigKind ? 4 : 3);
        if (f.kind === 'meteor' || f.kind === 'sun' || f.kind === 'quake') {
          this.shake = Math.max(this.shake, 8);
          this.flash = Math.max(this.flash, 0.16);
        }
        break;
      }
      case 'super': {
        for (const l of this.labels) if (l.f === f && l.el.textContent === '奥义就绪') l.life = 0;
        const pwp = WEAPONS[f.weapon] || WEAPONS.katana;
        const ust = ULT_STYLE[pwp.id] || null;
        const hue = f.id ? this.level.hue : pwp.color;
        const hue2 = f.id ? '#ffe4ae' : pwp.color2 || '#ffffff';
        // v16：太刀「月影一闪」——背后现身瞬间：银白细环 + 黑环 + 冷光，不落普通大环；暗场/月轮在 specialBackdrop。
        if (!f.id && pwp.id === 'katana' && f.attack === 'moon') {
          const my = fy - 64 * this.sy * fk;
          this.ring(f.x, my, '#eaf6ff', 92 * fkx, 0.4, 2.4);
          this.ring(f.x, my, '#9fc4ff', 148 * fkx, 0.34, 1.6);
          this.ring(f.x, my, '#07050d', 180 * fkx, 0.3, 8);
          this.zoom = Math.max(this.zoom, 0.06);
          this.flash = Math.max(this.flash, 0.15);
          this.speedLines(f.x, my, 14, '#eaf6ff', 0.36);
          // v17：题字已由 stage.ultBanner 在屏幕空间显示（不再叠 DOM label，避免「一闪/月影一闪」重复）
          // v17：太刀题字（主标题「一闪」+ 副题「月影一闪」；tier4、1.35s、带墨迹/冷月银光）
          this.ultBanner = { weapon: 'katana', text: '一闪', sub: ULT_SUB.katana || '月影一闪', tier: 4, boss: false, color: '#eaf6ff', color2: '#bfe9ff', taito: true, t: 0, life: 1.35 };
          break;
        }
        // v17：奥义题字（canvas，屏幕空间；按武器/奥义名；太刀主标题=「一闪」；L16 双行）。
        const stB = ULT_STYLE[pwp.id] || null;
        const isTaitoB = !f.id && pwp.id === 'katana' && f.attack === 'moon';
        const tierB = stB ? stB.tier || 1 : 1;
        this.ultBanner = {
          weapon: pwp.id,
          // v17：Boss 题字按武器同名（L10 裂岩·崩山 / L13 铜雀·万箭 / L15 九幽·震狱 / L16 天照·日蚀）；太刀=「一闪」。
          text: isTaitoB ? '一闪' : pwp.ultName || (f.id ? this.level.skill : '奥义'),
          sub: ULT_SUB[pwp.id] || '',
          tier: tierB,
          boss: !!f.id,
          color: stB ? stB.c1 : pwp.color,
          color2: stB ? stB.c2 : pwp.color2 || '#ffffff',
          taito: isTaitoB,
          t: 0,
          life: isTaitoB ? 1.35 : tierB >= 4 ? 1.35 : tierB === 3 ? 1.15 : tierB === 2 ? 0.8 : 0.65,
        };
        const tb = ust ? (ust.tier || 1) - 1 : 0;
        this.ring(f.x, fy - 64 * this.sy * fk, hue, (120 + tb * 26) * fkx, 0.45, 5);
        if (ust && ust.tier >= 3) this.ring(f.x, fy - 64 * this.sy * fk, '#ffffff', (190 + tb * 20) * fkx, 0.36, 2.4);
        this.zoom = Math.max(this.zoom, f.id ? 0.03 + tb * 0.006 : 0.055 + tb * 0.008);
        this.flash = Math.max(this.flash, 0.12 + tb * 0.03);
        this.speedLines(f.x, fy - 64 * this.sy * fk, (f.id ? 12 : 20) + tb * 6, hue2, f.id ? 0.26 : 0.38);
        // v17：题字由 stage.ultBanner 统一显示（不再叠 DOM label，避免与题字重复）
        break;
      }
      case 'perceive': {
        const py = FLOOR - f.y - 60 * this.sy * fk;
        const pky = FLOOR - (source?.y || 0) - 60 * this.sy * (source ? this.bodyK(source) : 1);
        this.burst(f.x, py, 34, ['#ffffff', '#aefbff', '#6fdcff'], 1.4);
        this.burst(f.x, py, 14, ['#ffffff', '#c8f4ff'], 1.7, 'shard');
        this.ring(f.x, py, '#aefbff', 130 * fkx, 0.36, 6);
        this.ring(f.x, py, '#ffffff', 86 * fkx, 0.26, 3);
        this.bolt(source.x, pky, f.x, py - 10, '#c8f4ff');
        this.ring(f.x, FLOOR - 6, '#aefbff', 90 * fkx, 0.3, 4);
        this.shake = Math.max(this.shake, 13);
        this.flash = Math.max(this.flash, 0.3);
        this.zoom = Math.max(this.zoom, 0.05);
        this.impactStar(f.x, py, '#aefbff', 62 * fkx);
        this.speedLines(f.x, py, 16, '#c8f4ff', 0.3);
        this.label(f, '识破', '#aefbff', 0.86, true);
        break;
      }
      case 'stagger': {
        const sy = fy - 64 * this.sy * fk;
        const self = !f.id;
        // v14：敌方「破势」→ 长僵直、可处决；己方若被 send('stagger') 也走同一表现（标签改「失衡」），不报错。
        this.burst(f.x, sy, 48, self ? ['#e6f8ff', '#8fe6ff', '#ffd27a'] : ['#fff3c0', '#ffb14a', '#ff6a3a'], 1.45);
        this.burst(f.x, sy, 20, self ? ['#ffffff', '#c8f4ff'] : ['#ffe9b0', '#ffd27a'], 1.7, 'shard');
        this.ring(f.x, sy, self ? '#8fe6ff' : '#ffd27a', 150 * fkx, 0.42, 7);
        this.ring(f.x, sy, '#ffffff', 100 * fkx, 0.3, 3);
        this.shake = Math.max(this.shake, 15);
        this.flash = Math.max(this.flash, 0.3);
        this.zoom = Math.max(this.zoom, 0.058);
        this.impactStar(f.x, sy, self ? '#c8f4ff' : '#ffd27a', 72 * fkx);
        this.speedLines(f.x, sy, 18, self ? '#d2fbff' : '#ffe9a8', 0.34);
        this.label(f, self ? '失衡' : '破势', self ? '#c8f4ff' : '#ffe9a8', 1.0, true);
        if (!self) this.label(f, '可处决 · J', '#ffd27a', 0.86);
        break;
      }
      case 'evade': {
        const py = FLOOR - f.y - 60 * this.sy * fk;
        this.ring(f.x, py, '#c8f4ff', 126 * fkx, 0.38, 6);
        this.ring(f.x, py, '#ffffff', 78 * fkx, 0.26, 3);
        this.burst(f.x, py, 38, ['#ffffff', '#aefbff', '#6fdcff'], 1.35);
        this.burst(f.x, py, 12, ['#ffffff', '#c8f4ff'], 1.7, 'shard');
        this.impactStar(f.x, py, '#aefbff', 56 * fkx);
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
        this.burst(f.x, FLOOR - 60 * fk, 20, ['#9df06a', '#ffffff'], 0.9);
        break;
      case 'dummyReset':
        this.burst(f.x, FLOOR - 60 * fk, 16, ['#c9b8d8', '#8f7fa6'], 0.8);
        break;
      case 'potionStart': {
        // v24：喝药动作起手（结束才回血；受击会改为 potionCancel）。
        // 动作本身由角色举瓶 + 头顶进度环 + HUD 顶部「饮药中」表达，这里只给一个起手环，避免大字的「饮药」压住进度环。
        this.ring(f.x, FLOOR - f.y - 72 * this.sy, '#8fffe0', 56, 0.3, 2.2);
        break;
      }
      case 'potionCancel': {
        this.label(f, '饮药被打断', '#ffb27a', 0.86, true);
        this.burst(f.x, FLOOR - f.y - 64 * this.sy, 10, ['#ffd08a', '#ff9b6a'], 0.72);
        break;
      }
      case 'potion': {
        // v18 A：药水回复特效（v24 起在动作完成后才触发；实际回复量取 data.heal；不改判定/HUD 槽位）。
        // data = { heal, amount:50, hp, left, max, full?, empty? }
        const heal = data && typeof data.heal === 'number' ? data.heal : 0;
        const low = lowMotion;
        if (data && data.full) {
          this.label(f, '生命已满', '#ffe9a8', 0.82, true);
          this.ring(f.x, FLOOR - f.y - 58 * this.sy, '#ffe9a8', 62, 0.3, 2.4);
          break;
        }
        if (data && data.empty) {
          this.label(f, '药水用尽', '#ffb27a', 0.82, true);
          this.ring(f.x, FLOOR - f.y - 58 * this.sy, '#ff9b6a', 56, 0.3, 2.2);
          break;
        }
        // 正常回复：上升治愈环 + 光点 + 「+N」浮字（N=实际回复量）
        const gy = FLOOR - (f.y || 0);
        this.potionFx.push({ x: f.x, y: gy, t: 0, life: 0.92, heal });
        this.burst(f.x, gy - 62 * this.sy, low ? 8 : 20, ['#9dffb0', '#7fffe0', '#fff2b8', '#ffffff'], low ? 0.6 : 0.85);
        this.ring(f.x, gy - 40 * this.sy, '#9dffb0', 76, 0.36, 3.2);
        this.ring(f.x, gy - 40 * this.sy, '#fff2b8', 46, 0.28, 2.2);
        this.impactStar(f.x, gy - 58 * this.sy, '#bfffe0', 42);
        if (!low) this.speedLines(f.x, gy - 58 * this.sy, 14, '#d8ffe8', 0.26);
        this.label(f, '+' + heal, '#9dffb0', 0.95, true);
        if (heal > 0) this.label(f, '药水', '#d8ffe8', 0.6);
        break;
      }
      case 'finish':
        this.shake = 6;
        break;
    }
  }
  update(dt, d) {
    Forge.step(this,dt,d);
    this.clock += dt;
    // v20：入场名号计时 / 落点余韵 / 后段气场阶段（同步 duel.awake / duel.enrage）
    if (this.bossIntro && (this.bossIntro.t += dt) > this.bossIntro.life) this.bossIntro = null;
    this.bossAwakenT += dt;
    for (const q of this.bossFx) q.t += dt;
    this.bossFx = this.bossFx.filter((q) => q.t < q.life);
    if (d) {
      this._d = d;
      this.bossPhase = d.enrage ? 2 : d.awake ? 1 : 0;
      if (this.bossAtmo) {
        this.bossAtmo.phase = this.bossPhase;
        this.bossAtmo.intro = !!this.bossIntro;
      }
      // v26：玩家击倒 Boss 后，按关卡播放专属落败演出（只在 finish 的第一帧建立）。
      if (this.defeat && this.defeat.id !== this.id) this.defeat = null;
      if (!this.defeat && d.phase === 'finish' && d.winner === 0) this.startBossDefeat(d);
      if (this.defeat) this.stepBossDefeat(dt);
    }
    if (this.finisher && (this.finisher.t += dt) > 0.48) this.finisher = null;
    // v16：太刀一闪 / 延迟月爆计时（视觉层，不影响判定）。
    if (this.taito && (this.taito.t += dt) > this.taito.life) this.taito = null;
    if (this.moonBurst && (this.moonBurst.t += dt) > this.moonBurst.life) this.moonBurst = null;
    // v17：题字计时 / 二段观测 / 转向提示 / 终结余韵（纯视觉，不改判定）。
    if (this.ultBanner && (this.ultBanner.t += dt) > this.ultBanner.life) this.ultBanner = null;
    this.ultSecond = null;
    if (d && d.units) {
      for (const f of d.units) {
        const a = attackOf(f);
        if (!a?.ult) continue;
        const tier = (ULT_STYLE[f.weapon] || {}).tier || 1;
        const hitAge = f.age - (a.wind + a.live);
        this.ultSecond = { weapon: f.weapon, boss: !!f.id, tier, hitAge: +hitAge.toFixed(2), active: tier >= 3 && hitAge >= 0.16 && hitAge <= 0.62, at: 0.18, hasSecond: tier >= 3 };
      }
      // 敌方起手被绕背/瞬移时转向：轻微弧光 + 「转向」callout（已挥出的招不转、保持落空）。
      const e = d.units[1];
      const ea = attackOf(e);
      if (e.act === 'attack' && ea && e.age < ea.wind && this._eFace && e.face !== this._eFace && Math.abs(e.face) === 1) {
        this.turnCue = { x: e.x, y: FLOOR - 62 * this.sy * this.bodyK(e), dir: e.face, t: 0, life: 0.32 };
        this.label(e, '转向', '#ffd27a', 0.5);
      }
      this._eFace = e.face;
      // 终结步余韵：MOVE_STYLE[weapon][key].after 在 live 结束 +0.02s 入队，独立绘制 0.28–0.36s。
      for (const f of d.units) {
        const a2 = attackOf(f);
        if (f.act !== 'attack' || !a2 || !f.attack) {
          this._afterSeen[f.id] = null;
          continue;
        }
        const rec = MOVE_STYLE[f.weapon] && MOVE_STYLE[f.weapon][f.attack];
        if (!rec || !rec.after) {
          this._afterSeen[f.id] = null;
          continue;
        }
        if (f.age >= a2.wind + a2.live + 0.02 && this._afterSeen[f.id] !== f.attack) {
          this._afterSeen[f.id] = f.attack;
          this.moveAfter.push({ weapon: f.weapon, key: f.attack, x: f.x, face: f.face || 1, y: f.y || 0, k: this.bodyK(f), t: 0, life: rec.after.life || 0.32 });
        }
      }
    }
    if (this.turnCue && (this.turnCue.t += dt) > this.turnCue.life) this.turnCue = null;
    for (const m of this.moveAfter) m.t += dt;
    this.moveAfter = this.moveAfter.filter((m) => m.t < m.life);
    // 镜头：v18 大 Boss 关固定镜头（camX=-24/-144）；其余沿用 v17 横向跟随（严格 0…W-VW=192，sceneK=1 时与 v17 完全一致）。
    if (d && d.units) {
      if (this.fixedCam) {
        this.camX = W / 2 - VIEW_W / 2;
      } else {
        const mid = (d.units[0].x + d.units[1].x) / 2;
        const bigK = Math.max(this.bodyK(d.units[0]), this.bodyK(d.units[1]));
        const target = clamp(mid - VIEW_W / 2 + Math.max(0, bigK - 1) * CAM_BIG_BIAS, 0, W - VIEW_W);
        if (Math.abs(target - this.camX) > 170) this.camX = target;
        else this.camX += (target - this.camX) * (1 - Math.exp(-6.5 * Math.max(0.001, dt)));
      }
    }
    for (const q of this.potionFx) q.t += dt;
    this.potionFx = this.potionFx.filter((q) => q.t < q.life);
    const time = this.clock;
    this.shake = Math.max(0, this.shake - dt * 32);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    this.zoom = Math.max(0, this.zoom - dt * 0.62);
    for (const s of this.stars) s.t += dt;
    for (const l of this.lines) l.t += dt;
    for (const h of this.cuts) h.t += dt;
    this.stars = this.stars.filter((s) => s.t < s.life);
    this.lines = this.lines.filter((l) => l.t < l.life);
    this.cuts = this.cuts.filter((h) => h.t < h.life);
    this.nextGhost -= dt;
    if (this.nextGhost <= 0 && d.freeze <= 0) {
      for (const f of d.units) {
        const ta = attackOf(f);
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
      // v15：落叶落到新地面线以下（FLOOR+13=439）再回到上方。
      if (z.y > FLOOR + 13 || z.x > W + 19) {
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
      // v18：label 为 DOM 屏幕坐标 —— 世界 x/y 按当前世界视野 VIEW_W/VIEW_H 映射（sceneK=1 时同 v17）。
      l.el.style.left = clamp((((l.large ? l.f.x : l.x) - this.camX) / VIEW_W) * 100, 6, 94) + '%';
      l.el.style.top = ((l.y - (17 * l.age) / l.life) / VIEW_H) * 100 + '%';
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
      if (!front) {
        this.scenery.atmosphere(c, t, this.id, false);
        this.scenery.weather(c, t, this.id, this.dust);
      } else this.scenery.atmosphere(c, t, this.id, true);
      return;
    }
    if (!front) {
      this.scenery.atmosphere(c, t, this.id, false);
      c.fillStyle = '#ffe6a1';
      for (const p of this.dust) {
        // v18：金尘 y 范围跟随地面（FLOOR+24；sceneK=1 时 450 同 v17）；x 仍按世界宽 W。
        const yb = FLOOR + 24;
        const x = ((p.x + t * (p.a + 1)) % W) | 0,
          y = ((p.y + yb - ((t * 10) % yb)) % yb) | 0;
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
      c.globalAlpha = Math.min(1, s * 1.12) * clamp((FLOOR + 13 - p.y) / 18, 0, 1);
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
    if (front) this.scenery.atmosphere(c, t, this.id, true);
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
    const def = f.id && this.defeat && this.defeat.id === this.id ? this.defeat : null;
    if (def && (def.hidden || def.shadow <= 0.015)) return;
    const k = this.bodyK(f);
    c.save();
    if (def) c.globalAlpha = Math.max(0, Math.min(1, def.shadow));
    c.translate(f.x, FLOOR + 1);
    c.scale((1 - f.y / 310) * k * (def ? Math.max(0.35, def.shadow) : 1), 1);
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
    const a = attackOf(f);
    // v26：玩家胜利后的 Boss 落败演出。隐藏阶段直接不画本体（影子也由 shadow 收走）。
    const def = f.id && this.defeat && this.defeat.id === this.id ? this.defeat : null;
    if (def && def.hidden) return;
    // v14：记录最近一次跳斩时刻/高度，供落地事件（攻击可能已收招）识别「跳斩落地」。
    if (a && f.act === 'attack' && f.attack === 'jumpcut') {
      this._jc = this._jc || {};
      this._jc[f.id] = { t: this.clock, y: f.y || 0 };
    }
    let frame = visualPose(f, this.id);
    if (def) frame = def.frame;
    const art = this.art[f.id][frame];
    // v18：高清 Boss 帧（仅 actor 本体+白闪使用；残影/肖像/回身虚影仍低清）
    const hi = f.id && this.enemyHi ? this.enemyHi[frame] : null;
    const breath = frame === 0 ? Math.round(Math.sin(t * 3.9 + f.id * 3) * 1.6) : 0;
    const hop = f.act === 'run' && !f.y ? Math.round(4 * Math.abs(Math.sin(f.walk * 28))) : 0;
    // v15：整个角色（身体 + 手持武器 + 挥砍/命中 FX + 残影）围绕脚底统一按 bodyK 放大；
    // bodyK 已按底图身高归一化 → 渲染后站姿高度比 = route[i].size（L16=3.0×、L2=1.0×）；玩家=1。
    const bk = this.bodyK(f);
    c.save();
    c.translate(Math.round(f.x), Math.round(FLOOR - f.y) - hop);
    c.scale(f.face * this.sx * bk, this.sy * bk);
    // v27：纯视觉受击后坐。即使首领处于连段承诺（普通命中不打断动作），也能看见身体被刀劲顶开；
    // 用本地坐标/体型换算，巨型 Boss 不会因为放大而位移过度。
    if (this.hitJolt) {
      const jolt = this.hitJolt[f.id];
      if (jolt) {
        const age = this.clock - jolt.at;
        if (age >= 0 && age < 0.17) {
          const q = 1 - age / 0.17;
          c.translate((jolt.local * (f.id ? 9 : 7) * jolt.power * q) / Math.max(0.72, bk), 0);
          c.translate(0, (1.6 * jolt.power * q) / Math.max(0.72, bk));
        }
      }
    }
    if (def) {
      const m = def.motion;
      c.translate(m.dx, m.dy);
      c.rotate(m.rot);
      c.scale(m.sx, m.sy);
      c.globalAlpha *= m.a;
    }
    // v13：按动作类型给身体一个前冲/压低/后坐的位移（只影响画面；判定仍按 f.x），让连招的每一招体感不同。
    // v14：新增斜斩/回身/蹲/跳/闪身；慢刀前冲更重，快刀更轻；蹲斩身体下压 8–10px。
    if (a && f.act === 'attack' && (!f.id || this.id < 0 || !BOSS_CHOREO[this.id])) {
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
    // v29：Boss 的全身挥砍 / 拉弓 / 收势；玩家只补弓弩的拉弦后坐。
    // 只做画面变换，f.x / 命中范围 / 硬直状态一律不变。
    if (a && f.act === 'attack') {
      const mv2 = moveOf(f, a);
      const kind2 = mv2.kind;
      const isShoot = kind2 === 'shoot' || kind2 === 'shootbig' || kind2 === 'shootult';
      const windP = clamp(f.age / Math.max(0.01, a.wind), 0, 1);
      const strikeP = clamp((f.age - a.wind) / Math.max(0.04, a.live), 0, 1);
      const afterP = clamp((f.age - a.wind - a.live) / Math.max(0.08, a.end - a.wind - a.live), 0, 1);
      const windE = easeOut(windP);
      const strikeE = easeOut(strikeP);
      const afterE = easeInOut(afterP);
      if (f.id) {
        const style = this.id >= 0 ? BOSS_CHOREO[this.id] : null;
        if (style) {
          if (style.range || isShoot) {
            const draw = easeInOut(windP);
            const recoil = easeOut(clamp((f.age - a.wind) / Math.max(0.04, a.live + 0.06), 0, 1));
            c.translate(-style.coil * draw + style.drive * recoil - 0.5 * style.after * afterE, 0);
            c.transform(1, 0, style.lean * (draw * 0.7 - recoil * 0.4), 1 - style.crouch * draw, 0, 0);
          } else {
            const x = -style.coil * windE + style.drive * strikeE + style.after * afterE;
            const y = -style.hop * Math.sin(Math.PI * clamp(strikeP, 0, 1));
            c.translate(x, y);
            const leanK = style.lean * (windE * 0.62 - strikeE * 0.95 + afterE * 0.22);
            const sy = 1 - style.crouch * windE + style.stretch * strikeE - style.crouch * 0.5 * afterE;
            const sx = 1 + style.twist * (strikeE - windE * 0.6);
            c.transform(sx, 0, leanK, sy, 0, 0);
          }
        }
      } else if (isShoot) {
        const wpn = WEAPONS[f.weapon] || WEAPONS.katana;
        const pc = PLAYER_RANGED_CHOREO[wpn.id];
        if (pc) {
          const draw = easeInOut(windP);
          const recoil = easeOut(clamp((f.age - a.wind) / Math.max(0.04, a.live + 0.05), 0, 1));
          c.translate(-pc.coil * draw + pc.drive * recoil - 0.4 * (pc.after || 0) * afterE, 0);
          c.transform(1, 0, pc.lean * (draw * 0.65 - recoil * 0.35), 1 - pc.crouch * draw, 0, 0);
        }
      }
    }
    const w = WEAPONS[f.weapon] || WEAPONS.katana;
    const wc = w.color,
      wc2 = w.color2 || '#ffffff';
    if (f.id && this.awake && !def) this.scenery.aura(this, f);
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
      if (f.justChargeClock > 0) {
        this.glow(12, -72, 118, '#ffe06cee');
        fxRingLocal(c, 12, -72, 46, 46, '#fff6c8', 3.4, 0.95);
        fxSpark(c, 12, -72, 34, '#ffffff');
      }
      for (let i = 0; i < 12; i++) {
        const ang = t * 6.4 + i * 0.52,
          rr = 26 + ((t * 96 + i * 17) % 48) * (0.45 + p);
        c.fillStyle = f.justChargeClock > 0 ? '#fff6c8' : i % 2 ? wc2 : wc;
        c.fillRect(Math.cos(ang) * rr, -64 + Math.sin(ang) * rr * 0.7, 2 + p * 2, 2 + p * 2);
      }
      if (p >= 0.9) c.translate(Math.round(Math.sin(t * 96) * 1.4), 0);
    }
    if (f.counterWindow > 0) this.glow(24, -62, 26 + Math.sin(t * 21) * 5, '#aefcffcc');
    if (f.energy >= 100) this.glow(3, -51, 66 + Math.sin(t * 7) * 6, '#ffb12368');
    // v14：回身斩的翻转虚影（先于本体绘制；慢回身斩更明显）；低动态下省略
    if (a && f.act === 'attack' && !lowMotion && f.age >= a.wind - 0.02) {
      const mvG = moveOf(f, a);
      if (mvG.kind === 'backhand' && !(f.id && this.id>=8)) {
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
    const wp = weaponPose(this,f,frame,a);
    if(wp)Forge.pose(this,f,wp,frame);
    Forge.settle(this,f,wp);
    Forge.actor(this,c,f,frame,art,hi,breath,bk,wp);
    if(f.id)this.lastBossRest=null;else this.lastRest=null;
    if (wp) {
      // v20：记录实际用于绘制的持械姿态（rest 生效时非空；攻击/格挡/蓄力/受击/施法/倒地/处决 → null）
      const restInfo = wp.restId
        ? {
            id: wp.restId,
            label: wp.restLabel,
            family: wp.restFamily,
            x: +wp.x.toFixed(2),
            y: +wp.y.toFixed(2),
            ang: +wp.ang.toFixed(3),
            len: +((WEAPON_REST[wp.id] || {}).len || 1).toFixed(3),
            lenPx: +wp.target.toFixed(1),
            target: +wp.target.toFixed(1),
            tipX: +(wp.x + Math.cos(wp.ang) * wp.target).toFixed(1),
            tipY: +(wp.y + Math.sin(wp.ang) * wp.target).toFixed(1),
            bodyK: +bk.toFixed(3),
            frame,
            act: f.act,
          }
        : null;
      if (f.id) this.lastBossRest = restInfo;
      else this.lastRest = restInfo;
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
      Forge.front(this,c,f,frame,wp,false);
      drawWeaponLocal(this, c, wp, f.glow > 0 ? Math.min(1, f.glow * 6) : 0);
      Forge.front(this,c,f,frame,wp,true);
      drawBowArm(this, c, f, wp);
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
            if (w.id === 'shimohane') {
              // 长弓的实体箭已画在弓道具上；这里只给箭尖加蓄力辉光，避免出现两根箭。
              const pull = clamp(wp.bowPull || 0, 0, 1);
              const kk = wp.target / 70;
              const ax = wp.x + (Math.cos(wp.ang) * (54 - 14 * pull) + Math.sin(wp.ang) * 10 * pull) * kk;
              const ay = wp.y + (Math.sin(wp.ang) * (54 - 14 * pull) - Math.cos(wp.ang) * 10 * pull) * kk;
              this.glow(ax, ay, 10 + 26 * k, wc2 + 'bb');
            } else {
              fxArrow(c, hx + 20 + 8 * k, hy, w, { big: mv.kind === 'shootbig' || !!a.ult, kind: w.id === 'suzaku' ? 'bolt' : 'arrow', alpha: 0.5 + 0.45 * k, trail: 18 + 34 * k });
            }
          }
          this.glow(hx + 12, hy, 30 + 34 * k, wc2 + '99');
          if (k > 0.5 && (mv.kind === 'shootbig' || a.ult)) fxRingLocal(c, hx + 10, hy, 18 + 40 * k, 18 + 40 * k, wc2, 2.4, (k - 0.5) * 1.4);
        }
      }
    }
    // 待机时武器流光（沿武器尖端移动）
    if (frame === 0 && (!f.id || this.id <= 0) && !(wp && wp.hide)) {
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
    // v24：喝药动作——完整进度环 + 仰头饮药的小药瓶（液体随动作减少）。动作结束/受击时自动消失。
    if (!f.id && f.act === 'drink') {
      const dk = clamp(f.age / Math.max(0.001, f.duration), 0, 1);
      const gulp = Math.sin(t * 17) * 1.2;
      this.glow(18, -84, 18, '#8fffe058');
      c.save();
      c.translate(18, -84 + gulp);
      c.rotate(-0.62);
      // 小号药瓶：深色轮廓 → 浅色瓶身 → 自下而上的青绿药液（随动作减少）
      c.fillStyle = '#102d2c';
      c.fillRect(-6, -7, 12, 15);
      c.fillRect(-2, -12, 4, 6);
      c.fillRect(-3, -14, 6, 2);
      c.fillStyle = '#c9a66a';
      c.fillRect(-2, -11, 4, 4);
      c.fillStyle = '#edfff8';
      c.fillRect(-4, -5, 8, 11);
      const liquidH = Math.max(0, Math.round(8 * (1 - dk)));
      if (liquidH > 0) {
        c.fillStyle = '#3fe0c2';
        c.fillRect(-3, 6 - liquidH, 6, liquidH);
        c.fillStyle = '#b8fff2';
        c.fillRect(-3, 6 - liquidH, 6, 1);
      }
      c.fillStyle = '#ffffffaa';
      c.fillRect(-3, -4, 1, 5);
      c.restore();
      // 头顶进度环：蓄满表示动作完成；受击换状态后自然消失。
      c.save();
      c.lineWidth = 3;
      c.strokeStyle = 'rgba(8,22,26,0.66)';
      c.beginPath();
      c.arc(0, -138, 17, 0, TAU);
      c.stroke();
      c.strokeStyle = '#8fffe0';
      c.beginPath();
      c.arc(0, -138, 17, -Math.PI / 2, -Math.PI / 2 + TAU * dk);
      c.stroke();
      c.fillStyle = '#fff3c9';
      c.beginPath();
      c.arc(0, -138, 2.8, 0, TAU);
      c.fill();
      c.restore();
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
  // v17：MOVE_STYLE 配方优先——每把武器每招专属弧光几何/挥砍轨迹/终结余韵（v16 WEAPON_SIG 粒子仍在其后叠加）。
  const recM = !a.ult && MOVE_STYLE[w.id] && MOVE_STYLE[w.id][f.attack];
  if (recM) {
    this._recF = f;
    this.moveRecipeFx(recM, w, a, p, kind, mv);
    weaponSig(this, f, w, a, p, kind, mv);
    return;
  }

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
    // v16：太刀「月影一闪」——极细银白一闪（横断），不是普通大月牙；月环/延迟十字/暗场在 drawTaito + specialCut + specialBackdrop。
    if (w.id === 'katana' && (f.attack === 'moon' || mv.moon)) {
      const q = clamp(p * 1.65, 0, 1);
      const e = easeOut(q);
      // 目标在本地坐标 +x 方向的距离（瞬移落点 → 敌人中心；L16 为 116，普通 Boss 92）；刀尖/月环必须落在敌人身上。
      const tl = clamp(this.taito ? (this.taito.tx - f.x) * (f.face || 1) : 96, 40, 180) * u;
      fxGlow(c, 34 * u, -68 * u, 86 * u, '#e8f6ffcc', 0.62 * (1 - p * 0.45));
      // 极细三线（外晕/银/白芯）横向贯穿敌人
      for (const [lw, col, al] of [[16, 'rgba(150,195,255,0.18)', 0.85], [6, 'rgba(205,232,255,0.66)', 0.95], [2, '#ffffff', 1]]) {
        fxLine(c, -38 * u, -66 * u, (-38 + 188 + tl * 0.9) * u * e, -70 * u, col, lw, al * (1 - p * 0.3));
      }
      fxLine(c, 8 * u, -57 * u, (8 + 150 + tl * 0.9) * u * e, -51 * u, '#bfe9ff', 1.6, 0.7 * (1 - p * 0.5));
      // 刀尖月牙 + 落点月环（落在敌人中心稍外侧）
      const tx0 = (tl + 34) * u;
      fxArc(c, { cx: tx0, cy: -68 * u, r: 36 * u, hh: 28 * u, a0: -1.9, a1: 1.1, thick: 14 * u, tilt: 0.2, pal: ['rgba(190,225,255,0.22)', 'rgba(222,240,255,0.7)', '#ffffff'], p: q, grow: 3.6 });
      fxRingLocal(c, tx0, -68 * u, 26 + 54 * q, 22 + 44 * q, '#ffffff', 2.4, clamp(1.2 - p, 0, 1) * 0.9);
      fxRingLocal(c, tx0, -68 * u, 40 + 96 * q, 34 + 76 * q, '#9fc4ff', 1.8, clamp(1.05 - p, 0, 1) * 0.8);
      for (let i = 0; i < (lowMotion ? 4 : 10); i++) fxDiamond(c, 20 * u + i * (tl + 90) * 0.1 * u * e + Math.sin(i * 2.1) * 8, -64 * u + Math.cos(i * 1.7) * 24, 2.6 + (i % 2), i % 2 ? '#ffffff' : '#cfe6ff', i + p * 3, 0.9 * (1 - p * 0.75));
      fxDust(c, 84 * u, p, '#cfe6ff', lowMotion ? 3 : 6, 120);
      return;
    }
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
  // v16：每把武器专属招式签名（每次出招叠加 + 招牌招强化）；仅视觉，不改判定。
  if (!a.ult) weaponSig(this, f, w, a, p, kind, mv);
  }
  specialBackdrop(d) {
    const c = this.ctx;
    if (lowMotion) return;
    // v18：屏幕空间暗场/天象 —— 世界目标坐标按当前视野映射到屏幕（sceneK=1 时 vs=hs=1 同 v17）。
    const vs = VW / Math.max(1, VIEW_W), hs = H / Math.max(1, VIEW_H);
    const qs = 0.55 + 0.45 * vs;
    for (const f of d.units) {
      const a = attackOf(f);
      if (!a?.ult) continue;
      const w = WEAPONS[f.weapon] || WEAPONS.katana;
      const ust = ULT_STYLE[w.id] || null;
      // ===== v16 太刀「月影一闪」：深蓝黑暗场 + 巨大冷月 + 命中瞬间全屏银白细线 =====
      if (ust && ust.kind === 'taito') {
        const q = this.taito;
        const foe = d.units[1 - (f.id || 0)];
        const tx = ((q ? q.tx : foe ? foe.x : f.x + 90) - this.camX) * vs;
        const ty = (q ? q.y : FLOOR - 66 * this.sy) * hs;
        let ta = 0;
        if (q) ta = clamp(q.t / 0.1, 0, 1) * clamp(1 - Math.max(0, q.t - 0.58) / 0.56, 0, 1);
        else ta = clamp(f.age / Math.max(0.01, a.wind), 0, 1) * clamp(1 - (f.age - a.wind) * 1.4, 0, 1);
        if (ta <= 0.002) continue;
        c.save();
        c.fillStyle = 'rgba(5,7,18,' + (0.76 * ta).toFixed(3) + ')';
        c.fillRect(0, 0, VW, H);
        // 冷月：月盘 + 月晕 + 月缘（在目标后方天空）
        const mx = clamp(tx + 78, 120, VW - 120), my = clamp(ty - 168, 96, 190);
        const mr = 92 + 10 * ta;
        const mg = c.createRadialGradient(mx, my, 8, mx, my, mr * 3.1);
        mg.addColorStop(0, 'rgba(235,245,255,' + (0.62 * ta).toFixed(3) + ')');
        mg.addColorStop(0.28, 'rgba(180,208,255,' + (0.3 * ta).toFixed(3) + ')');
        mg.addColorStop(0.62, 'rgba(110,140,215,' + (0.12 * ta).toFixed(3) + ')');
        mg.addColorStop(1, 'rgba(60,80,150,0)');
        c.fillStyle = mg;
        c.fillRect(0, 0, VW, H);
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = 'rgba(232,242,255,' + (0.72 * ta).toFixed(3) + ')';
        c.beginPath();
        c.arc(mx, my, mr, 0, TAU);
        c.fill();
        c.fillStyle = 'rgba(190,210,240,' + (0.3 * ta).toFixed(3) + ')';
        c.beginPath();
        c.arc(mx - mr * 0.22, my - mr * 0.16, mr * 0.2, 0, TAU);
        c.arc(mx + mr * 0.26, my + mr * 0.12, mr * 0.14, 0, TAU);
        c.arc(mx - mr * 0.1, my + mr * 0.34, mr * 0.11, 0, TAU);
        c.fill();
        c.strokeStyle = 'rgba(255,255,255,' + (0.52 * ta).toFixed(3) + ')';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(mx, my, mr + 16, 0, TAU);
        c.stroke();
        c.strokeStyle = 'rgba(170,200,255,' + (0.3 * ta).toFixed(3) + ')';
        c.lineWidth = 1.2;
        c.beginPath();
        c.arc(mx, my, mr + 38, 0, TAU);
        c.stroke();
        // 命中瞬间：全屏横向细银白闪线 + 上下压暗 + 边角速度线
        if (q && q.fired) {
          const hb = clamp((q.t - q.hitAt) / 0.16, 0, 1);
          const hf = clamp(1 - (q.t - q.hitAt - 0.1) / 0.34, 0, 1);
          if (hb > 0 && hf > 0) {
            const lenX = VW * 0.5 * easeOut(hb);
            c.globalAlpha = hf;
            for (const [lw, col, al] of [[26, 'rgba(140,180,255,0.24)', 0.9], [9, 'rgba(210,232,255,0.62)', 0.95], [2.2, '#ffffff', 1]]) {
              c.strokeStyle = col;
              c.lineWidth = lw;
              c.globalAlpha = hf * al;
              c.beginPath();
              c.moveTo(VW / 2 - lenX, ty - 2);
              c.lineTo(VW / 2 + lenX, ty);
              c.stroke();
            }
            c.globalAlpha = hf * 0.5;
            c.fillStyle = '#0a0c18';
            c.fillRect(0, 0, VW, 26 * hf);
            c.fillRect(0, H - 26 * hf, VW, 26 * hf);
          }
        }
        // 边角速度线（横向流）
        c.globalAlpha = 1;
        for (let i = 0; i < 18; i++) {
          const yy = 30 + ((i * 71 + this.clock * 160) % (H - 60));
          const len = 60 + ((i * 37) % 130);
          c.globalAlpha = (0.12 + (i % 3) * 0.07) * ta;
          c.fillStyle = i % 2 ? '#cfe6ff' : '#8fa8d8';
          c.fillRect(i % 2 ? 0 : VW - len, yy, len, i % 3 ? 1 : 2);
        }
        c.restore();
        continue;
      }
      const tier = ust ? ust.tier || 1 : 1;
      const charge = clamp(f.age / a.wind, 0, 1);
      const after = clamp((f.age - a.wind) / Math.max(0.12, a.live + 0.38), 0, 1);
      // tier1-2：命中后快速退暗；tier3-4：保持暗场到二段爆发再淡出（更「满」）。
      const env = f.age < a.wind ? charge * 0.86 : tier >= 3 ? 1 - after * 0.86 : clamp(1 - after * 1.5, 0, 1);
      if (env <= 0.002) continue;
      const dimA = (ust ? ust.dimA : 0.5) * env;
      const wc = w.color;
      c.save();
      c.fillStyle = f.id ? '#26000d' : ust ? ust.dim : '#080f2b';
      c.globalAlpha = dimA;
      c.fillRect(0, 0, VW, H);
      c.fillStyle = f.id ? '#ff7747' : wc;
      const lineN = 45 + (tier - 1) * 12;
      for (let i = 0; i < lineN; i++) {
        const y = (i * 139) % (H - 40);
        const len = (i * 11 + this.clock * (320 + tier * 40)) % 155;
        c.globalAlpha = (i % 5) * 0.1 * env;
        c.fillRect(i % 2 ? 0 : VW - len, y, len, (i % 3) + 1);
      }
      // ===== 屏幕空间专属天象：日蚀（L16 天照最华丽）/ 黑洞（蚀日·终焉）/ 虚空（蚀日·天罚）=====
      const foe = d.units[1 - (f.id || 0)];
      const tx = clamp(((foe ? foe.x : f.x) - this.camX) * vs, 120, VW - 120);
      const ty = clamp((FLOOR - 70 * this.sy) * hs, 120, H - 120);
      if (ust && ust.screen === 'eclipse') {
        // 天照·日蚀：巨大日轮 + 日冕射线 + 黑蚀金环 + 日珥（蓄势放大，命中后逐渐退去；二段再涨）
        const e2 = f.age < a.wind ? charge : clamp(1 - after, 0, 1);
        // 日轮放在 HUD 下沿以下（y≈176），避免整颗日蚀被 HUD 挡住；命中后日轮继续放大。
        const sunX = clamp(tx * 0.32 + VW * 0.5, 280, VW - 280), sunY = 176;
        const sr = (84 + 50 * e2) * (w.id === 'amaterasu' ? 1.18 : 1) * qs;
        const se = env * (1 + 0.25 * (postV(f.age, a)));
        c.globalCompositeOperation = 'lighter';
        const g = c.createRadialGradient(sunX, sunY, sr * 0.2, sunX, sunY, sr * 3.6);
        g.addColorStop(0, 'rgba(255,250,224,' + (0.92 * se).toFixed(3) + ')');
        g.addColorStop(0.22, 'rgba(255,226,122,' + (0.64 * se).toFixed(3) + ')');
        g.addColorStop(0.55, 'rgba(255,150,50,' + (0.28 * se).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(255,120,30,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, VW, H);
        fxSunRays(c, sunX, sunY, sr * 3.1, 28, '#fff3c0', 0.55 * env, this.clock * 0.5);
        fxSunRays(c, sunX, sunY, sr * 2.2, 16, '#ffe27a', 0.75 * env, -this.clock * 0.8);
        c.fillStyle = 'rgba(255,251,232,' + (0.95 * env).toFixed(3) + ')';
        c.beginPath();
        c.arc(sunX, sunY, sr * 0.72, 0, TAU);
        c.fill();
        if (w.id === 'amaterasu' || tier >= 4) {
          // 日蚀：黑盘遮日 + 金白火环
          c.globalCompositeOperation = 'source-over';
          c.fillStyle = 'rgba(14,8,18,' + (0.88 * env).toFixed(3) + ')';
          c.beginPath();
          c.arc(sunX, sunY, sr * 0.56, 0, TAU);
          c.fill();
          c.globalCompositeOperation = 'lighter';
          fxRingLocal(c, sunX, sunY, sr * 0.66, sr * 0.66, '#fffbe8', 4.5, 0.95 * env);
          fxRingLocal(c, sunX, sunY, sr * 0.86, sr * 0.86, '#ffe27a', 3, 0.8 * env);
          fxRingLocal(c, sunX, sunY, sr * 1.15, sr * 1.15, '#ffab39', 2, 0.6 * env);
        }
        for (let i = 0; i < 8; i++) {
          const aa = -2.7 + i * 0.34 + Math.sin(this.clock * 1.4 + i) * 0.1;
          const r0 = sr * 0.76, r1 = sr * (1.25 + 0.28 * Math.sin(this.clock * 2.2 + i * 1.7));
          fxLine(c, sunX + Math.cos(aa) * r0, sunY + Math.sin(aa) * r0 * 0.82, sunX + Math.cos(aa) * r1, sunY + Math.sin(aa) * r1 * 0.82, i % 2 ? '#ffe27a' : '#fffbe8', 3, 0.7 * env);
        }
      } else if (ust && ust.screen === 'blackhole') {
        // 蚀日·终焉：黑洞坍缩（目标处黑盘 + 金环 + 吸积 + 全屏压暗）
        const e = clamp((f.age - a.wind) / Math.max(0.06, a.live + 0.32), 0, 1);
        const br = (42 + 88 * easeOut(e)) * Math.pow(this.bodyK(foe || f), 0.5) * qs;
        const bx = clamp(tx, 160, VW - 160), by = clamp(ty, 140, H - 160);
        const g = c.createRadialGradient(bx, by, br * 0.8, bx, by, br * 4.2);
        g.addColorStop(0, 'rgba(255,224,138,' + (0.4 * env).toFixed(3) + ')');
        g.addColorStop(0.35, 'rgba(150,90,230,' + (0.24 * env).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(20,10,40,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, VW, H);
        c.globalCompositeOperation = 'source-over';
        c.fillStyle = 'rgba(4,2,9,' + (0.94 * env).toFixed(3) + ')';
        c.beginPath();
        c.arc(bx, by, br, 0, TAU);
        c.fill();
        c.globalCompositeOperation = 'lighter';
        fxRingLocal(c, bx, by, br * 1.26, br * 1.26 * 0.9, '#ffe08a', 4.5, 0.92 * env);
        fxRingLocal(c, bx, by, br * 1.62, br * 1.62 * 0.9, '#b58bff', 2.6, 0.75 * env);
        for (let i = 0; i < 16; i++) {
          const aa = i * 0.4 + this.clock * 1.2;
          fxLine(c, bx + Math.cos(aa) * br * 4.0, by + Math.sin(aa) * br * 4.0 * 0.76, bx + Math.cos(aa) * br * 1.5, by + Math.sin(aa) * br * 1.5 * 0.76, i % 2 ? '#ffe08a' : '#b58bff', 2, 0.55 * env);
        }
      } else if (ust && ust.screen === 'void') {
        // 蚀日·天罚：虚空裂口 + 紫金蚀环（目标上方）
        const e = clamp((f.age - a.wind) / Math.max(0.06, a.live + 0.34), 0, 1);
        const bx = clamp(tx, 160, VW - 160), by = clamp(ty - 40, 130, H - 170);
        fxGlow(c, bx, by, (110 + 70 * e) * qs, '#7a3bd6aa', 0.55 * env);
        c.globalCompositeOperation = 'source-over';
        c.fillStyle = 'rgba(10,5,20,' + (0.82 * env).toFixed(3) + ')';
        c.beginPath();
        c.ellipse(bx, by, (44 + 46 * easeOut(e)) * qs, (64 + 60 * easeOut(e)) * qs, 0.2, 0, TAU);
        c.fill();
        c.globalCompositeOperation = 'lighter';
        fxRingLocal(c, bx, by, (78 + 66 * e) * qs, (104 + 78 * e) * qs, '#ffe08a', 4, 0.85 * env);
        fxRingLocal(c, bx, by, (96 + 88 * e) * qs, (128 + 100 * e) * qs, '#b58bff', 2.6, 0.7 * env);
        for (let i = 0; i < 10; i++) {
          const aa = i * 0.63 + 0.2;
          fxLine(c, bx + Math.cos(aa) * 60 * qs, by + Math.sin(aa) * 80 * qs, bx + Math.cos(aa) * (220 + 60 * e) * qs, by + Math.sin(aa) * (260 + 70 * e) * qs, i % 2 ? '#ffe08a' : '#c9a3ff', 2.2, 0.55 * env);
        }
      } else if (tier >= 3) {
        // 后期奥义通用：目标处径向暗角 + 全屏放射速度线，让画面更「满」。
        c.globalCompositeOperation = 'lighter';
        const g = c.createRadialGradient(tx, ty, 20, tx, ty, 360 * qs);
        g.addColorStop(0, rgba(wc, 0.2 * env));
        g.addColorStop(0.55, rgba(wc, 0.08 * env));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, VW, H);
        for (let i = 0; i < 14; i++) {
          const aa = i * 0.45 + this.clock * 0.4;
          const r0 = 150 + (i % 3) * 40, r1 = r0 + 120 + (i % 4) * 30;
          fxLine(c, clamp(tx + Math.cos(aa) * r0, 0, VW), clamp(ty + Math.sin(aa) * r0 * 0.74, 0, H), clamp(tx + Math.cos(aa) * r1, 0, VW), clamp(ty + Math.sin(aa) * r1 * 0.74, 0, H), i % 2 ? '#ffffff' : wc, 2, 0.32 * env);
        }
      }
      c.restore();
    }
  }
  specialCut() {
    if (!this.finisher) return;
    const c = this.ctx,
      { x, y, id, dir, t, k: fk } = this.finisher;
    // v16：太刀一闪 → 银白极细延迟十字（更长、更细、更慢），另叠月环牙；其余保持红/蓝终结十字。
    const moon = !!this.finisher.moon;
    const colors = moon ? ['#cfe6ff55', '#eaf6ffb8', '#ffffff'] : id ? ['#ff351b50', '#ff933a98', '#fff6ca'] : ['#27bcff55', '#56f3ff9f', '#efffff'];
    // v15：终结十字斩随目标体型放大（3× Boss → 约 2.46×），交点落在胸口而非脚下。
    const sk = Math.pow(fk || 1, 0.82);
    // 太刀一闪的十字/月环按较柔和的体型系数放大（3× Boss 也能看清细线而非整屏过曝）。
    const msk = moon ? Math.pow(fk || 1, 0.42) : sk;
    c.save();
    c.translate(x, y);
    c.scale(dir, 1);
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const progress = moon ? (t - 0.05 - i * 0.075) / 0.44 : (t - i * 0.053) / 0.35;
      if (progress <= 0 || progress > 1) continue;
      c.save();
      c.rotate(moon ? [-0.11, 0.62, -0.74][i] : [-0.19, 0.42, -0.92][i]);
      const length = Math.min(1, 0.3 + progress * 5) * (i === 0 ? (moon ? 540 : 510) : moon ? 215 : 195) * msk;
      c.globalAlpha = (1 - progress) * (lowMotion ? 0.42 : 1);
      for (let j = 0; j < 3; j++) {
        const thickness = (moon ? [7.5, 2.8, 1.3] : [22, 7, 3])[j] * (1 - progress) * (0.72 + 0.28 * msk);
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
    if (moon) {
      // 延迟月环 + 月牙 + 放射细线（命中后 0.05~0.5s 展开）
      const q = clamp((t - 0.04) / 0.46, 0, 1);
      if (q > 0) {
        const e = easeOut(q);
        const fade = clamp(1.15 - q, 0, 1);
        fxRingLocal(c, 0, 0, 70 + 170 * e, (70 + 170 * e) * 0.82, '#ffffff', 3.2, 0.86 * fade);
        fxRingLocal(c, 0, 0, 108 + 230 * e, (108 + 230 * e) * 0.82, '#9fc4ff', 2, 0.7 * fade);
        fxCrescent(c, 0, 0, (100 + 92 * e) * msk, (96 + 88 * e) * msk, ['rgba(180,212,255,0.22)', 'rgba(220,238,255,0.8)', '#ffffff'], 15 * msk, 0.9 * fade, -0.06);
        for (let i = 0; i < 12; i++) {
          const aa = (i / 12) * TAU + 0.26;
          const r0 = (150 + 110 * e) * msk, r1 = r0 + (26 + (i % 3) * 18) * msk;
          fxLine(c, Math.cos(aa) * r0, Math.sin(aa) * r0 * 0.82, Math.cos(aa) * r1, Math.sin(aa) * r1 * 0.82, i % 2 ? '#ffffff' : '#bfe0ff', 2, 0.65 * fade);
        }
      }
      c.restore();
      return;
    }
    c.restore();
  }
  // ==========================================================================
  // ==========================================================================
  // v17：MOVE_STYLE 配方渲染（在 slash() 中替代 generic kind 分支；弧光几何/挥砍轨迹/收招全部按武器×招式）
  // ==========================================================================
  // （顶层函数 moveRecipeFx 见本文件下方，class Stage 之前）

  // ===== v17：终结步余韵（延迟 0.15–0.35s；按武器专属）=====
  drawMoveAfter(c) {
    if (!this.moveAfter || !this.moveAfter.length) return;
    const low = lowMotion;
    const N = (n) => (low ? Math.ceil(n * 0.45) : n);
    for (const m of this.moveAfter) {
      const q = clamp(m.t / m.life, 0, 1), e = easeOut(q), fade = clamp(1.15 - q, 0, 1);
      const kx = Math.pow(m.k || 1, 0.82);
      const x = m.x + 34 * (m.face || 1), ty = FLOOR - 62 * this.sy * (m.k || 1);
      c: {
        c.save();
        c.globalCompositeOperation = 'lighter';
        switch (m.weapon) {
          case 'katana':
            fxRingLocal(c, x, ty, (50 + 100 * e) * kx, (42 + 84 * e) * kx, '#ffffff', 2, 0.6 * fade);
            fxCrescent(c, x, ty, (68 + 44 * e) * kx, (58 + 38 * e) * kx, ['rgba(255,215,230,0.22)', 'rgba(255,240,246,0.7)', '#ffffff'], 12 * kx, 0.75 * fade, 0.4);
            for (let i = 0; i < N(9); i++) fxFeather(c, x + (i - 4) * 14 + Math.sin(i * 2.1) * 16, ty + Math.cos(i * 1.7) * 24 - 10, 11, i + q * 3, i % 2 ? '#ffd7e6' : '#ffffff', 0.8 * fade);
            break;
          case 'fan':
            fxRingLocal(c, x, ty, (34 + 90 * e) * kx, (30 + 74 * e) * kx, '#ffe6a8', 2.6, 0.75 * fade);
            for (let i = 0; i < N(10); i++) {
              const aa = i * 0.63 + q * 2.4;
              fxFeather(c, x + Math.cos(aa) * (40 + 70 * e) * kx, ty + Math.sin(aa) * (34 + 54 * e) * kx, 13, aa + 1.2, i % 2 ? '#ffe6a8' : '#fff6d8', 0.85 * fade);
            }
            break;
          case 'onimaru':
          case 'gokuen':
            fxRingLocal(c, x, FLOOR - 4, (60 + 150 * e) * kx, (16 + 40 * e) * kx, '#ff8a3a', 3.2, 0.82 * fade);
            fxRingLocal(c, x, FLOOR - 4, (36 + 90 * e) * kx, (10 + 24 * e) * kx, '#ffe9a0', 2, 0.68 * fade);
            for (let i = 0; i < N(6); i++) fxSpark(c, x + Math.sin(i * 2.1) * 46 * kx + (i - 3) * 12, FLOOR - 20 - ((i * 17 + q * 90) % 70), 5 + (i % 3) * 2, i % 2 ? '#ffb347' : '#ffe9a0');
            for (let i = 0; i < N(4); i++) fxPillar(c, x + (i - 1.5) * 34 * kx, FLOOR, clamp(e * 1.3 - i * 0.1, 0, 1), 12 * kx, (70 + (i % 2) * 26) * kx, m.weapon === 'gokuen' ? '#ff7a2a' : '#ff6a3a', '#ffe0a0', 0.55 * fade);
            break;
          case 'karasu':
            for (const [lw, cc, al] of [[2.6, '#ffffff', 0.9], [8, 'rgba(83,255,186,0.4)', 0.8]]) {
              c.save();
              c.globalAlpha = al * fade * (low ? 0.6 : 1);
              c.strokeStyle = cc;
              c.lineWidth = lw;
              c.lineCap = 'round';
              c.beginPath();
              c.moveTo(x - 62 * kx, ty - 54 * kx);
              c.lineTo(x + 62 * kx, ty + 54 * kx);
              c.moveTo(x - 62 * kx, ty + 54 * kx);
              c.lineTo(x + 62 * kx, ty - 54 * kx);
              c.stroke();
              c.restore();
            }
            for (let i = 0; i < N(10); i++) {
              const aa = i * 0.7 + q * 2.2;
              fxFeather(c, x + Math.cos(aa) * (40 + 86 * e) * kx, ty + Math.sin(aa) * (34 + 70 * e) * kx, 14, aa + 1.6, i % 2 ? '#0e1b14' : '#2a3a30', 0.86 * fade);
            }
            fxRingLocal(c, x, ty, (44 + 120 * e) * kx, (38 + 96 * e) * kx, '#53ffba', 2.4, 0.75 * fade);
            break;
          case 'shimotsuki':
            fxRingLocal(c, x, ty, (50 + 130 * e) * kx, (42 + 104 * e) * kx, '#bff6ff', 2.8, 0.82 * fade);
            fxRingLocal(c, x, ty, (80 + 190 * e) * kx, (66 + 150 * e) * kx, '#ffffff', 1.6, 0.6 * fade);
            fxMist(c, x, ty, (90 + 40 * e) * kx, '#9fefff88', 0.55 * fade);
            for (let i = 0; i < N(9); i++) {
              const aa = i * 0.65 + q * 2;
              fxDiamond(c, x + Math.cos(aa) * (50 + 90 * e) * kx, ty + Math.sin(aa) * (42 + 72 * e) * kx, 5 + (i % 3) * 2, i % 2 ? '#eaffff' : '#8feaff', aa + q * 2, 0.86 * fade);
            }
            break;
          case 'raikiri':
            fxRingLocal(c, x, ty, (50 + 130 * e) * kx, (42 + 104 * e) * kx, '#e8d4ff', 2.8, 0.82 * fade);
            for (let i = 0; i < N(3); i++) fxZig(c, x + (i - 1) * 60 * kx, 26, x + (i - 1) * 70 * kx + Math.sin(i * 2 + q * 6) * 18, ty + 20 * kx, i % 2 ? '#e8d4ff' : '#ffffff', 2.6, 14, i + 4, 6);
            fxGlow(c, x, ty, 90 * kx, '#e8d4ffaa', 0.55 * fade);
            break;
          case 'eclipse':
            fxRingLocal(c, x, ty, (44 + 120 * e) * kx, (38 + 98 * e) * kx, '#ffe08a', 2.8, 0.82 * fade);
            fxRingLocal(c, x, ty, (66 + 160 * e) * kx, (56 + 130 * e) * kx, '#b58bff', 1.8, 0.62 * fade);
            for (let i = 0; i < N(10); i++) {
              const aa = i * 0.6 + q * 2.4;
              fxDiamond(c, x + Math.cos(aa) * (46 + 100 * e) * kx, ty + Math.sin(aa) * (38 + 80 * e) * kx, 4, i % 2 ? '#ffe08a' : '#c9a3ff', aa + q * 2, 0.82 * fade);
            }
            break;
          case 'meiyaku':
            fxRingLocal(c, x, ty, (48 + 130 * e) * kx, (40 + 104 * e) * kx, '#b07cff', 3, 0.82 * fade);
            fxRingLocal(c, x, ty, (30 + 84 * e) * kx, (26 + 68 * e) * kx, '#ffb15c', 2, 0.68 * fade);
            fxMist(c, x, ty, (90 + 30 * e) * kx, '#6a3bb088', 0.5 * fade);
            for (let i = 0; i < N(6); i++) {
              const aa = i * 1.05 + q * 2.6;
              fxChain(c, x, ty, x + Math.cos(aa) * (66 + 60 * e) * kx, ty + Math.sin(aa) * (52 + 46 * e) * kx, i % 2 ? '#b07cff' : '#ffb15c', '#e9dcff', 0.72 * fade, 14, 7);
            }
            break;
          case 'eclipseTrue':
            fxRingLocal(c, x, ty, (50 + 140 * e) * kx, (42 + 112 * e) * kx, '#ffe08a', 3.4, 0.86 * fade);
            fxRingLocal(c, x, ty, (90 + 210 * e) * kx, (74 + 168 * e) * kx, '#b58bff', 2, 0.68 * fade);
            fxSunRays(c, x, ty, (70 + 40 * e) * kx, 16, '#ffe08a', 0.6 * fade, q * 2);
            fxCrescent(c, x, ty, (86 + 40 * e) * kx, (72 + 32 * e) * kx, ['rgba(40,24,70,0.5)', 'rgba(255,224,138,0.72)', '#fffbe8'], 20 * kx, 0.82 * fade, -0.3);
            for (let i = 0; i < N(10); i++) {
              const aa = i * 0.63 + q * 2;
              fxDiamond(c, x + Math.cos(aa) * (56 + 100 * e) * kx, ty + Math.sin(aa) * (46 + 80 * e) * kx, 4.4, i % 2 ? '#ffe08a' : '#fffbe8', aa + q * 2, 0.85 * fade);
            }
            break;
          case 'onibi':
            for (let i = 0; i < N(2); i++) {
              const yy = ty + (i ? 30 : -26) * kx;
              fxLine(c, x - 420 * kx * e, yy, x + 420 * kx * e, yy - (i ? 6 : -6), i ? '#7fffe0' : '#ffffff', i ? 3.6 : 2.2, 0.82 * fade);
            }
            fxBigStar(c, x, ty, (48 + 46 * e) * kx, '#7fffe0', '#ffffff', 0.86 * fade, q * 3);
            for (let i = 0; i < N(4); i++) fxPillar(c, x + (i - 1.5) * 40 * kx, FLOOR, clamp(e * 1.4 - i * 0.1, 0, 1), 13 * kx, (110 + i * 16) * kx, '#2bd6b8', '#d6fff8', 0.58 * fade);
            fxRingLocal(c, x, ty, (46 + 130 * e) * kx, (40 + 100 * e) * kx, '#7fffe0', 2.6, 0.78 * fade);
            break;
          case 'rekkigan':
            for (let i = 0; i < N(5); i++) fxSpike(c, x + (i - 2) * 50 * kx + 10, FLOOR, clamp(e * 2.2 - i * 0.12, 0, 1), (58 + (i % 2) * 28) * kx, (19 + (i % 2) * 6) * kx, '#8a6a4a', '#ffcf8a', 0.95 * fade);
            fxRingLocal(c, x, FLOOR - 4, (70 + 160 * e) * kx, (16 + 40 * e) * kx, '#ffcf8a', 3.4, 0.84 * fade);
            fxRingLocal(c, x, FLOOR - 4, (40 + 96 * e) * kx, (10 + 24 * e) * kx, '#fff0c8', 2, 0.68 * fade);
            for (let i = 0; i < N(8); i++) {
              const aa = i * 0.7 + 0.2;
              fxDiamond(c, x + Math.cos(aa) * (40 + 100 * e) * kx, FLOOR - 24 - Math.abs(Math.sin(aa)) * (56 + 66 * e) * kx, 5 + (i % 2) * 2, i % 2 ? '#c98b5a' : '#ffe0b0', aa + q * 2, 0.84 * fade);
            }
            break;
          case 'shimohane':
            for (let i = 0; i < N(7); i++) {
              const pp = clamp(e * 1.5 - (i % 3) * 0.12, 0, 1);
              fxArrowFall(c, x + ((i % 5) - 2) * 42 * kx + Math.sin(i * 1.9) * 12, 26 + (FLOOR - 22 - 26) * easeOut(pp), 1, 26 * kx, i % 2 ? '#bfe9ff' : '#ffffff', '#7fe6ff', 0.86 * fade);
            }
            fxRingLocal(c, x, ty, (50 + 140 * e) * kx, (42 + 110 * e) * kx, '#bfe9ff', 3, 0.84 * fade);
            fxMist(c, x, ty, 100 * kx, '#bfe9ff88', 0.45 * fade);
            break;
          case 'yofukuro':
            for (let i = 0; i < N(12); i++) {
              const aa = i * 0.64 + q * 3.2;
              fxFeather(c, x + Math.cos(aa) * (48 + 92 * e) * kx, ty + Math.sin(aa) * (40 + 76 * e) * kx - 6, 14, aa + 2, i % 2 ? '#ff8a98' : '#ffd0d8', 0.86 * fade);
            }
            fxRingLocal(c, x, ty, (44 + 130 * e) * kx, (38 + 104 * e) * kx, '#ff8a98', 2.8, 0.84 * fade);
            fxRingLocal(c, x, ty, (30 + 88 * e) * kx, (24 + 70 * e) * kx, '#ffd0d8', 2, 0.7 * fade);
            break;
          case 'suzaku':
            fxGearShape(c, x + 44 * kx, ty - 8, (44 + 14 * e) * kx, q * 9, '#e8b955', '#fff2c8', 0.84 * fade);
            fxRingLocal(c, x, ty, (46 + 130 * e) * kx, (40 + 104 * e) * kx, '#e8b955', 2.8, 0.82 * fade);
            for (let i = 0; i < N(6); i++) fxSpark(c, x + Math.sin(i * 2.2) * (70 + 40 * e) * kx, ty + Math.cos(i * 1.7) * (50 + 30 * e) * kx, 5 + (i % 2) * 2, i % 2 ? '#e8b955' : '#d8ffe8');
            break;
          case 'ryusei':
            fxRingLocal(c, x, ty, (50 + 140 * e) * kx, (42 + 112 * e) * kx, '#c39bff', 3, 0.84 * fade);
            fxRingLocal(c, x, FLOOR - 4, (64 + 170 * e) * kx, (14 + 42 * e) * kx, '#fff1c1', 2.8, 0.82 * fade);
            fxBigStar(c, x, ty, (42 + 40 * e) * kx, '#c39bff', '#ffffff', 0.84 * fade, q * 2);
            for (let i = 0; i < N(3); i++) {
              const pp = clamp(e * 1.4 - i * 0.16, 0, 1);
              if (pp > 0) fxMeteor(c, x + (i - 1) * 84 * kx, 40 + (FLOOR - 40) * easeOut(pp), pp, 16 * kx, '#c39bff', '#fff1c1', 0.86 * fade);
            }
            break;
          case 'kyuyu':
            for (let i = 0; i < 2; i++) {
              const pp = clamp(e * 2.2 - i * 0.3, 0, 1);
              if (pp <= 0) continue;
              const rr = 56 + 150 * easeOut(pp);
              fxRingLocal(c, x, FLOOR - 4, rr * kx, rr * 0.24 * kx, i ? '#ffffff' : '#6ff2c8', 3.2, 0.84 * fade);
              fxRingLocal(c, x, FLOOR - 4, rr * 0.6 * kx, rr * 0.16 * kx, '#d8fff8', 2, 0.68 * fade);
            }
            for (let i = 0; i < N(3); i++) fxPillar(c, x + (i - 1) * 62 * kx, FLOOR, clamp(e * 1.5 - i * 0.12, 0, 1), 17 * kx, (170 + i * 28) * kx, '#2bd6b8', '#d8fff8', 0.58 * fade);
            for (let i = 0; i < N(8); i++) {
              const aa = i * 0.64 + q * 2;
              fxDiamond(c, x + Math.cos(aa) * (40 + 110 * e) * kx, FLOOR - 20 - Math.abs(Math.sin(aa)) * (64 + 76 * e) * kx, 4 + (i % 2) * 2, i % 2 ? '#6ff2c8' : '#d8fff8', aa + q * 2, 0.82 * fade);
            }
            break;
          case 'amaterasu':
            fxGlow(c, x, ty, (120 + 110 * e) * kx, '#ffe27a99', 0.55 * fade);
            fxRingLocal(c, x, ty, (56 + 160 * e) * kx, (46 + 126 * e) * kx, '#fffbe8', 3.4, 0.86 * fade);
            fxRingLocal(c, x, ty, (90 + 240 * e) * kx, (72 + 190 * e) * kx, '#ffe27a', 2.4, 0.74 * fade);
            fxSunRays(c, x, ty, (80 + 60 * e) * kx, 20, '#fff6c8', 0.62 * fade, q * 2.4);
            for (let i = 0; i < N(10); i++) {
              const aa = i * 0.6 + q * 2;
              fxDiamond(c, x + Math.cos(aa) * (56 + 120 * e) * kx, ty + Math.sin(aa) * (46 + 96 * e) * kx, 4.6, i % 2 ? '#fffbe8' : '#ffe27a', aa + q * 2, 0.86 * fade);
            }
            break;
          default:
            fxRingLocal(c, x, ty, (44 + 100 * e) * kx, (38 + 84 * e) * kx, '#ffffff', 2, 0.6 * fade);
            break;
        }
        c.restore();
      }
    }
  }
  // ==========================================================================
  // v20：后段 Boss 气场 / 场景动效 / 落点余韵 / 入场名号（L10 铁牛·黑铁狱 / L15 阎罗·九幽鬼门 / L16 天照·高天原）
  // 纯视觉：不改判定/命中/站位/镜头/场景倍率/高清；lowMotion 减量（数量减半、无强闪/震屏/划变）。
  // ==========================================================================
  _gear(c, x, y, r, rot, alpha, col = '#ffb060') {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.strokeStyle = col;
    c.globalAlpha = alpha;
    c.lineWidth = Math.max(2.4, r * 0.07);
    c.beginPath();
    c.arc(0, 0, r * 0.84, 0, TAU);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, r * 0.32, 0, TAU);
    c.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      c.beginPath();
      c.moveTo(Math.cos(a) * r * 0.34, Math.sin(a) * r * 0.34);
      c.lineTo(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98);
      c.stroke();
      c.beginPath();
      c.arc(Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93, r * 0.11, 0, TAU);
      c.stroke();
    }
    c.restore();
  }
  _flame(c, x, y, h, w, alpha, c1 = '#ffb060', c2 = '#fff2b8') {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const g = c.createLinearGradient(0, y - h, 0, y);
    g.addColorStop(0, c1 + '00');
    g.addColorStop(0.55, c1 + 'aa');
    g.addColorStop(1, c2 + 'dd');
    c.fillStyle = g;
    c.globalAlpha = alpha;
    c.beginPath();
    c.moveTo(x - w, y);
    c.quadraticCurveTo(x - w * 0.92, y - h * 0.52, x + Math.sin(h * 0.33) * w * 0.22, y - h);
    c.quadraticCurveTo(x + w * 0.92, y - h * 0.52, x + w, y);
    c.closePath();
    c.fill();
    c.restore();
  }
  _swordGlyph(c, x, y, ang, len, alpha, col = '#ffe9a0') {
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round';
    c.strokeStyle = col;
    c.globalAlpha = alpha * 0.3;
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(-len * 0.5, 0);
    c.lineTo(len * 0.5, 0);
    c.stroke();
    c.globalAlpha = alpha;
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(-len * 0.46, 0);
    c.lineTo(len * 0.4, 0);
    c.stroke();
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-len * 0.14, -len * 0.17);
    c.lineTo(-len * 0.14, len * 0.17);
    c.stroke();
    c.fillStyle = '#fffbe8';
    c.beginPath();
    c.moveTo(len * 0.54, 0);
    c.lineTo(len * 0.36, -len * 0.11);
    c.lineTo(len * 0.36, len * 0.11);
    c.closePath();
    c.fill();
    c.restore();
  }
  _petal(c, x, y, s, rot, col, alpha) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.globalAlpha = alpha;
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(0, 0, s, s * 0.46, 0, 0, TAU);
    c.fill();
    c.restore();
  }
  _talisman(c, x, y, w, h, rot, alpha) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.globalAlpha = alpha;
    c.fillStyle = '#f2e8d2';
    c.fillRect(-w / 2, -h / 2, w, h);
    c.fillStyle = '#e8dcc0';
    c.fillRect(-w / 2, h / 2 - 3, w, 3);
    c.strokeStyle = '#b23a2e';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, -h * 0.34);
    c.lineTo(0, h * 0.16);
    c.moveTo(-w * 0.26, -h * 0.16);
    c.lineTo(w * 0.26, -h * 0.16);
    c.moveTo(-w * 0.2, h * 0.26);
    c.lineTo(w * 0.2, h * 0.26);
    c.stroke();
    c.restore();
  }
  _ghostFire(c, x, y, r, alpha, red = false, low = false) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    fxGlow(c, x, y, r * 2.6, red ? '#ff5a6e' : '#6ff2c8', alpha * 0.42);
    fxGlow(c, x, y - r * 0.2, r * 1.2, red ? '#ff8a98' : '#b8fff0', alpha * 0.7);
    c.globalAlpha = alpha;
    c.fillStyle = red ? '#ffd0d8' : '#eafff8';
    c.beginPath();
    c.moveTo(x, y - r * 1.15);
    c.quadraticCurveTo(x + r * 0.7, y - r * 0.3, x + r * 0.32, y + r * 0.34);
    c.quadraticCurveTo(x, y + r * 0.62, x - r * 0.32, y + r * 0.34);
    c.quadraticCurveTo(x - r * 0.7, y - r * 0.3, x, y - r * 1.15);
    c.fill();
    c.restore();
  }
  drawBossFx(c) {
    if (!this.bossFx || !this.bossFx.length) return;
    const low = lowMotion;
    for (const q of this.bossFx) {
      const t = q.t, v = clamp(t / q.life, 0, 1), e = easeOut(v), fade = clamp(1 - v, 0, 1);
      const k = q.k || 1, kx = Math.pow(k, 0.75);
      c.save();
      c.globalCompositeOperation = 'lighter';
      if (q.kind === 'molten') {
        // 熔渣裂纹：从落点放射的橙金裂缝 + 熔光 + 火星
        for (let i = 0; i < (low ? 3 : 7); i++) {
          const a = -0.2 - i * 0.34 + (i % 2 ? 0.1 : 0), len = (46 + (i % 3) * 34 + 40 * e) * kx;
          const x0 = q.x, y0 = FLOOR - 3, x1 = q.x + Math.cos(a) * len * (q.dir || 1), y1 = FLOOR - 3 + Math.sin(a) * len * 0.34;
          fxLine(c, x0, y0, x1, y1, '#ff7a2a', (6.4 - i * 0.4) * kx, 0.5 * fade);
          fxLine(c, x0, y0, x1, y1, '#ffe9b0', 2.2 * kx, 0.85 * fade);
        }
        fxGlow(c, q.x, FLOOR - 8, (66 + 70 * e) * kx, '#ff9a3a', 0.5 * fade);
        for (let i = 0; i < (low ? 4 : 11); i++) {
          const a = i * 1.9 + 0.4, rr = 20 + 76 * e + (i % 3) * 18;
          c.globalAlpha = 0.85 * fade;
          c.fillStyle = i % 2 ? '#ffb060' : '#fff2b8';
          c.fillRect(q.x + Math.cos(a) * rr * kx, FLOOR - 12 - Math.abs(Math.sin(a)) * (30 + 74 * e) * kx, 3 + (i % 2), 3 + (i % 2));
        }
      } else if (q.kind === 'ghost') {
        // 青焰裂纹 + 鬼火 + 青绿环
        for (let i = 0; i < (low ? 2 : 5); i++) {
          const xx = q.x + (i - 2) * 26 * kx;
          this._flame(c, xx, FLOOR - 2, (58 + (i % 2) * 26 + 44 * e) * kx, (13 + (i % 2) * 5) * kx, 0.72 * fade, i % 3 === 2 ? '#ff5a6e' : '#3ff2c0', '#d8fff8');
        }
        for (let i = 0; i < (low ? 3 : 7); i++) {
          const a = i * 1.9 + 0.4, rr = 22 + 78 * e + (i % 3) * 18;
          c.globalAlpha = 0.85 * fade;
          c.fillStyle = i % 2 ? '#7fffe0' : '#eafff8';
          c.fillRect(q.x + Math.cos(a) * rr * kx, FLOOR - 14 - Math.abs(Math.sin(a)) * (34 + 58 * e) * kx, 3 + (i % 2), 3 + (i % 2));
        }
        fxRingLocal(c, q.x, FLOOR - 4, (46 + 110 * e) * kx, (12 + 30 * e) * kx, '#6ff2c8', 3, 0.72 * fade);
        fxGlow(c, q.x, FLOOR - 20, (60 + 58 * e) * kx, '#4fe0b8', 0.42 * fade);
      } else {
        // 金焰日纹：金白环 + 放射光 + 金烬
        fxGlow(c, q.x, FLOOR - 26, (84 + 96 * e) * kx, '#ffd166', 0.46 * fade);
        fxRingLocal(c, q.x, FLOOR - 5, (56 + 176 * e) * kx, (14 + 40 * e) * kx, '#ffe08a', 3.6, 0.82 * fade);
        fxRingLocal(c, q.x, FLOOR - 5, (34 + 96 * e) * kx, (9 + 22 * e) * kx, '#fffbe8', 2.2, 0.7 * fade);
        fxSunRays(c, q.x, FLOOR - 44 * kx, (64 + 58 * e) * kx, low ? 8 : 16, '#fff6c8', 0.52 * fade, t * 1.8);
        for (let i = 0; i < (low ? 5 : 12); i++) {
          const a = -2.9 + i * 0.42, rr = (40 + 120 * e + (i % 3) * 20) * kx;
          fxSpark(c, q.x + Math.cos(a) * rr, FLOOR - 30 - Math.abs(Math.sin(a)) * (110 * e + 20) * kx, 5 + (i % 2) * 2, i % 2 ? '#ffe08a' : '#fffbe8');
        }
      }
      c.restore();
    }
  }
  // v26：落败演出（纯世界空间视觉）。body 的姿势/位移由 actor 叠加；这里画专属的闪电、星图、日轮、环和粒子。
  drawBossDefeat(c) {
    const D = this.defeat;
    if (!D) return;
    const style = D.style;
    const t = D.t;
    const bx = D.bx;
    const H = D.H;
    const k = D.k;
    const low = lowMotion;

    // —— 三种专属叠层：雷鸦雷暴 / 星陨星图 / 天照日轮 ——
    if (style.overlay === 'storm') {
      for (let i = 0; i < 3; i++) {
        const age = t - (0.06 + i * 0.17);
        if (age < 0 || age > 0.22) continue;
        const fade = 1 - age / 0.22;
        const x1 = bx + (i - 1) * H * 0.32 + Math.sin((i + 1) * 7.1) * H * 0.08;
        const x2 = bx + (i - 1) * H * 0.28 + (i % 2 ? 1 : -1) * H * 0.14;
        c.save();
        c.globalAlpha = fade;
        fxZig(c, x1, FLOOR - H * 1.62, x2, FLOOR - 3, '#c8b6ff', 3.2, H * 0.11, 3 + i, 7);
        c.restore();
        fxGlow(c, x2, FLOOR - 6, H * 0.17, '#9a7cff', 0.55 * fade);
      }
    } else if (style.overlay === 'stars') {
      const pts = [
        [-0.58, 1.12],
        [-0.22, 1.42],
        [0.15, 1.24],
        [0.52, 1.42],
        [0.37, 0.98],
        [-0.36, 0.92],
      ];
      const fade = Math.max(0, 1 - t / 1.72);
      if (t > 0.28) {
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          fxLine(c, bx + a[0] * H, FLOOR - a[1] * H, bx + b[0] * H, FLOOR - b[1] * H, '#c39bff', 1.2, 0.42 * fade);
        }
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          c.save();
          c.globalAlpha = (0.55 + 0.35 * Math.sin(t * 5.2 + i)) * fade;
          fxSpark(c, bx + p[0] * H, FLOOR - p[1] * H, 3 + (i % 2) * 2, i % 2 ? '#fff6d6' : '#c39bff');
          c.restore();
        }
      }
    } else if (style.overlay === 'sun') {
      const fade = Math.max(0.2, 1 - t / 1.8);
      fxGlow(c, bx, FLOOR - H * 0.68, H * 0.38, '#ffd76a', (low ? 0.06 : 0.1) + 0.12 * fade);
      fxSunRays(c, bx, FLOOR - H * 0.68, H * 0.53, low ? 10 : 22, '#ffe08a', (low ? 0.24 : 0.46) * fade, t * 0.34);
    }

    // —— 扩散环 ——
    for (const q of style.pulses || []) {
      const age = t - q.t;
      if (age < 0 || age > q.life) continue;
      const u = age / q.life;
      const e = 1 - (1 - u) * (1 - u);
      const rr = (q.r0 + (q.r1 - q.r0) * e) * Math.pow(k, 0.8);
      const y = FLOOR - (q.y == null ? 0.35 : q.y) * H;
      fxRingLocal(c, bx, y, rr, rr * (q.flat == null ? 0.34 : q.flat), q.color, q.width || 4, Math.max(0, 1 - u) * 0.86);
    }

    // —— 粒子：固定种子，同一关每次重试都保持一致 ——
    for (let i = 0; i < D.parts.length; i++) {
      const q = D.parts[i];
      const age = t - q.delay;
      if (age < 0 || age > q.life) continue;
      if (low && i % 3 === 1) continue;
      const u = age / q.life;
      const x = q.x + q.vx * age;
      const y = q.y + q.vy * age + 0.5 * q.g * age * age;
      if (y > FLOOR + 42) continue;
      const a = Math.min(1, age * 9) * (1 - Math.pow(u, 2.7));
      if (a <= 0.015) continue;
      const rot = q.rot + q.vr * age;
      const s = q.size;
      c.save();
      c.globalAlpha = a;
      switch (q.kind) {
        case 'ember':
          fxGlow(c, x, y, s * 3.2, q.color, a * 0.3);
          fxSpark(c, x, y, s, q.color);
          break;
        case 'spark':
          fxSpark(c, x, y, s, q.color);
          break;
        case 'snow':
          fxSpark(c, x, y, s * 0.95, q.color);
          c.fillStyle = '#ffffff';
          c.fillRect(x - s * 0.24, y - s * 0.24, s * 0.48, s * 0.48);
          break;
        case 'ice':
          fxDiamond(c, x, y, s * 0.9, q.color, rot, a);
          fxLine(c, x - s * 0.35, y - s * 0.1, x + s * 0.35, y + s * 0.1, '#ffffff', Math.max(1, s * 0.2), a * 0.34);
          break;
        case 'bolt':
          c.globalCompositeOperation = 'lighter';
          fxZig(c, x, y - s * 3.6, x + s * 1.6, y + s * 4.4, q.color, Math.max(1.2, s * 0.36), s * 1.4, q.seed, 4);
          break;
        case 'feather':
        case 'bloodfeather':
          fxFeather(c, x, y, s * 2.5, rot, q.color, a);
          break;
        case 'petal':
          this._petal(c, x, y, s * 1.45, rot, q.color, a);
          break;
        case 'sunpetal':
          fxGlow(c, x, y, s * 2.2, q.color, a * 0.22);
          this._petal(c, x, y, s * 1.55, rot, q.color, a);
          break;
        case 'page': {
          const w = s * 3.2,
            h = s * 2.2;
          c.translate(x, y);
          c.rotate(rot);
          c.scale(1, 0.58 + 0.42 * Math.abs(Math.cos(age * 8 + q.phase)));
          c.fillStyle = q.color;
          c.fillRect(-w / 2, -h / 2, w, h);
          c.strokeStyle = 'rgba(88,65,38,0.62)';
          c.lineWidth = Math.max(1, s * 0.16);
          c.beginPath();
          c.moveTo(-w * 0.33, -h * 0.18);
          c.lineTo(w * 0.33, -h * 0.18);
          c.moveTo(-w * 0.33, h * 0.1);
          c.lineTo(w * 0.27, h * 0.1);
          c.stroke();
          break;
        }
        case 'mirror':
          fxDiamond(c, x, y, s * 0.95, q.color, rot, a);
          fxDiamond(c, x, y, s * 0.52, '#ffffff', rot + 0.45, a * 0.68);
          break;
        case 'lantern':
          fxGlow(c, x, y, s * 4.2, q.color, a * 0.5);
          c.translate(x, y);
          c.rotate(rot * 0.3);
          c.fillStyle = q.color;
          c.beginPath();
          c.ellipse(0, 0, s * 0.9, s * 1.35, 0, 0, TAU);
          c.fill();
          c.fillStyle = '#f9fff2';
          c.fillRect(-s * 0.35, -s * 0.55, s * 0.7, s * 1.1);
          break;
        case 'ore':
          fxDiamond(c, x, y, s * 0.86, q.color, rot, a);
          if (s > 5.5) fxSpark(c, x, y, s * 0.34, '#fff0b0');
          break;
        case 'molten':
          fxGlow(c, x, y, s * 3.4, '#ff8a3a', a * 0.28);
          fxDiamond(c, x, y, s * 0.8, q.color, rot, a);
          fxSpark(c, x, y, s * 0.3, '#fff0b0');
          break;
        case 'paint':
          fxLine(c, x - Math.cos(rot) * s * 2.2, y - Math.sin(rot) * s * 1.2, x + Math.cos(rot) * s * 2.2, y + Math.sin(rot) * s * 1.2, q.color, Math.max(1.2, s * 0.4), a * 0.8);
          break;
        case 'chain':
          c.translate(x, y);
          c.rotate(rot);
          c.strokeStyle = q.color;
          c.lineWidth = Math.max(1.2, s * 0.28);
          for (let j = -1; j <= 1; j += 2) {
            c.beginPath();
            c.ellipse(j * s * 0.45, 0, s * 0.65, s * 0.38, 0, 0, TAU);
            c.stroke();
          }
          break;
        case 'gear':
          fxGearShape(c, x, y, s * 1.4, rot, q.color, '#ffe6a8', a);
          break;
        case 'star':
          fxBigStar(c, x, y, s * 1.7, q.color, '#ffffff', a, rot);
          break;
        case 'ghost':
          fxGlow(c, x, y, s * 4, q.color, a * 0.34);
          this._ghostFire(c, x, y, s * 1.4, a, false, low);
          break;
        default:
          fxSpark(c, x, y, s, q.color);
      }
      c.restore();
    }
  }
  bossAmbience(c, front) {
    const id = this.id;
    const tier = id === 9 ? 'L10' : id === 14 ? 'L15' : id === 15 ? 'L16' : null;
    const d = this._d;
    const foe = d && d.units ? d.units[1] : null;
    const t = this.clock;
    const ph = this.bossPhase || 0;
    const low = lowMotion;
    const N = (n) => (low ? Math.ceil(n * 0.45) : n);
    // L11–L14 轻量：Boss 脚下淡色气场环（非必需，低动态保留弱化）
    if (!tier) {
      if (!foe) return;
      const bk = this.bodyK(foe);
      const bx = foe.x;
      const bh = 124 * bk;
      const hue = (this.level && this.level.hue) || '#ffe08a';
      const amp = 1 + 0.35 * ph;
      if (!front && id >= 10 && id <= 13) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        const rr = (64 + 6 * Math.sin(t * 2.1)) * Math.pow(bk, 0.6);
        c.strokeStyle = hue;
        c.globalAlpha = (0.2 + 0.07 * Math.sin(t * 2.4) + 0.06 * ph) * (low ? 0.7 : 1);
        c.lineWidth = 3;
        c.beginPath();
        c.ellipse(bx, FLOOR - 3, rr, rr * 0.27, 0, 0, TAU);
        c.stroke();
        fxGlow(c, bx, FLOOR - 70 * Math.pow(bk, 0.6), 90 * Math.pow(bk, 0.5), hue, 0.12 + 0.04 * ph);
        c.restore();
      }
      // v26：L9 鬼灯 / L11–L14 的常驻细节与动态。招式不变，只是把后期的“静立等招”变成有东西在呼吸。
      if (id === 8) {
        if (!front) {
          c.save();
          c.globalCompositeOperation = 'lighter';
          const L = N(3);
          for (let i = 0; i < L; i++) {
            const lx = bx + (i - (L - 1) / 2) * bh * 0.27 + Math.sin(t * 0.7 + i * 2.1) * bh * 0.04;
            const ly = FLOOR - bh * (0.48 + 0.13 * i) + Math.cos(t * 1.05 + i * 1.7) * bh * 0.06;
            fxGlow(c, lx, ly, bh * 0.095, '#6ae0d4', (0.34 + 0.09 * Math.sin(t * 2.1 + i)) * amp * (low ? 0.7 : 1));
            c.save();
            c.globalAlpha = (0.78 + 0.12 * Math.sin(t * 2 + i)) * (low ? 0.7 : 1);
            c.fillStyle = '#eafff8';
            c.beginPath();
            c.ellipse(lx, ly, bh * 0.017, bh * 0.033, 0, 0, TAU);
            c.fill();
            c.fillStyle = '#1e6e70';
            c.fillRect(lx - bh * 0.019, ly - bh * 0.04, bh * 0.038, bh * 0.008);
            c.restore();
          }
          for (let i = 0; i < N(3); i++) this._ghostFire(c, bx + (i - 1) * bh * 0.36, FLOOR - 2, bh * 0.14, (0.25 + 0.13 * Math.sin(t * 2.2 + i)) * amp, false, low);
          c.restore();
          fxMist(c, bx, FLOOR - 3, bh * 0.68, '#1e6e70', (0.065 + 0.025 * Math.sin(t * 1.4)) * (low ? 0.7 : 1));
        }
        if (front) {
          for (let i = 0; i < N(5); i++) {
            const u = (t * 0.075 + i * 0.2) % 1;
            this._petal(c, bx + Math.sin(t * 0.45 + i * 2.3) * bh * 0.52, FLOOR - u * bh * 1.1, bh * 0.017, t * 0.4 + i * 1.3, i % 2 ? '#a8f4e8' : '#eafff8', (1 - u) * 0.38 * (low ? 0.6 : 1));
          }
        }
        return;
      }
      if (id === 10) {
        if (!front) {
          c.save();
          c.globalCompositeOperation = 'lighter';
          fxGlow(c, bx, FLOOR - bh * 0.62, bh * 0.5, '#8ecfff', (0.06 + 0.028 * Math.sin(t * 1.6)) * amp * (low ? 0.7 : 1));
          fxRingLocal(c, bx, FLOOR - bh * 0.62, bh * 0.43, bh * 0.24, '#bfe9ff', 2, (0.14 + 0.045 * Math.sin(t * 1.8)) * (low ? 0.7 : 1));
          fxRingLocal(c, bx, FLOOR - bh * 0.62, bh * 0.31, bh * 0.17, '#ffffff', 1.2, 0.09 * (low ? 0.7 : 1));
          for (let i = 0; i < N(4); i++) {
            const a = t * 0.18 + i * 1.57;
            fxDiamond(c, bx + Math.cos(a) * bh * 0.47, FLOOR - bh * 0.63 + Math.sin(a * 0.7) * bh * 0.11, bh * 0.021, '#bfe9ff', a * 0.6, 0.22 + 0.06 * Math.sin(t * 2 + i));
          }
          c.restore();
          fxMist(c, bx, FLOOR - 5, bh * 0.58, '#4a9ad8', (0.07 + 0.025 * Math.sin(t * 1.5)) * (low ? 0.7 : 1));
        }
        if (front) {
          for (let i = 0; i < N(8); i++) {
            const u = (t * 0.085 + i * 0.137) % 1;
            const sx = bx + Math.sin(t * 0.3 + i * 1.9) * bh * 0.58;
            const sy = FLOOR - u * bh * 1.15;
            fxSpark(c, sx, sy, 1.4 + (i % 3) * 0.7, i % 2 ? '#eaf8ff' : '#bfe9ff');
          }
          for (let i = 0; i < N(2); i++) {
            fxFeather(c, bx + (i ? bh * 0.34 : -bh * 0.3), FLOOR - bh * (0.6 + i * 0.16), bh * 0.065, -0.35 + i * 0.7, i ? '#9fc7ff' : '#d8e8ff', 0.3);
          }
        }
        return;
      }
      if (id === 11) {
        if (!front) {
          c.save();
          c.globalCompositeOperation = 'lighter';
          const pulse = 0.5 + 0.5 * Math.sin(t * 1.5);
          fxGlow(c, bx, FLOOR - bh * 0.7, bh * 0.5, '#a01414', (0.075 + 0.03 * pulse + 0.025 * ph) * (low ? 0.7 : 1));
          fxRingLocal(c, bx, FLOOR - bh * 0.7, bh * 0.37, bh * 0.37, '#ff5a5a', 2, (0.14 + 0.05 * pulse) * (low ? 0.7 : 1));
          fxRingLocal(c, bx, FLOOR - bh * 0.7, bh * 0.46, bh * 0.46, '#f2c84a', 1.2, 0.07 + 0.02 * pulse);
          c.restore();
          fxMist(c, bx, FLOOR - 5, bh * 0.58, '#5a0a0c', 0.11 * (low ? 0.7 : 1));
        }
        if (front) {
          for (let i = 0; i < N(8); i++) {
            const u = (t * 0.13 + i * 0.17) % 1;
            fxFeather(c, bx + Math.sin(t * 0.32 + i * 1.7) * bh * 0.5 + (u - 0.5) * bh * 0.2, FLOOR - u * bh * 1.1, bh * 0.043, t * 0.6 + i, i % 3 === 0 ? '#ffd070' : i % 3 === 1 ? '#a01414' : '#ff4a4a', (1 - u) * 0.42 * (low ? 0.6 : 1));
          }
          for (let i = 0; i < N(4); i++) fxSpark(c, bx + Math.sin(t * 0.8 + i * 2.2) * bh * 0.44, FLOOR - bh * (0.35 + 0.14 * i) + Math.sin(t * 1.7 + i) * bh * 0.05, 2 + (i % 2), '#ffd070');
        }
        return;
      }
      if (id === 12) {
        if (!front) {
          c.save();
          c.globalCompositeOperation = 'lighter';
          fxGearShape(c, bx - bh * 0.36, FLOOR - bh * 0.64, bh * 0.16, t * 0.28, '#d8b46a', '#5e3a1a', 0.15 + 0.04 * ph);
          fxGearShape(c, bx + bh * 0.35, FLOOR - bh * 0.82, bh * 0.115, -t * 0.36, '#e8b955', '#3a2a16', 0.12 + 0.03 * ph);
          c.restore();
          for (let i = 0; i < N(5); i++) {
            const u = (t * 0.05 + i * 0.2) % 1;
            const px = bx + Math.sin(t * 0.35 + i * 1.8) * bh * 0.38 + (u - 0.5) * bh * 0.18;
            const py = FLOOR - bh * (0.64 + 0.09 * i) + Math.sin(t * 0.9 + i) * bh * 0.05;
            c.save();
            c.translate(px, py);
            c.rotate(Math.sin(t * 0.7 + i) * 0.22);
            c.globalAlpha = 0.5 * (low ? 0.6 : 1);
            c.fillStyle = '#f2e8d2';
            c.fillRect(-3, -6, 6, 12);
            c.fillStyle = '#b23a2e';
            c.fillRect(-1, -4, 2, 6);
            c.restore();
          }
        }
        if (front) {
          for (let i = 0; i < N(5); i++) fxSpark(c, bx + Math.sin(t * 0.7 + i * 2) * bh * 0.42, FLOOR - bh * (0.3 + 0.15 * i) + Math.sin(t * 1.5 + i) * bh * 0.07, 1.8 + (i % 2), '#ffe0a0');
        }
        return;
      }
      if (id === 13) {
        if (!front) {
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.lineWidth = 2;
          c.strokeStyle = '#c39bff';
          c.globalAlpha = (0.13 + 0.04 * Math.sin(t * 1.4)) * (low ? 0.7 : 1);
          c.beginPath();
          c.ellipse(bx, FLOOR - bh * 0.63, bh * 0.44, bh * 0.17, t * 0.06, 0, TAU);
          c.stroke();
          c.strokeStyle = '#ffe6a8';
          c.globalAlpha = 0.1 * (low ? 0.7 : 1);
          c.beginPath();
          c.ellipse(bx, FLOOR - bh * 0.63, bh * 0.35, bh * 0.125, -t * 0.09, 0, TAU);
          c.stroke();
          for (let i = 0; i < N(8); i++) {
            const a = i * 0.79 + t * 0.12;
            const rad = bh * (i % 2 ? 0.7 : 0.55);
            fxSpark(c, bx + Math.cos(a) * rad, FLOOR - bh * 0.68 + Math.sin(a * 1.3) * bh * 0.24, 1.3 + (i % 2), i % 3 === 0 ? '#ffe6a8' : '#c39bff');
          }
          c.restore();
        }
        if (front) {
          for (let i = 0; i < N(4); i++) {
            const u = (t * 0.08 + i * 0.23) % 1;
            fxSpark(c, bx + Math.sin(t * 0.4 + i * 2) * bh * 0.46, FLOOR - u * bh * 1.05, 1.5 + (i % 2), i % 2 ? '#fff7dc' : '#c39bff');
          }
        }
        return;
      }
      return;
    }
    const x0 = this.camX - 30, x1 = this.camX + VIEW_W + 30, span = x1 - x0;
    const bk = foe ? this.bodyK(foe) : 1;
    const bx = foe ? foe.x : 788;
    const bh = 124 * bk;
    const amp = 1 + 0.35 * ph;

    // ================= L10 铁牛 · 黑铁狱 =================
    if (tier === 'L10') {
      if (!front) {
        // 炉口脉动（熔炉中心 ≈ 世界 (575, 410)）
        const pulse = 0.55 + 0.45 * Math.sin(t * 2.1);
        const core = 0.5 + 0.5 * Math.sin(t * 3.3 + 0.6);
        fxGlow(c, 575, 412, (156 + 16 * pulse) * (1 + 0.12 * ph), '#ff9a3a', (0.15 + 0.09 * pulse + 0.07 * ph) * (low ? 0.75 : 1));
        fxGlow(c, 575, 438, (86 + 10 * core) * (1 + 0.1 * ph), '#ffe27a', (0.17 + 0.09 * core + 0.07 * ph) * (low ? 0.75 : 1));
        // 熔炉竖井热浪
        const gb = c.createLinearGradient(0, 250, 0, 500);
        gb.addColorStop(0, 'rgba(255,214,130,0)');
        gb.addColorStop(0.6, 'rgba(255,190,90,' + (0.1 + 0.06 * pulse + 0.05 * ph).toFixed(3) + ')');
        gb.addColorStop(1, 'rgba(255,150,60,0)');
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = gb;
        c.fillRect(540, 250, 72, 250);
        c.restore();
        // 转动齿轮（与场景图左/右齿轮组对齐，叠旋转辐条+辉光）
        const rotA = t * 0.32, rotB = -t * 0.26;
        const ga = (0.15 + 0.07 * ph) * (low ? 0.7 : 1);
        c.save();
        c.globalCompositeOperation = 'lighter';
        this._gear(c, 70, 309, 70, low ? 0.4 : rotA, ga, '#ffb060');
        this._gear(c, 208, 400, 38, low ? 0.9 : -t * 0.48, ga * 0.9, '#ffcf8a');
        this._gear(c, 1029, 330, 74, low ? 0.3 : rotB, ga, '#ffb060');
        this._gear(c, 949, 393, 36, low ? 1.1 : t * 0.42, ga * 0.9, '#ffcf8a');
        // 牛首熔眼（新舞台顶部牛首浮雕 (558,160)/(588,160)）
        const eye = 0.5 + 0.5 * Math.sin(t * 2.8);
        fxGlow(c, 558, 160, 22, '#ff5a2a', (0.4 + 0.32 * eye) * amp * (low ? 0.7 : 1));
        fxGlow(c, 588, 160, 22, '#ff5a2a', (0.4 + 0.32 * eye) * amp * (low ? 0.7 : 1));
        c.fillStyle = 'rgba(255,224,150,' + (0.55 + 0.4 * eye).toFixed(3) + ')';
        c.fillRect(554, 157, 7, 6);
        c.fillRect(584, 157, 7, 6);
        // 地面熔光带 + 熔流/地面法阵
        const fl = 0.5 + 0.5 * Math.sin(t * 1.7 + 1);
        const gf = c.createLinearGradient(0, FLOOR - 46, 0, FLOOR + 16);
        gf.addColorStop(0, 'rgba(255,150,60,0)');
        gf.addColorStop(0.72, 'rgba(255,150,60,' + (0.09 + 0.07 * fl + 0.06 * ph).toFixed(3) + ')');
        gf.addColorStop(1, 'rgba(255,190,90,0.02)');
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = gf;
        c.fillRect(x0, FLOOR - 46, span, 76);
        c.save();
        c.translate(573, 596);
        c.scale(1, 0.34);
        fxGlow(c, 0, 0, 150, '#ff9a3a', (0.18 + 0.1 * fl + 0.08 * ph) * (low ? 0.7 : 1));
        c.restore();
        c.save();
        c.translate(140, FLOOR - 4);
        c.scale(1.6, 0.32);
        fxGlow(c, 0, 0, 96, '#ff8a3a', (0.22 + 0.12 * fl + 0.08 * ph) * (low ? 0.7 : 1));
        c.restore();
        c.save();
        c.translate(1010, FLOOR - 4);
        c.scale(1.6, 0.32);
        fxGlow(c, 0, 0, 96, '#ff8a3a', (0.22 + 0.12 * fl + 0.08 * ph) * (low ? 0.7 : 1));
        c.restore();
        c.restore();
        c.restore();
        // 悬挂铁链轻摆（场景左右上角）
        c.save();
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 2; i++) {
          const cx = i ? 1070 : 54, sway = Math.sin(t * 0.85 + i * 1.7) * 7;
          fxChain(c, cx, -8, cx + sway, 150 + i * 16, '#3a2418', '#ffb060', 0.46, 10, i ? 9 : 8);
        }
        c.restore();
        // 火星上升
        c.save();
        c.globalCompositeOperation = 'lighter';
        const cols = ['#ffb060', '#ffe27a', '#ff7a3a', '#fff2b8'];
        for (let i = 0; i < N(30 + ph * 12); i++) {
          const a = i * 2.39 + 0.7;
          const ex = x0 + ((((i * 137.5 + Math.sin(t * 0.6 + a) * 26 - x0) % span) + span) % span);
          const ey = FLOOR + 24 - ((t * (24 + (i % 5) * 11) + i * 67) % (FLOOR + 44));
          const tw = 0.45 + 0.4 * Math.abs(Math.sin(t * 3.1 + i));
          c.globalAlpha = tw * (0.85 + 0.15 * ph);
          c.fillStyle = cols[i % 4];
          const s = 2 + (i % 3) * 0.9;
          c.fillRect(ex, ey, s, s);
          if (i % 6 === 0) fxGlow(c, ex + 1, ey + 1, 12, i % 12 ? '#ffb060' : '#ffe27a', 0.42 * tw);
        }
        c.globalAlpha = 1;
        // 热浪纹（贴地）
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = '#ffd9a0';
        c.lineWidth = 1.4;
        for (let i = 0; i < (low ? 2 : 5); i++) {
          const yy = FLOOR - 10 - i * 9, off = Math.sin(t * 1.6 + i * 1.3) * 30;
          c.globalAlpha = 0.07 + 0.03 * Math.sin(t * 2.2 + i);
          c.beginPath();
          for (let xx = x0; xx <= x1; xx += 40) {
            const y2 = yy + Math.sin(xx * 0.02 + t * 2.2 + i) * 4 + off * 0.06;
            if (xx === x0) c.moveTo(xx, y2);
            else c.lineTo(xx, y2);
          }
          c.stroke();
        }
        c.restore();
        c.restore();
        // Boss 气场：熔火环 + 胸口熔光 + 周身火星
        if (foe) {
          const rr = (88 + 10 * Math.sin(t * 2.4)) * Math.pow(bk, 0.62);
          c.save();
          c.globalCompositeOperation = 'lighter';
          for (let k = 0; k < 3; k++) {
            c.strokeStyle = k ? '#ffe27a' : '#ff8a3a';
            c.globalAlpha = (k ? 0.24 : 0.34) * (1 + 0.4 * ph) * (low ? 0.75 : 1);
            c.lineWidth = k ? 2.2 : 4;
            c.beginPath();
            c.ellipse(bx, FLOOR - 2, rr * (1 + k * 0.17), rr * 0.27 * (1 + k * 0.17), 0, 0, TAU);
            c.stroke();
          }
          for (let i = 0; i < (low ? 4 : 8); i++) {
            const a = t * 0.9 + (i / 8) * TAU;
            c.globalAlpha = 0.42 * (1 + 0.35 * ph);
            c.fillStyle = i % 2 ? '#ffe27a' : '#ff9a3a';
            c.fillRect(bx + Math.cos(a) * rr * 1.06 - 3, FLOOR - 2 + Math.sin(a) * rr * 0.27 - 2, 6, 4);
          }
          fxGlow(c, bx, FLOOR - bh * 0.56, (36 + 10 * Math.sin(t * 3.2) + 18 * ph) * Math.pow(bk, 0.5), '#ff7a2a', (0.32 + 0.13 * Math.sin(t * 2.4) + 0.16 * ph) * (low ? 0.75 : 1));
          for (let i = 0; i < N(14 + ph * 6); i++) {
            const a = t * (0.6 + (i % 3) * 0.25) + i * 1.7;
            const yy = FLOOR - ((t * (34 + (i % 4) * 14) + i * 41) % (bh * 0.95));
            c.globalAlpha = (0.3 + 0.4 * Math.abs(Math.sin(t * 2 + i))) * (low ? 0.8 : 1);
            c.fillStyle = i % 2 ? '#ffb060' : '#ffe9b0';
            c.fillRect(bx + Math.cos(a) * rr * 0.92, yy, 2.2 + (i % 2), 2.2 + (i % 2));
          }
          if (ph >= 1) {
            for (let i = 0; i < (low ? 2 : 5); i++) this._flame(c, bx + (i - 2) * 40 * Math.pow(bk, 0.6), FLOOR - 2, (60 + (i % 2) * 26) * Math.pow(bk, 0.6), 15 * Math.pow(bk, 0.6), 0.52 * (low ? 0.7 : 1), '#ff8a3a', '#fff0c8');
          }
          c.restore();
        }
      } else {
        // 前景：飘浮火星 + 上角铁链剪影 + 底边熔光
        c.save();
        for (let i = 0; i < N(12 + ph * 6); i++) {
          const a = i * 2.1 + 0.3;
          const ex = x0 + ((((i * 181 + Math.sin(t * 0.9 + a) * 30 - x0) % span) + span) % span);
          const ey = FLOOR - 20 - ((t * (30 + (i % 4) * 12) + i * 53) % (FLOOR * 0.82));
          c.globalAlpha = (0.35 + 0.35 * Math.abs(Math.sin(t * 2.6 + i))) * (low ? 0.7 : 1);
          c.fillStyle = i % 3 === 0 ? '#ffe27a' : '#ffb060';
          c.fillRect(ex, ey, 2.6 + (i % 2) * 1.4, 2.6 + (i % 2) * 1.4);
          if (i % 4 === 0) fxGlow(c, ex + 1, ey + 1, 10, '#ffb060', 0.34 * (0.5 + 0.5 * Math.abs(Math.sin(t * 2 + i))));
        }
        c.globalAlpha = 0.82;
        for (let i = 0; i < 2; i++) {
          const cx = i ? 1062 : 52, sway = Math.sin(t * 0.8 + i * 2.1) * 9;
          c.strokeStyle = 'rgba(10,6,8,0.92)';
          c.lineWidth = 5;
          c.beginPath();
          c.moveTo(cx, -10);
          c.quadraticCurveTo(cx + sway * 0.5, 46, cx + sway, 96);
          c.stroke();
          c.strokeStyle = 'rgba(255,160,80,0.35)';
          c.lineWidth = 1.4;
          c.stroke();
        }
        c.restore();
      }
      return;
    }

    // ================= L15 阎罗 · 九幽鬼门 =================
    if (tier === 'L15') {
      if (!front) {
        // 鬼门门缝（世界 x≈574.5，y 330..486）+ 鬼眼（552,218）/（608,218）
        const pulse = 0.55 + 0.45 * Math.sin(t * 1.9);
        const eye = 0.55 + 0.45 * Math.sin(t * 2.6 + 0.8);
        const seam = 0.3 + 0.34 * pulse + 0.22 * ph;
        c.save();
        c.globalCompositeOperation = 'lighter';
        const sg = c.createLinearGradient(540, 0, 610, 0);
        sg.addColorStop(0, 'rgba(120,255,220,0)');
        sg.addColorStop(0.5, 'rgba(160,255,232,' + Math.min(0.8, seam * 0.72).toFixed(3) + ')');
        sg.addColorStop(1, 'rgba(120,255,220,0)');
        c.fillStyle = sg;
        c.fillRect(540, 326, 70, 164 + 30 * ph);
        c.fillStyle = 'rgba(230,255,248,' + Math.min(0.85, 0.28 + 0.36 * pulse + 0.26 * ph).toFixed(3) + ')';
        c.fillRect(573, 328, 3 + ph * 3, 152 + 26 * ph);
        if (ph >= 1) {
          c.fillStyle = 'rgba(255,90,110,' + (0.3 + 0.22 * pulse).toFixed(3) + ')';
          c.fillRect(574, 360 + 14 * Math.sin(t * 3), 2.2, 90);
        }
        fxGlow(c, 574.5, 408, (54 + 12 * pulse + 26 * ph), '#6ff2c8', 0.26 + 0.12 * pulse + 0.16 * ph);
        c.restore();
        // 鬼眼
        const eyeCol = ph >= 1 ? '#ff6a7a' : '#bffcf0';
        for (const ex of [552, 608]) {
          fxGlow(c, ex, 218, 26 + 8 * ph, eyeCol, (0.42 + 0.34 * eye) * (1 + 0.2 * ph) * (low ? 0.7 : 1));
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.fillStyle = 'rgba(240,255,252,' + (0.55 + 0.4 * eye).toFixed(3) + ')';
          c.beginPath();
          c.ellipse(ex, 218, 9, 4.4, 0, 0, TAU);
          c.fill();
          c.restore();
        }
        // 红灯笼脉动（左右上角）
        for (const [lx, ly] of [[60, 154], [264, 211], [865, 211], [1093, 154]]) {
          fxGlow(c, lx, ly, 30 + 5 * Math.sin(t * 2.2 + lx), '#ff5a5e', (0.2 + 0.12 * Math.sin(t * 2 + lx * 0.1) + 0.06 * ph) * (low ? 0.7 : 1));
        }
        // 青绿灯楼烛光（左/右灯架）
        for (const [gx, gy] of [[88, 330], [150, 384], [205, 330], [965, 330], [1025, 384], [1082, 330]]) {
          fxGlow(c, gx, gy, 24, '#6ff2c8', (0.2 + 0.1 * Math.sin(t * 2.6 + gx * 0.2) + 0.06 * ph) * (low ? 0.7 : 1));
        }
        // 雾流（贴地）
        for (let i = 0; i < N(6); i++) {
          const mx = x0 + ((((i * 247 + t * (9 + i * 2) - x0) % span) + span) % span);
          fxMist(c, mx, FLOOR - 6 + (i % 2) * 12, 150 + (i % 3) * 30, '#7fffe055', (0.16 + 0.05 * ph) * (low ? 0.7 : 1));
        }
        // 地面法阵（前场中心 (573, 590)）
        const fl = 0.5 + 0.5 * Math.sin(t * 1.8 + 0.6);
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.translate(573, 594);
        c.scale(1, 0.34);
        fxGlow(c, 0, 0, 170, '#3ff2c0', (0.16 + 0.08 * fl + 0.07 * ph) * (low ? 0.7 : 1));
        c.strokeStyle = '#7fffe0';
        c.globalAlpha = 0.16 + 0.07 * fl + 0.06 * ph;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(0, 0, 120, t * 0.3, t * 0.3 + Math.PI * 1.3);
        c.stroke();
        c.beginPath();
        c.arc(0, 0, 78, -t * 0.42, -t * 0.42 + Math.PI * 1.4);
        c.stroke();
        c.restore();
        // 幽绿鬼火（漂浮）
        c.save();
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < N(13 + ph * 6); i++) {
          const a = i * 1.7 + 0.4;
          const ex = x0 + ((((i * 167.3 + Math.sin(t * 0.7 + a) * 34 - x0) % span) + span) % span);
          const ey = FLOOR - 40 - ((t * (12 + (i % 4) * 7) + i * 59) % (FLOOR * 0.78));
          const red = ph >= 2 ? i % 3 === 0 : ph >= 1 ? i % 5 === 0 : false;
          const tw = 0.5 + 0.5 * Math.abs(Math.sin(t * 2.4 + i * 1.3));
          this._ghostFire(c, ex, ey + Math.sin(t * 2 + i) * 6, 5 + (i % 3) * 2.2, (0.4 + 0.4 * tw) * (low ? 0.75 : 1), red, low);
        }
        c.restore();
        // 符箓飘动（空中 8 张）
        for (let i = 0; i < N(9 + ph * 3); i++) {
          const px = x0 + ((((i * 191 + Math.sin(t * 0.8 + i * 1.9) * 26 + t * 6 - x0) % span) + span) % span);
          const py = 138 + ((i * 53) % 230) + Math.sin(t * 1.5 + i * 1.3) * 14;
          this._talisman(c, px, py, 11 + (i % 2) * 3, 30 + (i % 3) * 4, Math.sin(t * 1.7 + i * 1.1) * 0.5 + (i % 2 ? 0.16 : -0.12), 0.62 + 0.2 * Math.sin(t * 2 + i));
        }
        // 悬链轻摆（左右上角）
        c.save();
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 2; i++) {
          const cx = i ? 1090 : 60, sway = Math.sin(t * 0.8 + i * 1.5) * 6;
          fxChain(c, cx, -10, cx + sway, 120 + i * 14, '#1a2c28', '#6ff2c8', 0.4, 8, i ? 8 : 9);
        }
        c.restore();
        // Boss 气场：鬼焰环 + 环绕鬼火 + 胸口鬼火
        if (foe) {
          const rr = (86 + 9 * Math.sin(t * 2.2)) * Math.pow(bk, 0.62);
          c.save();
          c.globalCompositeOperation = 'lighter';
          for (let k = 0; k < 3; k++) {
            c.strokeStyle = ph >= 2 && k === 1 ? '#ff6a7a' : k ? '#b8fff0' : '#4fe0b8';
            c.globalAlpha = (k ? 0.22 : 0.32) * (1 + 0.4 * ph) * (low ? 0.75 : 1);
            c.lineWidth = k ? 2.2 : 4;
            c.beginPath();
            c.ellipse(bx, FLOOR - 2, rr * (1 + k * 0.17), rr * 0.27 * (1 + k * 0.17), 0, 0, TAU);
            c.stroke();
          }
          for (let i = 0; i < N(8 + ph * 4); i++) {
            const a = t * 0.8 + (i / 8) * TAU;
            const red = ph >= 1 && i % 4 === 0;
            this._ghostFire(c, bx + Math.cos(a) * rr * 1.02, FLOOR - 16 - ((t * 22 + i * 13) % 70), 6 + (i % 2) * 2.4, 0.52 * (low ? 0.8 : 1), red, low);
          }
          fxGlow(c, bx, FLOOR - bh * 0.56, (32 + 9 * Math.sin(t * 3) + 16 * ph) * Math.pow(bk, 0.5), ph >= 2 ? '#ff6a7a' : '#4fe0b8', (0.28 + 0.12 * Math.sin(t * 2.3) + 0.16 * ph) * (low ? 0.75 : 1));
          for (let i = 0; i < N(3 + ph); i++) this._flame(c, bx + (i - 1) * 46 * Math.pow(bk, 0.6), FLOOR - 2, (54 + (i % 2) * 22 + 12 * ph) * Math.pow(bk, 0.6), 14 * Math.pow(bk, 0.6), 0.46 * (low ? 0.75 : 1), ph >= 2 && i === 1 ? '#ff5a6e' : '#3ff2c0', '#d8fff8');
          c.restore();
        }
      } else {
        // 前景：飘过纸钱/符纸 + 底角鬼火 + 薄雾
        for (let i = 0; i < N(6 + ph * 2); i++) {
          const px = x0 + ((((i * 223 + t * (14 + i * 3) - x0) % span) + span) % span);
          const py = FLOOR - 30 - ((t * (16 + (i % 3) * 8) + i * 47) % (FLOOR * 0.62));
          this._talisman(c, px, py, 9 + (i % 2) * 3, 22 + (i % 3) * 3, t * (0.8 + i * 0.17) + i, 0.62 + 0.2 * Math.sin(t * 2 + i));
        }
        c.save();
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < N(4 + ph * 2); i++) {
          const ex = i % 2 ? 248 + (i % 3) * 8 : 886 + (i % 3) * 8;
          this._ghostFire(c, ex, FLOOR - 40 - ((t * 30 + i * 13) % 78), 7 + (i % 2) * 3, 0.42 + 0.22 * Math.sin(t * 2.4 + i), ph >= 2 && i === 1, low);
        }
        c.restore();
      }
      return;
    }

    // ================= L16 天照 · 高天原 =================
    if (tier === 'L16') {
      const sunX = 573, sunY = 187;
      if (!front) {
        // 日冕脉动 + 金白光轮（黑日/日冕在舞台顶部中心）
        const pulse = 0.55 + 0.45 * Math.sin(t * 1.6);
        const cor = 0.5 + 0.5 * Math.sin(t * 2.3 + 0.5);
        c.save();
        c.globalCompositeOperation = 'lighter';
        fxGlow(c, sunX, sunY, (210 + 24 * pulse) * (1 + 0.14 * ph), '#ffcf6a', (0.13 + 0.07 * pulse + 0.08 * ph) * (low ? 0.7 : 1));
        fxGlow(c, sunX, sunY, (104 + 12 * cor) * (1 + 0.12 * ph), '#fff2b8', (0.16 + 0.08 * cor + 0.1 * ph) * (low ? 0.7 : 1));
        // 光轮环（缓慢旋转的日冕弧）
        c.strokeStyle = '#ffe9a0';
        c.lineWidth = 2.4;
        for (let k = 0; k < 3; k++) {
          c.globalAlpha = (0.16 + 0.07 * k + 0.1 * ph) * (low ? 0.7 : 1);
          c.beginPath();
          c.arc(sunX, sunY, (168 + k * 24 + 6 * pulse) * (1 + 0.1 * ph), t * (0.2 + k * 0.08), t * (0.2 + k * 0.08) + Math.PI * (0.9 + k * 0.25));
          c.stroke();
        }
        c.restore();
        // 黑日扩（觉醒后日蚀加深；只叠一层暗日+金边，不改舞台图）
        if (ph >= 1 && !low) {
          c.save();
          c.globalCompositeOperation = 'source-over';
          c.fillStyle = 'rgba(5,3,12,0.8)';
          c.beginPath();
          c.arc(sunX, sunY, 143 + 15 * ph, 0, TAU);
          c.fill();
          c.globalCompositeOperation = 'lighter';
          c.strokeStyle = '#ffe08a';
          c.globalAlpha = 0.5 + 0.2 * pulse;
          c.lineWidth = 3.4;
          c.beginPath();
          c.arc(sunX, sunY, 146 + 15 * ph, 0, TAU);
          c.stroke();
          c.restore();
        }
        // 云层缓流
        for (let i = 0; i < N(6); i++) {
          const cx = x0 + ((((i * 263 + t * (5 + i * 1.6) - x0) % span) + span) % span);
          fxMist(c, cx, 92 + (i % 3) * 44, 190 + (i % 2) * 40, i % 2 ? '#ffd9a066' : '#b9a0ff44', (0.13 + 0.06 * ph) * (low ? 0.7 : 1));
        }
        // 16 把悬浮金剑缓绕（椭圆轨道 + 上下浮动；觉醒后更亮/更快）
        const orb = low ? 0.02 : 0.12 + 0.05 * ph;
        const swN = low ? 8 : 16;
        for (let i = 0; i < swN; i++) {
          const a = (i / 16) * TAU + t * orb;
          const sx0 = 573 + Math.cos(a) * 420;
          const sy0 = 250 + Math.sin(a) * 118 + Math.sin(t * 1.4 + i * 1.3) * 8;
          const dim = 0.45 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2 + i * 1.9)) + 0.22 * ph;
          const ang = Math.sin(t * 0.8 + i) * 0.28 - 0.5;
          c.save();
          c.globalCompositeOperation = 'lighter';
          this._swordGlyph(c, sx0, sy0, ang, 34 + (i % 3) * 6, Math.min(1, dim) * (low ? 0.7 : 1), i % 4 === 0 ? '#fff6d8' : '#ffe08a');
          fxGlow(c, sx0, sy0, 16, '#ffe08a', 0.26 * dim);
          c.restore();
        }
        // 地面金纹（Boss 脚下 + 场地法阵）
        const fl = 0.5 + 0.5 * Math.sin(t * 1.7 + 0.4);
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.translate(573, 702);
        c.scale(1, 0.3);
        fxGlow(c, 0, 0, 190, '#ffd166', (0.15 + 0.08 * fl + 0.07 * ph) * (low ? 0.7 : 1));
        c.strokeStyle = '#ffe9a0';
        c.globalAlpha = 0.15 + 0.07 * fl + 0.06 * ph;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(0, 0, 150, t * 0.26, t * 0.26 + Math.PI * 1.35);
        c.stroke();
        c.beginPath();
        c.arc(0, 0, 100, -t * 0.36, -t * 0.36 + Math.PI * 1.45);
        c.stroke();
        c.restore();
        // 飘落花瓣 + 金烬
        for (let i = 0; i < N(20 + ph * 6); i++) {
          const px = x0 + ((((i * 149 + t * (10 + (i % 4) * 5) - x0) % span) + span) % span);
          const py = ((t * (17 + (i % 4) * 8) + i * 43) % (FLOOR + 10));
          this._petal(c, px + Math.sin(t * 1.7 + i * 1.9) * 14, py, 4 + (i % 3) * 1.6, t * (1.2 + (i % 3) * 0.4) + i, i % 3 === 0 ? '#ffe9a0' : i % 3 === 1 ? '#ffb7c8' : '#fff3d6', 0.62 + 0.24 * Math.sin(t * 2.2 + i));
        }
        for (let i = 0; i < N(18 + ph * 6); i++) {
          const gx = x0 + ((((i * 173 + Math.sin(t * 0.7 + i) * 28 - x0) % span) + span) % span);
          const gy = FLOOR - ((t * (18 + (i % 4) * 9) + i * 61) % (FLOOR * 0.8));
          c.globalAlpha = (0.35 + 0.38 * Math.abs(Math.sin(t * 2.6 + i))) * (low ? 0.8 : 1);
          c.fillStyle = i % 3 ? '#ffe9a0' : '#fffbe8';
          c.fillRect(gx, gy, 2 + (i % 2), 2 + (i % 2));
          if (i % 5 === 0) fxGlow(c, gx + 1, gy + 1, 12, '#ffe08a', 0.36 * (0.5 + 0.5 * Math.abs(Math.sin(t * 2 + i))));
        }
        c.globalAlpha = 1;
        // Boss 气场：日焰光轮（背后旋转环 + 肩侧光翼 + 胸口日焰）
        if (foe) {
          const rr = (96 + 9 * Math.sin(t * 2.1)) * Math.pow(bk, 0.62);
          c.save();
          c.globalCompositeOperation = 'lighter';
          // 背后光轮
          for (let k = 0; k < 3; k++) {
            c.strokeStyle = k === 1 ? '#fffbe8' : '#ffe08a';
            c.globalAlpha = (k === 1 ? 0.26 : 0.32) * (1 + 0.45 * ph) * (low ? 0.75 : 1);
            c.lineWidth = k === 1 ? 2.4 : 4.4;
            c.beginPath();
            c.ellipse(bx, FLOOR - bh * 0.5, rr * (0.92 + k * 0.16), rr * (1.06 + k * 0.16), 0, t * (0.22 + k * 0.06), t * (0.22 + k * 0.06) + Math.PI * (1.2 + k * 0.3));
            c.stroke();
          }
          // 放射光
          for (let i = 0; i < N(12 + ph * 4); i++) {
            const a = (i / (N(12 + ph * 4))) * TAU + (low ? 0 : t * 0.35);
            const r0 = rr * 0.72, r1 = rr * (1.16 + 0.14 * Math.sin(t * 2 + i));
            fxLine(c, bx + Math.cos(a) * r0, FLOOR - bh * 0.5 + Math.sin(a) * r0 * 1.05, bx + Math.cos(a) * r1, FLOOR - bh * 0.5 + Math.sin(a) * r1 * 1.05, i % 2 ? '#ffe08a' : '#fffbe8', 3, (0.2 + 0.12 * ph) * (low ? 0.7 : 1));
          }
          // 日焰环（脚下）
          for (let k = 0; k < 2; k++) {
            c.strokeStyle = k ? '#fffbe8' : '#ffcf6a';
            c.globalAlpha = (k ? 0.26 : 0.34) * (1 + 0.4 * ph) * (low ? 0.75 : 1);
            c.lineWidth = k ? 2.2 : 4;
            c.beginPath();
            c.ellipse(bx, FLOOR - 2, rr * 0.86 * (1 + k * 0.2), rr * 0.24 * (1 + k * 0.2), 0, 0, TAU);
            c.stroke();
          }
          fxGlow(c, bx, FLOOR - bh * 0.56, (40 + 10 * Math.sin(t * 3.1) + 20 * ph) * Math.pow(bk, 0.5), '#ffd166', (0.3 + 0.13 * Math.sin(t * 2.4) + 0.16 * ph) * (low ? 0.75 : 1));
          for (let i = 0; i < N(10 + ph * 5); i++) {
            const a = t * 0.7 + i * 1.7;
            const yy = FLOOR - ((t * (36 + (i % 4) * 15) + i * 43) % (bh * 0.98));
            c.globalAlpha = (0.32 + 0.42 * Math.abs(Math.sin(t * 2.2 + i))) * (low ? 0.8 : 1);
            c.fillStyle = i % 2 ? '#ffe9a0' : '#fffbe8';
            c.fillRect(bx + Math.cos(a) * rr * 0.86, yy, 2.4 + (i % 2), 2.4 + (i % 2));
          }
          if (ph >= 1) {
            for (let i = 0; i < (low ? 2 : 5); i++) this._flame(c, bx + (i - 2) * 42 * Math.pow(bk, 0.6), FLOOR - 2, (62 + (i % 2) * 30 + 16 * ph) * Math.pow(bk, 0.6), 15 * Math.pow(bk, 0.6), 0.5 * (low ? 0.7 : 1), '#ffd166', '#fffbe8');
          }
          c.restore();
        }
      } else {
        // 前景：花瓣 + 金烬 + 光尘 + 上角云/光带
        for (let i = 0; i < N(7 + ph * 3); i++) {
          const px = x0 + ((((i * 211 + t * (18 + i * 5) - x0) % span) + span) % span);
          const py = ((t * (26 + (i % 3) * 10) + i * 57) % (FLOOR + 14));
          this._petal(c, px + Math.sin(t * 1.9 + i * 2.1) * 18, py, 7 + (i % 3) * 2.4, t * (1.5 + (i % 3) * 0.5) + i, i % 3 === 0 ? '#ffe9a0' : i % 3 === 1 ? '#ffb7c8' : '#fff3d6', 0.58 + 0.26 * Math.sin(t * 2.3 + i));
        }
        c.save();
        c.globalCompositeOperation = 'lighter';
        for (let i = 0; i < N(14 + ph * 6); i++) {
          const gx = x0 + ((((i * 197 + Math.sin(t * 0.9 + i) * 34 - x0) % span) + span) % span);
          const gy = FLOOR - ((t * (24 + (i % 4) * 10) + i * 37) % (FLOOR * 0.9));
          c.globalAlpha = (0.34 + 0.4 * Math.abs(Math.sin(t * 2.8 + i))) * (low ? 0.8 : 1);
          c.fillStyle = i % 2 ? '#ffe9a0' : '#fffbe8';
          c.fillRect(gx, gy, 2.4 + (i % 2) * 1.2, 2.4 + (i % 2) * 1.2);
          if (i % 4 === 0) fxGlow(c, gx + 1, gy + 1, 12, '#ffe08a', 0.36 * (0.5 + 0.5 * Math.abs(Math.sin(t * 2 + i))));
        }
        c.restore();
      }
      return;
    }
  }
  drawBossIntro() {
    const b = this.bossIntro;
    if (!b) return;
    const c = this.ctx;
    const t = b.t, life = b.life;
    const inP = clamp(t / 0.3, 0, 1), outP = clamp((t - (life - 0.42)) / 0.42, 0, 1);
    const alpha = inP * (1 - outP);
    if (alpha <= 0.003) return;
    const low = lowMotion;
    if (!this._introCache || this._introCache.b !== b) this._introCache = { b, cv: this.buildBossIntro(b) };
    const cv = this._introCache.cv;
    const slide = low ? 0 : (1 - easeOut(inP)) * 26;
    c.save();
    c.globalAlpha = alpha;
    if(this._d?.phase!=='ready')c.drawImage(cv, Math.round(slide)-30, 106, 470, 147);
    c.restore();
  }
  buildBossIntro(b) {
    const cv = document.createElement('canvas');
    cv.width = VW;
    cv.height = 300;
    const c = cv.getContext('2d');
    const low = lowMotion;
    const cx = VW * 0.5;
    const font = "'STKaiti','KaiTi','Kaiti SC','STSong','SimSun','serif'";
    // 横向墨带
    if (!low) {
      const g = c.createLinearGradient(cx - 330, 0, cx + 330, 0);
      g.addColorStop(0, 'rgba(8,5,14,0)');
      g.addColorStop(0.2, 'rgba(8,5,14,0.78)');
      g.addColorStop(0.8, 'rgba(8,5,14,0.78)');
      g.addColorStop(1, 'rgba(8,5,14,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(cx - 330, 154);
      c.quadraticCurveTo(cx, 100, cx + 330, 148);
      c.quadraticCurveTo(cx, 208, cx - 330, 154);
      c.fill();
    }
    const gl = c.createRadialGradient(cx, 140, 10, cx, 140, 300);
    gl.addColorStop(0, rgba(b.color, 0.26));
    gl.addColorStop(1, rgba(b.color, 0));
    c.fillStyle = gl;
    c.fillRect(cx - 340, 0, 680, 300);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    // kicker（关卡名）
    c.font = '600 ' + (low ? 14 : 18) + 'px ' + font;
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.9)';
    c.shadowBlur = 4;
    c.fillStyle = b.color2 || '#fff3cf';
    c.fillText(b.kicker || '', cx, low ? 68 : 62);
    c.restore();
    // 名号（大字）
    const mainSize = low ? 34 : 72;
    c.font = '700 ' + mainSize + 'px ' + font;
    c.save();
    c.lineJoin = 'round';
    c.shadowColor = rgba(b.color, 0.9);
    c.shadowBlur = low ? 0 : 14;
    c.strokeStyle = 'rgba(6,4,10,0.94)';
    c.lineWidth = Math.max(4, mainSize * 0.13);
    c.strokeText(b.name || '', cx, low ? 112 : 118);
    c.restore();
    const tg = c.createLinearGradient(0, 118 - mainSize * 0.56, 0, 118 + mainSize * 0.56);
    tg.addColorStop(0, '#ffffff');
    tg.addColorStop(0.45, b.color2 || '#fff3cf');
    tg.addColorStop(1, b.color || '#ffd166');
    c.fillStyle = tg;
    c.fillText(b.name || '', cx, low ? 112 : 118);
    // 副题（执念）
    const subSize = low ? 15 : 26;
    c.font = '600 ' + subSize + 'px ' + font;
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.9)';
    c.shadowBlur = 6;
    if (!low) {
      c.lineJoin = 'round';
      c.strokeStyle = 'rgba(6,4,10,0.94)';
      c.lineWidth = Math.max(2.5, subSize * 0.26);
      c.strokeText(b.sub || '', cx, low ? 150 : 190);
    }
    c.fillStyle = b.color2 || '#fff3cf';
    c.fillText(b.sub || '', cx, low ? 150 : 190);
    c.restore();
    // 细线 + 两侧菱形
    if (!low) {
      c.globalAlpha = 0.85;
      c.strokeStyle = b.color;
      c.lineWidth = 2;
      for (const [x0, x1] of [[cx - 180, cx - 44], [cx + 44, cx + 180]]) {
        c.beginPath();
        c.moveTo(x0, 160);
        c.lineTo(x1, 160);
        c.stroke();
      }
      c.fillStyle = b.color2 || '#fff3cf';
      for (const sx of [cx - 30, cx + 30]) {
        c.beginPath();
        c.moveTo(sx, 154);
        c.lineTo(sx + 6, 160);
        c.lineTo(sx, 166);
        c.lineTo(sx - 6, 160);
        c.closePath();
        c.fill();
      }
      c.globalAlpha = 1;
    }
    return cv;
  }
  // ===== v18 A：药水回复特效 —— 青绿/金治愈上升环 + 十字光点 + 中心治愈光柱（世界空间；lowMotion 减量）=====
  drawPotionFx(c) {
    if (!this.potionFx || !this.potionFx.length) return;
    const low = lowMotion;
    for (const q of this.potionFx) {
      const t = q.t, v = clamp(t / q.life, 0, 1), fade = clamp(1 - v, 0, 1);
      c.save();
      c.globalCompositeOperation = 'lighter';
      // 上升环（2–3 道，从脚底升到胸口）
      const nr = low ? 2 : 3;
      for (let i = 0; i < nr; i++) {
        const p = clamp(t / 0.62 - i * 0.13, 0, 1);
        if (p <= 0) continue;
        const e = easeOut(p);
        const yy = q.y - 6 - (76 + i * 14) * e;
        const rx = (48 - 10 * e) * (1 - i * 0.12);
        fxRingLocal(c, q.x, yy, rx, rx * 0.34, i === 1 ? '#fff2b8' : '#9dffb0', 2.8 - i * 0.5, 0.9 * fade * (1 - i * 0.16));
      }
      // 上升十字光点
      const m = low ? 5 : 12;
      for (let i = 0; i < m; i++) {
        const aa = i * 1.9 + 0.4;
        const yy = q.y - 22 - ((t * (58 + (i % 3) * 24) + i * 37) % 124);
        const xx = q.x + Math.sin(aa + t * 2.4) * (26 + (i % 4) * 9);
        const sz = 2.2 + (i % 3) * 1.4;
        c.globalAlpha = fade * (0.55 + 0.35 * Math.sin(i + t * 6));
        c.fillStyle = i % 3 === 0 ? '#fff2b8' : i % 3 === 1 ? '#9dffb0' : '#e8fff4';
        c.fillRect(xx - sz, yy - 1, sz * 2.4, 2);
        c.fillRect(xx - 1, yy - sz, 2, sz * 2.4);
      }
      // 中心治愈光柱（淡）
      c.globalAlpha = 0.32 * fade;
      const g = c.createLinearGradient(0, q.y - 124, 0, q.y);
      g.addColorStop(0, 'rgba(157,255,176,0)');
      g.addColorStop(0.55, 'rgba(157,255,176,0.55)');
      g.addColorStop(1, 'rgba(255,242,184,0.85)');
      c.fillStyle = g;
      c.fillRect(q.x - 16, q.y - 124, 32, 122);
      c.restore();
    }
  }
  // ===== v17：敌方起手被绕背/瞬移 → 转身弧光（轻微；不改判定；已挥出的招不触发）=====
  drawTurnCue(c) {
    const q = this.turnCue;
    if (!q) return;
    const v = clamp(q.t / q.life, 0, 1), e = easeOut(clamp(v * 1.35, 0, 1)), a = (1 - v) * 0.85;
    const dir = q.dir || 1;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = a;
    c.strokeStyle = '#ffd27a';
    c.lineWidth = 3;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(q.x, q.y, 44 + 16 * e, -2.2 + (dir > 0 ? 0 : Math.PI), -0.4 + (dir > 0 ? 0 : Math.PI));
    c.stroke();
    c.strokeStyle = '#fff6d8';
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(q.x, q.y, 54 + 22 * e, -1.9 + (dir > 0 ? 0 : Math.PI), -0.7 + (dir > 0 ? 0 : Math.PI));
    c.stroke();
    for (let i = 0; i < 3; i++) {
      const aa = -1.55 + i * 0.46 + (dir > 0 ? 0 : Math.PI);
      const rr = 44 + 16 * e + i * 4;
      c.fillStyle = i === 1 ? '#ffffff' : '#ffd27a';
      c.beginPath();
      c.arc(q.x + Math.cos(aa) * rr, q.y + Math.sin(aa) * rr, 3.6 - i * 0.7, 0, TAU);
      c.fill();
    }
    c.restore();
  }
  // ===== v17：奥义题字（canvas 屏幕空间；在 world 之上、HUD DOM 之下；太刀=「一闪」；L16 双行最华丽）=====
  // 性能：题字静态层（墨迹/描边/渐变/副题/金粉底）缓存到离屏 canvas，每帧只 drawImage + 黑边 + 少量金粉，
  // 避免大字号 shadowBlur 每帧重绘导致 FPS 掉到 100 左右（实测缓存后 165）。
  buildUltBanner(b) {
    const cv = document.createElement('canvas');
    cv.width = VW;
    cv.height = H;
    const c = cv.getContext('2d');
    const tier = b.tier || 1;
    const low = lowMotion;
    const isTaito = !!b.taito;
    const mainSize = low ? (tier >= 4 ? 42 : 28) : tier >= 4 ? (isTaito ? 96 : 78) : tier === 3 ? 58 : tier === 2 ? 44 : 32;
    const subSize = low ? 15 : tier >= 4 ? 28 : tier === 3 ? 22 : tier === 2 ? 18 : 15;
    const cx = VW * 0.5, cy = tier >= 4 ? 198 : tier === 3 ? 182 : tier === 2 ? 158 : 142;
    const font = "'STKaiti','KaiTi','Kaiti SC','STSong','SimSun','serif'";
    // 墨迹/笔势底（tier>=3 && !low）
    if (tier >= 3 && !low) {
      const lw = tier >= 4 ? 520 : 380;
      const g = c.createLinearGradient(cx - lw / 2, 0, cx + lw / 2, 0);
      g.addColorStop(0, 'rgba(8,5,14,0)');
      g.addColorStop(0.18, 'rgba(8,5,14,0.74)');
      g.addColorStop(0.82, 'rgba(8,5,14,0.74)');
      g.addColorStop(1, 'rgba(8,5,14,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(cx - lw / 2, cy + 10);
      c.quadraticCurveTo(cx, cy - mainSize * 0.66, cx + lw / 2, cy - 6);
      c.quadraticCurveTo(cx, cy + mainSize * 0.52, cx - lw / 2, cy + 10);
      c.fill();
    }
    // 光晕
    const gl = c.createRadialGradient(cx, cy - 6, 10, cx, cy - 6, tier >= 4 ? 300 : 190);
    gl.addColorStop(0, rgba(b.color, 0.26));
    gl.addColorStop(1, rgba(b.color, 0));
    c.fillStyle = gl;
    c.fillRect(cx - 320, cy - 160, 640, 300);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    // 主标题：描边+发光 + 渐变填充
    c.font = '700 ' + mainSize + 'px ' + font;
    c.save();
    c.lineJoin = 'round';
    c.shadowColor = rgba(b.color, 0.9);
    c.shadowBlur = low ? 0 : tier >= 4 ? 14 : tier === 3 ? 10 : 6;
    c.strokeStyle = 'rgba(6,4,10,0.92)';
    c.lineWidth = Math.max(4, mainSize * 0.12);
    c.strokeText(b.text, cx, cy);
    c.restore();
    const tg = c.createLinearGradient(0, cy - mainSize * 0.56, 0, cy + mainSize * 0.56);
    tg.addColorStop(0, '#ffffff');
    tg.addColorStop(0.42, b.color2 || '#fff3cf');
    tg.addColorStop(1, b.color || '#ffd166');
    c.fillStyle = tg;
    c.fillText(b.text, cx, cy);
    // 金粉/银屑（静态底；动画粒子在 drawUltBanner 里少量补）
    if (tier >= 3 && !low) {
      for (let i = 0; i < (tier >= 4 ? 16 : 10); i++) {
        const aa = i * 0.61 + 0.7, rr = mainSize * 0.9 + (i % 4) * 22;
        c.globalAlpha = 0.4 + 0.28 * Math.sin(i * 1.7);
        c.fillStyle = i % 2 ? '#fffbe8' : b.color;
        c.fillRect(cx + Math.cos(aa) * rr * 1.7, cy + Math.sin(aa) * rr * 0.5, 3 + (i % 2) * 2, 3 + (i % 2) * 2);
      }
      c.globalAlpha = 1;
    }
    // 副题
    c.font = '600 ' + subSize + 'px ' + font;
    c.save();
    c.globalAlpha = low ? 0.85 : 0.96;
    c.shadowColor = 'rgba(0,0,0,0.9)';
    c.shadowBlur = 6;
    // v18：副题加暗描边（L16 副题落在 Boss 金焰/亮甲上时仍可读）
    if (!low) {
      c.lineJoin = 'round';
      c.strokeStyle = 'rgba(6,4,10,0.94)';
      c.lineWidth = Math.max(2.5, subSize * 0.26);
      c.strokeText(b.sub || '', cx, cy + mainSize * 0.62 + subSize * 0.5);
    }
    c.fillStyle = b.color2 || '#fff3cf';
    c.fillText(b.sub || '', cx, cy + mainSize * 0.62 + subSize * 0.5);
    c.restore();
    // 下划细线
    if (!low && tier >= 2) {
      const lw2 = tier >= 4 ? 360 : 220;
      c.globalAlpha = 0.8;
      c.strokeStyle = b.color;
      c.lineWidth = tier >= 4 ? 2.4 : 1.6;
      c.beginPath();
      c.moveTo(cx - lw2 / 2, cy + mainSize * 0.52);
      c.lineTo(cx + lw2 / 2, cy + mainSize * 0.52);
      c.stroke();
      c.globalAlpha = 1;
    }
    return cv;
  }
  drawUltBanner() {
    const b = this.ultBanner;
    if (!b) return;
    const c = this.ctx;
    const t = b.t, life = b.life;
    const inP = clamp(t / 0.16, 0, 1), outP = clamp((t - (life - 0.28)) / 0.28, 0, 1);
    const alpha = inP * (1 - outP);
    if (alpha <= 0.003) return;
    const tier = b.tier || 1;
    const low = lowMotion;
    if (!this._bannerCache || this._bannerCache.b !== b) this._bannerCache = { b, cv: this.buildUltBanner(b) };
    const cv = this._bannerCache.cv;
    const kIn2 = easeOut(clamp(t / 0.18, 0, 1));
    const slide = low ? 0 : (1 - kIn2) * (tier >= 4 ? 46 : tier === 3 ? 26 : 10);
    const dy = low ? 0 : -(1 - kIn2) * 10;
    c.save();
    // letterbox（tier>=3；0.25s 渐入渐出；L16 最宽）
    if (tier >= 3 && !low) {
      const kIn = clamp(t / 0.25, 0, 1), kOut = clamp((life - t) / 0.3, 0, 1);
      const k = kIn * kOut;
      const lb = (tier >= 4 ? 36 : 24) * k;
      if (lb > 0.5) {
        c.fillStyle = 'rgba(5,3,10,' + (0.82 * k).toFixed(3) + ')';
        c.fillRect(0, 0, VW, lb);
        c.fillRect(0, H - lb, VW, lb);
        c.globalAlpha = 0.55 * k;
        c.fillStyle = b.color;
        c.fillRect(0, lb - 2, VW, 2);
        c.fillRect(0, H - lb, VW, 2);
        c.globalAlpha = 1;
      }
    }
    // 静态题字层（缓存）
    c.globalAlpha = alpha;
    c.drawImage(cv, Math.round(slide), Math.round(dy));
    c.globalAlpha = 1;
    // 动态金粉（少量；tier>=3 && !low）
    if (tier >= 3 && !low) {
      const cy = tier >= 4 ? 198 : 182;
      const cx = VW * 0.5;
      const mainSize = tier >= 4 ? 78 : 58;
      for (let i = 0; i < (tier >= 4 ? 10 : 6); i++) {
        const aa = i * 0.9 + t * 2.6, rr = (mainSize * 0.9 + (i % 3) * 26) * (0.6 + 0.4 * clamp(t / 0.5, 0, 1));
        c.globalAlpha = alpha * (0.3 + 0.35 * Math.sin(i + t * 6));
        c.fillStyle = i % 2 ? '#fffbe8' : b.color;
        c.fillRect(cx + Math.cos(aa) * rr * 1.7 - slide, cy + Math.sin(aa) * rr * 0.5 + dy, 3 + (i % 2) * 2, 3 + (i % 2) * 2);
      }
      c.globalAlpha = 1;
    }
    c.restore();
  }
  // ===== v17：奥义二段/余韵（L10–L16 专属二段；L6–L9 余韵环/残影；L1–L5 收招余韵）=====
  drawUltSecond(c, f, w, st, foe, kx, col, col2, post, tier, liveP, env) {
    if (post <= 0.02) return;
    const dir = f.face || 1;
    const tx = foe ? foe.x : f.x + 140 * dir;
    const ty = FLOOR - (foe?.y || 0) - 62 * this.sy * this.bodyK(foe || f);
    const casterX = f.x;
    const pe = easeOut(post);
    const fade = clamp(1.15 - post, 0, 1);
    const low = lowMotion;
    const N = (n) => (low ? Math.ceil(n * 0.45) : n);
    const lowFade = low ? 0.55 : 1;
    const w0 = w.id;
    if (w0 === 'eclipseTrue' || w0 === 'ryusei' || w0 === 'amaterasu') return; // 已有专属二段
    c.save();
    c.globalCompositeOperation = 'lighter';
    switch (w0) {
      case 'onibi': {
        const yy = ty + 22 * kx;
        for (const [lw, cc, al] of [[18, 'rgba(127,255,224,0.16)', 0.8], [7, 'rgba(127,255,224,0.58)', 0.9], [2.2, '#ffffff', 1]]) {
          c.save();
          c.globalAlpha = al * fade * lowFade;
          c.strokeStyle = cc;
          c.lineWidth = lw;
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(tx - 560 * kx * pe, yy);
          c.lineTo(tx + 560 * kx * pe, yy - 10);
          c.stroke();
          c.restore();
        }
        for (let i = 0; i < N(4); i++) fxPillar(c, tx + (i - 1.5) * 52 * kx, FLOOR, clamp(pe * 1.3 - i * 0.1, 0, 1), 14 * kx, (130 + i * 20) * kx, '#2bd6b8', '#d6fff8', 0.6 * fade);
        fxBigStar(c, tx, yy, (56 + 44 * pe) * kx, '#7fffe0', '#ffffff', 0.85 * fade, post * 3);
        break;
      }
      case 'rekkigan': {
        for (let i = 0; i < N(5); i++) fxSpike(c, tx + (i - 2) * 58 * kx + 14, FLOOR, clamp(pe * 2.2 - i * 0.14, 0, 1), (64 + (i % 2) * 30) * kx, (20 + (i % 2) * 7) * kx, '#8a6a4a', '#ffcf8a', 0.95 * fade);
        for (let i = 0; i < N(8); i++) {
          const aa = i * 0.7 + 0.2;
          fxDiamond(c, tx + Math.cos(aa) * (40 + 110 * pe) * kx, FLOOR - 26 - Math.abs(Math.sin(aa)) * (60 + 70 * pe) * kx, 5 + (i % 3) * 2, i % 2 ? '#c98b5a' : '#ffe0b0', aa + post * 2, 0.86 * fade);
        }
        fxRingLocal(c, tx, FLOOR - 4, (70 + 190 * pe) * kx, (16 + 46 * pe) * kx, '#ffcf8a', 3.6, 0.82 * fade);
        fxRingLocal(c, tx, FLOOR - 4, (40 + 110 * pe) * kx, (10 + 26 * pe) * kx, '#fff0c8', 2.2, 0.7 * fade);
        break;
      }
      case 'shimohane': {
        for (let i = 0; i < N(9); i++) {
          const pp = clamp(pe * 1.6 - (i % 3) * 0.14, 0, 1);
          const px = tx + ((i % 5) - 2) * 42 * kx + Math.sin(i * 1.9) * 16;
          fxArrowFall(c, px, 20 + (FLOOR - 16 - 20) * easeOut(pp), 1, 28 * kx, i % 2 ? '#bfe9ff' : '#ffffff', '#7fe6ff', 0.86 * fade);
        }
        fxBeam(c, casterX + dir * 20 * kx, ty, tx + dir * 210 * kx, ty, '#bfe9ff', '#ffffff', 12 * kx, 0.82 * fade, true);
        fxRingLocal(c, tx, ty, (44 + 150 * pe) * kx, (36 + 116 * pe) * kx, '#bfe9ff', 3, 0.82 * fade);
        fxMist(c, tx, ty, 100 * kx, '#bfe9ff88', 0.45 * fade);
        break;
      }
      case 'yofukuro': {
        for (let k = 0; k < 2; k++) {
          const aa = -1.2 + k * Math.PI + post * 7, R = (130 + 70 * pe) * kx;
          fxCrescent(c, tx + Math.cos(aa) * 22 * kx, ty + Math.sin(aa) * 16, R * 0.7, R * 0.4, ['rgba(20,8,12,0.4)', 'rgba(255,90,110,0.55)', k ? '#ffd0d8' : '#ff8a98'], 18 * kx, 0.82 * fade, aa + 1.57, -1.25, 1.25);
        }
        for (let i = 0; i < N(10); i++) {
          const aa = i * 0.72 + post * 5;
          fxFeather(c, tx + Math.cos(aa) * (46 + 100 * pe) * kx, ty + Math.sin(aa) * (40 + 76 * pe) * kx - 6, 14, aa + 2, i % 2 ? '#ff8a98' : '#ffd0d8', 0.84 * fade);
        }
        fxRingLocal(c, tx, ty, (40 + 140 * pe) * kx, (34 + 108 * pe) * kx, '#ff8a98', 2.8, 0.8 * fade);
        fxRingLocal(c, tx, ty, (30 + 92 * pe) * kx, (24 + 72 * pe) * kx, '#ffd0d8', 2, 0.7 * fade);
        break;
      }
      case 'suzaku': {
        for (let i = 0; i < N(9); i++) {
          const pp = clamp(pe * 1.7 - (i % 3) * 0.12, 0, 1);
          if (pp <= 0) continue;
          c.save();
          c.translate(tx, ty);
          c.scale(dir, 1);
          fxArrow(c, (-230 + 420 * easeOut(pp)) * kx, ((i % 5) - 2) * 14 * kx, w, { kind: i % 2 ? 'bolt' : 'arrow', alpha: 0.86 * fade, trail: 40 });
          c.restore();
        }
        fxGearShape(c, tx + 54 * kx, FLOOR - 74, (46 + 16 * pe) * kx, post * 8, '#e8b955', '#fff2c8', 0.84 * fade);
        fxRingLocal(c, tx, ty, (40 + 130 * pe) * kx, (36 + 100 * pe) * kx, '#e8b955', 2.8, 0.82 * fade);
        for (let i = 0; i < N(8); i++) {
          const aa = i * 0.72 + 0.3;
          fxSpark(c, tx + Math.cos(aa) * (44 + 110 * pe) * kx, ty + Math.sin(aa) * (38 + 86 * pe) * kx, 5 + (i % 2) * 2, i % 2 ? '#e8b955' : '#d8ffe8');
        }
        break;
      }
      case 'kyuyu': {
        for (let i = 0; i < 2; i++) {
          const pp = clamp(pe * 2.2 - i * 0.3, 0, 1);
          if (pp <= 0) continue;
          const rr = 50 + 150 * easeOut(pp);
          fxRingLocal(c, tx, FLOOR - 4, rr * kx, rr * 0.24 * kx, i ? '#ffffff' : '#6ff2c8', 3.2, 0.82 * fade);
          fxRingLocal(c, tx, FLOOR - 4, rr * 0.6 * kx, rr * 0.16 * kx, '#d8fff8', 2, 0.68 * fade);
        }
        for (let i = 0; i < N(3); i++) fxPillar(c, tx + (i - 1) * 70 * kx, FLOOR, clamp(pe * 1.5 - i * 0.12, 0, 1), 18 * kx, (190 + i * 30) * kx, '#2bd6b8', '#d8fff8', 0.58 * fade);
        for (let i = 0; i < N(8); i++) {
          const aa = i * 0.64 + 0.3;
          fxDiamond(c, tx + Math.cos(aa) * (40 + 120 * pe) * kx, FLOOR - 20 - Math.abs(Math.sin(aa)) * (70 + 80 * pe) * kx, 4 + (i % 2) * 2, i % 2 ? '#6ff2c8' : '#d8fff8', aa + post * 2, 0.82 * fade);
        }
        break;
      }
      case 'eclipse': {
        for (let i = 0; i < 2; i++) {
          const pp = clamp(pe * 1.8 - i * 0.2, 0, 1);
          if (pp <= 0) continue;
          const px = tx + (i ? 70 : -62) * kx, L = (100 + 80 * pe) * kx;
          c.save();
          c.globalCompositeOperation = 'source-over';
          c.globalAlpha = 0.72 * fade * pp;
          c.strokeStyle = '#1a0c2e';
          c.lineWidth = 12 * kx;
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(px - 22 * kx, ty - L);
          c.quadraticCurveTo(px + 12 * kx, ty, px - 14 * kx, ty + L);
          c.stroke();
          c.restore();
        }
        fxRingLocal(c, tx, ty, (44 + 150 * pe) * kx, (38 + 118 * pe) * kx, '#ffe08a', 3, 0.82 * fade);
        fxRingLocal(c, tx, ty, (66 + 210 * pe) * kx, (56 + 164 * pe) * kx, '#b58bff', 2, 0.65 * fade);
        for (let i = 0; i < N(9); i++) {
          const aa = i * 0.63 + post * 2;
          fxDiamond(c, tx + Math.cos(aa) * (46 + 120 * pe) * kx, ty + Math.sin(aa) * (40 + 96 * pe) * kx, 4, i % 2 ? '#ffe08a' : '#c9a3ff', aa + post * 2, 0.8 * fade);
        }
        break;
      }
      default: {
        if (tier >= 2) {
          fxRingLocal(c, tx, ty, (34 + 110 * pe) * kx, (30 + 88 * pe) * kx, col, 2.4, 0.62 * fade);
          fxRingLocal(c, tx, ty, (50 + 150 * pe) * kx, (42 + 120 * pe) * kx, col2, 1.6, 0.46 * fade);
          for (let i = 0; i < N(6); i++) {
            const aa = i * 0.8 + post * 2.2;
            fxDiamond(c, tx + Math.cos(aa) * (50 + 80 * pe) * kx, ty + Math.sin(aa) * (42 + 64 * pe) * kx, 3.4, i % 2 ? col : col2, aa + post * 2, 0.75 * fade);
          }
        } else {
          fxRingLocal(c, tx, ty, (26 + 64 * pe) * kx, (22 + 54 * pe) * kx, col2, 1.8, 0.5 * fade);
          for (let i = 0; i < N(4); i++) fxSpark(c, tx + Math.sin(i * 2.1 + post * 3) * 40 * kx, ty + Math.cos(i * 1.7) * 30 * kx, 4 + (i % 2), i % 2 ? col : col2);
        }
        break;
      }
    }
    c.restore();
  }
  // ==========================================================================
  // v17：MOVE_STYLE 配方渲染（在 slash() 中替代 generic kind 分支；弧光几何/挥砍轨迹/收招全部按武器×招式）
  // ==========================================================================
  moveRecipeFx(rec, w, a, p, kind, mv) {
    const f = this._recF;
    const c = this.ctx;
    const low = lowMotion;
    const N = (n) => (low ? Math.ceil(n * 0.32) : Math.max(1, Math.ceil(n * NORMAL_FX)));
    const e = easeOut(clamp(p, 0, 1));
    const q = 1 - p;
    const tonePal = (tone) => (MOVE_TONES[tone] || MOVE_TONES.white)();
    const baseTone = rec.tone || 'white';
    // v30：普通招式只保留第一层与每隔一层的弧光/斩线/环/星；第二层以后不再叠满，特效总量约减半。
    const halfList = (arr) => (Array.isArray(arr) && arr.length > 1 ? arr.filter((_, i) => i === 0 || i % 2 === 0) : arr);
    rec = {
      ...rec,
      arcs: halfList(rec.arcs),
      wedges: halfList(rec.wedges),
      lines: halfList(rec.lines),
      chains: halfList(rec.chains),
      zigs: halfList(rec.zigs),
      rings: halfList(rec.rings),
      stars: halfList(rec.stars),
      rays: halfList(rec.rays),
      crescents: halfList(rec.crescents),
      flames: halfList(rec.flames),
      mist: halfList(rec.mist),
    };
    // 地面（jumpcut 的落点用 air 平移到起跳高度）
    if (rec.ground) {
      c.save();
      if (rec.ground.air) c.translate(0, f.attack === 'jumpcut' ? f.y || 0 : 0);
      fxGround(c, rec.ground.x || 70, Math.max(p, 0.55), w, { big: rec.ground.big || 1.1 });
      c.restore();
    }
    // 扇面（扇）
    for (const wd of rec.wedges || []) {
      const pp = clamp(p * (wd.p || 1.4) - (wd.delay || 0), 0, 1);
      if (pp <= 0) continue;
      fxFanWedge(c, wd.x ?? 6, wd.y ?? -50, (wd.R || 108) * (0.72 + 0.28 * easeOut(pp)), wd.a0, wd.a1, fanPalette(w), (wd.alpha || 0.82) * clamp(1.5 - pp * 1.2, 0, 1), wd.ribs || 6);
    }
    // 弧光
    for (const ar of rec.arcs || []) {
      const pp = clamp(p * (ar.p || 1.02) - (ar.delay || 0), 0, 1);
      if (pp <= 0) continue;
      fxArc(c, { cx: ar.cx ?? 0, cy: ar.cy ?? -60, r: ar.r, hh: ar.hh, a0: ar.a0, a1: ar.a1, thick: ar.thick, tilt: ar.tilt || 0, pal: ar.pal || tonePal(ar.tone || baseTone), p: pp, grow: ar.grow || 3.2, alpha: ar.alpha ?? 1 });
    }
    // 月牙
    for (const cr of rec.crescents || []) {
      const pp = clamp(p * (cr.p || 1.5), 0, 1);
      if (pp <= 0) continue;
      fxCrescent(c, cr.x || 0, cr.y ?? -60, cr.r * (0.7 + 0.3 * easeOut(pp)), cr.hh * (0.7 + 0.3 * easeOut(pp)), cr.pal || tonePal(cr.tone || baseTone), cr.thick || 14, (cr.alpha ?? 0.85) * clamp(1.3 - pp * 0.8, 0, 1), cr.tilt || 0, cr.a0 ?? -1.28, cr.a1 ?? 1.28);
    }
    // 直/折线（斩线/枪线/星轨）
    for (const ln of rec.lines || []) {
      const pp = clamp(p * (ln.p || 1.5) - (ln.delay || 0), 0, 1);
      if (pp <= 0) continue;
      const ee = easeOut(pp);
      const x2 = ln.grow === false ? ln.x2 : ln.x1 + (ln.x2 - ln.x1) * ee;
      const y2 = ln.grow === false ? ln.y2 : ln.y1 + (ln.y2 - ln.y1) * ee;
      const pal = ln.color ? [ln.color, ln.color, ln.color] : tonePal(ln.tone || baseTone);
      const al = (ln.alpha ?? 1) * (1 - p * 0.35);
      if (ln.glow !== false) fxLine(c, ln.x1, ln.y1, x2, y2, pal[0], (ln.w || 2) * 5, 0.35 * al);
      fxLine(c, ln.x1, ln.y1, x2, y2, pal[1], (ln.w || 2) * 1.8, 0.7 * al);
      fxLine(c, ln.x1, ln.y1, x2, y2, pal[2], ln.w || 2, al);
    }
    // 锁链
    for (const ch of rec.chains || []) {
      const pp = clamp(p * (ch.p || 1.6), 0, 1);
      if (pp <= 0) continue;
      const ee = easeOut(pp);
      fxChain(c, ch.x1, ch.y1, ch.x1 + (ch.x2 - ch.x1) * ee, ch.y1 + (ch.y2 - ch.y1) * ee, ch.col || '#ffb15c', ch.col2 || '#ffe9c2', (ch.alpha ?? 0.85) * clamp(1.3 - pp * 0.7, 0, 1), ch.sag ?? 14, ch.links || 8);
    }
    // 电弧
    for (const z of rec.zigs || []) {
      const pp = clamp(p * (z.p || 1.7), 0, 1);
      if (pp <= 0) continue;
      const ee = easeOut(pp);
      fxZig(c, z.x1, z.y1, z.x1 + (z.x2 - z.x1) * ee, z.y1 + (z.y2 - z.y1) * ee, z.color || tonePal(z.tone || baseTone)[2], z.w || 2.2, z.amp || 12, z.seed || 3, z.n || 5);
    }
    // 环
    for (const rg of rec.rings || []) {
      const pp = clamp(p * (rg.p || 1.5) - (rg.delay || 0), 0, 1);
      if (pp <= 0) continue;
      const ee = easeOut(pp);
      const r = (rg.r || 100) * (0.32 + 0.68 * ee);
      const col = rg.color || tonePal(rg.tone || baseTone)[2];
      fxRingLocal(c, rg.x ?? 60, rg.y ?? -58, r, r * (rg.flat || 0.84), col, rg.w || 2.6, (rg.alpha ?? 0.85) * (1 - pp * 0.55));
    }
    // 星爆
    for (const st of rec.stars || []) {
      const pp = clamp(p * (st.p || 1.6), 0, 1);
      if (pp <= 0) continue;
      fxBigStar(c, st.x, st.y, (st.r || 22) * (0.5 + 0.5 * easeOut(pp)), tonePal(st.tone || baseTone)[1], tonePal(st.tone || baseTone)[2], (st.alpha ?? 0.85) * clamp(1.2 - pp * 0.6, 0, 1), p * 2);
    }
    // 日冕
    for (const ry of rec.rays || []) {
      const pp = clamp(p * (ry.p || 1.5), 0, 1);
      if (pp <= 0) continue;
      fxSunRays(c, ry.x, ry.y, (ry.r || 46) * (0.7 + 0.3 * easeOut(pp)), ry.n || 12, tonePal(ry.tone || baseTone)[2], (ry.alpha ?? 0.75) * clamp(1.25 - pp * 0.7, 0, 1), ry.rot || 0);
    }
    // 雾（配方里可写单个对象或数组）
    for (const ms of Array.isArray(rec.mist) ? rec.mist : rec.mist ? [rec.mist] : []) {
      const pp = clamp(p * (ms.p || 1.4), 0, 1);
      if (pp <= 0) continue;
      fxMist(c, ms.x, ms.y ?? -58, (ms.r || 60) * (0.7 + 0.3 * easeOut(pp)), ms.color || 'rgba(159,239,255,0.45)', (ms.alpha ?? 0.6) * clamp(1.2 - pp * 0.6, 0, 1));
    }
    // 焰光
    for (const fl of rec.flames || []) {
      const pp = clamp(p * (fl.p || 1.5), 0, 1);
      if (pp <= 0) continue;
      fxGlow(c, fl.x, fl.y ?? -50, (fl.r || 48) * (0.75 + 0.25 * easeOut(pp)), fl.color || w.color || '#ffd166', (fl.alpha ?? 0.55) * (1 - p * 0.4));
    }
    // 地尘
    if (rec.dust) fxDust(c, rec.dust.x || 76, p, tonePal(rec.dust.tone || baseTone)[1], low ? 3 : rec.dust.n || 6, rec.dust.spread || 110);
    // 碎屑/火星（lowMotion 减半）
    if (rec.shards)
      for (let i = 0; i < N(rec.shards.n || 6); i++) {
        const aa = i * 1.9 + 0.4, rr = 26 + (i % 4) * 14 + 46 * e;
        fxDiamond(c, (rec.shards.x || 90) + Math.cos(aa) * rr, (rec.shards.y ?? -60) + Math.sin(aa) * rr * 0.7, 3.2 + (i % 3) * 1.6, tonePal(rec.shards.tone || baseTone)[i % 2 ? 2 : 1], aa + p * 3, 0.85 * q);
      }
    if (rec.sparks)
      for (let i = 0; i < N(rec.sparks.n || 5); i++) {
        const aa = i * 2.3 + 0.2, rr = 20 + (i % 3) * 16 + 36 * e;
        fxSpark(c, (rec.sparks.x || 90) + Math.cos(aa) * rr, (rec.sparks.y ?? -64) + Math.sin(aa) * rr * 0.7, 5 + (i % 2) * 3, tonePal(rec.sparks.tone || baseTone)[i % 2 ? 2 : 1]);
      }
  }
  // v16：18 把武器奥义的世界空间专属演出（按武器 id 各自组合；tier 越后越满、全屏要素/二段爆发越多）。
  // 仅视觉层：不改任何命中/伤害/判定；lowMotion 时粒子数量按 N() 收敛；所有层由 f.age 驱动，无额外状态。
  // ==========================================================================
  drawUltWorld(d) {
    const c = this.ctx;
    for (const f of d.units) {
      const a = attackOf(f);
      if (!a?.ult) continue;
      const w = WEAPONS[f.weapon] || WEAPONS.katana;
      const st = ULT_STYLE[w.id];
      if (!st || st.kind === 'taito') continue; // 太刀一闪在 drawTaito / specialCut / specialBackdrop 中独立绘制
      const foe = d.units[1 - f.id];
      const dir = f.face || 1;
      const tx = foe ? foe.x : f.x + 140 * dir;
      const ty = FLOOR - (foe?.y || 0) - 62 * this.sy * this.bodyK(foe || f);
      const fk = foe ? this.bodyK(foe) : 1;
      const kx = Math.pow(fk, 0.82);
      const casterX = f.x;
      const t = f.age, wind = a.wind, live = a.live;
      const liveP = clamp((t - wind) / Math.max(0.06, live + 0.34), 0, 1);
      const hit = t >= wind - 0.015;
      const pre = clamp(t / Math.max(0.01, wind), 0, 1);
      const post = clamp((t - (wind + live + 0.1)) / 0.32, 0, 1);
      const env = clamp(1.22 - liveP, 0, 1);
      const low = lowMotion;
      const N = (n) => (low ? Math.ceil(n * 0.45) : n);
      const col = st.c1, col2 = st.c2;
      c.save();
      c.globalCompositeOperation = 'lighter';
      switch (w.id) {
        case 'fan': {
          // 回风·千羽：金羽旋涡（三圈）+ 大扇面 + 羽刃风环
          for (let i = 0; i < N(16); i++) {
            const aa = i * 0.9 + this.clock * (1.6 + (i % 3) * 0.3) + (hit ? liveP * 3.2 : 0);
            const rr = ((hit ? 40 + 150 * easeOut(liveP) : 26 + 26 * pre) + (i % 5) * 24) * kx;
            fxFeather(c, tx + Math.cos(aa) * rr, ty + Math.sin(aa) * rr * 0.74, 14 + (i % 3) * 5, aa + 1.2, i % 2 ? '#fff3c8' : '#ffd76c', 0.78 * (hit ? env : pre));
          }
          if (hit) {
            const e = easeOut(liveP);
            fxFanWedge(c, tx, ty, (130 + 110 * e) * kx, -1.05 + liveP * 0.5, 0.72 + liveP * 0.34, [rgba('#fff3c8', 0.2), rgba('#ffd76c', 0.52), '#fffbe8'], 0.55 * env, 8);
            fxRingLocal(c, tx, ty, (42 + 150 * e) * kx, (36 + 112 * e) * kx, '#ffe9a8', 3.2, 0.86 * env);
            fxRingLocal(c, tx, ty, (22 + 92 * e) * kx, (18 + 72 * e) * kx, '#ffffff', 2, 0.72 * env);
            for (let i = 0; i < N(8); i++) fxLine(c, tx + (i - 4) * 14 * kx, FLOOR - 10, tx + (i - 4) * 30 * kx + Math.sin(i) * 44, FLOOR - 6, '#fff3c8', 2, 0.42 * env);
          }
          break;
        }
        case 'onimaru': {
          // 赤焰·裂地：双火柱 + 赤焰弧 + 地面裂纹 + 双震环 + 余烬
          if (hit) {
            const e = easeOut(liveP);
            for (let i = 0; i < N(2); i++) fxPillar(c, tx + (i ? 92 : -74) * kx, FLOOR, clamp(liveP * 1.6 - i * 0.12, 0, 1), 30 * kx, (190 + i * 36) * kx, '#ff6a2a', '#ffe0a0', 0.68 * env);
            for (let i = 0; i < N(6); i++) {
              const aa = -2.8 + i * 0.5, rr = (30 + 96 * e + i * 14) * kx;
              fxLine(c, tx, FLOOR - 4, tx + Math.cos(aa) * rr, FLOOR - 4 + Math.sin(aa) * rr * 0.24, '#ff8a3a', 2.6, 0.7 * env);
            }
            fxRingLocal(c, tx, FLOOR - 4, (50 + 170 * e) * kx, (12 + 40 * e) * kx, '#ff8a3a', 3.6, 0.85 * env);
            fxRingLocal(c, tx, FLOOR - 4, (30 + 100 * e) * kx, (8 + 24 * e) * kx, '#ffe9a0', 2.4, 0.72 * env);
            for (let i = 0; i < N(12); i++) {
              const aa = i * 0.55 + 0.3, rr = (40 + ((this.clock * 200 + i * 31) % 140)) * kx;
              fxSpark(c, tx + Math.cos(aa) * rr, ty + Math.sin(aa) * rr * 0.6 - 40 * kx, 5 + (i % 3) * 2, i % 2 ? '#ffb347' : '#ffe9a0');
            }
          }
          break;
        }
        case 'karasu': {
          // 千羽·乱舞：6 道交错黑影/红弧 + 黑羽爆散 + 青绿残环
          if (hit) {
            const e = easeOut(liveP);
            for (let i = 0; i < N(6); i++) {
              const kk = clamp(liveP * 1.6 - i * 0.09, 0, 1);
              if (kk <= 0) continue;
              const aa = -2.4 + i * 0.72 + this.clock * 0.5;
              const rr = (90 + i * 12 + 70 * e) * kx;
              fxCrescent(c, tx + Math.cos(aa) * 10, ty + Math.sin(aa) * 8 - 8, rr * 0.64, rr * 0.42, ['rgba(10,16,12,0.45)', 'rgba(255,60,80,0.62)', i % 2 ? '#53ffba' : '#ff5a6a'], 16 * kx, 0.85 * env * kk, aa + 1.5, -1.1, 1.1);
            }
            for (let i = 0; i < N(14); i++) {
              const aa = i * 0.85 + liveP * 2, rr = (50 + 150 * e + (i % 4) * 26) * kx;
              fxFeather(c, tx + Math.cos(aa) * rr, ty + Math.sin(aa) * rr * 0.75 - 10, 16 + (i % 3) * 5, aa + 1.8, i % 2 ? '#12201a' : '#2a3a30', 0.85 * env);
            }
            fxRingLocal(c, tx, ty, (40 + 140 * e) * kx, (34 + 100 * e) * kx, '#53ffba', 2.6, 0.72 * env);
            fxRingLocal(c, tx, ty, (30 + 90 * e) * kx, (24 + 70 * e) * kx, '#ff5a6a', 2.2, 0.66 * env);
          }
          break;
        }
        case 'shimotsuki': {
          // 霜月·寒：巨型冰月牙 + 冰晶爆裂 + 霜雾 + 冻结环
          if (pre > 0.25 && !hit) fxMist(c, tx, ty, 84 * kx, '#9fefff66', 0.5 * pre);
          if (hit) {
            const e = easeOut(liveP);
            fxCrescent(c, tx - 8 * kx, ty, (130 + 70 * e) * kx, (120 + 60 * e) * kx, ['rgba(120,220,255,0.26)', 'rgba(170,240,255,0.72)', '#ffffff'], 34 * kx, 0.86 * env, -0.12, -1.35, 1.35);
            fxCrescent(c, tx + 10 * kx, ty - 6, (96 + 44 * e) * kx, (86 + 40 * e) * kx, ['rgba(255,255,255,0.2)', 'rgba(230,250,255,0.7)', '#ffffff'], 16 * kx, 0.82 * env, 0.16, -1.2, 1.2);
            fxMist(c, tx, ty, (130 + 60 * e) * kx, '#9fefff88', 0.6 * env);
            for (let i = 0; i < N(12); i++) {
              const aa = i * 0.52 + 0.4 + liveP, rr = (60 + 90 * e + (i % 3) * 30) * kx;
              fxDiamond(c, tx + Math.cos(aa) * rr, ty + Math.sin(aa) * rr * 0.72, 5 + (i % 3) * 2, i % 2 ? '#eaffff' : '#8feaff', aa + liveP * 2, 0.9 * env);
            }
            fxRingLocal(c, tx, ty, (70 + 160 * e) * kx, (56 + 120 * e) * kx, '#bff6ff', 3.4, 0.85 * env);
            fxRingLocal(c, tx, FLOOR - 4, (60 + 140 * e) * kx, (12 + 32 * e) * kx, '#8feaff', 2.6, 0.75 * env);
            fxRingLocal(c, tx, ty, (40 + 90 * e) * kx, (34 + 76 * e) * kx, '#ffffff', 2, 0.7 * env);
          }
          break;
        }
        case 'raikiri': {
          // 雷切·奔雷：多道落雷 + 雷环 + 电弧链 + 紫电残影
          if (hit) {
            const e = easeOut(liveP);
            for (let i = 0; i < N(5); i++) {
              const pp = clamp(liveP * 2.8 - i * 0.22, 0, 1);
              if (pp <= 0) continue;
              const px = tx + (i - 2) * 62 * kx + Math.sin(i * 3.1 + this.clock * 9) * 18;
              fxZig(c, px, 34, px + Math.sin(i * 2 + this.clock * 12) * 16, ty + (i % 2 ? 20 : -10) * kx, i % 2 ? '#e8d4ff' : '#ffffff', 3.4, 16, i + 2, 7);
              if (pp > 0.4) {
                fxRingLocal(c, px, FLOOR - 4, (26 + 60 * e) * kx, (8 + 20 * e) * kx, '#cfb0ff', 2.6, 0.8 * env);
                fxSpark(c, px, FLOOR - 8, 12 + 6 * (i % 2), '#ffffff');
              }
            }
            for (let i = 0; i < N(5); i++) {
              const aa = i * 1.25 + liveP * 3;
              fxZig(c, tx, ty, tx + Math.cos(aa) * (150 + 60 * e) * kx, ty + Math.sin(aa) * (110 + 40 * e) * kx, '#e8d4ff', 2.2, 12, i + 7, 5);
            }
            fxGlow(c, tx, ty, 140 * kx, '#e8d4ffaa', 0.55 * env);
            fxRingLocal(c, tx, ty, (50 + 170 * e) * kx, (42 + 130 * e) * kx, '#e8d4ff', 3.6, 0.85 * env);
            fxRingLocal(c, tx, ty, (30 + 100 * e) * kx, (26 + 80 * e) * kx, '#ffffff', 2.2, 0.75 * env);
          }
          break;
        }
        case 'gokuen': {
          // 焚天·震：三火柱 + 熔岩裂地 + 双焰浪 + 火星雨
          if (hit) {
            const e = easeOut(liveP);
            for (let i = 0; i < N(3); i++) fxPillar(c, tx + (i - 1) * 88 * kx, FLOOR, clamp(liveP * 1.7 - i * 0.12, 0, 1), (30 - Math.abs(i - 1) * 5) * kx, (220 + (i === 1 ? 90 : 0)) * kx, '#ff7a2a', '#ffe9a0', 0.68 * env);
            for (let k = 0; k < 2; k++) {
              const qq = clamp(liveP * 1.9 - k * 0.22, 0, 1);
              if (qq > 0) fxCrescent(c, tx - 20 + k * 46 * kx, ty - 8 - k * 16, (130 + 70 * qq) * kx, (100 + 50 * qq) * kx, ['rgba(255,150,60,0.3)', 'rgba(255,140,60,0.78)', '#fff0c8'], 26 * kx, 0.85 * env * clamp(1.25 - qq * 0.7, 0, 1), -0.2 + k * 0.4, -1.25, 1.05);
            }
            for (let i = 0; i < N(8); i++) {
              const aa = -2.8 + i * 0.5, rr = (36 + 120 * e + i * 15) * kx;
              fxLine(c, tx, FLOOR - 4, tx + Math.cos(aa) * rr, FLOOR - 4 + Math.sin(aa) * rr * 0.22, i % 2 ? '#ffb347' : '#ff6a2a', 3, 0.72 * env);
            }
            fxRingLocal(c, tx, FLOOR - 4, (56 + 190 * e) * kx, (14 + 44 * e) * kx, '#ff8a2e', 4, 0.86 * env);
            fxRingLocal(c, tx, ty, (50 + 160 * e) * kx, (44 + 124 * e) * kx, '#ffe9a0', 3, 0.8 * env);
            for (let i = 0; i < N(16); i++) {
              const aa = i * 0.5 + liveP * 2, rr = (44 + 170 * e + (i % 4) * 26) * kx;
              fxSpark(c, tx + Math.cos(aa) * rr, ty + Math.sin(aa) * rr * 0.7 - 30 * kx - ((this.clock * 80 + i * 23) % 60), 5 + (i % 3) * 2, i % 2 ? '#ffb347' : '#ffe9a0');
            }
          }
          break;
        }
        case 'eclipse': {
          // 蚀日·天罚：虚空裂隙 + 多道蚀日剑气/光柱 + 紫金环
          if (hit) {
            const e = easeOut(liveP);
            for (let i = 0; i < N(3); i++) {
              const pp = clamp(liveP * 2.4 - i * 0.3, 0, 1);
              if (pp <= 0) continue;
              const px = tx + (i - 1) * 110 * kx, py = ty - 20 + (i - 1) * 16, L = (120 + 100 * e) * kx * easeOut(pp);
              c.save();
              c.globalCompositeOperation = 'source-over';
              c.globalAlpha = 0.82 * env * pp;
              c.strokeStyle = '#1a0c2e';
              c.lineWidth = 16 * kx;
              c.lineCap = 'round';
              c.beginPath();
              c.moveTo(px - 30 * kx, py - L);
              c.quadraticCurveTo(px + 16 * kx, py, px - 18 * kx, py + L);
              c.stroke();
              c.restore();
              c.save();
              c.globalCompositeOperation = 'lighter';
              c.globalAlpha = 0.92 * env * pp;
              c.strokeStyle = '#ffe08a';
              c.lineWidth = 2.4;
              c.beginPath();
              c.moveTo(px - 30 * kx, py - L);
              c.quadraticCurveTo(px + 16 * kx, py, px - 18 * kx, py + L);
              c.stroke();
              c.restore();
            }
            for (let i = 0; i < N(2); i++) fxPillar(c, tx + (i ? 78 : -66) * kx, FLOOR, clamp(liveP * 1.7 - i * 0.2, 0, 1), 24 * kx, (240 + i * 40) * kx, '#7a3bd6', '#ffe08a', 0.62 * env);
            fxCrescent(c, tx, ty, (104 + 76 * e) * kx, (90 + 60 * e) * kx, ['rgba(140,80,220,0.25)', 'rgba(180,120,255,0.7)', '#ffe08a'], 26 * kx, 0.84 * env, -0.28, -1.2, 1.05);
            fxCrescent(c, tx + 14 * kx, ty - 6, (80 + 50 * e) * kx, (68 + 44 * e) * kx, ['rgba(255,224,138,0.28)', 'rgba(255,224,138,0.75)', '#fffbe8'], 16 * kx, 0.86 * env, 0.24, -1.0, 0.95);
            fxRingLocal(c, tx, ty, (46 + 150 * e) * kx, (40 + 118 * e) * kx, '#ffe08a', 3.4, 0.86 * env);
            fxRingLocal(c, tx, ty, (30 + 100 * e) * kx, (26 + 80 * e) * kx, '#b58bff', 2.8, 0.8 * env);
            for (let i = 0; i < N(10); i++) {
              const aa = i * 0.63 + liveP * 2, rr = (50 + 130 * e + (i % 3) * 24) * kx;
              fxDiamond(c, tx + Math.cos(aa) * rr, ty + Math.sin(aa) * rr * 0.74, 4 + (i % 2), i % 2 ? '#ffe08a' : '#c9a3ff', aa + liveP * 2, 0.86 * env);
            }
          }
          break;
        }
        case 'meiyaku': {
          // 冥狱·轮回：锁链旋涡 + 暗紫环 + 魂火
          if (hit) {
            const e = easeOut(liveP);
            for (let i = 0; i < N(10); i++) {
              const aa = i * (TAU / 10) + this.clock * 2.4 + liveP * 1.8;
              const r0 = 30 * kx, r1 = (90 + 120 * e + (i % 3) * 26) * kx;
              fxChain(c, tx + Math.cos(aa) * r0, ty + Math.sin(aa) * r0 * 0.8, tx + Math.cos(aa + 0.8) * r1, ty + Math.sin(aa + 0.8) * r1 * 0.8, i % 2 ? '#b07cff' : '#ffb15c', '#e9dcff', 0.78 * env, 16, 8);
            }
            for (let i = 0; i < N(6); i++) {
              const aa = i * 1.05 + liveP * 2.4, rr = (60 + 110 * e) * kx;
              fxGlow(c, tx + Math.cos(aa) * rr, ty + Math.sin(aa) * rr * 0.76, 24 * kx, i % 2 ? '#b07cffaa' : '#ffb15ccc', 0.66 * env);
            }
            fxMist(c, tx, ty, 120 * kx, '#6a3bb088', 0.55 * env);
            fxRingLocal(c, tx, ty, (60 + 170 * e) * kx, (50 + 130 * e) * kx, '#b07cff', 3.8, 0.86 * env);
            fxRingLocal(c, tx, ty, (36 + 110 * e) * kx, (30 + 86 * e) * kx, '#ffb15c', 2.4, 0.72 * env);
            fxRingLocal(c, tx, FLOOR - 4, (70 + 160 * e) * kx, (12 + 34 * e) * kx, '#7a4bd6', 3, 0.75 * env);
          }
          break;
        }
        case 'eclipseTrue': {
          // 蚀日·终焉：黑洞坍缩 + 巨型黑金剑弧 + 金色裂隙 + 二段金白大爆
          const e = easeOut(liveP);
          const bh = hit ? 1 : pre;
          const br = (hit ? 46 + 66 * e : 20 + 26 * pre) * kx;
          fxGlow(c, tx, ty, br * 4.2, '#ffe08a99', 0.5 * Math.min(1, bh * 1.3) * (hit ? env : 1));
          c.save();
          c.globalCompositeOperation = 'source-over';
          c.globalAlpha = 0.94 * Math.min(1, bh * 1.3);
          c.fillStyle = '#05030c';
          c.beginPath();
          c.arc(tx, ty, br, 0, TAU);
          c.fill();
          c.restore();
          fxRingLocal(c, tx, ty, br * 1.32, br * 1.32 * 0.86, '#ffe08a', 4, 0.92 * Math.min(1, bh * 1.4) * (hit ? env : 1));
          fxRingLocal(c, tx, ty, br * 1.72, br * 1.72 * 0.86, '#b58bff', 2.4, 0.72 * Math.min(1, bh * 1.4) * (hit ? env : 1));
          fxSunRays(c, tx, ty, br * 2.6, 16, '#ffe08a', 0.55 * (hit ? env : 0.4 + 0.5 * pre), this.clock * 1.2);
          for (let i = 0; i < N(14); i++) {
            const aa = i * 0.45 + this.clock * 0.8;
            fxLine(c, tx + Math.cos(aa) * br * 3.4, ty + Math.sin(aa) * br * 3.4 * 0.8, tx + Math.cos(aa) * br * 1.5, ty + Math.sin(aa) * br * 1.5 * 0.8, i % 2 ? '#ffe08a' : '#b58bff', 2, hit ? 0.58 * env : 0.4 * pre);
          }
          if (hit) {
            fxCrescent(c, tx - 14 * kx, ty, (150 + 60 * e) * kx, (130 + 50 * e) * kx, ['rgba(40,24,70,0.7)', 'rgba(255,224,138,0.75)', '#fffbe8'], 42 * kx, 0.86 * env, -0.3, -1.32, 1.05);
            fxCrescent(c, tx + 16 * kx, ty + 6, (118 + 40 * e) * kx, (100 + 34 * e) * kx, ['rgba(255,224,138,0.3)', 'rgba(255,236,180,0.8)', '#ffffff'], 24 * kx, 0.86 * env, 0.28, -1.05, 0.9);
            for (let i = 0; i < N(4); i++) {
              const aa = -1.2 + i * 0.7, L = (140 + 80 * e) * kx;
              fxZig(c, tx + Math.cos(aa) * 30 * kx, ty + Math.sin(aa) * 20, tx + Math.cos(aa) * L, ty + Math.sin(aa) * L * 0.8, '#ffe08a', 2.8, 14, i + 3, 6);
            }
            for (let i = 0; i < N(2); i++) fxPillar(c, tx + (i ? 94 : -84) * kx, FLOOR, clamp(liveP * 1.6 - i * 0.18, 0, 1), 26 * kx, 300 * kx, '#b58bff', '#ffe08a', 0.6 * env);
            if (post > 0) {
              const pe = easeOut(post);
              fxGlow(c, tx, ty, (150 + 180 * pe) * kx, '#ffe08acc', 0.72 * (1 - pe * 0.6));
              fxRingLocal(c, tx, ty, (74 + 230 * pe) * kx, (60 + 180 * pe) * kx, '#fffbe8', 4.2, 0.9 * (1 - pe * 0.7));
              fxRingLocal(c, tx, ty, (110 + 320 * pe) * kx, (90 + 250 * pe) * kx, '#ffe08a', 2.8, 0.75 * (1 - pe * 0.7));
              for (let i = 0; i < N(16); i++) {
                const aa = i * 0.72 + 0.2, rr = (60 + 270 * pe) * kx;
                fxDiamond(c, tx + Math.cos(aa) * rr, ty + Math.sin(aa) * rr * 0.78, 5 + (i % 3) * 2, i % 2 ? '#fffbe8' : '#ffe08a', aa + pe, 0.9 * (1 - pe * 0.55));
              }
            }
          }
          break;
        }
        case 'onibi': {
          // 鬼灯·穿魂：贯穿全屏的多段长枪线 + 鬼火 + 枪尖星爆 + 多段枪影
          if (hit) {
            const e = easeOut(liveP);
            for (let i = 0; i < N(3); i++) {
              const pp = clamp(liveP * 2.6 - i * 0.18, 0, 1);
              if (pp <= 0) continue;
              const L = (480 + 130 * i) * kx * easeOut(pp), yy = ty + (i - 1) * 13 * kx;
              for (const [lw, cc, al] of [[20, 'rgba(127,255,224,0.16)', 0.8], [8, 'rgba(127,255,224,0.58)', 0.9], [2.4, '#ffffff', 1]]) {
                c.save();
                c.globalAlpha = al * env * (i === 0 ? 1 : 0.72);
                c.strokeStyle = cc;
                c.lineWidth = lw;
                c.lineCap = 'round';
                c.beginPath();
                c.moveTo(tx - L, yy + (i - 1) * 6);
                c.lineTo(tx + L, yy - (i - 1) * 6);
                c.stroke();
                c.restore();
              }
              if (pp > 0.5) fxGlow(c, tx + dir * 60 * kx, yy, 64 * kx, '#7fffe0aa', 0.6 * env);
            }
            for (let i = 0; i < N(7); i++) {
              const aa = i * 0.9 + liveP * 2, rr = (50 + 130 * e + (i % 3) * 26) * kx;
              fxGlow(c, tx + Math.cos(aa) * rr, ty + Math.sin(aa) * rr * 0.72, 20 * kx, i % 2 ? '#7fffe088' : '#fff6c088', 0.6 * env);
              fxDiamond(c, tx + Math.cos(aa) * rr, ty + Math.sin(aa) * rr * 0.72, 5 + (i % 3), i % 2 ? '#7fffe0' : '#fff6c0', aa + liveP * 2, 0.86 * env);
            }
            fxBigStar(c, tx, ty, (80 + 90 * e) * kx, '#7fffe0', '#ffffff', 0.92 * env, this.clock * 2);
            fxRingLocal(c, tx, ty, (46 + 170 * e) * kx, (40 + 130 * e) * kx, '#7fffe0', 3.4, 0.86 * env);
            fxRingLocal(c, tx, ty, (30 + 100 * e) * kx, (26 + 80 * e) * kx, '#ffffff', 2.4, 0.72 * env);
            for (let i = 0; i < N(4); i++) fxPillar(c, tx + (i - 1.5) * 46 * kx, FLOOR, clamp(liveP * 1.6 - i * 0.1, 0, 1), 14 * kx, 150 * kx, '#2bd6b8', '#d6fff8', 0.55 * env);
          }
          break;
        }
        case 'rekkigan': {
          // 裂岩·崩山：岩刺/岩柱依次喷起 + 震环 + 碎石尘 + 地裂
          if (hit) {
            const e = easeOut(liveP);
            for (let i = 0; i < N(6); i++) {
              const pp = clamp(liveP * 2.8 - i * 0.12, 0, 1);
              fxSpike(c, tx + (i - 2.5) * 52 * kx, FLOOR, pp, (70 + (i % 3) * 38) * kx, (20 + (i % 2) * 8) * kx, '#8a6a4a', '#ffcf8a', 0.95 * env);
            }
            for (let i = 0; i < N(6); i++) {
              const aa = -2.8 + i * 0.5;
              fxLine(c, tx, FLOOR - 3, tx + Math.cos(aa) * (70 + 100 * e), FLOOR - 3 + Math.sin(aa) * 14, '#ffcf8a', 2.6, 0.72 * env);
            }
            for (let i = 0; i < N(10); i++) {
              const aa = i * 0.64 + 0.2, rr = (30 + 130 * e + (i % 3) * 26) * kx;
              fxDiamond(c, tx + Math.cos(aa) * rr, FLOOR - 12 - Math.abs(Math.sin(aa)) * (50 + 110 * e) * (1 - e * 0.4) - (i % 3) * 16, 5 + (i % 3) * 2, i % 2 ? '#c98b5a' : '#ffe0b0', aa + liveP * 2, 0.9 * env);
            }
            fxRingLocal(c, tx, FLOOR - 4, (60 + 190 * e) * kx, (14 + 46 * e) * kx, '#ffcf8a', 4, 0.86 * env);
            fxRingLocal(c, tx, FLOOR - 4, (36 + 110 * e) * kx, (9 + 26 * e) * kx, '#fff0c8', 2.6, 0.76 * env);
            fxRingLocal(c, tx, FLOOR - 4, (90 + 260 * e) * kx, (18 + 56 * e) * kx, '#c98b5a', 2.4, 0.55 * env);
            c.save();
            c.globalCompositeOperation = 'source-over';
            c.globalAlpha = 0.34 * env;
            c.fillStyle = '#3a2a1e';
            c.beginPath();
            c.ellipse(tx, FLOOR - 2, (90 + 160 * e) * kx, 22 + 12 * e, 0, 0, TAU);
            c.fill();
            c.restore();
          }
          break;
        }
        case 'shimohane': {
          // 霜羽·箭雨：多波箭雨 + 冰环 + 巨大冰箭 + 箭羽风暴
          if (hit) {
            const e = easeOut(liveP);
            for (let i = 0; i < N(12); i++) {
              const pp = clamp(liveP * 3.0 - (i % 4) * 0.16 - Math.floor(i / 4) * 0.1, 0, 1);
              if (pp <= 0) continue;
              const px = tx + ((i % 6) - 2.5) * 40 * kx + Math.sin(i * 2.3) * 18;
              const yy = 20 + (FLOOR - 16 - 20) * easeOut(pp);
              fxArrowFall(c, px, yy, 1, 30 * kx, i % 2 ? '#bfe9ff' : '#ffffff', '#7fe6ff', 0.9 * env * (1 - Math.max(0, pp - 0.9) * 8));
            }
            fxBeam(c, casterX + dir * 24 * kx, ty, tx + dir * 230 * kx, ty, '#bfe9ff', '#ffffff', 15 * kx, 0.88 * env, true);
            fxBeam(c, casterX + dir * 24 * kx, ty, tx + dir * 230 * kx, ty, '#7fe6ff', '#ffffff', 4 * kx, 0.9 * env, false);
            for (let i = 0; i < N(10); i++) {
              const aa = i * 0.65 + liveP * 2, rr = (50 + 140 * e + (i % 3) * 24) * kx;
              fxFeather(c, tx + Math.cos(aa) * rr, ty + Math.sin(aa) * rr * 0.72, 15 + (i % 3) * 4, aa + 1.4, i % 2 ? '#eaffff' : '#bfe9ff', 0.82 * env);
            }
            fxRingLocal(c, tx, ty, (50 + 170 * e) * kx, (42 + 130 * e) * kx, '#bfe9ff', 3.4, 0.86 * env);
            fxRingLocal(c, tx, ty, (30 + 100 * e) * kx, (26 + 80 * e) * kx, '#ffffff', 2.2, 0.76 * env);
            fxRingLocal(c, tx, FLOOR - 4, (70 + 160 * e) * kx, (12 + 32 * e) * kx, '#7fe6ff', 2.8, 0.7 * env);
            fxMist(c, tx, ty, 110 * kx, '#bfe9ff88', 0.5 * env);
          }
          break;
        }
        case 'yofukuro': {
          // 夜枭·旋舞：双镰旋风 + 红色残影 + 血羽/花瓣 + 多段环
          if (hit) {
            const e = easeOut(liveP);
            for (let k = 0; k < 2; k++) {
              const aa = -1.4 + k * Math.PI + this.clock * 9 + liveP * 2;
              const R = (150 + 70 * e) * kx;
              fxCrescent(c, tx + Math.cos(aa) * 26 * kx, ty + Math.sin(aa) * 18, R * 0.72, R * 0.42, ['rgba(20,8,12,0.45)', 'rgba(255,90,110,0.55)', k ? '#ffd0d8' : '#ff8a98'], 22 * kx, 0.86 * env, aa + 1.57, -1.25, 1.25);
            }
            for (let i = 0; i < N(14); i++) {
              const aa = i * 0.78 + this.clock * (3.4 + (i % 3) * 0.5), rr = (46 + 120 * e + (i % 4) * 26) * kx;
              fxFeather(c, tx + Math.cos(aa) * rr, ty + Math.sin(aa) * rr * 0.76 - 6, 15 + (i % 3) * 5, aa + 1.8 + liveP * 2, i % 2 ? '#ff8a98' : '#ffd0d8', 0.88 * env);
            }
            for (let i = 0; i < 3; i++) {
              const pp = clamp(liveP * 2.4 - i * 0.2, 0, 1);
              if (pp > 0) fxRingLocal(c, tx, ty, (40 + i * 20 + 170 * e) * kx, (34 + i * 16 + 130 * e) * kx, i % 2 ? '#ff8a98' : '#ffd0d8', 3.2 - i * 0.5, 0.8 * env * (1 - i * 0.15));
            }
            fxRingLocal(c, tx, FLOOR - 4, (60 + 150 * e) * kx, (12 + 34 * e) * kx, '#ff5a6a', 3, 0.75 * env);
            fxMist(c, tx, ty, 110 * kx, '#ff6a7a66', 0.5 * env);
          }
          break;
        }
        case 'suzaku': {
          // 铜雀·万箭：齿轮环 + 连弩箭幕（两波）+ 机括火花 + 铜屑
          if (hit) {
            const e = easeOut(liveP);
            for (let i = 0; i < N(2); i++) {
              const rr = (64 + i * 34 + 50 * e) * kx, rot = this.clock * (i ? -7 : 9) + liveP * 4;
              fxGearShape(c, tx + (i ? 70 : -64) * kx, ty - 12 + (i ? -20 : 16), rr, rot, '#e8b955', '#fff2c8', 0.88 * env);
            }
            c.save();
            c.translate(tx, ty);
            c.scale(dir, 1);
            for (let i = 0; i < N(10); i++) {
              const pp = clamp(liveP * 3.2 - (i % 5) * 0.14 - Math.floor(i / 5) * 0.2, 0, 1);
              if (pp <= 0) continue;
              const yy = ((i % 5) - 2) * 15 * kx;
              const xx = (-230 + 420 * easeOut(pp)) * kx;
              fxArrow(c, xx, yy, w, { big: false, kind: i % 2 ? 'bolt' : 'arrow', alpha: 0.9 * env * clamp(1.3 - pp, 0, 1), trail: 44 });
            }
            c.restore();
            for (let i = 0; i < N(10); i++) {
              const aa = i * 0.63 + liveP * 2, rr = (50 + 140 * e + (i % 3) * 24) * kx;
              fxSpark(c, tx + Math.cos(aa) * rr, ty + Math.sin(aa) * rr * 0.72, 5 + (i % 2) * 3, i % 2 ? '#e8b955' : '#d8ffe8');
            }
            fxRingLocal(c, tx, ty, (46 + 170 * e) * kx, (40 + 130 * e) * kx, '#e8b955', 3.4, 0.86 * env);
            fxRingLocal(c, tx, ty, (30 + 100 * e) * kx, (26 + 80 * e) * kx, '#d8ffe8', 2.2, 0.72 * env);
            for (let i = 0; i < N(5); i++) fxZig(c, tx + (i - 2) * 44 * kx, ty - 20, tx + (i - 2) * 52 * kx, ty + 30 * kx, '#e8b955', 2.2, 10, i + 4, 5);
          }
          break;
        }
        case 'ryusei': {
          // 陨星·坠：多颗陨石坠落 + 方天戟贯地 + 星环 + 大爆炸
          for (let i = 0; i < N(4); i++) {
            const pp = hit ? clamp(liveP * 2.4 - i * 0.16, 0, 1) : clamp(pre * 0.6 - i * 0.08, 0, 1);
            if (pp <= 0) continue;
            const lx = tx + (i - 1.5) * 88 * kx;
            const startX = lx - 240 + i * 50, startY = 20;
            const x = startX + (lx - startX) * easeOut(pp), y = startY + (FLOOR - 14 - startY) * easeOut(pp);
            fxMeteor(c, x, y, pp, (24 + (i % 2) * 10) * kx, '#c39bff', '#fff1c1', 0.95 * (1 - Math.max(0, pp - 0.92) * 10));
          }
          if (hit) {
            const e = easeOut(liveP);
            fxBeam(c, tx, 30, tx, FLOOR - 8, '#c39bff', '#fff1c1', 13 * kx, 0.8 * env, true);
            fxBigStar(c, tx, ty, (86 + 96 * e) * kx, '#c39bff', '#ffffff', 0.92 * env, this.clock * 1.6);
            fxRingLocal(c, tx, ty, (50 + 170 * e) * kx, (42 + 130 * e) * kx, '#c39bff', 3.6, 0.86 * env);
            fxRingLocal(c, tx, FLOOR - 4, (70 + 200 * e) * kx, (14 + 46 * e) * kx, '#fff1c1', 3.4, 0.86 * env);
            for (let i = 0; i < N(14); i++) {
              const aa = i * 0.56 + 0.3, rr = (40 + 150 * e + (i % 3) * 26) * kx;
              fxDiamond(c, tx + Math.cos(aa) * rr, ty + Math.sin(aa) * rr * 0.72, 4 + (i % 3) * 2, i % 2 ? '#f2e8ff' : '#c39bff', aa + liveP * 2, 0.88 * env);
            }
            if (post > 0) {
              const pe = easeOut(post);
              fxGlow(c, tx, FLOOR - 40, (120 + 160 * pe) * kx, '#fff1c1aa', 0.7 * (1 - pe * 0.5));
              fxRingLocal(c, tx, FLOOR - 4, (90 + 230 * pe) * kx, (18 + 56 * pe) * kx, '#fff1c1', 3.6, 0.86 * (1 - pe * 0.65));
            }
          }
          break;
        }
        case 'kyuyu': {
          // 九幽·震狱：三重震地 + 青焰鬼火柱 + 裂纹 + 双震环
          if (hit) {
            const e = easeOut(liveP);
            for (let i = 0; i < N(3); i++) {
              const pp = clamp(liveP * 2.6 - i * 0.22, 0, 1);
              if (pp <= 0) continue;
              const rr = 30 + 140 * easeOut(pp);
              fxRingLocal(c, tx, FLOOR - 4, rr * kx, rr * 0.24 * kx, i === 1 ? '#d8fff8' : '#6ff2c8', 3.6 - i * 0.6, 0.86 * env * (1 - Math.max(0, pp - 0.8)));
              fxRingLocal(c, tx, FLOOR - 4, rr * 0.62 * kx, rr * 0.16 * kx, '#ffffff', 2, 0.72 * env * (1 - Math.max(0, pp - 0.8)));
            }
            for (let i = 0; i < N(3); i++) fxPillar(c, tx + (i - 1) * 86 * kx, FLOOR, clamp(liveP * 1.7 - i * 0.14, 0, 1), 22 * kx, (210 + i * 40) * kx, '#2bd6b8', '#d8fff8', 0.62 * env);
            for (let i = 0; i < N(6); i++) {
              const aa = -2.8 + i * 0.52;
              fxLine(c, tx, FLOOR - 3, tx + Math.cos(aa) * (66 + 110 * e), FLOOR - 3 + Math.sin(aa) * 14, '#6ff2c8', 2.6, 0.72 * env);
            }
            for (let i = 0; i < N(10); i++) {
              const aa = i * 0.64 + 0.25, rr = (40 + 130 * e + (i % 3) * 24) * kx;
              fxDiamond(c, tx + Math.cos(aa) * rr, FLOOR - 16 - Math.abs(Math.sin(aa)) * (60 + 90 * e), 4 + (i % 3) * 2, i % 2 ? '#6ff2c8' : '#d8fff8', aa + liveP * 2, 0.86 * env);
            }
            c.save();
            c.globalCompositeOperation = 'source-over';
            c.globalAlpha = 0.32 * env;
            c.fillStyle = '#05100f';
            c.beginPath();
            c.ellipse(tx, FLOOR - 2, (90 + 170 * e) * kx, 20 + 12 * e, 0, 0, TAU);
            c.fill();
            c.restore();
          }
          break;
        }
        case 'amaterasu': {
          // 天照·日蚀：日珥光柱 + 多道日轮剑气 + 金白大爆 + 日环 + 二段日珥爆闪/火雨（最华丽）
          const e = easeOut(liveP);
          if (!hit) {
            for (let i = 0; i < N(14); i++) {
              const aa = i * 0.45 + this.clock * 2, rr = (160 - 90 * pre + (i % 3) * 22) * kx;
              fxDiamond(c, tx + Math.cos(aa) * rr, ty - 60 * kx + Math.sin(aa) * rr * 0.6, 4 + (i % 2), i % 2 ? '#ffe27a' : '#fffbe8', aa + pre * 2, 0.85 * pre);
            }
            fxGlow(c, tx, ty - 40 * kx, (70 + 70 * pre) * kx, '#ffe27acc', 0.7 * pre);
            fxRingLocal(c, tx, ty, (40 + 60 * pre) * kx, (36 + 50 * pre) * kx, '#ffe27a', 2.6, 0.7 * pre);
          }
          if (hit) {
            for (let i = 0; i < N(3); i++) {
              const pp = clamp(liveP * 2.0 - i * 0.14, 0, 1);
              if (pp <= 0) continue;
              fxPillar(c, tx + (i - 1) * 74 * kx, FLOOR, easeOut(pp), (30 - Math.abs(i - 1) * 6) * kx, 470 * kx, i === 1 ? '#fffbe8' : '#ffe27a', '#ffffff', (i === 1 ? 0.72 : 0.52) * env);
            }
            for (let i = 0; i < 3; i++) {
              const pp = clamp(liveP * 2.8 - i * 0.2, 0, 1);
              if (pp <= 0) continue;
              fxCrescent(c, tx - 18 + i * 16 * kx, ty - 8 + (i - 1) * 22 * kx, (150 + 100 * easeOut(pp)) * kx, (110 + 70 * easeOut(pp)) * kx, ['rgba(255,226,122,0.24)', 'rgba(255,226,122,0.75)', '#fffbe8'], 26 * kx, 0.88 * env * clamp(1.2 - pp * 0.7, 0, 1), -0.34 + i * 0.3, -1.3, 1.1);
            }
            fxGlow(c, tx, ty, (140 + 150 * e) * kx, '#fffbe8cc', 0.58 * env);
            fxRingLocal(c, tx, ty, (60 + 190 * e) * kx, (50 + 150 * e) * kx, '#fffbe8', 4.4, 0.9 * env);
            fxRingLocal(c, tx, ty, (86 + 260 * e) * kx, (70 + 200 * e) * kx, '#ffe27a', 3.2, 0.86 * env);
            fxRingLocal(c, tx, ty, (120 + 340 * e) * kx, (96 + 260 * e) * kx, '#ffab39', 2.4, 0.66 * env);
            fxBigStar(c, tx, ty, (100 + 130 * e) * kx, '#ffe27a', '#ffffff', 0.95 * env, this.clock * 1.8);
            fxSunRays(c, tx, ty, (130 + 110 * e) * kx, 24, '#fff6c8', 0.7 * env, this.clock * 1.4);
            for (let i = 0; i < N(18); i++) {
              const aa = i * 0.55 + 0.2, rr = (50 + 200 * e + (i % 4) * 26) * kx;
              fxDiamond(c, tx + Math.cos(aa) * rr, ty + Math.sin(aa) * rr * 0.72, 5 + (i % 3) * 2, i % 2 ? '#fffbe8' : '#ffe27a', aa + liveP * 3, 0.9 * env);
            }
            for (let i = 0; i < N(7); i++) {
              const aa = -2.7 + i * 0.5, rr = (70 + 140 * e) * kx;
              fxLine(c, tx + Math.cos(aa) * 40 * kx, FLOOR - 20, tx + Math.cos(aa) * rr, FLOOR - 24 + Math.sin(aa) * 70 * kx, i % 2 ? '#ffab39' : '#ffe27a', 3, 0.7 * env);
            }
            if (post > 0) {
              const pe = easeOut(post);
              fxGlow(c, tx, ty, (150 + 190 * pe) * kx, '#fffbe8cc', 0.62 * (1 - pe * 0.6));
              fxRingLocal(c, tx, ty, (80 + 250 * pe) * kx, (64 + 200 * pe) * kx, '#ffffff', 4, 0.9 * (1 - pe * 0.7));
              fxRingLocal(c, tx, ty, (120 + 360 * pe) * kx, (96 + 280 * pe) * kx, '#ffe27a', 3, 0.8 * (1 - pe * 0.7));
              fxSunRays(c, tx, ty, (160 + 180 * pe) * kx, 28, '#fff6c8', 0.6 * (1 - pe * 0.6), this.clock * 2.4);
              for (let i = 0; i < N(14); i++) {
                const aa = i * 0.52 + 0.1, rr = (70 + 300 * pe) * kx;
                fxDiamond(c, tx + Math.cos(aa) * rr, ty + Math.sin(aa) * rr * 0.78, 5 + (i % 3) * 2, i % 2 ? '#fffbe8' : '#ffab39', aa + pe * 2, 0.9 * (1 - pe * 0.55));
              }
            }
          }
          break;
        }
        default:
          break;
      }
      // v17：二段/余韵（post 命中后 0.1s 起 0..1；L10–L16 专属二段 + L6–L9 余韵环 + L1–L5 收招余韵）
      this.drawUltSecond(c, f, w, st, foe, kx, col, col2, post, st.tier || 1, liveP, env);
      c.restore();
    }
  }
  // ===== v16：太刀「月影一闪」世界空间专用绘制（细白横断一闪 + 月环 + 延迟月牙/星爆 + 墨银飞散）=====
  drawTaito(c) {
    const q = this.taito;
    if (!q) return;
    const kx = Math.pow(q.k || 1, 0.82);
    const y = q.y;
    // v17：① 原位 → 背后的银色极细贯穿线（消失→现身轨迹；命中后短暂保留）
    const tr = clamp(1 - q.t / 0.5, 0, 1);
    if (tr > 0) {
      const ex = q.fromX + (q.toX - q.fromX) * clamp(q.t / 0.11, 0, 1);
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (const [lw, col, al] of [[9, 'rgba(160,200,255,0.14)', 0.85], [3, 'rgba(220,238,255,0.58)', 0.95], [1.1, '#ffffff', 1]]) {
        c.globalAlpha = al * tr * (lowMotion ? 0.7 : 1);
        c.strokeStyle = col;
        c.lineWidth = lw;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(q.fromX, y - 1);
        c.lineTo(ex, y - 2);
        c.stroke();
      }
      c.restore();
    }
    if (!q.fired) {
      // 背后现身、0.13s 蓄势：刀锋聚光 + 冷环 + 衣带残影（青色飘带拖尾）
      const a = clamp(1 - q.t / 0.2, 0, 1);
      const back = -(q.face || 1);
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const lx = q.toX + back * (26 + i * 16), ly = y + 12 + i * 9;
        c.globalAlpha = (0.5 - i * 0.1) * (0.5 + 0.5 * a);
        c.strokeStyle = i === 1 ? '#bff8f0' : '#4fe6d8';
        c.lineWidth = 5 - i * 1.2;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(lx, ly);
        c.quadraticCurveTo(lx + back * (26 + 10 * Math.sin(q.t * 20 + i)), ly - 8 - i * 3, lx + back * (52 + i * 8), ly + 5 - i * 4);
        c.stroke();
      }
      fxGlow(c, q.toX + 30 * q.face, y, 72 * kx, '#cfe6ffcc', 0.3 + 0.28 * a);
      fxRingLocal(c, q.toX - 10 * q.face, y, 44 * kx, 44 * kx, '#eaf6ff', 2, 0.6 * a + 0.22);
      fxRingLocal(c, q.toX - 10 * q.face, y, 68 * kx, 68 * kx, '#8fa8d8', 1.3, 0.42 * a + 0.18);
      fxLine(c, q.toX - 74 * q.face, y, q.toX + 54 * q.face, y - 2, '#eaf6ff', 1.6, 0.42 + 0.3 * a);
      c.restore();
      return;
    }
    const b = this.moonBurst;
    if (!b) return;
    const bt = b.t, life = b.life;
    const fade = clamp(1 - (bt - life * 0.32) / (life * 0.68), 0, 1);
    const x = b.x, cy = b.y, kk = Math.pow(b.k || 1, 0.42);
    c.save();
    // 1) 月盘 + 月环 + 月牙（延迟 0.04s 展开）
    const mq = clamp((bt - 0.04) / 0.32, 0, 1);
    if (mq > 0) {
      const e = easeOut(mq);
      const r = (74 + 66 * e) * kk;
      c.save();
      c.globalCompositeOperation = 'lighter';
      fxGlow(c, x, cy, r * 1.8, '#dfeeff66', 0.28 * fade);
      c.globalAlpha = 0.14 * fade;
      c.fillStyle = '#eaf3ff';
      c.beginPath();
      c.arc(x, cy, r * 0.62, 0, TAU);
      c.fill();
      c.restore();
      c.save();
      c.globalCompositeOperation = 'lighter';
      fxRingLocal(c, x, cy, r * 1.24, r * 1.24 * 0.86, '#ffffff', 2.4, 0.82 * fade);
      fxRingLocal(c, x, cy, r * 1.64, r * 1.64 * 0.86, '#9fc4ff', 1.6, 0.56 * fade);
      fxRingLocal(c, x, cy, r * 2.06, r * 2.06 * 0.86, '#6f8fd0', 1.2, 0.38 * fade);
      fxCrescent(c, x - 10 * kk, cy, r * 1.02, r * 1.02, ['rgba(160,200,255,0.2)', 'rgba(215,235,255,0.85)', '#ffffff'], 16 * kk, 0.9 * fade);
      c.restore();
    }
    // 2) 主斩线：极细白/银，0.11s 内横断展开（比普通月牙更细更利落），随后收细淡出
    const cq = clamp(bt / 0.11, 0, 1);
    if (cq > 0) {
      const len = (340 + 36 * kk) * kk * easeOut(cq);
      const tilt = -0.07, dx = Math.cos(tilt), dy = Math.sin(tilt);
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (const [lw, col, al] of [[12, 'rgba(150,190,255,0.14)', 0.9], [4.6, 'rgba(200,228,255,0.5)', 0.95], [1.8, '#ffffff', 1]]) {
        c.globalAlpha = (lowMotion ? 0.62 : 0.96) * al * fade;
        c.strokeStyle = col;
        c.lineWidth = lw * (0.68 + 0.32 * kk);
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(x - dx * len, cy - dy * len);
        c.lineTo(x + dx * len, cy + dy * len);
        c.stroke();
      }
      // 副刀锋残光（稍斜的细线，强化「一闪」的锋利感）
      c.globalAlpha = (lowMotion ? 0.4 : 0.7) * fade;
      c.strokeStyle = '#bfe9ff';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(x - 250 * kk * easeOut(cq), cy + 14 * kk);
      c.lineTo(x + 280 * kk * easeOut(cq), cy - 12 * kk);
      c.stroke();
      c.restore();
      if (!lowMotion)
        for (let i = 0; i < 16; i++) {
          const u2 = (i / 15) * 2 - 1;
          fxDiamond(c, x + dx * len * u2 * 0.86 + Math.sin(i * 2.7) * 10, cy + dy * len * u2 * 0.86 + (i % 2 ? -1 : 1) * (8 + (i % 3) * 7), 2 + (i % 3), i % 2 ? '#ffffff' : '#cfe6ff', i + bt * 4, 0.82 * fade);
        }
    }
    // 3) 延迟斜十字（0.07~0.28s）：两道细斜线交叉 + 中心星爆
    const dq = clamp((bt - 0.07) / 0.14, 0, 1);
    if (dq > 0) {
      const dl = (270 + 72 * kk) * kk * easeOut(dq);
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (const [ang, lw, col, al] of [[0.56, 2.2, '#ffffff', 0.92], [0.56, 6.5, 'rgba(180,215,255,0.34)', 0.8], [-0.72, 1.4, '#dff1ff', 0.72]]) {
        c.globalAlpha = al * fade * (lowMotion ? 0.55 : 1);
        c.strokeStyle = col;
        c.lineWidth = lw;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(x - Math.cos(ang) * dl, cy - Math.sin(ang) * dl);
        c.lineTo(x + Math.cos(ang) * dl, cy + Math.sin(ang) * dl);
        c.stroke();
      }
      if (dq > 0.5) {
        const sq = clamp((dq - 0.5) / 0.5, 0, 1);
        c.globalAlpha = 0.92 * (1 - sq * 0.5) * fade;
        c.translate(x, cy);
        c.rotate(0.3);
        for (const [big, fill] of [[1, 'rgba(205,232,255,0.6)'], [0, '#ffffff']]) {
          c.fillStyle = fill;
          c.beginPath();
          for (let i = 0; i < 8; i++) {
            const aa = (i / 8) * TAU;
            const rr = big ? (94 * kk * (0.45 + 0.55 * sq)) : i % 2 ? 3.4 : 60 * kk * (0.4 + 0.6 * sq);
            const px = Math.cos(aa) * rr, py = Math.sin(aa) * rr * 0.72;
            if (i) c.lineTo(px, py);
            else c.moveTo(px, py);
          }
          c.closePath();
          c.fill();
        }
      }
      c.restore();
    }
    // 4) 墨迹 + 银屑飞散（暗色花瓣与冷白碎屑；lowMotion 减半）
    if (bt < 0.55) {
      const n = lowMotion ? 6 : 18;
      c.save();
      for (let i = 0; i < n; i++) {
        const aa = i * 0.77 + 0.4, rr = (44 + ((bt * 280 + i * 23) % 116)) * kk;
        c.globalAlpha = (0.5 + 0.32 * Math.sin(i + bt * 8)) * fade;
        if (i % 3 === 0) {
          c.globalCompositeOperation = 'source-over';
          c.fillStyle = '#0b0714';
          c.beginPath();
          c.ellipse(x + Math.cos(aa) * rr, cy + Math.sin(aa) * rr * 0.6, 5 + (i % 3) * 2, 2.4, aa, 0, TAU);
          c.fill();
        } else {
          c.globalCompositeOperation = 'lighter';
          c.fillStyle = i % 2 ? '#ffffff' : '#bfe0ff';
          c.fillRect(x + Math.cos(aa) * rr, cy + Math.sin(aa) * rr * 0.6, 3, 3);
        }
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
        if (s.reflected) {
          fxCrescent(c, -8 * b, 0, 44 * b, 46 * b, ['#6ff5ff', '#ffe28a', '#ffffff'], 28 * b, 0.98);
          fxRingLocal(c, 8 * b, 0, 26 * b, 34 * b, '#9ffcff', 3, 0.86);
          this.glow(10 * b, 0, 46 * b, '#9ffcffbb');
          for (let i = 0; i < 5; i++) fxSpark(c, -18 * b - i * 10, Math.sin(i * 2.1 + s.x * 0.08) * 18, 4 + (i % 2) * 3, i % 2 ? '#ffe9a8' : '#ffffff');
        } else if (id === 'shimotsuki' || w.trait === 'frost') {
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
    // v27：有方向的命中刃痕（先画在放射线/冲击星之下，突出刀锋落点）。
    for (const h of this.cuts) {
      const v = h.t / h.life;
      const grow = 0.5 + 0.5 * (1 - (1 - v) ** 2);
      const fade = Math.max(0, 1 - v * v);
      c.save();
      c.translate(h.x, h.y);
      c.rotate(h.ang);
      c.globalCompositeOperation = 'lighter';
      c.lineCap = 'round';
      c.strokeStyle = h.color2;
      c.globalAlpha = fade * 0.55;
      c.lineWidth = Math.max(0.8, h.width * (1 - v * 0.45));
      c.beginPath();
      c.moveTo((-h.len * 0.5 * grow) | 0, 0);
      c.lineTo((h.len * 0.5 * grow) | 0, 0);
      c.stroke();
      c.strokeStyle = h.color;
      c.globalAlpha = fade * 0.95;
      c.lineWidth = Math.max(1, h.width * 0.42 * (1 - v * 0.35));
      c.beginPath();
      c.moveTo((-h.len * 0.43 * grow) | 0, 0);
      c.lineTo((h.len * 0.43 * grow) | 0, 0);
      c.stroke();
      c.strokeStyle = '#ffffff';
      c.globalAlpha = fade;
      c.lineWidth = Math.max(0.7, h.width * 0.15);
      c.beginPath();
      c.moveTo((-h.len * 0.34 * grow) | 0, 0);
      c.lineTo((h.len * 0.34 * grow) | 0, 0);
      c.stroke();
      c.restore();
    }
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
    this._d = d;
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
    if (land) {
      if (this.fixedCam) {
        // v18 view 模式：背景整幅 16:9 铺满（100% 宽），不随镜头平移
        land.style.width = '100%';
        land.style.transform = 'none';
      } else {
        land.style.width = '120%';
        land.style.transform = 'translateX(' + ((-this.camX / W) * 100).toFixed(3) + '%)';
      }
    }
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
    // v20：L16 觉醒/狂暴后日蚀加深（天幕压暗，仅压背景；lowMotion 不做）
    if (this.id === 15 && this.bossPhase > 0 && !lowMotion) {
      c.fillStyle = 'rgba(8,5,22,' + (0.1 + 0.09 * this.bossPhase).toFixed(3) + ')';
      c.fillRect(0, 0, VW, H);
    }
    // 屏幕空间：奥义暗场（铺满整个视野）
    Forge.scenery(this,c,d);
    this.specialBackdrop(d);
    // —— 世界空间：整体随镜头平移、裁剪到 960×540 视野 ——
    c.save();
    c.beginPath();
    c.rect(0, 0, VW, H);
    c.clip();
    // v18：世界层按 sceneK 缩放（sceneK=1 时不调用 scale，与 v17 完全一致）；view 模式固定镜头 camX=-24/-144。
    if (this.fixedCam) c.scale(VW / VIEW_W, H / VIEW_H);
    c.translate(-this.camX, 0);
    this.ambience(false);
    // v20：后段 Boss/场景气场（背景层）
    this.bossAmbience(c, false);
    for (const h of d.hazards) if (h.age < h.wait) this.scenery.hazard(this, h);
    for (const f of d.units) this.shadow(f);
    for (const g of this.trails) {
      c.save();
      c.globalAlpha = g.t * 2.7;
      // v14：闪身斩原位残影偏暗（黑烟剪影），与本体/普通残影区分。
      if (g.dark) {
        c.globalAlpha = g.t * 2.1;
        c.filter = 'brightness(0.32) saturate(0.45)';
      } else if (g.silver) {
        // v16：太刀一闪的银白残影（高亮冷白剪影）
        c.globalAlpha = Math.min(1, g.t * 2.6);
        c.filter = 'brightness(1.9) saturate(0.25)';
      }
      // v15：残影按记录/角色体型 k 缩放（围绕脚底），Boss 残影与本体等大。
      const gk = g.k || 1;
      c.translate(g.x, FLOOR - g.y);
      c.scale(g.dir * this.sx * gk, this.sy * gk);
      if(this.id>=8 && this.art[1].includes(g.art)) {
        // Smears follow the equipped silhouette rather than flashing the old base sheet.
        const hue=this.level.hue||'#d57756';
        c.fillStyle=hue;
        for(let i=0;i<5;i++){c.fillRect(-34-i*6,-36-i*15,52+i*9,2+i%3)}
      }else c.drawImage(g.art.frame, -g.art.x, -g.art.y);
      if (g.wp) drawWeaponLocal(this, c, g.wp, 0);
      c.restore();
    }
    const [p, e] = d.units;
    // v17：巨型 Boss（bodyK > 1.25：L05/L10/L15/L16）始终先画 Boss 再画玩家，白夜不会被 3× Boss 盖住；
    // 普通 Boss 维持「攻击者在上」的节奏。不改判定/站位。
    this.bigBoss = this.bodyK(e) > 1.25 || this.id >= 8;
    this.drawOrder = this.bigBoss ? 'boss-first' : e.act === 'attack' ? 'attacker-on-top' : 'boss-first-idle';
    this.drawTurnCue(c);
    if (this.bigBoss || e.act !== 'attack') {
      this.actor(e);
      this.actor(p);
    } else {
      this.actor(p);
      this.actor(e);
    }
    this.drawShots(d);
    for (const h of d.hazards) if (h.age >= h.wait) this.scenery.hazard(this, h);
    this.drawMoveAfter(c);
    this.drawPotionFx(c);
    this.drawImpact(c);
    this.drawBossFx(c);
    this.drawBossDefeat(c);
    this.drawUltWorld(d);
    this.drawTaito(c);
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
    // v20：后段前景层（火星/纸钱/花瓣/光尘/前景剪影）
    this.bossAmbience(c, true);
    c.restore();
    // v20：后段 Boss 入场名号（屏幕空间；在 world 之上、HUD DOM 之下；不锁操作）
    Forge.veil(this,c,d);
    this.drawBossIntro();
    // v17：屏幕空间奥义题字（在 world 之上、HUD DOM 之下；不挡 HUD/按钮）
    this.drawUltBanner();
    this.hud.render(d);
  }
}
