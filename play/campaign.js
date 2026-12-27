'use strict';

// Encounter order also defines persistent progression. The classic duel uses -1.
// Every level ships its own AI profile: later stages parry, dodge, feint, blink,
// chain longer strings and mix in guard-breaking and unblockable moves.
const route = [
  {
    place: '枫月台',
    name: '赤鬼',
    unit: 'oni',
    hp: 80,
    hue: '#ff7654',
    speed: 80,
    power: 0.75,
    guard: 5,
    skill: '赤焰劫',
    ult: 'inferno',
    casts: [],
    tip: '按住 J 打出五连斩；刀落前按 K 弹反，弹反后按 J 打出反击斩。',
    ai: {
      parry: 0.05,
      dodge: 0.05,
      block: 0.2,
      feint: 0.05,
      antiAir: 0.1,
      grab: 0.07,
      breaker: 0.08,
      blink: 0,
      combos: [
        ['sweep'],
        ['stab'],
        ['heavy'],
        ['sweep', 'stab'],
        ['stab', 'sweep'],
        ['breaker'],
        ['lunge'],
      ],
    },
  },
  {
    place: '幽篁谷',
    name: '影鸦',
    unit: 'raven',
    hp: 95,
    hue: '#53ffba',
    speed: 122,
    power: 0.84,
    guard: 4,
    skill: '千羽斩',
    ult: 'tempest',
    casts: ['wind', 'blade'],
    cooldown: 4.3,
    tip: '风刃与飞羽刃贴地而来：跳过、弹反或闪避。',
    ai: {
      parry: 0.16,
      dodge: 0.14,
      block: 0.28,
      feint: 0.16,
      antiAir: 0.24,
      grab: 0.12,
      breaker: 0.14,
      blink: 0,
      combos: [
        ['stab', 'sweep'],
        ['lunge', 'stab'],
        ['sweep', 'heavy'],
        ['stab', 'stab', 'sweep'],
        ['heavy'],
        ['grab'],
        ['rise', 'stab'],
      ],
    },
  },
  {
    place: '雪见神社',
    name: '霜牙',
    unit: 'fox',
    hp: 140,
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
    ai: {
      parry: 0.22,
      dodge: 0.2,
      block: 0.34,
      feint: 0.22,
      antiAir: 0.34,
      grab: 0.18,
      breaker: 0.2,
      blink: 0,
      combos: [
        ['sweep', 'heavy'],
        ['stab', 'sweep', 'heavy'],
        ['rise', 'sweep'],
        ['grab', 'stab'],
        ['breaker', 'stab'],
        ['stab', 'stab', 'sweep'],
      ],
    },
  },
  {
    place: '惊雷渡',
    name: '雷鸦',
    unit: 'raven',
    hp: 125,
    hue: '#cf9aff',
    speed: 140,
    power: 0.95,
    guard: 3,
    skill: '奔雷斩',
    ult: 'tempest',
    casts: ['bolt', 'wind', 'blade'],
    cooldown: 3.8,
    tip: '雷光锁定的落雷无法格挡，及时横移；小心瞬步绕背与擒拿。',
    ai: {
      parry: 0.28,
      dodge: 0.26,
      block: 0.4,
      feint: 0.3,
      antiAir: 0.44,
      grab: 0.26,
      breaker: 0.28,
      blink: 0.34,
      combos: [
        ['stab', 'sweep', 'heavy'],
        ['lunge', 'stab', 'sweep'],
        ['rise', 'stab', 'sweep'],
        ['grab', 'stab'],
        ['heavy', 'stab'],
        ['breaker', 'sweep'],
      ],
    },
  },
  {
    place: '焚城关',
    name: '狱鬼',
    unit: 'oni',
    hp: 150,
    hue: '#ff9248',
    speed: 108,
    power: 1,
    guard: 3,
    skill: '焚天劫',
    ult: 'inferno',
    casts: ['fire', 'lava'],
    cooldown: 3.7,
    tip: '双焰浪会连续袭来两次；熔岩会依次喷发。霸体重斩要先闪再打。',
    ai: {
      parry: 0.3,
      dodge: 0.28,
      block: 0.42,
      feint: 0.34,
      antiAir: 0.4,
      grab: 0.28,
      breaker: 0.36,
      blink: 0,
      combos: [
        ['heavy', 'sweep'],
        ['lunge', 'heavy'],
        ['sweep', 'stab', 'heavy'],
        ['grab', 'heavy'],
        ['breaker', 'sweep', 'stab'],
        ['stab', 'stab', 'sweep', 'heavy'],
        ['rise', 'stab'],
      ],
    },
  },
  {
    place: '蚀日天宫',
    name: '蚀日天君',
    unit: 'emperor',
    hp: 190,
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
    ai: {
      parry: 0.34,
      dodge: 0.3,
      block: 0.44,
      feint: 0.36,
      antiAir: 0.44,
      grab: 0.3,
      breaker: 0.38,
      blink: 0.36,
      combos: [
        ['stab', 'heavy', 'sweep'],
        ['lunge', 'stab', 'sweep'],
        ['rise', 'stab', 'heavy'],
        ['grab', 'stab', 'sweep'],
        ['breaker', 'heavy'],
        ['sweep', 'stab', 'sweep', 'heavy'],
        ['lunge', 'lunge', 'stab'],
      ],
    },
  },
  {
    place: '无间渊',
    name: '夜叉',
    unit: 'fox',
    hp: 220,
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
    ai: {
      parry: 0.38,
      dodge: 0.36,
      block: 0.48,
      feint: 0.4,
      antiAir: 0.5,
      grab: 0.34,
      breaker: 0.42,
      blink: 0.4,
      combos: [
        ['stab', 'sweep', 'heavy', 'stab'],
        ['lunge', 'stab', 'sweep', 'heavy'],
        ['rise', 'stab', 'stab', 'sweep'],
        ['grab', 'heavy', 'sweep'],
        ['breaker', 'stab', 'heavy'],
        ['sweep', 'stab', 'sweep', 'heavy'],
        ['lunge', 'stab', 'sweep'],
        ['grab', 'stab'],
      ],
    },
  },
  {
    place: '太虚之巅',
    name: '蚀日·真',
    unit: 'emperor',
    hp: 262,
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
    ai: {
      parry: 0.42,
      dodge: 0.4,
      block: 0.5,
      feint: 0.44,
      antiAir: 0.54,
      grab: 0.38,
      breaker: 0.46,
      blink: 0.46,
      combos: [
        ['stab', 'sweep', 'heavy', 'stab'],
        ['lunge', 'stab', 'sweep', 'heavy'],
        ['rise', 'stab', 'sweep', 'heavy'],
        ['grab', 'heavy', 'sweep'],
        ['breaker', 'stab', 'heavy', 'sweep'],
        ['sweep', 'stab', 'sweep', 'heavy', 'stab'],
        ['lunge', 'lunge', 'heavy'],
        ['grab', 'stab', 'sweep', 'heavy'],
      ],
    },
  },
];

