'use strict';

// 世界宽度：视野仍是 768（16:9），战场加宽到 1152，镜头横向跟随两人中点。
const WORLD_W = 1152;
const WORLD_MIN = 46;
const WORLD_MAX = WORLD_W - 46;

// v18：药水（主角增强）——每次回复 POTION_HEAL=50 生命；每关容量 potionSlots(level)（level 为 0-based 关索引）：
// 训练 / 无 encounter（level<0）=2；L1–L3=2、L4–L7=3、L8–L11=4、L12–L15=5、L16=6。
// 每关 spawn（含重试/下一关）回满；不跨关累计、不进存档；敌方无药水；不改任何招式/伤害/冷却/AI。
const POTION_HEAL = 50;
// v24：喝药不再是瞬间回复——先做完整段「饮药」动作（game-time 秒），动作结束才回血并扣瓶；
// 动作期间不能攻防移动，受击会打断（不耗瓶、不回血）。
const POTION_DRINK_TIME = 0.75;
function potionSlots(level) {
  if (level < 0) return 2; // 训练 / 无 encounter 测试对手
  return 2 + (level >= 3) + (level >= 7) + (level >= 11) + (level >= 15);
}
// v31：精力上限与药水同档：每四关（L4/L8/L12/L16）多一格。
// 一格按 10 点精力算（100 → 110 → 120 → 130 → 140；训练/无 encounter = 100）。
// 每关 spawn 回满，不跨关保存；敌方精力不参与这一成长（也无可视精力条）。
const STAMINA_STEP = 10;
function staminaCap(level) {
  if (level < 0) return 100;
  return 100 + STAMINA_STEP * ((level >= 3) + (level >= 7) + (level >= 11) + (level >= 15));
}
// 便于 QA/图鉴/README 工具从 window 读取（potionSlots 作为顶层函数声明已自动挂到 window；Node 测试环境无 window → 跳过）。
if (typeof window !== 'undefined') window.POTION_HEAL = POTION_HEAL;
if (typeof window !== 'undefined') window.POTION_DRINK_TIME = POTION_DRINK_TIME;
if (typeof window !== 'undefined') window.staminaCap = staminaCap;

