'use strict';

// 训练模式：只有基础教学。木桩会慢步靠近并定时出招，白夜不会死亡、木桩会回满。
const COACH_LESSONS = [
  {
    title: '移动与跳跃',
    desc: '按 A / D 左右移动；按 W 跳跃，空中再按一次 W 可以二段跳。',
    goal: '左右移动，并完成一次二段跳',
    attack: null,
    check: (d, f) => f.run && f.dbl,
  },
  {
    title: '五连斩',
    desc: '连按或按住 J 打出五连斩：斩 → 突刺 → 重斩 → 上挑 → 裂空斩（末段破防）。',
    goal: '用五连斩命中木桩（最高连斩 ≥ 5）',
    attack: null,
    check: (d) => d.stats.best >= 5,
  },
  {
    title: '格挡与连弹破绽',
    desc: '按住 K 格挡只掉 1 血；在刀锋落下前按下 K 即可完美弹反（长按不会锁死下次弹反）。弹反连段末招或慢刀会震退对手打开金色「弹反破绽」，趁机按 J 反击斩！',
    goal: '成功弹反一次木桩的攻击',
    attack: { key: 'sweep', every: 2.6 },
    check: (d, f, base) => d.stats.parries > base.parries,
  },
  {
    title: '闪避：前 L / 后 L',
    desc: '按住方向再按 L：前 L 向前闪避、后 L 向后闪避。闪避带无敌帧，可以穿过攻击；在命中瞬间闪开会触发「完美闪避」——慢镜定格，随后按 J 反击追击。',
    goal: '分别完成一次前 L 与一次后 L',
    attack: null,
    check: (d, f) => f.dashF && f.dashB,
  },
  {
    title: '蓄力斩 · 破防',
    desc: '按住 S 蓄力，松开释放蓄力斩。蓄满后是「破」招：霸体、破防——普通格挡会被震开并受重创，只有弹反或闪避能解。',
    goal: '用蓄力斩命中木桩',
    attack: null,
    check: (d, f) => f.chargeHit,
  },
  {
    title: '弹反破势 · 处决',
    desc: '完美弹反只挡刀并积累架势，不会直接让木桩硬直。本课的架势已接近满值：弹反这一下会打满架势破势，随后靠近按 J 处决。',
    goal: '用弹反打满木桩架势，并按 J 处决',
    attack: { key: 'sweep', every: 2.6 },
    check: (d, f, base) => d.stats.executions > base.executions,
  },
  {
    title: '识破（前 L）',
    desc: '木桩亮起「突」时是突刺：按住朝向木桩的方向再按 L（前 L）即可识破——踩住刀身、震开敌人并大幅积累它的架势；识破后按 J 追击。',
    goal: '识破一次木桩的突刺',
    attack: { key: 'stab', every: 2.8 },
    check: (d, f, base) => d.stats.perceives > base.perceives,
  },
  {
    title: '战技与空战（U / 空中 J）',
    desc: '按 U（或防御中 K+J）消耗 20 精力施展当前兵器的专属战技；也可跳起后连按 J 打出空中二连斩（S+J 下劈）。实战中命中瞬间按 Q/E 还能触发「流转易武」回精续连！',
    goal: '释放一次战技（U）并完成一次空中斩击',
    attack: null,
    check: (d, f, base) => (d.stats.arts || 0) > (base.arts || 0) && f.airHit,
  },
];

