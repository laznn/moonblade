'use strict';

// World coordinates stay fixed at 768 × 432 regardless of display size.
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const attacks = {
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
  },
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
};
const newFighter = (id) => ({
  id,
  x: id ? 565 : 203,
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
  move: 0,
  chain: 0,
  chainClock: 0,
  strikes: 0,
  locked: false,
  attack: null,
  hit: false,
  walk: 0,
});
class Duel {
  constructor(signal, level = -1) {
    this.send = signal;
    this.reset(level);
  }
  reset(level = this.level) {
    this.level = level;
    this.encounter = level < 0 ? null : route[level];
    this.wins = [0, 0];
    this.round = 1;
    this.stats = { combo: 0, best: 0, comboTime: 0, parries: 0, ults: 0 };
    this.spawn('ready');
  }
  spawn(phase) {
    this.phase = phase;
    this.elapsed = this.freeze = 0;
    this.seconds = 99;
    this.units = [newFighter(0), newFighter(1)];
    const e = this.units[1];
    if (this.encounter) e.maxHp = e.hp = e.ghost = this.encounter.hp;
    this.hazards = [];
    this.awake = false;
    this.plan = {
      delay: 0.62,
      defend: 0,
      back: 0,
      count: 0,
      urge: 0,
      follow: false,
      special: 0.94,
      castIndex: 0,
    };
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
    if (this.phase === 'fight') this.buffer[move] = move === 'ult' ? 0.48 : move === 'slash' ? 0.19 : 0.13;
  }
  set(f, act, duration = 0) {
    f.age = 0;
    f.act = act;
    f.duration = duration;
    f.move = 0;
    f.attack = null;
    f.hit = false;
    f.locked = false;
    if (act !== 'block') f.guardWindow = 0;
  }
  gain(f, n) {
    if (f.energy < 100 && f.energy + n >= 100) this.send('charged', f);
    f.energy = Math.min(100, f.energy + n);
  }
  attack(f, key) {
    const a = attacks[key];
    this.set(f, 'attack', a.end);
    f.attack = key;
    if (a.ult) {
      f.energy = 0;
      if (!f.id) {
        f.invul = 0.495;
        this.stats.ults++;
      }
      this.send('super', f);
    } else if (a.armor) this.send('warning', f);
    if (!f.id && !a.ult) {
      f.chain = key === 'cut' ? 1 : key === 'thrust' ? 2 : 0;
      f.chainClock = a.end + 0.28;
    }
  }
  tick(dt, held) {
    if (this.phase === 'ready' || this.phase === 'over') return;
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    this.elapsed += dt;
    const [p, e] = this.units;
    for (const f of this.units) {
      if (f.glow <= 0) f.ghost = Math.max(f.hp, f.ghost - 49 * dt);
      for (const name of ['invul', 'glow', 'dashCD', 'chainClock', 'parryCD', 'guardWindow'])
        f[name] = Math.max(0, f[name] - dt);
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
    this.seconds = Math.max(0, this.seconds - dt);
    this.stats.comboTime -= dt;
    if (this.stats.comboTime <= 0) this.stats.combo = 0;
    for (const f of this.units) {
      if (f.duration && f.age >= f.duration) this.set(f, 'idle');
      const foe = this.units[1 - f.id];
      if (['idle', 'run', 'block'].includes(f.act) && Math.abs(foe.x - f.x) > 4)
        f.face = Math.sign(foe.x - f.x);
    }
    this.control(p, held);
    this.bot(e, p, dt);
    for (const f of this.units) this.move(f, dt);
    this.separate(p, e);
    if (this.hazards.length) tickTrials(this, dt);
    for (const f of this.units) {
      if (!p.hp || !e.hp) break;
      const a = attacks[f.attack];
      if (!a || f.hit || f.age < a.wind || f.age > a.wind + a.live) continue;
      const foe = this.units[1 - f.id],
        dx = (foe.x - f.x) * f.face;
      const dy = foe.y - f.y;
      if (
        foe.invul > 0 ||
        dx < -20 ||
        dx > a.reach ||
        dy > (a.ult ? 119 : 81) ||
        dy < (f.attack === 'dive' ? -104 : -78)
      )
        continue;
      f.hit = true;
      this.impact(f, foe, a);
    }
    if (p.hp <= 0 || e.hp <= 0 || this.seconds <= 0) this.conclude();
    else if (this.encounter?.boss && !this.awake && e.hp <= e.maxHp / 2) awakenBoss(this);
    for (const key in this.buffer) if ((this.buffer[key] -= dt) <= 0) delete this.buffer[key];
  }
  control(f, held) {
    const dir = Number(held.has('right')) - Number(held.has('left'));
    const b = this.buffer;
    const active = f.act === 'attack';
    const cancel = active && !attacks[f.attack].ult && f.hit && f.age > attacks[f.attack].wind + 0.107;
    if (['hurt', 'dash', 'stun'].includes(f.act)) return;
    if (f.act === 'recoil') {
      // A deflected blade can be recovered early with a guard or dodge.
      if (f.age < 0.145 || !(held.has('block') || b.block || b.dash || (b.ult && f.energy >= 100))) return;
    }
    if (active && !cancel) return;
    if (b.ult) {
      delete b.ult;
      if (f.energy >= 100) {
        this.attack(f, 'moon');
        return;
      }
      this.send('empty', f);
    }
    if (b.dash && !f.dashCD) {
      delete b.dash;
      this.set(f, 'dash', 0.239);
      f.step = dir || f.face;
      f.invul = 0.195;
      f.dashCD = 0.81;
      this.send('dash', f);
      return;
    }
    if (active && !(f.chain && (held.has('slash') || b.slash)) && !held.has('block') && !b.block) return;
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
    if (b.jump && !f.y) {
      delete b.jump;
      f.vy = 458;
      f.y = 0.1;
      this.send('jump', f);
    }
    if (b.slash || held.has('slash')) {
      delete b.slash;
      this.attack(f, f.y > 0 ? 'dive' : ['cut', 'thrust', 'chop'][f.chainClock > 0 ? f.chain : 0]);
      return;
    }
    const state = dir ? 'run' : 'idle';
    if (f.act !== state) this.set(f, state);
    f.move = dir * (f.y > 0 ? 192 : 174);
  }
  bot(e, p, dt) {
    const ai = this.plan;
    ai.delay -= dt;
    ai.back -= dt;
    ai.urge += dt;
    const level = this.encounter;
    ai.special -= dt;
    if (['hurt', 'stun', 'attack', 'dash', 'recoil', 'cast'].includes(e.act)) return;
    const dist = Math.abs(p.x - e.x);
    if (e.act === 'block' && e.age < ai.defend) return;
    if (ai.follow) {
      ai.follow = false;
      this.attack(e, 'riposte');
      ai.urge = 0;
      ai.delay = 1.26;
      return;
    }
    if (level?.casts && ai.special <= 0 && !this.hazards.length) {
      castTrial(this, e, p);
      return;
    }
    const rage = level ? this.awake || this.level >= 3 : e.hp <= 40 || this.round > 1;
    if (
      e.strikes >= (level ? level.guard - Number(this.awake) : rage ? 2 : 3) &&
      dist < 208 &&
      e.energy < 100
    ) {
      e.strikes = 0;
      ai.defend = 0.59;
      ai.delay = 0.27;
      this.set(e, 'block');
      return;
    }
    if (ai.back > 0 && dist < 192) {
      if (e.act !== 'run') this.set(e, 'run');
      e.move = -e.face * 87;
      return;
    }
    const full = e.energy === 100;
    const key = full
      ? 'inferno'
      : level
        ? level.moves[ai.count % level.moves.length]
        : ai.count % 4 === 2 || ai.urge > 3.6 || (p.act === 'block' && ai.count % 2)
          ? 'heavy'
          : ai.count % 2
            ? 'stab'
            : 'sweep';
    const a = attacks[key];
    const range = a.reach + a.step * 0.52 - 12;
    if (dist < range && ai.delay <= 0) {
      if (
        !a.armor &&
        p.act === 'attack' &&
        Math.random() < (this.level === 0 ? 0 : rage ? 0.29 : 0.14) &&
        ai.urge < 2.1
      ) {
        ai.defend = 0.33;
        ai.delay = 0.25;
        this.set(e, 'block');
        return;
      }
      this.attack(e, key);
      ai.delay = a.end + (rage ? 0.18 : 0.34) + Math.random() * 0.34;
      ai.urge = 0;
      ai.count++;
      if (ai.count % 3 === 2 && !full) ai.back = ai.delay + 0.08;
      return;
    }
    if (dist > Math.min(125, range - 9)) {
      if (e.act !== 'run') this.set(e, 'run');
      e.move = e.face * (level ? level.speed + (this.awake ? 33 : 0) : dist > 245 ? 105 : rage ? 97 : 80);
    } else if (e.act !== 'idle') this.set(e, 'idle');
  }
  move(f, dt) {
    let shift = f.move * dt;
    if (f.act === 'attack') {
      const a = attacks[f.attack],
        t = f.age - a.wind;
      if (t >= 0 && t < dt) this.send('swing', f);
      const ease = (x) => 1 - (1 - clamp(0.39 + x / (a.live + 0.056), 0, 1)) ** 2;
      shift += (ease(t) - ease(t - dt)) * a.step * f.face;
    } else if (f.act === 'dash') {
      shift += f.step * dt * (838 - (477 * f.age) / f.duration);
    }
    if (f.act === 'run') f.walk += dt;
    f.x = clamp(f.x + shift + f.vx * dt, 46, 722);
    f.vx *= Math.exp(-7 * dt);
    if (f.y || f.vy > 0) {
      f.y += f.vy * dt;
      f.vy -= 924 * dt;
      if (f.y <= 0) {
        f.y = f.vy = 0;
        this.send('land', f);
      }
    }
  }
  separate(p, e) {
    const d = e.x - p.x;
    if (Math.abs(d) >= 66 || Math.abs(e.y - p.y) > 86 || p.act === 'dash') return;
    const push = (66 - Math.abs(d)) * (Math.sign(d) || p.face);
    const weight = p.act === 'run' && e.act !== 'run' ? 0.8 : e.act === 'run' && p.act !== 'run' ? 0.2 : 0.5;
    p.x = clamp(p.x - push * weight, 46, 722);
    e.x = clamp(p.x + 66 * (Math.sign(d) || p.face), 46, 722);
    p.x = e.x - 66 * (Math.sign(d) || p.face);
  }
  impact(f, t, a) {
    const dir = Math.sign(t.x - f.x) || f.face;
    if (t.act === 'block' && t.face === -dir) {
      if (t.guardWindow > 0) {
        this.set(f, 'stun', 0.82);
        f.vx = -dir * 218;
        this.set(t, 'idle');
        t.invul = 0.15;
        t.parryCD = 0;
        this.gain(t, 32);
        this.stats.parries++;
        this.freeze = 0.113;
        this.send('parry', t, f);
        return;
      }
      if (!a.ult) {
        t.vx = dir * (a.armor ? 275 : 148);
        t.hp = Math.max(1, t.hp - (a.armor ? 6 : 1));
        if (a.armor) this.set(t, 'recoil', 0.31);
        if (t.id) {
          this.plan.follow = true;
          this.plan.defend = 0;
          this.plan.back = 0;
          this.set(f, 'recoil', 0.48);
          f.chain = 0;
        }
        this.gain(t, 6);
        this.gain(f, 4);
        this.freeze = 0.047;
        this.send('guard', t, f);
        return;
      }
    }
    const armor = t.act === 'cast' || (attacks[t.attack]?.armor && t.age < attacks[t.attack].wind);
    const damage =
      armor && !a.ult
        ? Math.ceil(a.damage * 0.36)
        : Math.round(a.damage * (f.id && this.encounter ? this.encounter.power : 1));
    t.hp = Math.max(0, t.hp - damage);
    if (!armor || a.ult) {
      if (t.act === 'cast' && a.ult) this.hazards = [];
      this.set(t, 'hurt', a.stun);
      t.vx = dir * a.push;
      if (a.ult) {
        t.vy = 175;
        t.y = Math.max(t.y, 1);
      }
      if (t.id) this.plan.back = 0;
      t.chain = 0;
    }
    t.glow = 0.108;
    f.strikes = 0;
    t.strikes++;
    if (!a.ult) this.gain(f, f.id ? 14 : 8);
    this.gain(t, damage * 0.79);
    if (!f.id) {
      this.stats.comboTime = 0.89;
      this.stats.best = Math.max(this.stats.best, ++this.stats.combo);
    } else this.stats.combo = 0;
    this.freeze = a.ult ? 0.135 : a.damage > 10 ? 0.072 : 0.047;
    this.send('hit', t, f, { damage, armor, ult: a.ult });
  }
  conclude() {
    const [a, b] = this.units;
    const diff = a.hp * b.maxHp - b.hp * a.maxHp;
    this.winner = diff === 0 ? -1 : diff > 0 ? 0 : 1;
    this.hazards = [];
    if (this.winner >= 0) this.wins[this.winner]++;
    this.phase = 'finish';
    this.elapsed = 0;
    for (const f of this.units) {
      this.set(f, this.winner === f.id ? 'idle' : 'down');
      f.vx *= 0.55;
    }
    this.send('finish', this.winner);
  }
}