// v26：十六位 Boss 的专属落败演出（数据；stage.js 负责插值/绘制）。
// frames：[t, 0..8 姿势]；motion：[t, dx, dy, rot, sx, sy, alpha]（相对脚底）；
// hideAt：本体隐藏/消隐时刻；parts：粒子发射盘；pulses：扩散环；overlay：专属叠层。
// 这些是击败后的“动作”，不是攻击伤害/无敌帧；不改变 duel.js 的胜负与结算。
function bossEmit(kind, n, o) {
  return Object.assign(
    {
      kind,
      n,
      spread: 0.42, // 出生横向散布 = spread × 当前 Boss 身高
      lift: [0.25, 1.05], // 出生高度（0 脚底 → 1 头顶）× 当前 Boss 身高
      vx: [-35, 35],
      vy: [-45, 15],
      g: 65,
      life: [0.4, 1.2],
      delay: [0, 0.4],
      size: [2, 5],
      spin: [-2.5, 2.5],
      colors: ['#ffffff'],
    },
    o || {},
  );
}
function bossPulse(t, color, r1, o) {
  return Object.assign({ t, color, r0: 12, r1, life: 0.42, width: 4, y: 0.35, flat: 0.34 }, o || {});
}
const BOSS_DEFEAT = [
  {
    name: '赤鬼',
    kind: 'ember',
    dur: 1.78,
    shake: 7,
    frames: [[0, 7], [0.24, 3], [0.62, 8]],
    motion: [[0, 0, 0, 0, 1, 1, 1], [0.16, -8, -2, -0.08, 1, 1, 1], [0.44, 0, 0, 0.02, 1, 1, 1], [0.72, 10, 8, 0.44, 1, 1, 1], [1.78, 10, 8, 0.44, 1, 1, 1]],
    hideAt: null,
    parts: [
      bossEmit('ember', 38, { spread: 0.34, lift: [0.15, 1.0], vx: [-42, 55], vy: [-95, 18], g: 55, life: [0.35, 1.35], delay: [0, 0.55], size: [1.5, 3.4], colors: ['#ff5a2a', '#ff8a3a', '#ffd27a'] }),
      bossEmit('spark', 16, { spread: 0.45, lift: [0.45, 1.05], vx: [-20, 20], vy: [-45, -5], g: 10, life: [0.3, 0.8], delay: [0, 0.2], size: [1, 2.2], colors: ['#ffe2a0', '#ffffff'] }),
    ],
    pulses: [bossPulse(0.55, '#ffab5a', 140, { width: 4, y: 0.15, flat: 0.32, life: 0.42 })],
  },
  {
    name: '影鸦',
    kind: 'feather',
    dur: 1.5,
    shake: 5,
    frames: [[0, 7], [0.22, 0], [0.58, 5]],
    motion: [[0, 0, 0, 0, 1, 1, 1], [0.28, -20, -4, -0.1, 1, 1, 1], [0.66, -55, -18, -0.18, 1, 1, 0.85], [1.04, -90, -36, -0.24, 1, 1, 0], [1.5, -90, -36, -0.24, 1, 1, 0]],
    hideAt: 1.04,
    parts: [
      bossEmit('feather', 48, { spread: 0.55, lift: [0.25, 1.05], vx: [-70, 70], vy: [-90, 20], g: 25, life: [0.6, 1.5], delay: [0, 0.4], size: [3, 7], spin: [-3.5, 3.5], colors: ['#0c0f0d', '#26332b', '#4a5a4a', '#62f7b0'] }),
      bossEmit('page', 2, { spread: 0.25, lift: [0.55, 0.9], vx: [-20, 20], vy: [-30, 0], g: 30, life: [0.8, 1.2], delay: [0.1, 0.3], size: [4, 6], spin: [-1, 1], colors: ['#efe4c8', '#cfb684'] }),
    ],
    pulses: [bossPulse(0.18, '#62f7b0', 90, { width: 2, y: 0.55, flat: 0.5, life: 0.35 })],
  },
  {
    name: '霜牙',
    kind: 'ice',
    dur: 1.3,
    shake: 5,
    frames: [[0, 7], [0.2, 0], [0.54, 6]],
    motion: [[0, 0, 0, 0, 1, 1, 1], [0.2, 0, 0, -0.02, 1, 1, 1], [0.5, 0, 0, 0, 1.04, 1, 1], [0.7, 0, 0, 0, 1.16, 1.05, 0.5], [0.8, 0, 0, 0, 1.25, 1.08, 0], [1.3, 0, 0, 0, 1.25, 1.08, 0]],
    hideAt: 0.8,
    parts: [
      bossEmit('ice', 40, { spread: 0.45, lift: [0.2, 1.05], vx: [-80, 80], vy: [-110, 30], g: 120, life: [0.45, 1.0], delay: [0, 0.12], size: [3, 7], colors: ['#dff8ff', '#9fe7ff', '#5bc8f0'] }),
      bossEmit('snow', 22, { spread: 0.55, lift: [0.3, 1.15], vx: [-30, 30], vy: [-70, -10], g: 20, life: [0.5, 1.2], delay: [0, 0.25], size: [1, 2.5], colors: ['#ffffff', '#bfe9ff', '#9fe7ff'] }),
    ],
    pulses: [bossPulse(0.54, '#9fe7ff', 150, { width: 3, y: 0.55, flat: 0.55, life: 0.35 })],
  },
  {
    name: '雷鸦',
    kind: 'bolt',
    dur: 1.78,
    shake: 8,
    frames: [[0, 6], [0.14, 7], [0.38, 0], [0.72, 8]],
    motion: [[0, 0, 0, 0, 1, 1, 1], [0.16, 0, -10, 0, 1, 1, 1], [0.38, -22, 0, 0.04, 1, 1, 1], [0.72, -46, 8, -0.52, 1, 1, 1], [1.78, -46, 8, -0.52, 1, 1, 1]],
    hideAt: null,
    parts: [
      bossEmit('bolt', 32, { spread: 0.5, lift: [0.25, 1.1], vx: [-80, 80], vy: [-80, 20], g: 20, life: [0.25, 0.7], delay: [0, 0.4], size: [2, 5], colors: ['#f1e6ff', '#a07cff', '#6a4ae8'] }),
      bossEmit('spark', 24, { spread: 0.5, lift: [0.3, 1.15], vx: [-80, 80], vy: [-100, 20], g: 40, life: [0.2, 0.6], delay: [0, 0.6], size: [1, 2.6], colors: ['#ffffff', '#d8c7ff', '#9a7cff'] }),
    ],
    pulses: [bossPulse(0.12, '#c8b6ff', 110, { width: 2, y: 0.6, flat: 0.5, life: 0.25 })],
    overlay: 'storm',
  },
  {
    name: '狱鬼',
    kind: 'molten',
    dur: 1.78,
    shake: 9,
    frames: [[0, 7], [0.22, 5], [0.44, 3], [0.86, 8]],
    motion: [[0, 0, 0, 0, 1, 1, 1], [0.2, -6, -3, -0.07, 1, 1, 1], [0.44, 0, 0, 0.02, 1, 1, 1], [0.86, 8, 14, 0.3, 1, 1, 1], [1.78, 8, 14, 0.3, 1, 1, 1]],
    hideAt: null,
    parts: [
      bossEmit('molten', 34, { spread: 0.45, lift: [0.15, 1.05], vx: [-55, 55], vy: [-100, 10], g: 100, life: [0.45, 1.3], delay: [0, 0.35], size: [3, 7], colors: ['#ffe08a', '#ffb040', '#ff6a2a'] }),
      bossEmit('ember', 20, { spread: 0.5, lift: [0.1, 1.2], vx: [-30, 30], vy: [-80, -5], g: 30, life: [0.5, 1.1], delay: [0, 0.6], size: [1.2, 2.8], colors: ['#ff8a3a', '#ffe08a', '#ffd27a'] }),
    ],
    pulses: [bossPulse(0.84, '#ff9a3a', 165, { width: 6, y: 0.1, flat: 0.35, life: 0.45 })],
  },
  {
    name: '蚀日天君',
    kind: 'page',
    dur: 1.78,
    shake: 6,
    frames: [[0, 0], [0.26, 7], [0.52, 3], [0.78, 8]],
    motion: [[0, 0, 0, 0, 1, 1, 1], [0.26, -6, -2, -0.06, 1, 1, 1], [0.54, -2, 0, 0.04, 1, 1, 1], [0.82, -10, 6, -0.4, 1, 1, 1], [1.78, -10, 6, -0.4, 1, 1, 1]],
    hideAt: null,
    parts: [
      bossEmit('page', 50, { spread: 0.55, lift: [0.3, 1.1], vx: [-70, 70], vy: [-80, 15], g: 35, life: [0.7, 1.5], delay: [0, 0.35], size: [3, 6], spin: [-2.5, 2.5], colors: ['#f6ead0', '#d9c38e', '#b9975a'] }),
      bossEmit('spark', 16, { spread: 0.5, lift: [0.3, 1.1], vx: [-25, 25], vy: [-45, -5], g: 10, life: [0.3, 0.9], delay: [0, 0.4], size: [1, 2], colors: ['#ffe08a', '#fff3c9'] }),
    ],
    pulses: [bossPulse(0.14, '#ffe08a', 110, { width: 2, y: 0.65, flat: 0.5, life: 0.35 })],
  },
  {
    name: '夜叉',
    kind: 'chain',
    dur: 1.7,
    shake: 7,
    frames: [[0, 7], [0.24, 8], [0.6, 5]],
    motion: [[0, 0, 0, 0, 1, 1, 1], [0.3, 0, 6, 0.02, 1, 1, 1], [0.72, 0, 28, 0, 1, 1, 0.93], [1.12, 0, 64, 0, 1, 1, 0.4], [1.4, 0, 88, 0, 1, 1, 0], [1.7, 0, 88, 0, 1, 1, 0]],
    hideAt: 1.4,
    parts: [
      bossEmit('chain', 20, { spread: 0.45, lift: [0.15, 1.0], vx: [-40, 40], vy: [-20, 90], g: 50, life: [0.5, 1.2], delay: [0, 0.25], size: [3, 5], spin: [-1.4, 1.4], colors: ['#5a4a6a', '#8a6a9a', '#b07cff'] }),
      bossEmit('spark', 24, { spread: 0.35, lift: [0.3, 1.0], vx: [-20, 20], vy: [-50, 0], g: 15, life: [0.3, 0.9], delay: [0, 0.4], size: [1, 2.3], colors: ['#b07cff', '#e0c6ff', '#ffffff'] }),
    ],
    pulses: [bossPulse(0.22, '#8a5cff', 150, { width: 3, y: 0.45, flat: 0.7, life: 0.35 })],
  },
  {
    name: '蚀日·真',
    kind: 'mirror',
    dur: 1.8,
    shake: 8,
    frames: [[0, 0], [0.22, 6], [0.44, 7], [0.82, 8]],
    motion: [[0, 0, 0, 0, 1, 1, 1], [0.24, 0, 0, 0, 1, 1, 1], [0.5, -4, 0, -0.08, 1, 1, 1], [0.88, -8, 7, -0.45, 1, 1, 1], [1.08, -8, 7, -0.45, 1, 1, 0.78], [1.55, -8, 7, -0.45, 1, 1, 0], [1.8, -8, 7, -0.45, 1, 1, 0]],
    hideAt: 1.55,
    parts: [
      bossEmit('mirror', 32, { spread: 0.5, lift: [0.3, 1.1], vx: [-65, 65], vy: [-70, 25], g: 40, life: [0.6, 1.4], delay: [0, 0.3], size: [3, 6], spin: [-3, 3], colors: ['#f3f1ff', '#9ad8ff', '#c39bff'] }),
      bossEmit('feather', 32, { spread: 0.55, lift: [0.3, 1.2], vx: [-60, 60], vy: [-70, 25], g: 20, life: [0.7, 1.6], delay: [0.05, 0.5], size: [2.5, 6], spin: [-3, 3], colors: ['#07070c', '#1e1a2c', '#5a4a8a'] }),
    ],
    pulses: [bossPulse(0.46, '#f3f1ff', 125, { width: 2, y: 0.65, flat: 0.55, life: 0.28 })],
  },
  {
    name: '鬼灯',
    kind: 'lantern',
    dur: 1.78,
    shake: 5,
    frames: [[0, 0], [0.24, 6], [0.6, 8]],
    motion: [[0, 0, 0, 0, 1, 1, 1], [0.3, 0, -8, 0, 1, 1, 1], [0.7, 0, -26, -0.04, 1, 1, 0.92], [1.08, 0, -50, -0.08, 1, 1, 0.5], [1.45, 0, -74, -0.1, 1, 1, 0], [1.78, 0, -74, -0.1, 1, 1, 0]],
    hideAt: 1.45,
    parts: [
      bossEmit('lantern', 26, { spread: 0.42, lift: [0.25, 1.1], vx: [-35, 35], vy: [-65, -10], g: -15, life: [0.7, 1.5], delay: [0, 0.35], size: [2.5, 5.5], colors: ['#eafff8', '#6ae0d4', '#2ea8a4'] }),
      bossEmit('spark', 18, { spread: 0.35, lift: [0.4, 1.1], vx: [-20, 20], vy: [-90, -20], g: -20, life: [0.5, 1.0], delay: [0.1, 0.5], size: [1, 2], colors: ['#7fffe0', '#ffffff', '#5bc8f0'] }),
    ],
    pulses: [bossPulse(0.28, '#6ae0d4', 120, { width: 2, y: 0.55, flat: 0.55, life: 0.35 })],
  },
  {
    name: '铁牛',
    kind: 'ore',
    dur: 1.8,
    shake: 12,
    frames: [[0, 7], [0.25, 3], [0.52, 5], [0.9, 8]],
    motion: [[0, 0, 0, 0, 1, 1, 1], [0.24, 0, -5, -0.02, 1, 1, 1], [0.54, 4, 2, 0.03, 1, 1, 1], [0.92, 6, 16, 0.3, 1, 1, 1], [1.8, 6, 16, 0.3, 1, 1, 1]],
    hideAt: null,
    parts: [
      bossEmit('ore', 38, { spread: 0.55, lift: [0.15, 1.1], vx: [-65, 65], vy: [-85, 15], g: 150, life: [0.55, 1.4], delay: [0, 0.35], size: [4, 10], spin: [-2, 2], colors: ['#9a8468', '#6e8296', '#ffb040', '#ff6a2a'] }),
      bossEmit('ember', 28, { spread: 0.55, lift: [0.1, 1.15], vx: [-40, 40], vy: [-110, 10], g: 50, life: [0.5, 1.3], delay: [0, 0.6], size: [1.4, 3], colors: ['#fff0b0', '#ffb040', '#ff6a2a'] }),
    ],
    pulses: [bossPulse(0.88, '#ffb040', 210, { width: 8, y: 0.06, flat: 0.28, life: 0.55 }), bossPulse(0.55, '#ff6a2a', 120, { width: 3, y: 0.6, flat: 0.5, life: 0.35 })],
  },
  {
    name: '白露',
    kind: 'paint',
    dur: 1.55,
    shake: 5,
    frames: [[0, 0], [0.26, 7], [0.58, 5]],
    motion: [[0, 0, 0, 0, 1, 1, 1], [0.3, 0, 4, 0.02, 1, 1, 1], [0.68, 0, 12, 0.02, 1, 1, 0.92], [1.0, 0, 18, 0, 1, 1, 0.55], [1.34, 0, 22, 0, 1, 1, 0], [1.55, 0, 22, 0, 1, 1, 0]],
    hideAt: 1.34,
    parts: [
      bossEmit('paint', 40, { spread: 0.5, lift: [0.25, 1.1], vx: [-60, 60], vy: [-50, 30], g: 30, life: [0.6, 1.3], delay: [0, 0.3], size: [3, 8], spin: [-2.5, 2.5], colors: ['#f4f2ff', '#bfe9ff', '#4a9ad8', '#ffffff'] }),
      bossEmit('snow', 22, { spread: 0.55, lift: [0.3, 1.15], vx: [-30, 30], vy: [-40, 10], g: 8, life: [0.8, 1.5], delay: [0.1, 0.5], size: [1, 2.4], colors: ['#ffffff', '#bfe9ff', '#9fe7ff'] }),
    ],
    pulses: [bossPulse(0.4, '#bfe9ff', 110, { width: 2, y: 0.55, flat: 0.55, life: 0.35 })],
  },
  {
    name: '夜枭',
    kind: 'bloodfeather',
    dur: 1.8,
    shake: 7,
    frames: [[0, 7], [0.26, 5], [0.7, 8]],
    motion: [[0, 0, 0, 0, 1, 1, 1], [0.3, 0, 4, 0.08, 1, 1, 1], [0.74, -10, 8, -0.35, 1, 1, 1], [1.8, -10, 8, -0.35, 1, 1, 1]],
    hideAt: null,
    parts: [
      bossEmit('bloodfeather', 46, { spread: 0.55, lift: [0.3, 1.15], vx: [-60, 60], vy: [-80, 25], g: 25, life: [0.6, 1.5], delay: [0, 0.4], size: [3, 7], spin: [-3, 3], colors: ['#ff4a4a', '#a01414', '#ffd070', '#3a0808'] }),
      bossEmit('petal', 20, { spread: 0.5, lift: [0.3, 1.2], vx: [-40, 40], vy: [-70, 10], g: 15, life: [0.7, 1.6], delay: [0.1, 0.5], size: [2, 4], spin: [-2, 2], colors: ['#ff9a98', '#ffd0d8', '#fff0f0'] }),
    ],
    pulses: [bossPulse(0.72, '#ff4a4a', 170, { width: 4, y: 0.1, flat: 0.4, life: 0.4 })],
  },
  {
    name: '铜雀',
    kind: 'gear',
    dur: 1.8,
    shake: 7,
    frames: [[0, 0], [0.2, 7], [0.5, 8]],
    motion: [[0, 0, 0, 0, 1, 1, 1], [0.22, -4, -2, -0.05, 1, 1, 1], [0.52, -14, 6, -0.46, 1, 1, 1], [1.8, -14, 6, -0.46, 1, 1, 1]],
    hideAt: null,
    parts: [
      bossEmit('gear', 22, { spread: 0.55, lift: [0.3, 1.2], vx: [-50, 50], vy: [-60, 20], g: 40, life: [0.6, 1.4], delay: [0, 0.35], size: [4, 9], spin: [-3.5, 3.5], colors: ['#d8b46a', '#8a6a3a', '#e8b955'] }),
      bossEmit('page', 22, { spread: 0.55, lift: [0.3, 1.15], vx: [-50, 50], vy: [-50, 20], g: 30, life: [0.8, 1.6], delay: [0.1, 0.5], size: [2.5, 5], spin: [-2.5, 2.5], colors: ['#f6ead0', '#d9c38e', '#b9975a'] }),
    ],
    pulses: [bossPulse(0.2, '#e8b955', 130, { width: 3, y: 0.65, flat: 0.5, life: 0.35 })],
  },
  {
    name: '星陨',
    kind: 'star',
    dur: 1.72,
    shake: 8,
    frames: [[0, 7], [0.3, 3], [0.62, 0]],
    motion: [[0, 0, 0, 0, 1, 1, 1], [0.3, 0, -6, 0, 1, 1, 1], [0.62, 0, -16, 0, 1, 1, 0.94], [0.95, 0, -30, 0.02, 1, 1, 0.6], [1.38, 0, -46, 0.03, 1, 1, 0], [1.72, 0, -46, 0.03, 1, 1, 0]],
    hideAt: 1.38,
    parts: [
      bossEmit('star', 46, { spread: 0.55, lift: [0.3, 1.15], vx: [-60, 60], vy: [-80, 20], g: 15, life: [0.5, 1.4], delay: [0, 0.35], size: [2, 5], spin: [-2, 2], colors: ['#fff6d6', '#c39bff', '#8a84b0', '#ffffff'] }),
      bossEmit('spark', 18, { spread: 0.4, lift: [0.4, 1.1], vx: [-25, 25], vy: [-50, -10], g: 5, life: [0.4, 0.9], delay: [0.1, 0.4], size: [1, 2.5], colors: ['#fff1c1', '#c39bff', '#ffffff'] }),
    ],
    pulses: [bossPulse(0.5, '#c39bff', 150, { width: 2, y: 0.55, flat: 0.55, life: 0.4 })],
    overlay: 'stars',
  },
  {
    name: '阎罗',
    kind: 'ghost',
    dur: 1.72,
    shake: 11,
    frames: [[0, 7], [0.26, 3], [0.6, 6], [0.95, 8]],
    motion: [[0, 0, 0, 0, 1, 1, 1], [0.3, 0, -4, 0, 1, 1, 1], [0.64, 0, 8, 0.16, 1, 1, 1], [0.98, 0, 24, 0.18, 1, 1, 0.8], [1.35, 0, 50, 0.18, 1, 1, 0], [1.72, 0, 70, 0.18, 1, 1, 0]],
    hideAt: 1.35,
    parts: [
      bossEmit('ghost', 40, { spread: 0.5, lift: [0.2, 1.15], vx: [-35, 35], vy: [-80, -10], g: -20, life: [0.7, 1.5], delay: [0, 0.35], size: [3, 7], spin: [-1.5, 1.5], colors: ['#b8ffe0', '#40e0b0', '#6ff2c8', '#1e6e70'] }),
      bossEmit('chain', 16, { spread: 0.45, lift: [0.3, 1.1], vx: [-30, 30], vy: [-20, 70], g: 60, life: [0.6, 1.2], delay: [0, 0.25], size: [3, 5], spin: [-1, 1], colors: ['#3a2f45', '#6b5a86', '#7fffe0'] }),
    ],
    pulses: [bossPulse(0.6, '#40e0b0', 210, { width: 5, y: 0.06, flat: 0.28, life: 0.5 }), bossPulse(0.95, '#b8ffe0', 120, { width: 2, y: 0.35, flat: 0.6, life: 0.35 })],
  },
  {
    name: '天照',
    kind: 'sunpetal',
    dur: 1.8,
    shake: 15,
    frames: [[0, 0], [0.42, 7], [0.96, 6]],
    motion: [[0, 0, 0, 0, 1, 1, 1], [0.44, 0, -2, 0, 1, 1, 1], [0.9, 0, -6, 0, 1, 1, 0.95], [1.25, 0, -14, 0.03, 1, 1, 0.65], [1.6, 0, -26, 0.06, 1, 1, 0], [1.8, 0, -26, 0.06, 1, 1, 0]],
    hideAt: 1.6,
    parts: [
      bossEmit('sunpetal', 54, { spread: 0.65, lift: [0.2, 1.25], vx: [-70, 70], vy: [-70, 30], g: 15, life: [0.8, 1.7], delay: [0, 0.4], size: [3, 8], spin: [-2.5, 2.5], colors: ['#fff3c9', '#ffd76a', '#ffb040', '#fffbe8'] }),
      bossEmit('feather', 18, { spread: 0.5, lift: [0.4, 1.3], vx: [-40, 40], vy: [-60, 20], g: 10, life: [0.9, 1.6], delay: [0.1, 0.5], size: [3, 6], spin: [-2, 2], colors: ['#fffbe8', '#ffe08a', '#ffd76a'] }),
    ],
    pulses: [bossPulse(0.45, '#ffe08a', 160, { width: 3, y: 0.65, flat: 0.6, life: 0.55 }), bossPulse(1.05, '#fff3c9', 230, { width: 5, y: 0.5, flat: 0.55, life: 0.55 })],
    overlay: 'sun',
  },
];
if (typeof window !== 'undefined') window.BOSS_DEFEAT = BOSS_DEFEAT;

