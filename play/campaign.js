'use strict';

// Encounter order also defines persistent progression. The classic duel uses -1.
const route = [
  {
    place: '枫月台',
    name: '赤鬼',
    unit: 'oni',
    hp: 76,
    hue: '#ff7654',
    speed: 80,
    power: 0.75,
    guard: 5,
    moves: ['sweep', 'stab', 'heavy'],
    skill: '赤焰劫',
    tip: '按住斩击发动三连斩，刀落前格挡可弹反。',
  },
  {
    place: '幽篁谷',
    name: '影鸦',
    unit: 'raven',
    hp: 90,
    hue: '#53ffba',
    speed: 126,
    power: 0.84,
    guard: 4,
    moves: ['stab', 'sweep', 'stab'],
    casts: ['wind'],
    cooldown: 4.4,
    skill: '千羽斩',
    tip: '绿色剑气贴地飞行，跳过它或迎面弹反。',
  },
  {
    place: '雪见神社',
    name: '霜牙',
    unit: 'fox',
    hp: 135,
    boss: true,
    hue: '#80eaff',
    speed: 93,
    power: 0.88,
    guard: 4,
    moves: ['sweep', 'heavy', 'stab'],
    casts: ['ice'],
    enraged: ['frost', 'ice'],
    cooldown: 4.6,
    skill: '寒月斩',
    tip: '蓝色光圈会刺出冰锥，半血后注意两侧。',
  },
  {
    place: '惊雷渡',
    name: '雷鸦',
    unit: 'raven',
    hp: 104,
    hue: '#cf9aff',
    speed: 147,
    power: 0.92,
    guard: 3,
    moves: ['stab', 'stab', 'sweep', 'heavy'],
    casts: ['bolt', 'wind'],
    cooldown: 3.85,
    skill: '奔雷斩',
    tip: '紫光锁定落雷位置，立即横移，跳跃无效。',
  },
  {
    place: '焚城关',
    name: '狱鬼',
    unit: 'oni',
    hp: 126,
    hue: '#ff9248',
    speed: 102,
    power: 1,
    guard: 3,
    moves: ['heavy', 'sweep', 'heavy', 'stab'],
    casts: ['fire'],
    cooldown: 3.9,
    skill: '焚天劫',
    tip: '火浪会连续袭来两次，跳过第一道后准备闪避。',
  },
  {
    place: '蚀日天宫',
    name: '蚀日天君',
    unit: 'emperor',
    hp: 180,
    boss: true,
    hue: '#ffc559',
    speed: 105,
    power: 1,
    guard: 3,
    moves: ['stab', 'heavy', 'sweep', 'stab'],
    casts: ['sword', 'eclipse'],
    enraged: ['rain', 'night'],
    cooldown: 4.25,
    skill: '天罚',
    tip: '横移躲开落剑，跳过横扫。半血后会发动剑阵。',
  },
];
const trials = {
  wind: { name: '风刃', wait: 0.71, damage: 9, speed: 325, jump: 65 },
  ice: { name: '冰棘', wait: 1.03, damage: 12, radius: 53, jump: 87 },
  frost: { name: '霜华阵', wait: 1.13, damage: 12, radius: 46, jump: 87, spread: 177 },
  bolt: { name: '落雷', wait: 0.91, damage: 12, radius: 52 },
  fire: { name: '双焰浪', wait: 0.76, damage: 10, speed: 340, jump: 67, echo: 0.78 },
  sword: { name: '落星剑', wait: 1.05, damage: 14, radius: 58 },
  eclipse: { name: '弦月斩', wait: 0.76, damage: 13, speed: 368, jump: 70 },
  rain: { name: '万剑阵', wait: 1.03, damage: 15, radius: 48, spread: 168 },
  night: { name: '双月斩', wait: 0.73, damage: 12, speed: 375, jump: 70, echo: 0.73 },
};
function castTrial(d, e, p) {
  const level = d.encounter;
  const pool = d.awake ? level.enraged : level.casts;
  const kind = pool[d.plan.castIndex++ % pool.length];
  const spell = trials[kind];
  const aim = clamp(p.x, 46, 722);
  const targets = spell.spread
    ? [aim - spell.spread, aim, aim + spell.spread].filter((x) => x > 0 && x < 768)
    : [aim];
  const dir = Math.sign(p.x - e.x) || e.face;
  const tone = kind === 'wind' ? '#50ffad' : level.hue;
  // Snapshot aim at the start of the warning. Marks never home in on a dodging player.
  for (const delay of spell.echo ? [0, spell.echo] : [0]) {
    for (const x of targets) {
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
    }
  }
  d.set(e, 'cast', spell.wait + 0.44);
  e.face = dir;
  d.plan.special = level.cooldown * (d.awake ? 0.82 : 1);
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
      if (player.guardWindow > 0) {
        d.hazards = [];
        d.set(enemy, 'stun', 0.94);
        d.set(player, 'idle');
        player.parryCD = 0;
        player.invul = 0.19;
        d.stats.parries++;
        d.gain(player, 32);
        d.freeze = 0.098;
        d.send('parry', player, enemy);
        return;
      }
      d.gain(player, 7);
      player.hp = Math.max(1, player.hp - 2);
      d.send('guard', player, enemy);
      continue;
    }
    d.set(player, 'hurt', 0.24);
    player.hp = Math.max(0, player.hp - h.damage);
    player.chain = 0;
    player.glow = 0.12;
    player.invul = 0.31;
    player.vx = h.dir * 128;
    d.stats.combo = 0;
    d.gain(player, 11);
    d.send('hit', player, enemy, { damage: h.damage });
    d.freeze = 0.062;
  }
  d.hazards = d.hazards.filter((h) => (h.speed ? !h.spent && h.x >= -30 && h.x <= 798 : h.age < h.wait + 0.4));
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
  }
  const side = Math.sign(e.x - p.x) || 1;
  const mid = clamp((e.x + p.x) / 2, 200, 568);
  e.x = mid + side * 149;
  p.x = mid - side * 149;
  e.face = -side;
  p.face = side;
  d.plan = { ...d.plan, delay: 1.1, follow: false, special: 0.36, castIndex: 0, back: 0 };
  d.send('awaken', e);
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