// 难度档位：入口页可切换；普通 = 原始数值（测试基准）。
const DIFFICULTIES = {
  easy: {
    key: 'easy',
    label: '简单',
    hint: '轻松体验：敌人更慢更脆，弹反窗口更宽，精力更耐用。',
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
    label: '普通',
    hint: '标准手感：敌人按原本强度行动。',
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
    label: '困难',
    hint: '敌人更凶：连段更长、更会读招，伤害更高。',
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
    label: '魂',
    hint: '魂系体验：读招、弹反、识破与架势缺一不可，失误代价极高。',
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
    label: '修罗',
    hint: '极致难度：敌人更快更狠，一个失误就可能被连死。',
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
const DEFAULT_SETTINGS = { difficulty: 'soul', render: 'pixel', mode: 'campaign' };
function readSettings(storage) {
  const state = { ...DEFAULT_SETTINGS };
  try {
    const saved = JSON.parse(storage.getItem(SETTINGS_KEY));
    if (saved && DIFFICULTIES[saved.difficulty]) state.difficulty = saved.difficulty;
    if (saved && (saved.render === 'pixel' || saved.render === '3d')) state.render = saved.render;
    if (saved && ['campaign', 'training', 'classic'].includes(saved.mode)) state.mode = saved.mode;
  } catch {}
  return state;
}
function saveSettings(storage, state) {
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(state));
  } catch {}
}
// 顿帧（hit-stop）：命中/弹反/破防瞬间冻结动作的时长（秒）。由 game.js 的主循环执行，
// 让每一刀都有清楚的「停—爆—收」节奏；数值越大越重。Node 逻辑测试不经过主循环，故不受影响。
function hitStopFor(name, data) {
  if (name === 'hit') {
    const d = data || {};
    if (d.execute) return 0.24;
    if (d.ult) return 0.2;
    if (d.key === 'counter') return 0.16;
    if (d.key === 'chargeMax') return 0.16;
    if (d.key === 'cleave' || d.key === 'breaker') return 0.13;
    if (d.key === 'charge' || d.key === 'chop' || d.key === 'dive' || d.key === 'heavy') return 0.12;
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
    case 'clash':
      return 0.13;
    case 'slam':
      return 0.13;
    case 'eruption':
      return 0.09;
    case 'super':
      return 0.12;
    case 'guard':
      return 0.06;
    case 'evade':
      return 0.055;
    case 'blink':
      return 0.06;
    case 'awaken':
      return 0.34;
    default:
      return 0;
  }
}