// Encounter order also defines persistent progression. level -1 = 无 encounter 的测试/训练对手（classicAI；v15 起不再有经典对决模式）。
// Every level ships its own AI profile: later stages parry, dodge, feint, blink,
// chain longer strings and mix in guard-breaking and unblockable moves.
const route = [
  {
    place: '枫月台',
    name: '赤鬼',
    unit: 'oni',
    weapon: 'onimaru',
    hp: 80,
    size: 1.35,
    hue: '#ff7654',
    speed: 80,
    power: 0.75,
    guard: 5,
    skill: '赤焰劫',
    ult: 'inferno',
    casts: [],
    tip: '按住 J 打出五连斩；刀落前按 K 弹反来挡刀并积累架势，架势打满后按 J 处决——弹反不再直接令首领硬直。',
    posture: 140,
    stagger: 2.3,
    rhythmLabel: '三连击：横斩→冲刺→横斩（无快慢刀）',
    ai: {
      parry: 0.05,
      dodge: 0.05,
      block: 0.2,
      feint: 0.05,
      antiAir: 0.1,
      grab: 0.07,
      breaker: 0.08,
      blink: 0,
      beat: 0.14,
      rest: 0.34,
      pattern: 'A__A__A',
      combos: [
        ['sweep', 'lunge', 'sweep'],
        ['sweep', 'stab', 'lunge'],
        ['lunge', 'sweep', 'sweep'],
      ],
      patterns: ['A__A__A', 'A_A__A', 'A__A_A'],
    },
  },
  {
    place: '幽篁谷',
    name: '影鸦',
    unit: 'raven',
    weapon: 'karasu',
    hp: 95,
    size: 1.0,
    hue: '#53ffba',
    speed: 122,
    power: 0.84,
    guard: 4,
    skill: '千羽斩',
    ult: 'tempest',
    casts: ['wind', 'blade'],
    cooldown: 4.3,
    tip: '风刃与飞羽刃贴地而来：跳过、弹反或闪避。',
    posture: 150,
    stagger: 2.35,
    rhythmLabel: '三~四连速攻：双刺→横斩→追击',
    ai: {
      parry: 0.16,
      dodge: 0.14,
      block: 0.28,
      feint: 0.16,
      antiAir: 0.24,
      grab: 0.12,
      breaker: 0.14,
      blink: 0,
      beat: 0.13,
      rest: 0.32,
      pattern: 'A__A_A',
      combos: [
        ['stab', 'stab', 'sweep'],
        ['lunge', 'stab', 'sweep', 'stab'],
        ['stab', 'sweep', 'stab'],
      ],
      // 注：L11 ① 采用 `A_A__A` 后与 L2 ① 原主 pattern 撞字符串；L2 全是基础敌招（收招 ≥.78s，节奏由收招决定），
      // ① 改 `A__A_A`、③ 改 `A___A_A` 对实际间隔零影响，且同关 pattern 不重复、16 关主 pattern 两两不同（已报 lead）。
      patterns: ['A__A_A', 'A__A_A_A', 'A___A_A'],
    },
  },
  {
    place: '雪见神社',
    name: '霜牙',
    unit: 'fox',
    weapon: 'shimotsuki',
    hp: 140,
    size: 1.0,
    boss: true,
    hue: '#80eaff',
    speed: 96,
    power: 0.88,
    guard: 4,
    skill: '寒月斩',
    ult: 'glacier',
    casts: ['ice', 'shard'],
    enraged: ['frost', 'shard', 'ice'],
    cooldown: 4.4,
    tip: '冰棘锁定脚下，跳起或移出光圈；半血后会布下三连霜华阵。',
    posture: 160,
    stagger: 2.4,
    rhythmLabel: '四连击：横斩→突刺→上挑→重劈',
    ai: {
      parry: 0.22,
      dodge: 0.2,
      block: 0.34,
      feint: 0.22,
      antiAir: 0.34,
      grab: 0.18,
      breaker: 0.2,
      blink: 0,
      beat: 0.15,
      rest: 0.36,
      pattern: 'A_A___A',
      combos: [
        ['sweep', 'stab', 'rise'],
        ['lunge', 'sweep', 'stab', 'heavy'],
        ['stab', 'sweep', 'lunge', 'stab'],
      ],
      patterns: ['A_A___A', 'A__A_A__A', 'A_A__A_A'],
    },
  },
  {
    place: '惊雷渡',
    name: '雷鸦',
    unit: 'raven',
    sheet: 'raven_thunder',
    weapon: 'raikiri',
    hp: 125,
    size: 1.0,
    hue: '#cf9aff',
    speed: 140,
    power: 0.95,
    guard: 3,
    skill: '奔雷斩',
    ult: 'tempest',
    casts: ['bolt', 'wind', 'blade'],
    cooldown: 3.8,
    tip: '雷光锁定的落雷无法格挡，及时横移；小心瞬步绕背与擒拿。',
    posture: 170,
    stagger: 2.45,
    rhythmLabel: '四连快节奏：冲刺→突刺→横扫→重劈',
    ai: {
      parry: 0.28,
      dodge: 0.26,
      block: 0.4,
      feint: 0.3,
      antiAir: 0.44,
      grab: 0.26,
      breaker: 0.28,
      blink: 0.34,
      beat: 0.13,
      rest: 0.32,
      pattern: 'A_A__A_A',
      combos: [
        ['lunge', 'stab', 'sweep', 'stab'],
        ['stab', 'stab', 'lunge', 'sweep'],
        ['sweep', 'lunge', 'stab', 'heavy'],
      ],
      patterns: ['A_A__A_A', 'A_A_A__A', 'A__A_A__A'],
    },
  },
  {
    place: '焚城关',
    name: '狱鬼',
    unit: 'oni',
    sheet: 'oni_hell',
    weapon: 'gokuen',
    hp: 150,
    size: 1.9,
    hue: '#ff9248',
    speed: 108,
    power: 1,
    guard: 3,
    skill: '焚天劫',
    ult: 'inferno',
    casts: ['fire', 'lava'],
    cooldown: 3.7,
    tip: '双焰浪会连续袭来两次；熔岩会依次喷发。霸体重斩要先闪再打。',
    posture: 180,
    stagger: 2.5,
    rhythmLabel: '四~五连重击：重劈→横扫→突刺→重劈',
    ai: {
      parry: 0.3,
      dodge: 0.28,
      block: 0.42,
      feint: 0.34,
      antiAir: 0.4,
      grab: 0.28,
      breaker: 0.36,
      blink: 0,
      beat: 0.15,
      rest: 0.38,
      pattern: 'A___A__A__A',
      combos: [
        ['heavy', 'sweep', 'stab', 'heavy'],
        ['sweep', 'heavy', 'breaker', 'stab'],
        ['lunge', 'heavy', 'sweep', 'stab', 'heavy'],
      ],
      patterns: ['A___A__A__A', 'A__A___A__A', 'A__A__A___A__A'],
    },
  },
  {
    place: '蚀日天宫',
    name: '蚀日天君',
    unit: 'emperor',
    weapon: 'eclipse',
    hp: 190,
    size: 1.15,
    boss: true,
    hue: '#ffc559',
    speed: 112,
    power: 1.02,
    guard: 3,
    skill: '天罚',
    ult: 'inferno',
    casts: ['sword', 'eclipse', 'star'],
    enraged: ['rain', 'night', 'sword'],
    cooldown: 4.1,
    tip: '落星与弦月斩之后，半血会召来万剑阵与双月斩。',
    posture: 200,
    stagger: 2.6,
    rhythmLabel: '五连+快慢刀：快横→快横→慢横→快突→慢重劈',
    ai: {
      parry: 0.34,
      dodge: 0.3,
      block: 0.44,
      feint: 0.36,
      antiAir: 0.44,
      grab: 0.3,
      breaker: 0.38,
      blink: 0.36,
      beat: 0.14,
      rest: 0.34,
      pattern: 'A__A_A____A__A',
      combos: [
        ['fastCut', 'fastCut', 'slowCut', 'fastStab', 'slowChop'],
        ['fastDiag', 'fastCut', 'slowDiag', 'fastStab', 'slowCut'],
        ['slowChop', 'fastCut', 'fastBack', 'fastStab', 'slowStab'],
      ],
      patterns: ['A__A_A____A__A', 'A_A__A___A__A', 'A___A_A__A___A'],
    },
  },
  {
    place: '无间渊',
    name: '夜叉',
    unit: 'fox',
    sheet: 'fox_yaksha',
    weapon: 'meiyaku',
    hp: 220,
    size: 1.0,
    boss: true,
    hue: '#ffb15c',
    speed: 130,
    power: 1.06,
    guard: 3,
    skill: '冥狱斩',
    ult: 'glacier',
    casts: ['shard', 'lava', 'bolt'],
    enraged: ['frost', 'lava', 'chain'],
    cooldown: 3.9,
    tip: '冰、火、雷三重试炼接连不断；半血后霜华阵与连锁落雷。',
    posture: 210,
    stagger: 2.65,
    rhythmLabel: '五连钩镰+快慢：钩斩→回身→横掠→慢横→快突',
    ai: {
      parry: 0.38,
      dodge: 0.36,
      block: 0.48,
      feint: 0.4,
      antiAir: 0.5,
      grab: 0.34,
      breaker: 0.42,
      blink: 0.4,
      beat: 0.14,
      rest: 0.34,
      pattern: 'A_A___A__A__A',
      combos: [
        ['scut', 'fastBack', 'ssweep', 'slowCut', 'fastStab'],
        ['fastCut', 'fastBack', 'slowDiag', 'fastStab', 'slowChop'],
        ['slowCut', 'fastStab', 'scut', 'fastBack', 'slowStab'],
      ],
      patterns: ['A_A___A__A__A', 'A__A__A___A__A', 'A__A_A___A__A'],
    },
  },
  {
    place: '太虚之巅',
    name: '蚀日·真',
    unit: 'emperor',
    sheet: 'emperor_true',
    weapon: 'eclipseTrue',
    hp: 262,
    size: 1.4,
    boss: true,
    hue: '#ffd86a',
    speed: 126,
    power: 1.1,
    guard: 2,
    skill: '蚀日·天罚',
    ult: 'judgment',
    casts: ['sword', 'eclipse', 'star'],
    enraged: ['rain', 'night', 'beam'],
    enrage2: ['star', 'beam', 'chain', 'rain'],
    cooldown: 3.7,
    tip: '最终形态：三段变化、瞬步、破防、擒拿与蚀月光束（跳不过，需闪避或格挡）。',
    posture: 220,
    stagger: 2.7,
    rhythmLabel: '五连+闪身背刺：闪身斩→快横→慢斜→快回身→慢重劈',
    ai: {
      parry: 0.42,
      dodge: 0.4,
      block: 0.5,
      feint: 0.44,
      antiAir: 0.54,
      grab: 0.38,
      breaker: 0.46,
      blink: 0.46,
      beat: 0.14,
      rest: 0.34,
      pattern: 'A__A__A____A_A',
      combos: [
        ['blinkcut', 'fastCut', 'slowDiag', 'fastBack', 'slowChop'],
        ['fastStab', 'fastCut', 'slowCut', 'fastDiag', 'slowStab'],
        ['slowCut', 'fastBack', 'blinkcut', 'fastStab', 'slowChop'],
      ],
      patterns: ['A__A__A____A_A', 'A_A__A__A___A', 'A__A___A__A__A'],
    },
  },
  // —— 第三幕 · 黄泉（第 9–12 关）——
  {
    place: '三途川',
    name: '鬼灯',
    unit: 'fox',
    sheet: 'fox_onibi',
    weapon: 'onibi',
    hp: 270,
    size: 1.05,
    boss: true,
    hue: '#7fffe0',
    speed: 112,
    power: 1.1,
    guard: 3,
    skill: '黄泉引',
    ult: 'pierce',
    casts: ['lily', 'ghost', 'blossom'],
    enraged: ['ghost', 'lily', 'blossom', 'lily'],
    cooldown: 3.5,
    tip: '彼岸花与血樱从脚下冒出（跳起或移开），鬼火缓缓飘来（跳过或闪避）；半血后鬼火连发。击败她可夺其长枪「鬼灯」。',
    posture: 240,
    stagger: 2.75,
    rhythmLabel: '五连长枪：快突→慢突→长突→慢横→快突',
    ai: {
      parry: 0.4,
      dodge: 0.36,
      block: 0.44,
      feint: 0.4,
      antiAir: 0.46,
      grab: 0.32,
      breaker: 0.4,
      blink: 0.32,
      beat: 0.14,
      rest: 0.34,
      pattern: 'A_A__A____A__A',
      combos: [
        ['pthrust', 'fastStab', 'slowStab', 'pthrust2', 'slowCut'],
        ['fastCut', 'fastStab', 'fastStab', 'slowDiag', 'pthrust2'],
        ['slowStab', 'pthrust2', 'fastBack', 'fastStab', 'slowCut'],
      ],
      patterns: ['A_A__A____A__A', 'A_A_A____A__A', 'A___A_A__A__A'],
    },
  },
  {
    place: '黑铁狱',
    name: '铁牛',
    unit: 'oni',
    sheet: 'oni_rekkigan',
    weapon: 'rekkigan',
    hp: 288,
    size: 2.4,
    boss: true,
    hue: '#ff9a4a',
    speed: 100,
    power: 1.1,
    guard: 3,
    skill: '裂岩崩',
    ult: 'inferno',
    casts: ['quake', 'fire', 'lava'],
    enraged: ['quake', 'lava', 'fire'],
    cooldown: 3.9,
    tip: '震地波贴地而来（跳过），熔岩依次喷发。他的战斧又长又重，霸体招式先闪再打。击败他可夺其战斧「裂岩」。',
    posture: 250,
    stagger: 2.8,
    rhythmLabel: '五连重斧：快横→慢重劈→快蹲→快突→慢重劈',
    ai: {
      parry: 0.42,
      dodge: 0.34,
      block: 0.46,
      feint: 0.4,
      antiAir: 0.46,
      grab: 0.34,
      breaker: 0.42,
      blink: 0,
      beat: 0.15,
      rest: 0.38,
      pattern: 'A___A__A____A_A',
      combos: [
        ['fastCut', 'slowChop', 'fastCrouch', 'fastStab', 'slowChop'],
        ['slowChop', 'fastCut', 'fastBack', 'slowDiag', 'fastStab'],
        ['slowCut', 'fastStab', 'fastCrouch', 'fastCut', 'slowChop'],
      ],
      patterns: ['A___A__A____A_A', 'A___A_A____A__A', 'A__A_A__A___A'],
    },
  },
  {
    place: '镜月湖',
    name: '白露',
    unit: 'raven',
    sheet: 'raven_shimohane',
    weapon: 'shimohane',
    hp: 315,
    size: 1.0,
    boss: true,
    hue: '#bfe9ff',
    speed: 128,
    power: 1.14,
    guard: 3,
    skill: '霜羽箭',
    ult: 'volley',
    casts: ['arrow', 'shard', 'ice'],
    enraged: ['arrow', 'ice', 'shard', 'arrow'],
    cooldown: 3.5,
    tip: '箭雨成排落下（跳起或离开落点），冰锥与冰棘接连而来。她会瞬步绕背放箭。击败她可夺其长弓「霜羽」。',
    posture: 260,
    stagger: 2.85,
    rhythmLabel: '四~五连弓斗：快突→快突→慢突→快横→慢斜',
    ai: {
      parry: 0.42,
      dodge: 0.42,
      block: 0.44,
      feint: 0.42,
      antiAir: 0.5,
      grab: 0.3,
      breaker: 0.36,
      blink: 0.44,
      beat: 0.14,
      rest: 0.36,
      pattern: 'A_A__A',
      combos: [
        ['fastStab', 'fastStab', 'slowStab'],
        ['fastCut', 'fastStab', 'slowDiag', 'fastStab', 'slowCut'],
        ['fastStab', 'fastCut', 'fastStab', 'slowStab'],
      ],
      patterns: ['A_A__A', 'A__A__A___A__A', 'A_A_A___A'],
    },
  },
  {
    place: '血枫林',
    name: '夜枭',
    unit: 'raven',
    sheet: 'raven_yofukuro',
    weapon: 'yofukuro',
    hp: 330,
    size: 1.0,
    boss: true,
    hue: '#ff5a6e',
    speed: 124,
    power: 1.14,
    guard: 3,
    skill: '血夜旋',
    ult: 'reap',
    casts: ['blossom', 'blade', 'wind'],
    enraged: ['blossom', 'gear', 'blade'],
    enrage2: ['blossom', 'gear', 'arrow', 'blade'],
    cooldown: 3.7,
    tip: '血樱成片炸开，机关刃与飞羽刃贴地飞旋。他的双镰回旋又远又快——看清起手再弹反或闪避。击败他可夺其双镰「夜枭」。',
    posture: 270,
    stagger: 2.9,
    rhythmLabel: '五连双镰：速斩→蹲斩→钩斩→回身→慢横',
    ai: {
      parry: 0.41,
      dodge: 0.38,
      block: 0.44,
      feint: 0.42,
      antiAir: 0.5,
      grab: 0.34,
      breaker: 0.4,
      blink: 0.42,
      beat: 0.14,
      rest: 0.34,
      pattern: 'A_A__A__A___A',
      combos: [
        ['tslash', 'crouch', 'ssweep', 'back', 'slowCut'],
        ['fastCut', 'fastBack', 'ssweep', 'slowDiag', 'fastStab'],
        ['slowCut', 'fastStab', 'tslash', 'crouch', 'slowChop'],
      ],
      patterns: ['A_A__A__A___A', 'A__A_A___A__A', 'A__A_A__A__A'],
    },
  },
  // —— 第四幕 · 天劫（第 13–16 关）——
  {
    place: '铜雀台',
    name: '铜雀',
    unit: 'emperor',
    sheet: 'emperor_suzaku',
    weapon: 'suzaku',
    hp: 338,
    size: 1.0,
    boss: true,
    hue: '#7fe0b0',
    speed: 118,
    power: 1.15,
    guard: 2,
    skill: '万箭阵',
    ult: 'volley',
    casts: ['gear', 'arrow', 'sun'],
    enraged: ['gear', 'arrow', 'sun', 'arrow'],
    cooldown: 3.9,
    tip: '机关刃横冲直撞，箭雨成排落下，日蚀光柱只能闪避。连弩会连射成串的箭，别站在同一条线上。击败他可夺其连弩「铜雀」。',
    posture: 280,
    stagger: 2.95,
    rhythmLabel: '六连快弩：三快突→慢突→快横→快斜',
    ai: {
      parry: 0.42,
      dodge: 0.38,
      block: 0.46,
      feint: 0.44,
      antiAir: 0.48,
      grab: 0.32,
      breaker: 0.44,
      blink: 0.4,
      beat: 0.13,
      rest: 0.32,
      pattern: 'A_A_A__A_A___A',
      combos: [
        ['fastStab', 'fastStab', 'fastCut', 'slowStab', 'fastStab', 'fastDiag'],
        ['fastCut', 'fastStab', 'fastStab', 'fastBack', 'fastStab', 'slowCut'],
        ['fastStab', 'fastCut', 'slowCut', 'fastStab', 'fastBack', 'slowStab'],
      ],
      // 注：spec 原表 L13 ①② 的 pattern 为 7 个 A（与 6 招 combo 冲突）；按「A 数 = combo 招数」去掉末尾一个 _A（已报 lead 确认）。
      patterns: ['A_A_A__A_A___A', 'A_A__A_A_A__A', 'A__A_A__A__A___A'],
    },
  },
  {
    place: '陨星原',
    name: '星陨',
    unit: 'emperor',
    sheet: 'emperor_ryusei',
    weapon: 'ryusei',
    hp: 360,
    size: 1.25,
    boss: true,
    hue: '#c39bff',
    speed: 126,
    power: 1.16,
    guard: 2,
    skill: '陨星坠',
    ult: 'pierce',
    casts: ['meteor', 'star', 'quake'],
    enraged: ['meteor', 'quake', 'star'],
    enrage2: ['meteor', 'meteor', 'quake', 'star'],
    cooldown: 3.7,
    tip: '陨石成片砸落（跳起或移开落点），落星雨与震地波接连而至。方天戟横扫一整个半场。击败他可夺其方天戟「陨星」。',
    posture: 300,
    stagger: 3.0,
    rhythmLabel: '五连戟：长突→横扫→跳斩→快突→慢重劈',
    ai: {
      parry: 0.45,
      dodge: 0.4,
      block: 0.48,
      feint: 0.48,
      antiAir: 0.52,
      grab: 0.38,
      breaker: 0.46,
      blink: 0.42,
      beat: 0.15,
      rest: 0.36,
      pattern: 'A__A_A___A__A',
      combos: [
        ['pthrust2', 'psweep', 'jumpcut', 'fastStab', 'slowChop'],
        ['fastCut', 'fastDiag', 'slowStab', 'pthrust2', 'slowCut'],
        ['jumpcut', 'pthrust2', 'fastBack', 'slowDiag', 'fastStab'],
      ],
      patterns: ['A__A_A___A__A', 'A_A__A___A__A', 'A___A_A__A__A'],
    },
  },
  {
    place: '九幽鬼门',
    name: '阎罗',
    unit: 'oni',
    sheet: 'oni_kyuyu',
    weapon: 'kyuyu',
    hp: 385,
    size: 2.2,
    boss: true,
    hue: '#6ff2c8',
    speed: 124,
    power: 1.18,
    guard: 2,
    skill: '九幽震',
    ult: 'quake',
    casts: ['ghost', 'sun', 'quake'],
    enraged: ['ghost', 'sun', 'quake', 'lily'],
    enrage2: ['ghost', 'sun', 'quake', 'meteor'],
    cooldown: 3.8,
    tip: '鬼火、日蚀光柱与震地波轮番落下，半血后万花与陨石齐至。他的战锤一砸半个场地，落地前跳起或闪开。击败他可夺其战锤「九幽」。',
    posture: 330,
    stagger: 3.15,
    rhythmLabel: '五连重锤：慢重劈→快横→慢重劈→快蹲→慢重劈',
    ai: {
      parry: 0.45,
      dodge: 0.4,
      block: 0.5,
      feint: 0.46,
      antiAir: 0.52,
      grab: 0.4,
      breaker: 0.48,
      blink: 0.36,
      beat: 0.16,
      rest: 0.4,
      pattern: 'A___A_A_____A__A',
      combos: [
        ['slowChop', 'fastCut', 'slowChop', 'fastCrouch', 'slowChop'],
        ['fastStab', 'slowDiag', 'fastBack', 'slowChop', 'slowCut'],
        ['slowCut', 'fastStab', 'slowChop', 'fastBack', 'slowChop'],
      ],
      patterns: ['A___A_A_____A__A', 'A__A_A____A__A', 'A__A__A___A__A'],
    },
  },
  {
    place: '高天原',
    name: '天照',
    unit: 'fox',
    sheet: 'fox_amaterasu',
    weapon: 'amaterasu',
    hp: 415,
    size: 3.0,
    boss: true,
    hue: '#ffe27a',
    speed: 126,
    power: 1.22,
    guard: 2,
    skill: '天照·日蚀',
    ult: 'solar',
    casts: ['sun', 'meteor', 'blossom', 'arrow'],
    enraged: ['sun', 'meteor', 'quake', 'gear'],
    enrage2: ['sun', 'meteor', 'quake', 'arrow'],
    cooldown: 3.9,
    tip: '最终关：光柱、陨石、血樱、箭雨与震地波轮番降临，三段变化，越战越烈。击败日神，夺其日轮「天照」。',
    posture: 420,
    stagger: 3.4,
    rhythmLabel: '七连+极快慢刀：快横→快突→快斜→慢重劈→快横→快回身→慢斜',
    ai: {
      parry: 0.48,
      dodge: 0.42,
      block: 0.52,
      feint: 0.5,
      antiAir: 0.56,
      grab: 0.42,
      breaker: 0.48,
      blink: 0.44,
      beat: 0.16,
      rest: 0.38,
      pattern: 'A___A_A_A__________A______A_A',
      combos: [
        ['fastCut', 'fastStab', 'fastDiag', 'slowChop', 'fastCut', 'fastBack', 'slowDiag'],
        ['fastCut', 'fastCut', 'fastStab', 'fastBack', 'slowCut', 'fastStab', 'slowChop'],
        ['slowChop', 'fastStab', 'fastCut', 'slowDiag', 'fastBack', 'fastCut', 'slowStab'],
      ],
      patterns: ['A___A_A_A__________A______A_A', 'A__A_A__A____A_A___A', 'A__A_A__A___A__A__A'],
    },
  },
];
// v27：Boss 拉开距离配置。L1 赤鬼保持纯近身；L2–L16 每完成 `every` 个完整连段，
// 就会做一次「后撤 → 回身衔接」。moves 按难度/阶段解锁：minTier 0=开场、1=半血后、2=残血终焉。
// kind: hop(后跃) / slide(后滑/闪身) / stride(重步退开) / blink(瞬移拉开)。
// dist 是 Boss 自己向后退的距离；follow 是退完后自动接上的连段（第一招通常带突进，防止玩家永远摸不到）。
const BOSS_SPACE = {
  1: {
    every: 2,
    moves: [
      { kind: 'hop', dist: 95, dur: 0.34, vy: 220, follow: ['lunge', 'stab'], pattern: 'A_A' },
      { kind: 'hop', dist: 105, dur: 0.36, vy: 260, follow: ['lunge', 'sweep', 'stab'], pattern: 'A__A_A', minTier: 1 },
    ],
  },
  2: {
    every: 2,
    moves: [
      { kind: 'slide', dist: 90, dur: 0.24, follow: ['lunge', 'sweep'], pattern: 'A_A' },
      { kind: 'hop', dist: 100, dur: 0.34, vy: 200, follow: ['lunge', 'stab', 'heavy'], pattern: 'A__A___A', minTier: 1 },
    ],
  },
  3: {
    every: 2,
    moves: [
      { kind: 'hop', dist: 100, dur: 0.34, vy: 250, follow: ['jumpcut', 'fastStab', 'sweep'], pattern: 'A__A_A' },
      { kind: 'blink', dist: 125, dur: 0.16, follow: ['lunge', 'sweep', 'heavy'], pattern: 'A__A__A', minTier: 1 },
    ],
  },
  4: {
    every: 2,
    moves: [
      { kind: 'stride', dist: 90, dur: 0.5, follow: ['heavy', 'lunge'], pattern: 'A___A' },
      { kind: 'slide', dist: 100, dur: 0.26, follow: ['heavy', 'sweep', 'lunge'], pattern: 'A__A__A', minTier: 1 },
    ],
  },
  5: {
    every: 2,
    moves: [
      { kind: 'blink', dist: 130, dur: 0.16, follow: ['fastStab', 'fastCut', 'slowCut'], pattern: 'A__A__A' },
      { kind: 'hop', dist: 110, dur: 0.34, vy: 220, follow: ['fastStab', 'fastCut', 'slowChop'], pattern: 'A_A___A', minTier: 1 },
    ],
  },
  6: {
    every: 2,
    moves: [
      { kind: 'blink', dist: 130, dur: 0.16, follow: ['scut', 'lunge', 'fastBack'], pattern: 'A__A_A' },
      { kind: 'slide', dist: 105, dur: 0.25, follow: ['scut', 'ssweep', 'slowCut'], pattern: 'A_A__A', minTier: 1 },
    ],
  },
  7: {
    every: 2,
    moves: [
      { kind: 'blink', dist: 140, dur: 0.16, follow: ['pthrust2', 'blinkcut', 'fastCut'], pattern: 'A__A__A' },
      { kind: 'hop', dist: 115, dur: 0.36, vy: 250, follow: ['pthrust2', 'slowDiag', 'slowChop'], pattern: 'A__A__A', minTier: 1 },
      { kind: 'blink', dist: 150, dur: 0.16, follow: ['pthrust2', 'blinkcut', 'fastCut', 'slowChop'], pattern: 'A__A_A__A', minTier: 2 },
    ],
  },
  8: {
    every: 2,
    moves: [
      { kind: 'slide', dist: 100, dur: 0.25, follow: ['pthrust2', 'slowCut'], pattern: 'A___A' },
      { kind: 'blink', dist: 135, dur: 0.16, follow: ['pthrust2', 'fastStab', 'slowCut'], pattern: 'A_A__A', minTier: 2 },
    ],
  },
  9: {
    every: 2,
    moves: [
      { kind: 'stride', dist: 85, dur: 0.5, follow: ['slowChop', 'lunge'], pattern: 'A___A' },
      { kind: 'slide', dist: 100, dur: 0.28, follow: ['slowChop', 'sweep', 'lunge'], pattern: 'A__A___A', minTier: 2 },
    ],
  },
  10: {
    every: 2,
    moves: [
      { kind: 'hop', dist: 105, dur: 0.36, vy: 240, follow: ['fastStab', 'lunge', 'slowStab'], pattern: 'A__A__A' },
      { kind: 'blink', dist: 125, dur: 0.16, follow: ['fastStab', 'fastCut', 'slowStab'], pattern: 'A__A__A', minTier: 2 },
    ],
  },
  11: {
    every: 2,
    moves: [
      { kind: 'hop', dist: 105, dur: 0.34, vy: 230, follow: ['ssweep', 'slowChop'], pattern: 'A_A' },
      { kind: 'slide', dist: 110, dur: 0.26, follow: ['ssweep', 'lunge', 'back', 'slowCut'], pattern: 'A_A__A__A', minTier: 1 },
    ],
  },
  12: {
    every: 2,
    moves: [
      { kind: 'slide', dist: 95, dur: 0.24, follow: ['fastStab', 'lunge', 'fastCut'], pattern: 'A__A_A' },
      { kind: 'hop', dist: 110, dur: 0.36, vy: 240, follow: ['fastStab', 'lunge', 'fastBack', 'slowCut'], pattern: 'A_A__A__A', minTier: 1 },
    ],
  },
  13: {
    every: 2,
    moves: [
      { kind: 'hop', dist: 110, dur: 0.36, vy: 260, follow: ['pthrust2', 'psweep'], pattern: 'A__A' },
      { kind: 'blink', dist: 135, dur: 0.16, follow: ['pthrust2', 'psweep', 'slowChop'], pattern: 'A__A__A', minTier: 1 },
    ],
  },
  14: {
    every: 2,
    moves: [
      { kind: 'stride', dist: 95, dur: 0.52, follow: ['slowChop', 'lunge'], pattern: 'A_A' },
      { kind: 'blink', dist: 135, dur: 0.16, follow: ['slowChop', 'slowCut', 'lunge'], pattern: 'A__A__A', minTier: 1 },
    ],
  },
  15: {
    every: 2,
    moves: [
      { kind: 'blink', dist: 140, dur: 0.16, follow: ['pthrust2', 'fastCut', 'slowDiag'], pattern: 'A__A__A' },
      { kind: 'hop', dist: 115, dur: 0.38, vy: 260, follow: ['pthrust2', 'fastStab', 'fastBack', 'slowChop'], pattern: 'A_A__A__A', minTier: 1 },
      { kind: 'blink', dist: 155, dur: 0.16, follow: ['pthrust2', 'fastCut', 'fastStab', 'fastBack', 'slowChop'], pattern: 'A__A_A__A_A', minTier: 2 },
    ],
  },
};
// v30：Boss 动作节奏与读招行为（只在实际闯关/试剑启用；Node 旧回归默认不走这里，便于保持既有断言）。
// 设计依据（详见 v30 report 的参考段）：
// - Dark Souls 3 的敌人攻击可拆为 Opening Pose → Attack Signal/Anticipation → Attack → Recovery → End Pose；
// - 魂系的“可读性”不只是颜色响亮，而是起手姿态、蓄力停顿、出手与收招都能让玩家预判；
// - 快刀不能只 K 抬起帧和命中帧（会变成“苍蝇拍剑法”），慢刀也需要清楚的蓄力；
// - 连段会按玩家的闪避方向/距离中途改招或停招。
// BOSS_RHYTHM: wind/fast/slow/recover 是倍率；windMin/recoverMin 是最短前摇/最短后摇（秒）。
const BOSS_RHYTHM = [
  { label: '赤鬼·重刃慢起', wind: 1.18, fast: 1.36, slow: 1.02, recover: 1.4, windMin: 0.18, recoverMin: 0.24 },
  { label: '影鸦·轻刃连拍', wind: 1.06, fast: 1.28, slow: 1.0, recover: 1.16, windMin: 0.15, recoverMin: 0.17 },
  { label: '霜牙·留白长横断', wind: 1.12, fast: 1.3, slow: 1.01, recover: 1.28, windMin: 0.16, recoverMin: 0.21 },
  { label: '雷鸦·跃斩短收', wind: 1.06, fast: 1.28, slow: 1.0, recover: 1.2, windMin: 0.15, recoverMin: 0.18 },
  { label: '狱鬼·重棒拖后摇', wind: 1.17, fast: 1.35, slow: 1.01, recover: 1.46, windMin: 0.185, recoverMin: 0.25 },
  { label: '蚀日天君·广阔读招', wind: 1.1, fast: 1.28, slow: 1.01, recover: 1.24, windMin: 0.16, recoverMin: 0.19 },
  { label: '夜叉·旋身抢拍', wind: 1.06, fast: 1.25, slow: 1.0, recover: 1.2, windMin: 0.15, recoverMin: 0.17 },
  { label: '蚀日·真·终焉蓄势', wind: 1.16, fast: 1.34, slow: 1.02, recover: 1.36, windMin: 0.18, recoverMin: 0.23 },
  { label: '鬼灯·滑步长枪', wind: 1.05, fast: 1.25, slow: 1.0, recover: 1.18, windMin: 0.14, recoverMin: 0.17 },
  { label: '铁牛·崩山重斧', wind: 1.22, fast: 1.38, slow: 1.04, recover: 1.45, windMin: 0.19, recoverMin: 0.26 },
  { label: '白露·满弓留势', wind: 1.08, fast: 1.28, slow: 1.0, recover: 1.22, windMin: 0.16, recoverMin: 0.19 },
  { label: '夜枭·血镰抢拍', wind: 1.06, fast: 1.25, slow: 1.0, recover: 1.18, windMin: 0.15, recoverMin: 0.17 },
  { label: '铜雀·机括节拍', wind: 1.05, fast: 1.26, slow: 1.0, recover: 1.18, windMin: 0.15, recoverMin: 0.17 },
  { label: '星陨·回旋迟滞', wind: 1.08, fast: 1.28, slow: 1.0, recover: 1.24, windMin: 0.16, recoverMin: 0.2 },
  { label: '阎罗·坠锤重收', wind: 1.2, fast: 1.36, slow: 1.04, recover: 1.42, windMin: 0.19, recoverMin: 0.26 },
  { label: '天照·日轮慢起', wind: 1.12, fast: 1.3, slow: 1.02, recover: 1.3, windMin: 0.17, recoverMin: 0.21 },
];
// BOSS_BEHAVIOR: 老 AI 的弹反概率 5%–48% 太高，v30 压到 1%–6%，并把主要读招逻辑让给
// “虚招（假起手）/中途变招（redirect）”；feintAll 解除“只在高关慢刀才虚招”的限制，
// feintFast 让配合 BOSS_RHYTHM 垫高前摇后的快刀也能假起手（虚招概率 ×0.62）。
const BOSS_BEHAVIOR = [
  { parry: 0.01, feint: 0.12, feintAll: true, feintFast: true, redirect: true },
  { parry: 0.018, feint: 0.18, feintAll: true, feintFast: true, redirect: true },
  { parry: 0.022, feint: 0.24, feintAll: true, feintFast: true, redirect: true },
  { parry: 0.026, feint: 0.32, feintAll: true, feintFast: true, redirect: true },
  { parry: 0.03, feint: 0.36, feintAll: true, feintFast: true, redirect: true },
  { parry: 0.032, feint: 0.38, feintAll: true, feintFast: true, redirect: true },
  { parry: 0.036, feint: 0.42, feintAll: true, feintFast: true, redirect: true },
  { parry: 0.038, feint: 0.46, feintAll: true, feintFast: true, redirect: true },
  { parry: 0.036, feint: 0.42, feintAll: true, feintFast: true, redirect: true },
  { parry: 0.036, feint: 0.42, feintAll: true, feintFast: true, redirect: true },
  { parry: 0.04, feint: 0.44, feintAll: true, feintFast: true, redirect: true },
  { parry: 0.04, feint: 0.44, feintAll: true, feintFast: true, redirect: true },
  { parry: 0.044, feint: 0.46, feintAll: true, feintFast: true, redirect: true },
  { parry: 0.046, feint: 0.5, feintAll: true, feintFast: true, redirect: true },
  { parry: 0.046, feint: 0.48, feintAll: true, feintFast: true, redirect: true },
  { parry: 0.055, feint: 0.52, feintAll: true, feintFast: true, redirect: true },
];
// 敌方招式时间轴：只改 wind/live/end（用于命中判定、AI 排程与动画同步），其余字段原样继承。
// 不作用于玩家；不作用于奥义。
function bossRhythmAttack(level, base) {
  if (!base || base.ult) return base;
  const r = BOSS_RHYTHM[level];
  if (!r) return base;
  const wind = Math.max(r.windMin, base.wind * (base.fast ? r.fast : base.slow ? r.slow : r.wind));
  const live = base.live;
  const recovery = Math.max(r.recoverMin, (base.end - base.wind - base.live) * r.recover);
  return { ...base, wind, live, end: wind + live + recovery };
}
// v18：每关药水容量写入 route（图鉴/QA/README 可读）：L1–L3=2、L4–L7=3、L8–L11=4、L12–L15=5、L16=6。
route.forEach((r, i) => {
  r.potions = potionSlots(i);
  if (BOSS_SPACE[i]) r.ai.space = BOSS_SPACE[i];
});

