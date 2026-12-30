'use strict';

// 世界宽度：视野仍是 768（16:9），战场加宽到 1152，镜头横向跟随两人中点。
const WORLD_W = 1152;
const WORLD_MIN = 46;
const WORLD_MAX = WORLD_W - 46;

// v18：药水（主角增强）——每次回复 POTION_HEAL=50 生命；每关容量 potionSlots(level)（level 为 0-based 关索引）：
// 训练 / 无 encounter（level<0）=2；L1–L3=2、L4–L7=3、L8–L11=4、L12–L15=5、L16=6。
// 每关 spawn（含重试/下一关）回满；不跨关累计、不进存档；敌方无药水；不改任何招式/伤害/冷却/AI。
const POTION_HEAL = 50;
function potionSlots(level) {
  if (level < 0) return 2; // 训练 / 无 encounter 测试对手
  return 2 + (level >= 3) + (level >= 7) + (level >= 11) + (level >= 15);
}
// 便于 QA/图鉴/README 工具从 window 读取（potionSlots 作为顶层函数声明已自动挂到 window；Node 测试环境无 window → 跳过）。
if (typeof window !== 'undefined') window.POTION_HEAL = POTION_HEAL;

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
    tip: '按住 J 打出五连斩；刀落前按 K 弹反，弹反后按 J 打出反击斩。',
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
// v18：每关药水容量写入 route（图鉴/QA/README 可读）：L1–L3=2、L4–L7=3、L8–L11=4、L12–L15=5、L16=6。
route.forEach((r, i) => {
  r.potions = potionSlots(i);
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
        d.set(enemy, 'stun', 0.94);
        d.set(player, 'idle');
        player.parryCD = 0;
        player.invul = 0.19;
        player.counterWindow = 0.9;
        d.stats.parries++;
        d.gain(player, 32);
        // v14：弹反回复己方约半条架势，并明显增长敌方架势（与 impact 的完美弹反一致）
        d.postureHit(enemy, Math.max(26, (enemy.postureMax || 160) * 0.085));
        player.posture = Math.max(0, player.posture - (player.postureMax || 100) * 0.55);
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
