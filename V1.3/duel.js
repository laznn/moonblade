'use strict';

// World coordinates stay fixed at 768 × 432 regardless of display size.
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
// 白夜的五连斩：斩 → 突刺 → 重斩 → 上挑(击飞) → 裂空斩(破防)。
const COMBO = ['cut', 'thrust', 'chop', 'rise', 'cleave'];
const attacks = {
  // —— 白夜 ——
  cut: { wind: 0.092, live: 0.095, end: 0.33, reach: 135, step: 19, damage: 5, push: 72, stun: 0.266, pose: 5 },
  thrust: {
    wind: 0.112,
    live: 0.104,
    end: 0.38,
    reach: 157,
    step: 24,
    damage: 6,
    push: 101,
    stun: 0.3,
    pose: 4,
  },
  chop: {
    wind: 0.19,
    live: 0.119,
    end: 0.59,
    reach: 146,
    step: 33,
    damage: 9,
    push: 362,
    stun: 0.354,
    pose: 5,
  },
  rise: {
    wind: 0.1,
    live: 0.1,
    end: 0.44,
    reach: 140,
    step: 20,
    damage: 7,
    push: 96,
    stun: 0.34,
    pose: 5,
    launch: true,
    up: 125,
  },
  cleave: {
    wind: 0.17,
    live: 0.13,
    end: 0.62,
    reach: 168,
    step: 34,
    damage: 12,
    push: 430,
    stun: 0.44,
    pose: 5,
    guardBreak: true,
  },
  dive: {
    wind: 0.076,
    live: 0.205,
    end: 0.364,
    reach: 125,
    step: 28,
    damage: 9,
    push: 163,
    stun: 0.273,
    pose: 5,
    guardBreak: true,
    down: -104,
  },
  lunge: {
    wind: 0.13,
    live: 0.11,
    end: 0.4,
    reach: 175,
    step: 74,
    damage: 8,
    push: 190,
    stun: 0.3,
    pose: 4,
    thrust: true,
    warn: '突',
  },
  execute: {
    wind: 0.12,
    live: 0.14,
    end: 0.64,
    reach: 168,
    step: 36,
    damage: 32,
    push: 220,
    stun: 0.7,
    pose: 4,
    execute: true,
  },
  counter: {
    wind: 0.1,
    live: 0.12,
    end: 0.58,
    reach: 180,
    step: 54,
    damage: 15,
    push: 360,
    stun: 0.46,
    pose: 4,
  },
  charge: {
    wind: 0.1,
    live: 0.15,
    end: 0.6,
    reach: 160,
    step: 32,
    damage: 12,
    push: 320,
    stun: 0.42,
    pose: 5,
    armor: true,
    guardBreak: true,
    warn: '破',
  },
  chargeMax: {
    wind: 0.12,
    live: 0.17,
    end: 0.72,
    reach: 178,
    step: 40,
    damage: 20,
    push: 470,
    stun: 0.52,
    pose: 5,
    armor: true,
    guardBreak: true,
    warn: '破',
  },
  // ── v1.2 魂与刃：极意蓄力斩 / 空中二连斩 / 七大兵器系专属战技 ──
  chargePerfect: {
    wind: 0.1,
    live: 0.17,
    end: 0.66,
    reach: 194,
    step: 56,
    damage: 25,
    push: 500,
    stun: 0.56,
    pose: 5,
    armor: true,
    guardBreak: true,
    postureExtra: 18,
    warn: '破',
    name: '极意蓄力斩',
  },
  airCut: {
    wind: 0.065,
    live: 0.09,
    end: 0.27,
    reach: 148,
    step: 22,
    damage: 7,
    push: 54,
    stun: 0.3,
    pose: 5,
    up: 96,
    down: -86,
    airJuggle: true,
    name: '空连斩',
  },
  airSpin: {
    wind: 0.075,
    live: 0.11,
    end: 0.32,
    reach: 160,
    step: 26,
    damage: 9,
    push: 82,
    stun: 0.34,
    pose: 5,
    up: 104,
    down: -88,
    airJuggle: true,
    name: '旋空斩',
  },
  artBlade: {
    wind: 0.13,
    live: 0.12,
    end: 0.45,
    reach: 198,
    step: 132,
    damage: 16,
    push: 240,
    stun: 0.42,
    pose: 4,
    art: true,
    invulWind: 0.22,
    postureExtra: 22,
    name: '居合·断月',
  },
  artFan: {
    wind: 0.09,
    live: 0.1,
    end: 0.42,
    reach: 148,
    step: -86,
    damage: 8,
    push: 140,
    stun: 0.3,
    pose: 5,
    art: true,
    invulWind: 0.22,
    jump: 165,
    fan: { count: 2, range: 390, speed: 600, damage: 8, push: 120, stun: 0.28, delay: 0.04, gap: 0.08 },
    name: '回风·返羽',
  },
  artHeavy: {
    wind: 0.21,
    live: 0.15,
    end: 0.6,
    reach: 186,
    step: 46,
    damage: 18,
    push: 420,
    stun: 0.48,
    pose: 5,
    art: true,
    armor: true,
    guardBreak: true,
    postureExtra: 26,
    shot: { kind: 'wave', count: 1, speed: 500, damage: 9, push: 180, stun: 0.32, delay: 0.09 },
    name: '金刚·崩山',
  },
  artTwin: {
    wind: 0.075,
    live: 0.13,
    end: 0.39,
    reach: 164,
    step: 96,
    damage: 12,
    push: 110,
    stun: 0.34,
    pose: 5,
    art: true,
    shot: { kind: 'wave', count: 2, speed: 450, damage: 5, push: 70, stun: 0.24, delay: 0.04, gap: 0.07 },
    name: '影袭·乱刃',
  },
  artScythe: {
    wind: 0.13,
    live: 0.14,
    end: 0.47,
    reach: 226,
    step: 30,
    damage: 14,
    push: 180,
    stun: 0.4,
    pose: 5,
    art: true,
    pull: true,
    guardBreak: true,
    postureExtra: 18,
    name: '冥锁·夺魂',
  },
  artPolearm: {
    wind: 0.12,
    live: 0.14,
    end: 0.45,
    reach: 238,
    step: 110,
    damage: 16,
    push: 260,
    stun: 0.4,
    pose: 4,
    art: true,
    armor: true,
    thrust: true,
    guardBreak: true,
    postureExtra: 22,
    name: '贯月·龙突',
  },
  artRanged: {
    wind: 0.1,
    live: 0.06,
    end: 0.38,
    reach: 90,
    step: -76,
    damage: 7,
    push: 110,
    stun: 0.26,
    pose: 4,
    art: true,
    invulWind: 0.2,
    melee: false,
    shot: { kind: 'arrow', count: 3, speed: 620, damage: 7, push: 120, stun: 0.28, delay: 0, gap: 0.06 },
    name: '满弓·穿云',
  },
  // v16：太刀奥义「月影一闪」= 一闪——起手瞬身到敌人背后，0.13s 后一闪斩落（step 141→30 防瞬移后穿过去）。
  // blinkWeapon:'katana'：只有太刀瞬移；霜月/雷切虽共用 moon（伤害/击退/硬直/顿帧不变），但只作正常突进斩。
  moon: {
    wind: 0.13,
    live: 0.1,
    end: 0.66,
    reach: 201,
    step: 30,
    damage: 22,
    push: 415,
    stun: 0.56,
    pose: 4,
    ult: true,
    blink: 92,
    blinkWeapon: 'katana',
    name: '月影一闪',
  },
  // —— 夺来的武器：招式池（白夜用；数值会再乘武器 stats）——
  // 重武器：重劈 / 崩地
  hcut: { wind: 0.15, live: 0.1, end: 0.4, reach: 152, step: 24, damage: 9, push: 120, stun: 0.3, pose: 5 },
  hchop: { wind: 0.24, live: 0.13, end: 0.64, reach: 160, step: 34, damage: 13, push: 380, stun: 0.4, pose: 5 },
  hslam: { wind: 0.32, live: 0.16, end: 0.78, reach: 174, step: 42, damage: 16, push: 470, stun: 0.48, pose: 5, guardBreak: true },
  // 长兵：横扫 / 突刺
  psweep: { wind: 0.18, live: 0.14, end: 0.56, reach: 202, step: 34, damage: 10, push: 250, stun: 0.36, pose: 5 },
  pthrust: { wind: 0.12, live: 0.11, end: 0.38, reach: 206, step: 40, damage: 7, push: 110, stun: 0.3, pose: 4, thrust: true },
  pthrust2: { wind: 0.16, live: 0.12, end: 0.46, reach: 222, step: 48, damage: 9, push: 190, stun: 0.34, pose: 4, thrust: true },
  // 双短刃 / 双镰：速斩
  tslash: { wind: 0.07, live: 0.075, end: 0.25, reach: 126, step: 16, damage: 4, push: 42, stun: 0.22, pose: 5 },
  tstab: { wind: 0.075, live: 0.08, end: 0.26, reach: 142, step: 22, damage: 4, push: 52, stun: 0.22, pose: 4, thrust: true },
  tsweep: { wind: 0.1, live: 0.1, end: 0.34, reach: 152, step: 20, damage: 6, push: 100, stun: 0.28, pose: 5 },
  // 锁镰：钩拉
  scut: { wind: 0.16, live: 0.12, end: 0.48, reach: 172, step: 26, damage: 8, push: 220, stun: 0.32, pose: 5, pull: true },
  ssweep: { wind: 0.19, live: 0.15, end: 0.58, reach: 188, step: 30, damage: 10, push: 250, stun: 0.36, pose: 5, pull: true },
  // 远程：箭 / 剑气
  shotA: {
    wind: 0.13, live: 0.05, end: 0.34, reach: 80, step: 0, damage: 8, push: 110, stun: 0.26, pose: 4, melee: false,
    shot: { kind: 'arrow', count: 1, speed: 560, damage: 8, push: 110, stun: 0.26, delay: 0 },
  },
  shotB: {
    wind: 0.16, live: 0.05, end: 0.38, reach: 80, step: 0, damage: 7, push: 100, stun: 0.26, pose: 4, melee: false,
    shot: { kind: 'arrow', count: 2, speed: 560, damage: 7, push: 100, stun: 0.26, delay: 0, gap: 0.09 },
  },
  shotC: {
    wind: 0.2, live: 0.05, end: 0.44, reach: 80, step: 0, damage: 7, push: 110, stun: 0.28, pose: 4, melee: false,
    shot: { kind: 'arrow', count: 3, speed: 580, damage: 7, push: 110, stun: 0.28, delay: 0, gap: 0.08 },
  },
  beam: {
    wind: 0.2, live: 0.12, end: 0.56, reach: 150, step: 28, damage: 10, push: 220, stun: 0.36, pose: 5,
    shot: { kind: 'wave', count: 1, speed: 470, damage: 8, push: 160, stun: 0.3, delay: 0.08 },
  },
  // 霜月：末段冰霜剑气
  frostwave: {
    wind: 0.18, live: 0.12, end: 0.56, reach: 152, step: 28, damage: 10, push: 230, stun: 0.36, pose: 5,
    shot: { kind: 'wave', count: 1, speed: 480, damage: 8, push: 170, stun: 0.3, delay: 0.08 },
  },
  // 狱炎：末段双焰浪
  infernowave: {
    wind: 0.28, live: 0.15, end: 0.72, reach: 168, step: 34, damage: 13, push: 340, stun: 0.42, pose: 5, guardBreak: true,
    shot: { kind: 'wave', count: 2, speed: 520, damage: 8, push: 190, stun: 0.32, delay: 0.12, gap: 0.14 },
  },
  // 扇子：三连击（扇击 → 回扇 → 飞扇）；第三击掷出飞扇，飞出去再飞回来（去/回各命中一次）
  fanslash: { wind: 0.08, live: 0.085, end: 0.3, reach: 142, step: 20, damage: 5, push: 70, stun: 0.25, pose: 4 },
  fanflick: { wind: 0.09, live: 0.09, end: 0.32, reach: 150, step: 22, damage: 6, push: 90, stun: 0.27, pose: 5 },
  fanthrow: {
    wind: 0.14, live: 0.12, end: 0.46, reach: 158, step: 24, damage: 8, push: 160, stun: 0.32, pose: 5,
    fan: { count: 1, range: 360, speed: 560, damage: 9, push: 130, stun: 0.28, delay: 0.06 },
  },
  // 奥义：长枪贯穿 / 战锤崩地 / 双镰回旋 / 箭雨齐射 / 日轮天罚
  pierce: { wind: 0.26, live: 0.22, end: 0.76, reach: 300, step: 190, damage: 24, push: 380, stun: 0.52, pose: 4, ult: true },
  quake: {
    wind: 0.3, live: 0.2, end: 0.84, reach: 252, step: 120, damage: 24, push: 500, stun: 0.56, pose: 5, ult: true,
    shot: { kind: 'wave', count: 2, speed: 520, damage: 9, push: 220, stun: 0.34, delay: 0.12, gap: 0.14 },
  },
  reap: { wind: 0.24, live: 0.24, end: 0.74, reach: 236, step: 150, damage: 20, push: 330, stun: 0.48, pose: 5, ult: true },
  volley: {
    wind: 0.28, live: 0.06, end: 0.74, reach: 80, step: 20, damage: 10, push: 140, stun: 0.3, pose: 4, ult: true, melee: false,
    volley: { count: 6, speed: 600, damage: 6, push: 130, stun: 0.26, gap: 0.07, enemyCount: 4, enemySpeed: 450, enemyDamage: 8, enemyRadius: 26, enemyGap: 0.07 },
  },
  solar: {
    wind: 0.32, live: 0.24, end: 0.88, reach: 272, step: 126, damage: 22, push: 480, stun: 0.56, pose: 5, ult: true,
    shot: { kind: 'wave', count: 2, speed: 500, damage: 9, push: 220, stun: 0.34, delay: 0.1, gap: 0.12 },
  },
  // 扇子奥义：回风·千羽 —— 一记大扇斩 + 三把飞扇来回刮过战场
  gale: {
    wind: 0.26, live: 0.22, end: 0.78, reach: 210, step: 120, damage: 20, push: 460, stun: 0.52, pose: 5, ult: true,
    fan: { count: 3, range: 430, speed: 640, damage: 8, push: 160, stun: 0.3, delay: 0.1, gap: 0.09 },
  },
  // —— v14 新动作（玩家 / 通用 + Boss 快慢刀；键名固定）——
  // 玩家/通用：斜斩 / 回身斩 / 蹲斩 / 跳斩 / 闪身斩
  diag: { wind: 0.17, live: 0.11, end: 0.43, reach: 154, step: 30, damage: 9, push: 170, stun: 0.32, pose: 5, name: '斜斩' },
  back: { wind: 0.22, live: 0.13, end: 0.52, reach: 160, step: 34, damage: 11, push: 240, stun: 0.36, pose: 5, name: '回身斩' },
  // 蹲斩：低姿态——down:-46（spec）+ up:46：目标跳起（y>46）时落空，即「跳过可躲」；地面目标正常命中。
  crouch: {
    wind: 0.18, live: 0.12, end: 0.45, reach: 142, step: 22, damage: 8, push: 120, stun: 0.3, pose: 5, down: -46, up: 46,
    name: '蹲斩',
  },
  // 跳斩：起跳 250（滞空 ≈0.541s < end 0.60，收招前落地；否则收招后仍滞空，按住 J 会变成下劈 dive 打断连段）。
  jumpcut: {
    wind: 0.23, live: 0.16, end: 0.6, reach: 162, step: 58, damage: 12, push: 280, stun: 0.38, pose: 5, jump: 250,
    name: '跳斩',
  },
  blinkcut: {
    wind: 0.26, live: 0.14, end: 0.56, reach: 168, step: 30, damage: 12, push: 220, stun: 0.38, pose: 4,
    thrust: true, warn: '突', blink: 86, name: '闪身斩',
  },
  // 快刀（Boss 用；short windup；light hit-stop 档）
  fastCut: { wind: 0.14, live: 0.085, end: 0.33, reach: 150, step: 34, damage: 8, push: 120, stun: 0.25, pose: 5, fast: true, name: '快横斩' },
  fastStab: {
    wind: 0.12, live: 0.085, end: 0.31, reach: 166, step: 46, damage: 8, push: 140, stun: 0.25, pose: 4,
    thrust: true, warn: '突', fast: true, name: '快突刺',
  },
  fastDiag: { wind: 0.15, live: 0.09, end: 0.35, reach: 154, step: 36, damage: 9, push: 140, stun: 0.27, pose: 5, fast: true, name: '快斜斩' },
  fastBack: { wind: 0.16, live: 0.1, end: 0.39, reach: 156, step: 30, damage: 9, push: 160, stun: 0.28, pose: 5, fast: true, name: '快回身斩' },
  fastCrouch: {
    wind: 0.14, live: 0.09, end: 0.34, reach: 140, step: 24, damage: 8, push: 110, stun: 0.25, pose: 5, down: -46, up: 46,
    fast: true, name: '快蹲斩',
  },
  // 慢刀（Boss 用；长蓄力、霸体、可弹反/闪避/识破；heavy hit-stop 档）
  slowCut: {
    wind: 0.82, live: 0.16, end: 1.22, reach: 176, step: 40, damage: 17, push: 320, stun: 0.44, pose: 5,
    slow: true, armor: true, warn: '破', name: '慢横斩',
  },
  slowChop: {
    wind: 0.98, live: 0.18, end: 1.42, reach: 182, step: 44, damage: 20, push: 380, stun: 0.48, pose: 5,
    slow: true, armor: true, guardBreak: true, warn: '破', name: '慢重劈',
  },
  slowStab: {
    wind: 0.78, live: 0.15, end: 1.15, reach: 194, step: 72, damage: 16, push: 300, stun: 0.42, pose: 4,
    slow: true, armor: true, thrust: true, warn: '突', name: '慢突刺',
  },
  slowDiag: {
    wind: 0.86, live: 0.16, end: 1.26, reach: 178, step: 42, damage: 17, push: 330, stun: 0.44, pose: 5,
    slow: true, armor: true, warn: '破', name: '慢斜斩',
  },
  slowBack: {
    wind: 0.76, live: 0.16, end: 1.18, reach: 174, step: 38, damage: 16, push: 300, stun: 0.42, pose: 5,
    slow: true, armor: true, warn: '破', name: '慢回身斩',
  },
  // —— 敌人 ——
  sweep: {
    wind: 0.397,
    live: 0.115,
    end: 0.827,
    reach: 149,
    step: 27,
    damage: 10,
    push: 218,
    stun: 0.248,
    pose: 5,
  },
  stab: {
    wind: 0.333,
    live: 0.121,
    end: 0.78,
    reach: 161,
    step: 46,
    damage: 9,
    push: 155,
    stun: 0.245,
    pose: 4,
    thrust: true,
    warn: '突',
  },
  riposte: {
    wind: 0.342,
    live: 0.105,
    end: 0.845,
    reach: 160,
    step: 43,
    damage: 16,
    push: 488,
    stun: 0.36,
    pose: 4,
    warn: '反',
  },
  heavy: {
    wind: 0.627,
    live: 0.148,
    end: 1.254,
    reach: 160,
    step: 61,
    damage: 17,
    push: 348,
    stun: 0.346,
    pose: 5,
    armor: true,
    warn: '破',
  },
  breaker: {
    wind: 0.52,
    live: 0.13,
    end: 1.0,
    reach: 158,
    step: 44,
    damage: 15,
    push: 300,
    stun: 0.4,
    pose: 5,
    armor: true,
    guardBreak: true,
    warn: '破',
  },
  grab: {
    wind: 0.42,
    live: 0.11,
    end: 0.9,
    reach: 110,
    step: 30,
    damage: 13,
    push: 140,
    stun: 0.5,
    pose: 5,
    unblockable: true,
    unparryable: true,
    warn: '投',
  },
  blink: {
    wind: 0.28,
    live: 0.11,
    end: 0.58,
    reach: 150,
    step: 30,
    damage: 10,
    push: 170,
    stun: 0.34,
    pose: 4,
    thrust: true,
    warn: '突',
  },
  inferno: {
    wind: 0.856,
    live: 0.22,
    end: 1.66,
    reach: 217,
    step: 130,
    damage: 23,
    push: 420,
    stun: 0.47,
    pose: 5,
    ult: true,
    armor: true,
  },
  tempest: {
    wind: 0.7,
    live: 0.2,
    end: 1.32,
    reach: 195,
    step: 100,
    damage: 20,
    push: 400,
    stun: 0.45,
    pose: 4,
    ult: true,
    armor: true,
  },
  glacier: {
    wind: 0.78,
    live: 0.22,
    end: 1.44,
    reach: 205,
    step: 110,
    damage: 22,
    push: 400,
    stun: 0.48,
    pose: 5,
    ult: true,
    armor: true,
  },
  judgment: {
    wind: 0.8,
    live: 0.24,
    end: 1.5,
    reach: 236,
    step: 118,
    damage: 26,
    push: 460,
    stun: 0.5,
    pose: 5,
    ult: true,
    armor: true,
  },
};
// 节奏型解析（v14）：字符串由 `A`（出招）与 `_`（停顿）组成；相邻两个 A 之间 `_` 的个数
// = 两次出招开始时刻之间的间隔（单位 beat 秒）。例：`A___A_A` → [3, 1]。导出以便测试。
function rhythmGaps(pattern) {
  const s = String(pattern || '').replace(/[^A_]/g, '');
  const pos = [];
  for (let i = 0; i < s.length; i++) if (s[i] === 'A') pos.push(i);
  const gaps = [];
  for (let i = 1; i < pos.length; i++) gaps.push(pos[i] - pos[i - 1] - 1);
  return gaps;
}
// v30：Boss 的有效招式时间轴（含 BOSS_RHYTHM 的慢起/长收）；玩家与旧测试没有 f.atk 时回退原表。
function attackOf(f) {
  return f && (f.atk || (f.attack ? attacks[f.attack] : null));
}
const newFighter = (id) => ({
  id,
  x: id ? 788 : 364,
  face: id ? -1 : 1,
  y: 0,
  vy: 0,
  vx: 0,
  hp: 100,
  maxHp: 100,
  ghost: 100,
  energy: 100 / 3,
  act: 'idle',
  age: 0,
  duration: 0,
  step: 0,
  glow: 0,
  invul: 0,
  dashCD: 0,
  parryCD: 0,
  guardWindow: 0,
  counterWindow: 0,
  // v27：反击窗口来源（parry=架势未破的弹反 / dodge=完美闪避）；只用于 HUD 文案，不改输入/判定。
  counterKind: '',
  stamina: 100,
  staminaMax: 100,
  staminaDelay: 0,
  dodgeGrace: 0,
  posture: 0,
  postureMax: 100,
  postureDelay: 0,
  staggered: 0,
  // v23：当前这一招之后还有多少招「已排定的连段后续」；非连段招为 0。
  sequence: 0,
  move: 0,
  chain: 0,
  chainClock: 0,
  charge: 0,
  jumps: 0,
  strikes: 0,
  locked: false,
  attack: null,
  atk: null,
  hit: false,
  swung: false,
  feint: false,
  walk: 0,
  stepClock: 0,
  stepAlt: 0,
  weapon: null,
  weaponFamily: null,
  chill: 0,
  // v15：体型（相对主角倍数；主角 1.0；Boss 按关卡 1.0–3.0；无 encounter/训练=1）。
  size: 1,
  // v18：药水（仅主角持有；敌方恒 0）。容量每关由 spawn 按 potionSlots(level) 设定并回满；不跨关、不进存档。
  potions: 0,
  potionMax: 2,
  potionCD: 0, // 喝药冷却（0.2s，防连点）
  // v1.2：虚血回夺 / 空中连斩与空闪 / 战技与流转冷却 / 极意蓄力窗口
  rallyHp: 0,
  rallyClock: 0,
  airChain: 0,
  airDashes: 0,
  artCD: 0,
  kiPulseCD: 0,
  justChargeClock: 0,
  ultSpent: false,
});
const freshPlan = () => ({
  delay: 0.62,
  defend: 0,
  back: 0,
  count: 0,
  // v27：完整连段计数 / 拉开距离（后撤-衔接）状态。spaceWant 只会被 bot 消费一次。
  combos: 0,
  spaceWant: false,
  spaceFollow: false,
  spaceLast: -1,
  urge: 0,
  follow: false,
  special: 0.94,
  castIndex: 0,
  queue: [],
  dodge: 0,
  parryCd: 0,
  blinkCd: 0,
  grabCd: 0,
  // v14：节奏型 / 当前缺口下标（bot 按 gap * beat * tempo 计算下一招延迟）
  pattern: '',
  qi: 0,
});
class Duel {
  constructor(signal, level = -1, difficulty = 'normal', opts = {}) {
    this.send = (event,target,source,data)=>{
      if(this.level>=8 && !this.practice && this.units) {
        let delta=0;
        if(event==='hit'&&target===this.units[0]) delta=-(data?.hazard?21:10+Math.min(13,(data?.damage||0)*.55));
        if(event==='awaken') delta=-10;
        if(target===this.units[0] && ['evade','parry','perceive'].includes(event))delta=event==='parry'?22:16;
        if(event==='stagger'&&target===this.units[1])delta=15;
        if(delta)this.mind=clamp(this.mind+delta,0,100);
      }
      signal(event,target,source,data);
    };
    this.diffKey = DIFFICULTIES[difficulty] ? difficulty : 'normal';
    this.diff = DIFFICULTIES[this.diffKey];
    // v30：实际游戏启用 Boss 节奏/变招重制；旧 Node 回归不传 opts，保留原时间轴与旧档案行为。
    this.bossFeel = !!(opts && opts.bossFeel);
    // v1.2：魂与刃完整战斗增强开关（实机开启；旧 Node 回归不传 opts.v12，保持 100% 历史兼容）。
    this.v12 = !!(opts && opts.v12);
    this.seals = Array.isArray(opts && opts.seals) ? opts.seals.slice(0, 2) : [];
    this.style = 0;
    this.styleHold = 0;
    this.styleRecent = [];
    this.styleRankCache = 0;
    this.playerLastHitAt = -9;
    this.practice = false;
    this.weaponId = 'katana';
    // v18：药水每次回复 50 生命（每关 spawn 回满、不跨关、不进存档）。
    // v24：喝药改为完整动作：动作结束才回血，期间不能攻防移动，受击打断且不耗瓶。
    this.potionHeal = typeof POTION_HEAL === 'number' ? POTION_HEAL : 50;
    this.potionTime = typeof POTION_DRINK_TIME === 'number' ? POTION_DRINK_TIME : 0.75;
    this.reset(level);
  }
  // v30：Boss 的有效 AI 档案（低弹反 / 高虚招 / 中途变招）。旧测试不启用，避免破坏原有断言。
  bossProfile() {
    const level = this.encounter;
    if (!level) return classicAI;
    if (!this.bossFeel) return level.ai || classicAI;
    const tune = typeof BOSS_BEHAVIOR !== 'undefined' ? BOSS_BEHAVIOR[this.level] : null;
    return tune ? { ...level.ai, ...tune } : level.ai || classicAI;
  }
  // v30：只给敌方招式套 BOSS_RHYTHM；玩家与奥义保持原时间轴。
  timedAttackFor(f, key, base = attacks[key]) {
    if (!f || !f.id || !this.bossFeel || this.level < 0) return base;
    return typeof bossRhythmAttack === 'function' ? bossRhythmAttack(this.level, base) : base;
  }
  setDifficulty(key) {
    this.diffKey = DIFFICULTIES[key] ? key : 'normal';
    this.diff = DIFFICULTIES[this.diffKey];
  }
  setSeals(list) {
    this.seals = Array.isArray(list) ? list.filter((id) => typeof BLADE_SEALS === 'undefined' || BLADE_SEALS[id]).slice(0, 2) : [];
  }
  hasSeal(id) {
    return !!(this.v12 && this.seals && this.seals.includes(id));
  }
  sealPostureMul(f) {
    return !f || f.id ? 1 : this.hasSeal('ashina') ? 1.28 : 1;
  }
  // ── v1.2 斩意评级（D → SS） ──
  styleRank() {
    if (!this.v12 || typeof STYLE_RANKS === 'undefined') return 0;
    let r = 0;
    for (let i = 0; i < STYLE_RANKS.length; i++) if (this.style >= STYLE_RANKS[i][0]) r = i;
    return r;
  }
  styleTier() {
    const r = this.styleRank();
    return typeof STYLE_RANKS !== 'undefined' ? STYLE_RANKS[r] : [0, 'D', '钝', 1, 1, 1, '#9e95ad'];
  }
  styleProgress() {
    if (!this.v12 || typeof STYLE_RANKS === 'undefined') return 0;
    const r = this.styleRank();
    const lo = STYLE_RANKS[r][0];
    const hi = r >= STYLE_RANKS.length - 1 ? 1000 : STYLE_RANKS[r + 1][0];
    return clamp((this.style - lo) / Math.max(1, hi - lo), 0, 1);
  }
  styleStaminaMul() {
    return this.v12 ? this.styleTier()[3] || 1 : 1;
  }
  stylePostureMul() {
    return this.v12 ? this.styleTier()[4] || 1 : 1;
  }
  styleQiMul() {
    return this.v12 ? this.styleTier()[5] || 1 : 1;
  }
  addStyle(kind, mul = 1) {
    if (!this.v12) return;
    const table = {
      combo: 12, air: 20, dive: 26, lunge: 20, charge: 32, chargePerfect: 52,
      art: 38, kipulse: 28, parry: 52, perceive: 68, evade: 56, stomp: 44,
      counter: 36, guardbreak: 34, stagger: 48, execute: 95, feint: 30, ult: 64,
    };
    const base = (table[kind] || 12) * mul;
    const rep = this.styleRecent.filter((k) => k === kind).length;
    const gain = base / (1 + 0.55 * rep);
    const prev = this.styleRank();
    this.style = clamp(this.style + gain, 0, 1000);
    this.styleHold = 2.1;
    this.styleRecent.push(kind);
    if (this.styleRecent.length > 6) this.styleRecent.shift();
    const next = this.styleRank();
    this.styleRankCache = next;
    if (next > prev && this.units) this.send('styleUp', this.units[0], null, { rank: next, tier: this.styleTier() });
  }
  breakStyle() {
    if (!this.v12) return;
    const prev = this.styleRank();
    this.style = Math.max(0, this.style * 0.42);
    this.styleHold = 0;
    this.styleRecent = [];
    this.styleRankCache = this.styleRank();
    if (prev >= 2 && this.units) this.send('styleBreak', this.units[0], null, { from: prev });
  }
  tickStyle(dt) {
    if (!this.v12) return;
    this.styleHold = Math.max(0, this.styleHold - dt);
    if (this.styleHold <= 0 && this.style > 0) {
      this.style = Math.max(0, this.style - (26 + this.style * 0.085) * dt);
      this.styleRankCache = this.styleRank();
    }
  }
  // ── v1.2 虚血回夺（Bloodborne Rally） ──
  recordRally(f, dmg) {
    if (!this.v12 || !f || f.id || dmg <= 0 || f.hp <= 0) return;
    const add = dmg * 0.72;
    f.rallyHp = clamp((f.rallyHp || 0) + add, 0, Math.max(0, f.maxHp - f.hp));
    f.rallyClock = 2.2;
    f.ghost = Math.max(f.ghost, Math.min(f.maxHp, f.hp + f.rallyHp));
  }
  recoverRally(f, baseAmount) {
    if (!this.v12 || !f || f.id || f.hp <= 0 || !(f.rallyHp > 0) || !(f.rallyClock > 0)) return 0;
    const mul = this.hasSeal('bloodmoon') ? 1.5 : 1;
    const want = Math.max(1, Math.round(baseAmount * mul));
    const room = Math.max(0, f.maxHp - f.hp);
    const heal = Math.min(room, Math.ceil(f.rallyHp), want);
    if (heal <= 0) return 0;
    f.hp += heal;
    f.rallyHp = Math.max(0, f.rallyHp - heal);
    this.stats.rallied = (this.stats.rallied || 0) + heal;
    this.send('rally', f, null, { heal });
    return heal;
  }
  // ── v1.2 仁王式「流转易武」（出招命中/收招时 Q/E 切刀回精取消后摇） ──
  kiPulseSwap(id) {
    const prev = this.weaponId;
    const w = this.setWeapon(id);
    if (!this.v12 || !this.units || this.phase !== 'fight' || prev === w.id) return false;
    const p = this.units[0];
    if (!p || p.hp <= 0 || p.kiPulseCD > 0) return false;
    const activeA = p.act === 'attack' ? attackOf(p) : null;
    const canPulse =
      (p.act === 'attack' && activeA && !activeA.ult && (p.hit || p.age >= activeA.wind + activeA.live * 0.8)) ||
      (this.elapsed - this.playerLastHitAt <= 0.65 && ['idle', 'run', 'attack', 'recoil'].includes(p.act));
    if (!canPulse) return false;
    p.kiPulseCD = 1.05;
    if (p.act === 'attack' || p.act === 'recoil') this.set(p, 'idle');
    const bonus = this.hasSeal('zanshin');
    const stGain = 22 + (bonus ? 18 : 0);
    const qiGain = 5 + (bonus ? 6 : 0);
    p.stamina = Math.min(p.staminaMax || 100, p.stamina + stGain);
    p.staminaDelay = 0;
    this.gain(p, qiGain);
    this.stats.kipulses = (this.stats.kipulses || 0) + 1;
    this.addStyle('kipulse');
    this.send('kipulse', p, null, { weapon: w.id, stamina: stGain });
    return true;
  }
  weaponArtInfo() {
    const fam = this.pweapon().family || 'blade';
    return (typeof WEAPON_ARTS !== 'undefined' && WEAPON_ARTS[fam]) || { key: 'artBlade', name: '居合·断月', desc: '' };
  }
  // 换武器：白夜装备已解锁的任意武器（局内 Q/E、选关界面或胜利自动装备）。
  setWeapon(id) {
    const w = WEAPONS[id] || WEAPONS.katana;
    this.weaponId = w.id;
    if (this.units) {
      const p = this.units[0];
      p.weapon = w.id;
      p.weaponFamily = w.family;
      // v13：换武器后从新武器第一招开始，避免继承上一把武器的连段进度（Q/E 切武器后按 J 不再从半路接）。
      p.chain = 0;
      p.chainClock = 0;
    }
    // v14：换武器重置全部被动状态（连珠/机括/锁魂/落雷计数…），避免跨武器继承。
    this.passiveHits = 0;
    this.pullArmed = false;
    this.streak = 0;
    this.lastHitAt = -9;
    this.playerLastHitAt = -9;
    this.lastTarget = -1;
    this.style = 0;
    this.styleHold = 0;
    this.styleRecent = [];
    this.styleRankCache = 0;
    this.zapCount = 0;
    return w;
  }
  // 对手的武器：关卡配置；无 encounter 的测试/训练对手 = 赤鬼的鬼丸；训练木桩不改刀。
  enemyWeapon() {
    if (this.encounter && this.encounter.weapon) return WEAPONS[this.encounter.weapon] || WEAPONS.katana;
    if (this.level < 0 && !this.practice) return WEAPONS.onimaru;
    return WEAPONS.katana;
  }
  pweapon() {
    return WEAPONS[this.weaponId] || WEAPONS.katana;
  }
  pstats() {
    return this.pweapon().stats;
  }
  pcombo() {
    return this.pweapon().combo;
  }
  pult() {
    return this.pweapon().ult || 'moon';
  }
  reset(level = this.level) {
    this.level = level;
    this.encounter = level < 0 ? null : route[level];
    // v15：单局制——wins/round 仅保留作记录/兼容，不再参与流程；round 恒为 1。
    this.wins = [0, 0];
    this.round = 1;
    this.stats = {
      combo: 0,
      best: 0,
      comboTime: 0,
      parries: 0,
      ults: 0,
      counters: 0,
      guardbreaks: 0,
      perceives: 0,
      dodges: 0,
      staggers: 0,
      executions: 0,
      feints: 0,
      arts: 0,
      stomps: 0,
      kipulses: 0,
      reflects: 0,
      rallied: 0,
    };
    this.slow = 0;
    this.enrage = false;
    this.mind = 100;
    this.style = 0;
    this.styleHold = 0;
    this.styleRecent = [];
    this.styleRankCache = 0;
    this.spawn('ready');
  }
  spawn(phase) {
    this.phase = phase;
    this.elapsed = this.freeze = this.slow = 0;
    this.enrage = false;
    this.seconds = 99;
    this.units = [newFighter(0), newFighter(1)];
    const e = this.units[1];
    if (this.encounter) e.maxHp = e.hp = e.ghost = Math.round(this.encounter.hp * this.diff.hp);
    // v15：体型——主角恒 1.0；Boss 取关卡 route[i].size；无 encounter / 训练木桩 = 1.0（practice 不套用关卡 size）。
    this.units[0].size = 1;
    e.size = this.practice ? 1 : this.encounter?.size || 1;
    // v18：药水——主角每关（含重试/下一关）回满：训练/无 encounter=2；L1–L3=2、L4–L7=3、L8–L11=4、L12–L15=5、L16=6。
    // 不跨关累计、不进存档；敌方无药水。重试/下一关都会重新 spawn，因此自然重置为满。
    this.units[0].potionMax = this.units[0].potions = typeof potionSlots === 'function' ? potionSlots(this.level) : 2;
    this.units[0].potionCD = 0;
    // v31：精力上限按药水同档成长；每关（含重试/下一关）回满，训练/无 encounter = 100。
    this.units[0].staminaMax = typeof staminaCap === 'function' ? staminaCap(this.level) : 100;
    this.units[0].stamina = this.units[0].staminaMax;
    e.staminaMax = 100;
    e.stamina = 100;
    e.potionMax = e.potions = 0;
    e.potionCD = 0;
    // v14：架势条上限（白夜 100；敌方按关卡 140→420，无 encounter/训练 160）与架势/被动状态重置。
    this.units[0].postureMax = 100;
    e.postureMax = this.encounter?.posture || 160;
    for (const f of this.units) {
      f.posture = 0;
      f.postureDelay = 0;
      f.staggered = 0;
    }
    this.passiveHits = 0;
    this.pullArmed = false;
    this.streak = 0;
    this.lastHitAt = -9;
    this.playerLastHitAt = -9;
    this.lastTarget = -1;
    this.style = 0;
    this.styleHold = 0;
    this.styleRecent = [];
    this.styleRankCache = 0;
    this.hazards = [];
    this.shots = [];
    this.zapCount = 0;
    {
      const pw = this.pweapon();
      const ew = this.enemyWeapon();
      this.units[0].weapon = pw.id;
      this.units[0].weaponFamily = pw.family;
      this.units[1].weapon = ew.id;
      this.units[1].weaponFamily = ew.family;
    }
    this.awake = false;
    this.plan = freshPlan();
    this.intent = { serial:0, observed:-1, read:0, air:0, hold:0, chase:0, repeat:0, last:'', recent:[], route:'', openings:0 };
    this.stats.combo = this.stats.comboTime = 0;
    this.buffer = {};
    this.winner = -1;
    this.send('reset');
  }
  start() {
    if (this.phase !== 'ready') return;
    this.phase = 'fight';
    this.elapsed = 0;
    this.send('start');
  }
  // v24：喝药 = 完整动作。按下 R 先进入 drink（0.75s）；期间不能攻防移动，动作结束才回血/扣瓶。
  // 受击会打断（不耗瓶、不回血）；能打断的攻击来自 impact / 法阵。
  // 允许从 idle/run/block/charge/attack 起手（attack 会被取消为喝药）；stun/hurt/dash/recoil/perceive/空中不开始。
  // 返回：起手 {start:true, amount, duration, hp, left, max}；满血 {full:true,...}；空瓶 {empty:true,...}；不可用 null。
  // 满血/空瓶只提示，不进喝药动作。成功动作在 finishPotion 里才发送 'potion'。
  usePotion(f) {
    const who = f || (this.units && this.units[0]);
    if (!who || who.id || this.phase !== 'fight' || who.hp <= 0) return null;
    if ((who.potionCD || 0) > 0) return null; // 提示/起手冷却
    if (['hurt', 'stun', 'dash', 'recoil', 'perceive', 'down', 'drink'].includes(who.act)) return null;
    if (who.y > 0) return null;
    const amount = this.potionHeal || 50;
    const max = who.potionMax;
    if (who.hp >= who.maxHp) {
      who.potionCD = 0.2;
      const data = { full: true, heal: 0, amount, hp: who.hp, left: who.potions, max };
      this.send('potion', who, null, data);
      return data;
    }
    if (who.potions <= 0) {
      who.potionCD = 0.2;
      const data = { empty: true, heal: 0, amount, hp: who.hp, left: 0, max };
      this.send('potion', who, null, data);
      return data;
    }
    const data = { start: true, amount, duration: this.potionTime, hp: who.hp, left: who.potions, max };
    who.potionCD = 0.2;
    this.set(who, 'drink', this.potionTime);
    who.chain = 0;
    who.chainClock = 0;
    who.charge = 0;
    who.counterWindow = 0;
    who.feint = false;
    who.vx = 0;
    this.send('potionStart', who, null, data);
    return data;
  }
  // v24：喝药动作结束结算——此时才回血/扣瓶并发 'potion'。
  finishPotion(f) {
    if (!f || f.act !== 'drink') return null;
    const amount = this.potionHeal || 50;
    const max = f.potionMax;
    let data;
    if (f.hp >= f.maxHp) {
      data = { full: true, heal: 0, amount, hp: f.hp, left: f.potions, max };
    } else if (f.potions <= 0) {
      data = { empty: true, heal: 0, amount, hp: f.hp, left: 0, max };
    } else {
      const before = f.hp;
      f.hp = Math.min(f.maxHp, before + amount);
      f.potions--;
      data = { heal: f.hp - before, amount, hp: f.hp, left: f.potions, max };
    }
    this.set(f, 'idle');
    this.send('potion', f, null, data);
    return data;
  }
  tap(move) {
    // v24：药水不进输入缓冲——按下 R 起手喝药动作（动作结束才回血）。
    if (move === 'potion') return this.usePotion(this.units && this.units[0]);
    if (this.phase === 'fight') {
      if (this.v12) {
        this.buffer[move] =
          move === 'ult' ? 0.48 : move === 'skill' ? 0.26 : move === 'slash' ? 0.22 : move === 'jump' ? 0.22 : move === 'dash' ? 0.22 : move === 'block' ? 0.2 : 0.16;
      } else {
        // v27：跳跃缓冲从 0.14s 提到 0.20s。原先攻击/格挡收招后的 0.18s 硬直比缓冲还长，
        // 玩家在收招里按跳，缓冲先过期，就会吞输入、显得动作之间“顿一下”。
        this.buffer[move] = move === 'ult' ? 0.48 : move === 'slash' ? 0.19 : move === 'jump' ? 0.2 : 0.13;
      }
    }
  }
  set(f, act, duration = 0) {
    f.age = 0;
    f.act = act;
    f.duration = duration;
    f.move = 0;
    f.attack = null;
    f.atk = null;
    f.hit = false;
    f.swung = false;
    f.locked = false;
    f.feint = false;
    if (act !== 'run') {
      f.stepClock = 0;
      f.stepAlt = 0;
    }
    if (act !== 'block') f.guardWindow = 0;
  }
  gain(f, n) {
    if (!f.id) n *= this.diff.energyGain * this.styleQiMul();
    if (f.energy < 100 && f.energy + n >= 100) this.send('charged', f);
    f.energy = Math.min(100, f.energy + n);
  }
  cost(f, n) {
    // 白夜的精力：闪避 / 蓄力 / 格挡都要消耗，耗尽会被破防。
    if (f.id) return true;
    const c = n * this.diff.stamina;
    if (this.v12) {
      // v1.2：允许尾数透支（剩余 > 3 即可出手），透支归零后回气延迟加长，告别差 2 点体力按不出闪避的卡手感
      if (f.stamina <= 3) return false;
      f.stamina = Math.max(0, f.stamina - c);
      f.staminaDelay = f.stamina <= 0 ? 0.78 : 0.36;
      return true;
    }
    if (f.stamina < c) return false;
    f.stamina -= c;
    f.staminaDelay = 0.42;
    return true;
  }
  attack(f, key, comboIndex) {
    const a = this.timedAttackFor(f, key, attacks[key]);
    const foe = this.units[1 - f.id];
    // v23：首领的普通出招先视为单招；只有从 ai.queue 真正打出的连段后续才在 bot 里写入 sequence。
    if (f.id) {
      f.sequence = 0;
      // 后撤-衔接优先级只持续到首领真正开始下一招（无论这一招是否来自队列/奥义）。
      this.plan.spaceFollow = false;
    }
    // 反击斩 / 处决：自动转身面向对手（完美闪避穿到身后也能「乘胜追击」）
    if (key === 'counter' || key === 'execute') {
      if (foe && Math.abs(foe.x - f.x) > 4) f.face = Math.sign(foe.x - f.x);
    }
    // v16 §B：敌人每次出招（含连招下一招）起手时面向对手；玩家侧不自动改面向。
    // AI 手动绕背的 `blink` 保持既定朝向；瞬移招式（blinkcut / 太刀月影一闪）由下方 blink 分支自行设 face。
    if (f.id && foe && key !== 'blink' && !a.blink && Math.abs(foe.x - f.x) > 4) f.face = Math.sign(foe.x - f.x);
    this.set(f, 'attack', a.end);
    f.attack = key;
    if (f.id) f.atk = a;
    if (!f.id) {
      const m = this.intent;
      m.serial++;
      m.repeat = m.last === key ? Math.min(4,m.repeat + 1) : 0;
      m.last = key;
    } else if (a.ult) this.plan.queue.length = 0;
    // v14：跳斩（起跳）与闪身斩（瞬移到对手身后 + send('blink')）；既有 AI 手动瞬移的 `blink` 招式无这些字段，保持原逻辑。
    if (a.jump) {
      f.vy = a.jump;
      f.y = Math.max(f.y, 0.1);
    }
    if (a.blink) {
      // v16 §A：只有「无 blinkWeapon 限制」或武器匹配时才瞬移（太刀月影一闪 blinkWeapon:'katana'；
      // 霜月/雷切同用 moon 但武器不是太刀 → 不瞬移，只正常突进斩）。blinkcut 无 blinkWeapon → 任意武器可瞬移。
      const warps = !a.blinkWeapon || f.weapon === a.blinkWeapon;
      if (warps && foe) {
        // v15：体型越大瞬移越远——a.blink + (foe.size-1)×12（blinkcut 86；月影一闪 92，L16 3× → 116）；仍 clamp 场地。
        const blinkDist = a.blink + ((foe.size || 1) - 1) * 12;
        const fromLeft = f.x <= foe.x;
        f.x = clamp(fromLeft ? foe.x + blinkDist : foe.x - blinkDist, WORLD_MIN, WORLD_MAX);
        // 瞬移后面对面：原在左 → 落到对手右侧、面向左；原在右反之。
        f.face = fromLeft ? -1 : 1;
        this.send('blink', f);
      }
    }
    if (a.invulWind && !f.id) {
      f.invul = Math.max(f.invul, a.invulWind);
    }
    if (a.ult) {
      if (this.v12 && !f.id) {
        // v1.2：玩家奥义在刀锋真正挥出（swung）时才扣满剑气；若起手被投技打断则返还大部分剑气
        f.ultSpent = false;
        this.stats.ults++;
        this.addStyle('ult');
      } else {
        f.energy = 0;
        if (!f.id) {
          // v23/v27：奥义不再附带无敌帧，只能打真正的破绽（破势 / 收招 / 完美闪避追击）。
          this.stats.ults++;
        }
      }
      this.send('super', f);
    }
    if (a.warn) this.send('warning', f, null, { label: a.warn });
    if (!f.id) {
      const combo = this.pcombo();
      // 连段位置由按键路径传入的 comboIndex 决定：同一招式在连段里重复出现（如 重斩→重斩、
      // 单箭→双箭→单箭）时，indexOf 会永远命中第一次出现的位置，导致后段招式打不出来。
      const index = Number.isInteger(comboIndex) ? comboIndex : combo.indexOf(key);
      f.chain = index >= 0 && index < combo.length - 1 ? index + 1 : 0;
      f.chainClock = a.end + 0.28;
      if (a.shot) this.spawnShots(f, a);
      if (a.volley) this.spawnVolley(f, a);
      if (a.fan) this.spawnFanShots(f, a);
    } else if (a.volley) {
      this.spawnVolley(f, a);
    }
  }
  // 扇子：掷出飞扇，飞出去再飞回来；去程与回程各命中一次（见 tickShots）。
  spawnFanShots(f, a) {
    const cfg = a.fan;
    const w = this.pweapon();
    const n = cfg.count || 1;
    for (let i = 0; i < n; i++) {
      this.shots.push({
        x: f.x + f.face * 36,
        originX: f.x,
        y: 54 + (i % 3) * 8,
        dir: f.face,
        delay: (cfg.delay || 0) + i * (cfg.gap || 0.09),
        life: 2.6,
        speed: cfg.speed || 560,
        range: cfg.range || 360,
        kind: 'fan',
        key: f.attack,
        boomerang: true,
        returning: false,
        pass: 0,
        hitPass: -1,
        spin: i * 1.7,
        big: !!a.ult,
        ult: !!a.ult,
        damage: cfg.damage ?? 9,
        push: cfg.push ?? 130,
        stun: cfg.stun ?? 0.28,
        weapon: w.id,
        family: w.family,
        color: w.color,
        color2: w.color2,
      });
    }
    this.send('fanout', f, null, { weapon: w.id, ult: !!a.ult });
  }
  // 白夜的飞行道具（箭矢 / 剑气）：延迟后向前飞，命中对手结算。
  spawnShots(f, a) {
    const sh = a.shot;
    const w = this.pweapon();
    for (let i = 0; i < (sh.count || 1); i++) {
      this.shots.push({
        x: f.x + f.face * 46,
        originX: f.x,
        y: 60 + (i % 3) * 12,
        dir: f.face,
        delay: (sh.delay || 0) + i * (sh.gap || 0.09),
        life: 1.3,
        speed: sh.speed || 560,
        kind: sh.kind || 'arrow',
        key: f.attack,
        big: !!a.ult || (sh.count || 1) > 1,
        ult: !!a.ult,
        damage: sh.damage ?? Math.max(4, Math.round(a.damage * 0.8)),
        push: sh.push ?? 120,
        stun: sh.stun ?? 0.28,
        weapon: w.id,
        family: w.family,
        color: w.color,
        color2: w.color2,
      });
    }
  }
  spawnVolley(f, a) {
    const v = a.volley;
    if (f.id) {
      // 敌方箭雨：一排箭幕（可跳、可弹反、可格挡）
      const color = this.encounter?.hue || '#ffd86a';
      for (let i = 0; i < (v.enemyCount || 4); i++) {
        this.hazards.push({
          kind: 'arrow',
          name: '箭雨',
          dir: f.face,
          color,
          x: f.x,
          origin: f.x,
          age: -(a.wind + i * (v.enemyGap || 0.07)),
          spent: false,
          wait: 0,
          speed: v.enemySpeed || 450,
          radius: v.enemyRadius || 26,
          damage: v.enemyDamage || 9,
          jump: 58,
        });
      }
    } else {
      // 白夜箭雨：6 连发
      const w = this.pweapon();
      for (let i = 0; i < (v.count || 6); i++) {
        this.shots.push({
          x: f.x + f.face * 46,
          y: 58 + (i % 3) * 12,
          dir: f.face,
          delay: a.wind + i * (v.gap || 0.07),
          life: 1.35,
          speed: v.speed || 600,
          kind: 'arrow',
          key: f.attack,
          damage: v.damage || 7,
          push: v.push || 130,
          stun: v.stun || 0.28,
          weapon: w.id,
          family: w.family,
          color: w.color,
          color2: w.color2,
          big: true,
        });
      }
    }
  }
  tickShots(dt) {
    if (!this.shots.length) return;
    const [p, e] = this.units;
    for (const s of this.shots) {
      if (s.delay > 0) {
        s.delay -= dt;
        continue;
      }
      s.life -= dt;
      if (s.boomerang) {
        // 飞扇：飞到最远处折返，回程追着白夜回来；去程与回程各允许命中一次。
        s.spin = (s.spin || 0) + dt * (s.returning ? -26 : 26);
        if (!s.returning) {
          s.x += s.dir * s.speed * dt;
          if ((s.x - s.originX) * s.dir >= s.range || s.x < 16 || s.x > WORLD_W - 16) {
            s.returning = true;
            s.pass = 1;
            s.hitPass = -1;
            s.dir = -s.dir;
            s.x = Math.min(WORLD_W - 16, Math.max(16, s.x));
          }
        } else {
          const home = p.x + 18 * (p.face || 1);
          const d = home - s.x;
          if (Math.abs(d) <= 30 || s.life <= 0) {
            s.done = true;
            continue;
          }
          s.x += Math.sign(d) * s.speed * 1.14 * dt;
          if (s.x < 16 || s.x > WORLD_W - 16) {
            s.done = true;
            continue;
          }
        }
        if (s.done || s.life <= 0) continue;
        if (e.hp <= 0 || e.invul > 0 || e.y > 96) continue;
        if (s.hitPass === s.pass) continue;
        if (Math.abs(s.x - e.x) > 34) continue;
        s.hitPass = s.pass;
        this.shotHit(s);
        continue;
      }
      s.x += s.dir * s.speed * dt;
      if (s.hit || s.done || s.life <= 0) continue;
      if (s.x < 16 || s.x > WORLD_W - 16) {
        s.done = true;
        continue;
      }
      if (e.hp <= 0 || e.invul > 0 || e.y > 96) continue;
      const r = s.kind === 'wave' ? 36 : 28;
      if (Math.abs(s.x - e.x) > r) continue;
      s.hit = true;
      this.shotHit(s);
    }
    this.shots = this.shots.filter((s) => !s.done && s.life > 0 && (s.boomerang || !s.hit));
  }
  shotHit(s) {
    const [p, e] = this.units;
    const w = WEAPONS[s.weapon] || this.pweapon();
    const wasStagger = e.staggered > 0;
    const committed = !!e.id && (e.act === 'attack' || (e.sequence > 0 && ['idle', 'run', 'recoil'].includes(e.act)));
    // v14：来源招键（用于被动连段/额外架势判定；hit 事件的 key 仍是 fan/shot，保持旧契约）。
    const key = s.key || (s.kind === 'fan' ? 'fan' : 'shot');
    const a = attacks[key] || { damage: s.damage, name: s.kind, melee: false };
    // 格挡中的敌人可以挡下箭矢/剑气（只掉一点血）；v14：架势按公式上涨（含来源伤害与被动加成）。
    if (!wasStagger && e.act === 'block' && e.face === -s.dir) {
      const blockedDmg = Math.max(1, Math.round(s.damage * (w.stats.dmg || 1)));
      e.hp = Math.max(1, e.hp - 2);
      e.vx = s.dir * 90;
      this.postureHit(e, Math.max(8, e.postureMax * 0.025 + blockedDmg * 0.35) * this.postureBonus(p));
      this.freeze = Math.max(this.freeze, 0.03);
      this.send('guard', e, p, { armor: false });
      return;
    }
    const armor = wasStagger ? false : e.act === 'cast' || (!!attackOf(e)?.armor && e.age < attackOf(e).wind);
    const base = Math.max(1, Math.round(s.damage * (w.stats.dmg || 1) * (armor ? 0.6 : 1)));
    // 飞行道具同样走共用被动 helper（来源单位 = 白夜 p，目标 = 敌方 e）。
    const ctx = this.passiveCtx(p, e, key, w, { staggered: wasStagger, shot: true, fan: s.kind === 'fan', returning: !!s.returning });
    let damage = base;
    if (!p.id) {
      this.passivePrepare(p, e, a, ctx, w);
      damage = Math.max(1, Math.round(base * this.passiveMul(p, e, a, ctx, w)) + this.passiveFlat(p, a, ctx, w));
    }
    e.hp = Math.max(0, e.hp - damage);
    e.glow = 0.108;
    if ((!armor && !committed) || wasStagger) {
      if (wasStagger) {
        e.vx = s.dir * s.push * 0.4;
      } else {
        const flinch = this.contactStun(e,s.stun,a,true);
        e.vx = s.dir * s.push * (flinch ? 1 : .08);
        e.chain = 0;
        e.charge = 0;
        e.counterWindow = 0;
        e.feint = false;
        this.plan.back = 0;
        this.plan.follow = false;
      }
    } else {
      e.vx = s.dir * s.push * 0.12;
    }
    p.strikes = 0;
    e.strikes++;
    // v14：普攻/箭矢架势收益 0.55×（原 0.85×），统一走 postureHit（乘难度 postureEnemy）。
    this.postureHit(e, damage * 0.55 * (w.stats.posture || 1) * this.postureBonus(p) * this.stylePostureMul() + (s.reflected ? 22 : 0));
    this.stats.comboTime = 0.89;
    this.stats.best = Math.max(this.stats.best, ++this.stats.combo);
    this.gain(p, s.reflected ? 8 : 2);
    if (this.v12) {
      this.playerLastHitAt = this.elapsed;
      this.recoverRally(p, s.reflected ? 8 : Math.max(2, damage * 0.35));
      this.addStyle(s.reflected ? 'parry' : 'combo', 0.85);
    }
    this.freeze = Math.max(this.freeze, s.big ? 0.075 : 0.055);
    // v14：武器被动（含霜月/霜羽冰缓、扇子回风、霜羽连珠、铜雀机括、蚀气、余烬等）。
    if (!p.id) this.passiveAfter(p, e, a, damage, ctx, w);
    this.send('hit', e, p, {
      damage,
      armor,
      ult: false,
      key: s.kind === 'fan' ? 'fan' : 'shot',
      shot: true,
      shotKind: s.kind,
      fan: s.kind === 'fan',
      returning: !!s.returning,
      weapon: w.id,
      family: w.family,
      trait: w.trait || '',
      grab: false,
      guardBreak: false,
      execute: false,
    });
  }
  inReach(f, a, foe) {
    const dx = (foe.x - f.x) * f.face;
    const dy = foe.y - f.y;
    const up = a.up ?? (a.ult ? 119 : 81);
    const down = a.down ?? -78;
    let reach = a.reach;
    if (f.id) reach *= WEAPONS[this.encounter?.weapon]?.enemy?.reach || 1;
    else reach *= this.pstats().reach || 1;
    return dx >= -20 && dx <= reach && dy <= up && dy >= down;
  }
  reach(f, a, foe) {
    const canParryNow = this.v12 && !foe.id && foe.act === 'block' && foe.guardWindow > 0 && !a.unparryable;
    return (foe.invul <= 0 || canParryNow) && this.inReach(f, a, foe);
  }
  atkPower(f) {
    // 难度只放大敌人的伤害；白夜的招式伤害恒定（由武器 stats 放大）。
    return f && f.id
      ? (this.encounter ? this.encounter.power : 1) *
          this.diff.power *
          (WEAPONS[this.encounter?.weapon]?.enemy?.dmg || 1)
      : 1;
  }
  dmgPower(f) {
    return this.atkPower(f) * (f.id ? 1 : this.pstats().dmg || 1);
  }
  // —— v14 架势条 / 弹反 / 破势 ——
  // 对敌方架势的加成统一走 postureHit：乘难度 postureEnemy（easy 1.35 → 敌方架势涨更快=更易破；shura .8=更难）。
  postureHit(unit, n) {
    this.gainPosture(unit, n * this.diff.postureEnemy);
  }
  // 架势累积：被打、被弹反、被识破、被破防、格挡都会涨；满 → 敌方破势 / 己方失衡。
  gainPosture(e, n) {
    if (!e || e.hp <= 0 || e.staggered > 0) return;
    const max = e.postureMax || 100;
    e.posture = Math.min(max, Math.max(0, e.posture + n));
    e.postureDelay = 1.6;
    if (e.posture >= max) {
      if (e.id) this.staggerBreak(e);
      else this.breakPlayerPosture(e);
    }
  }
  // 破势：敌方架势打满 → 长僵直（按关卡 2.3–3.4s）+ 受伤 ×1.5 + 可处决；不因吃招提前恢复。
  staggerBreak(e) {
    this.releasePressure(e);
    const stagger = (this.encounter && this.encounter.stagger) || 2.6;
    e.posture = 0;
    e.postureDelay = 0;
    e.staggered = stagger;
    e.feint = false;
    e.chain = 0;
    e.vx = 0;
    e.charge = 0;
    this.set(e, 'stun', stagger);
    this.plan.follow = false;
    this.plan.queue = [];
    this.plan.back = 0;
    this.plan.delay = Math.max(this.plan.delay, stagger + 0.6);
    this.plan.special = Math.max(this.plan.special, 1.0);
    this.stats.staggers++;
    this.slow = Math.max(this.slow, 0.24);
    this.freeze = 0.1;
    this.send('stagger', e, this.units[0]);
  }
  // 己方架势打满 → 短暂失衡 0.95s：受伤 ×1.5（staggered>0 走既有破势增伤）、清空连段/蓄力/反击窗口，
  // 给对手一个惩罚节拍（plan.follow + 短 delay）；无敌方处决，tick 既有逻辑会递减 staggered 并保持 stun 到期。
  breakPlayerPosture(f) {
    if (f && f.act === 'drink') this.send('potionCancel', f, null, { reason: 'posture' });
    f.posture = 0;
    f.postureDelay = 0;
    f.staggered = 0.95;
    f.chain = 0;
    f.charge = 0;
    f.counterWindow = 0;
    f.feint = false;
    this.set(f, 'stun', 0.95);
    f.vx = -f.face * 220;
    this.slow = Math.max(this.slow, 0.14);
    this.freeze = 0.08;
    this.plan.follow = true;
    this.plan.delay = Math.min(this.plan.delay ?? 0.3, 0.35);
    this.send('guardbreak', f, this.units[1], { posture: true });
  }
  // —— v14 武器被动（白夜专用；impact / shotHit 共用同一套 helper）——
  // 当前招在武器连段中的下标（用 f.chain 推算：f.chain>0 ? f.chain-1 : combo.length-1）；
  // 只有 combo.includes(key) 才算连段内，否则 -1（不生效）。
  passiveStep(f, key, w) {
    if (!f || f.id) return -1;
    const wep = w || WEAPONS[f.weapon] || this.pweapon();
    if (!wep || !wep.combo || !wep.combo.includes(key)) return -1;
    return f.chain > 0 ? f.chain - 1 : wep.combo.length - 1;
  }
  // 被动上下文：chilled / staggered / blocked 等均为「命中前」状态。
  passiveCtx(f, t, key, w, extra) {
    const c = {
      key,
      step: this.passiveStep(f, key, w),
      distance: Math.abs(f.x - t.x),
      chilled: (t.chill || 0) > 0,
      staggered: (t.staggered || 0) > 0,
      blocked: false,
      execute: false,
      shot: false,
      fan: false,
      w: w || null,
    };
    return extra ? Object.assign(c, extra) : c;
  }
  // 命中前：更新有状态被动（连珠 streak / 锁魂 next-hit 消耗）。仅干净命中调用；被格挡/破防格挡不消耗。
  passivePrepare(f, t, a, ctx, w) {
    if (f.id || !w || !w.passive) return;
    if (w.id === 'shimohane') {
      if (this.lastTarget === t.id && this.elapsed - this.lastHitAt <= 2) this.streak = Math.min(5, (this.streak || 0) + 1);
      else this.streak = 0;
      this.lastHitAt = this.elapsed;
      this.lastTarget = t.id;
      ctx.streak = this.streak;
      ctx.touched = true;
    } else if (w.id === 'meiyaku') {
      if (this.pullArmed) {
        ctx.lock = true;
        this.pullArmed = false;
      }
    }
  }
  // 被动伤害倍率（纯函数；干净命中、格挡削血、破防格挡均复用）。固定加伤见 passiveFlat。
  passiveMul(f, t, a, ctx, w) {
    if (!f || f.id || !w || !w.passive) return 1;
    let mul = 1;
    switch (w.id) {
      case 'katana':
      case 'karasu':
        if (ctx.step >= 0) mul *= 1 + 0.06 * Math.min(ctx.step, 5);
        break;
      case 'onimaru':
        if (ctx.blocked || ctx.staggered) mul *= 1.15;
        break;
      case 'shimotsuki':
        if (ctx.chilled) mul *= 1.18;
        break;
      case 'gokuen':
        if (ctx.staggered) mul *= 1.15;
        break;
      case 'eclipse':
        if (ctx.distance > 180) mul *= 1.2;
        break;
      case 'meiyaku':
        if (ctx.lock) mul *= 1.2;
        break;
      case 'eclipseTrue':
        if (t.hp < t.maxHp * 0.4) mul *= 1.2;
        if (ctx.staggered || ctx.execute) mul *= 1.25;
        break;
      case 'rekkigan':
        if (ctx.blocked) mul *= 1.25;
        break;
      case 'shimohane':
        if (ctx.streak) mul *= 1 + 0.06 * Math.min(ctx.streak, 5);
        break;
      case 'yofukuro':
        if (ctx.chilled || ctx.staggered || t.hp < t.maxHp * 0.5) mul *= 1.2;
        if (f.hp < f.maxHp * 0.4) mul *= 1.15;
        break;
      case 'amaterasu':
        if (ctx.staggered) mul *= 1.2;
        break;
    }
    return mul;
  }
  // 固定加伤：鸦羽（乱舞）末段额外 +6 伤害（仅干净命中）。
  passiveFlat(f, a, ctx, w) {
    if (!f || f.id || !w || w.id !== 'karasu' || ctx.blocked) return 0;
    return ctx.step >= 0 && ctx.step === w.combo.length - 1 ? 6 : 0;
  }
  // 命中后：回复/额外伤害/额外架势/落雷/机括连弩等（仅白夜、干净命中；t.hp>0 才追加伤害与架势）。
  passiveAfter(f, t, a, damage, ctx, w) {
    if (f.id || !w || !w.passive) return;
    const id = w.id;
    // 既有武器特性：冰缓（霜月 / 霜羽）
    if (t.hp > 0 && (w.trait === 'frost' || w.chill)) t.chill = Math.max(t.chill || 0, 1.2);
    switch (id) {
      case 'fan':
        f.stamina = Math.min(f.staminaMax || 100, f.stamina + 4);
        f.staminaDelay = 0;
        if (ctx.fan) this.gain(f, 8);
        break;
      case 'gokuen':
        if (t.hp > 0) {
          // 余烬：+3 火伤（固定值，不参与护甲/倍率）与 +8 架势。
          t.hp = Math.max(0, t.hp - 3);
          this.postureHit(t, 8);
          t.glow = 0.108;
        }
        break;
      case 'eclipse':
        this.gain(f, 6);
        break;
      case 'meiyaku':
        if (a && a.pull) {
          // 锁魂：拉拽命中回精力/剑气并给下一击 +20%；本次不消耗（本次由 prepare 消耗的是上一击的锁）。
          f.stamina = Math.min(f.staminaMax || 100, f.stamina + 6);
          this.gain(f, 12);
          this.pullArmed = true;
        }
        break;
      case 'onibi':
        // 黄泉引：吸血 1.5 / 破势目标 3。
        f.hp = Math.min(f.maxHp, f.hp + (ctx.staggered ? 3 : 1.5));
        break;
      case 'rekkigan':
        if (t.hp > 0 && ((a && a.guardBreak) || ctx.staggered)) this.postureHit(t, 20);
        break;
      case 'shimohane':
        if (ctx.shot && t.hp > 0) this.postureHit(t, 4);
        break;
      case 'suzaku': {
        this.gain(f, 4);
        this.passiveHits = (this.passiveHits || 0) + 1;
        if (this.passiveHits % 4 === 0 && t.hp > 0) {
          // 机括：每第 4 次命中追加一发弩矢（6 伤害 + 6 架势，不递归触发被动）。
          t.hp = Math.max(0, t.hp - 6);
          this.postureHit(t, 6);
          t.glow = 0.108;
          this.freeze = Math.max(this.freeze, 0.06);
          this.send('zap', t, f, { damage: 6 });
        }
        break;
      }
      case 'ryusei':
        f.stamina = Math.min(f.staminaMax || 100, f.stamina + 4);
        if (a && a.thrust && t.hp > 0) this.postureHit(t, 20);
        break;
      case 'kyuyu': {
        const heal = Math.min(4, Math.round(damage * 0.08 * 10) / 10);
        f.hp = Math.min(f.maxHp, f.hp + heal);
        if (t.hp > 0 && (ctx.key === 'hslam' || ctx.key === 'hchop')) this.postureHit(t, 20);
        break;
      }
      case 'amaterasu':
        this.gain(f, 6);
        if (a && a.ult && t.hp > 0) this.postureHit(t, 20);
        break;
      case 'raikiri':
        if (t.hp > 0) {
          this.zapCount = (this.zapCount || 0) + 1;
          if (this.zapCount % 3 === 0) {
            // 引雷：额外伤害 max(2, round(6×stats.dmg)) + 14 架势；落雷后回 8 剑气。
            const zap = Math.max(2, Math.round(6 * (w.stats.dmg || 1)));
            t.hp = Math.max(0, t.hp - zap);
            this.postureHit(t, 14);
            t.glow = 0.108;
            this.freeze = Math.max(this.freeze, 0.07);
            this.gain(f, 8);
            this.send('zap', t, f, { damage: zap });
          }
        }
        break;
    }
  }
  // 玩家武器「架势伤害」被动加成（鬼丸·破军：架势伤害 ×1.3）。
  postureBonus(f) {
    if (!f || f.id) return 1;
    return (WEAPONS[f.weapon] || this.pweapon()).id === 'onimaru' ? 1.3 : 1;
  }
  // 前 L 对「突」类攻击：识破（踩刀身）——看准时机迎面闪避。
  tryPerceive(f, foe) {
    if (!foe || foe.id !== 1) return false;
    const a = foe.attack ? attackOf(foe) : null;
    if (!a || !a.thrust || foe.act !== 'attack') return false;
    if (foe.age < a.wind - 0.15 || foe.age > a.wind + a.live * 0.6) return false;
    if (Math.abs(foe.x - f.x) > a.reach + a.step * 0.6 + 36) return false;
    if (!this.cost(f, 14)) {
      this.send('tired', f);
      return false;
    }
    this.perceive(f, foe);
    return true;
  }
  perceive(f, e) {
    const toward = Math.sign(e.x - f.x) || f.face;
    // v15：识破站位随 Boss 体型拉远——78 + (e.size-1)×12（L16 → 102）；clamp 到世界范围（旧 722 上限作废）。
    f.x = clamp(e.x - toward * (78 + ((e.size || 1) - 1) * 12), WORLD_MIN, WORLD_MAX);
    f.face = toward;
    f.vy = 0;
    f.y = 0;
    f.invul = 0.5;
    f.dashCD = 0.5;
    f.chain = 0;
    f.charge = 0;
    f.counterWindow = 0.8;
    f.counterKind = 'perceive';
    this.set(f, 'perceive', 0.28);
    this.set(e, 'stun', 1.5);
    e.feint = false;
    e.chain = 0;
    e.vx = 0;
    this.plan.follow = false;
    this.plan.queue = [];
    this.plan.back = 0;
    this.plan.delay = Math.max(this.plan.delay, 1.9);
    this.plan.special = Math.max(this.plan.special, 0.9);
    // v14：识破 → 敌方架势大涨（max(30, 上限×16%)，L16 420 = 67.2）；己方架势 -20。
    this.postureHit(e, Math.max(30, (e.postureMax || 160) * (this.v12 ? 0.19 : 0.16)) * this.sealPostureMul(f) * this.stylePostureMul());
    f.posture = Math.max(0, f.posture - 20);
    this.gain(f, 12);
    f.stamina = Math.min(f.staminaMax || 100, f.stamina + 18);
    if (this.v12) {
      this.recoverRally(f, 10);
      this.addStyle('perceive');
    }
    this.stats.perceives++;
    this.slow = Math.max(this.slow, 0.28);
    this.freeze = 0.1;
    this.send('perceive', f, e);
  }
  tick(dt, held) {
    if (this.phase === 'ready' || this.phase === 'over') return;
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    if (this.slow > 0) {
      this.slow = Math.max(0, this.slow - dt);
      dt *= 0.36;
    }
    this.elapsed += dt;
    this.tickStyle(dt);
    const [p, e] = this.units;
    for (const f of this.units) {
      if (!f.id && this.v12 && f.rallyClock > 0) {
        f.rallyClock = Math.max(0, f.rallyClock - dt);
        if (f.rallyClock <= 0) f.rallyHp = 0;
        f.ghost = Math.max(f.hp, Math.min(f.maxHp, f.hp + f.rallyHp));
      } else if (f.glow <= 0) {
        if (!f.id && this.v12) f.rallyHp = 0;
        f.ghost = Math.max(f.hp, f.ghost - 49 * dt);
      }
      for (const name of [
        'invul',
        'glow',
        'dashCD',
        'chainClock',
        'parryCD',
        'guardWindow',
        'counterWindow',
        'blinkCD',
        'staminaDelay',
        'dodgeGrace',
        'postureDelay',
        'staggered',
        'chill',
        'potionCD',
        'artCD',
        'kiPulseCD',
        'justChargeClock',
      ])
        f[name] = Math.max(0, (f[name] || 0) - dt);
      if (f.act === 'charge') {
        const prevC = f.charge;
        const cRate = this.hasSeal('adamant') ? 1.32 / 0.64 : this.v12 ? 1 / 0.64 : 1 / 0.72;
        f.charge = Math.min(1, f.charge + dt * cRate);
        if (this.v12 && prevC < 0.92 && f.charge >= 0.92) {
          f.justChargeClock = 0.26;
          this.send('chargeFlash', f);
        }
      }
      if (!f.id) {
        // 精力恢复；己方架势自然衰减 14/s（postureDelay 1.6s 后）。
        const regenRate = (this.v12 ? 38 : 32) * this.styleStaminaMul();
        if (f.staminaDelay <= 0) f.stamina = Math.min(f.staminaMax || 100, f.stamina + regenRate * dt);
        if (f.postureDelay <= 0) f.posture = Math.max(0, f.posture - 14 * dt);
      } else if (f.postureDelay <= 0) {
        // 敌方架势自然衰减：max(14, 上限×4%)/s（L1 140 → 14/s；L16 420 → 16.8/s）。
        f.posture = Math.max(0, f.posture - Math.max(14, (f.postureMax || 160) * 0.04) * dt);
      }
      f.age += dt;
    }
    if (this.phase === 'finish') {
      for (const f of this.units) this.move(f, dt);
      if (this.elapsed > 1.85) {
        // v15：单局制——无论胜负/平局/超时，收尾 1.85s 后直接结束（send('over') 恰好一次）；
        // 不再判断 wins、不再 round++、不再 spawn('intro')/send('round')（没有第 2 回合/连战）。
        this.phase = 'over';
        this.send('over');
      }
      return;
    }
    if (this.phase === 'intro' || this.phase === 'awaken') {
      if (this.elapsed >= 1.13) {
        if (this.phase === 'awaken') for (const f of this.units) this.set(f, 'idle');
        this.phase = 'fight';
        this.elapsed = 0;
        this.send('start');
      }
      return;
    }
    this.seconds = this.practice ? 99 : Math.max(0, this.seconds - dt);
    this.stats.comboTime -= dt;
    if (this.stats.comboTime <= 0) this.stats.combo = 0;
    for (const f of this.units) {
      // 下劈会一直保持到落地（落地时触发冲击波），其余招式按时收招。
      // v24：喝药不是普通 duration 招式——只有完整做完才结算，受击/硬直会直接换掉 act，不再补发回血。
      if (f.act === 'drink' && f.duration && f.age >= f.duration) this.finishPotion(f);
      else if (f.duration && f.age >= f.duration && !(f.attack === 'dive' && f.act === 'attack' && f.y > 0))
        this.set(f, 'idle');
      if (f.feint && f.act === 'attack') {
        const a = attackOf(f);
        // 虚招：在刀落下前收手，骗出对方的弹反。
        if (a && f.age >= a.wind * 0.72) {
          f.feint = false;
          this.set(f, 'idle');
          this.send('feint', f);
        }
      }
      const foe = this.units[1 - f.id];
      // v16 §B：敌人攻击「起手」阶段持续追踪对手——被绕背 / 玩家瞬移到背后时转向继续打（下一 tick 生效）；
      // 已进入 live/收招则保持原朝向（这一刀落空 = 绕背/一闪的收益）；收招后由下面的自动面向 + 连段下一招起手面向接手。
      // AI 手动绕背的 `blink` 与瞬移招式（其 face 由 blink 分支设定）不参与追踪。
      if (f.id && f.act === 'attack') {
        const a = attackOf(f);
        if (a && f.age < a.wind && !a.blink && Math.abs(foe.x - f.x) > 4) f.face = Math.sign(foe.x - f.x);
      }
      if (['idle', 'run', 'block', 'charge', 'drink'].includes(f.act) && Math.abs(foe.x - f.x) > 4)
        f.face = Math.sign(foe.x - f.x);
    }
    this.control(p, held);
    if (!this.practice) this.bot(e, p, dt);
    for (const f of this.units) this.move(f, dt);
    this.separate(p, e);
    if (this.hazards.length) tickTrials(this, dt);
    if (this.shots.length) this.tickShots(dt);
    if (p.hp > 0 && e.hp > 0) {
      const eA = e.attack ? attackOf(e) : null;
      // 完美闪避：闪避的无敌帧让敌人这一刀落空（后 L / 侧 L 穿过攻击）。
      if (
        p.dodgeGrace > 0 &&
        p.invul > 0 &&
        eA &&
        e.act === 'attack' &&
        e.age >= eA.wind &&
        e.age <= eA.wind + eA.live &&
        this.inReach(e, eA, p)
      ) {
        p.dodgeGrace = 0;
        p.stamina = Math.min(p.staminaMax || 100, p.stamina + (this.v12 ? 20 : 16));
        p.staminaDelay = 0;
        this.stats.dodges++;
        this.gain(p, 6 + (this.hasSeal('flashstep') ? 6 : 0));
        if (this.v12) this.addStyle('evade');
        // 这一刀已落空：标记命中，避免它继续结算
        e.hit = true;
        // 完美闪避：慢镜定住这一瞬，并给一个「乘胜追击」窗口（闪避中/结束后按 J = 反击斩）
        p.counterWindow = Math.max(p.counterWindow, 1.0);
        p.counterKind = 'dodge';
        this.plan.delay = Math.max(this.plan.delay, 0.5);
        this.plan.back = 0;
        this.slow = Math.max(this.slow, 0.34);
        this.freeze = Math.max(this.freeze, 0.085);
        this.send('evade', p, e);
      }
      // v28：取消“拼刀 / 同时出刀相撞震开”。双方都进入 live 段时只按正常命中逐个结算，
      // 不再互相震开、不掉血、也没有拼刀追击窗口；同时打中就是正常换血。
      for (const f of this.units) {
        if (!p.hp || !e.hp) break;
        const a = attackOf(f);
        if (!a || a.melee === false || f.hit || f.age < a.wind || f.age > a.wind + a.live) continue;
        if (!this.reach(f, a, this.units[1 - f.id])) continue;
        f.hit = true;
        this.impact(f, this.units[1 - f.id], a);
      }
    }
    if (this.practice) {
      // 训练模式：白夜不会死，木桩会自动回满
      if (p.hp <= 25) {
        p.hp = p.ghost = 100;
        this.send('revive', p);
      }
      if (e.hp <= 25) {
        e.hp = e.ghost = e.maxHp;
        e.posture = 0;
        e.postureDelay = 0;
        e.staggered = 0;
        this.send('dummyReset', e);
      }
    } else if (p.hp <= 0 || e.hp <= 0 || this.seconds <= 0) this.conclude();
    else if (this.encounter?.boss && !this.awake && e.hp <= e.maxHp / 2) awakenBoss(this);
    else if (this.encounter?.enrage2 && this.awake && !this.enrage && e.hp <= e.maxHp * 0.28) enrageBoss(this);
    for (const key in this.buffer) if ((this.buffer[key] -= dt) <= 0) delete this.buffer[key];
  }
  control(f, held) {
    const dir = Number(held.has('right')) - Number(held.has('left'));
    const b = this.buffer;
    const active = f.act === 'attack';
      const a = active ? attackOf(f) : null;
    // 命中取消：命中后可提前接下一招。跳斩（a.jump）不参与命中取消：让它完整收招/落地，
    // 这样按住 J 的下一招是连段下一式而不是空中下劈 dive（jump 250 时落地 0.541s < end 0.60）。
    const cancel =
      active &&
      a &&
      !a.ult &&
      !a.jump &&
      ((f.hit && f.age > a.wind + (this.v12 && f.attack === 'airCut' ? 0.055 : 0.107)) ||
        (this.v12 && f.attack === 'airCut' && f.age >= a.wind + a.live));
    // v27：收招取消。刀锋 live 段已经走完后，若玩家按跳/方向/闪/格挡，不再把整个 end 后摇硬播完；
    // 这直接修掉「连砍几刀再按跳会顿一下」的主因：原先 active 状态下跳跃会被挡到 end，
    // 而 0.14s 的跳跃缓冲常在后摇结束前过期。跳斩（jumpcut）仍保持完整收招。
    const recovery = active && a && !a.ult && !a.jump && f.age >= a.wind + a.live && !(f.y > 0 && f.attack === 'dive');
    // 跳跃取消比“接下一招”更宽松：只要这一刀已经命中，哪怕还在 live 段，也可立刻起跳。
    // 这修掉命中之后还要等 live 走完/0.107s 硬阈值才响应跳跃的迟滞（命中顿帧仍在，但跳会立刻出）。
    const jumpCancel = active && a && !a.ult && !a.jump && (cancel || recovery || f.hit);
    const recoveryAbort = recovery && !!(b.jump || b.dash || b.block || held.has('block'));
    const slashPressed = b.slash || held.has('slash');
    // v24：喝药期间不接受任何攻防/移动输入，直到动作自然结束或被受击打断。
    if (f.act === 'drink') return;
    if (f.act === 'hurt' || f.act === 'stun' || f.act === 'perceive') return;
    if (f.act === 'dash') {
      // 闪避中按斩击：完美闪避后的追击窗口 → 反击斩；否则是突进斩
      if (slashPressed) {
        delete b.slash;
        if (f.counterWindow > 0) {
          f.counterWindow = 0;
          this.attack(f, 'counter');
        } else this.attack(f, 'lunge');
      }
      return;
    }
    if (f.act === 'recoil') {
      // 被弹开/硬直后：格挡、闪避、奥义可提前恢复；处于追击窗口时按 J 可尽早反击追击。
      const pursue = f.counterWindow > 0 && slashPressed && f.age >= 0.1;
      if (!pursue && (f.age < 0.145 || !(held.has('block') || b.block || b.dash || (b.ult && f.energy >= 100)))) return;
    }
    if (f.act === 'charge') {
      if (b.dash && !f.dashCD) {
        delete b.dash;
        f.charge = 0;
        f.justChargeClock = 0;
        const dCost = this.v12 ? (this.hasSeal('flashstep') ? 12 : 16) : 0;
        if (!this.v12 || this.cost(f, dCost)) {
          this.set(f, 'dash', 0.239);
          f.step = dir || f.face;
          f.invul = 0.195;
          f.dashCD = this.v12 ? (this.hasSeal('flashstep') ? 0.28 : 0.36) : 0.81;
          f.dodgeGrace = this.v12 ? 0.2 : 0;
          this.send('dash', f);
        }
        return;
      }
      if (held.has('charge') || b.charge) {
        delete b.charge;
        // v1.2：蓄力中允许缓慢滑步微调距离，不再像木桩站死
        if (this.v12) f.move = dir * 68;
        return;
      }
      const power = f.charge;
      const just = this.v12 && f.justChargeClock > 0;
      f.charge = 0;
      f.justChargeClock = 0;
      if (just) this.attack(f, 'chargePerfect');
      else if (power >= 0.18) this.attack(f, power >= 0.9 ? 'chargeMax' : 'charge');
      else this.set(f, 'idle');
      return;
    }
    // 虚招：普通连段在刀锋落下前按 K 转入格挡、或按 L 垫步取消；可骗掉对手的弹反/闪避，
    // 对手弹反进入 1.5 秒冷却后就是反击窗口。若恰好骗到对手的弹反窗口，还会回复少量剑气。
    if (
      active &&
      a &&
      !a.ult &&
      !a.execute &&
      !f.hit &&
      this.pcombo().includes(f.attack) &&
      f.age <= a.wind + a.live * 0.6
    ) {
      const wantBlock = held.has('block') || b.block;
      const wantDash = b.dash;
      if (wantBlock || wantDash) {
        const foe = this.units[1 - f.id];
        const bait = !!(foe && foe.id && foe.act === 'block' && foe.guardWindow > 0);
        delete b.block;
        delete b.dash;
        delete b.slash;
        f.chain = 0;
        f.chainClock = 0;
        f.charge = 0;
        this.stats.feints++;
        this.send('feint', f, foe, { bait });
        if (bait) {
          this.gain(f, 4);
          // 骗出弹反后对手会陷入短暂的空窗：延长它收招后的停顿，给白夜一个清楚的惩罚窗口。
          if (foe && foe.id) {
            this.plan.delay = Math.max(this.plan.delay, 0.55);
            this.plan.back = 0;
          }
        }
        if (wantBlock) {
          this.set(f, 'block');
          if (!f.parryCD) {
            f.guardWindow = this.v12 ? 0.185 * (this.diff.parry || 1) : 0.163;
            f.parryCD = this.v12 ? 0.3 : 0.44;
          }
        } else {
          const dCost = this.v12 ? (this.hasSeal('flashstep') ? 12 : 16) : 24;
          if (!this.cost(f, dCost)) {
            this.send('tired', f);
            this.set(f, 'idle');
            return;
          }
          const wantDir = dir || f.face;
          this.set(f, 'dash', 0.239);
          f.step = wantDir;
          f.invul = 0.195;
          f.dashCD = this.v12 ? (this.hasSeal('flashstep') ? 0.28 : 0.36) : 0.81;
          f.dodgeGrace = 0.2;
          this.send('dash', f, null, { dir: wantDir, back: wantDir === -f.face });
        }
        if (this.v12 && bait) this.addStyle('feint');
        return;
      }
    }
    // v27：收招移动取消。刀锋判定结束后，若只是按住方向（没有接下一刀/跳/闪/挡/蓄力），
    // 立刻转入跑动，不再把剩余 end 帧硬播完；这让连招后的走位不再“粘住”。
    if (
      active &&
      recovery &&
      dir &&
      !slashPressed &&
      !b.jump &&
      !b.dash &&
      !b.block &&
      !b.ult &&
      !b.skill &&
      !held.has('block') &&
      !held.has('charge')
    ) {
      f.chain = 0;
      f.chainClock = 0;
      f.charge = 0;
      this.set(f, 'run');
      const sp = this.v12 ? (f.y > 0 ? 214 : 196) : (f.y > 0 ? 192 : 174);
      f.move = dir * sp;
      return;
    }
    const skillAbort = this.v12 && (b.skill || ((held.has('block') || f.act === 'block') && b.slash)) && (cancel || recovery);
    if (active && !cancel && !recoveryAbort && !(b.jump && jumpCancel) && !skillAbort) return;
    if (b.ult) {
      delete b.ult;
      if (f.energy >= 100) {
        this.attack(f, this.pult());
        return;
      }
      this.send('empty', f);
    }
    // ── v1.2 七大兵器家族专属「战技」（U 键 或 防御中 K+J） ──
    if (this.v12 && (b.skill || ((held.has('block') || f.act === 'block') && b.slash)) && !f.y) {
      delete b.skill;
      delete b.slash;
      if (f.artCD > 0) return;
      if (!this.cost(f, 20)) {
        this.send('tired', f);
        return;
      }
      const info = this.weaponArtInfo();
      f.artCD = 1.3;
      this.stats.arts = (this.stats.arts || 0) + 1;
      this.attack(f, info.key);
      this.addStyle('art');
      this.send('art', f, null, { key: info.key, name: info.name, weapon: f.weapon });
      return;
    }
    if (b.dash && !f.dashCD) {
      if (this.v12 && f.y > 0 && f.airDashes >= 1) {
        delete b.dash;
      } else {
        delete b.dash;
        const foe = this.units[1 - f.id];
        const toward = Math.sign(foe.x - f.x) || f.face;
        // 前 L 迎向「突」：识破（踩刀身）
        if (dir && dir === toward && this.tryPerceive(f, foe)) return;
        const dCost = this.v12 ? (this.hasSeal('flashstep') ? 12 : 16) : 24;
        if (!this.cost(f, dCost)) {
          this.send('tired', f);
          return;
        }
        const wantDir = dir || f.face;
        const isAir = f.y > 0;
        if (isAir) {
          f.airDashes++;
          f.vy = Math.max(f.vy * 0.2, 80);
        }
        this.set(f, 'dash', 0.239);
        f.step = wantDir;
        f.invul = 0.205;
        f.dashCD = this.v12 ? (this.hasSeal('flashstep') ? 0.28 : 0.36) : 0.81;
        f.dodgeGrace = 0.21;
        this.send('dash', f, null, { dir: wantDir, back: this.v12 ? wantDir === -toward : wantDir === -f.face, air: isAir });
        return;
      }
    }
    if (active && !(f.chain && slashPressed) && !held.has('block') && !b.block && !(b.jump && jumpCancel) && !(this.v12 && f.y > 0 && slashPressed)) return;
    if (held.has('block') || b.block) {
      const freshBlock = !!b.block;
      delete b.block;
      if (this.v12) {
        // v1.2 修复 8ms 连续弹反锁死 Bug：只有真正按下 K (freshBlock) 才开弹反窗与 CD；
        // 按住 K 维持防御绝不会在第一次弹反后下一帧浪费掉弹反窗口！
        if (f.act !== 'block') this.set(f, 'block');
        if (freshBlock && !f.parryCD) {
          f.guardWindow = 0.185 * (this.diff.parry || 1);
          f.parryCD = 0.3;
        }
      } else {
        if (f.act !== 'block') {
          this.set(f, 'block');
          if (!f.parryCD) {
            f.guardWindow = 0.163;
            f.parryCD = 0.44;
          }
        }
      }
      return;
    }
    // v27：防御手势的最短停留从 0.18 降到 0.14；v1.2 压到 0.09 让弹反与追击更干脆。
    if (f.act === 'block' && f.age < (this.v12 ? 0.09 : 0.14)) return;
    // 弹反成功后的短暂窗口：按斩击打出反击斩（v1.3：若对手已破势且在处决距离内，优先直接处决！）
    if (f.counterWindow > 0 && slashPressed) {
      delete b.slash;
      f.counterWindow = 0;
      const foe = this.units[1 - f.id];
      if (this.v12 && !f.y && foe && foe.staggered > 0 && Math.abs(foe.x - f.x) <= 156) {
        this.attack(f, 'execute');
      } else {
        this.attack(f, 'counter');
      }
      return;
    }
    if (b.jump) {
      delete b.jump;
      if (f.act === 'attack' && jumpCancel) {
        f.chain = 0;
        f.chainClock = 0;
        f.charge = 0;
        this.set(f, 'idle');
      }
      const foe = this.units[1 - f.id];
      // ── v1.2 只狼式「踏破借力」：空中在敌人头顶附近按 W 踩踏借力腾空并破势 ──
      if (
        this.v12 &&
        f.y > 10 &&
        f.y < 128 &&
        foe &&
        foe.hp > 0 &&
        Math.abs(foe.x - f.x) <= 82 + ((foe.size || 1) - 1) * 20 &&
        f.jumps < 2
      ) {
        f.vy = 445;
        f.jumps = 1;
        f.airChain = 0;
        f.airDashes = 0;
        f.invul = Math.max(f.invul, 0.24);
        const lowBonus = foe.act === 'attack' && ['crouch', 'fastCrouch', 'sweep'].includes(foe.attack);
        const stDmg = Math.round((lowBonus ? 8 : 4) * (this.hasSeal('swallow') ? 1.28 : 1));
        foe.hp = Math.max(1, foe.hp - stDmg);
        foe.glow = 0.108;
        this.postureHit(foe, Math.max(22, (foe.postureMax || 160) * (lowBonus ? 0.14 : 0.085)) * this.sealPostureMul(f) * this.stylePostureMul());
        this.gain(f, lowBonus ? 12 : 7);
        this.stats.stomps = (this.stats.stomps || 0) + 1;
        this.addStyle('stomp', lowBonus ? 1.4 : 1);
        this.freeze = Math.max(this.freeze, 0.08);
        this.send('stomp', f, foe, { damage: stDmg, lowBonus });
        return;
      }
      if (!f.y) {
        f.vy = 458;
        f.y = 0.1;
        f.jumps = 1;
        this.send('jump', f);
      } else if (f.jumps < 2) {
        // 二段跳
        f.vy = 392;
        f.y = Math.max(f.y, 0.1);
        f.jumps = 2;
        this.send('jump', f, null, { air: true });
      }
    }
    if (slashPressed) {
      delete b.slash;
      const foe = this.units[1 - f.id];
      // 破势后按 J：处决
      if (!f.y && foe.staggered > 0 && Math.abs(foe.x - f.x) <= 156) {
        this.attack(f, 'execute');
        return;
      }
      if (f.y > 0) {
        if (this.v12 && !held.has('charge') && f.airChain < 2) {
          // ── v1.2 动作空战：空中 J 打出滞空二连斩，S+J（或第三下）发动下劈坠击！ ──
          f.vy = Math.max(f.vy * 0.35, 130);
          const airKey = f.airChain === 0 ? 'airCut' : 'airSpin';
          f.airChain++;
          this.attack(f, airKey);
          return;
        }
        this.attack(f, 'dive');
        return;
      }
      {
        const combo = this.pcombo();
        const idx = f.chainClock > 0 ? Math.min(f.chain, combo.length - 1) : 0;
        this.attack(f, combo[idx], idx);
      }
      return;
    }
    if (held.has('charge')) {
      if (!this.cost(f, 10)) {
        this.send('tired', f);
        return;
      }
      f.charge = 0;
      f.justChargeClock = 0;
      this.set(f, 'charge');
      this.send('chargeStart', f);
      return;
    }
    const state = dir ? 'run' : 'idle';
    if (f.act !== state) this.set(f, state);
    f.move = dir * (this.v12 ? (f.y > 0 ? 214 : 196) : (f.y > 0 ? 192 : 174));
  }
  // The recovery budget belongs to the defender; weapon swaps and projectiles share it.
  releasePressure(e) {
    e.flinches=e.hitWindow=e.resolveTime=e.strikes=0;
    e.rally=false;
    e.sequence=0;
    this.plan.queue.length=0;
    this.plan.follow=false;
    // v27：被打断/破势/反击后取消尚未执行的后撤-衔接计划，避免恢复后突然对空气跳走。
    this.plan.spaceWant=false;
    this.plan.spaceFollow=false;
  }
  contactStun(e,seconds,a,ranged=false) {
    // v24：喝药动作被普通命中/箭矢/法阵打断时不回血、不扣瓶。
    if (e && !e.id && e.act === 'drink') this.send('potionCancel', e, null, { reason: 'hit' });
    if(!e.id || this.practice || !this.encounter || a.ult || a.execute || e.hp<=0) {
      if(e.id) this.releasePressure(e);
      this.set(e,'hurt',seconds); return true;
    }
    if(e.act==='stun' && e.age < e.duration) return false;
    if(e.resolveTime>0 && a!==attacks.counter) return false;
    if(a===attacks.counter) this.releasePressure(e);
    e.sequence=0;
    const limit=(this.level<3?4:3)+(this.diffKey==='easy'?1:0)-
      ((this.enrage || this.awake && e.size>=2) && this.diffKey!=='easy'?1:0);
    if(!(e.hitWindow>0))e.flinches=0;
    e.hitWindow=1.15;
    const n=++e.flinches;
    this.plan.queue.length=0;
    this.plan.qi=0;
    this.plan.spaceWant=false;
    this.plan.spaceFollow=false;
    if(n>=limit || ranged && n>=2){
      // Preserve hit damage. Only the interruption is shortened. No free invulnerability.
      this.set(e,'hurt',.075);
      e.resolveTime=ranged?1.05:.86; e.rally=true; e.flinches=0;
      this.intent.openings++;
      this.send('resolve',e);
      return true;
    }
    this.set(e,'hurt',Math.min(.44,seconds*(n===1?1:n===2?.74:.5)));
    return true;
  }
  tryAir(m,chance) {m.air=.55;return Math.random()<chance;}
  tryBlink(m,chance) {m.blinkTest=.72;return Math.random()<chance;}
  chooseRoute(p,prof) {
    const m=this.intent, e=this.units[1], base=prof.combos||[];
    const pool=base.map((keys,i)=>({keys,pattern:prof.patterns?.[i]||prof.pattern,style:'base'}));
    // Four authored options per guardian. Slots are pressure, pursuit, guard punish, phase two.
    const extra=DUEL_ROUTES[this.level]||[];
    extra.forEach((line,i)=>{
      if(i===3 && !(this.awake||this.enrage||e.hp<e.maxHp*.46))return;
      const keys=line.split(' ');
      const pattern=motionRhythm(keys);
      pool.push({keys,pattern,style:['close','chase','guard','phase'][i]});
    });
    if(!pool.length) return {keys:['sweep'],pattern:'A',beat:.14,rest:.4};
    const dist=Math.abs(p.x-e.x);
    let sum=0;
    for(const option of pool){
      const id=option.keys.join('.');
      let w=option.style==='phase'?2:1;
      if(option.style==='close' && dist<150)w+=1.15+m.repeat*.24;
      if(option.style==='guard' && m.hold>.23)w+=4;
      if(option.style==='chase' && (dist>222||m.chase>.26))w+=3.8;
      if(m.recent.includes(id))w*=.09;
      if(id===m.recent[0])w=0;
      option.until=sum+=w;
    }
    const r=Math.random()*sum;
    const pick=pool.find(x=>r<x.until)||pool[0];
    m.route=pick.style; m.recent.unshift(pick.keys.join('.'));m.recent.length=Math.min(2,m.recent.length);
    return {keys:pick.keys.slice(),pattern:pick.pattern||'',beat:prof.beat||.14,rest:prof.rest??.34};
  }
  // v14：选连招并带出对应节奏型。返回 { keys, pattern, beat, rest }。
  // 普通分支：pattern = patterns[i] || pattern；breaker 分支按契约返回默认 pattern（prof.pattern || ''）。
  pickCombo(p, prof) {
    const pool = prof.combos || [];
    const beat = prof.beat || 0.14;
    const rest = prof.rest ?? 0.3;
    // 玩家龟缩格挡时，优先用破防/擒拿开场。
    if (p.act === 'block' && Math.random() < 0.45) {
      const breakers = [];
      for (let i = 0; i < pool.length; i++) if (['breaker', 'grab', 'heavy'].includes(pool[i][0])) breakers.push(i);
      if (breakers.length) {
        const i = breakers[Math.floor(Math.random() * breakers.length)];
        return { keys: pool[i].slice(), pattern: prof.pattern || '', beat, rest };
      }
    }
    if (!pool.length) return { keys: ['sweep'], pattern: prof.pattern || '', beat, rest };
    const i = Math.floor(Math.random() * pool.length);
    return {
      keys: pool[i].slice(),
      pattern: (prof.patterns && prof.patterns[i]) || prof.pattern || '',
      beat,
      rest,
    };
  }
  bot(e, p, dt) {
    const ai = this.plan;
    const level = this.encounter;
    const prof = this.bossProfile();
    const tier = this.enrage ? 2 : this.awake ? 1 : 0;
    // v14：节奏速度——终焉 0.86 / 二阶段 0.93 / 平时 1（可再用 prof.tempoRage / tempoAwake 覆盖）。
    const tempo = tier === 2 ? (prof.tempoRage ?? 0.86) : tier === 1 ? (prof.tempoAwake ?? 0.93) : 1;
    const aiMul = this.diff.ai;
    // 被冰刃冻缓：出招/施法/闪避的节奏变慢（走位也慢）
    const chill = e.chill > 0 ? 0.45 : 1;
    const m=this.intent;
    e.resolveTime=Math.max(0,(e.resolveTime||0)-dt);
    e.hitWindow=Math.max(0,(e.hitWindow||0)-dt);
    m.hold=p.act==='block'?m.hold+dt:0;
    m.chase=Math.abs(e.x-p.x)>187 && (p.act==="dash" || p.act==="run" || m.serial>0)?m.chase+dt:0;
    m.read-=dt; m.air-=dt; m.blinkTest=(m.blinkTest||0)-dt;
    if(e.rally && (!e.resolveTime || e.staggered>0 || e.act==='stun')) e.rally=false;
    ai.delay -= dt * chill;
    ai.back -= dt;
    ai.urge += dt;
    ai.special -= dt * chill;
    ai.dodge -= dt * chill;
    ai.parryCd -= dt;
    ai.blinkCd -= dt;
    ai.grabCd -= dt;
    if (['hurt', 'stun', 'attack', 'dash', 'recoil', 'cast', 'retreat'].includes(e.act)) return;
    if (e.act === 'block' && e.age < ai.defend) return;
    const dist = Math.abs(p.x - e.x);
    const toward = Math.sign(p.x - e.x) || e.face;
    const rage = tier > 0;
    if (e.rally) {
      e.rally=false; ai.follow=false; ai.back=0; ai.queue.length=0; ai.qi=0; ai.spaceWant=false; ai.spaceFollow=false;
      e.strikes=0; ai.defend=0; e.face=toward;
      const room = toward>0 ? e.x-WORLD_MIN : WORLD_MAX-e.x;
      if (dist>166 && ai.dodge<=0) {
        this.set(e,'dash',.248);e.step=toward;e.invul=.16;ai.dodge=1.12;
        ai.queue=['lunge'];ai.pattern='A';ai.delay=.28;ai.rest=.35;this.send('dash',e);
      } else if (dist<206 && (level?.size || 1)<1.8 && ai.dodge<=0 && (room<84 || Math.random()<.52)) {
        this.set(e,'dash',.215); e.step=room<84?toward:-toward;
        e.invul=.13; ai.dodge=2.65; ai.delay=.34;this.send('dash',e);
      } else {
        // v23：稳身之后不再只丢一记固定招；改为按本关 AI 档案打整套连段。
        // 玩家必须在对手收身时停止贪刀、读完整串节奏，而不是每次只弹第一下。
        ai.delay=.1;
        if (dist<200) {
          const pick=this.chooseRoute(p,prof);
          ai.queue=pick.keys.slice();
          ai.pattern=pick.pattern||prof.pattern||'';
          ai.beat=pick.beat||prof.beat||.14;
          ai.rest=pick.rest??prof.rest??.3;
          ai.qi=0; ai.redirect=false;
        }
      }
      return;
    }
    if (level && ai.delay<1.2 && dist>219 && ai.dodge<=0 && this.shots.some(s=>!s.done && (s.x-e.x)*s.dir<0 && Math.abs(s.x-e.x)<128)) {
      this.set(e,'dash',.242); e.step=toward; e.invul=.16;
      ai.dodge=1.85; ai.delay=.29; ai.back=0; ai.queue=['lunge'];ai.pattern='A';ai.qi=0; ai.spaceWant=false; ai.spaceFollow=false;
      this.send('dash',e); return;
    }
    // 1) 格挡/弹反成功后的反击
    if (ai.follow) {
      ai.follow = false;
      this.attack(e, 'riposte');
      ai.urge = 0;
      ai.delay = 1.14;
      return;
    }
    // v27：连段收尾后的“拉开距离 → 回身衔接”计划。只在这里启动一次；开始后由 retreat 动作完成位移，
    // 后续出招队列已经排好。它优先于试炼/防反，确保玩家能真的看见每个 Boss 的后撤-再进攻。
    if (ai.spaceWant) {
      ai.spaceWant = false;
      if (level && this.startSpace(e, p, level, tier)) return;
    }
    // 2) 试炼（法阵/弹幕）
    if (!e.resolveTime && level?.casts?.length && ai.special <= 0 && !this.hazards.length && !ai.spaceFollow) {
      castTrial(this, e, p);
      return;
    }
    // 3) 连续受击后架起防御（原有节奏规则）
    if (
      !e.resolveTime && e.strikes >= (level ? level.guard - Number(rage) : this.round > 1 || e.hp <= 40 ? 2 : 3) &&
      dist < 208 &&
      e.energy < 100
    ) {
      e.strikes = 0;
      ai.defend = 0.59;
      ai.delay = Math.min(ai.delay, 0.27);
      this.set(e, 'block');
      return;
    }
    const full = e.energy >= 100;
    // 4) 读招：玩家出刀时选择弹反 / 闪避 / 格挡
    if (ai.delay <= 0.55 && e.resolveTime <= 0 && m.observed !== m.serial) {
      const pA = p.attack ? attacks[p.attack] : null;
      const pReach = pA ? pA.reach * (this.pstats().reach || 1) : 0;
      const threat =
        pA && pA.melee !== false && p.act === 'attack' && p.age < pA.wind + pA.live + 0.06 && dist < pReach + pA.step + 46;
      if (threat && (prof.parry>=1 || p.age >= Math.max(.046,Math.min(.13,pA.wind*.49)/aiMul))) {
        m.observed=m.serial;
        const boost = Math.min(1.22,(.83 + tier*.075 + m.repeat*.09) * aiMul);
        const roll = Math.random();
        const parry = prof.parry>=1 ? 1/boost : prof.parry || 0;
        const dodge = prof.dodge || 0;
        const block = prof.block || 0;
        if (roll < parry * boost && ai.parryCd <= 0) {
          e.face = toward;
          this.set(e, 'block');
          e.guardWindow = 0.175;
          e.parryCD = 0;
          ai.defend = 0.34;
          ai.delay = 0.2;
          ai.parryCd = 1.5;
          return;
        }
        if (roll < (parry + dodge) * boost && ai.dodge <= 0) {
          this.set(e, 'dash', 0.239);
          e.step = -toward;
          e.invul = 0.2;
          e.dashCD = 0.5;
          ai.dodge = 1.5 + Math.random() * 0.6;
          ai.delay = 0.34;
          this.send('dash', e);
          return;
        }
        if (roll < (parry + dodge + block) * boost) {
          e.face = toward;
          this.set(e, 'block');
          ai.defend = 0.42;
          ai.delay = Math.min(ai.delay, 0.24);
          return;
        }
      }
    }
    // 5) 对空：玩家跳起时用上挑迎击
    if (p.y > 45 && m.air <= 0 && dist < 140 && ai.delay <= 0.12 && (prof.antiAir || 0) > 0 && this.tryAir(m, prof.antiAir * aiMul)) {
      this.attack(e, 'rise');
      ai.delay = (e.atk || attacks.rise).end + 0.3 + Math.random() * 0.2;
      ai.urge = 0;
      return;
    }
    // 6) 抓破绽：玩家收招/硬直时惩罚（v1.2 不再作弊 60ms 瞬狙玩家的 S 蓄力，并给密集法阵留出读招空隙）
    if (ai.delay > 0.06 && ai.delay <= 1.2 && dist < 190) {
      const pA = p.attack ? attacks[p.attack] : null;
      const chargeSnipe = !this.v12 && p.act === 'charge';
      if ((p.act === 'attack' && pA && p.age > pA.wind + pA.live + 0.01) || p.act === 'recoil' || chargeSnipe)
        ai.delay = 0.06;
    }
    if (this.v12 && this.hazards.filter((h) => !h.speed && !h.spent && h.age < h.wait + 0.05).length >= 2) {
      ai.delay = Math.max(ai.delay, 0.24);
    }
    // 7) 玩家龟缩格挡 → 破防斩或擒拿
    if (m.hold > .26 && m.read <= 0 && dist < 140 && ai.delay <= 0.35) {
      m.read=.48;
      if ((prof.grab || 0) > 0 && ai.grabCd <= 0 && Math.random() < prof.grab * aiMul) {
        ai.grabCd = 2.4;
        this.attack(e, 'grab');
        ai.delay = (e.atk || attacks.grab).end + 0.28;
        ai.urge = 0;
        return;
      }
      if ((prof.breaker || 0) > 0 && Math.random() < prof.breaker * aiMul) {
        this.attack(e, 'breaker');
        ai.delay = (e.atk || attacks.breaker).end + 0.3;
        ai.urge = 0;
        return;
      }
    }
    // 8) 后撤拉开距离
    if (ai.back > 0 && dist < 200) {
      if (e.act !== 'run') this.set(e, 'run');
      e.move = -e.face * (78 + (level?.speed || 80) * 0.34);
      return;
    }
    // 9) 瞬步绕背
    if ((prof.blink || 0) > 0 && ai.blinkCd <= 0 && ai.delay <= 0.2 && dist > 176 && m.blinkTest<=0 && !ai.spaceFollow && this.tryBlink(m,prof.blink*aiMul)) {
      const nx = clamp(p.x + toward * 84, 60, WORLD_MAX - 60);
      e.x = nx;
      e.face = -toward;
      ai.blinkCd = 4.2;
      ai.urge = 0;
      this.send('blink', e);
      this.attack(e, 'blink');
      ai.delay = (e.atk || attacks.blink).end + 0.28;
      return;
    }
    // 10) 选招：满剑气放奥义，否则按连招队列出招（队列为空时 pickCombo 并记录节奏型 / 拍长 / 休整）
    // Reassess one telegraphed link when a dodge puts the player outside the old route.
    if (!full && ai.queue.length && ai.qi>0 && !ai.redirect && ai.delay<=.12 && (prof.redirect || this.level>=3)) {
      if (m.chase>.26 && dist>212) { ai.queue[0]=this.level===9?'jumpcut':'lunge'; ai.redirect=true; }
      else if (m.hold>.5 && dist<156) { ai.queue[0]='breaker'; ai.redirect=true; }
      else if (p.y>70 && dist<135) {ai.queue[0]='rise'; ai.redirect=true;}
    }
    let key;
    if (full) key = level?.ult || 'inferno';
    else {
      if (!ai.queue.length) {
        const pick = level && (m.serial || m.hold>0 || m.air>0 || m.chase>0 || this.awake) ? this.chooseRoute(p, prof) : this.pickCombo(p, prof);
        ai.queue = pick.keys;
        ai.redirect=false;
        ai.pattern = pick.pattern || '';
        ai.beat = pick.beat || prof.beat || 0.14;
        ai.rest = pick.rest ?? prof.rest ?? 0.3;
        ai.qi = 0;
      }
      key = ai.queue[0];
    }
    const a = this.timedAttackFor(e, key, attacks[key]);
    const range = a.reach * (WEAPONS[level?.weapon]?.enemy?.reach || 1) + a.step * 0.52 - 12;
    if (dist < range && ai.delay <= 0) {
      if (!full) ai.queue.shift();
      // v14：虚招只允许「连段第一招」且非快刀（快刀 wind .12–.16，虚招在 wind×0.72≈.09s 就收刀。
      // v30：Boss 的 BOSS_RHYTHM 把快刀前摇垫到 ≥0.15s，且虚招要作为主要读招逻辑，因此 bossFeel 下
      // 快刀也可假起手（概率 ×0.62，避免整体变成空挥）；旧 Node 回归仍按 v14 规则。
      const feintable =
        prof.feintAll
          ? prof.feintFast || !a.fast
          : !a.fast && (this.level < 5 || !!a.slow);
      if (
        !full &&
        (prof.feint || 0) > 0 &&
        !a.ult &&
        feintable &&
        ai.qi === 0 &&
        Math.random() < prof.feint * (a.fast ? 0.62 : 1) * (1 + tier * 0.15) * aiMul
      ) {
        this.attack(e, key);
        e.sequence = ai.queue.length;
        e.feint = true;
        // 虚招也占掉一个连段位置：保持 ai.qi 与 pattern 对齐（下一招之后的 gap 仍取正确下标）。
        if (ai.queue.length) ai.qi++;
        ai.delay = 0.16 + Math.random() * 0.14;
        ai.urge = 0;
        return;
      }
      this.attack(e, key);
      e.sequence = full ? 0 : ai.queue.length;
      ai.count++;
      ai.urge = 0;
      if (full || !ai.queue.length) {
        // 连招结束 / 奥义后：休整 a.end + rest + 随机 0~0.24s（tier 高时按 tempo 略减）。
        const rest = ai.rest ?? prof.rest ?? 0.3;
        ai.delay = a.end + (rest + Math.random() * 0.24) * tempo;
        // v27：每完成 every 个完整连段，记一次“该拉开距离了”。旧版这里是每 3 个连段只后退 0.3s 左右，
        // 位移太小、且没有后续衔接；现在由 startSpace 接管本 Boss 的完整后撤 + 再进攻队列。
        if (!full) {
          ai.combos = (ai.combos || 0) + 1;
          const sp = level?.ai?.space;
          if (sp && ai.combos % (sp.every || 2) === 0) ai.spaceWant = true;
        }
      } else {
        // 连段内：下一招开始时刻 = 本次出招开始 + gap × beat × tempo（gap = pattern 中相邻 A 之间的 _ 数）。
        // 若 gap 很短（≤ 当前招时长），则收招后立刻接上（a.end + 0.045）；gap 很长时原地蓄势，不额外移动。
        // ai.delay 在 attack() 开始时设置、bot() 每帧递减（出招期间也减），所以语义正是「从本次出招开始算」。
        const gaps = rhythmGaps(ai.pattern);
        const gap = gaps[ai.qi];
        ai.qi++;
        ai.delay = Math.max(a.end + 0.045, (gap ?? 0) * (ai.beat || prof.beat || 0.14) * tempo);
      }
      return;
    }
    // 11) 走位：接近目标 / 保持距离
    if (dist > Math.min(125, range - 9)) {
      if (e.act !== 'run') this.set(e, 'run');
      e.move = e.face * ((level?.speed || 80) * this.diff.speed + tier * (tier === 2 ? 34 : 20));
    } else if (e.act !== 'idle') this.set(e, 'idle');
  }
  // v27：Boss 专属“拉开距离”。在完整连段收尾后启动：
  //   - 先在原地/身后完成一次带方向的 hop / slide / stride / blink；
  //   - 立刻把本 Boss 的 follow 队列排好，退完后自动衔接下一组招式（通常以突刺/跃斩重新逼近）。
  // 位移只由 retreat 动作/瞬移完成；不改攻击距离、命中、伤害。L1 不配 space，保持纯近身。
  startSpace(e, p, level, tier) {
    const ai = this.plan;
    const sp = level && level.ai && level.ai.space;
    if (!sp || !Array.isArray(sp.moves) || !sp.moves.length) return false;
    if (this.practice || !e || !p || e.hp <= 0 || p.hp <= 0) return false;
    if (e.y > 8 || e.vy > 0) return false;
    if (e.resolveTime > 0 || e.staggered > 0) return false;
    const dist = Math.abs(p.x - e.x);
    if (dist > 285) return false;
    const candidates = sp.moves
      .map((m, i) => ({ m, i }))
      .filter(({ m }) => (m.minTier || 0) <= tier && Array.isArray(m.follow) && m.follow.length);
    if (!candidates.length) return false;
    let pool = candidates.filter(({ i }) => i !== ai.spaceLast);
    if (!pool.length) pool = candidates;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const m = pick.m;
    const toward = Math.sign(p.x - e.x) || e.face || 1;
    const away = -toward;
    const behind = toward > 0 ? e.x - WORLD_MIN : WORLD_MAX - e.x;
    // 第一招 follow 必须能立刻接上：后撤目标距离不能超出 opener 的有效起手距离。
    // 这样玩家会看到「退开 → 同一套节奏里马上突进」，而不是退完先发呆/再慢慢走回来。
    const opener = attacks[m.follow[0]];
    const wp = WEAPONS[level.weapon] || WEAPONS.katana;
    const openRange = opener.reach * ((wp.enemy && wp.enemy.reach) || 1) + (opener.step || 0) * 0.52 - 12;
    if (dist > openRange - 28) return false;
    // 不把 Boss 送到离玩家太远的空白里（最大间距约 300；场地边留 18；opener 的范围留 10）。
    const actual = Math.min(m.dist || 0, Math.max(0, 300 - dist), Math.max(0, behind - 18), Math.max(0, openRange - 10 - dist));
    if (!(actual >= 24) || !m.follow.length) return false;
    const kind = ['hop', 'slide', 'stride', 'blink'].includes(m.kind) ? m.kind : 'slide';
    let dur = Math.max(0.16, m.dur || 0.3);
    if (kind === 'blink') dur = Math.min(dur, 0.18);
    else if (m.vy) dur = Math.max(dur, (2 * Math.abs(m.vy)) / 924 + 0.025);
    this.set(e, 'retreat', dur);
    e.retreatKind = kind;
    e.face = toward;
    e.vx = 0;
    e.vy = 0;
    e.y = 0;
    e.jumps = 0;
    if (kind === 'blink') {
      e.step = 0;
      e.retreatDist = 0;
      e.x = clamp(e.x + away * actual, WORLD_MIN, WORLD_MAX);
      this.send('blink', e);
      this.send('retreat', e, null, { kind, dist: actual });
    } else {
      e.step = away;
      e.retreatDist = actual;
      if (m.vy) {
        e.vy = m.vy;
        e.y = Math.max(e.y, 0.1);
      }
      this.send('retreat', e, null, { kind, dist: actual });
    }
    ai.spaceLast = pick.i;
    ai.spaceWant = false;
    ai.back = 0;
    ai.queue = m.follow.slice();
    ai.pattern = m.pattern || (level.ai.patterns && level.ai.patterns[0]) || level.ai.pattern || '';
    ai.beat = m.beat ?? level.ai.beat ?? 0.14;
    ai.rest = m.rest ?? level.ai.rest ?? 0.3;
    ai.qi = 0;
    ai.redirect = false;
    ai.delay = 0;
    ai.spaceFollow = true;
    return true;
  }
  move(f, dt) {
    let shift = f.move * dt;
    if (f.act === 'attack') {
      const a = attackOf(f),
        t = f.age - a.wind;
      // 起手刀声只响一次：原先用 t ∈ [0, dt) 判定，顿帧后浮点误差会让同一刀触发两次 swing。
      if (!f.swung && t >= 0) {
        f.swung = true;
        if (this.v12 && !f.id && a.ult && !f.ultSpent) {
          f.energy = 0;
          f.ultSpent = true;
        }
        this.send('swing', f);
      }
      const ease = (x) => 1 - (1 - clamp(0.39 + x / (a.live + 0.056), 0, 1)) ** 2;
      shift += (ease(t) - ease(t - dt)) * a.step * f.face;
    } else if (f.act === 'dash') {
      shift += f.step * dt * (838 - (477 * f.age) / f.duration);
    } else if (f.act === 'retreat') {
      // v27：后撤/后跃。速度从 2×平均 线性降到 0，积分刚好等于 retreatDist；y/vy 由上面的跳跃物理处理。
      const dur = Math.max(0.001, f.duration || 0.001);
      const p = clamp(f.age / dur, 0, 1);
      shift += f.step * dt * ((2 * (f.retreatDist || 0)) / dur) * (1 - p);
    }
    if (f.act === 'run') f.walk += dt;
    // 跑动脚步：每约 0.30 秒一步、左右脚交替（alt 0/1）；玩家与敌人都会发，敌人由音频侧压低。
    if (f.act === 'run' && f.y === 0) {
      f.stepClock += dt;
      if (f.stepClock >= 0.3) {
        f.stepClock -= 0.3;
        this.send('step', f, null, { alt: f.stepAlt });
        f.stepAlt = f.stepAlt ? 0 : 1;
      }
    } else {
      f.stepClock = 0;
    }
    if (f.id && f.chill > 0) shift *= 0.55;
    f.x = clamp(f.x + shift + f.vx * dt, WORLD_MIN, WORLD_MAX);
    f.vx *= Math.exp(-7 * dt);
    if (f.y || f.vy > 0) {
      const airHang = this.v12 && !f.id && f.act === 'attack' && (f.attack === 'airCut' || f.attack === 'airSpin');
      f.y += f.vy * dt;
      f.vy -= (airHang ? 460 : 924) * dt;
      if (f.y <= 0) {
        f.y = f.vy = 0;
        f.jumps = 0;
        f.airChain = 0;
        f.airDashes = 0;
        this.send('land', f);
        // 下劈落地：即使没砍中，也会震伤近处站立的敌人。
        if (f.act === 'attack' && f.attack === 'dive') this.slam(f);
      }
    }
  }
  slam(f) {
    this.send('slam', f);
    const foe = this.units[1 - f.id];
    if (f.hit || !foe || foe.hp <= 0 || foe.invul > 0) return;
    if (Math.abs(foe.x - f.x) > 118 || foe.y > 46) return;
    f.hit = true;
    this.impact(f, foe, {
      ...attacks.dive,
      damage: 5,
      push: 170,
      stun: 0.32,
      guardBreak: false,
      up: 60,
      down: -60,
    });
  }
  separate(p, e) {
    // v15：站位间距随 Boss 体型放大——sep = 66 + 20×((e.size||1)-1)
    // （1.0→66 与旧完全一致；1.35→73；1.9→84；2.2→90；2.4→94；3.0→106）。
    // 只改站位间距，不改 reach/命中/伤害：玩家最小近战 karasu tslash 126×0.95=119.7、Boss 最小 grab 110×1.06=116.6 均 > 106。
    const sep = 66 + 20 * ((e.size || 1) - 1);
    const d = e.x - p.x;
    if (Math.abs(d) >= sep || Math.abs(e.y - p.y) > 86 || p.act === 'dash') return;
    const push = (sep - Math.abs(d)) * (Math.sign(d) || p.face);
    const weight = p.act === 'run' && e.act !== 'run' ? 0.8 : e.act === 'run' && p.act !== 'run' ? 0.2 : 0.5;
    p.x = clamp(p.x - push * weight, WORLD_MIN, WORLD_MAX);
    e.x = clamp(p.x + sep * (Math.sign(d) || p.face), WORLD_MIN, WORLD_MAX);
    p.x = e.x - sep * (Math.sign(d) || p.face);
  }
  impact(f, t, a) {
    const dir = Math.sign(t.x - f.x) || f.face;
    const execute = !!a.execute;
    // v14：当前招键 / 白夜武器（仅玩家侧有被动）/ 命中前是否破势（用于破势 1.5× 与被动判定）。
    const key = f.attack;
    const pw = f.id ? null : WEAPONS[f.weapon] || this.pweapon();
    const wasStagger = t.staggered > 0;
    // v23/v27：首领一旦进入成组连段（还有后续招式或正在出招），普通命中不再打断；
    // 完美弹反只挡刀涨架势，真正的停手窗口只有破势 / 敌方收招（v27 取消收尾弹反硬直）。
    const committed = !!t.id && (t.act === 'attack' || (t.sequence > 0 && ['idle', 'run', 'recoil'].includes(t.act)));
    if (t.act === 'block' && t.face === -dir) {
      const perfect = t.guardWindow > 0 && !a.unparryable;
      if (perfect) {
        // v27：白夜完美弹反首领时，只挡下这一击并增加敌方架势；不再直接让首领 recoil/stun，
        // 也不清空它的连段队列。只有这一下把架势打满，才会由 staggerBreak 真正打断连段。
        // 反过来，首领弹反白夜时维持 v23：白夜硬直 0.30s，首领进入「反」追击。
        const playerParry = !!f.id; // f.id = 首领出手、白夜格挡
        const beforeContinues = playerParry && f.sequence > 0;
        if (!playerParry) {
          this.set(f, 'stun', 0.3);
          f.vx = -dir * 218;
          f.chain = 0;
          f.charge = 0;
          f.feint = false;
        }
        this.set(t, 'idle');
        t.invul = 0.15;
        t.parryCD = 0;
        this.gain(t, this.v12 && playerParry ? 11 : 8);
        let openedFinisher = false;
        if (!t.id) {
          this.stats.parries++;
          t.counterWindow = 0.9;
          t.counterKind = 'parry';
          t.stamina = Math.min(t.staminaMax || 100, t.stamina + (this.v12 ? 14 : 8));
          t.staminaDelay = 0;
          // v14：完美弹反 → 敌方架势增长；v1.2 提升到 11.5% × 刀铭 × 斩意，并回复虚血
          const pBoost = this.v12
            ? Math.max(32, (f.postureMax || 160) * 0.115) * this.sealPostureMul(t) * this.stylePostureMul()
            : Math.max(26, (f.postureMax || 160) * 0.085);
          this.postureHit(f, pBoost);
          t.posture = Math.max(0, t.posture - (t.postureMax || 100) * 0.55);
          if (this.v12) {
            this.recoverRally(t, 8);
            this.addStyle('parry');
            // v1.2：弹反「连段终结一击」或「重慢刀」真正震退 Boss，开出安全反击破绽！
            if ((!beforeContinues || a.slow) && f.staggered <= 0 && f.hp > 0) {
              openedFinisher = true;
              const recDur = this.hasSeal('ashina') ? 0.66 : 0.56;
              this.releasePressure(f);
              this.set(f, 'recoil', recDur);
              f.vx = -dir * 195;
              this.plan.delay = Math.max(this.plan.delay, recDur + 0.16);
              t.counterKind = 'opening';
            }
          }
        } else {
          // 敌人弹反成功 → 下一手直接反击
          this.plan.follow = true;
          this.plan.defend = 0;
          this.plan.back = 0;
        }
        this.slow = Math.max(this.slow, openedFinisher ? 0.24 : 0.18);
        this.freeze = 0.113;
        if (playerParry) {
          const postureBreak = f.staggered > 0;
          const continues = beforeContinues && !postureBreak && !openedFinisher;
          this.send('parry', t, f, {
            continues,
            opening: openedFinisher,
            left: continues ? this.plan.queue.length : 0,
            postureBreak,
          });
        } else {
          this.send('parry', t, f);
        }
        return;
      }
      if (!a.ult && !a.unblockable) {
        if (a.guardBreak) {
          // 破防：普通格挡挡不住，会被震开并受重创（被动「对格挡目标伤害」在此生效）
          const gbCtx = this.passiveCtx(f, t, key, pw, { blocked: true });
          const gbBase = Math.max(1, Math.ceil(a.damage * 0.45 * this.dmgPower(f)));
          const dmg = f.id ? gbBase : Math.max(1, Math.round(gbBase * this.passiveMul(f, t, a, gbCtx, pw)));
          t.hp = Math.max(1, t.hp - dmg);
          t.vx = dir * 235;
          t.chain = 0;
          t.charge = 0;
          if (t.id) this.releasePressure(t);
          this.set(t, 'stun', 0.66);
          t.glow = 0.108;
          if (t.id) this.gain(t, 6);
          if (f.id) this.gain(f, 4);
          if (!f.id) this.stats.guardbreaks++;
          if (t.id) {
            this.plan.follow = false;
            this.plan.back = 0;
            this.plan.delay = 0.9;
            // v14：破防斩被格挡 → 敌方架势大涨（max(24, 上限×12%)）；碎甲（裂岩）额外 +20。
            this.postureHit(t, Math.max(24, t.postureMax * 0.12) * this.postureBonus(f));
            if (!f.id && pw && pw.id === 'rekkigan') this.postureHit(t, 20);
          } else {
            // v14：己方被破防时自身架势也上涨（可能触发失衡）。
            this.gainPosture(t, 25);
          }
          this.slow = Math.max(this.slow, 0.14);
          this.freeze = 0.08;
          this.send('guardbreak', t, f, { damage: dmg });
          return;
        }
        // 普通格挡要消耗精力；精力见底会被直接破防
        if (!t.id) {
          const ok = this.cost(t, 8 + a.damage * 0.5);
          if (!ok) {
            const dmg = Math.max(1, Math.ceil(a.damage * 0.4 * this.dmgPower(f)));
            t.hp = Math.max(1, t.hp - dmg);
            t.vx = dir * 235;
            t.chain = 0;
            t.charge = 0;
            t.counterWindow = 0;
            this.set(t, 'stun', 0.72);
            t.glow = 0.108;
            if (f.id) this.gain(f, 4);
            // v14：精力耗尽破防也涨己方架势（连续硬挡更容易失衡）。
            this.gainPosture(t, 15);
            this.slow = Math.max(this.slow, 0.14);
            this.freeze = 0.08;
            this.send('guardbreak', t, f, { damage: dmg, exhaust: true });
            return;
          }
        }
        // 格挡削血：护甲招 6 点、普通招 1 点；「对格挡目标伤害」被动乘在这里（四舍五入，至少 1）。
        const chipBase = a.armor ? 6 : 1;
        const blockCtx = this.passiveCtx(f, t, key, pw, { blocked: true });
        const chip = f.id ? chipBase : Math.max(1, Math.round(chipBase * this.passiveMul(f, t, a, blockCtx, pw)));
        t.vx = dir * (a.armor ? 275 : 148);
        t.hp = Math.max(1, t.hp - chip);
        if (!t.id && this.v12) this.recordRally(t, chip);
        if (a.armor) this.set(t, 'recoil', 0.31);
        if (t.id) {
          this.plan.follow = true;
          this.plan.defend = 0;
          this.plan.back = 0;
          this.set(f, 'recoil', 0.48);
          f.chain = 0;
          f.feint = false;
        }
        // v14：架势——玩家攻击被格挡：敌方架势上涨；玩家普通格挡：己方架势上涨（满则失衡）。
        // 必须放在 recoil 之后：破势/失衡可正确覆盖硬直（breakPlayerPosture 在 gainPosture 里触发）。
        if (t.id) {
          this.postureHit(t, Math.max(8, t.postureMax * 0.025 + a.damage * 0.35) * this.postureBonus(f));
        } else {
          this.gainPosture(t, 8 + a.damage * 0.9);
        }
        if (t.id) this.gain(t, 6);
        if (f.id) this.gain(f, 4);
        this.freeze = 0.047;
        this.send('guard', t, f, { armor: a.armor });
        return;
      }
      // 不可格挡（擒拿 / 奥义）：格挡无效，直接吃下
    }
    const tAtk = attackOf(t);
    const playerChargeArmor = this.v12 && !t.id && t.act === 'charge' && t.charge >= 0.42;
    const playerUltArmor = this.v12 && !t.id && t.act === 'attack' && tAtk && tAtk.ult && t.age < tAtk.wind;
    const armor = t.act === 'cast' || (tAtk?.armor && t.age < tAtk.wind) || playerChargeArmor || playerUltArmor;
    const noFlinch = committed && !a.ult;
    const staggerMul = wasStagger && !execute ? 1.5 : 1;
    const power = this.dmgPower(f);
    const w = this.pweapon();
    const wDmg = f.id ? 1 : w.stats.dmg || 1;
    const pushMul = f.id ? 1 : w.stats.push || 1;
    const postureMul = f.id ? 1 : w.stats.posture || 1;
    const airBonus = this.v12 && !f.id && this.hasSeal('swallow') && (a.airJuggle || a.launch || key === 'dive') ? 1.28 : 1;
    const armorReduce = !t.id && this.hasSeal('adamant') ? 0.42 : 0.52;
    // v14：先算基础 damage（护甲 / 破势 / 武器 dmg / dmgPower），再乘被动伤害倍率 + 固定加伤（鸦羽末段 +6）。
    const base =
      armor && !a.ult
        ? Math.ceil(a.damage * (t.id ? 0.36 * wDmg : power * armorReduce))
        : Math.round(a.damage * power * staggerMul * airBonus);
    const ctx = this.passiveCtx(f, t, key, pw, { staggered: wasStagger, execute });
    let damage = base;
    if (!f.id) {
      this.passivePrepare(f, t, a, ctx, pw);
      damage = Math.max(1, Math.round(base * this.passiveMul(f, t, a, ctx, pw)) + this.passiveFlat(f, a, ctx, pw));
    }
    t.hp = Math.max(0, t.hp - damage);
    if (!t.id && this.v12) {
      this.recordRally(t, damage);
      if (!armor) this.breakStyle();
      // v1.2：若玩家在奥义前摇被极少数不可格挡投技/大招打断且尚未挥出，保留 72 剑气不白吞！
      if (t.act === 'attack' && tAtk && tAtk.ult && !t.ultSpent && (a.ult || a.unblockable)) {
        t.energy = Math.max(t.energy, 72);
      }
    }
    if (execute && t.id) {
      t.staggered = 0;
      t.posture = 0;
      if (this.v12 && this.hasSeal('bloodmoon')) {
        f.hp = Math.min(f.maxHp, f.hp + 18);
        this.send('rally', f, null, { heal: 18 });
      }
    }
    if ((!armor && !noFlinch) || a.ult) {
      if (t.act === 'cast' && a.ult) this.hazards = [];
      if (t.staggered > 0 && !execute) {
        // 破势期间：保持硬直，不会因为吃招而提前恢复
        t.vx = dir * a.push * 0.4 * pushMul;
        t.chain = 0;
        t.charge = 0;
      } else {
        const flinch = this.contactStun(t,a.stun,a);
        t.vx = dir * a.push * pushMul * (flinch ? 1 : .09);
        t.chain = 0;
        t.charge = 0;
        t.counterWindow = 0;
        t.feint = false;
        if (a.ult) {
          t.vy = 175;
          t.y = Math.max(t.y, 1);
        }
        if (flinch && a.launch) {
          // 上挑击飞：命中后对手腾空，可追击
          t.vy = 360;
          t.y = Math.max(t.y, 1);
        }
        if (this.v12 && flinch && a.airJuggle && t.y > 0) {
          // v1.2：空中连斩托空追击（Air Juggle）
          t.vy = Math.max(t.vy, 225);
        }
        if (t.id) {
          this.plan.back = 0;
          this.plan.follow = false;
        }
      }
      // 锁镰的「拉拽」：把对手钩向自己
      if (a.pull && t.hp > 0 && !(t.resolveTime > 0)) t.vx = -dir * 240;
    }
    t.glow = 0.108;
    f.strikes = 0;
    t.strikes++;
    if (!a.ult) this.gain(f, f.id ? 14 : (this.v12 && (a.art || a.execute || key === 'chargePerfect') ? 6 : 2));
    if (t.id) this.gain(t, damage * 0.79);
    if (!f.id) {
      this.stats.comboTime = this.v12 ? 1.25 : 0.89;
      this.stats.best = Math.max(this.stats.best, ++this.stats.combo);
      if (f.attack === 'counter') this.stats.counters++;
      if (f.attack === 'execute') this.stats.executions++;
      if (this.v12) {
        this.playerLastHitAt = this.elapsed;
        this.recoverRally(f, execute ? 16 : Math.max(2, damage * 0.38));
        if (execute) this.addStyle('execute');
        else if (key === 'counter') this.addStyle('counter');
        else if (key === 'chargePerfect') this.addStyle('chargePerfect');
        else if (key === 'charge' || key === 'chargeMax') this.addStyle('charge');
        else if (a.airJuggle) this.addStyle('air');
        else if (key === 'dive') this.addStyle('dive');
        else if (key === 'lunge') this.addStyle('lunge');
        else if (!a.art && !a.ult) this.addStyle('combo');
        // 残心铭：连段终结一击命中额外回精力与剑气
        const combo = this.pcombo();
        if (this.hasSeal('zanshin') && combo.length && key === combo[combo.length - 1] && f.chain === 0) {
          f.stamina = Math.min(f.staminaMax || 100, f.stamina + 18);
          f.staminaDelay = 0;
          this.gain(f, 6);
        }
      }
    } else this.stats.combo = 0;
    // v14：普攻架势收益降到 0.55×（原 0.85×），统一走 postureHit（乘难度 postureEnemy）；处决不加架势。
    if (t.id && !execute) {
      const pExtra = this.v12 && a.postureExtra ? a.postureExtra : 0;
      this.postureHit(t, (damage * 0.55 * postureMul * this.postureBonus(f) + pExtra) * this.stylePostureMul());
    }
    this.freeze = a.ult ? 0.135 : execute ? 0.15 : a.damage > 10 ? 0.072 : 0.047;
    if (a.ult || f.attack === 'counter' || execute) this.slow = Math.max(this.slow, execute ? 0.3 : 0.2);
    // —— v14 武器被动（白夜；18 把统一走共用 helper；额外伤害/架势不会重复乘 postureEnemy）——
    if (!f.id && t.id) this.passiveAfter(f, t, a, damage, ctx, pw);
    this.send('hit', t, f, {
      damage,
      armor,
      ult: a.ult,
      key: f.attack,
      weapon: f.weapon,
      family: f.weaponFamily,
      trait: (WEAPONS[f.weapon] || {}).trait || '',
      pull: !!a.pull,
      grab: !!a.unblockable,
      guardBreak: !!a.guardBreak,
      execute,
    });
  }
  conclude() {
    const [a, b] = this.units;
    const diff = a.hp * b.maxHp - b.hp * a.maxHp;
    this.winner = diff === 0 ? -1 : diff > 0 ? 0 : 1;
    this.hazards = [];
    this.shots = [];
    if (this.winner >= 0) this.wins[this.winner]++;
    this.phase = 'finish';
    this.elapsed = 0;
    for (const f of this.units) {
      this.set(f, this.winner === f.id ? 'idle' : 'down');
      f.vx *= 0.55;
    }
    // 倒下/终局：先发 death（输的一方），再发 finish；平局不发 death。
    if (this.winner >= 0) this.send('death', this.units[1 - this.winner]);
    this.send('finish', this.winner);
  }
}