// —— 武器 —— 16 个对手各持一把不同的兵器，击败即可夺来使用；白夜初始携带太刀与折扇（Q/E 切换）。
// family 决定招式组与刀光风格；trait 是被动特性（重击/冰缓/雷击/剑气/拉拽/远程/回风）。
// stats 只放大白夜使用该武器时的伤害/距离/击退/架势；enemy 放大敌人用该武器时的距离/伤害。
// combo 是白夜用该武器时的完整动作模组（连段序列）；每把武器的段数、节奏、末段与特效都不同。
const WEAPONS = {
  katana: {
    id: 'katana', name: '太刀', sub: '白夜佩刀', owner: '白夜', glyph: 0, family: 'blade', trait: 'blade',
    color: '#8ee8ff', color2: '#e9ffff', level: -1, move: '五连斩',
    combo: ['cut', 'thrust', 'chop', 'rise', 'cleave'], ult: 'moon', ultName: '月影一闪',
    ultNote: '瞬身到敌人背后，一闪斩落。',
    stats: { dmg: 1, reach: 1, push: 1, posture: 1 }, enemy: { reach: 1, dmg: 1 },
    desc: '均衡的五连斩：斩 → 突刺 → 重斩 → 上挑 → 裂空斩（破防）。奥义「月影一闪」：一闪——瞬身到敌人身后斩击。',
    passive: { name: '月华', desc: '连段每推进一招，伤害 +6%（最多 +30%）。' },
  },
  fan: {
    id: 'fan', name: '扇子', sub: '白夜折扇', owner: '白夜', glyph: 17, family: 'fan', trait: 'fan',
    color: '#ffe08a', color2: '#fff8d8', level: -1, move: '三连击 + 飞扇往返',
    combo: ['fanslash', 'fanflick', 'fanthrow'], ult: 'gale', ultName: '回风·千羽',
    ultNote: '三飞扇卷起金羽风暴，回风·千羽齐斩。',
    stats: { dmg: 0.98, reach: 1.02, push: 0.88, posture: 0.95 }, enemy: { reach: 1, dmg: 1 },
    desc: '白夜的折扇：扇击 → 回扇 → 飞扇；第三击掷出飞扇，飞出去再飞回来、去回各命中一次。奥义「回风·千羽」。',
    passive: { name: '回风', desc: '命中回复 4 精力；飞扇命中额外 +8 剑气。' },
  },
  onimaru: {
    id: 'onimaru', name: '鬼丸', sub: '大太刀', owner: '赤鬼', glyph: 1, family: 'heavy', trait: 'heavy',
    color: '#ff7654', color2: '#ffd58a', level: 0, move: '三连重斩',
    combo: ['hcut', 'hchop', 'hslam'], ult: 'quake', ultName: '赤焰·裂地',
    ultNote: '赤焰巨弧劈裂大地，熔火与双震环炸开。',
    stats: { dmg: 1.12, reach: 1.08, push: 1.12, posture: 1.2 }, enemy: { reach: 1.05, dmg: 1 },
    desc: '沉重的大太刀：三连重斩（重横斩 → 重劈 → 崩地），出刀慢、单发伤害与架势伤害高，末段崩地（破防）。奥义「赤焰·裂地」。',
    passive: { name: '破军', desc: '架势伤害 +30%；对格挡/破势目标伤害 +15%。' },
  },
  karasu: {
    id: 'karasu', name: '鸦羽', sub: '双短刃', owner: '影鸦', glyph: 2, family: 'twin', trait: 'twin',
    color: '#53ffba', color2: '#d6ffe9', level: 1, move: '六连：速斩·突刺·回身·横扫·闪身·突刺',
    combo: ['tslash', 'tstab', 'back', 'tsweep', 'blinkcut', 'tstab'], ult: 'reap', ultName: '千羽·乱舞',
    ultNote: '六道黑影交错乱舞，黑羽爆散。',
    stats: { dmg: 0.94, reach: 0.95, push: 0.72, posture: 0.75 }, enemy: { reach: 1, dmg: 1 },
    desc: '轻快的双短刃：六连（速斩 → 突刺 → 回身斩 → 横扫 → 闪身斩 → 突刺），含回身与闪身背刺，收招极快。奥义「千羽·乱舞」。',
    passive: { name: '乱舞', desc: '连段每段伤害 +6%（最多 +30%），末段额外 +6。' },
  },
  shimotsuki: {
    id: 'shimotsuki', name: '霜月', sub: '冰刃太刀', owner: '霜牙', glyph: 3, family: 'blade', trait: 'frost',
    color: '#80eaff', color2: '#f2feff', level: 2, move: '五连冰刃 + 霜月波',
    combo: ['cut', 'diag', 'thrust', 'rise', 'frostwave'], ult: 'moon', ultName: '霜月·寒',
    ultNote: '巨型冰月牙掠过，冰晶爆裂、霜雾冻结全场。',
    stats: { dmg: 1.02, reach: 1.03, push: 1, posture: 1.08 }, enemy: { reach: 1.03, dmg: 1 },
    desc: '冰刃太刀：五连（斩 → 斜斩 → 突刺 → 上挑 → 霜月波），末段斩出冰霜剑气；命中「冻缓」对手 1.2 秒，对已冻缓目标伤害更高。奥义「霜月·寒」。',
    passive: { name: '霜噬', desc: '命中冰缓敌人；对已冰缓目标伤害 +18%。' },
  },
  raikiri: {
    id: 'raikiri', name: '雷切', sub: '雷刃', owner: '雷鸦', glyph: 4, family: 'blade', trait: 'lightning',
    color: '#cf9aff', color2: '#f6ecff', level: 3, move: '四连雷刃·回身',
    combo: ['tslash', 'thrust', 'hchop', 'back'], ult: 'moon', ultName: '雷切·奔雷',
    ultNote: '多道落雷轰下，电弧成链、紫电残影随行。',
    stats: { dmg: 0.98, reach: 1, push: 0.95, posture: 1 }, enemy: { reach: 1.02, dmg: 1 },
    desc: '雷刃：四连（速斩 → 突刺 → 重劈 → 回身斩），每第 3 次命中召来落雷追加伤害与架势，落雷命中回复剑气。奥义「雷切·奔雷」。',
    passive: { name: '引雷', desc: '每第 3 次命中落雷；落雷命中回复 8 剑气。' },
  },
  gokuen: {
    id: 'gokuen', name: '狱炎', sub: '鬼金棒', owner: '狱鬼', glyph: 5, family: 'heavy', trait: 'heavy',
    color: '#ff9248', color2: '#ffd9a6', level: 4, move: '四连重击 + 双焰浪',
    combo: ['hcut', 'hchop', 'hslam', 'infernowave'], ult: 'quake', ultName: '焚天·震',
    ultNote: '火柱冲天熔岩裂地，双焰浪与火星雨倾泻。',
    stats: { dmg: 1.32, reach: 1.12, push: 1.28, posture: 1.5 }, enemy: { reach: 1.1, dmg: 1.03 },
    desc: '沉重的鬼金棒：四连重击（重横斩 → 重劈 → 崩地 → 双焰浪），末段震出两道火焰冲击波；破防、破势最快，但很慢。奥义「焚天·震」。',
    passive: { name: '余烬', desc: '命中追加 3 点火焰伤害与 8 架势；对破势目标 +15%。' },
  },
  eclipse: {
    id: 'eclipse', name: '蚀日剑', sub: '神剑', owner: '蚀日天君', glyph: 6, family: 'blade', trait: 'beam',
    color: '#ffc559', color2: '#fff4d6', level: 5, move: '五连剑气·闪身',
    combo: ['cut', 'beam', 'blinkcut', 'rise', 'beam'], ult: 'solar', ultName: '蚀日·天罚',
    ultNote: '虚空裂隙展开，蚀日剑气与紫金光柱齐落。',
    stats: { dmg: 1.05, reach: 1.05, push: 1.05, posture: 1.1 }, enemy: { reach: 1.04, dmg: 1 },
    desc: '神剑：五连（斩 → 剑气 → 闪身斩 → 上挑 → 剑气），第 2、5 段会斩出飞行剑气（远程命中），可接连段压制；命中回复剑气，远距命中伤害更高。奥义「蚀日·天罚」。',
    passive: { name: '蚀气', desc: '命中回复 6 剑气；远距（>180）命中伤害 +20%。' },
  },
  meiyaku: {
    id: 'meiyaku', name: '冥狱', sub: '锁镰', owner: '夜叉', glyph: 7, family: 'scythe', trait: 'pull',
    color: '#ffb15c', color2: '#ffe9c2', level: 6, move: '五连钩镰·蹲斩',
    combo: ['scut', 'crouch', 'ssweep', 'scut', 'ssweep'], ult: 'reap', ultName: '冥狱·轮回',
    ultNote: '锁链旋涡拉拽轮回，暗紫环与锁链残影缠身。',
    stats: { dmg: 1.05, reach: 1.16, push: 0.9, posture: 1.15 }, enemy: { reach: 1.12, dmg: 1 },
    desc: '锁镰：五连钩镰（钩斩 → 蹲斩 → 横掠 → 钩斩 → 横掠），横扫距离远，命中会把对手钩向自己（拉拽）；拉拽命中回复精力与剑气，下一击伤害更高。奥义「冥狱·轮回」。',
    passive: { name: '锁魂', desc: '拉拽命中回复 6 精力与 12 剑气；下一击伤害 +20%。' },
  },
  eclipseTrue: {
    id: 'eclipseTrue', name: '蚀日神剑', sub: '终焉神剑', owner: '蚀日·真', glyph: 8, family: 'blade', trait: 'beam',
    color: '#ffe08a', color2: '#ffffff', level: 7, move: '五连终焉剑气·回身',
    combo: ['cut', 'beam', 'hchop', 'back', 'beam'], ult: 'solar', ultName: '蚀日·终焉',
    ultNote: '黑洞坍缩压暗全场，黑金巨剑弧撕裂金色裂隙。',
    stats: { dmg: 1.15, reach: 1.08, push: 1.1, posture: 1.2 }, enemy: { reach: 1.06, dmg: 1.02 },
    desc: '终焉神剑：五连（斩 → 剑气 → 重劈 → 回身斩 → 剑气），高伤剑气连斩，对残血与破势目标伤害更高。奥义「蚀日·终焉」。',
    passive: { name: '终焉', desc: '敌人生命低于 40% 时伤害 +20%；对破势/处决目标 +25%。' },
  },
  onibi: {
    id: 'onibi', name: '鬼灯', sub: '长枪', owner: '鬼灯', glyph: 9, family: 'polearm', trait: 'polearm',
    color: '#7fffe0', color2: '#eafff9', level: 8, move: '五连突刺横扫·蹲扫',
    combo: ['pthrust', 'pthrust2', 'psweep', 'crouch', 'pthrust2'], ult: 'pierce', ultName: '鬼灯·穿魂',
    ultNote: '长枪贯穿全屏，青焰鬼火随行、枪尖星爆。',
    stats: { dmg: 1.02, reach: 1.12, push: 0.95, posture: 1 }, enemy: { reach: 1.15, dmg: 1 },
    desc: '长枪：五连（突刺 → 长突 → 横扫 → 蹲扫 → 长突），突刺距离极远；命中吸血。奥义是贯穿半场的突进「鬼灯·穿魂」。',
    passive: { name: '黄泉引', desc: '攻击吸血：每次命中回复 1.5 生命（破势目标 3）。' },
  },
  rekkigan: {
    id: 'rekkigan', name: '裂岩', sub: '战斧', owner: '铁牛', glyph: 10, family: 'heavy', trait: 'heavy',
    color: '#ffb060', color2: '#ffe7c4', level: 9, move: '五连劈砍·跳斩',
    combo: ['hchop', 'psweep', 'jumpcut', 'hslam', 'psweep'], ult: 'quake', ultName: '裂岩·崩山',
    ultNote: '地裂岩刺依次喷起，岩柱、震环与碎石尘齐崩。',
    stats: { dmg: 1.28, reach: 1.12, push: 1.25, posture: 1.45 }, enemy: { reach: 1.06, dmg: 1 },
    desc: '战斧：五连（重劈 → 横扫 → 跳斩 → 崩地 → 横扫），大范围劈砍与崩地；对格挡目标伤害更高，破防/破势命中追加架势。奥义「裂岩·崩山」。',
    passive: { name: '碎甲', desc: '对格挡目标伤害 +25%；破防/破势命中额外 +20 架势。' },
  },
  shimohane: {
    id: 'shimohane', name: '霜羽', sub: '长弓', owner: '白露', glyph: 11, family: 'ranged', trait: 'ranged',
    color: '#bfe9ff', color2: '#ffffff', level: 10, move: '四连箭',
    combo: ['shotA', 'shotB', 'shotA', 'shotC'], ult: 'volley', ultName: '霜羽·箭雨',
    ultNote: '多波箭雨倾泻，巨大冰箭与箭羽风暴齐落。',
    stats: { dmg: 1.02, reach: 1, push: 0.9, posture: 0.9 }, enemy: { reach: 1, dmg: 1 }, chill: true,
    desc: '长弓：四连箭（单箭 → 双箭 → 单箭 → 三箭），全部远程、可边退边打，命中附加冻缓；奥义「霜羽·箭雨」齐射。',
    passive: { name: '连珠', desc: '连续命中同一目标每次 +6%（最多 +30%）；箭矢命中 +4 架势。' },
  },
  yofukuro: {
    id: 'yofukuro', name: '夜枭', sub: '双镰', owner: '夜枭', glyph: 12, family: 'twin', trait: 'pull',
    color: '#ff5a6e', color2: '#ffd7d7', level: 11, move: '五连双镰·回身',
    combo: ['tslash', 'crouch', 'scut', 'back', 'ssweep'], ult: 'reap', ultName: '夜枭·旋舞',
    ultNote: '双镰旋风化红影，血羽纷飞、多段环连斩。',
    stats: { dmg: 1.0, reach: 1.08, push: 0.85, posture: 0.95 }, enemy: { reach: 1.05, dmg: 1 },
    desc: '双镰：五连（速斩 → 蹲斩 → 钩斩 → 回身斩 → 横掠），又快又远，扫中会把对手钩回来；对冰缓/破势/残血目标伤害更高。奥义「夜枭·旋舞」。',
    passive: { name: '血月', desc: '对冰缓/破势/半血目标 +20%；自身残血再 +15%。' },
  },
  suzaku: {
    id: 'suzaku', name: '铜雀', sub: '连弩', owner: '铜雀', glyph: 13, family: 'ranged', trait: 'ranged',
    color: '#7fe0b0', color2: '#f0fff5', level: 12, move: '五连弩箭',
    combo: ['shotA', 'shotB', 'shotA', 'shotC', 'shotB'], ult: 'volley', ultName: '铜雀·万箭',
    ultNote: '连弩万箭倾泻成幕，齿轮环与铜屑星火飞溅。',
    stats: { dmg: 1.06, reach: 1, push: 0.9, posture: 0.9 }, enemy: { reach: 1, dmg: 1.0 },
    desc: '连弩：五连弩箭（单箭 → 双箭 → 单箭 → 三箭 → 双箭），连珠箭压制，弹幕又密又快。奥义「铜雀·万箭」。',
    passive: { name: '机括', desc: '每第 4 次命中追加一发弩矢（6 伤害+6 架势）；命中回复 4 剑气。' },
  },
  ryusei: {
    id: 'ryusei', name: '陨星', sub: '方天戟', owner: '星陨', glyph: 14, family: 'polearm', trait: 'polearm',
    color: '#c39bff', color2: '#f2e8ff', level: 13, move: '五连戟击·跳斩',
    combo: ['pthrust2', 'psweep', 'jumpcut', 'pthrust2', 'hslam'], ult: 'pierce', ultName: '陨星·坠',
    ultNote: '多颗陨石坠落，方天戟贯地、星环大爆炸。',
    stats: { dmg: 1.12, reach: 1.16, push: 1.05, posture: 1.2 }, enemy: { reach: 1.12, dmg: 1 },
    desc: '方天戟：五连（长突 → 横扫 → 跳斩 → 长突 → 崩地），极长的横扫与突刺，突刺命中追加架势，末段还能落锤崩地。奥义「陨星·坠」。',
    passive: { name: '星坠', desc: '突刺命中额外 +20 架势；命中回复 4 精力。' },
  },
  kyuyu: {
    id: 'kyuyu', name: '九幽', sub: '战锤', owner: '阎罗', glyph: 15, family: 'heavy', trait: 'heavy',
    color: '#6ff2c8', color2: '#e9fff8', level: 14, move: '重横斩·跳劈·大崩地',
    combo: ['hcut', 'jumpcut', 'hslam'], ult: 'quake', ultName: '九幽·震狱',
    ultNote: '三重震地裂开，青焰鬼火柱冲天、双震环扩散。',
    stats: { dmg: 1.42, reach: 1.16, push: 1.35, posture: 1.6 }, enemy: { reach: 1.08, dmg: 1.02 },
    desc: '战锤：重横斩 → 跳斩 → 大崩地（末段双弧双震环），全场最重的武器，一砸崩地破防；命中吸血，崩地与重劈追加架势。奥义「九幽·震狱」。',
    passive: { name: '噬魂', desc: '造成伤害的 8% 回复生命（单次最多 4）；崩地/重劈命中 +20 架势。' },
  },
  amaterasu: {
    id: 'amaterasu', name: '日轮', sub: '日轮神剑', owner: '天照', glyph: 16, family: 'blade', trait: 'sun',
    color: '#ffe27a', color2: '#fffbe8', level: 15, move: '五连日轮剑气·斜斩',
    combo: ['diag', 'beam', 'hchop', 'psweep', 'beam'], ult: 'solar', ultName: '天照·日蚀',
    ultNote: '日蚀天象压暗全场，黄金日珥与日轮剑气齐落。',
    stats: { dmg: 1.22, reach: 1.12, push: 1.15, posture: 1.25 }, enemy: { reach: 1.06, dmg: 1.04 },
    desc: '日轮神剑：五连（斜斩 → 剑气 → 重劈 → 横扫 → 剑气），终焉之刃——重劈与末段皆斩出灼热剑气；命中回复剑气，对破势目标与奥义命中更强。奥义「天照·日蚀」。',
    passive: { name: '日蚀', desc: '命中回复 6 剑气；对破势目标 +20%；奥义命中 +20 架势。' },
  },
};
const STARTER_WEAPONS = ['katana', 'fan'];
const WEAPON_ORDER = [...STARTER_WEAPONS, ...route.map((r) => r.weapon)];
const WEAPON_BY_LEVEL = route.map((r) => r.weapon);
function weaponForLevel(level) {
  return WEAPONS[WEAPON_BY_LEVEL[level]] || WEAPONS.katana;
}

