'use strict';

// 世界宽度：视野仍是 768（16:9），战场加宽到 1152，镜头横向跟随两人中点。
const WORLD_W = 1152;
const WORLD_MIN = 46;
const WORLD_MAX = WORLD_W - 46;

// Encounter order also defines persistent progression. The classic duel uses -1.
// Every level ships its own AI profile: later stages parry, dodge, feint, blink,
// chain longer strings and mix in guard-breaking and unblockable moves.
const route = [
  {
    place: '枫月台',
    name: '赤鬼',
    unit: 'oni',
    weapon: 'onimaru',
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
    weapon: 'karasu',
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
    weapon: 'shimotsuki',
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
    sheet: 'raven_thunder',
    weapon: 'raikiri',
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
    sheet: 'oni_hell',
    weapon: 'gokuen',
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
    weapon: 'eclipse',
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
    sheet: 'fox_yaksha',
    weapon: 'meiyaku',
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
    sheet: 'emperor_true',
    weapon: 'eclipseTrue',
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
  // —— 第三幕 · 黄泉（第 9–12 关）——
  {
    place: '三途川',
    name: '鬼灯',
    unit: 'fox',
    sheet: 'fox_onibi',
    weapon: 'onibi',
    hp: 270,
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
    ai: {
      parry: 0.4,
      dodge: 0.36,
      block: 0.44,
      feint: 0.4,
      antiAir: 0.46,
      grab: 0.32,
      breaker: 0.4,
      blink: 0.32,
      combos: [
        ['stab', 'stab', 'sweep'],
        ['lunge', 'stab', 'sweep'],
        ['heavy', 'stab'],
        ['grab', 'stab', 'sweep'],
        ['breaker', 'stab'],
        ['rise', 'stab', 'heavy'],
        ['sweep', 'stab', 'sweep', 'heavy'],
      ],
    },
  },
  {
    place: '黑铁狱',
    name: '铁牛',
    unit: 'oni',
    sheet: 'oni_rekkigan',
    weapon: 'rekkigan',
    hp: 288,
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
    ai: {
      parry: 0.42,
      dodge: 0.34,
      block: 0.46,
      feint: 0.4,
      antiAir: 0.46,
      grab: 0.34,
      breaker: 0.42,
      blink: 0,
      combos: [
        ['heavy'],
        ['sweep', 'heavy'],
        ['breaker', 'heavy'],
        ['lunge', 'heavy'],
        ['grab', 'heavy', 'sweep'],
        ['sweep', 'stab', 'heavy'],
        ['heavy', 'breaker'],
        ['rise', 'stab'],
      ],
    },
  },
  {
    place: '镜月湖',
    name: '白露',
    unit: 'raven',
    sheet: 'raven_shimohane',
    weapon: 'shimohane',
    hp: 315,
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
    ai: {
      parry: 0.42,
      dodge: 0.42,
      block: 0.44,
      feint: 0.42,
      antiAir: 0.5,
      grab: 0.3,
      breaker: 0.36,
      blink: 0.44,
      combos: [
        ['lunge', 'lunge', 'stab'],
        ['stab', 'sweep', 'stab'],
        ['blink', 'stab', 'sweep'],
        ['rise', 'stab', 'sweep'],
        ['grab', 'stab'],
        ['breaker', 'stab'],
        ['sweep', 'stab', 'sweep', 'heavy'],
      ],
    },
  },
  {
    place: '血枫林',
    name: '夜枭',
    unit: 'raven',
    sheet: 'raven_yofukuro',
    weapon: 'yofukuro',
    hp: 330,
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
    ai: {
      parry: 0.41,
      dodge: 0.38,
      block: 0.44,
      feint: 0.42,
      antiAir: 0.5,
      grab: 0.34,
      breaker: 0.4,
      blink: 0.42,
      combos: [
        ['stab', 'sweep', 'heavy', 'stab'],
        ['lunge', 'stab', 'sweep', 'heavy'],
        ['blink', 'stab', 'sweep'],
        ['rise', 'stab', 'sweep', 'heavy'],
        ['grab', 'heavy', 'sweep'],
        ['breaker', 'stab', 'heavy'],
        ['sweep', 'stab', 'sweep', 'heavy', 'stab'],
      ],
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
    ai: {
      parry: 0.42,
      dodge: 0.38,
      block: 0.46,
      feint: 0.44,
      antiAir: 0.48,
      grab: 0.32,
      breaker: 0.44,
      blink: 0.4,
      combos: [
        ['lunge', 'lunge', 'stab'],
        ['stab', 'sweep', 'heavy'],
        ['blink', 'lunge', 'stab'],
        ['breaker', 'sweep', 'stab'],
        ['grab', 'stab', 'heavy'],
        ['rise', 'stab', 'sweep'],
        ['sweep', 'stab', 'sweep', 'heavy'],
      ],
    },
  },
  {
    place: '陨星原',
    name: '星陨',
    unit: 'emperor',
    sheet: 'emperor_ryusei',
    weapon: 'ryusei',
    hp: 360,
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
    ai: {
      parry: 0.45,
      dodge: 0.4,
      block: 0.48,
      feint: 0.48,
      antiAir: 0.52,
      grab: 0.38,
      breaker: 0.46,
      blink: 0.42,
      combos: [
        ['stab', 'sweep', 'heavy', 'stab'],
        ['lunge', 'stab', 'sweep', 'heavy'],
        ['rise', 'stab', 'sweep', 'heavy'],
        ['grab', 'heavy', 'sweep'],
        ['breaker', 'stab', 'heavy', 'sweep'],
        ['sweep', 'stab', 'sweep', 'heavy'],
        ['lunge', 'lunge', 'heavy'],
        ['blink', 'stab', 'sweep'],
      ],
    },
  },
  {
    place: '九幽鬼门',
    name: '阎罗',
    unit: 'oni',
    sheet: 'oni_kyuyu',
    weapon: 'kyuyu',
    hp: 385,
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
    ai: {
      parry: 0.45,
      dodge: 0.4,
      block: 0.5,
      feint: 0.46,
      antiAir: 0.52,
      grab: 0.4,
      breaker: 0.48,
      blink: 0.36,
      combos: [
        ['heavy', 'heavy'],
        ['sweep', 'heavy', 'sweep'],
        ['breaker', 'heavy', 'sweep'],
        ['grab', 'heavy', 'sweep'],
        ['lunge', 'stab', 'sweep', 'heavy'],
        ['stab', 'sweep', 'heavy', 'stab'],
        ['rise', 'stab', 'heavy'],
      ],
    },
  },
  {
    place: '高天原',
    name: '天照',
    unit: 'fox',
    sheet: 'fox_amaterasu',
    weapon: 'amaterasu',
    hp: 415,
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
    ai: {
      parry: 0.48,
      dodge: 0.42,
      block: 0.52,
      feint: 0.5,
      antiAir: 0.56,
      grab: 0.42,
      breaker: 0.48,
      blink: 0.44,
      combos: [
        ['stab', 'sweep', 'heavy', 'stab'],
        ['lunge', 'stab', 'sweep', 'heavy'],
        ['rise', 'stab', 'sweep', 'heavy'],
        ['grab', 'heavy', 'sweep'],
        ['breaker', 'stab', 'heavy', 'sweep'],
        ['sweep', 'stab', 'sweep', 'heavy', 'stab'],
        ['lunge', 'lunge', 'heavy'],
        ['blink', 'stab', 'sweep', 'heavy'],
      ],
    },
  },
];

// —— 武器 —— 16 个对手各持一把不同的兵器，击败即可夺来使用；白夜初始携带太刀与折扇（Q/E 切换）。
// family 决定招式组与刀光风格；trait 是被动特性（重击/冰缓/雷击/剑气/拉拽/远程/回风）。
// stats 只放大白夜使用该武器时的伤害/距离/击退/架势；enemy 放大敌人用该武器时的距离/伤害。
// combo 是白夜用该武器时的完整动作模组（连段序列）；每把武器的段数、节奏、末段与特效都不同。
const WEAPONS = {
  katana: {
    id: 'katana', name: '太刀', sub: '白夜佩刀', owner: '白夜', glyph: 0, family: 'blade', trait: 'blade',
    color: '#8ee8ff', color2: '#e9ffff', level: -1, move: '五连斩',
    combo: ['cut', 'thrust', 'chop', 'rise', 'cleave'], ult: 'moon', ultName: '月影一闪',
    stats: { dmg: 1, reach: 1, push: 1, posture: 1 }, enemy: { reach: 1, dmg: 1 },
    desc: '均衡的五连斩：斩 → 突刺 → 重斩 → 上挑 → 裂空斩（破防）。奥义「月影一闪」。',
  },
  fan: {
    id: 'fan', name: '扇子', sub: '白夜折扇', owner: '白夜', glyph: 17, family: 'fan', trait: 'fan',
    color: '#ffe08a', color2: '#fff8d8', level: -1, move: '三连击 + 飞扇往返',
    combo: ['fanslash', 'fanflick', 'fanthrow'], ult: 'gale', ultName: '回风·千羽',
    stats: { dmg: 0.98, reach: 1.02, push: 0.88, posture: 0.95 }, enemy: { reach: 1, dmg: 1 },
    desc: '白夜的折扇：扇击 → 回扇 → 飞扇；第三击掷出飞扇，飞出去再飞回来、去回各命中一次。奥义「回风·千羽」。',
  },
  onimaru: {
    id: 'onimaru', name: '鬼丸', sub: '大太刀', owner: '赤鬼', glyph: 1, family: 'heavy', trait: 'heavy',
    color: '#ff7654', color2: '#ffd58a', level: 0, move: '三连重斩',
    combo: ['hcut', 'hchop', 'hslam'], ult: 'quake', ultName: '赤焰·裂地',
    stats: { dmg: 1.12, reach: 1.08, push: 1.12, posture: 1.2 }, enemy: { reach: 1.05, dmg: 1 },
    desc: '沉重的大太刀：三连重斩（重劈 → 重斩 → 崩地），出刀慢、单发伤害与架势伤害高，末段崩地（破防）。奥义「赤焰·裂地」。',
  },
  karasu: {
    id: 'karasu', name: '鸦羽', sub: '双短刃', owner: '影鸦', glyph: 2, family: 'twin', trait: 'twin',
    color: '#53ffba', color2: '#d6ffe9', level: 1, move: '六连速斩',
    combo: ['tslash', 'tstab', 'tslash', 'tsweep', 'tslash', 'tstab'], ult: 'reap', ultName: '千羽·乱舞',
    stats: { dmg: 0.94, reach: 0.95, push: 0.72, posture: 0.75 }, enemy: { reach: 1, dmg: 1 },
    desc: '轻快的双短刃：六连速斩、收招极快，单发轻但压制力强。奥义「千羽·乱舞」。',
  },
  shimotsuki: {
    id: 'shimotsuki', name: '霜月', sub: '冰刃太刀', owner: '霜牙', glyph: 3, family: 'blade', trait: 'frost',
    color: '#80eaff', color2: '#f2feff', level: 2, move: '四连冰刃 + 霜月波',
    combo: ['cut', 'thrust', 'rise', 'frostwave'], ult: 'moon', ultName: '霜月·寒',
    stats: { dmg: 1.02, reach: 1.03, push: 1, posture: 1.08 }, enemy: { reach: 1.03, dmg: 1 },
    desc: '冰刃太刀：四连（斩 → 突 → 上挑 → 霜月波），末段斩出一道冰霜剑气；命中会让对手「冻缓」（动作、走位变慢 1.2 秒）。奥义「霜月·寒」。',
  },
  raikiri: {
    id: 'raikiri', name: '雷切', sub: '雷刃', owner: '雷鸦', glyph: 4, family: 'blade', trait: 'lightning',
    color: '#cf9aff', color2: '#f6ecff', level: 3, move: '四连雷刃',
    combo: ['tslash', 'thrust', 'hchop', 'cleave'], ult: 'moon', ultName: '雷切·奔雷',
    stats: { dmg: 0.98, reach: 1, push: 0.95, posture: 1 }, enemy: { reach: 1.02, dmg: 1 },
    desc: '雷刃：四连快斩（速斩 → 突刺 → 重斩 → 裂空斩），每第 3 次命中召来落雷追加伤害与架势。奥义「雷切·奔雷」。',
  },
  gokuen: {
    id: 'gokuen', name: '狱炎', sub: '鬼金棒', owner: '狱鬼', glyph: 5, family: 'heavy', trait: 'heavy',
    color: '#ff9248', color2: '#ffd9a6', level: 4, move: '四连重击 + 双焰浪',
    combo: ['hcut', 'hchop', 'hslam', 'infernowave'], ult: 'quake', ultName: '焚天·震',
    stats: { dmg: 1.32, reach: 1.12, push: 1.28, posture: 1.5 }, enemy: { reach: 1.1, dmg: 1.03 },
    desc: '沉重的鬼金棒：四连重击（重劈 → 重斩 → 崩地 → 双焰浪），末段震出两道火焰冲击波；破防、破势最快，但很慢。奥义「焚天·震」。',
  },
  eclipse: {
    id: 'eclipse', name: '蚀日剑', sub: '神剑', owner: '蚀日天君', glyph: 6, family: 'blade', trait: 'beam',
    color: '#ffc559', color2: '#fff4d6', level: 5, move: '五连剑气',
    combo: ['cut', 'beam', 'thrust', 'rise', 'beam'], ult: 'solar', ultName: '蚀日·天罚',
    stats: { dmg: 1.05, reach: 1.05, push: 1.05, posture: 1.1 }, enemy: { reach: 1.04, dmg: 1 },
    desc: '神剑：重斩与末段会斩出飞行剑气（远程命中）。奥义「蚀日·天罚」。',
  },
  meiyaku: {
    id: 'meiyaku', name: '冥狱', sub: '锁镰', owner: '夜叉', glyph: 7, family: 'scythe', trait: 'pull',
    color: '#ffb15c', color2: '#ffe9c2', level: 6, move: '四连钩镰',
    combo: ['scut', 'ssweep', 'scut', 'ssweep'], ult: 'reap', ultName: '冥狱·轮回',
    stats: { dmg: 1.05, reach: 1.16, push: 0.9, posture: 1.15 }, enemy: { reach: 1.12, dmg: 1 },
    desc: '锁镰：四连钩镰（钩斩 → 横掠 → 钩斩 → 横掠），横扫距离远，命中会把对手钩向自己（拉拽），方便接连段。奥义「冥狱·轮回」。',
  },
  eclipseTrue: {
    id: 'eclipseTrue', name: '蚀日神剑', sub: '终焉神剑', owner: '蚀日·真', glyph: 8, family: 'blade', trait: 'beam',
    color: '#ffe08a', color2: '#ffffff', level: 7, move: '五连终焉剑气',
    combo: ['cut', 'beam', 'hchop', 'rise', 'beam'], ult: 'solar', ultName: '蚀日·终焉',
    stats: { dmg: 1.15, reach: 1.08, push: 1.1, posture: 1.2 }, enemy: { reach: 1.06, dmg: 1.02 },
    desc: '终焉神剑：高伤剑气连斩，攻防一体。奥义「蚀日·终焉」。',
  },
  onibi: {
    id: 'onibi', name: '鬼灯', sub: '长枪', owner: '鬼灯', glyph: 9, family: 'polearm', trait: 'polearm',
    color: '#7fffe0', color2: '#eafff9', level: 8, move: '四连突刺横扫',
    combo: ['pthrust', 'pthrust2', 'psweep', 'pthrust2'], ult: 'pierce', ultName: '鬼灯·穿魂',
    stats: { dmg: 1.02, reach: 1.12, push: 0.95, posture: 1 }, enemy: { reach: 1.15, dmg: 1 },
    desc: '长枪：四连突刺横扫（突刺 → 长突 → 横扫 → 长突），突刺距离极远；奥义是贯穿半场的突进「鬼灯·穿魂」。',
  },
  rekkigan: {
    id: 'rekkigan', name: '裂岩', sub: '战斧', owner: '铁牛', glyph: 10, family: 'heavy', trait: 'heavy',
    color: '#ffb060', color2: '#ffe7c4', level: 9, move: '四连劈砍',
    combo: ['hchop', 'psweep', 'hslam', 'psweep'], ult: 'quake', ultName: '裂岩·崩山',
    stats: { dmg: 1.28, reach: 1.12, push: 1.25, posture: 1.45 }, enemy: { reach: 1.06, dmg: 1 },
    desc: '战斧：四连劈砍（重斩 → 横扫 → 崩地 → 横扫），大范围劈砍与崩地，破防、清架势都强。奥义「裂岩·崩山」。',
  },
  shimohane: {
    id: 'shimohane', name: '霜羽', sub: '长弓', owner: '白露', glyph: 11, family: 'ranged', trait: 'ranged',
    color: '#bfe9ff', color2: '#ffffff', level: 10, move: '四连箭',
    combo: ['shotA', 'shotB', 'shotA', 'shotC'], ult: 'volley', ultName: '霜羽·箭雨',
    stats: { dmg: 1.02, reach: 1, push: 0.9, posture: 0.9 }, enemy: { reach: 1, dmg: 1 }, chill: true,
    desc: '长弓：四连箭（单箭 → 双箭 → 单箭 → 三箭），全部远程、可边退边打，命中附加冻缓；奥义「霜羽·箭雨」齐射。',
  },
  yofukuro: {
    id: 'yofukuro', name: '夜枭', sub: '双镰', owner: '夜枭', glyph: 12, family: 'twin', trait: 'pull',
    color: '#ff5a6e', color2: '#ffd7d7', level: 11, move: '四连双镰',
    combo: ['tslash', 'ssweep', 'scut', 'ssweep'], ult: 'reap', ultName: '夜枭·旋舞',
    stats: { dmg: 1.0, reach: 1.08, push: 0.85, posture: 0.95 }, enemy: { reach: 1.05, dmg: 1 },
    desc: '双镰：四连（速斩 → 横掠 → 钩斩 → 横掠），又快又远，扫中会把对手钩回来。奥义「夜枭·旋舞」。',
  },
  suzaku: {
    id: 'suzaku', name: '铜雀', sub: '连弩', owner: '铜雀', glyph: 13, family: 'ranged', trait: 'ranged',
    color: '#7fe0b0', color2: '#f0fff5', level: 12, move: '五连弩箭',
    combo: ['shotA', 'shotB', 'shotA', 'shotC', 'shotB'], ult: 'volley', ultName: '铜雀·万箭',
    stats: { dmg: 1.06, reach: 1, push: 0.9, posture: 0.9 }, enemy: { reach: 1, dmg: 1.0 },
    desc: '连弩：五连弩箭（单箭 → 双箭 → 单箭 → 三箭 → 双箭），连珠箭压制，弹幕又密又快。奥义「铜雀·万箭」。',
  },
  ryusei: {
    id: 'ryusei', name: '陨星', sub: '方天戟', owner: '星陨', glyph: 14, family: 'polearm', trait: 'polearm',
    color: '#c39bff', color2: '#f2e8ff', level: 13, move: '四连戟击',
    combo: ['pthrust2', 'psweep', 'pthrust2', 'hslam'], ult: 'pierce', ultName: '陨星·坠',
    stats: { dmg: 1.12, reach: 1.16, push: 1.05, posture: 1.2 }, enemy: { reach: 1.12, dmg: 1 },
    desc: '方天戟：四连戟击（长突 → 横扫 → 长突 → 落锤崩地），极长的横扫与突刺，末段还能落锤崩地。奥义「陨星·坠」。',
  },
  kyuyu: {
    id: 'kyuyu', name: '九幽', sub: '战锤', owner: '阎罗', glyph: 15, family: 'heavy', trait: 'heavy',
    color: '#6ff2c8', color2: '#e9fff8', level: 14, move: '三连崩地',
    combo: ['hchop', 'hslam', 'hslam'], ult: 'quake', ultName: '九幽·震狱',
    stats: { dmg: 1.42, reach: 1.16, push: 1.35, posture: 1.6 }, enemy: { reach: 1.08, dmg: 1.02 },
    desc: '战锤：三连崩地（重斩 → 崩地 → 崩地），全场最重的武器，一砸崩地破防；慢，但每一下都值。奥义「九幽·震狱」。',
  },
  amaterasu: {
    id: 'amaterasu', name: '日轮', sub: '日轮神剑', owner: '天照', glyph: 16, family: 'blade', trait: 'sun',
    color: '#ffe27a', color2: '#fffbe8', level: 15, move: '五连日轮剑气',
    combo: ['cut', 'beam', 'hchop', 'psweep', 'beam'], ult: 'solar', ultName: '天照·日蚀',
    stats: { dmg: 1.22, reach: 1.12, push: 1.15, posture: 1.25 }, enemy: { reach: 1.06, dmg: 1.04 },
    desc: '日轮神剑：五连日轮剑气（斩 → 剑气 → 重斩 → 横扫 → 剑气），终焉之刃——重斩与末段皆斩出灼热剑气，攻守兼备。奥义「天照·日蚀」。',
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
    if (d.shot) return 0.06;
    if (d.key === 'counter') return 0.16;
    if (d.key === 'chargeMax') return 0.16;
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
    case 'clash':
      return 0.22;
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
  resetPlan(d, 0.3);
  d.send('awaken', e, null, { final: true });
}
function readJourney(storage) {
  const state = { cleared: 0, selected: 0, weapons: [...STARTER_WEAPONS], weapon: 'katana' };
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
  } catch {}
  return state;
}
function saveJourney(state, level, won) {
  if (level < 0) return;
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
  try {
    localStorage.setItem(
      'blade-route-v1',
      JSON.stringify({ cleared: state.cleared, selected: state.selected, weapons: state.weapons, weapon: state.weapon }),
    );
  } catch {}
}