// The classic duel runs on the same judgment code without trials or phases.
const classicAI = {
  parry: 0.14,
  dodge: 0.12,
  block: 0.3,
  feint: 0.16,
  antiAir: 0.3,
  grab: 0.16,
  breaker: 0.2,
  blink: 0,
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
  const aim = clamp(p.x, 46, 722);
  const targets = spell.spread
    ? [aim - spell.spread, aim, aim + spell.spread].filter((x) => x > 0 && x < 768)
    : [aim];
  const dir = Math.sign(p.x - e.x) || e.face;
  const tone = kind === 'wind' || kind === 'blade' ? '#50ffad' : level.hue;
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
        d.set(enemy, 'stun', 0.94);
        d.set(player, 'idle');
        player.parryCD = 0;
        player.invul = 0.19;
        player.counterWindow = 0.9;
        d.stats.parries++;
        d.gain(player, 32);
        d.slow = Math.max(d.slow, 0.16);
        d.freeze = 0.098;
        d.send('parry', player, enemy);
        return;
      }
      if (!h.unblockable) {
        d.gain(player, 7);
        player.hp = Math.max(1, player.hp - 2);
        d.send('guard', player, enemy);
        continue;
      }
    }
    d.set(player, 'hurt', 0.24);
    const dmg = Math.round(h.damage * (d.diff ? d.diff.power : 1));
    player.hp = Math.max(0, player.hp - dmg);
    player.chain = 0;
    player.charge = 0;
    player.counterWindow = 0;
    player.glow = 0.12;
    player.invul = 0.31;
    player.vx = h.dir * 128;
    d.stats.combo = 0;
    d.gain(player, 11);
    d.send('hit', player, enemy, { damage: dmg, hazard: true });
    d.freeze = 0.062;
  }
  d.hazards = d.hazards.filter((h) =>
    h.speed ? !h.spent && h.x >= -30 && h.x <= 798 : h.age < h.wait + 0.4,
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
  };
}
function awakenBoss(d) {
  const [p, e] = d.units;
  d.awake = true;
  d.phase = 'awaken';
  d.elapsed = 0;
  d.hazards = [];
  d.buffer = {};
  d.stats.combo = 0;
  for (const f of d.units) {
    d.set(f, f.id ? 'cast' : 'block');
    f.y = f.vx = f.vy = f.invul = f.strikes = f.chain = f.glow = 0;
    f.charge = 0;
    f.counterWindow = 0;
    f.feint = false;
    f.jumps = 0;
  }
  const side = Math.sign(e.x - p.x) || 1;
  const mid = clamp((e.x + p.x) / 2, 200, 568);
  e.x = mid + side * 149;
  p.x = mid - side * 149;
  e.face = -side;
  p.face = side;
  resetPlan(d, 0.36);
  d.send('awaken', e);
}
function enrageBoss(d) {
  const [p, e] = d.units;
  d.enrage = true;
  d.phase = 'awaken';
  d.elapsed = 0;
  d.hazards = [];
  d.buffer = {};
  d.stats.combo = 0;
  for (const f of d.units) {
    d.set(f, f.id ? 'cast' : 'block');
    f.y = f.vx = f.vy = f.invul = f.strikes = f.chain = f.glow = 0;
    f.charge = 0;
    f.counterWindow = 0;
    f.feint = false;
    f.jumps = 0;
  }
  const side = Math.sign(e.x - p.x) || 1;
  const mid = clamp((e.x + p.x) / 2, 200, 568);
  e.x = mid + side * 149;
  p.x = mid - side * 149;
  e.face = -side;
  p.face = side;
  resetPlan(d, 0.3);
  d.send('awaken', e, null, { final: true });
}
function readJourney(storage) {
  const state = { cleared: 0, selected: 0 };
  try {
    const saved = JSON.parse(storage.getItem('blade-route-v1'));
    if (Number.isInteger(saved?.cleared)) state.cleared = clamp(saved.cleared, 0, route.length);
    const last = Math.min(route.length - 1, state.cleared);
    state.selected = Number.isInteger(saved?.selected) ? clamp(saved.selected, 0, last) : last;
  } catch {}
  return state;
}
function saveJourney(state, level, won) {
  if (level < 0) return;
  if (won) state.cleared = Math.max(state.cleared, level + 1);
  state.selected = Math.min(level + Number(won), route.length - 1);
  try {
    localStorage.setItem('blade-route-v1', JSON.stringify(state));
  } catch {}
}