// 难度档位：入口页可切换；幼儿园 = 最轻松，炼狱 = 最难；初出茅庐 = 原始数值（测试基准）。
const DIFFICULTIES = {
  easy: {
    key: 'easy',
    label: '幼儿园',
    hint: '幼儿园难度：敌人更慢更脆，弹反窗口更宽，精力更耐用；先熟悉读招与反击。',
    hp: 0.8,
    power: 0.62,
    ai: 0.55,
    speed: 0.9,
    parry: 1.22,
    postureEnemy: 1.35,
    stamina: 0.78,
    energyGain: 1.2,
  },
  normal: {
    key: 'normal',
    label: '初出茅庐',
    hint: '初出茅庐：标准手感，敌人按原本强度行动。',
    hp: 1,
    power: 1,
    ai: 1,
    speed: 1,
    parry: 1,
    postureEnemy: 1,
    stamina: 1,
    energyGain: 1,
  },
  hard: {
    key: 'hard',
    label: '刀口舔血',
    hint: '刀口舔血：敌人更凶，连段更长、更会读招，伤害更高。',
    hp: 1.12,
    power: 1.1,
    ai: 1.1,
    speed: 1.04,
    parry: 0.95,
    postureEnemy: 0.94,
    stamina: 1.06,
    energyGain: 0.95,
  },
  soul: {
    key: 'soul',
    label: '修罗',
    hint: '修罗：魂系体验，读招、弹反、识破、虚招与架势缺一不可，失误代价极高。',
    hp: 1.28,
    power: 1.24,
    ai: 1.24,
    speed: 1.08,
    parry: 0.9,
    postureEnemy: 0.88,
    stamina: 1.14,
    energyGain: 0.9,
  },
  shura: {
    key: 'shura',
    label: '炼狱',
    hint: '炼狱：极致难度，敌人更快更狠，一个失误就可能被连死。',
    hp: 1.45,
    power: 1.42,
    ai: 1.4,
    speed: 1.14,
    parry: 0.82,
    postureEnemy: 0.8,
    stamina: 1.22,
    energyGain: 0.84,
  },
};
const DIFFICULTY_ORDER = ['easy', 'normal', 'hard', 'soul', 'shura'];
const SETTINGS_KEY = 'moon-settings-v1';
const DEFAULT_SETTINGS = { difficulty: 'soul', mode: 'campaign' };
function readSettings(storage) {
  const state = { ...DEFAULT_SETTINGS };
  try {
    const saved = JSON.parse(storage.getItem(SETTINGS_KEY));
    if (saved && DIFFICULTIES[saved.difficulty]) state.difficulty = saved.difficulty;
    // v15：去掉连战/经典对决——模式只剩 campaign / training；旧存档里的 'classic' 或非法值 → 默认 campaign。
    if (saved && ['campaign', 'training'].includes(saved.mode)) state.mode = saved.mode;
  } catch {}
  return state;
}
function saveSettings(storage, state) {
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(state));
  } catch {}
}

