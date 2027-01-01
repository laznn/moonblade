'use strict';

// V1.3 双轨演武教学系统：
// - basic（新手教程 · 基础入门 6 课）：低压力节奏，逐步认识移动、二段跳、连斩、格挡弹反、前后闪避、蓄力破防、破势处决与饮药。
// - advanced（进阶教程 · 高难实战 6 课）：高难节奏与魂刃高阶机制，涵盖连弹破绽反击、识破突刺、虚血回夺、战技与极意蓄力、立体空战踏破、流转易武与弹反返波。
const TRAINING_KEY = 'moon-training-v1';

function readTrainingProgress(storage) {
  const base = { basicDone: false, advancedDone: false, basicBest: 0, advancedBest: 0 };
  try {
    const raw = JSON.parse(storage.getItem(TRAINING_KEY));
    if (raw && typeof raw === 'object') {
      base.basicDone = !!raw.basicDone;
      base.advancedDone = !!raw.advancedDone;
      base.basicBest = Math.max(0, Math.min(6, Math.floor(Number(raw.basicBest) || 0)));
      base.advancedBest = Math.max(0, Math.min(6, Math.floor(Number(raw.advancedBest) || 0)));
    }
  } catch {}
  return base;
}

function saveTrainingProgress(storage, state) {
  try {
    storage.setItem(TRAINING_KEY, JSON.stringify(state));
  } catch {}
}

