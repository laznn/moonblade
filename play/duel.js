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
  moon: {
    wind: 0.247,
    live: 0.205,
    end: 0.73,
    reach: 201,
    step: 141,
    damage: 22,
    push: 415,
    stun: 0.56,
    pose: 4,
    ult: true,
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
});
class Duel {
  constructor(signal, level = -1, difficulty = 'normal') {
    this.send = signal;
    this.diffKey = DIFFICULTIES[difficulty] ? difficulty : 'normal';
    this.diff = DIFFICULTIES[this.diffKey];
    this.practice = false;
    this.weaponId = 'katana';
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
    return w;
  }
  // 对手的武器：关卡配置；经典对决 = 赤鬼的鬼丸；训练木桩不改刀。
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
  tap(move) {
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
    // 反击斩 / 处决：自动转身面向对手（完美闪避穿到身后也能「乘胜追击」）
    if (key === 'counter' || key === 'execute') {
      const foe = this.units[1 - f.id];
      if (foe && Math.abs(foe.x - f.x) > 4) f.face = Math.sign(foe.x - f.x);
    }
    this.set(f, 'attack', a.end);
    f.attack = key;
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
    // 格挡中的敌人可以挡下箭矢/剑气（只掉一点血）
    if (!wasStagger && e.act === 'block' && e.face === -s.dir) {
      e.hp = Math.max(1, e.hp - 2);
      e.vx = s.dir * 90;
      this.gainPosture(e, 6 * this.diff.postureEnemy);
      this.freeze = Math.max(this.freeze, 0.03);
      this.send('guard', e, p, { armor: false });
      return;
    }
    const armor = wasStagger ? false : e.act === 'cast' || (!!attacks[e.attack]?.armor && e.age < attacks[e.attack].wind);
    const damage = Math.max(1, Math.round(s.damage * (w.stats.dmg || 1) * (armor ? 0.6 : 1)));
    e.hp = Math.max(0, e.hp - damage);
    e.glow = 0.108;
    if (!armor || wasStagger) {
      if (wasStagger) {
        e.vx = s.dir * s.push * 0.4;
      } else {
        this.set(e, 'hurt', s.stun);
        e.vx = s.dir * s.push;
        e.chain = 0;
        e.charge = 0;
        e.counterWindow = 0;
        e.feint = false;
        this.plan.back = 0;
        this.plan.follow = false;
      }
    } else {
      e.vx = s.dir * s.push * 0.3;
    }
    p.strikes = 0;
    e.strikes++;
    this.gainPosture(e, damage * 0.85 * this.diff.postureEnemy * (w.stats.posture || 1));
    this.stats.comboTime = 0.89;
    this.stats.best = Math.max(this.stats.best, ++this.stats.combo);
    this.gain(p, 8);
    this.freeze = Math.max(this.freeze, s.big ? 0.075 : 0.055);
    if (w.trait === 'frost' || w.chill) e.chill = Math.max(e.chill || 0, 1.2);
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
  // 敌人架势：被打、被弹反、被识破、被破防都会累积；满 100 即「破势」。
  gainPosture(e, n) {
    if (!e.id || e.hp <= 0) return;
    if (e.staggered > 0) return;
    e.posture = Math.min(100, e.posture + n);
    e.postureDelay = 1.6;
    if (e.posture >= 100) this.staggerBreak(e);
  }
  staggerBreak(e) {
    e.posture = 0;
    e.postureDelay = 0;
    e.staggered = 1.8;
    e.feint = false;
    e.chain = 0;
    e.vx = 0;
    e.charge = 0;
    this.set(e, 'stun', 1.8);
    this.plan.follow = false;
    this.plan.queue = [];
    this.plan.back = 0;
    this.plan.delay = Math.max(this.plan.delay, 2.4);
    this.plan.special = Math.max(this.plan.special, 1.0);
    this.stats.staggers++;
    this.slow = Math.max(this.slow, 0.24);
    this.freeze = 0.1;
    this.send('stagger', e, this.units[0]);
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
    f.x = clamp(e.x - toward * 78, 46, 722);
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
    this.gainPosture(e, 54 * this.diff.postureEnemy);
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
      ])
        f[name] = Math.max(0, f[name] - dt);
      if (f.act === 'charge') f.charge = Math.min(1, f.charge + dt / 0.72);
      if (!f.id) {
        // 精力恢复；敌人则缓慢回落架势
        if (f.staminaDelay <= 0) f.stamina = Math.min(100, f.stamina + 32 * dt);
      } else if (f.postureDelay <= 0) {
        f.posture = Math.max(0, f.posture - 13 * dt);
      }
      f.age += dt;
    }
    if (this.phase === 'finish') {
      for (const f of this.units) this.move(f, dt);
      if (this.elapsed > 1.85) {
        if (this.wins.includes(this.encounter ? 1 : 2)) {
          this.phase = 'over';
          this.send('over');
        } else {
          if (this.winner !== -1) this.round++;
          this.spawn('intro');
          this.send('round');
        }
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
    const cancel = active && a && !a.ult && f.hit && f.age > a.wind + 0.107;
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
  pickCombo(p, prof) {
    const pool = prof.combos || [];
    // 玩家龟缩格挡时，优先用破防/擒拿开场。
    if (p.act === 'block' && Math.random() < 0.45) {
      const breakers = pool.filter((c) => ['breaker', 'grab', 'heavy'].includes(c[0]));
      if (breakers.length) return breakers[Math.floor(Math.random() * breakers.length)].slice();
    }
    if (!pool.length) return ['sweep'];
    return pool[Math.floor(Math.random() * pool.length)].slice();
  }
  bot(e, p, dt) {
    const ai = this.plan;
    const level = this.encounter;
    const prof = level?.ai || classicAI;
    const tier = this.enrage ? 2 : this.awake ? 1 : 0;
    const aiMul = this.diff.ai;
    // 被冰刃冻缓：出招/施法/闪避的节奏变慢（走位也慢）
    const chill = e.chill > 0 ? 0.45 : 1;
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
    // 1) 格挡/弹反成功后的反击
    if (ai.follow) {
      ai.follow = false;
      this.attack(e, 'riposte');
      ai.urge = 0;
      ai.delay = 1.14;
      return;
    }
    // 2) 试炼（法阵/弹幕）
    if (level?.casts?.length && ai.special <= 0 && !this.hazards.length) {
      castTrial(this, e, p);
      return;
    }
    // 3) 连续受击后架起防御（原有节奏规则）
    if (
      e.strikes >= (level ? level.guard - Number(rage) : this.round > 1 || e.hp <= 40 ? 2 : 3) &&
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
    if (ai.delay <= 0.55) {
      const pA = p.attack ? attacks[p.attack] : null;
      const pReach = pA ? pA.reach * (this.pstats().reach || 1) : 0;
      const threat =
        pA && pA.melee !== false && p.act === 'attack' && p.age < pA.wind + pA.live + 0.06 && dist < pReach + pA.step + 46;
      if (threat) {
        const boost = (1 + tier * 0.18) * aiMul;
        const roll = Math.random();
        const parry = prof.parry || 0;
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
    if (p.y > 45 && dist < 140 && ai.delay <= 0.12 && (prof.antiAir || 0) > 0 && Math.random() < prof.antiAir * aiMul) {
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
    if (p.act === 'block' && dist < 140 && ai.delay <= 0.35) {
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
    if ((prof.blink || 0) > 0 && ai.blinkCd <= 0 && ai.delay <= 0.2 && dist > 145 && Math.random() < prof.blink * aiMul) {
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
    // 10) 选招：满剑气放奥义，否则按连招队列出招
    let key;
    if (full) key = level?.ult || 'inferno';
    else {
      if (!ai.queue.length) ai.queue = this.pickCombo(p, prof);
      key = ai.queue[0];
    }
    const a = attacks[key];
    const range = a.reach * (WEAPONS[level?.weapon]?.enemy?.reach || 1) + a.step * 0.52 - 12;
    if (dist < range && ai.delay <= 0) {
      if (!full) ai.queue.shift();
      if (!full && (prof.feint || 0) > 0 && !a.ult && Math.random() < prof.feint * (1 + tier * 0.15) * aiMul) {
        this.attack(e, key);
        e.feint = true;
        ai.delay = 0.16 + Math.random() * 0.14;
        ai.urge = 0;
        return;
      }
      this.attack(e, key);
      ai.count++;
      ai.urge = 0;
      if (full || !ai.queue.length) {
        ai.delay = a.end + (tier ? 0.16 : 0.3) + Math.random() * 0.32;
        if (!full && ai.count % 3 === 2) ai.back = ai.delay + 0.08;
      } else {
        // 连段：上一招收招后紧接着下一招
        ai.delay = a.end + 0.04 + Math.random() * 0.12;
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
    const d = e.x - p.x;
    if (Math.abs(d) >= 66 || Math.abs(e.y - p.y) > 86 || p.act === 'dash') return;
    const push = (66 - Math.abs(d)) * (Math.sign(d) || p.face);
    const weight = p.act === 'run' && e.act !== 'run' ? 0.8 : e.act === 'run' && p.act !== 'run' ? 0.2 : 0.5;
    p.x = clamp(p.x - push * weight, WORLD_MIN, WORLD_MAX);
    e.x = clamp(p.x + 66 * (Math.sign(d) || p.face), WORLD_MIN, WORLD_MAX);
    p.x = e.x - 66 * (Math.sign(d) || p.face);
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
    if (t.act === 'block' && t.face === -dir) {
      const perfect = t.guardWindow > 0 && !a.unparryable;
      if (perfect) {
        // 被敌人弹反时只硬直 0.30 秒（原先 0.86 秒完全无法应对）：对手的「反」追击约 0.34 秒后落下，
        // 白夜可以按 K 弹反这一刀（再按 J 反打）或按 L 用无敌帧闪开；0.30 秒 + 0.13 秒输入缓冲足够反应。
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
          this.gainPosture(f, 32 * this.diff.postureEnemy);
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
          // 破防：普通格挡挡不住，会被震开并受重创
          const dmg = Math.max(1, Math.ceil(a.damage * 0.45 * this.dmgPower(f)));
          t.hp = Math.max(1, t.hp - dmg);
          t.vx = dir * 235;
          t.chain = 0;
          t.charge = 0;
          this.set(t, 'stun', 0.66);
          t.glow = 0.108;
          this.gain(t, 6);
          this.gain(f, 4);
          if (!f.id) this.stats.guardbreaks++;
          if (t.id) {
            this.plan.follow = false;
            this.plan.back = 0;
            this.plan.delay = 0.9;
            this.gainPosture(t, 40 * this.diff.postureEnemy);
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
            this.slow = Math.max(this.slow, 0.14);
            this.freeze = 0.08;
            this.send('guardbreak', t, f, { damage: dmg, exhaust: true });
            return;
          }
        }
        t.vx = dir * (a.armor ? 275 : 148);
        t.hp = Math.max(1, t.hp - (a.armor ? 6 : 1));
        if (a.armor) this.set(t, 'recoil', 0.31);
        if (t.id) {
          this.plan.follow = true;
          this.plan.defend = 0;
          this.plan.back = 0;
          this.set(f, 'recoil', 0.48);
          f.chain = 0;
          f.feint = false;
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
    const staggerMul = t.staggered > 0 && !execute ? 1.5 : 1;
    const power = this.dmgPower(f);
    const w = this.pweapon();
    const wDmg = f.id ? 1 : w.stats.dmg || 1;
    const pushMul = f.id ? 1 : w.stats.push || 1;
    const postureMul = f.id ? 1 : w.stats.posture || 1;
    const damage =
      armor && !a.ult ? Math.ceil(a.damage * 0.36 * wDmg) : Math.round(a.damage * power * staggerMul);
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
        this.set(t, 'hurt', a.stun);
        t.vx = dir * a.push * pushMul;
        t.chain = 0;
        t.charge = 0;
        t.counterWindow = 0;
        t.feint = false;
        if (a.ult) {
          t.vy = 175;
          t.y = Math.max(t.y, 1);
        }
        if (a.launch) {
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
      if (a.pull && t.hp > 0) t.vx = -dir * 240;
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
    if (t.id) this.gainPosture(t, (execute ? 0 : damage * 0.85 * postureMul) * this.diff.postureEnemy);
    this.freeze = a.ult ? 0.135 : execute ? 0.15 : a.damage > 10 ? 0.072 : 0.047;
    if (a.ult || f.attack === 'counter' || execute) this.slow = Math.max(this.slow, execute ? 0.3 : 0.2);
    // —— 武器特性（白夜）——
    if (!f.id && t.id && t.hp > 0) {
      if (w.trait === 'frost' || w.chill) t.chill = Math.max(t.chill || 0, 1.2);
      if (w.trait === 'sun' && !a.ult) this.gain(f, 6);
      if (w.trait === 'lightning') {
        this.zapCount = (this.zapCount || 0) + 1;
        if (this.zapCount % 3 === 0) {
          const zap = Math.max(2, Math.round(6 * (w.stats.dmg || 1)));
          t.hp = Math.max(0, t.hp - zap);
          this.gainPosture(t, 12 * postureMul * this.diff.postureEnemy);
          t.glow = 0.108;
          this.freeze = Math.max(this.freeze, 0.07);
          this.send('zap', t, f, { damage: zap });
        }
      }
    }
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