// ── v1.2 魂与刃：六枚「刀铭」流派护符（任选 2 枚装配，本地持久化） ──
const BLADE_SEALS = {
  bloodmoon: {
    id: 'bloodmoon',
    name: '血月铭',
    tag: '嗜血回夺',
    color: '#ff6a78',
    desc: '受伤留下的金色虚血回夺效率 +50%；处决额外回复 18 生命。',
  },
  ashina: {
    id: 'ashina',
    name: '苇名铭',
    tag: '刚躯破势',
    color: '#7ef3ff',
    desc: '完美弹反与识破对敌方架势伤害 +28%，收尾弹反震退硬直更长。',
  },
  flashstep: {
    id: 'flashstep',
    name: '流影铭',
    tag: '疾风残影',
    color: '#79ffc8',
    desc: '地面/空中闪避精力消耗 -25%、冷却更短；完美闪避额外 +6 剑气。',
  },
  swallow: {
    id: 'swallow',
    name: '燕返铭',
    tag: '飞天连斩',
    color: '#9fd8ff',
    desc: '上挑、空中二连斩、踏破借力与下劈坠击伤害 +28%。',
  },
  adamant: {
    id: 'adamant',
    name: '不动铭',
    tag: '金刚蓄势',
    color: '#ffbe64',
    desc: '蓄力速度 +32%；蓄力霸体、战技霸体与奥义起手减伤额外 +25%。',
  },
  zanshin: {
    id: 'zanshin',
    name: '残心铭',
    tag: '流转回气',
    color: '#d4a6ff',
    desc: 'Q/E 流转易武与连段终结额外回复 18 精力与 6 剑气。',
  },
};
const SEAL_ORDER = ['bloodmoon', 'ashina', 'flashstep', 'swallow', 'adamant', 'zanshin'];
const DEFAULT_SEALS = ['bloodmoon', 'ashina'];
const SEALS_KEY = 'moon-seals-v1';
function readSeals(storage) {
  try {
    const raw = JSON.parse(storage.getItem(SEALS_KEY));
    if (Array.isArray(raw)) {
      const clean = [];
      for (const id of raw) if (BLADE_SEALS[id] && !clean.includes(id) && clean.length < 2) clean.push(id);
      if (clean.length) return clean;
    }
  } catch {}
  return [...DEFAULT_SEALS];
}
function saveSeals(storage, list) {
  const clean = [];
  if (Array.isArray(list)) {
    for (const id of list) if (BLADE_SEALS[id] && !clean.includes(id) && clean.length < 2) clean.push(id);
  }
  const out = clean.length ? clean : [...DEFAULT_SEALS];
  try {
    storage.setItem(SEALS_KEY, JSON.stringify(out));
  } catch {}
  return out;
}