class Training {
  constructor() {
    this.active = false;
    this.done = false;
    this.index = 0;
    this.flags = {};
    this.base = { parries: 0, counters: 0, perceives: 0, executions: 0, arts: 0 };
    this.period = 0;
    this.toastTime = 0;
  }
  el(selector) {
    return document.querySelector(selector);
  }
  enter(duel) {
    this.active = true;
    this.done = false;
    this.index = 0;
    this.flags = {};
    this.period = 0;
    this.toastTime = 0;
    this.base = { parries: duel.stats.parries, counters: duel.stats.counters, perceives: duel.stats.perceives, executions: duel.stats.executions, arts: duel.stats.arts || 0 };
    duel.stats.best = 0;
    duel.stats.combo = 0;
    const coach = this.el('#coach');
    if (coach) coach.hidden = false;
    this.sync(duel);
  }
  stop() {
    this.active = false;
    const coach = this.el('#coach');
    if (coach) coach.hidden = true;
  }
  toast(text) {
    const box = this.el('#coach-toast');
    if (!box) return;
    box.textContent = text;
    box.hidden = false;
    this.toastTime = 1.3;
  }
  sync(duel) {
    const title = this.el('#coach-title');
    const desc = this.el('#coach-desc');
    const goal = this.el('#coach-goal');
    const prog = this.el('#coach-progress');
    const skip = this.el('#coach-skip');
    if (!title) return;
    if (this.done) {
      title.textContent = '基础教学 · 全部完成';
      desc.textContent = '基础与进阶操作已经全部学会！可以在主页装配 2 枚「刀铭」护符，直接开启闯关夺武或试剑挑敌。';
      goal.textContent = '训练结束';
      prog.textContent = COACH_LESSONS.length + ' / ' + COACH_LESSONS.length;
      if (skip) skip.textContent = '再练一遍';
      return;
    }
    const lesson = COACH_LESSONS[this.index];
    title.textContent = '基础教学 · ' + lesson.title;
    desc.textContent = lesson.desc;
    goal.textContent = lesson.goal;
    prog.textContent = this.index + 1 + ' / ' + COACH_LESSONS.length;
    if (skip) skip.textContent = '跳过本课';
  }
  reset(d) {
    this.done = false;
    this.index = 0;
    this.flags = {};
    this.period = 0;
    this.base = { parries: d.stats.parries, counters: d.stats.counters, perceives: d.stats.perceives, executions: d.stats.executions, arts: d.stats.arts || 0 };
    d.stats.best = 0;
    d.stats.combo = 0;
    this.sync(d);
  }
  advance(d) {
    this.flags = {};
    this.period = 0;
    this.index++;
    this.base = { parries: d.stats.parries, counters: d.stats.counters, perceives: d.stats.perceives, executions: d.stats.executions, arts: d.stats.arts || 0 };
    // v27 第 6 课：把木桩架势放到临界值，专练“弹反打满 → 破势 → J 处决”，不要求先刷满一整条架势。
    if (this.index === 5) {
      const e = d.units[1];
      if (e) {
        e.staggered = 0;
        e.posture = Math.max(0, (e.postureMax || 160) - 20);
        e.postureDelay = 0;
      }
    }
    if (this.index >= COACH_LESSONS.length) {
      this.done = true;
      this.sync(d);
      this.toast('训练完成！');
    } else {
      this.sync(d);
      this.toast('完成！继续下一课');
    }
  }
  skip(d) {
    if (!this.active) return;
    if (this.done) this.reset(d);
    else this.advance(d);
  }
  event(name, target, source, data) {
    if (!this.active || !data) return;
    if (name === 'dash' && target && !target.id) {
      if (data.back) this.flags.dashB = true;
      else this.flags.dashF = true;
    }
    if (name === 'hit' && source && !source.id) {
      if (data.key === 'charge' || data.key === 'chargeMax' || data.key === 'chargePerfect') this.flags.chargeHit = true;
      if (data.key === 'airCut' || data.key === 'airSpin' || data.key === 'dive') this.flags.airHit = true;
    }
  }
  tick(dt, d) {
    if (!this.active) return;
    if (this.toastTime > 0) {
      this.toastTime -= dt;
      if (this.toastTime <= 0) {
        const box = this.el('#coach-toast');
        if (box) box.hidden = true;
      }
    }
    if (this.done) return;
    const p = d.units[0];
    const e = d.units[1];
    if (p.act === 'run') this.flags.run = true;
    if (p.jumps === 2) this.flags.dbl = true;
    e.energy = 0;
    // 木桩：面向白夜，保持约 128 距离，定时出招
    e.face = Math.sign(p.x - e.x) || e.face;
    if (['idle', 'run', 'block'].includes(e.act)) {
      const dx = p.x - e.x;
      if (Math.abs(dx) > 128 && e.act !== 'block') {
        if (e.act !== 'run') d.set(e, 'run');
        e.move = Math.sign(dx) * 68;
      } else if (e.act === 'run') {
        d.set(e, 'idle');
      }
    }
    const lesson = COACH_LESSONS[this.index];
    // v27：第 6 课反复把木桩架势补回临界值，让玩家可以连续尝试「弹反破势 → J 处决」。
    if (this.index === 5 && e && e.staggered <= 0 && e.act !== 'stun' && e.posture < e.postureMax * 0.8) {
      e.posture = Math.max(0, e.postureMax - 20);
      e.postureDelay = 0;
    }
    if (
      lesson.attack &&
      ['idle', 'run'].includes(e.act) &&
      Math.abs(p.x - e.x) <= 132 &&
      e.staggered <= 0
    ) {
      this.period -= dt;
      if (this.period <= 0) {
        d.attack(e, lesson.attack.key);
        this.period = lesson.attack.every + Math.random() * 0.6;
      }
    }
    if (lesson.check(d, this.flags, this.base)) this.advance(d);
  }
}