const TRAINING_TRACKS = {
  basic: {
    id: 'basic',
    name: '新手教程',
    badge: '基础入门',
    diff: 'easy',
    allowSwap: false,
    subtitle: '掌握移动跳跃、连斩、格挡弹反、闪避、蓄力与破势处决',
    doneTitle: '新手教程 · 全部通关！',
    doneDesc: '你已完全掌握所有基础招式！推荐立刻挑战「进阶教程」学习高难实战绝技，或直接开始闯关夺武。',
    lessons: [
      {
        id: 'move',
        title: '移动与二段跳',
        desc: '按 A / D 左右移动调整站位；按 W 起跳，空中再按一次 W 发动二段跳跨越攻击。',
        keys: ['left', 'right', 'jump'],
        dist: 175,
        attack: null,
        goals: [
          { label: '左右移动（A 与 D）', ok: (d, f) => !!(f.movedLeft && f.movedRight) },
          { label: '完成 1 次二段跳（空中再按 W）', ok: (d, f) => !!f.dbl },
        ],
      },
      {
        id: 'combo',
        title: '连斩与收招取消',
        desc: '靠近木桩连按 J 打出太刀五连斩（末段破防）；招式命中后可随时按 A/D、W 或 L 取消后摇。',
        keys: ['slash'],
        dist: 118,
        attack: null,
        goals: [
          { label: '打出 3 连以上斩击（连按 J）', ok: (d, f) => f.maxCombo >= 3 },
          { label: '累计命中木桩 5 次', ok: (d, f) => f.hits >= 5 },
        ],
      },
      {
        id: 'parry',
        title: '格挡与完美弹反',
        desc: '按住 K 格挡只掉 1 血；在木桩挥刀落下的瞬间按下 K 即可完美弹反，挡下攻击并大幅削减敌方架势。',
        keys: ['block'],
        dist: 122,
        attack: { key: 'sweep', every: 2.3 },
        goals: [
          { label: '用 K 格挡或弹反来袭', ok: (d, f) => f.guards + f.parries >= 1 },
          { label: '刀锋落下瞬间按 K 完成 1 次完美弹反', ok: (d, f) => f.parries >= 1 },
        ],
      },
      {
        id: 'dash',
        title: '前后闪避（前 L / 后 L）',
        desc: '按住朝向木桩的方向 + L 向前贴身闪避，按住背向木桩的方向 + L 向后撤离。闪避自带无敌帧，可穿过攻击。',
        keys: ['left', 'right', 'dash'],
        dist: 150,
        attack: null,
        goals: [
          { label: '完成 1 次向前闪避（朝向 + L）', ok: (d, f) => !!f.dashF },
          { label: '完成 1 次向后闪避（背向 + L）', ok: (d, f) => !!f.dashB },
        ],
      },
      {
        id: 'charge',
        title: '蓄力斩 · 破防',
        desc: '按住 S 蓄力（期间可缓慢微步移动），松开释放重击。蓄满会直接震碎木桩防御，带霸体与破防效果！',
        keys: ['charge'],
        dist: 124,
        guardWhenCharging: true,
        attack: null,
        goals: [{ label: '按住 S 蓄力并松开命中或破防木桩', ok: (d, f) => !!f.chargeHit }],
      },
      {
        id: 'execute',
        title: '破势处决与饮药回血',
        desc: '木桩架势已濒临崩溃：先按 R 体验喝药回血（动作结束回 +50），再弹反木桩打满架势进入破势，贴身按 J 处决！',
        keys: ['potion', 'block', 'slash'],
        dist: 122,
        setup: (d) => {
          const [p, e] = d.units;
          p.hp = 60;
          p.ghost = 60;
          p.potions = Math.max(2, p.potionMax || 2);
          e.staggered = 0;
          e.posture = Math.max(0, (e.postureMax || 160) - 18);
          e.postureDelay = 0;
        },
        keepPostureNear: true,
        attack: { key: 'sweep', every: 2.3 },
        goals: [
          { label: '按 R 喝 1 瓶药水回复生命', ok: (d, f) => f.potions >= 1 },
          { label: '弹反打满木桩架势并近身按 J 处决', ok: (d, f) => f.executions >= 1 },
        ],
      },
    ],
  },
  advanced: {
    id: 'advanced',
    name: '进阶教程',
    badge: '高难实战',
    diff: 'soul',
    allowSwap: true,
    subtitle: '修罗节奏演练：连弹破绽、识破突刺、虚血回夺、战技、空战与流转返波',
    doneTitle: '进阶教程 · 全部通关！',
    doneDesc: '你已精通全部魂系与动作高阶绝技！现在可以装配心仪的「刀铭」，挑战修罗与炼狱难度十六关！',
    lessons: [
      {
        id: 'chainParry',
        title: '连弹打铁与金色破绽',
        desc: '高阶木桩会打出两连斩：第 1 刀连段未尽需顺势连弹第 2 刀；弹反末招会震退对手打开金色「弹反破绽」，立刻按 J 反击斩！',
        keys: ['block', 'slash'],
        dist: 122,
        comboAttack: { keys: ['cut', 'sweep'], gap: 0.16, every: 2.5 },
        goals: [
          { label: '完成 2 次完美弹反（顺畅连弹）', ok: (d, f) => f.parries >= 2 },
          { label: '趁金色弹反破绽按 J 打出反击斩', ok: (d, f) => f.counters >= 1 },
        ],
      },
      {
        id: 'mikiri',
        title: '识破突刺（前 L）',
        desc: '高阶木桩亮起蓝色「突」字发动高速突刺：迎着对手方向按 L（前 L）踩住刀锋识破，紧接着按 J 追击！',
        keys: ['left', 'right', 'dash', 'slash'],
        dist: 138,
        attack: { key: 'stab', every: 2.35 },
        goals: [
          { label: '面对「突」字迎向按前 L 识破', ok: (d, f) => f.perceives >= 1 },
          { label: '识破后按 J 追击命中', ok: (d, f) => f.postPerceiveHit >= 1 },
        ],
      },
      {
        id: 'rally',
        title: '血源式「虚血回夺」',
        desc: '受击后血条会留下 3.6 秒脉动红金虚血。趁虚血消退前立刻进攻或弹反，把刚失去的生命亲手吸回来！',
        keys: ['slash', 'block'],
        dist: 122,
        setup: (d) => {
          const p = d.units[0];
          p.hp = 68;
          p.ghost = 94;
          p.rallyHp = 26;
          p.rallyClock = 4.8;
        },
        keepRally: true,
        attack: { key: 'cut', every: 2.6 },
        goals: [{ label: '趁红金虚血存在时反击或弹反，累计回夺 ≥ 8 生命', ok: (d, f) => f.rallied >= 8 }],
      },
      {
        id: 'artAndJust',
        title: '战技取消与极意蓄力斩',
        desc: '按 U（或防御中 K+J）耗 20 精力施展兵器专属战技并可取消普攻后摇；按住 S 等刀锋闪出金色「极意」瞬间松开，斩出极意蓄力斩！',
        keys: ['skill', 'charge', 'slash'],
        dist: 124,
        attack: null,
        goals: [
          { label: '释放战技（U 或 K+J）并命中木桩', ok: (d, f) => f.artHits >= 1 },
          { label: '刀锋闪金光瞬间松开 S 触发「极意蓄力斩」', ok: (d, f) => f.justCharge >= 1 },
        ],
      },
      {
        id: 'aerial',
        title: '立体空战与踏破借力',
        desc: '跳起连按 J 打出滞空二连斩（S+J 可下劈坠击）；面对木桩蹲斩或跳起贴近其头顶时按 W，触发「踏破借力」削架势并重置空连！',
        keys: ['jump', 'slash', 'dash'],
        dist: 124,
        attack: { key: 'crouch', every: 2.8 },
        goals: [
          { label: '跳起连按 J 打出空中二连斩（第 2 段回旋）', ok: (d, f) => f.airSpin >= 1 },
          { label: '空中贴近敌头按 W 完成 1 次「踏破借力」', ok: (d, f) => f.stomps >= 1 },
        ],
      },
      {
        id: 'kipulseReflect',
        title: '流转易武与弹反返波',
        desc: '本课开放太刀与折扇：攻击命中瞬间按 Q/E 触发「流转易武」取消后摇回精；面对木桩发出的飞行风刃精准按 K 触发「弹反返波」轰回对手！',
        keys: ['block', 'slash'],
        dist: 190,
        castBladeEvery: 2.6,
        goals: [
          { label: '命中/收招瞬间按 Q 或 E 触发「流转易武」', ok: (d, f) => f.kipulses >= 1 },
          { label: '精准按 K 弹反来袭飞行风刃触发「弹反返波」', ok: (d, f) => f.reflects >= 1 },
        ],
      },
    ],
  },
};