// ── v1.2 魂与刃：七大兵器家族专属「战技」（U 键 或 K+J 释放） ──
const WEAPON_ARTS = {
  blade: { key: 'artBlade', name: '居合·断月', desc: '纳刀无敌突进斩，穿透身位并大幅削减敌方架势。' },
  fan: { key: 'artFan', name: '回风·返羽', desc: '轻身无敌后跃拉开距离，同时掷出双飞扇往返刮场。' },
  heavy: { key: 'artHeavy', name: '金刚·崩山', desc: '强霸体破防裂地重劈，并震出一道贴地冲击波。' },
  twin: { key: 'artTwin', name: '影袭·乱刃', desc: '极速残影突进割裂，并连发两道贴身追击刃风。' },
  scythe: { key: 'artScythe', name: '冥锁·夺魂', desc: '远距甩链破防钩斩，将对手拽至身前并触发锁魂增伤。' },
  polearm: { key: 'artPolearm', name: '贯月·龙突', desc: '超远距霸体破防螺旋长突，专克后撤与远程法阵。' },
  ranged: { key: 'artRanged', name: '满弓·穿云', desc: '无敌后滑步拉开身位，同时瞬发三连破风重矢。' },
};

// ── v1.2 魂与刃：「斩意」实时动作评级（阶位越高：回精更快、削架势更强、剑气更快） ──
// [threshold, letter, label, staminaRegenMul, postureDmgMul, qiGainMul, color]
const STYLE_RANKS = [
  [0, 'D', '钝', 1.0, 1.0, 1.0, '#9e95ad'],
  [95, 'C', '斩', 1.08, 1.06, 1.06, '#84dcff'],
  [220, 'B', '锋', 1.16, 1.14, 1.12, '#62f2ba'],
  [380, 'A', '绝', 1.25, 1.22, 1.18, '#ffc45c'],
  [570, 'S', '神', 1.35, 1.30, 1.25, '#ff6d62'],
  [790, 'SS', '刃月', 1.46, 1.38, 1.34, '#ffe98a'],
];
if (typeof window !== 'undefined') {
  window.BLADE_SEALS = BLADE_SEALS;
  window.SEAL_ORDER = SEAL_ORDER;
  window.WEAPON_ARTS = WEAPON_ARTS;
  window.STYLE_RANKS = STYLE_RANKS;
}
// 顿帧（hit-stop）：命中/弹反/破防瞬间冻结动作的时长（秒）。由 game.js 的主循环执行，
// 让每一刀都有清楚的「停—爆—收」节奏；数值越大越重。Node 逻辑测试不经过主循环，故不受影响。
function hitStopFor(name, data) {
  if (name === 'hit') {
    const d = data || {};
    if (d.execute) return 0.24;
    if (d.ult) return 0.2;
    if (d.shot) return 0.06;
    if (d.key === 'counter') return 0.16;
    if (d.key === 'chargePerfect') return 0.18;
    if (d.key === 'chargeMax') return 0.16;
    if (d.key === 'artHeavy') return 0.16;
    if (d.key === 'artBlade' || d.key === 'artPolearm' || d.key === 'artScythe') return 0.14;
    if (d.key === 'artTwin' || d.key === 'artFan' || d.key === 'artRanged') return 0.1;
    if (d.key === 'airSpin') return 0.1;
    if (d.key === 'airCut') return 0.08;
    // v14：慢刀（长蓄力、霸体）→ 重档；快刀 → 轻档；既有键返回值保持原样。
    if (d.key === 'slowChop') return 0.15;
    if (d.key === 'slowCut' || d.key === 'slowDiag' || d.key === 'slowBack' || d.key === 'slowStab') return 0.13;
    if (
      d.key === 'fastCut' ||
      d.key === 'fastStab' ||
      d.key === 'fastDiag' ||
      d.key === 'fastBack' ||
      d.key === 'fastCrouch'
    )
      return 0.085;
    if (d.key === 'hslam') return 0.15;
    if (d.key === 'cleave' || d.key === 'breaker' || d.key === 'hchop') return 0.13;
    if (d.key === 'infernowave') return 0.14;
    if (
      d.key === 'charge' ||
      d.key === 'chop' ||
      d.key === 'dive' ||
      d.key === 'heavy' ||
      d.key === 'beam' ||
      d.key === 'psweep' ||
      d.key === 'fanthrow' ||
      d.key === 'frostwave'
    )
      return 0.12;
    const dmg = Number(d.damage) || 5;
    if (d.grab) return 0.15;
    if (dmg >= 14) return 0.125;
    if (dmg >= 9) return 0.1;
    if (dmg >= 6) return 0.085;
    return 0.075;
  }
  switch (name) {
    case 'perceive':
      return 0.2;
    case 'parry':
      return 0.18;
    case 'stagger':
      return 0.18;
    case 'guardbreak':
      return 0.16;
    case 'slam':
      return 0.13;
    case 'eruption':
      return 0.09;
    case 'super':
      return 0.12;
    case 'guard':
      return 0.06;
    case 'evade':
      return 0.1;
    case 'blink':
      return 0.06;
    case 'stomp':
      return 0.13;
    case 'reflect':
      return 0.14;
    case 'kipulse':
      return 0.045;
    case 'awaken':
      return 0.34;
    default:
      return 0;
  }
}

// 无 encounter 的测试/训练对手 AI（走同一套判定，但没有法阵/阶段）；v15 起不再对应「经典对决」模式，保留供训练/测试。
const classicAI = {
  parry: 0.14,
  dodge: 0.12,
  block: 0.3,
  feint: 0.16,
  antiAir: 0.3,
  grab: 0.16,
  breaker: 0.2,
  blink: 0,
  // v14：经典对决也走节奏执行（无快慢刀）；主节奏型 + 拍长 + 休整。
  pattern: 'A__A_A',
  beat: 0.15,
  rest: 0.3,
  combos: [
    ['sweep'],
    ['stab', 'sweep'],
    ['heavy'],
    ['sweep', 'stab', 'heavy'],
    ['lunge', 'sweep'],
    ['grab', 'sweep'],
    ['breaker'],
    ['stab', 'stab', 'sweep'],
  ],
};

// Trial spells share a small rule table. `jump` is the height that clears the hit
// (`999` means it cannot be jumped), `spread` adds side targets, `stagger` delays
// them one by one, `echo` repeats the whole pattern, `unparryable` refuses deflects.
const trials = {
  wind: { name: '风刃', wait: 0.71, damage: 9, speed: 325, jump: 65 },
  blade: { name: '飞羽刃', wait: 0.62, damage: 8, speed: 405, jump: 52, radius: 20 },
  ice: { name: '冰棘', wait: 1.03, damage: 12, radius: 53, jump: 87 },
  frost: { name: '霜华阵', wait: 1.13, damage: 12, radius: 46, jump: 87, spread: 177 },
  shard: { name: '冰锥雨', wait: 0.88, damage: 9, radius: 34, jump: 74, spread: 112, stagger: 0.14 },
  bolt: { name: '落雷', wait: 0.91, damage: 12, radius: 52 },
  chain: { name: '连锁落雷', wait: 0.86, damage: 10, radius: 42, spread: 96, echo: 0.34 },
  fire: { name: '双焰浪', wait: 0.76, damage: 10, speed: 340, jump: 67, echo: 0.78 },
  lava: { name: '熔岩喷发', wait: 1.04, damage: 14, radius: 58, jump: 82, spread: 126, stagger: 0.16 },
  sword: { name: '落星剑', wait: 1.05, damage: 14, radius: 58 },
  eclipse: { name: '弦月斩', wait: 0.76, damage: 13, speed: 368, jump: 70 },
  rain: { name: '万剑阵', wait: 1.03, damage: 15, radius: 48, spread: 168 },
  night: { name: '双月斩', wait: 0.73, damage: 12, speed: 375, jump: 70, echo: 0.73 },
  star: { name: '落星雨', wait: 0.82, damage: 10, radius: 32, jump: 64, spread: 68, echo: 0.3 },
  // —— 后八关的新法阵 ——
  lily: { name: '彼岸花', wait: 1.0, damage: 11, radius: 46, jump: 86, spread: 150, stagger: 0.16 },
  blossom: { name: '血樱', wait: 0.9, damage: 10, radius: 40, jump: 80, spread: 128, stagger: 0.12, echo: 0.4 },
  ghost: { name: '鬼火', wait: 0.82, damage: 10, speed: 250, jump: 62, radius: 30, echo: 0.5 },
  quake: { name: '震地波', wait: 0.8, damage: 11, speed: 335, jump: 68, radius: 32, echo: 0.62 },
  arrow: { name: '箭雨', wait: 0.78, damage: 7, radius: 28, jump: 58, spread: 96, stagger: 0.08, echo: 0.36 },
  meteor: { name: '陨石', wait: 1.15, damage: 14, radius: 70, jump: 108, spread: 156, stagger: 0.2 },
  gear: { name: '机关刃', wait: 0.84, damage: 10, speed: 390, jump: 64, radius: 30, echo: 0.46 },
  sun: { name: '日蚀光柱', wait: 1.03, damage: 14, radius: 54, jump: 999, unparryable: true },
  beam: {
    name: '蚀月光束',
    wait: 0.96,
    damage: 14,
    speed: 330,
    jump: 999,
    radius: 30,
    unparryable: true,
  },
};

