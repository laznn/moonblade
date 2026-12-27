'use strict';

// Small synthesized percussion, plucked strings and blade sounds. No media requests.
class Soundtrack {
  constructor() {
    this.muted = false;
    try {
      this.muted = localStorage.getItem('moon-mute') === '1';
    } catch {}
    this.index = 0;
  }
  unlock() {
    if (this.muted || !window.AudioContext) return;
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext());
      this.main = ctx.createGain();
      this.main.gain.value = 0.42;
      this.main.connect(ctx.destination);
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = this.noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      this.next = 0;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  toggle() {
    this.muted = !this.muted;
    if (!this.muted) this.unlock();
    if (this.ctx) this.main.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.012);
    try {
      localStorage.setItem('moon-mute', Number(this.muted));
    } catch {}
    this.sfx('guard');
  }
  tone(hz, to, len, volume, kind = 'sine', offset = 0) {
    const ctx = this.ctx,
      t = ctx.currentTime + offset;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(volume, t + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, t + len);
    env.connect(this.main);
    let node, pitch;
    if (kind === 'noise') {
      node = ctx.createBufferSource();
      node.buffer = this.noise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 0.68;
      node.connect(filter);
      filter.connect(env);
      pitch = filter.frequency;
    } else {
      node = ctx.createOscillator();
      node.type = kind;
      node.connect(env);
      pitch = node.frequency;
    }
    pitch.setValueAtTime(hz, t);
    pitch.exponentialRampToValueAtTime(to, t + len * 0.86);
    node.start(t);
    node.stop(t + len);
  }
  pluck(hz, v, offset = 0) {
    this.tone(hz * 1.01, hz, 0.84, v, 'triangle', offset);
    this.tone(hz * 2, hz * 2.01, 0.47, v * 0.44, 'sine', offset);
    this.tone(hz * 3, hz * 3, 0.13, v * 0.34, 'triangle', offset);
    this.tone(hz * 5, hz * 5, 0.065, v * 0.34, 'noise', offset);
  }
  drum(v, delay = 0) {
    this.tone(149, 45, 0.46, v, 'sine', delay);
    this.tone(276, 72, 0.24, v * 0.47, 'triangle', delay);
    this.tone(900, 116, 0.185, v * 0.64, 'noise', delay);
  }
  music(intense) {
    if (!this.ctx || this.muted || this.ctx.currentTime < this.next) return;
    const i = this.index++ % 64;
    const level = Number(intense) || 0;
    this.next = this.ctx.currentTime + (level === 2 ? 0.127 : level ? 0.146 : 0.173);
    if (i % 8 === 0 || i % 16 === 11 || (level && i % 8 === 6) || (level === 2 && i % 8 === 3))
      this.drum(i % 8 ? 0.12 : 0.23);
    if (i % 4 === 2) this.tone(3200, 630, 0.14, 0.054, 'noise');
    if (i % 16 === 0) this.tone(73.4, 73.4, 2.65, 0.094, 'triangle');
    if (level === 2 && i % 16 === 8) this.tone(185, 92, 0.3, 0.2, 'triangle');
    const n = [146.83, 220, 293.66, 329.63, 349.23, 440, 523.25, 587.33];
    const notes = [
      2,
      ,
      5,
      4,
      ,
      2,
      ,
      1,
      0,
      ,
      ,
      1,
      2,
      ,
      ,
      ,
      2,
      ,
      4,
      5,
      ,
      ,
      6,
      5,
      4,
      ,
      2,
      ,
      ,
      1,
      ,
      ,
      0,
      ,
      1,
      ,
      ,
      2,
      ,
      4,
      5,
      ,
      ,
      ,
      4,
      ,
      2,
      1,
      2,
      ,
      ,
      5,
      ,
      7,
      ,
      6,
      5,
      ,
      4,
      ,
      2,
      ,
      ,
      1,
    ];
    if (notes[i] != null) this.pluck(n[notes[i]], 0.085);
  }
  sfx(name, unit, data) {
    if (this.muted || !this.ctx) return;
    switch (name) {
      case 'start':
      case 'round':
        this.drum(0.53);
        this.pluck(293, 0.2);
        this.pluck(440, 0.19, 0.11);
        break;
      case 'swing':
        this.tone(560, 6700, 0.157, 0.34, 'noise');
        this.tone(922, 146, 0.16, 0.2, 'triangle');
        break;
      case 'hit':
        if (data?.grab) {
          this.drum(0.72);
          this.tone(190, 48, 0.46, 0.5, 'sawtooth');
          this.tone(2400, 320, 0.3, 0.4, 'noise');
          break;
        }
        if (data?.key === 'execute') {
          this.drum(0.84);
          this.tone(120, 40, 0.95, 0.44, 'sawtooth');
          this.tone(3400, 260, 0.42, 0.5, 'noise');
          [880, 1320, 1980].forEach((h, i) => this.tone(h, h, 0.9, 0.26 / (i + 1), 'triangle'));
          break;
        }
        this.drum(data?.ult ? 0.78 : 0.62);
        this.tone(3600, 488, data?.ult ? 0.38 : 0.28, data?.ult ? 0.66 : 0.56, 'noise');
        this.tone(860, 68, 0.16, 0.28, 'sawtooth');
        if (data?.key === 'counter' || data?.key === 'chargeMax')
          [1320, 1980, 2960].forEach((h, i) => this.tone(h, h * 1.004, 0.42, 0.24 / (i + 1), 'triangle'));
        break;
      case 'parry':
      case 'guard':
        this.tone(5400, 950, 0.17, 0.45, 'noise');
        [1108, 1661, 2751, 4465].forEach((h, i) =>
          this.tone(h, h * 0.998, name === 'parry' ? 0.92 : 0.34, 0.27 / (i + 1)),
        );
        break;
      case 'guardbreak':
        this.drum(0.7);
        this.tone(1800, 120, 0.36, 0.5, 'noise');
        this.tone(320, 70, 0.34, 0.36, 'sawtooth');
        break;
      case 'clash':
        this.tone(4600, 1400, 0.22, 0.5, 'noise');
        [1660, 2490, 3320, 4980].forEach((h, i) => this.tone(h, h * 0.994, 0.5, 0.24 / (i + 1)));
        this.drum(0.5);
        break;
      case 'perceive':
        this.tone(5200, 900, 0.2, 0.52, 'noise');
        [1318, 1976, 2637, 3951].forEach((h, i) => this.tone(h, h * 1.002, i ? 0.7 : 1.0, 0.3 / (i + 1)));
        this.drum(0.62);
        break;
      case 'stagger':
        this.drum(0.84);
        this.tone(160, 42, 0.85, 0.46, 'sawtooth');
        this.tone(3200, 240, 0.5, 0.42, 'noise');
        this.pluck(392, 0.24, 0.14);
        break;
      case 'evade':
        this.tone(900, 4200, 0.16, 0.24, 'noise');
        this.pluck(988, 0.16);
        break;
      case 'tired':
        this.tone(180, 90, 0.16, 0.2, 'triangle');
        break;
      case 'revive':
      case 'dummyReset':
        this.pluck(660, 0.14);
        break;
      case 'chargeStart':
        this.tone(240, 520, 0.3, 0.14, 'triangle');
        break;
      case 'feint':
        this.tone(700, 2600, 0.1, 0.14, 'noise');
        break;
      case 'blink':
        this.tone(2400, 180, 0.26, 0.34, 'noise');
        this.tone(620, 220, 0.24, 0.18, 'triangle');
        break;
      case 'slam':
        this.drum(0.66);
        this.tone(120, 46, 0.42, 0.42, 'sine');
        this.tone(2200, 160, 0.3, 0.3, 'noise');
        break;
      case 'charge':
      case 'charged':
        this.pluck(660, 0.18);
        this.pluck(880, 0.2, 0.1);
        break;
      case 'jump':
      case 'land':
        this.tone(454, 132, 0.18, 0.23, 'noise');
        break;
      case 'dash':
        this.tone(2120, 230, 0.21, 0.38, 'noise');
        break;
      case 'awaken':
        this.drum(0.64);
        this.drum(0.54, 0.22);
        this.drum(0.54, 0.38);
        this.tone(230, 73, 1.25, 0.32, 'triangle');
        this.pluck(440, 0.18, 0.4);
        this.pluck(659, 0.2, 0.56);
        if (data?.final) {
          this.drum(0.7, 0.6);
          this.tone(116, 38, 1.8, 0.4, 'sawtooth');
          this.pluck(880, 0.22, 0.72);
          this.pluck(1174, 0.2, 0.9);
        }
        break;
      case 'cast':
        this.tone(210, 740, 0.62, 0.18, 'triangle');
        this.pluck(587, 0.22);
        break;
      case 'eruption':
        this.drum(0.36);
        this.tone(2800, 124, 0.43, 0.34, 'noise');
        break;
      case 'warning':
      case 'super':
        this.tone(75, 579, 0.59, 0.26, 'triangle');
        this.tone(630, 4810, 0.5, 0.23, 'noise');
        this.drum(0.44);
        break;
      case 'finish':
        this.drum(0.58);
        this.drum(0.54, 0.174);
        this.tone(138, 44, 1.2, 0.41);
        break;
      case 'over':
        (unit === 0 ? [294, 440, 587, 880] : [349, 330, 220, 147]).forEach((h, i) =>
          this.pluck(h, 0.25, i * 0.17),
        );
        break;
    }
  }
}