// 兼容旧代码引用（映射为新手教程课程表）
const COACH_LESSONS = TRAINING_TRACKS.basic.lessons;

class Training {
  constructor() {
    this.active = false;
    this.track = 'basic'; // 'basic' | 'advanced'
    this.done = false;
    this.index = 0;
    this.flags = {};
    this.period = 0;
    this.castPeriod = 0;
    this.comboGap = 0;
    this.comboQueue = [];
    this.toastTime = 0;
    this.startX = 0;
    this.lastX = 0;
    this.suspended = false;
    this.onProgress = null;
    this.onClearStage = null;
  }
  el(selector) {
    return typeof document !== 'undefined' ? document.querySelector(selector) : null;
  }
  trackInfo() {
    return TRAINING_TRACKS[this.track] || TRAINING_TRACKS.basic;
  }
  lessons() {
    return this.trackInfo().lessons;
  }
  currentLesson() {
    const list = this.lessons();
    return this.done ? null : list[this.index] || null;
  }
  allowsWeaponSwap() {
    return !!(this.active && this.trackInfo().allowSwap);
  }
  freshFlags(d) {
    const p = d && d.units ? d.units[0] : null;
    this.startX = p ? p.x : 340;
    return {
      movedLeft: false,
      movedRight: false,
      dbl: false,
      hits: 0,
      maxCombo: 0,
      guards: 0,
      parries: 0,
      dashF: false,
      dashB: false,
      chargeHit: false,
      justCharge: 0,
      potions: 0,
      executions: 0,
      counters: 0,
      perceives: 0,
      postPerceiveHit: 0,
      perceiveWindow: 0,
      rallied: 0,
      artHits: 0,
      airSpin: 0,
      stomps: 0,
      kipulses: 0,
      reflects: 0,
    };
  }
  enter(duel, track = 'basic') {
    this.track = TRAINING_TRACKS[track] ? track : 'basic';
    this.active = true;
    this.done = false;
    this.index = 0;
    this.suspended = false;
    if (duel) {
      duel.practice = true;
      duel.practiceTrack = this.track;
      duel.setDifficulty(this.trackInfo().diff);
      duel.setWeapon('katana');
    }
    this.prepareLesson(duel, false);
    const coach = this.el('#coach');
    if (coach) coach.hidden = false;
  }
  switchTrack(track, duel) {
    if (!TRAINING_TRACKS[track]) return;
    this.enter(duel, track);
    this.toast('已切换至' + this.trackInfo().name);
  }
  stop() {
    this.active = false;
    this.suspended = false;
    const coach = this.el('#coach');
    if (coach) coach.hidden = true;
    this.syncDeckHints(null);
  }
  setSuspended(flag) {
    this.suspended = !!flag;
    const coach = this.el('#coach');
    if (coach && this.active) coach.hidden = this.suspended;
  }
  toast(text) {
    const box = this.el('#coach-toast');
    if (!box) return;
    box.textContent = text;
    box.hidden = false;
    this.toastTime = 1.45;
  }
  clearToast() {
    this.toastTime = 0;
    const box = this.el('#coach-toast');
    if (box) box.hidden = true;
  }
  prepareLesson(d, showToast = false) {
    this.flags = this.freshFlags(d);
    this.period = 0.7;
    this.castPeriod = 1.05;
    this.comboGap = 0;
    this.comboQueue = [];
    if (!showToast) this.clearToast();
    if (typeof this.onClearStage === 'function') this.onClearStage();
    if (d && d.units) {
      const [p, e] = d.units;
      d.hazards = [];
      d.shots = [];
      d.stats.combo = 0;
      d.stats.best = 0;
      d.set(p, 'idle');
      d.set(e, 'idle');
      p.hp = p.ghost = p.maxHp;
      p.rallyHp = 0;
      p.rallyClock = 0;
      p.stamina = p.staminaMax || 100;
      p.posture = 0;
      p.counterWindow = 0;
      p.counterKind = '';
      p.artCD = 0;
      p.kiPulseCD = 0;
      p.potions = p.potionMax || 2;
      e.hp = e.ghost = e.maxHp;
      e.posture = 0;
      e.postureDelay = 0;
      e.staggered = 0;
      e.sequence = 0;
      p.x = 380;
      e.x = 540;
      p.y = p.vy = e.y = e.vy = 0;
      p.face = 1;
      e.face = -1;
      this.startX = p.x;
      this.lastX = p.x;
      const lesson = this.currentLesson();
      if (lesson && typeof lesson.setup === 'function') lesson.setup(d);
    }
    this.sync(d);
  }
  syncDeckHints(keys) {
    if (typeof document === 'undefined') return;
    const bindings = document.querySelectorAll('#deck #keys .binding');
    if (!bindings.length) return;
    if (!keys || !keys.length) {
      bindings.forEach((b) => {
        b.classList.remove('coach-focus', 'coach-dim');
      });
      return;
    }
    const set = new Set(keys);
    bindings.forEach((b) => {
      const btns = [...b.querySelectorAll('[data-key]')];
      const hit = btns.some((btn) => set.has(btn.dataset.key));
      b.classList.toggle('coach-focus', hit);
      b.classList.toggle('coach-dim', !hit && this.track === 'basic');
    });
  }
  renderChecks(d) {
    const box = this.el('#coach-checks');
    if (!box) return;
    const lesson = this.currentLesson();
    if (!lesson) {
      box.replaceChildren();
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const html = lesson.goals
      .map((g) => {
        const ok = !!g.ok(d, this.flags);
        return '<span class="coach-check' + (ok ? ' done' : '') + '"><i>' + (ok ? '✓' : '○') + '</i>' + g.label + '</span>';
      })
      .join('');
    if (box._html !== html) {
      box._html = html;
      box.innerHTML = html;
    }
  }
  sync(d) {
    const coach = this.el('#coach');
    const title = this.el('#coach-title');
    const desc = this.el('#coach-desc');
    const goal = this.el('#coach-goal');
    const goalWrap = this.el('.coach-goal');
    const prog = this.el('#coach-progress');
    const tier = this.el('#coach-tier');
    const skip = this.el('#coach-skip');
    const prev = this.el('#coach-prev');
    const sw = this.el('#coach-switch');
    const bTab = this.el('#coach-track-basic');
    const aTab = this.el('#coach-track-advanced');
    const info = this.trackInfo();
    const list = info.lessons;
    if (coach) coach.dataset.track = this.track;
    if (bTab) bTab.classList.toggle('on', this.track === 'basic');
    if (aTab) aTab.classList.toggle('on', this.track === 'advanced');
    if (tier) tier.textContent = info.badge;
    if (sw) sw.textContent = this.track === 'basic' ? '进入进阶教程 →' : '← 切回新手教程';
    if (!title) return;
    if (this.done) {
      title.textContent = info.doneTitle;
      desc.textContent = info.doneDesc;
      if (goalWrap) goalWrap.hidden = true;
      if (goal) goal.textContent = '';
      prog.textContent = list.length + ' / ' + list.length;
      if (skip) skip.textContent = '再练一遍';
      if (prev) prev.disabled = false;
      this.renderChecks(d);
      this.syncDeckHints(null);
      return;
    }
    const lesson = list[this.index];
    const prefix = this.track === 'advanced' ? '高阶第 ' : '基础第 ';
    title.textContent = prefix + (this.index + 1) + ' 课 · ' + lesson.title;
    desc.textContent = lesson.desc;
    if (goalWrap) goalWrap.hidden = true;
    prog.textContent = this.index + 1 + ' / ' + list.length;
    if (skip) skip.textContent = this.index >= list.length - 1 ? '完成本阶段' : '跳过本课';
    if (prev) prev.disabled = this.index <= 0;
    this.renderChecks(d);
    this.syncDeckHints(lesson.keys);
  }
  reset(d) {
    this.done = false;
    this.index = 0;
    this.prepareLesson(d, false);
  }
  retry(d) {
    if (!this.active) return;
    if (this.done) this.reset(d);
    else {
      this.prepareLesson(d, false);
      this.toast('已重置本课');
    }
  }
  prev(d) {
    if (!this.active) return;
    if (this.done) {
      this.done = false;
      this.index = this.lessons().length - 1;
    } else if (this.index > 0) {
      this.index--;
    } else {
      return;
    }
    this.prepareLesson(d, false);
  }
  advance(d, skipped = false) {
    const list = this.lessons();
    if (!skipped && typeof this.onProgress === 'function') {
      this.onProgress(this.track, this.index + 1, this.index + 1 >= list.length);
    }
    this.index++;
    if (this.index >= list.length) {
      this.done = true;
      this.sync(d);
      this.toast(this.track === 'basic' ? '新手教程全部通关！可前往进阶教程' : '进阶教程全部通关！');
    } else {
      this.prepareLesson(d, true);
      this.toast(skipped ? '已跳至下一课' : '达成目标！进入下一课');
    }
  }
  skip(d) {
    if (!this.active) return;
    if (this.done) this.reset(d);
    else this.advance(d, true);
  }
  event(name, target, source, data) {
    if (!this.active || this.done) return;
    const f = this.flags;
    if (name === 'jump' && target && !target.id && data && data.air) f.dbl = true;
    if (name === 'dash' && target && !target.id && data) {
      if (data.back) f.dashB = true;
      else f.dashF = true;
    }
    if (name === 'guard' && target && !target.id) f.guards++;
    if (name === 'parry' && target && !target.id) f.parries++;
    if (name === 'perceive' && target && !target.id) {
      f.perceives++;
      f.perceiveWindow = 2.0;
    }
    if (name === 'potion' && target && !target.id && data && !data.full && !data.empty && (data.heal || 0) > 0) {
      f.potions++;
    }
    if (name === 'rally' && target && !target.id && data && data.heal > 0) {
      f.rallied += data.heal;
    }
    if (name === 'stomp' && target && !target.id) f.stomps++;
    if (name === 'kipulse' && target && !target.id) f.kipulses++;
    if (name === 'reflect' && target && !target.id) f.reflects++;
    if (name === 'swing' && target && !target.id) {
      if (target.attack === 'chargePerfect') f.justCharge++;
      if (target.attack === 'airSpin') f.airSpin++;
    }
    if (name === 'guardbreak' && source && !source.id) {
      if (source.attack === 'charge' || source.attack === 'chargeMax' || source.attack === 'chargePerfect') {
        f.chargeHit = true;
        if (source.attack === 'chargePerfect') f.justCharge++;
      }
    }
    if (name === 'hit' && source && !source.id && data) {
      f.hits++;
      if (data.key === 'charge' || data.key === 'chargeMax' || data.key === 'chargePerfect') {
        f.chargeHit = true;
        if (data.key === 'chargePerfect') f.justCharge++;
      }
      if (data.key === 'execute' || data.execute) f.executions++;
      if (data.key === 'counter') f.counters++;
      if (/^art/.test(data.key || '')) f.artHits++;
      if (data.key === 'airSpin') f.airSpin++;
      if (f.perceiveWindow > 0) {
        f.postPerceiveHit++;
        f.perceiveWindow = 0;
      }
    }
  }
  tick(dt, d, held) {
    if (!this.active || !d || !d.units) return;
    if (this.toastTime > 0) {
      this.toastTime -= dt;
      if (this.toastTime <= 0) this.clearToast();
    }
    if (this.done) return;
    const [p, e] = d.units;
    const f = this.flags;
    if (f.perceiveWindow > 0) f.perceiveWindow = Math.max(0, f.perceiveWindow - dt);
    if ((held && held.has('left')) || (p.act === 'run' && p.move < -10) || p.x < this.lastX - 0.8 || p.x < this.startX - 10) f.movedLeft = true;
    if ((held && held.has('right')) || (p.act === 'run' && p.move > 10) || p.x > this.lastX + 0.8 || p.x > this.startX + 10) f.movedRight = true;
    this.lastX = p.x;
    if (p.jumps >= 2) f.dbl = true;
    if (d.stats.combo > f.maxCombo) f.maxCombo = d.stats.combo;
    e.energy = 0;

    const lesson = this.currentLesson();
    if (!lesson) return;

    // 保持面向，并按课程设定距离平稳贴近/站位
    e.face = Math.sign(p.x - e.x) || e.face;
    const wantDist = lesson.dist || 128;
    const dx = p.x - e.x;
    const absDx = Math.abs(dx);
    if (lesson.guardWhenCharging && p.act === 'charge' && ['idle', 'run', 'block'].includes(e.act) && absDx <= 185) {
      if (e.act !== 'block') d.set(e, 'block');
      e.guardWindow = 0; // 普通防御，让玩家的蓄力破防直接震碎！
    } else if (['idle', 'run', 'block'].includes(e.act)) {
      if (e.act === 'block') d.set(e, 'idle');
      if (absDx > wantDist + 14) {
        if (e.act !== 'run') d.set(e, 'run');
        e.move = Math.sign(dx) * 78;
      } else if (lesson.castBladeEvery && absDx < wantDist - 42) {
        if (e.act !== 'run') d.set(e, 'run');
        e.move = -Math.sign(dx) * 64;
      } else if (e.act === 'run') {
        d.set(e, 'idle');
      }
    }

    // 课程辅助维持条件（防止玩家失误卡关）
    if (lesson.keepPostureNear && e.staggered <= 0 && e.act !== 'stun' && e.posture < (e.postureMax || 160) * 0.82) {
      e.posture = Math.max(0, (e.postureMax || 160) - 18);
      e.postureDelay = 0;
    }
    if (lesson.keepPostureNear && f.potions < 1 && p.hp >= p.maxHp) {
      p.hp = 60;
      p.ghost = 60;
    }
    if (lesson.keepRally && p.rallyHp <= 2 && f.rallied < 8 && p.act !== 'hurt') {
      p.hp = Math.min(p.hp, 70);
      p.ghost = Math.min(p.maxHp, p.hp + 24);
      p.rallyHp = 24;
      p.rallyClock = 4.6;
    }

    // 1) 单招节奏出招
    if (lesson.attack && ['idle', 'run'].includes(e.act) && absDx <= wantDist + 24 && e.staggered <= 0) {
      this.period -= dt;
      if (this.period <= 0) {
        e.sequence = 0;
        d.attack(e, lesson.attack.key);
        this.period = lesson.attack.every;
      }
    }

    // 2) 高阶两连斩编排（第 1 刀连段未尽，第 2 刀收尾可开出金色弹反破绽）
    if (lesson.comboAttack && e.staggered <= 0) {
      if (this.comboQueue.length > 0) {
        if (['idle', 'run'].includes(e.act)) {
          this.comboGap -= dt;
          if (this.comboGap <= 0) {
            const nextKey = this.comboQueue.shift();
            e.sequence = this.comboQueue.length;
            d.attack(e, nextKey);
            this.comboGap = lesson.comboAttack.gap || 0.16;
          }
        }
      } else if (['idle', 'run'].includes(e.act) && absDx <= wantDist + 26) {
        this.period -= dt;
        if (this.period <= 0) {
          this.comboQueue = lesson.comboAttack.keys.slice();
          const first = this.comboQueue.shift();
          e.sequence = this.comboQueue.length;
          d.attack(e, first);
          this.comboGap = lesson.comboAttack.gap || 0.16;
          this.period = lesson.comboAttack.every || 2.5;
        }
      }
    }

    // 3) 高阶第 6 课：定时施放一道可弹反的飞行风刃（练习弹反返波）
    if (lesson.castBladeEvery && e.staggered <= 0 && d.hazards.length === 0) {
      this.castPeriod -= dt;
      if (this.castPeriod <= 0 && ['idle', 'run'].includes(e.act)) {
        const dir = Math.sign(p.x - e.x) || e.face || -1;
        d.set(e, 'cast', 0.45);
        d.hazards.push({
          kind: 'wind',
          origin: e.x + dir * 28,
          x: e.x + dir * 28,
          dir,
          speed: 330,
          radius: 46,
          damage: 10,
          color: '#9ffcff',
          age: 0,
          wait: 0.45,
          life: 2.5,
          spent: false,
        });
        d.send('cast', e, 'wind');
        this.castPeriod = lesson.castBladeEvery;
      }
    }

    this.renderChecks(d);
    if (lesson.goals.every((g) => g.ok(d, f))) {
      this.advance(d, false);
    }
  }
}