function castTrial(d, e, p) {
  const level = d.encounter;
  const pool = d.enrage ? level.enrage2 : d.awake ? level.enraged : level.casts;
  const kind = pool[d.plan.castIndex++ % pool.length];
  const spell = trials[kind];
  const aim = clamp(p.x, 46, WORLD_W - 46);
  const targets = spell.spread
    ? [aim - spell.spread, aim, aim + spell.spread].filter((x) => x > 20 && x < WORLD_W - 20)
    : [aim];
  const dir = Math.sign(p.x - e.x) || e.face;
  const tone =
    kind === 'wind' || kind === 'blade'
      ? '#50ffad'
      : kind === 'ghost' || kind === 'lily'
        ? '#7fffe0'
        : kind === 'arrow' || kind === 'gear'
          ? '#ffd86a'
          : kind === 'quake' || kind === 'meteor'
            ? '#ff9a4a'
            : kind === 'blossom'
              ? '#ff5a6e'
              : kind === 'sun'
                ? '#ffe27a'
                : level.hue;
  // Snapshot aim at the start of the warning. Marks never home in on a dodging player.
  for (const echo of spell.echo ? [0, spell.echo] : [0]) {
    targets.forEach((x, i) => {
      const delay = echo + (spell.stagger ? i * spell.stagger : 0);
      d.hazards.push({
        kind,
        ...spell,
        dir,
        color: tone,
        x: spell.speed ? e.x : x,
        origin: e.x,
        age: -delay,
        spent: false,
      });
    });
  }
  d.set(e, 'cast', spell.wait + 0.44);
  e.face = dir;
  const tempo = d.enrage ? 0.66 : d.awake ? 0.8 : 1;
  d.plan.special = level.cooldown * tempo;
  d.plan.delay = e.duration + 0.31;
  d.plan.back = 0;
  d.send('cast', e, kind);
}
function tickTrials(d, dt) {
  const [player, enemy] = d.units;
  for (const h of d.hazards) {
    h.age += dt;
    const time = h.age - h.wait;
    if (h.spent || time < 0) continue;
    if (time < dt) d.send('eruption', h);
    if (h.speed) h.x = h.origin + time * h.speed * h.dir;
    const contact = Math.abs(h.x - player.x) <= (h.radius || 24);
    if (!contact || (h.jump && player.y > h.jump) || player.invul > 0 || (!h.speed && time > 0.15)) continue;
    h.spent = true;
    if (h.speed && player.act === 'block' && player.face === -h.dir) {
      if (player.guardWindow > 0 && !h.unparryable) {
        d.hazards = [];
        d.set(player, 'idle');
        player.parryCD = 0;
        player.invul = 0.19;
        player.counterWindow = 0.9;
        player.counterKind = 'parry';
        d.stats.parries++;
        d.gain(player, d.v12 ? 12 : 8);
        // v14：弹反回复己方约半条架势，并明显增长敌方架势（与 impact 的完美弹反一致）
        const pGain = d.v12
          ? Math.max(32, (enemy.postureMax || 160) * 0.115) * (typeof d.sealPostureMul === 'function' ? d.sealPostureMul(player) : 1) * (typeof d.stylePostureMul === 'function' ? d.stylePostureMul() : 1)
          : Math.max(26, (enemy.postureMax || 160) * 0.085);
        d.postureHit(enemy, pGain);
        player.posture = Math.max(0, player.posture - (player.postureMax || 100) * 0.55);
        if (d.v12) {
          if (typeof d.recoverRally === 'function') d.recoverRally(player, 8);
          if (typeof d.addStyle === 'function') d.addStyle('parry', 1.15);
          // v1.2：弹反飞行法阵 → 返波反杀！一道高伤剑气返波轰回 Boss
          const pw = d.pweapon();
          const rDir = Math.sign(enemy.x - player.x) || player.face || -h.dir;
          d.shots.push({
            x: player.x + rDir * 44,
            originX: player.x,
            y: 62,
            dir: rDir,
            delay: 0,
            life: 1.5,
            speed: 680,
            kind: 'wave',
            key: 'reflect',
            big: true,
            reflected: true,
            damage: 14,
            push: 210,
            stun: 0.34,
            weapon: pw.id,
            family: pw.family,
            color: '#9ffcff',
            color2: '#ffffff',
          });
          d.stats.reflects = (d.stats.reflects || 0) + 1;
          d.send('reflect', player, enemy, { kind: h.kind });
        }
        d.slow = Math.max(d.slow, 0.16);
        d.freeze = 0.098;
        d.send('parry', player, enemy, { continues: false, left: 0, postureBreak: enemy.staggered > 0, reflected: !!d.v12 });
        return;
      }
      if (!h.unblockable) {
        player.hp = Math.max(1, player.hp - 2);
        if (d.v12 && typeof d.recordRally === 'function') d.recordRally(player, 2);
        d.send('guard', player, enemy);
        continue;
      }
    }
    // v24：法阵/投射物/光柱命中也会打断喝药动作（不耗瓶、不回血）。
    if (player.act === 'drink') d.send('potionCancel', player, null, { reason: 'hazard' });
    d.set(player, 'hurt', 0.24);
    const dmg = Math.round(h.damage * (d.diff ? d.diff.power : 1));
    player.hp = Math.max(0, player.hp - dmg);
    if (d.v12) {
      if (typeof d.recordRally === 'function') d.recordRally(player, dmg);
      if (typeof d.breakStyle === 'function') d.breakStyle();
    }
    player.chain = 0;
    player.charge = 0;
    player.counterWindow = 0;
    player.glow = 0.12;
    player.invul = 0.31;
    player.vx = h.dir * 128;
    d.stats.combo = 0;
    d.send('hit', player, enemy, { damage: dmg, hazard: true, kind: h.kind, weapon: enemy && enemy.weapon });
    d.freeze = 0.062;
  }
  d.hazards = d.hazards.filter((h) =>
    h.speed ? !h.spent && h.x >= -30 && h.x <= WORLD_W + 30 : h.age < h.wait + 0.4,
  );
}
function resetPlan(d, special = 0.36) {
  d.plan = {
    delay: 1.1,
    defend: 0,
    back: 0,
    count: 0,
    urge: 0,
    follow: false,
    special,
    castIndex: 0,
    queue: [],
    dodge: 0,
    parryCd: 0,
    blinkCd: 0,
    grabCd: 0,
    // v14：节奏型 / 当前缺口下标（freshPlan 也有；此处保持同构）
    pattern: '',
    qi: 0,
  };
}
function awakenBoss(d) {
  const [p, e] = d.units;
  d.awake = true;
  d.phase = 'awaken';
  d.elapsed = 0;
  d.hazards = [];
  d.shots = [];
  d.zapCount = 0;
  d.buffer = {};
  d.stats.combo = 0;
  for (const f of d.units) {
    d.set(f, f.id ? 'cast' : 'block');
    f.y = f.vx = f.vy = f.invul = f.strikes = f.chain = f.glow = 0;
    f.charge = 0;
    f.counterWindow = 0;
    f.feint = false;
    f.jumps = 0;
    f.chill = 0;
  }
  const side = Math.sign(e.x - p.x) || 1;
  const mid = clamp((e.x + p.x) / 2, 280, WORLD_W - 280);
  e.x = mid + side * 149;
  p.x = mid - side * 149;
  e.face = -side;
  p.face = side;
  d.releasePressure(e); e.staggered=0;
  resetPlan(d, 0.36);
  d.send('awaken', e);
}
function enrageBoss(d) {
  const [p, e] = d.units;
  d.enrage = true;
  d.phase = 'awaken';
  d.elapsed = 0;
  d.hazards = [];
  d.shots = [];
  d.zapCount = 0;
  d.buffer = {};
  d.stats.combo = 0;
  for (const f of d.units) {
    d.set(f, f.id ? 'cast' : 'block');
    f.y = f.vx = f.vy = f.invul = f.strikes = f.chain = f.glow = 0;
    f.charge = 0;
    f.counterWindow = 0;
    f.feint = false;
    f.jumps = 0;
    f.chill = 0;
  }
  const side = Math.sign(e.x - p.x) || 1;
  const mid = clamp((e.x + p.x) / 2, 280, WORLD_W - 280);
  e.x = mid + side * 149;
  p.x = mid - side * 149;
  e.face = -side;
  p.face = side;
  d.releasePressure(e); e.staggered=0;
  resetPlan(d, 0.3);
  d.send('awaken', e, null, { final: true });
}
// v19：故事系统「月落」阅读记录（仅本地存档）：'prologue' | '1'..'16' | 'ending'；旧档缺省 []；非法值丢弃。
// 只保存“已读”标记；章节解锁由 cleared 推导（旧档 cleared=16 无 storyRead → 全部章节+终章可读）。
const STORY_READ_ORDER = ['prologue', ...Array.from({ length: 16 }, (_, i) => String(i + 1)), 'ending'];
function normalizeStoryRead(raw) {
  const out = [];
  if (!Array.isArray(raw)) return out;
  for (const v of raw) {
    let key = null;
    if (typeof v === 'number') key = Number.isInteger(v) ? String(v) : null;
    else if (typeof v === 'string') key = v.trim();
    if (key && STORY_READ_ORDER.includes(key) && !out.includes(key)) out.push(key);
  }
  return STORY_READ_ORDER.filter((k) => out.includes(k));
}
function readJourney(storage) {
  const state = { cleared: 0, selected: 0, weapons: [...STARTER_WEAPONS], weapon: 'katana', storyRead: [] };
  try {
    const saved = JSON.parse(storage.getItem('blade-route-v1'));
    if (Number.isInteger(saved?.cleared)) state.cleared = clamp(saved.cleared, 0, route.length);
    const last = Math.min(route.length - 1, state.cleared);
    state.selected = Number.isInteger(saved?.selected) ? clamp(saved.selected, 0, last) : last;
    // 武器：白夜的太刀与折扇始终可用；击败过的关卡才解锁对应兵器（旧存档没有 weapons 字段 → 初始两把）。
    const unlocked = new Set(STARTER_WEAPONS);
    if (Array.isArray(saved?.weapons)) {
      for (const w of saved.weapons) {
        const def = WEAPONS[w];
        if (def && def.level >= 0 && def.level < state.cleared) unlocked.add(w);
      }
    }
    state.weapons = WEAPON_ORDER.filter((w) => unlocked.has(w));
    if (saved?.weapon && state.weapons.includes(saved.weapon)) state.weapon = saved.weapon;
    // v19：故事已读记录（旧档无该字段 → []；非数组/非法值 → 丢弃；去重并按阅读序规范化）。
    state.storyRead = normalizeStoryRead(saved?.storyRead);
  } catch {}
  return state;
}
function saveJourney(state, level, won) {
  // v19：level<0（例如只标记故事已读）不再提前 return——仍写 localStorage，但不改 cleared/selected/weapons（保持旧语义）。
  if (level >= 0) {
    if (won) {
      state.cleared = Math.max(state.cleared, level + 1);
      // 击败该关敌人 → 夺其武器（自动装备，可在选关/战斗中切换）
      const w = route[level]?.weapon;
      if (w && WEAPONS[w] && !state.weapons.includes(w)) {
        state.weapons = WEAPON_ORDER.filter((id) => STARTER_WEAPONS.includes(id) || state.weapons.includes(id) || id === w);
        state.weapon = w;
      }
    }
    state.selected = Math.min(level + Number(won), route.length - 1);
  }
  state.storyRead = normalizeStoryRead(state.storyRead);
  try {
    localStorage.setItem(
      'blade-route-v1',
      JSON.stringify({
        cleared: state.cleared,
        selected: state.selected,
        weapons: state.weapons,
        weapon: state.weapon,
        storyRead: state.storyRead,
      }),
    );
  } catch {}
}

// Four situational routes per encounter; all keys use the existing wind/live/end and reach data.
const DUEL_ROUTES = [
 ['sweep stab','lunge sweep','heavy stab','stab sweep heavy'],
 ['diag back stab','lunge back','breaker sweep','fastCut stab back diag'],
 ['thrust diag heavy','lunge rise','heavy crouch','diag stab chop'],
 ['diag back sweep','lunge stab jumpcut','breaker chop','blinkcut back stab chop'],
 ['hcut hchop','jumpcut hslam','grab heavy','hcut stab hslam'],
 ['sweep fastDiag slowStab','lunge back diag','breaker rise heavy','fastStab sweep jumpcut slowChop'],
 ['scut back ssweep','lunge scut ssweep','grab slowBack','fastCrouch fastBack ssweep slowCut'],
 ['fastBack thrust slowDiag','lunge blinkcut heavy','breaker fastStab slowChop','blinkcut back slowStab jumpcut'],
 ['pthrust psweep rise','lunge pthrust2 slowStab','breaker psweep','pthrust fastBack psweep pthrust2'],
 ['hcut fastBack hslam','jumpcut hcut slowChop','breaker grab hchop','hslam fastCrouch slowBack jumpcut hslam'],
 ['diag crouch fastBack','lunge jumpcut diag','breaker fastDiag','fastStab back fastCut slowDiag'],
 ['fastCut fastBack ssweep','lunge scut slowBack','grab scut slowDiag','fastDiag blinkcut fastBack slowCut'],
 ['fastStab fastDiag back','lunge fastCut heavy','breaker back slowStab','blinkcut fastCrouch fastStab slowChop'],
 ['psweep fastDiag pthrust2','lunge pthrust rise','breaker psweep slowChop','pthrust back jumpcut psweep slowStab'],
 ['slowBack fastStab hslam','jumpcut slowDiag rise','grab hcut slowChop','hslam fastBack jumpcut slowChop hslam'],
 ['diag fastBack rise slowDiag','blinkcut fastStab jumpcut slowCut','breaker slowStab fastBack heavy','fastCrouch blinkcut fastDiag slowBack rise slowChop']
];

function motionRhythm(keys){return keys.map((k,j)=>j===0?"A":attacks[k].slow?"______A":j===1?"_A":"___A").join("")}
