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
  stamina: 100,
  staminaDelay: 0,
  dodgeGrace: 0,
  posture: 0,
  postureMax: 100,
  postureDelay: 0,
  staggered: 0,
  move: 0,
  chain: 0,
  chainClock: 0,
  charge: 0,
  jumps: 0,
  strikes: 0,
  locked: false,
  attack: null,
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
});
const freshPlan = () => ({
  delay: 0.62,
  defend: 0,
  back: 0,
  count: 0,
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
  constructor(signal, level = -1, difficulty = 'normal') {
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
    this.practice = false;
    this.weaponId = 'katana';
    // v18：药水每次回复 50 生命（纯增强：不打断动作/不锁移动/不耗能量；每关 spawn 回满、不跨关、不进存档）。
    this.potionHeal = typeof POTION_HEAL === 'number' ? POTION_HEAL : 50;
    this.reset(level);
  }
  setDifficulty(key) {
    this.diffKey = DIFFICULTIES[key] ? key : 'normal';
    this.diff = DIFFICULTIES[this.diffKey];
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
    this.lastTarget = -1;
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
      clashes: 0,
      guardbreaks: 0,
      perceives: 0,
      dodges: 0,
      staggers: 0,
      executions: 0,
      feints: 0,
    };
    this.slow = 0;
    this.enrage = false;
    this.mind = 100;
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
    this.lastTarget = -1;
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
  // v18：喝药——立即结算（不进输入缓冲、不打断当前动作/不锁移动/不耗能量；受击/出招中也可喝）。
  // 仅战斗中且未倒下（hp>0）可喝；0.2s 冷却防连点（冷却内静默忽略、不发事件）；满血/空瓶不消耗。
  // 返回本次事件数据（未生效返回 null）；事件：'potion'，target=喝药者、source=null。
  // 字段：成功 {heal, amount:50, hp, left, max}；满血 {full:true, heal:0, amount:50, hp, left, max}；
  //       空瓶 {empty:true, heal:0, amount:50, hp, left:0, max}。满血判定优先于空瓶。
  usePotion(f) {
    const who = f || (this.units && this.units[0]);
    if (!who || who.id || this.phase !== 'fight' || who.hp <= 0) return null;
    if ((who.potionCD || 0) > 0) return null; // 冷却中：不生效、不发事件
    const amount = this.potionHeal || 50;
    const max = who.potionMax;
    who.potionCD = 0.2;
    let data;
    if (who.hp >= who.maxHp) {
      data = { full: true, heal: 0, amount, hp: who.hp, left: who.potions, max };
    } else if (who.potions <= 0) {
      data = { empty: true, heal: 0, amount, hp: who.hp, left: 0, max };
    } else {
      const before = who.hp;
      who.hp = Math.min(who.maxHp, before + amount);
      who.potions--;
      data = { heal: who.hp - before, amount, hp: who.hp, left: who.potions, max };
    }
    this.send('potion', who, null, data);
    return data;
  }
  tap(move) {
    // v18：药水不进输入缓冲——按下即结算（R 键 / 点击 HUD 直接调用 tap('potion') 或 usePotion()）。
    if (move === 'potion') return this.usePotion(this.units && this.units[0]);
    if (this.phase === 'fight')
      this.buffer[move] = move === 'ult' ? 0.48 : move === 'slash' ? 0.19 : move === 'jump' ? 0.14 : 0.13;
  }
  set(f, act, duration = 0) {
    f.age = 0;
    f.act = act;
    f.duration = duration;
    f.move = 0;
    f.attack = null;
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
    if (!f.id) n *= this.diff.energyGain;
    if (f.energy < 100 && f.energy + n >= 100) this.send('charged', f);
    f.energy = Math.min(100, f.energy + n);
  }
  cost(f, n) {
    // 白夜的精力：闪避 / 蓄力 / 格挡都要消耗，耗尽会被破防。
    if (f.id) return true;
    const c = n * this.diff.stamina;
    if (f.stamina < c) return false;
    f.stamina -= c;
    f.staminaDelay = 0.42;
    return true;
  }
  attack(f, key, comboIndex) {
    const a = attacks[key];
    const foe = this.units[1 - f.id];
    // 反击斩 / 处决：自动转身面向对手（完美闪避穿到身后也能「乘胜追击」）
    if (key === 'counter' || key === 'execute') {
      if (foe && Math.abs(foe.x - f.x) > 4) f.face = Math.sign(foe.x - f.x);
    }
    // v16 §B：敌人每次出招（含连招下一招）起手时面向对手；玩家侧不自动改面向。
    // AI 手动绕背的 `blink` 保持既定朝向；瞬移招式（blinkcut / 太刀月影一闪）由下方 blink 分支自行设 face。
    if (f.id && foe && key !== 'blink' && !a.blink && Math.abs(foe.x - f.x) > 4) f.face = Math.sign(foe.x - f.x);
    this.set(f, 'attack', a.end);
    f.attack = key;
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
    if (a.ult) {
      f.energy = 0;
      if (!f.id) {
        f.invul = 0.495;
        this.stats.ults++;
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
    const armor = wasStagger ? false : e.act === 'cast' || (!!attacks[e.attack]?.armor && e.age < attacks[e.attack].wind);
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
    if (!armor || wasStagger) {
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
    this.postureHit(e, damage * 0.55 * (w.stats.posture || 1) * this.postureBonus(p));
    this.stats.comboTime = 0.89;
    this.stats.best = Math.max(this.stats.best, ++this.stats.combo);
    this.gain(p, 8);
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
    return foe.invul <= 0 && this.inReach(f, a, foe);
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
        f.stamina = Math.min(100, f.stamina + 4);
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
          f.stamina = Math.min(100, f.stamina + 6);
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
        f.stamina = Math.min(100, f.stamina + 4);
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
    const a = foe.attack ? attacks[foe.attack] : null;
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
    this.postureHit(e, Math.max(30, (e.postureMax || 160) * 0.16));
    f.posture = Math.max(0, f.posture - 20);
    this.gain(f, 25);
    f.stamina = Math.min(100, f.stamina + 18);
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
    const [p, e] = this.units;
    for (const f of this.units) {
      if (f.glow <= 0) f.ghost = Math.max(f.hp, f.ghost - 49 * dt);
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
      ])
        f[name] = Math.max(0, f[name] - dt);
      if (f.act === 'charge') f.charge = Math.min(1, f.charge + dt / 0.72);
      if (!f.id) {
        // 精力恢复；己方架势自然衰减 14/s（postureDelay 1.6s 后）。
        if (f.staminaDelay <= 0) f.stamina = Math.min(100, f.stamina + 32 * dt);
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
      if (f.duration && f.age >= f.duration && !(f.attack === 'dive' && f.act === 'attack' && f.y > 0))
        this.set(f, 'idle');
      if (f.feint && f.act === 'attack') {
        const a = attacks[f.attack];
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
        const a = attacks[f.attack];
        if (a && f.age < a.wind && !a.blink && Math.abs(foe.x - f.x) > 4) f.face = Math.sign(foe.x - f.x);
      }
      if (['idle', 'run', 'block', 'charge'].includes(f.act) && Math.abs(foe.x - f.x) > 4)
        f.face = Math.sign(foe.x - f.x);
    }
    this.control(p, held);
    if (!this.practice) this.bot(e, p, dt);
    for (const f of this.units) this.move(f, dt);
    this.separate(p, e);
    if (this.hazards.length) tickTrials(this, dt);
    if (this.shots.length) this.tickShots(dt);
    if (p.hp > 0 && e.hp > 0) {
      const pA = p.attack ? attacks[p.attack] : null;
      const eA = e.attack ? attacks[e.attack] : null;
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
        p.stamina = Math.min(100, p.stamina + 16);
        p.staminaDelay = 0;
        this.stats.dodges++;
        this.gain(p, 14);
        // 这一刀已落空：标记命中，避免它继续结算/与追击的反击斩拼刀
        e.hit = true;
        // 完美闪避：慢镜定住这一瞬，并给一个「乘胜追击」窗口（闪避中/结束后按 J = 反击斩）
        p.counterWindow = Math.max(p.counterWindow, 1.0);
        this.plan.delay = Math.max(this.plan.delay, 0.5);
        this.plan.back = 0;
        this.slow = Math.max(this.slow, 0.34);
        this.freeze = Math.max(this.freeze, 0.085);
        this.send('evade', p, e);
      }
      // 拼刀：双方刀锋在 45ms 内几乎同时落下时互相震开，谁都不掉血。
      const closing = (f, a, foe) =>
        !!a &&
        a.melee !== false &&
        !f.hit &&
        f.act === 'attack' &&
        f.age >= a.wind - 0.045 &&
        f.age <= a.wind + a.live &&
        this.inReach(f, a, foe);
      const pHit = closing(p, pA, e);
      const eHit = closing(e, eA, p);
      if (pHit && eHit) this.clash(p, e);
      else {
        for (const f of this.units) {
          if (!p.hp || !e.hp) break;
          const a = attacks[f.attack];
          if (!a || a.melee === false || f.hit || f.age < a.wind || f.age > a.wind + a.live) continue;
          if (!this.reach(f, a, this.units[1 - f.id])) continue;
          f.hit = true;
          this.impact(f, this.units[1 - f.id], a);
        }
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
    const a = active ? attacks[f.attack] : null;
    // 命中取消：命中后可提前接下一招。跳斩（a.jump）不参与命中取消：让它完整收招/落地，
    // 这样按住 J 的下一招是连段下一式而不是空中下劈 dive（jump 250 时落地 0.541s < end 0.60）。
    const cancel = active && a && !a.ult && !a.jump && f.hit && f.age > a.wind + 0.107;
    const slashPressed = b.slash || held.has('slash');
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
      // 被弹开/拼刀后：格挡、闪避、奥义可提前恢复；处于追击窗口时按 J 可尽早反击追击。
      const pursue = f.counterWindow > 0 && slashPressed && f.age >= 0.1;
      if (!pursue && (f.age < 0.145 || !(held.has('block') || b.block || b.dash || (b.ult && f.energy >= 100)))) return;
    }
    if (f.act === 'charge') {
      if (b.dash && !f.dashCD) {
        delete b.dash;
        f.charge = 0;
        this.set(f, 'dash', 0.239);
        f.step = dir || f.face;
        f.invul = 0.195;
        f.dashCD = 0.81;
        this.send('dash', f);
        return;
      }
      if (held.has('charge') || b.charge) {
        delete b.charge;
        return;
      }
      const power = f.charge;
      f.charge = 0;
      if (power >= 0.18) this.attack(f, power >= 0.9 ? 'chargeMax' : 'charge');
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
          this.gain(f, 8);
          // 骗出弹反后对手会陷入短暂的空窗：延长它收招后的停顿，给白夜一个清楚的惩罚窗口。
          if (foe && foe.id) {
            this.plan.delay = Math.max(this.plan.delay, 0.55);
            this.plan.back = 0;
          }
        }
        if (wantBlock) {
          this.set(f, 'block');
          if (!f.parryCD) {
            f.guardWindow = 0.163;
            f.parryCD = 0.44;
          }
        } else {
          if (!this.cost(f, 24)) {
            this.send('tired', f);
            this.set(f, 'idle');
            return;
          }
          const wantDir = dir || f.face;
          this.set(f, 'dash', 0.239);
          f.step = wantDir;
          f.invul = 0.195;
          f.dashCD = 0.81;
          f.dodgeGrace = 0.2;
          this.send('dash', f, null, { dir: wantDir, back: wantDir === -f.face });
        }
        return;
      }
    }
    if (active && !cancel) return;
    if (b.ult) {
      delete b.ult;
      if (f.energy >= 100) {
        this.attack(f, this.pult());
        return;
      }
      this.send('empty', f);
    }
    if (b.dash && !f.dashCD) {
      delete b.dash;
      const foe = this.units[1 - f.id];
      const toward = Math.sign(foe.x - f.x) || f.face;
      // 前 L 迎向「突」：识破（踩刀身）
      if (dir && dir === toward && this.tryPerceive(f, foe)) return;
      if (!this.cost(f, 24)) {
        this.send('tired', f);
        return;
      }
      const wantDir = dir || f.face;
      this.set(f, 'dash', 0.239);
      f.step = wantDir;
      f.invul = 0.195;
      f.dashCD = 0.81;
      f.dodgeGrace = 0.2;
      this.send('dash', f, null, { dir: wantDir, back: wantDir === -f.face });
      return;
    }
    if (active && !(f.chain && slashPressed) && !held.has('block') && !b.block) return;
    if (held.has('block') || b.block) {
      delete b.block;
      if (f.act !== 'block') {
        this.set(f, 'block');
        if (!f.parryCD) {
          f.guardWindow = 0.163;
          f.parryCD = 0.44;
        }
      }
      return;
    }
    if (f.act === 'block' && f.age < 0.18) return;
    // 弹反成功后的短暂窗口：按斩击打出反击斩
    if (f.counterWindow > 0 && slashPressed) {
      delete b.slash;
      f.counterWindow = 0;
      this.attack(f, 'counter');
      return;
    }
    if (b.jump) {
      delete b.jump;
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
      if (!f.y && foe.staggered > 0 && Math.abs(foe.x - f.x) <= 150) {
        this.attack(f, 'execute');
        return;
      }
      if (f.y > 0) {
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
      this.set(f, 'charge');
      this.send('chargeStart', f);
      return;
    }
    const state = dir ? 'run' : 'idle';
    if (f.act !== state) this.set(f, state);
    f.move = dir * (f.y > 0 ? 192 : 174);
  }
  // The recovery budget belongs to the defender; weapon swaps and projectiles share it.
  releasePressure(e) {
    e.flinches=e.hitWindow=e.resolveTime=e.strikes=0;
    e.rally=false;
    this.plan.queue.length=0;
    this.plan.follow=false;
  }
  contactStun(e,seconds,a,ranged=false) {
    if(!e.id || this.practice || !this.encounter || a.ult || a.execute || e.hp<=0) {
      if(e.id) this.releasePressure(e);
      this.set(e,'hurt',seconds); return true;
    }
    if(e.act==='stun' && e.age < e.duration) return false;
    if(e.resolveTime>0 && a!==attacks.counter) return false;
    if(a===attacks.counter) this.releasePressure(e);
    const limit=(this.level<3?4:3)+(this.diffKey==='easy'?1:0)-
      ((this.enrage || this.awake && e.size>=2) && this.diffKey!=='easy'?1:0);
    if(!(e.hitWindow>0))e.flinches=0;
    e.hitWindow=1.15;
    const n=++e.flinches;
    this.plan.queue.length=0;
    this.plan.qi=0;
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
    const prof = level?.ai || classicAI;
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
    if (['hurt', 'stun', 'attack', 'dash', 'recoil', 'cast'].includes(e.act)) return;
    if (e.act === 'block' && e.age < ai.defend) return;
    const dist = Math.abs(p.x - e.x);
    const toward = Math.sign(p.x - e.x) || e.face;
    const rage = tier > 0;
    if (e.rally) {
      e.rally=false; ai.follow=false; ai.back=0; ai.queue.length=0; ai.qi=0;
      e.strikes=0; ai.defend=0; e.face=toward;
      const room = toward>0 ? e.x-WORLD_MIN : WORLD_MAX-e.x;
      if (dist>166 && ai.dodge<=0) {
        this.set(e,'dash',.248);e.step=toward;e.invul=.16;ai.dodge=1.12;
        ai.queue=['lunge'];ai.pattern='A';ai.delay=.28;ai.rest=.35;this.send('dash',e);
      } else if (dist<206 && (level?.size || 1)<1.8 && ai.dodge<=0 && (room<84 || Math.random()<.52)) {
        this.set(e,'dash',.215); e.step=room<84?toward:-toward;
        e.invul=.13; ai.dodge=2.65; ai.delay=.34;this.send('dash',e);
      } else {
        // Firm footing still takes HP and posture damage. The next swing can be parried.
        ai.delay=.1;
        if (dist<200) {
          ai.queue=[this.level===9?'hchop':this.level===14?'slowDiag':this.level===15?'diag':'sweep'];
          ai.pattern='A'; ai.rest=.35;
        }
      }
      return;
    }
    if (level && ai.delay<1.2 && dist>219 && ai.dodge<=0 && this.shots.some(s=>!s.done && (s.x-e.x)*s.dir<0 && Math.abs(s.x-e.x)<128)) {
      this.set(e,'dash',.242); e.step=toward; e.invul=.16;
      ai.dodge=1.85; ai.delay=.29; ai.back=0; ai.queue=['lunge'];ai.pattern='A';ai.qi=0;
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
    // 2) 试炼（法阵/弹幕）
    if (!e.resolveTime && level?.casts?.length && ai.special <= 0 && !this.hazards.length) {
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
      ai.delay = attacks.rise.end + 0.3 + Math.random() * 0.2;
      ai.urge = 0;
      return;
    }
    // 6) 抓破绽：玩家收招/蓄力/硬直时立刻惩罚
    if (ai.delay > 0.06 && ai.delay <= 1.2 && dist < 190) {
      const pA = p.attack ? attacks[p.attack] : null;
      if ((p.act === 'attack' && pA && p.age > pA.wind + pA.live + 0.01) || p.act === 'recoil' || p.act === 'charge')
        ai.delay = 0.06;
    }
    // 7) 玩家龟缩格挡 → 破防斩或擒拿
    if (m.hold > .26 && m.read <= 0 && dist < 140 && ai.delay <= 0.35) {
      m.read=.48;
      if ((prof.grab || 0) > 0 && ai.grabCd <= 0 && Math.random() < prof.grab * aiMul) {
        ai.grabCd = 2.4;
        this.attack(e, 'grab');
        ai.delay = attacks.grab.end + 0.28;
        ai.urge = 0;
        return;
      }
      if ((prof.breaker || 0) > 0 && Math.random() < prof.breaker * aiMul) {
        this.attack(e, 'breaker');
        ai.delay = attacks.breaker.end + 0.3;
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
    if ((prof.blink || 0) > 0 && ai.blinkCd <= 0 && ai.delay <= 0.2 && dist > 176 && m.blinkTest<=0 && this.tryBlink(m,prof.blink*aiMul)) {
      const nx = clamp(p.x + toward * 84, 60, WORLD_MAX - 60);
      e.x = nx;
      e.face = -toward;
      ai.blinkCd = 4.2;
      ai.urge = 0;
      this.send('blink', e);
      this.attack(e, 'blink');
      ai.delay = attacks.blink.end + 0.28;
      return;
    }
    // 10) 选招：满剑气放奥义，否则按连招队列出招（队列为空时 pickCombo 并记录节奏型 / 拍长 / 休整）
    // Reassess one telegraphed link when a dodge puts the player outside the old route.
    if (!full && ai.queue.length && ai.qi>0 && !ai.redirect && ai.delay<=.12 && this.level>=3) {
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
    const a = attacks[key];
    const range = a.reach * (WEAPONS[level?.weapon]?.enemy?.reach || 1) + a.step * 0.52 - 12;
    if (dist < range && ai.delay <= 0) {
      if (!full) ai.queue.shift();
      // v14：虚招只允许「连段第一招」且非快刀（lead 反馈：快刀 wind .12–.16，虚招在 wind×0.72≈.09s 就收刀，
      // 几乎看不见还把节奏拍子打乱、拆散五连/七连）。快刀一律真出；慢刀/普通招的第一招仍可虚招骗弹反。
      if (
        !full &&
        (prof.feint || 0) > 0 &&
        !a.ult &&
        !a.fast && (this.level<5 || !!a.slow) &&
        ai.qi === 0 &&
        Math.random() < prof.feint * (1 + tier * 0.15) * aiMul
      ) {
        this.attack(e, key);
        e.feint = true;
        // 虚招也占掉一个连段位置：保持 ai.qi 与 pattern 对齐（下一招之后的 gap 仍取正确下标）。
        if (ai.queue.length) ai.qi++;
        ai.delay = 0.16 + Math.random() * 0.14;
        ai.urge = 0;
        return;
      }
      this.attack(e, key);
      ai.count++;
      ai.urge = 0;
      if (full || !ai.queue.length) {
        // 连招结束 / 奥义后：休整 a.end + rest + 随机 0~0.24s（tier 高时按 tempo 略减）。
        const rest = ai.rest ?? prof.rest ?? 0.3;
        ai.delay = a.end + (rest + Math.random() * 0.24) * tempo;
        if (!full && ai.count % 3 === 2) ai.back = ai.delay + 0.08;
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
  move(f, dt) {
    let shift = f.move * dt;
    if (f.act === 'attack') {
      const a = attacks[f.attack],
        t = f.age - a.wind;
      // 起手刀声只响一次：原先用 t ∈ [0, dt) 判定，顿帧后浮点误差会让同一刀触发两次 swing。
      if (!f.swung && t >= 0) {
        f.swung = true;
        this.send('swing', f);
      }
      const ease = (x) => 1 - (1 - clamp(0.39 + x / (a.live + 0.056), 0, 1)) ** 2;
      shift += (ease(t) - ease(t - dt)) * a.step * f.face;
    } else if (f.act === 'dash') {
      shift += f.step * dt * (838 - (477 * f.age) / f.duration);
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
      f.y += f.vy * dt;
      f.vy -= 924 * dt;
      if (f.y <= 0) {
        f.y = f.vy = 0;
        f.jumps = 0;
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
  clash(a, b) {
    const dir = Math.sign(b.x - a.x) || a.face;
    // 拼刀：双方被震开 → 拉长成一个「互相试探」的节拍 → 进入追击窗口（按 J = 反击斩），先出刀者占优
    this.set(a, 'recoil', 0.62);
    this.set(b, 'recoil', 0.62);
    a.vx = -dir * 200;
    b.vx = dir * 200;
    a.chain = b.chain = 0;
    a.charge = b.charge = 0;
    if (!a.id) a.counterWindow = Math.max(a.counterWindow, 1.1);
    if (!b.id) b.counterWindow = Math.max(b.counterWindow, 1.1);
    this.plan.follow = Math.random() < 0.55;
    this.plan.delay = Math.max(this.plan.delay, 0.55);
    this.plan.back = 0;
    this.stats.clashes++;
    this.freeze = 0.16;
    this.slow = Math.max(this.slow, 0.36);
    this.send('clash', a, b);
  }
  impact(f, t, a) {
    const dir = Math.sign(t.x - f.x) || f.face;
    const execute = !!a.execute;
    // v14：当前招键 / 白夜武器（仅玩家侧有被动）/ 命中前是否破势（用于破势 1.5× 与被动判定）。
    const key = f.attack;
    const pw = f.id ? null : WEAPONS[f.weapon] || this.pweapon();
    const wasStagger = t.staggered > 0;
    if (t.act === 'block' && t.face === -dir) {
      const perfect = t.guardWindow > 0 && !a.unparryable;
      if (perfect) {
        // 被敌人弹反时只硬直 0.30 秒（原先 0.86 秒完全无法应对）：对手的「反」追击约 0.34 秒后落下，
        // 白夜可以按 K 弹反这一刀（再按 J 反打）或按 L 用无敌帧闪开；0.30 秒 + 0.13 秒输入缓冲足够反应。
        if (f.id) this.releasePressure(f);
        this.set(f, 'stun', t.id ? 0.3 : 0.86);
        f.vx = -dir * 218;
        f.chain = 0;
        f.charge = 0;
        f.feint = false;
        this.set(t, 'idle');
        t.invul = 0.15;
        t.parryCD = 0;
        this.gain(t, 32);
        if (!t.id) {
          this.stats.parries++;
          t.counterWindow = 0.9;
          t.stamina = Math.min(100, t.stamina + 8);
          t.staminaDelay = 0;
          // v14：完美弹反 → 敌方架势明显增长（max(26, 上限×8.5%)），并回复己方约半条架势。
          this.postureHit(f, Math.max(26, (f.postureMax || 160) * 0.085));
          t.posture = Math.max(0, t.posture - (t.postureMax || 100) * 0.55);
        } else {
          // 敌人弹反成功 → 下一手直接反击
          this.plan.follow = true;
          this.plan.defend = 0;
          this.plan.back = 0;
        }
        if (f.id) this.plan.back = 0;
        this.slow = Math.max(this.slow, 0.18);
        this.freeze = 0.113;
        this.send('parry', t, f);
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
          this.gain(t, 6);
          this.gain(f, 4);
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
            this.gain(t, 6);
            this.gain(f, 4);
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
        this.gain(t, 6);
        this.gain(f, 4);
        this.freeze = 0.047;
        this.send('guard', t, f, { armor: a.armor });
        return;
      }
      // 不可格挡（擒拿 / 奥义）：格挡无效，直接吃下
    }
    const armor = t.act === 'cast' || (attacks[t.attack]?.armor && t.age < attacks[t.attack].wind);
    const staggerMul = wasStagger && !execute ? 1.5 : 1;
    const power = this.dmgPower(f);
    const w = this.pweapon();
    const wDmg = f.id ? 1 : w.stats.dmg || 1;
    const pushMul = f.id ? 1 : w.stats.push || 1;
    const postureMul = f.id ? 1 : w.stats.posture || 1;
    // v14：先算基础 damage（护甲 / 破势 / 武器 dmg / dmgPower），再乘被动伤害倍率 + 固定加伤（鸦羽末段 +6）。
    const base = armor && !a.ult ? Math.ceil(a.damage * 0.36 * wDmg) : Math.round(a.damage * power * staggerMul);
    const ctx = this.passiveCtx(f, t, key, pw, { staggered: wasStagger, execute });
    let damage = base;
    if (!f.id) {
      this.passivePrepare(f, t, a, ctx, pw);
      damage = Math.max(1, Math.round(base * this.passiveMul(f, t, a, ctx, pw)) + this.passiveFlat(f, a, ctx, pw));
    }
    t.hp = Math.max(0, t.hp - damage);
    if (execute && t.id) {
      t.staggered = 0;
      t.posture = 0;
    }
    if (!armor || a.ult) {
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
    if (!a.ult) this.gain(f, f.id ? 14 : 8);
    this.gain(t, damage * 0.79);
    if (!f.id) {
      this.stats.comboTime = 0.89;
      this.stats.best = Math.max(this.stats.best, ++this.stats.combo);
      if (f.attack === 'counter') this.stats.counters++;
      if (f.attack === 'execute') this.stats.executions++;
    } else this.stats.combo = 0;
    // v14：普攻架势收益降到 0.55×（原 0.85×），统一走 postureHit（乘难度 postureEnemy）；处决不加架势。
    if (t.id && !execute) this.postureHit(t, damage * 0.55 * postureMul * this.postureBonus(f));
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
