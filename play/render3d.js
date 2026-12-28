'use strict';
(function () {
  // ============================================================================
  // 刃月 · 月下对决 — Stage3D : procedural WebGL2 3D renderer (single file)
  // ============================================================================
  const PI = Math.PI,
    TAU = Math.PI * 2;
  const clamp = (n, a, b) => (n < a ? a : n > b ? b : n);
  const lerp = (a, b, t) => a + (b - a) * t;
  const sat = (n) => clamp(n, 0, 1);
  const smooth = (a, b, x) => {
    const t = sat((x - a) / (b - a || 1e-6));
    return t * t * (3 - 2 * t);
  };
  const easeOut = (t) => 1 - (1 - sat(t)) ** 2;
  const easeIn = (t) => sat(t) ** 2;
  const easeInOut = (t) => {
    t = sat(t);
    return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
  };
  const finite = (n, f = 0) => (Number.isFinite(n) ? n : f);

  // ---- deterministic PRNG -----------------------------------------------------
  function prng(seed) {
    let s = seed >>> 0 || 1;
    return () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return ((s >>> 0) / 4294967296);
    };
  }
  const hash1 = (n) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  // ---- colour helpers (sRGB hex -> linear working space) ----------------------
  const s2l = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  function hexLin(h, mul = 1) {
    h = String(h || '#ffffff').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [
      s2l(parseInt(h.slice(0, 2), 16) / 255) * mul,
      s2l(parseInt(h.slice(2, 4), 16) / 255) * mul,
      s2l(parseInt(h.slice(4, 6), 16) / 255) * mul,
    ];
  }
  const colMul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const colMix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const colAdd = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  function hexLinDark(h, mul = 1) {
    const c = hexLin(h, mul);
    return [c[0], c[1], c[2]];
  }

  // ---- tiny vec3 / mat4 math --------------------------------------------------
  const v3 = (x = 0, y = 0, z = 0) => [x, y, z];
  const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const vmul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const vlen = (a) => Math.hypot(a[0], a[1], a[2]) || 1e-9;
  const vnorm = (a) => {
    const l = vlen(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  const vlerp = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  const M4 = {
    ident: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
    mul(a, b) {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++) {
        const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
        o[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
        o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
        o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
        o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
      }
      return o;
    },
    trans(x, y, z) {
      const m = M4.ident();
      m[12] = x;
      m[13] = y;
      m[14] = z;
      return m;
    },
    scale(x, y, z) {
      const m = M4.ident();
      m[0] = x;
      m[5] = y;
      m[10] = z;
      return m;
    },
    rotX(a) {
      const m = M4.ident(), c = Math.cos(a), s = Math.sin(a);
      m[5] = c;
      m[6] = s;
      m[9] = -s;
      m[10] = c;
      return m;
    },
    rotY(a) {
      const m = M4.ident(), c = Math.cos(a), s = Math.sin(a);
      m[0] = c;
      m[2] = -s;
      m[8] = s;
      m[10] = c;
      return m;
    },
    rotZ(a) {
      const m = M4.ident(), c = Math.cos(a), s = Math.sin(a);
      m[0] = c;
      m[1] = s;
      m[4] = -s;
      m[5] = c;
      return m;
    },
    // T * Ry * Rx * Rz * S  (convenient for primitives / props)
    trs(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
      let m = M4.trans(x, y, z);
      if (ry) m = M4.mul(m, M4.rotY(ry));
      if (rx) m = M4.mul(m, M4.rotX(rx));
      if (rz) m = M4.mul(m, M4.rotZ(rz));
      if (sx !== 1 || sy !== 1 || sz !== 1) m = M4.mul(m, M4.scale(sx, sy, sz));
      return m;
    },
    // align local +Y from a to b, radius r (non-uniform x/z optional)
    alignY(a, b, r = 1, rz = 1) {
      const d = vsub(b, a);
      const len = vlen(d) || 1e-5;
      const y = [d[0] / len, d[1] / len, d[2] / len];
      let x = vcross(y, [0, 0, 1]);
      if (vlen(x) < 0.01) x = [1, 0, 0];
      x = vnorm(x);
      const z = vnorm(vcross(x, y));
      const m = M4.ident();
      m[0] = x[0] * r;
      m[1] = x[1] * r;
      m[2] = x[2] * r;
      m[4] = y[0] * len;
      m[5] = y[1] * len;
      m[6] = y[2] * len;
      m[8] = z[0] * (r * rz);
      m[9] = z[1] * (r * rz);
      m[10] = z[2] * (r * rz);
      const mid = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5];
      m[12] = mid[0];
      m[13] = mid[1];
      m[14] = mid[2];
      return m;
    },
    perspective(fovy, aspect, near, far) {
      const f = 1 / Math.tan(fovy / 2);
      const m = new Float32Array(16);
      m[0] = f / aspect;
      m[5] = f;
      m[10] = (far + near) / (near - far);
      m[11] = -1;
      m[14] = (2 * far * near) / (near - far);
      return m;
    },
    ortho(l, r, b, t, n, f) {
      const m = new Float32Array(16);
      m[0] = 2 / (r - l);
      m[5] = 2 / (t - b);
      m[10] = -2 / (f - n);
      m[12] = -(r + l) / (r - l);
      m[13] = -(t + b) / (t - b);
      m[14] = -(f + n) / (f - n);
      m[15] = 1;
      return m;
    },
    lookAt(eye, target, up) {
      const z = vnorm(vsub(eye, target));
      const x = vnorm(vcross(up, z));
      const y = vcross(z, x);
      const m = M4.ident();
      m[0] = x[0];
      m[1] = y[0];
      m[2] = z[0];
      m[4] = x[1];
      m[5] = y[1];
      m[6] = z[1];
      m[8] = x[2];
      m[9] = y[2];
      m[10] = z[2];
      m[12] = -vdot(x, eye);
      m[13] = -vdot(y, eye);
      m[14] = -vdot(z, eye);
      return m;
    },
    invert(m) {
      const inv = new Float32Array(16);
      const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
      const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
      const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
      const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
      const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
      const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
      const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
      const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
      let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
      if (!det) return M4.ident();
      det = 1 / det;
      inv[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
      inv[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
      inv[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
      inv[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
      inv[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
      inv[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
      inv[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
      inv[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
      inv[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
      inv[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
      inv[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
      inv[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
      inv[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
      inv[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
      inv[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
      inv[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
      return inv;
    },
    point(m, p) {
      const x = p[0], y = p[1], z = p[2];
      return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
    },
    // Transform a direction by the inverse-transpose (cofactor) of the upper 3x3.
    normal(m, n) {
      const a00 = m[0], a01 = m[4], a02 = m[8];
      const a10 = m[1], a11 = m[5], a12 = m[9];
      const a20 = m[2], a21 = m[6], a22 = m[10];
      const c00 = a11 * a22 - a12 * a21;
      const c01 = -(a10 * a22 - a12 * a20);
      const c02 = a10 * a21 - a11 * a20;
      const c10 = -(a01 * a22 - a02 * a21);
      const c11 = a00 * a22 - a02 * a20;
      const c12 = -(a00 * a21 - a01 * a20);
      const c20 = a01 * a12 - a02 * a11;
      const c21 = -(a00 * a12 - a02 * a10);
      const c22 = a00 * a11 - a01 * a10;
      const x = c00 * n[0] + c10 * n[1] + c20 * n[2];
      const y = c01 * n[0] + c11 * n[1] + c21 * n[2];
      const z = c02 * n[0] + c12 * n[1] + c22 * n[2];
      const l = Math.hypot(x, y, z) || 1;
      return [x / l, y / l, z / l];
    },
  };

  // ---- stage theme tables -----------------------------------------------------
  // Every colour is authored in sRGB for sanity and converted to linear at init.
  const THEMES = [
    {
      name: '枫月台',
      key: 'maple',
      sky: { top: '#100417', mid: '#300a2b', horizon: '#901737', glow: '#ff7a45', cloud: '#c93b48', cloudDark: '#2c0b24', moon: '#fff0c4', moonGlow: '#ffae5e', stars: 0.55, clouds: 0.46, moonSize: 0.108, moonX: 0.01, moonY: 0.305, gain: 1.04, eclipse: 0, aurora: 0, lightning: 0, rays: 0.85, flare: 0.9 },
      light: { sun: '#ffe7cd', sunI: 2.25, skyAmb: '#6d569c', gndAmb: '#5a2233', rim: '#ffc08a', rimI: 1.0, exposure: 0.96, fog: '#5c1d3c', fogDensity: 0.0115, fogHeight: 0.13, shadow: 0.86 },
      ground: { type: 0, base: '#2c0c11', alt: '#681b20', accent: '#ff8448', grout: '#0b0406', gloss: 0.55, metal: 0.04 },
      weather: 'maple',
      mounts: ['#35112f', '#55173c', '#792044'],
      pal: { wood: '#3c161c', wood2: '#5c2024', roof: '#24101b', roof2: '#401522', trim: '#e0a45c', stone: '#3a2a30', leaf1: '#ff4d3d', leaf2: '#ff8a4a', leaf3: '#c51f36', glow: '#ffb35e', accent: '#ff7654' },
      lanterns: [[-10.8, 5.7, -4.2, '#ffb05c'], [11.4, 6.4, -3.0, '#ff7a52']],
      mist: '#ff9a6e',
      extra: '',
    },
    {
      name: '幽篁谷',
      key: 'bamboo',
      sky: { top: '#031716', mid: '#0a3830', horizon: '#1b6a50', glow: '#8dffc0', cloud: '#2f8a72', cloudDark: '#08251f', moon: '#e2ffe8', moonGlow: '#7dffc9', stars: 0.55, clouds: 0.42, moonSize: 0.07, moonX: -0.12, moonY: 0.245, gain: 1.0, eclipse: 0, aurora: 0.15, lightning: 0, rays: 0.72, flare: 0.65 },
      light: { sun: '#cdffe0', sunI: 2.05, skyAmb: '#3f8d83', gndAmb: '#173d30', rim: '#8dffd0', rimI: 0.85, exposure: 0.97, fog: '#195748', fogDensity: 0.019, fogHeight: 0.11, shadow: 0.78 },
      ground: { type: 1, base: '#2e4537', alt: '#425a42', accent: '#7dffb8', grout: '#14241c', gloss: 0.32, metal: 0.04 },
      weather: 'bamboo',
      mounts: ['#0a2c28', '#0e3e35', '#155346'],
      pal: { wood: '#254234', wood2: '#345c46', roof: '#162a25', roof2: '#213b32', trim: '#c9b46a', stone: '#33483d', leaf1: '#73f7a2', leaf2: '#b8ff8a', leaf3: '#2a9a63', glow: '#9cffd2', accent: '#53ffba' },
      lanterns: [[-9.6, 4.4, -3.2, '#b8ff9a'], [9.8, 4.9, -3.5, '#8dffd0']],
      mist: '#8dffda',
      extra: '',
    },
    {
      name: '雪见神社',
      key: 'snow',
      sky: { top: '#0a142b', mid: '#253f68', horizon: '#6f8fbb', glow: '#d7ecff', cloud: '#9eb6d4', cloudDark: '#1e2c4b', moon: '#f2fbff', moonGlow: '#bcd9ff', stars: 0.85, clouds: 0.5, moonSize: 0.075, moonX: 0.17, moonY: 0.24, gain: 1.05, eclipse: 0, aurora: 0.25, lightning: 0, rays: 0.68, flare: 0.6 },
      light: { sun: '#dcecff', sunI: 2.15, skyAmb: '#5f7ca8', gndAmb: '#2d3c58', rim: '#bfe0ff', rimI: 0.9, exposure: 0.97, fog: '#8ba6cc', fogDensity: 0.018, fogHeight: 0.1, shadow: 0.72 },
      ground: { type: 2, base: '#b9c9de', alt: '#e3edf8', accent: '#7eafff', grout: '#60789a', gloss: 0.42, metal: 0.03 },
      weather: 'snow',
      mounts: ['#263a5c', '#3d567a', '#5b7799'],
      pal: { wood: '#5a2a2a', wood2: '#8a3b32', roof: '#202a3e', roof2: '#313f59', trim: '#e8c37a', stone: '#7186a0', leaf1: '#e9f3ff', leaf2: '#a9c4e2', leaf3: '#314f72', glow: '#ffd9a0', accent: '#80eaff' },
      lanterns: [[-9.2, 4.6, -3.6, '#ffd0a0'], [10.2, 5.4, -3.2, '#a8d8ff']],
      mist: '#c4dbf5',
      extra: '',
    },
    {
      name: '惊雷渡',
      key: 'storm',
      sky: { top: '#090616', mid: '#261343', horizon: '#4b2a78', glow: '#b27cff', cloud: '#3a2260', cloudDark: '#120a24', moon: '#e6d6ff', moonGlow: '#b38cff', stars: 0.2, clouds: 0.88, moonSize: 0.066, moonX: 0.19, moonY: 0.285, gain: 1.06, eclipse: 0, aurora: 0, lightning: 1, rays: 0.35, flare: 0.45 },
      light: { sun: '#d7c2ff', sunI: 1.95, skyAmb: '#53458f', gndAmb: '#231a40', rim: '#c6a4ff', rimI: 0.88, exposure: 0.98, fog: '#3f2c6d', fogDensity: 0.021, fogHeight: 0.15, shadow: 0.7 },
      ground: { type: 3, base: '#1c192b', alt: '#3a3150', accent: '#b58cff', grout: '#0a0813', gloss: 0.95, metal: 0.12 },
      weather: 'storm',
      mounts: ['#1a1230', '#2b1c4b', '#3d2a63'],
      pal: { wood: '#1d172e', wood2: '#2f2748', roof: '#171226', roof2: '#2b2144', trim: '#b990ff', stone: '#2c2740', leaf1: '#3b2a66', leaf2: '#b38cff', leaf3: '#18122b', glow: '#c4a8ff', accent: '#cf9aff' },
      lanterns: [[-9.8, 5.0, -3.8, '#ff5a6a'], [10.4, 5.8, -3.0, '#b48cff']],
      mist: '#6f5aa8',
      extra: '',
    },
    {
      name: '焚城关',
      key: 'fire',
      sky: { top: '#160607', mid: '#4e130f', horizon: '#c24117', glow: '#ff9a3c', cloud: '#69261d', cloudDark: '#1f0908', moon: '#ffd5a0', moonGlow: '#ff7d2e', stars: 0.12, clouds: 0.75, moonSize: 0.092, moonX: 0.02, moonY: 0.3, gain: 1.04, eclipse: 0, aurora: 0, lightning: 0, rays: 0.5, flare: 0.7 },
      light: { sun: '#ffb374', sunI: 2.3, skyAmb: '#8a4a3e', gndAmb: '#4d1d12', rim: '#ff8a3c', rimI: 1.0, exposure: 0.96, fog: '#732d18', fogDensity: 0.017, fogHeight: 0.18, shadow: 0.78 },
      ground: { type: 4, base: '#251a1a', alt: '#3b2622', accent: '#ff7a2a', grout: '#0e0808', gloss: 0.38, metal: 0.05 },
      weather: 'embers',
      mounts: ['#260f10', '#3c1713', '#571e17'],
      pal: { wood: '#2d1612', wood2: '#4a241b', roof: '#1a0d0d', roof2: '#321613', trim: '#ffb05a', stone: '#3a2723', leaf1: '#ff7a2a', leaf2: '#ffd06a', leaf3: '#8a2a1a', glow: '#ff9b3c', accent: '#ff9248' },
      lanterns: [[-10.2, 5.2, -3.8, '#ff8a3c'], [10.6, 6.0, -3.0, '#ffb45a']],
      mist: '#ff8f5a',
      extra: '',
    },
    {
      name: '蚀日天宫',
      key: 'eclipse',
      sky: { top: '#100826', mid: '#32133f', horizon: '#7a3560', glow: '#ffc45c', cloud: '#8a5a86', cloudDark: '#271332', moon: '#fff1bc', moonGlow: '#ffc45c', stars: 0.7, clouds: 0.5, moonSize: 0.095, moonX: 0.0, moonY: 0.3, gain: 1.08, eclipse: 1, aurora: 0.35, lightning: 0, rays: 1.0, flare: 1.0 },
      light: { sun: '#ffe0a2', sunI: 2.2, skyAmb: '#6c4c91', gndAmb: '#3c2640', rim: '#ffd27a', rimI: 0.92, exposure: 0.96, fog: '#5a2f6b', fogDensity: 0.015, fogHeight: 0.13, shadow: 0.82 },
      ground: { type: 5, base: '#252036', alt: '#34304b', accent: '#ffd27a', grout: '#141020', gloss: 0.78, metal: 0.32 },
      weather: 'motes',
      mounts: ['#2b1840', '#42245a', '#5c3474'],
      pal: { wood: '#3a1a3e', wood2: '#5b2a57', roof: '#1b1027', roof2: '#3a1e46', trim: '#ffd27a', stone: '#3a2d4a', leaf1: '#ffd27a', leaf2: '#ff9b6a', leaf3: '#6a3a86', glow: '#ffd88a', accent: '#ffc559' },
      lanterns: [[-10.4, 6.6, -4.6, '#ffd27a'], [10.6, 6.8, -4.2, '#ffb86a']],
      mist: '#ffd9a8',
      extra: '',
    },
    {
      name: '无间渊',
      key: 'abyss',
      sky: { top: '#070411', mid: '#1d0b2e', horizon: '#4a1845', glow: '#ff4f8a', cloud: '#55254f', cloudDark: '#160a22', moon: '#ffd8e8', moonGlow: '#ff5a9a', stars: 0.5, clouds: 0.62, moonSize: 0.085, moonX: 0.14, moonY: 0.27, gain: 1.02, eclipse: 0.55, aurora: 0.3, lightning: 0, rays: 0.62, flare: 0.75 },
      light: { sun: '#ffb3d0', sunI: 2.0, skyAmb: '#69508a', gndAmb: '#381c3a', rim: '#8fe6ff', rimI: 0.9, exposure: 0.97, fog: '#3e1e4c', fogDensity: 0.023, fogHeight: 0.16, shadow: 0.74 },
      ground: { type: 6, base: '#14101c', alt: '#221a30', accent: '#ff5a8a', grout: '#07050b', gloss: 0.86, metal: 0.18 },
      weather: 'abyss',
      mounts: ['#1a102c', '#2c1a42', '#43245a'],
      pal: { wood: '#201528', wood2: '#33203e', roof: '#130d1b', roof2: '#261833', trim: '#ff8a6a', stone: '#2a2133', leaf1: '#ff5a8a', leaf2: '#7fe8ff', leaf3: '#6a2a5a', glow: '#ff9a72', accent: '#ffb15c' },
      lanterns: [[-10.6, 5.6, -4.2, '#ff5a8a'], [10.8, 6.2, -3.6, '#6fe8ff']],
      mist: '#ff7aa8',
      extra: '',
    },
    {
      name: '太虚之巅',
      key: 'celestial',
      sky: { top: '#080a28', mid: '#251a52', horizon: '#6b4b7e', glow: '#ffe08a', cloud: '#b99cc4', cloudDark: '#2a1a42', moon: '#fff3c2', moonGlow: '#ffd87a', stars: 1.0, clouds: 0.42, moonSize: 0.112, moonX: 0.0, moonY: 0.285, gain: 1.13, eclipse: 1, aurora: 0.65, lightning: 0.4, rays: 1.15, flare: 1.15 },
      light: { sun: '#ffedbc', sunI: 2.15, skyAmb: '#7b6ca8', gndAmb: '#4c3b4c', rim: '#ffe6a0', rimI: 0.9, exposure: 0.93, fog: '#71608f', fogDensity: 0.014, fogHeight: 0.12, shadow: 0.84 },
      ground: { type: 7, base: '#b8a88d', alt: '#e8dcc2', accent: '#ffe08a', grout: '#6f5f52', gloss: 0.68, metal: 0.34 },
      weather: 'stars',
      mounts: ['#2c2550', '#3f3766', '#61547f'],
      pal: { wood: '#3b2a52', wood2: '#57406e', roof: '#1a1636', roof2: '#2d2854', trim: '#fff0a8', stone: '#b6a98e', leaf1: '#ffe08a', leaf2: '#fff6cf', leaf3: '#8f7fc0', glow: '#fff0a8', accent: '#ffd86a' },
      lanterns: [[-10.6, 7.0, -4.8, '#ffe6a0'], [10.8, 7.2, -4.2, '#ffd27a']],
      mist: '#fff0c8',
      extra: '',
    },
    {
      name: '三途川',
      key: 'sanzu',
      sky: { top: '#07040c', mid: '#2a0a18', horizon: '#94162c', glow: '#ff6a4a', cloud: '#5a1024', cloudDark: '#160610', moon: '#f2fff4', moonGlow: '#a8ffd8', stars: 0.42, clouds: 0.7, moonSize: 0.144, moonX: 0.36, moonY: 0.26, gain: 1.02, eclipse: 0, aurora: 0, lightning: 0, rays: 0.3, flare: 0.55 },
      light: { sun: '#ffe0d0', sunI: 2.0, skyAmb: '#7a3a54', gndAmb: '#3a1a22', rim: '#ff8a6a', rimI: 0.9, exposure: 0.96, fog: '#4a1524', fogDensity: 0.018, fogHeight: 0.14, shadow: 0.8 },
      ground: { type: 0, base: '#1e0810', alt: '#3a1018', accent: '#ff6a5a', grout: '#080408', gloss: 0.6, metal: 0.04 },
      weather: 'embers',
      mounts: ['#240a16', '#3a0e1c', '#521222'],
      pal: { wood: '#2a1016', wood2: '#3e1820', roof: '#180a10', roof2: '#2a1018', trim: '#ffb070', stone: '#2a1c20', leaf1: '#ff2e44', leaf2: '#ff7a5a', leaf3: '#8affc0', glow: '#ffd27a', accent: '#ff5a4a' },
      lanterns: [[-10.4, 5.4, -4.0, '#ffd27a'], [10.6, 6.0, -3.4, '#a8ffd8']],
      mist: '#ff8a7a',
      extra: '',
    },
    {
      name: '黑铁狱',
      key: 'iron',
      sky: { top: '#04070c', mid: '#0c141e', horizon: '#5a2414', glow: '#ff7a2a', cloud: '#2a2626', cloudDark: '#0a0c10', moon: '#ffd8a0', moonGlow: '#ff7a2a', stars: 0, clouds: 0.9, moonSize: 0.06, moonX: 0.0, moonY: 0.44, gain: 1.0, eclipse: 0, aurora: 0, lightning: 0, rays: 0.2, flare: 0.7 },
      light: { sun: '#ffcf9a', sunI: 2.15, skyAmb: '#3a4658', gndAmb: '#4a2418', rim: '#ff9a4a', rimI: 1.0, exposure: 0.97, fog: '#2a1c16', fogDensity: 0.022, fogHeight: 0.18, shadow: 0.72 },
      ground: { type: 4, base: '#161e26', alt: '#232c36', accent: '#ff8a3a', grout: '#06080a', gloss: 0.5, metal: 0.6 },
      weather: 'embers',
      mounts: ['#0c1016', '#161e28', '#241c1c'],
      pal: { wood: '#1a222c', wood2: '#2a3644', roof: '#0c1016', roof2: '#1a222c', trim: '#ffb060', stone: '#2a3440', leaf1: '#ff8a2a', leaf2: '#ffd06a', leaf3: '#3a4656', glow: '#ffb04a', accent: '#ff8a3a' },
      lanterns: [[-10.2, 5.2, -3.8, '#ff8a3a'], [10.6, 6.0, -3.2, '#ffb45a']],
      mist: '#ff9a5a',
      extra: '',
    },
    {
      name: '镜月湖',
      key: 'mirror',
      sky: { top: '#080e24', mid: '#33447e', horizon: '#d0d8ff', glow: '#bfe4ff', cloud: '#6a7cb8', cloudDark: '#1c2650', moon: '#f8fdff', moonGlow: '#bfe4ff', stars: 0.9, clouds: 0.42, moonSize: 0.18, moonX: 0.0, moonY: 0.28, gain: 1.06, eclipse: 0, aurora: 0.35, lightning: 0, rays: 0.6, flare: 0.8 },
      light: { sun: '#e8f4ff', sunI: 2.05, skyAmb: '#7a88c0', gndAmb: '#3a4670', rim: '#cfe8ff', rimI: 0.9, exposure: 0.96, fog: '#8a9ad0', fogDensity: 0.016, fogHeight: 0.12, shadow: 0.74 },
      ground: { type: 2, base: '#9fb2d8', alt: '#d8e6ff', accent: '#88d8ff', grout: '#3a4a80', gloss: 0.9, metal: 0.12 },
      weather: 'snow',
      mounts: ['#2c3868', '#4c5c96', '#7a8cc4'],
      pal: { wood: '#2a345e', wood2: '#46548a', roof: '#1a2040', roof2: '#2a345e', trim: '#d8ecff', stone: '#8a9ac4', leaf1: '#e8f6ff', leaf2: '#9ab8ff', leaf3: '#4a5c96', glow: '#cfeaff', accent: '#8fe8ff' },
      lanterns: [[-10.0, 5.0, -3.8, '#e8f6ff'], [10.4, 5.6, -3.2, '#bfe8ff']],
      mist: '#d8e8ff',
      extra: '',
    },
    {
      name: '血枫林',
      key: 'bloodmaple',
      sky: { top: '#0a0308', mid: '#5a0a18', horizon: '#ff3a2a', glow: '#ffb060', cloud: '#8a1424', cloudDark: '#2a0810', moon: '#ffd0a0', moonGlow: '#ff3a1a', stars: 0.36, clouds: 0.74, moonSize: 0.174, moonX: 0.0, moonY: 0.3, gain: 1.02, eclipse: 0, aurora: 0, lightning: 0, rays: 0.5, flare: 0.7 },
      light: { sun: '#ffd0b0', sunI: 2.1, skyAmb: '#7a2a3a', gndAmb: '#4a141a', rim: '#ff6a4a', rimI: 1.0, exposure: 0.96, fog: '#5a1420', fogDensity: 0.02, fogHeight: 0.16, shadow: 0.8 },
      ground: { type: 0, base: '#2a0810', alt: '#4a0c16', accent: '#ff5a3a', grout: '#0a0306', gloss: 0.66, metal: 0.04 },
      weather: 'maple',
      mounts: ['#2a0812', '#4a0c1a', '#6a1020'],
      pal: { wood: '#180810', wood2: '#3a1016', roof: '#140508', roof2: '#2a0c10', trim: '#ffb060', stone: '#3a2020', leaf1: '#ff3a2a', leaf2: '#ffb040', leaf3: '#a81226', glow: '#ffb04a', accent: '#ff4a3a' },
      lanterns: [[-10.4, 5.2, -4.0, '#ff4a2a'], [10.8, 6.0, -3.2, '#ff9a4a']],
      mist: '#ff6a5a',
      extra: '',
    },
    {
      name: '铜雀台',
      key: 'bronze',
      sky: { top: '#041214', mid: '#124448', horizon: '#e0b05a', glow: '#ffe6a8', cloud: '#2a7a6e', cloudDark: '#0a2a2a', moon: '#f2fff0', moonGlow: '#7fe8c8', stars: 0.5, clouds: 0.5, moonSize: 0.14, moonX: 0.22, moonY: 0.27, gain: 1.05, eclipse: 0, aurora: 0, lightning: 0, rays: 0.6, flare: 0.8 },
      light: { sun: '#ffefc0', sunI: 2.15, skyAmb: '#4a8a80', gndAmb: '#3a4a34', rim: '#ffe08a', rimI: 0.95, exposure: 0.97, fog: '#3a6a60', fogDensity: 0.016, fogHeight: 0.13, shadow: 0.78 },
      ground: { type: 5, base: '#17443f', alt: '#1e5a52', accent: '#ffd166', grout: '#081a18', gloss: 0.7, metal: 0.55 },
      weather: 'motes',
      mounts: ['#1a4a44', '#2a645a', '#3a8072'],
      pal: { wood: '#1e5a54', wood2: '#2a7a70', roof: '#0e2c2a', roof2: '#1a4a46', trim: '#e8b45a', stone: '#3a8a78', leaf1: '#ffd166', leaf2: '#7fe8c8', leaf3: '#2a8a78', glow: '#ffe0a0', accent: '#ffd166' },
      lanterns: [[-10.4, 5.6, -4.0, '#ffe0a0'], [10.6, 6.2, -3.2, '#ffd880']],
      mist: '#ffe6b0',
      extra: '',
    },
    {
      name: '陨星原',
      key: 'meteor',
      sky: { top: '#0a0618', mid: '#3a1660', horizon: '#ffb45a', glow: '#ffd88a', cloud: '#6a2a8a', cloudDark: '#1a0c28', moon: '#fff0c0', moonGlow: '#ffb85a', stars: 1.0, clouds: 0.6, moonSize: 0.1, moonX: -0.28, moonY: 0.24, gain: 1.04, eclipse: 0, aurora: 0.8, lightning: 0, rays: 0.5, flare: 0.8 },
      light: { sun: '#ffe0b0', sunI: 2.1, skyAmb: '#6a4a8a', gndAmb: '#3a2840', rim: '#ffcf6a', rimI: 1.0, exposure: 0.97, fog: '#4a2a58', fogDensity: 0.018, fogHeight: 0.16, shadow: 0.76 },
      ground: { type: 6, base: '#221834', alt: '#2e2044', accent: '#ffb86a', grout: '#080512', gloss: 0.58, metal: 0.14 },
      weather: 'embers',
      mounts: ['#241436', '#3a224c', '#5a3468'],
      pal: { wood: '#2a2040', wood2: '#40325c', roof: '#160e24', roof2: '#2a1c3e', trim: '#ffcf6a', stone: '#3a3050', leaf1: '#ffb86a', leaf2: '#ff7ab0', leaf3: '#b06aff', glow: '#ffd88a', accent: '#ffb86a' },
      lanterns: [[-10.6, 5.8, -4.2, '#ffcf6a'], [10.8, 6.4, -3.4, '#ff8ac0']],
      mist: '#ffc08a',
      extra: '',
    },
    {
      name: '九幽鬼门',
      key: 'ghostgate',
      sky: { top: '#020607', mid: '#0a2a24', horizon: '#3affc8', glow: '#8affd8', cloud: '#145a4a', cloudDark: '#041210', moon: '#f0fff4', moonGlow: '#4affc0', stars: 0.35, clouds: 0.78, moonSize: 0.17, moonX: 0.0, moonY: 0.26, gain: 1.03, eclipse: 0, aurora: 0, lightning: 0, rays: 0.55, flare: 0.7 },
      light: { sun: '#d8fff0', sunI: 2.05, skyAmb: '#2a7a6a', gndAmb: '#0a2a24', rim: '#5affc8', rimI: 1.05, exposure: 0.96, fog: '#12443a', fogDensity: 0.022, fogHeight: 0.17, shadow: 0.74 },
      ground: { type: 7, base: '#0a1814', alt: '#10241e', accent: '#5affc8', grout: '#020604', gloss: 0.72, metal: 0.22 },
      weather: 'motes',
      mounts: ['#04100e', '#0a201c', '#123830'],
      pal: { wood: '#0c1e1a', wood2: '#1a3830', roof: '#081410', roof2: '#0c1e1a', trim: '#3affc8', stone: '#1a302a', leaf1: '#5affc8', leaf2: '#eaffd8', leaf3: '#1ab894', glow: '#5affc8', accent: '#5affc8' },
      lanterns: [[-10.4, 5.8, -4.2, '#5affc8'], [10.6, 6.4, -3.2, '#8affd8']],
      mist: '#7affd8',
      extra: '',
    },
    {
      name: '高天原',
      key: 'heaven',
      sky: { top: '#1a2048', mid: '#7a4a7e', horizon: '#ffd070', glow: '#fff4c8', cloud: '#e0a888', cloudDark: '#6a4058', moon: '#fffdf0', moonGlow: '#ffe0a8', stars: 0.7, clouds: 0.52, moonSize: 0.13, moonX: 0.2, moonY: 0.26, gain: 1.1, eclipse: 0, aurora: 0.45, lightning: 0, rays: 1.0, flare: 1.1 },
      light: { sun: '#fff4d0', sunI: 2.25, skyAmb: '#b08a8a', gndAmb: '#7a5a58', rim: '#ffe08a', rimI: 1.0, exposure: 0.95, fog: '#e0b890', fogDensity: 0.014, fogHeight: 0.12, shadow: 0.82 },
      ground: { type: 7, base: '#e8d4b8', alt: '#fff0d4', accent: '#ffd166', grout: '#a87868', gloss: 0.86, metal: 0.4 },
      weather: 'stars',
      mounts: ['#8a5878', '#c0887a', '#e0a888'],
      pal: { wood: '#b86a5a', wood2: '#e0a888', roof: '#8a4a52', roof2: '#b86a5a', trim: '#ffd166', stone: '#f4e6c8', leaf1: '#ffe08a', leaf2: '#fff8dc', leaf3: '#ffb86a', glow: '#fff0b8', accent: '#ffd166' },
      lanterns: [[-10.6, 6.2, -4.4, '#ffe6a0'], [10.8, 6.6, -3.8, '#ffd27a']],
      mist: '#fff0c8',
      extra: '',
    },
  ];
  function prepTheme(raw, index) {
    const t = Object.assign({}, raw, { index });
    const c = {};
    for (const grp of ['sky', 'light', 'ground']) {
      const o = (t[grp] = Object.assign({}, raw[grp]));
      for (const k in o) {
        if (typeof o[k] === 'string' && o[k][0] === '#') o[k] = hexLin(o[k]);
      }
    }
    for (const k in raw.pal) c[k] = hexLin(raw.pal[k]);
    t.pal = c;
    t.mounts = raw.mounts.map((h) => hexLin(h));
    t.lanterns = raw.lanterns.map(([x, y, z, h]) => ({ x, y, z, col: hexLin(h) }));
    t.mist = hexLin(raw.mist);
    return t;
  }
  const THEME_LIST = THEMES.map(prepTheme);

  // sun direction (surface -> light): upper-left-front so characters read well
  const SUN_DIR = vnorm([-0.46, 0.8, 0.42]);
  const RIM_DIR = vnorm([0.38, 0.34, -0.86]);

  // ============================================================================
  // Geometry : procedural primitive templates, mesh builders, stage architecture
  // ============================================================================
  class VBuf {
    constructor(stride, cap = 4096) {
      this.stride = stride;
      this.a = new Float32Array(cap * stride);
      this.n = 0;
    }
    reset() {
      this.n = 0;
    }
    ensure(count) {
      if (this.n + count > this.a.length) {
        let cap = Math.max(this.a.length * 2, this.n + count + 1024);
        const na = new Float32Array(cap);
        na.set(this.a.subarray(0, this.n));
        this.a = na;
      }
    }
    get count() {
      return this.n;
    }
  }

  // ---- primitive templates (unit-ish sizes, flat/smooth normals baked) --------
  function buildTemplates() {
    const T = {};
    // box: 1x1x1 centered
    {
      const faces = [
        [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
        [[-1, 0, 0], [0, 1, 0], [0, 0, -1]],
        [[0, 1, 0], [0, 0, 1], [1, 0, 0]],
        [[0, -1, 0], [0, 0, -1], [1, 0, 0]],
        [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
        [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
      ];
      const p = [], n = [], idx = [];
      faces.forEach(([N, U, V], f) => {
        const base = p.length / 3;
        for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          p.push(N[0] * 0.5 + U[0] * su * 0.5 + V[0] * sv * 0.5, N[1] * 0.5 + U[1] * su * 0.5 + V[1] * sv * 0.5, N[2] * 0.5 + U[2] * su * 0.5 + V[2] * sv * 0.5);
          n.push(N[0], N[1], N[2]);
        }
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      });
      T.box = { p: new Float32Array(p), n: new Float32Array(n), i: new Uint16Array(idx) };
    }
    // sphere (unit radius)
    {
      const seg = 11, rings = 7, p = [], n = [], idx = [];
      for (let y = 0; y <= rings; y++) {
        const v = y / rings, phi = v * PI;
        for (let x = 0; x <= seg; x++) {
          const u = x / seg, th = u * TAU;
          const px = Math.sin(phi) * Math.cos(th), py = Math.cos(phi), pz = Math.sin(phi) * Math.sin(th);
          p.push(px, py, pz);
          n.push(px, py, pz);
        }
      }
      for (let y = 0; y < rings; y++)
        for (let x = 0; x < seg; x++) {
          const a = y * (seg + 1) + x, b = a + seg + 1;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      T.sphere = { p: new Float32Array(p), n: new Float32Array(n), i: new Uint16Array(idx) };
    }
    // low-poly sphere (icosahedron-ish, smooth-ish) for rocks & foliage
    {
      const seg = 8, rings = 5, p = [], n = [], idx = [];
      for (let y = 0; y <= rings; y++) {
        const phi = (y / rings) * PI;
        for (let x = 0; x <= seg; x++) {
          const th = (x / seg) * TAU;
          const px = Math.sin(phi) * Math.cos(th), py = Math.cos(phi), pz = Math.sin(phi) * Math.sin(th);
          p.push(px, py, pz);
          n.push(px, py, pz);
        }
      }
      for (let y = 0; y < rings; y++)
        for (let x = 0; x < seg; x++) {
          const a = y * (seg + 1) + x, b = a + seg + 1;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      T.blob = { p: new Float32Array(p), n: new Float32Array(n), i: new Uint16Array(idx) };
    }
    // faceted icosahedron (flat normals)
    {
      const t = (1 + Math.sqrt(5)) / 2;
      let vs = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
      vs = vs.map((v) => vnorm(v));
      const fs = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
      const p = [], n = [];
      for (const [a, b, c] of fs) {
        const A = vs[a], B = vs[b], C = vs[c];
        const N = vnorm(vcross(vsub(B, A), vsub(C, A)));
        p.push(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2]);
        n.push(N[0], N[1], N[2], N[0], N[1], N[2], N[0], N[1], N[2]);
      }
      T.ico = { p: new Float32Array(p), n: new Float32Array(n), i: null };
    }
    // tapered cylinder along Y, height 1, bottom radius 1, top radius 0.72, caps
    {
      const seg = 10;
      for (const [name, topR, botR, capTop] of [['taper', 0.72, 1, true], ['cyl', 1, 1, true]]) {
        const p = [], n = [], idx = [];
        for (let i = 0; i <= seg; i++) {
          const th = (i / seg) * TAU, c = Math.cos(th), s = Math.sin(th);
          const ny = botR - topR;
          const nl = Math.hypot(c, ny, s) || 1;
          p.push(c * botR, -0.5, s * botR);
          n.push(c / nl, ny / nl, s / nl);
          p.push(c * topR, 0.5, s * topR);
          n.push(c / nl, ny / nl, s / nl);
        }
        for (let i = 0; i < seg; i++) {
          const a = i * 2;
          idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
        }
        // caps
        for (const [yy, rr, ny] of [[-0.5, botR, -1], [0.5, topR, 1]]) {
          if (yy > 0 && !capTop) continue;
          const base = p.length / 3;
          p.push(0, yy, 0);
          n.push(0, ny, 0);
          for (let i = 0; i <= seg; i++) {
            const th = (i / seg) * TAU;
            p.push(Math.cos(th) * rr, yy, Math.sin(th) * rr);
            n.push(0, ny, 0);
          }
          for (let i = 0; i < seg; i++) idx.push(base, base + 1 + i, base + 2 + i);
        }
        T[name] = { p: new Float32Array(p), n: new Float32Array(n), i: new Uint16Array(idx) };
      }
    }
    // cone: base radius 1 at y=-0.5, apex y=0.5
    {
      const seg = 12, p = [], n = [], idx = [];
      const slope = 1;
      for (let i = 0; i <= seg; i++) {
        const th = (i / seg) * TAU, c = Math.cos(th), s = Math.sin(th);
        const nl = Math.hypot(c, slope, s) || 1;
        p.push(c, -0.5, s);
        n.push((c * 1) / nl, slope / nl, (s * 1) / nl);
        p.push(0, 0.5, 0);
        n.push((c * 1) / nl, slope / nl, (s * 1) / nl);
      }
      for (let i = 0; i < seg; i++) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2);
      }
      const base = p.length / 3;
      p.push(0, -0.5, 0);
      n.push(0, -1, 0);
      for (let i = 0; i <= seg; i++) {
        const th = (i / seg) * TAU;
        p.push(Math.cos(th), -0.5, Math.sin(th));
        n.push(0, -1, 0);
      }
      for (let i = 0; i < seg; i++) idx.push(base, base + 1 + i, base + 2 + i);
      T.cone = { p: new Float32Array(p), n: new Float32Array(n), i: new Uint16Array(idx) };
    }
    // square pyramid: base [-.5,.5] at y=-.5, apex at y=.5, flat normals
    {
      const A = [-0.5, -0.5, 0.5], B = [0.5, -0.5, 0.5], C = [0.5, -0.5, -0.5], D = [-0.5, -0.5, -0.5], E = [0, 0.5, 0];
      const quads = [[A, B, E], [B, C, E], [C, D, E], [D, A, E], [A, D, C], [A, C, B]];
      const p = [], n = [];
      for (const [a, b, c] of quads) {
        let N = vnorm(vcross(vsub(b, a), vsub(c, a)));
        p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
        n.push(N[0], N[1], N[2], N[0], N[1], N[2], N[0], N[1], N[2]);
      }
      T.pyramid = { p: new Float32Array(p), n: new Float32Array(n), i: null };
    }
    // torus around Y axis, major radius 1, tube 0.24
    {
      const seg = 18, sides = 7, p = [], n = [], idx = [];
      for (let i = 0; i <= seg; i++) {
        const u = (i / seg) * TAU, cu = Math.cos(u), su = Math.sin(u);
        for (let j = 0; j <= sides; j++) {
          const v = (j / sides) * TAU, cv = Math.cos(v), sv = Math.sin(v);
          const r = 1 + 0.24 * cv;
          p.push(cu * r, 0.24 * sv, su * r);
          n.push(cu * cv, sv, su * cv);
        }
      }
      for (let i = 0; i < seg; i++)
        for (let j = 0; j < sides; j++) {
          const a = i * (sides + 1) + j, b = a + sides + 1;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      T.torus = { p: new Float32Array(p), n: new Float32Array(n), i: new Uint16Array(idx) };
    }
    return T;
  }
  let TEMPLATES = null;
  const TPL = () => (TEMPLATES || (TEMPLATES = buildTemplates()));

  // ---- lit mesh builder (interleaved pos3 nrm3 col3 mat4 = 13 floats) ---------
  class MB {
    constructor(cap = 8192) {
      this.buf = new VBuf(13, cap);
    }
    reset() {
      this.buf.reset();
    }
    get count() {
      return this.buf.n;
    }
    add(tpl, m, color, rough = 0.7, metal = 0, emis = 0, mode = 0) {
      const b = this.buf;
      const p = tpl.p, nrm = tpl.n, idx = tpl.i;
      const r = color[0], g = color[1], bl = color[2];
      const m0 = m[0], m1 = m[1], m2 = m[2], m4 = m[4], m5 = m[5], m6 = m[6], m8 = m[8], m9 = m[9], m10 = m[10], m12 = m[12], m13 = m[13], m14 = m[14];
      // cofactor matrix for normals
      const c00 = m5 * m10 - m6 * m9, c01 = -(m4 * m10 - m6 * m8), c02 = m4 * m9 - m5 * m8;
      const c10 = -(m1 * m10 - m2 * m9), c11 = m0 * m10 - m2 * m8, c12 = -(m0 * m9 - m1 * m8);
      const c20 = m1 * m6 - m2 * m5, c21 = -(m0 * m6 - m2 * m4), c22 = m0 * m5 - m1 * m4;
      const vertCount = p.length / 3;
      if (idx) {
        b.ensure(idx.length * 13);
        const a = b.a;
        let o = b.n;
        for (let k = 0; k < idx.length; k++) {
          const vi = idx[k] * 3;
          const x = p[vi], y = p[vi + 1], z = p[vi + 2];
          a[o++] = m0 * x + m4 * y + m8 * z + m12;
          a[o++] = m1 * x + m5 * y + m9 * z + m13;
          a[o++] = m2 * x + m6 * y + m10 * z + m14;
          const nx = nrm[vi], ny = nrm[vi + 1], nz = nrm[vi + 2];
          let ox = c00 * nx + c10 * ny + c20 * nz;
          let oy = c01 * nx + c11 * ny + c21 * nz;
          let oz = c02 * nx + c12 * ny + c22 * nz;
          const l = Math.hypot(ox, oy, oz) || 1;
          a[o++] = ox / l;
          a[o++] = oy / l;
          a[o++] = oz / l;
          a[o++] = r;
          a[o++] = g;
          a[o++] = bl;
          a[o++] = rough;
          a[o++] = metal;
          a[o++] = emis;
          a[o++] = mode;
        }
        b.n = o;
      } else {
        b.ensure(vertCount * 13);
        const a = b.a;
        let o = b.n;
        for (let vi = 0; vi < vertCount * 3; vi += 3) {
          const x = p[vi], y = p[vi + 1], z = p[vi + 2];
          a[o++] = m0 * x + m4 * y + m8 * z + m12;
          a[o++] = m1 * x + m5 * y + m9 * z + m13;
          a[o++] = m2 * x + m6 * y + m10 * z + m14;
          const nx = nrm[vi], ny = nrm[vi + 1], nz = nrm[vi + 2];
          let ox = c00 * nx + c10 * ny + c20 * nz;
          let oy = c01 * nx + c11 * ny + c21 * nz;
          let oz = c02 * nx + c12 * ny + c22 * nz;
          const l = Math.hypot(ox, oy, oz) || 1;
          a[o++] = ox / l;
          a[o++] = oy / l;
          a[o++] = oz / l;
          a[o++] = r;
          a[o++] = g;
          a[o++] = bl;
          a[o++] = rough;
          a[o++] = metal;
          a[o++] = emis;
          a[o++] = mode;
        }
        b.n = o;
      }
    }
    // raw lit vertex push (world-space)
    push(px, py, pz, nx, ny, nz, c, rough = 0.7, metal = 0, emis = 0, mode = 0) {
      const b = this.buf;
      b.ensure(13);
      const a = b.a;
      let o = b.n;
      a[o++] = px; a[o++] = py; a[o++] = pz;
      a[o++] = nx; a[o++] = ny; a[o++] = nz;
      a[o++] = c[0]; a[o++] = c[1]; a[o++] = c[2];
      a[o++] = rough; a[o++] = metal; a[o++] = emis; a[o++] = mode;
      b.n = o;
    }
  }

  // shorthand builders ----------------------------------------------------------
  const T = () => TPL();
  function box(mb, x, y, z, sx, sy, sz, c, rough = 0.72, metal = 0, emis = 0, ry = 0, rx = 0, rz = 0, mode = 0) {
    mb.add(T().box, M4.trs(x, y, z, rx, ry, rz, sx, sy, sz), c, rough, metal, emis, mode);
  }
  function ball(mb, x, y, z, sx, sy, sz, c, rough = 0.65, metal = 0, emis = 0, ry = 0, rx = 0, rz = 0, mode = 0) {
    mb.add(T().sphere, M4.trs(x, y, z, rx, ry, rz, sx, sy, sz), c, rough, metal, emis, mode);
  }
  function blob(mb, x, y, z, sx, sy, sz, c, rough = 0.85, metal = 0, emis = 0, ry = 0, rx = 0, rz = 0, mode = 0) {
    mb.add(T().blob, M4.trs(x, y, z, rx, ry, rz, sx, sy, sz), c, rough, metal, emis, mode);
  }
  function ico(mb, x, y, z, sx, sy, sz, c, rough = 0.8, metal = 0, emis = 0, ry = 0, rx = 0, rz = 0, mode = 0) {
    mb.add(T().ico, M4.trs(x, y, z, rx, ry, rz, sx, sy, sz), c, rough, metal, emis, mode);
  }
  function cyl(mb, x, y, z, r, h, c, rough = 0.7, metal = 0, emis = 0, rx = 0, rz = 0, ry = 0, mode = 0) {
    mb.add(T().cyl, M4.trs(x, y, z, rx, ry, rz, r, h, r), c, rough, metal, emis, mode);
  }
  function taper(mb, x, y, z, r, h, c, rough = 0.7, metal = 0, emis = 0, rx = 0, rz = 0, ry = 0, mode = 0) {
    mb.add(T().taper, M4.trs(x, y, z, rx, ry, rz, r, h, r), c, rough, metal, emis, mode);
  }
  function cone(mb, x, y, z, r, h, c, rough = 0.75, metal = 0, emis = 0, rx = 0, rz = 0, ry = 0, mode = 0) {
    mb.add(T().cone, M4.trs(x, y, z, rx, ry, rz, r, h, r), c, rough, metal, emis, mode);
  }
  function seg(mb, a, b, r, c, rough = 0.7, metal = 0, emis = 0, mode = 0) {
    mb.add(T().cyl, M4.alignY(a, b, r), c, rough, metal, emis, mode);
  }
  function torus(mb, x, y, z, sx, sy, sz, c, rough = 0.4, metal = 0.8, emis = 0, rx = 0, ry = 0, rz = 0) {
    mb.add(T().torus, M4.trs(x, y, z, rx, ry, rz, sx, sy, sz), c, rough, metal, emis);
  }
  function pyramid(mb, x, y, z, w, h, d, c, rough = 0.48, metal = 0.12, emis = 0, ry = 0) {
    mb.add(T().pyramid, M4.trs(x, y, z, 0, ry, 0, w, h, d), c, rough, metal, emis);
  }

  // curved pagoda roof: stacked pyramid + upturned eave tips + ridge ornaments
  function roof(mb, x, y, z, w, d, h, pal, s, detail = true) {
    // underside shadow slab
    box(mb, x, y - h * 0.12, z, w * 0.86, h * 0.16, d * 0.86, pal.roof2, 0.5, 0.15);
    // main sloped roof (slightly hollowed with two tiers for a curved silhouette)
    pyramid(mb, x, y + h * 0.22, z, w, h * 0.72, d, pal.roof, 0.36, 0.22);
    pyramid(mb, x, y + h * 0.78, z, w * 0.52, h * 0.52, d * 0.52, pal.roof, 0.34, 0.22);
    // eave trim
    box(mb, x, y + h * 0.02, z, w * 0.98, h * 0.1, d * 0.98, pal.roof2, 0.5, 0.12);
    box(mb, x, y - h * 0.03, z, w * 0.92, h * 0.055, d * 0.92, pal.trim, 0.3, 0.75, 0.06);
    // upturned corners
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const cx = x + sx * w * 0.48, cz = z + sz * d * 0.48;
        cone(mb, cx + sx * 0.22 * s, y + h * 0.18, cz + sz * 0.22 * s, 0.14 * s, 0.72 * s, pal.roof2, 0.42, 0.2, 0, 0, -sx * 0.95, sx * 0.55);
        ball(mb, cx + sx * 0.5 * s, y + h * 0.5, cz + sz * 0.46 * s, 0.09 * s, 0.09 * s, 0.09 * s, pal.trim, 0.25, 0.9, 0.25);
        if (detail) box(mb, cx, y + h * 0.1, cz, 0.12 * s, 0.12 * s, 0.12 * s, pal.trim, 0.3, 0.8, 0.1);
      }
    // top finial
    if (detail) {
      cyl(mb, x, y + h * 1.16, z, 0.055 * s, 0.55 * s, pal.roof2, 0.4, 0.3, 0);
      ball(mb, x, y + h * 1.46, z, 0.16 * s, 0.2 * s, 0.16 * s, pal.trim, 0.25, 0.9, 0.35);
    }
  }

  function addPagoda(mb, x, z, s, tiers, pal, glowCol, far = false) {
    const g = pal.stone;
    // stone base & steps
    box(mb, x, 0.35 * s, z, 4.8 * s, 0.7 * s, 4.0 * s, g, 0.86, 0.02);
    box(mb, x, 0.78 * s, z, 4.0 * s, 0.22 * s, 3.3 * s, colMul(g, 0.8), 0.8, 0.02);
    box(mb, x, 0.3 * s, z + 2.2 * s, 2.2 * s, 0.28 * s, 0.7 * s, g, 0.86, 0.02);
    let y = 0.9 * s;
    for (let i = 0; i < tiers; i++) {
      const w = (3.25 - i * 0.38) * s;
      const bh = (i === 0 ? 1.45 : 1.05) * s;
      const d = w * 0.84;
      // body
      box(mb, x, y + bh / 2, z, w * 0.78, bh, d * 0.78, i % 2 ? pal.wood : pal.wood2, 0.62, 0.04);
      // corner pillars
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          box(mb, x + sx * w * 0.39, y + bh / 2, z + sz * d * 0.39, 0.16 * s, bh, 0.16 * s, i % 2 ? pal.wood2 : pal.wood, 0.52, 0.05);
        }
      // glowing lattice windows on the camera-facing side
      const cols = i === 0 ? 4 : 3;
      for (let cix = 0; cix < cols; cix++) {
        const wx = x + (cix - (cols - 1) / 2) * (w * 0.62 / cols) * 1.35;
        box(mb, wx, y + bh * 0.55, z + d * 0.4, 0.24 * s, bh * 0.48, 0.04 * s, glowCol, 0.4, 0.1, 3.2);
        box(mb, wx, y + bh * 0.55, z + d * 0.415, 0.055 * s, bh * 0.54, 0.03 * s, pal.wood, 0.6, 0.05);
      }
      // window glow on sides
      for (const sx of [-1, 1]) box(mb, x + sx * w * 0.4, y + bh * 0.55, z, 0.04 * s, bh * 0.44, 0.22 * s, glowCol, 0.4, 0.1, 2.6);
      // balcony
      box(mb, x, y + bh + 0.08 * s, z, w * 0.94, 0.16 * s, d * 0.94, pal.wood, 0.6, 0.05);
      // railing posts
      for (let k = -2; k <= 2; k++) {
        box(mb, x + k * w * 0.2, y + bh + 0.26 * s, z + d * 0.47, 0.06 * s, 0.26 * s, 0.06 * s, pal.wood2, 0.55, 0.05);
        box(mb, x + k * w * 0.2, y + bh + 0.34 * s, z + d * 0.47, w * 0.18, 0.05 * s, 0.06 * s, pal.trim, 0.35, 0.65);
      }
      // roof
      roof(mb, x, y + bh + 0.08 * s, z, w * 1.55, d * 1.55, 0.94 * s, pal, s, !far);
      y += bh + (i === tiers - 1 ? 0.95 : 0.72) * s;
    }
    // finial spire
    cyl(mb, x, y + 0.4 * s, z, 0.075 * s, 2.2 * s, pal.trim, 0.28, 0.9, 0.25);
    for (let k = 0; k < 3; k++) torus(mb, x, y + (0.15 + k * 0.36) * s, z, 0.34 * s, 0.1 * s, 0.34 * s, pal.trim, 0.28, 0.9, 0.22);
    ball(mb, x, y + 1.72 * s, z, 0.15 * s, 0.24 * s, 0.15 * s, pal.trim, 0.22, 0.95, 0.6);
    // stone lanterns at base
    if (!far) {
      for (const sx of [-1, 1]) addStoneLantern(mb, x + sx * 2.4 * s, z + 2.2 * s, s * 0.72, pal, glowCol);
    }
  }

  function addStoneLantern(mb, x, z, s, pal, glowCol, y = 0) {
    box(mb, x, y + 0.18 * s, z, 0.62 * s, 0.34 * s, 0.62 * s, pal.stone, 0.84, 0.02);
    cyl(mb, x, y + 0.72 * s, z, 0.15 * s, 0.74 * s, pal.stone, 0.82, 0.02);
    box(mb, x, y + 1.16 * s, z, 0.56 * s, 0.12 * s, 0.56 * s, pal.stone, 0.8, 0.02);
    box(mb, x, y + 1.36 * s, z, 0.4 * s, 0.28 * s, 0.4 * s, glowCol, 0.5, 0.1, 2.8);
    pyramid(mb, x, y + 1.68 * s, z, 0.8 * s, 0.36 * s, 0.8 * s, pal.stone, 0.84, 0.02);
    ball(mb, x, y + 1.9 * s, z, 0.09 * s, 0.14 * s, 0.09 * s, pal.trim, 0.3, 0.8, 0.2);
  }

  function addLantern(mb, x, y, z, s, pal, glowCol, hang = true) {
    // rope
    if (hang) {
      cyl(mb, x, y + 2.1 * s, z, 0.022 * s, 4.2 * s, pal.wood, 0.7, 0.02);
      ball(mb, x, y + 4.15 * s, z, 0.08 * s, 0.08 * s, 0.08 * s, pal.trim, 0.3, 0.8, 0.1);
    } else {
      box(mb, x, y + 1.2 * s, z, 0.7 * s, 0.16 * s, 0.7 * s, pal.stone, 0.84, 0.02);
    }
    // caps
    cyl(mb, x, y + 0.62 * s, z, 0.28 * s, 0.11 * s, pal.wood, 0.55, 0.08);
    cyl(mb, x, y - 0.62 * s, z, 0.25 * s, 0.1 * s, pal.wood, 0.55, 0.08);
    // glowing paper body
    ball(mb, x, y, z, 0.44 * s, 0.58 * s, 0.44 * s, glowCol, 0.42, 0.05, 3.4 + Math.min(2, s * 1.2));
    // paper ribs
    for (let k = -1; k <= 1; k++) torus(mb, x, y + k * 0.25 * s, z, 0.44 * s, 0.32 * s, 0.44 * s, colMul(glowCol, 0.55), 0.6, 0.05, 0.4);
    // tassel
    box(mb, x, y - 1.1 * s, z, 0.07 * s, 0.5 * s, 0.07 * s, pal.trim, 0.6, 0.2, 0.1);
    box(mb, x, y - 1.42 * s, z, 0.13 * s, 0.18 * s, 0.13 * s, colMul(glowCol, 0.8), 0.6, 0.1, 0.8);
  }

  function addTorii(mb, x, z, s, col, dark, trim, y0 = 0, tilt = 0) {
    for (const sx of [-1, 1]) {
      const px = x + sx * 1.55 * s;
      // base stone
      box(mb, px, y0 + 0.22 * s, z, 0.72 * s, 0.44 * s, 0.72 * s, dark, 0.86, 0.02);
      cyl(mb, px, y0 + 2.2 * s, z, 0.24 * s, 4.0 * s, col, 0.5, 0.04, 0, 0, sx * 0.025 + tilt);
      // black foot wrap
      cyl(mb, px, y0 + 0.62 * s, z, 0.275 * s, 0.5 * s, dark, 0.5, 0.08);
    }
    // lower tie beam
    box(mb, x, y0 + 3.55 * s, z, 4.1 * s, 0.3 * s, 0.36 * s, col, 0.5, 0.04);
    box(mb, x, y0 + 3.55 * s, z + 0.19 * s, 4.2 * s, 0.12 * s, 0.04 * s, trim, 0.35, 0.75, 0.05);
    // upper curved lintel: center + upturned ends
    box(mb, x, y0 + 4.22 * s, z, 3.8 * s, 0.34 * s, 0.5 * s, col, 0.48, 0.04);
    for (const sx of [-1, 1]) {
      box(mb, x + sx * 2.35 * s, y0 + 4.38 * s, z, 1.25 * s, 0.32 * s, 0.56 * s, col, 0.48, 0.04, 0, 0, 0, -sx * 0.22);
      box(mb, x + sx * 2.95 * s, y0 + 4.56 * s, z, 0.6 * s, 0.3 * s, 0.56 * s, dark, 0.5, 0.08, 0, 0, 0, -sx * 0.3);
    }
    box(mb, x, y0 + 4.44 * s, z, 1.5 * s, 0.36 * s, 0.56 * s, dark, 0.48, 0.06);
    // plaque
    box(mb, x, y0 + 3.85 * s, z + 0.24 * s, 0.8 * s, 0.68 * s, 0.1 * s, dark, 0.5, 0.06);
    box(mb, x, y0 + 3.85 * s, z + 0.3 * s, 0.55 * s, 0.44 * s, 0.05 * s, trim, 0.35, 0.75, 0.25);
  }

  function addMapleTree(mb, x, z, s, pal, seed, lean = 1, topY = 7.5) {
    const r = prng(seed);
    // trunk (segmented, leaning)
    let a = [x, 0, z], b = [x + lean * 0.7 * s, 2.8 * s, z - 0.2 * s];
    seg(mb, a, b, 0.36 * s, pal.wood, 0.86, 0.02);
    let c = [x + lean * 2.4 * s, 5.3 * s, z - 0.4 * s];
    seg(mb, b, c, 0.26 * s, pal.wood, 0.86, 0.02);
    // main branches
    const tips = [];
    for (let i = 0; i < 5; i++) {
      const ang = -0.8 + i * 0.42 + (r() - 0.5) * 0.25;
      const len = (2.1 + r() * 1.6) * s;
      const st = i < 2 ? b : c;
      const tip = [st[0] + Math.cos(ang) * len * lean, st[1] + (0.5 + r() * 0.9) * s + (i < 2 ? 0 : 1.0) * s, st[2] + Math.sin(ang * 0.5) * len * 0.5 - 0.2 * s];
      seg(mb, st, tip, 0.13 * s, pal.wood, 0.86, 0.02);
      tips.push(tip);
      // secondary twigs
      for (let k = 0; k < 2; k++) {
        const t2 = [tip[0] + (r() - 0.5) * 1.9 * s, tip[1] + (0.3 + r() * 0.7) * s, tip[2] + (r() - 0.3) * 1.2 * s];
        seg(mb, tip, t2, 0.07 * s, pal.wood, 0.86, 0.02);
        tips.push(t2);
      }
    }
    // foliage clusters: ico blobs in the red/orange range
    const cols = [pal.leaf1, pal.leaf2, pal.leaf3];
    for (const tip of tips) {
      const n = 2 + Math.floor(r() * 2);
      for (let k = 0; k < n; k++) {
        const sc = (0.34 + r() * 0.46) * s;
        ico(mb, tip[0] + (r() - 0.5) * 1.4 * s, tip[1] + (r() - 0.5) * 0.9 * s, tip[2] + (r() - 0.5) * 1.1 * s, sc * 1.15, sc * (0.6 + r() * 0.35), sc * 1.05, cols[(k + Math.floor(r() * 3)) % 3], 0.82, 0, 0.03, r() * 3, r(), r());
      }
    }
    // extra canopy blobs for a full silhouette
    for (let k = 0; k < 4; k++) {
      const sc = (0.6 + r() * 0.55) * s;
      ico(mb, x + lean * (1.4 + r() * 2.6) * s, (5.0 + r() * 2.4) * s, z - (0.2 + r() * 1.0) * s, sc * 1.2, sc * 0.72, sc, cols[k % 3], 0.84, 0, 0.03, r() * 3, r(), r());
    }
  }

  function addPine(mb, x, z, s, pal, snowCol, seed = 1) {
    const r = prng(seed);
    cyl(mb, x, 1.3 * s, z, 0.2 * s, 2.6 * s, pal.wood, 0.86, 0.02);
    for (let k = 0; k < 5; k++) {
      const yy = (1.7 + k * 0.9) * s, rr = (1.6 - k * 0.26) * s;
      cone(mb, x, yy, z, rr, 1.5 * s, colMix(pal.leaf3, pal.leaf1, 0.15 + r() * 0.1), 0.86, 0, 0, 0, 0, r() * 3);
      if (snowCol) cone(mb, x, yy + 0.22 * s, z, rr * 0.9, 0.82 * s, snowCol, 0.82, 0, 0.05, 0, 0, r() * 3);
    }
    // snow dusting
    if (snowCol) cone(mb, x, 2.05 * s, z, 1.65 * s, 1.2 * s, snowCol, 0.82, 0, 0.05);
  }

  function addBamboo(mb, x, z, s, pal, seed, count = 5, spread = 2.2) {
    const r = prng(seed);
    for (let i = 0; i < count; i++) {
      const bx = x + (r() - 0.5) * spread * s, bz = z + (r() - 0.5) * spread * 0.7 * s;
      const h = (5.6 + r() * 4.2) * s;
      const leanX = (r() - 0.5) * 0.6 * s, leanZ = (r() - 0.5) * 0.3 * s;
      let prev = [bx, 0, bz];
      const nodes = 4;
      for (let k = 1; k <= nodes; k++) {
        const t = k / nodes;
        const p = [bx + leanX * t, h * t, bz + leanZ * t];
        const rr = (0.1 - t * 0.035) * s;
        mb.add(T().cyl, M4.alignY(prev, p, rr), k % 2 ? pal.leaf3 : colMix(pal.leaf3, pal.leaf2, 0.28), 0.5, 0.05);
        // node ring
        mb.add(T().cyl, M4.alignY([p[0], p[1] - 0.07 * s, p[2]], [p[0], p[1] + 0.07 * s, p[2]], rr * 1.32), pal.leaf2, 0.55, 0.02);
        if (k >= 2) {
          for (let l = 0; l < 3; l++) {
            const a = r() * TAU;
            const tip = [p[0] + Math.cos(a) * (0.8 + r() * 0.9) * s, p[1] + (0.1 + r() * 0.4) * s, p[2] + Math.sin(a) * (0.6 + r() * 0.8) * s];
            mb.add(T().cone, M4.alignY(p, tip, 0.16 * s, 0.32), l % 2 ? pal.leaf1 : pal.leaf2, 0.8, 0, 0.02);
          }
        }
        prev = p;
      }
      // top tuft
      for (let l = 0; l < 5; l++) {
        const a = r() * TAU;
        const tip = [prev[0] + Math.cos(a) * (0.9 + r() * 0.8) * s, prev[1] + (0.4 + r() * 0.8) * s, prev[2] + Math.sin(a) * (0.7 + r() * 0.8) * s];
        mb.add(T().cone, M4.alignY(prev, tip, 0.2 * s, 0.3), l % 2 ? pal.leaf2 : pal.leaf1, 0.8, 0, 0.03);
      }
    }
  }

  function addRock(mb, x, y, z, s, col, seed = 1, flat = 0.65) {
    const r = prng(seed);
    ico(mb, x, y, z, s * (1.1 + r() * 0.6), s * flat * (0.8 + r() * 0.5), s * (1.0 + r() * 0.5), col, 0.9, 0, 0, r() * 6, r() * 0.5, r() * 0.6);
  }

  function addChain(mb, a, b, links, size, col, rough = 0.38, metal = 0.85) {
    const dir = vsub(b, a);
    const total = vlen(dir);
    const ang = Math.atan2(dir[1], dir[0]);
    for (let i = 0; i < links; i++) {
      const t = (i + 0.5) / links;
      const p = [a[0] + dir[0] * t, a[1] + dir[1] * t, a[2] + dir[2] * t];
      // torus lies in XZ; rotate it into the XY plane of the chain and alternate link roll
      const roll = i % 2 === 0 ? 0.35 : Math.PI / 2 - 0.35;
      const m = M4.mul(M4.trs(p[0], p[1], p[2], Math.PI / 2, 0, ang, size * 0.52, size * 1.15, size * 1.15), M4.rotY(roll));
      mb.add(T().torus, m, col, rough, metal);
      // small connector
      if (i < links - 1) {
        const t2 = (i + 1.5) / links;
        mb.add(T().sphere, M4.trs(a[0] + dir[0] * t2, a[1] + dir[1] * t2, a[2] + dir[2] * t2, 0, 0, 0, size * 0.45, size * 0.45, size * 0.45), col, rough, metal);
      }
    }
  }

  function addCrystal(mb, x, y, z, s, col, glow, seed = 1, lean = 0) {
    const r = prng(seed);
    for (let k = 0; k < 4; k++) {
      const h = (1.2 + r() * 2.2) * s;
      const rr = (0.16 + r() * 0.2) * s;
      const ox = (r() - 0.5) * 0.8 * s, oz = (r() - 0.5) * 0.7 * s;
      const tilt = (r() - 0.5) * 0.7 + lean;
      const m = M4.trs(x + ox, y + h * 0.35, z + oz, 0, r() * 3, tilt, rr, h, rr);
      mb.add(T().cone, m, col, 0.18, 0.32, 2.6);
      mb.add(T().cone, M4.trs(x + ox, y + h * 0.32, z + oz, 0, r() * 3, tilt, rr * 0.55, h * 0.9, rr * 0.55), glow, 0.15, 0.2, 4.2);
    }
  }

  function addBanner(mb, x, y, z, w, h, col, trim, pole = true) {
    if (pole) {
      cyl(mb, x, y + h * 0.5, z, 0.06, h + 0.8, [0.03, 0.02, 0.02], 0.6, 0.2);
    }
    box(mb, x, y + h * 0.5, z, w, h, 0.05, col, 0.8, 0, 0, 0, 0, 0, 3);
    box(mb, x, y + h * 0.5, z + 0.04, w * 0.8, h * 0.7, 0.03, trim, 0.6, 0.2);
    box(mb, x, y + h * 0.5, z + 0.07, w * 0.3, h * 0.3, 0.03, col, 0.7, 0.1);
  }

  function addBrazier(mb, x, z, y, s, pal, col, flame = true) {
    for (let k = 0; k < 3; k++) {
      const a = k * (TAU / 3) + 0.4;
      seg(mb, [x + Math.cos(a) * 0.55 * s, y, z + Math.sin(a) * 0.55 * s], [x + Math.cos(a) * 0.28 * s, y + 1.1 * s, z + Math.sin(a) * 0.28 * s], 0.07 * s, pal.wood, 0.6, 0.2);
    }
    cyl(mb, x, y + 1.15 * s, z, 0.62 * s, 0.22 * s, pal.stone, 0.55, 0.35);
    ball(mb, x, y + 1.32 * s, z, 0.5 * s, 0.2 * s, 0.5 * s, col, 0.4, 0.1, 4.5);
    if (flame) {
      for (let k = 0; k < 4; k++) {
        const a = k * 1.7;
        cone(mb, x + Math.cos(a) * 0.16 * s, y + 1.72 * s + k * 0.07 * s, z + Math.sin(a) * 0.16 * s, (0.28 - k * 0.04) * s, (0.9 - k * 0.12) * s, k % 2 ? col : [1, 0.62, 0.2], 0.5, 0, 7.5, 0, (k - 1.5) * 0.12);
      }
    }
  }

  // ---- ground / water strips --------------------------------------------------
  function addPlane(mb, x0, x1, z0, z1, y, nx, nz, mode = 1) {
    const dx = (x1 - x0) / nx, dz = (z1 - z0) / nz;
    const white = [1, 1, 1];
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const xa = x0 + i * dx, xb = xa + dx, za = z0 + j * dz, zb = za + dz;
        const ya = y, yb = y;
        if (mode === 2) {
          // water: tiny vertex wave kept subtle (shader adds animated ripples)
          mb.push(xa, ya, za, 0, 1, 0, white, 0.1, 0.1, 0, mode);
          mb.push(xa, yb, zb, 0, 1, 0, white, 0.1, 0.1, 0, mode);
          mb.push(xb, ya, zb, 0, 1, 0, white, 0.1, 0.1, 0, mode);
          mb.push(xa, ya, za, 0, 1, 0, white, 0.1, 0.1, 0, mode);
          mb.push(xb, ya, zb, 0, 1, 0, white, 0.1, 0.1, 0, mode);
          mb.push(xb, ya, za, 0, 1, 0, white, 0.1, 0.1, 0, mode);
        } else {
          mb.push(xa, ya, za, 0, 1, 0, white, 0.5, 0, 0, mode);
          mb.push(xa, yb, zb, 0, 1, 0, white, 0.5, 0, 0, mode);
          mb.push(xb, yb, zb, 0, 1, 0, white, 0.5, 0, 0, mode);
          mb.push(xa, ya, za, 0, 1, 0, white, 0.5, 0, 0, mode);
          mb.push(xb, yb, zb, 0, 1, 0, white, 0.5, 0, 0, mode);
          mb.push(xb, ya, za, 0, 1, 0, white, 0.5, 0, 0, mode);
        }
      }
    }
  }

  function addRidge(mb, z, span, base, amp, seed, colTop, colBot, snowCol, snowLine = 0.62, step = 2.2) {
    const r = prng(seed);
    const n = Math.ceil((span * 2) / step);
    const peaks = [];
    for (let i = 0; i <= n; i++) peaks.push(r());
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const x = -span + (i / n) * span * 2;
      const t = i / n;
      // combine broad peak shapes with jagged detail
      const h = base + amp * (0.42 + 0.38 * Math.sin(t * Math.PI * 2.7 + seed * 0.7) + 0.3 * Math.max(0, Math.sin(t * Math.PI * 5.1 + seed * 1.3)) + 0.22 * (peaks[i] - 0.5));
      pts.push([x, h]);
    }
    const rows = 3;
    for (let i = 0; i < n; i++) {
      const xa = pts[i][0], xb = pts[i + 1][0], ha = pts[i][1], hb = pts[i + 1][1];
      const bot = -7;
      const A = [xa, bot, z], B = [xb, bot, z], C = [xb, hb, z], D = [xa, ha, z];
      let N = vnorm(vcross(vsub(B, A), vsub(D, A)));
      if (N[2] < 0) N = vmul(N, -1);
      const cBot = colBot, cMid = colMix(colBot, colTop, 0.6), cTopA = snowCol && ha > base + amp * snowLine ? snowCol : colTop, cTopB = snowCol && hb > base + amp * snowLine ? snowCol : colTop;
      // bottom → mid
      mb.push(xa, bot, z, N[0], N[1], N[2], cBot, 0.95, 0, 0);
      mb.push(xb, bot, z, N[0], N[1], N[2], cBot, 0.95, 0, 0);
      mb.push(xb, lerp(bot, hb, 0.55), z, N[0], N[1], N[2], cMid, 0.95, 0, 0);
      mb.push(xa, bot, z, N[0], N[1], N[2], cBot, 0.95, 0, 0);
      mb.push(xb, lerp(bot, hb, 0.55), z, N[0], N[1], N[2], cMid, 0.95, 0, 0);
      mb.push(xa, lerp(bot, ha, 0.55), z, N[0], N[1], N[2], cMid, 0.95, 0, 0);
      // mid → ridge
      mb.push(xa, lerp(bot, ha, 0.55), z, N[0], N[1], N[2], cMid, 0.95, 0, 0);
      mb.push(xb, lerp(bot, hb, 0.55), z, N[0], N[1], N[2], cMid, 0.95, 0, 0);
      mb.push(xb, hb, z, N[0], N[1], N[2], cTopB, 0.95, 0, 0);
      mb.push(xa, lerp(bot, ha, 0.55), z, N[0], N[1], N[2], cMid, 0.95, 0, 0);
      mb.push(xb, hb, z, N[0], N[1], N[2], cTopB, 0.95, 0, 0);
      mb.push(xa, ha, z, N[0], N[1], N[2], cTopA, 0.95, 0, 0);
    }
  }

  // ---- forest / stage set dressing -------------------------------------------
  function buildEnv(themeIndex, theme, classic) {
    const P = theme.pal;
    const near = new MB(16000);
    const far = new MB(12000);
    const ground = new MB(3000);
    const water = new MB(600);
    const glows = [];
    const type = theme.ground.type;
    const c = (h, m = 1) => (typeof h === 'string' ? hexLin(h, m) : h);
    const snow = theme.key === 'snow' || theme.key === 'celestial';
    const snowCol = theme.key === 'snow' ? hexLin('#e8f2ff') : theme.key === 'celestial' ? hexLin('#fff1cb') : null;

    // ---- ground meshes ----
    addPlane(ground, -24, 24, -8.4, 12.5, 0, 22, 12, 1);
    if (theme.key === 'storm') addPlane(water, -70, 70, -70, 9.5, -0.62, 18, 12, 2);
    if (theme.key === 'eclipse') addPlane(water, -70, 70, -70, -8.2, -1.2, 10, 4, 2);

    // ---- distant ranges ----
    for (let i = 0; i < 3; i++) {
      const mt = theme.mounts[i];
      const z = -34 - i * 17;
      addRidge(far, z, 110, -2.2 + i * 1.4, 6.4 + i * 2.7, 17 + i * 13, colMul(mt, 1.35 - i * 0.15), colMul(mt, 0.45), snowCol, 0.58 + i * 0.03, 3.2 + i * 0.8);
    }
    // far flying silhouette birds / petals are handled by weather
    // far pagoda silhouettes
    addPagoda(far, -17, -38, 1.25, 4, { ...P, wood: colMul(P.wood, 0.7), wood2: colMul(P.wood2, 0.7), roof: colMul(P.roof, 0.8), roof2: colMul(P.roof2, 0.8), trim: colMul(P.trim, 0.8), stone: colMul(P.stone, 0.7) }, P.glow, true);
    addPagoda(far, 21, -46, 1.45, 3, { ...P, wood: colMul(P.wood, 0.65), wood2: colMul(P.wood2, 0.65), roof: colMul(P.roof, 0.75), roof2: colMul(P.roof2, 0.75), trim: colMul(P.trim, 0.7), stone: colMul(P.stone, 0.65) }, P.glow, true);
    glows.push({ pos: [-17, 7, -38], col: P.glow, size: 8, a: 0.1 }, { pos: [21, 8, -46], col: P.glow, size: 9, a: 0.08 });

    // ---- shared arena rim ----
    if (type === 0 || type === 3 || type === 4 || type === 6) {
      // low stone / timber kerb around the back of the platform
      box(near, 0, -0.45, -8.25, 40, 0.85, 0.9, colMul(P.stone, 0.8), 0.86, 0.02);
      box(near, 0, 0.02, -8.25, 39.4, 0.16, 0.66, colMul(P.wood2, 1.05), 0.58, 0.06);
      for (let i = -4; i <= 4; i++) box(near, i * 4.4, 0.2, -8.25, 1.0, 0.36, 0.95, colMul(P.stone, 1.05), 0.82, 0.03);
    } else if (type === 2) {
      // snow bank + stone edge
      for (let i = -6; i <= 6; i++) blob(near, i * 3.2, 0.18, -8.4 + Math.sin(i * 1.7) * 0.3, 2.4, 0.7, 1.2, hexLin('#dbe8f7'), 0.92, 0, 0.02, i);
      box(near, 0, -0.35, -8.6, 40, 0.7, 0.8, colMul(P.stone, 0.75), 0.88, 0.02);
    } else if (type === 5 || type === 7) {
      // gilded platform lip + stairs at the back
      box(near, 0, -0.4, -8.35, 40, 0.8, 1.0, colMul(P.stone, 0.7), 0.6, 0.25);
      box(near, 0, 0.03, -8.3, 39.6, 0.14, 0.84, P.trim, 0.24, 0.92, 0.35);
      for (let i = -3; i <= 3; i++) box(near, i * 4.2, 0.14, -8.9, 1.3, 0.28, 1.0, P.trim, 0.28, 0.9, 0.2);
      for (let k = 0; k < 3; k++) box(near, 0, 0.13 + k * 0.02, -9.0 - k * 0.9, 8.4 - k * 1.2, 0.3, 0.9, colMul(P.stone, 0.9 + k * 0.05), 0.56, 0.15);
    }
    if (type === 1) {
      for (let i = 0; i < 9; i++) blob(near, -18 + i * 4.5, 0.28, -8.55 + Math.sin(i * 2.1) * 0.3, 2.6, 0.65, 1.15, i % 2 ? P.leaf3 : hexLin('#3e5c45'), 0.92, 0, 0.02, i);
    }

    // ======================= MAPLE =============================================
    if (theme.key === 'maple') {
      // hero pagoda left
      addPagoda(near, -11.0, -13.2, 0.98, 5, P, P.glow, false);
      // small shrine right
      addPagoda(near, 11.2, -14.2, 0.68, 3, P, P.glow, false);
      // distant low city roofs
      for (let i = 0; i < 5; i++) {
        const x = 3.5 + i * 2.8, z = -22 - i * 2.2;
        roof(far, x, 2.2 + (i % 2) * 0.4, z, 3.2, 2.2, 1.2, P, 1.2, false);
        box(far, x, 1.45, z, 2.0, 1.5, 1.6, colMul(P.wood, 0.8), 0.7, 0.04);
      }
      // framing maple trees (left & right)
      addMapleTree(near, -15.0, -5.2, 1.05, P, 5, 1.25, 8.2);
      addMapleTree(near, 15.2, -6.0, 1.12, P, 9, -1.25, 8.6);
      addMapleTree(far, -7.8, -16.8, 0.8, P, 12, 0.6, 6.6);
      addMapleTree(far, 7.0, -18.5, 0.78, P, 14, -0.5, 6.2);
      // torii on the right
      addTorii(near, 9.4, -9.4, 1.02, hexLin('#7a2824'), hexLin('#1c1013'), P.trim, 0, 0);
      // hanging lanterns at theme positions
      addLantern(near, -10.7, 5.8, -4.3, 0.92, P, theme.lanterns[0].col, true);
      addLantern(near, 11.4, 6.6, -3.2, 1.06, P, theme.lanterns[1].col, true);
      // branch reaching into the top-left with lantern
      const bStart = [-11.4, 6.6, -2.4], bEnd = [-6.2, 8.9, -1.6];
      seg(near, bStart, bEnd, 0.15, P.wood, 0.86, 0.02);
      seg(near, [-8.8, 7.7, -2.0], [-5.4, 8.0, -1.2], 0.09, P.wood, 0.86, 0.02);
      for (let k = 0; k < 11; k++) {
        const r = prng(100 + k);
        const lx = -9.8 + k * 0.48 + (r() - 0.5) * 0.5, ly = 8.0 + r() * 1.2, lz = -2.0 + r() * 0.9;
        ico(near, lx, ly, lz, 0.44 + r() * 0.3, 0.3 + r() * 0.24, 0.44 + r() * 0.3, [P.leaf1, P.leaf2, P.leaf3][k % 3], 0.84, 0, 0.03, r() * 3, r(), r());
      }
      // scattered stone lanterns
      addStoneLantern(near, -7.6, -8.9, 0.85, P, theme.lanterns[0].col);
      addStoneLantern(near, 7.2, -9.0, 0.85, P, theme.lanterns[1].col);
      // fallen leaves on deck
      const r = prng(41);
      for (let k = 0; k < 26; k++) {
        const lx = -10 + r() * 20, lz = -7 + r() * 12;
        box(near, lx, 0.035, lz, 0.2 + r() * 0.16, 0.03, 0.1 + r() * 0.12, [P.leaf1, P.leaf2, P.leaf3][k % 3], 0.8, 0, 0.06, r() * 3, 0, 0.1);
      }
    }

    // ======================= BAMBOO ============================================
    if (theme.key === 'bamboo') {
      // winding stone path accents
      addStoneLantern(near, -8.4, -8.6, 0.95, P, theme.lanterns[0].col);
      addStoneLantern(near, 8.8, -9.0, 0.95, P, theme.lanterns[1].col);
      addTorii(near, 10.2, -11.5, 0.95, hexLin('#35523c'), hexLin('#18251f'), P.trim, 0, 0);
      // dense bamboo on both sides and behind
      addBamboo(near, -13.0, -5.4, 1.06, P, 3, 10, 4.0);
      addBamboo(near, 13.2, -5.8, 1.1, P, 8, 11, 4.2);
      addBamboo(near, -9.2, -9.8, 1.0, P, 13, 9, 5.0);
      addBamboo(near, 8.6, -10.2, 0.96, P, 17, 8, 5.2);
      addBamboo(far, -15, -20, 1.35, P, 23, 12, 7.0);
      addBamboo(far, 15, -23, 1.4, P, 29, 12, 7.0);
      addBamboo(far, 0, -28, 1.25, P, 31, 14, 12.0);
      // mossy boulders
      for (let k = 0; k < 7; k++) addRock(near, -14 + k * 4.7, 0.25, -9.4 - (k % 2) * 0.7, 0.75 + (k % 3) * 0.2, P.leaf3, 60 + k, 0.55);
      // hanging lanterns on ropes
      addLantern(near, -9.6, 4.5, -3.3, 0.85, P, theme.lanterns[0].col, true);
      addLantern(near, 9.8, 5.1, -3.6, 0.92, P, theme.lanterns[1].col, true);
      // moss patches on floor edge
      for (let k = 0; k < 14; k++) {
        const rr = prng(300 + k);
        blob(near, -16 + rr() * 32, 0.06, -7.6 + rr() * 3.0, 0.9 + rr() * 1.4, 0.16, 0.6 + rr() * 0.8, P.leaf3, 0.95, 0, 0.02, rr() * 3);
      }
    }

    // ======================= SNOW SHRINE ========================================
    if (theme.key === 'snow') {
      // grand torii right of center and a shrine building on the left
      addTorii(near, 7.4, -10.2, 1.55, hexLin('#a8362e'), hexLin('#251619'), P.trim, 0, 0);
      addPagoda(near, -10.2, -13.4, 0.86, 3, { ...P, wood: hexLin('#6b2e29'), wood2: hexLin('#8f3d32'), roof: hexLin('#1b2436'), roof2: hexLin('#2d3a52') }, P.glow, false);
      // torii at back-left
      addTorii(near, -6.4, -16.4, 1.1, hexLin('#9c352d'), hexLin('#241618'), P.trim, 0, 0);
      // snow-laden pines
      addPine(near, -12.8, -5.2, 1.2, P, snowCol, 4);
      addPine(near, 12.8, -6.2, 1.25, P, snowCol, 8);
      addPine(near, -12.2, -11.2, 1.05, P, snowCol, 12);
      addPine(near, 12.8, -12.6, 1.12, P, snowCol, 17);
      addPine(far, -17, -23, 1.5, P, snowCol, 21);
      addPine(far, 17, -26, 1.55, P, snowCol, 25);
      addPine(far, 3, -29, 1.35, P, snowCol, 28);
      // stone lanterns
      addStoneLantern(near, -8.0, -8.8, 0.95, P, theme.lanterns[0].col);
      addStoneLantern(near, 9.0, -9.0, 0.95, P, theme.lanterns[1].col);
      addLantern(near, -9.2, 4.6, -3.6, 0.95, P, theme.lanterns[0].col, true);
      addLantern(near, 10.2, 5.4, -3.2, 1.0, P, theme.lanterns[1].col, true);
      // red bridge rail at back-left
      for (let k = 0; k < 6; k++) {
        box(near, -14 + k * 1.05, 0.62, -8.2, 0.16, 1.2, 0.16, hexLin('#8f2f2b'), 0.62, 0.04);
      }
      box(near, -11.4, 1.12, -8.2, 6.1, 0.16, 0.2, hexLin('#a53a31'), 0.58, 0.04);
      // snow drifts
      const r = prng(77);
      for (let k = 0; k < 16; k++) blob(near, -17 + r() * 34, 0.08, -7.7 + r() * 2.2, 1.2 + r() * 2.2, 0.2, 0.8 + r() * 0.7, hexLin('#e6f0fb'), 0.92, 0, 0.04, r() * 3);
      // small red banners
      addBanner(near, -5.2, 2.6, -12.2, 0.8, 2.1, hexLin('#a3312c'), P.trim);
      addBanner(near, 12.6, 2.9, -12.6, 0.8, 2.2, hexLin('#a3312c'), P.trim);
    }

    // ======================= THUNDER FERRY ======================================
    if (theme.key === 'storm') {
      // ferry dock posts, chains and lanterns
      for (let k = 0; k < 8; k++) {
        const px = -17 + k * 4.9;
        cyl(near, px, 0.55, -8.3, 0.24, 2.6, P.wood, 0.62, 0.06);
        cyl(near, px, 1.95, -8.3, 0.31, 0.16, P.trim, 0.35, 0.7, 0.08);
        ball(near, px, 2.1, -8.3, 0.17, 0.2, 0.17, P.trim, 0.3, 0.85, 0.15);
      }
      // rope/chain along posts
      addChain(near, [-17, 1.55, -8.3], [17, 1.55, -8.3], 22, 0.24, colMul(P.trim, 0.55), 0.45, 0.75);
      // broken torii half-sunk in the water at left
      addTorii(near, -13.2, -11.4, 1.35, hexLin('#4c3d63'), hexLin('#17111f'), P.trim, 0, 0.13);
      // storm lantern posts
      addLantern(near, -9.8, 5.0, -3.8, 0.92, P, theme.lanterns[0].col, true);
      addLantern(near, 10.4, 5.8, -3.0, 1.0, P, theme.lanterns[1].col, true);
      // far ferry boat silhouette on the water
      const bx = 13.5, bz = -20;
      box(far, bx, 0.15, bz, 7.6, 0.66, 2.0, hexLin('#161020'), 0.7, 0.1);
      box(far, bx - 1.0, 0.6, bz, 4.2, 0.8, 1.5, hexLin('#241a33'), 0.7, 0.06);
      box(far, bx + 2.8, 0.8, bz, 0.9, 1.4, 1.2, hexLin('#2b203c'), 0.7, 0.06);
      cyl(far, bx + 3.0, 2.1, bz, 0.07, 2.0, hexLin('#161020'), 0.6, 0.1);
      ball(far, bx + 3.0, 3.2, bz, 0.38, 0.48, 0.38, theme.lanterns[1].col, 0.5, 0.05, 3.5);
      // jagged rock spires out in the river
      for (let k = 0; k < 6; k++) {
        const rx = -18 + k * 7.2, rz = -16 - (k % 2) * 4;
        addRock(far, rx, -0.4, rz, 1.8 + (k % 3) * 0.7, hexLin('#1d1730'), 90 + k, 1.35);
        addCrystal(far, rx + 0.5, 0.8, rz, 0.9, hexLin('#6b5ca8'), hexLin('#c4a8ff'), 40 + k, 0.2);
      }
      // hanging chains from above at frame edges
      addChain(near, [-18.5, 11, 1.5], [-15.6, 6.6, 0.4], 9, 0.26, colMul(P.trim, 0.5), 0.45, 0.7);
      addChain(near, [18.6, 11.4, 0.8], [15.4, 7.0, -0.4], 9, 0.26, colMul(P.trim, 0.5), 0.45, 0.7);
      // dark boulders
      for (let k = 0; k < 5; k++) addRock(near, -16 + k * 7.8, 0.2, -9.3, 0.9 + (k % 2) * 0.4, hexLin('#241d38'), 130 + k, 0.55);
    }

    // ======================= BURNING FORTRESS ==================================
    if (theme.key === 'fire') {
      // fortress walls left & right
      for (const sx of [-1, 1]) {
        const wx = sx * 12.2;
        box(near, wx, 1.5, -11.4, 7.4, 3.0, 1.5, hexLin('#2f1c1a'), 0.86, 0.02);
        box(near, wx, 3.1, -11.4, 8.0, 0.34, 1.9, hexLin('#431f1b'), 0.82, 0.04);
        for (let k = -2; k <= 2; k++) box(near, wx + k * 1.55, 3.45, -11.4, 0.9, 0.6, 1.3, hexLin('#2a1817'), 0.86, 0.02);
        for (let k = -2; k <= 2; k++) if (k % 2 === 0) box(near, wx + k * 1.5, 1.7, -10.6, 0.38, 1.5, 0.12, theme.lanterns[sx < 0 ? 0 : 1].col, 0.5, 0.1, 2.8);
      }
      // gate tower on the right
      addPagoda(near, 10.0, -15.4, 0.9, 4, { ...P, wood: hexLin('#3b201a'), wood2: hexLin('#533026'), roof: hexLin('#1a0e0d'), roof2: hexLin('#2f1714') }, P.glow, false);
      // burning watchtower left
      addPagoda(near, -10.2, -14.0, 0.76, 3, { ...P, wood: hexLin('#2f1c17'), wood2: hexLin('#43241c'), roof: hexLin('#160c0b'), roof2: hexLin('#2b1512') }, P.glow, false);
      // fire braziers
      addBrazier(near, -8.4, -7.4, 0, 1.1, P, theme.lanterns[0].col, true);
      addBrazier(near, 8.6, -7.6, 0, 1.15, P, theme.lanterns[1].col, true);
      addBrazier(near, -15.0, -9.2, 0, 1.4, P, theme.lanterns[0].col, true);
      addBrazier(near, 15.4, -9.6, 0, 1.45, P, theme.lanterns[1].col, true);
      glows.push({ pos: [-8.4, 2.7, -7.4], col: theme.lanterns[0].col, size: 5.5, a: 0.5 }, { pos: [8.6, 2.8, -7.6], col: theme.lanterns[1].col, size: 5.5, a: 0.5 }, { pos: [-10.4, 7.5, -13.4], col: hexLin('#ff7a2a'), size: 9, a: 0.35 });
      // charred trees & banners
      addMapleTree(near, -14.6, -4.8, 1.05, { ...P, leaf1: hexLin('#3a1a15'), leaf2: hexLin('#ff6a2a'), leaf3: hexLin('#6b2418'), wood: hexLin('#1a1111') }, 4, 0.5, 7.2);
      addBanner(near, 4.8, 2.3, -10.4, 1.0, 2.6, hexLin('#7d1c18'), P.trim);
      addBanner(near, -4.4, 2.3, -10.6, 1.0, 2.6, hexLin('#7d1c18'), P.trim);
      // rubble
      const r = prng(66);
      for (let k = 0; k < 14; k++) addRock(near, -17 + r() * 34, 0.18, -9.2 + r() * 1.4, 0.45 + r() * 0.6, hexLin('#2c1a17'), 200 + k, 0.5);
      // embers/glows
      glows.push({ pos: [0, 2, -16], col: hexLin('#ff6a2a'), size: 16, a: 0.16 });
    }

    // ======================= ECLIPSE PALACE =====================================
    if (theme.key === 'eclipse') {
      // grand palace hall at the back, centered
      const gx = 0, gz = -16.5;
      box(near, gx, 0.6, gz, 17.0, 1.2, 5.4, colMul(P.stone, 0.9), 0.56, 0.22);
      box(near, gx, 1.26, gz, 16.2, 0.16, 4.8, P.trim, 0.26, 0.9, 0.35);
      for (let k = 0; k < 4; k++) box(near, 0, 0.16 + k * 0.02, -8.6 - k * 0.82, 8.8 - k * 1.1, 0.34, 0.9, colMul(P.stone, 0.92 + k * 0.02), 0.52, 0.24);
      // hall wall + columns
      box(near, gx, 3.0, gz - 0.6, 13.6, 3.4, 3.2, hexLin('#2a1836'), 0.6, 0.08);
      for (let k = -3; k <= 3; k++) {
        if (k === 0) continue;
        const cx = gx + k * 2.15;
        cyl(near, cx, 3.1, gz + 1.45, 0.34, 4.4, hexLin('#4a2038'), 0.4, 0.18, 0.05);
        box(near, cx, 0.5, gz + 1.45, 0.94, 0.62, 0.94, colMul(P.stone, 0.9), 0.55, 0.25);
        box(near, cx, 5.42, gz + 1.45, 0.96, 0.3, 0.96, P.trim, 0.26, 0.9, 0.5);
        torus(near, cx, 5.42, gz + 1.45, 0.48, 0.22, 0.48, P.trim, 0.24, 0.92, 0.5);
      }
      // door glow center
      box(near, 0, 2.9, gz + 1.1, 2.4, 3.1, 0.14, theme.lanterns[0].col, 0.4, 0.1, 2.4);
      for (let k = -1; k <= 1; k++) box(near, k * 0.8, 2.9, gz + 1.2, 0.12, 3.2, 0.1, P.trim, 0.35, 0.8, 0.3);
      box(near, 0, 4.55, gz + 1.2, 3.4, 0.22, 0.14, P.trim, 0.28, 0.9, 0.4);
      // great roofs
      roof(near, 0, 5.45, gz - 0.3, 16.8, 5.2, 1.9, P, 1.5, true);
      roof(near, 0, 7.25, gz - 0.7, 11.2, 4.0, 1.55, P, 1.3, true);
      roof(near, 0, 8.7, gz - 1.0, 6.4, 2.8, 1.2, P, 1.05, true);
      // side pagodas
      addPagoda(near, -11.6, -13.2, 0.92, 4, P, P.glow, false);
      addPagoda(near, 11.8, -13.6, 0.96, 4, P, P.glow, false);
      // floating lanterns
      addLantern(near, -10.4, 6.6, -4.6, 0.95, P, theme.lanterns[0].col, true);
      addLantern(near, 10.6, 6.9, -4.2, 1.05, P, theme.lanterns[1].col, true);
      addLantern(near, -5.2, 7.8, -8.2, 0.7, P, theme.lanterns[1].col, true);
      addLantern(near, 5.4, 8.2, -8.6, 0.7, P, theme.lanterns[0].col, true);
      // golden floating rings / celestial ornaments
      for (const [rx, ry, rz, rr] of [[-7.8, 8.6, -12, 1.7], [7.8, 9.0, -12.5, 1.9], [-14.2, 7.4, -8.2, 1.3], [14.4, 7.8, -8.6, 1.4]]) {
        torus(near, rx, ry, rz, rr, 0.12, rr, P.trim, 0.22, 0.94, 0.7, 1.2, 0.4, 0.5);
        glows.push({ pos: [rx, ry, rz], col: P.glow, size: rr * 3, a: 0.18 });
      }
      glows.push({ pos: [0, 4, -16], col: theme.lanterns[0].col, size: 18, a: 0.2 }, { pos: [-11.6, 8, -12.6], col: P.glow, size: 9, a: 0.18 }, { pos: [11.8, 8.5, -13], col: P.glow, size: 9, a: 0.18 });
    }

    // ======================= ABYSS ==============================================
    if (theme.key === 'abyss') {
      // broken arch at back center
      for (const sx of [-1, 1]) {
        const bx = sx * 5.4;
        for (let k = 0; k < 3; k++) box(near, bx + sx * k * 0.1, 1.2 + k * 2.0, -14.5, 1.7 - k * 0.15, 1.8, 1.7 - k * 0.12, hexLin('#1c1428'), 0.72, 0.08, 0, sx * 0.04);
        box(near, bx, 0.35, -14.5, 2.4, 0.7, 2.2, hexLin('#241b33'), 0.8, 0.06);
        box(near, bx + sx * 0.4, 5.9, -14.5, 2.2, 0.34, 1.9, P.trim, 0.36, 0.5, 0.15, sx * 0.2);
        // glowing runes on pillars
        for (let k = 0; k < 4; k++) box(near, bx, 1.6 + k * 1.05, -13.6, 0.16, 0.5, 0.06, k % 2 ? P.accent : hexLin('#7fe8ff'), 0.4, 0.1, 3.2);
      }
      // chains from above to floating rocks
      addChain(near, [-18, 12.0, 0.5], [-9.6, 6.2, -7.5], 15, 0.3, colMul(P.trim, 0.55), 0.42, 0.72);
      addChain(near, [18, 12.4, 0.2], [10.0, 6.8, -8.0], 15, 0.3, colMul(P.trim, 0.55), 0.42, 0.72);
      addChain(near, [-15.6, 9.4, -6], [-11.4, 3.8, -10.5], 8, 0.26, colMul(P.trim, 0.45), 0.42, 0.7);
      // floating rock islands
      for (const [rx, ry, rz, rs] of [[-9.6, 6.4, -8.2, 1.9], [10.0, 6.9, -8.8, 2.1], [-14.6, 9.0, -14, 2.4], [14.2, 9.8, -16, 2.8], [-3.8, 10.8, -22, 2.2], [4.2, 11.2, -24, 2.6]]) {
        ico(near, rx, ry, rz, rs * 1.3, rs * 0.62, rs, hexLin('#1b1326'), 0.88, 0.02, 0, 0.4, 0.2, 0.3);
        ico(near, rx + 0.3, ry + rs * 0.28, rz, rs * 1.0, rs * 0.42, rs * 0.8, hexLin('#2a1d37'), 0.9, 0.02, 0, 2.2, 0.1, 0);
        if (rx < 0) addCrystal(near, rx, ry + 0.3, rz, 0.72, hexLin('#4a8fb8'), hexLin('#8fe8ff'), 20 + rx, 0.2);
        else addCrystal(near, rx, ry + 0.3, rz, 0.72, hexLin('#b8433a'), hexLin('#ffb15c'), 30 + rx, -0.2);
      }
      // ice & fire crystal clusters at the arena flanks
      addCrystal(near, -12.8, 0.1, -5.8, 1.5, hexLin('#3b7fa8'), hexLin('#9ff2ff'), 71, 0.14);
      addCrystal(near, -11.2, 0.1, -7.2, 1.05, hexLin('#4a8fb8'), hexLin('#b8f6ff'), 72, 0.1);
      addCrystal(near, 12.6, 0.1, -5.6, 1.5, hexLin('#b8433a'), hexLin('#ffb15c'), 73, -0.16);
      addCrystal(near, 11.0, 0.1, -7.1, 1.05, hexLin('#a83434'), hexLin('#ffd07a'), 74, -0.1);
      // obsidian pillars / crystals
      for (let k = 0; k < 6; k++) addCrystal(near, -16 + k * 6.4, 0.1, -9.4 - (k % 2) * 0.6, 0.9 + (k % 3) * 0.35, k % 2 ? hexLin('#5a3a8a') : hexLin('#3a6a8a'), k % 2 ? hexLin('#ff7ac8') : hexLin('#8fe8ff'), 120 + k, 0);
      addLantern(near, -10.6, 5.6, -4.2, 0.95, P, theme.lanterns[0].col, true);
      addLantern(near, 10.8, 6.2, -3.6, 1.0, P, theme.lanterns[1].col, true);
      addBrazier(near, -8.2, -8.6, 0, 0.95, P, hexLin('#ff5a8a'), true);
      addBrazier(near, 8.4, -8.8, 0, 0.95, P, hexLin('#6fe8ff'), true);
      // twisted spires
      for (let k = 0; k < 7; k++) {
        const sx = -17 + k * 5.6, sz = -12 - (k % 2) * 3;
        cone(near, sx, 3.4, sz, 1.0 + (k % 3) * 0.4, 7.0 + (k % 2) * 2.4, hexLin('#1e152b'), 0.85, 0.05, 0, 0, (k - 3) * 0.1, k);
      }
      glows.push({ pos: [0, 3, -17], col: hexLin('#ff4f8a'), size: 15, a: 0.14 });
    }

    // ======================= CELESTIAL PEAKS ===================================
    if (theme.key === 'celestial') {
      // golden stairway & grand gate
      for (let k = 0; k < 5; k++) box(near, 0, 0.14 + k * 0.03, -8.8 - k * 0.86, 10.5 - k * 1.2, 0.34, 0.9, k % 2 ? colMul(P.stone, 0.95) : P.stone, 0.5, 0.16);
      // gate pillars
      for (const sx of [-1, 1]) {
        const gx = sx * 5.2;
        box(near, gx, 0.6, -13.4, 2.0, 1.2, 2.0, P.stone, 0.52, 0.2);
        cyl(near, gx, 4.1, -13.4, 0.44, 6.2, hexLin('#c9a56a'), 0.32, 0.72, 0.15);
        torus(near, gx, 1.6, -13.4, 0.62, 0.5, 0.62, P.trim, 0.24, 0.94, 0.6);
        torus(near, gx, 6.4, -13.4, 0.62, 0.5, 0.62, P.trim, 0.24, 0.94, 0.6);
        box(near, gx, 7.55, -13.4, 2.3, 0.52, 2.2, P.trim, 0.26, 0.92, 0.55);
        // floating halo ring
        torus(near, gx, 8.8, -13.2, 1.65, 0.3, 1.65, P.trim, 0.2, 0.95, 0.85, 1.2, 0.4, 0.3);
      }
      // lintel with upturned ends
      box(near, 0, 7.5, -13.4, 11.4, 0.7, 1.5, hexLin('#3a2e54'), 0.4, 0.4, 0.1);
      box(near, 0, 7.94, -13.4, 12.0, 0.4, 1.8, P.trim, 0.24, 0.94, 0.7);
      for (const sx of [-1, 1]) {
        box(near, sx * 6.5, 8.3, -13.4, 2.0, 0.42, 1.7, P.trim, 0.24, 0.94, 0.7, 0, 0, -sx * 0.3);
        box(near, sx * 7.6, 8.9, -13.4, 1.1, 0.38, 1.7, hexLin('#3a2e54'), 0.34, 0.5, 0.25, 0, 0, -sx * 0.4);
      }
      // central plaque
      box(near, 0, 6.7, -12.55, 2.1, 1.2, 0.16, hexLin('#2a2044'), 0.4, 0.35, 0.1);
      box(near, 0, 6.7, -12.44, 1.5, 0.8, 0.08, P.trim, 0.24, 0.95, 1.1);
      // grand side pagodas
      addPagoda(near, -11.8, -15.2, 0.98, 5, { ...P, wood: hexLin('#3d2f5a'), wood2: hexLin('#59426d'), roof: hexLin('#1b1838'), roof2: hexLin('#302b58') }, P.glow, false);
      addPagoda(near, 12.0, -15.6, 0.98, 5, { ...P, wood: hexLin('#3d2f5a'), wood2: hexLin('#59426d'), roof: hexLin('#1b1838'), roof2: hexLin('#302b58') }, P.glow, false);
      // lanterns
      addLantern(near, -10.6, 7.0, -4.8, 0.95, P, theme.lanterns[0].col, true);
      addLantern(near, 10.8, 7.2, -4.2, 1.05, P, theme.lanterns[1].col, true);
      addLantern(near, -7.4, 8.4, -9.4, 0.65, P, theme.lanterns[1].col, true);
      addLantern(near, 7.4, 8.7, -9.8, 0.65, P, theme.lanterns[0].col, true);
      // floating islands with mini shrines
      for (const [rx, ry, rz, rs] of [[-16.2, 8.2, -17, 2.4], [16.8, 9.0, -19, 2.8], [-9.0, 11.0, -26, 2.4], [9.6, 12.4, -29, 2.8], [0, 13.6, -34, 3.2]]) {
        ico(near, rx, ry, rz, rs * 1.2, rs * 0.55, rs, hexLin('#554a78'), 0.78, 0.04, 0.05, 0.4, 0.2, 0.2);
        ico(near, rx, ry + rs * 0.24, rz, rs * 0.94, rs * 0.34, rs * 0.78, hexLin('#c8b98f'), 0.7, 0.08, 0.08, 1.2, 0, 0);
        if (rs > 2.3) roof(near, rx, ry + rs * 0.42, rz, rs * 0.8, rs * 0.6, rs * 0.42, P, 0.7, false);
        glows.push({ pos: [rx, ry, rz], col: P.glow, size: rs * 2.4, a: 0.14 });
      }
      // cloud bank puffs behind the platform
      const r = prng(141);
      for (let k = 0; k < 16; k++) {
        const sx = -24 + r() * 48, sz = -18 - r() * 16, sy = 0.2 + r() * 2.4;
        blob(near, sx, sy, sz, 4.5 + r() * 5, 1.1 + r() * 1.4, 3.2 + r() * 3, hexLin('#cbbfd8'), 0.96, 0, 0.18, r() * 3);
      }
      glows.push({ pos: [0, 4, -20], col: P.glow, size: 24, a: 0.16 });
      // gold floor inlays: thin raised lines
      for (let i = -2; i <= 2; i++) {
        box(near, i * 5.2, 0.025, 1.2, 0.09, 0.04, 13.2, P.trim, 0.22, 0.92, 0.55);
      }
      for (const zz of [-5.2, -1.6, 2.0, 5.6]) box(near, 0, 0.025, zz, 22, 0.04, 0.09, P.trim, 0.22, 0.92, 0.55);
    }

    // ======================= CLASSIC small additions ============================
    if (classic) {
      // keep the maple terrace but calmer and focus on the duel
    }

    return { near, far, ground, water, glows };
  }

  // ============================================================================
  // Painted 2D-anime stage art (GGST-style illustrated backdrops) + toon palettes
  // ============================================================================
  const ART_W = 1920, ART_H = 1080, ART_HORIZON = 0.60;

  const TOON_ART = {
    maple: { shadow: '#6a3f9e', mid: '#c377a4', lit: '#fff1d4', rim: '#ffb347', ink: '#260b24', bgInk: '#2a0a20' },
    bamboo: { shadow: '#2f6c8e', mid: '#7fc9a8', lit: '#eaffd8', rim: '#b6ffb0', ink: '#0d2a2a', bgInk: '#08201d' },
    snow: { shadow: '#4f60a8', mid: '#a9bfe6', lit: '#fff8f0', rim: '#c8ecff', ink: '#1b2148', bgInk: '#1a2348' },
    storm: { shadow: '#4a3a9e', mid: '#9a7fd8', lit: '#f2e8ff', rim: '#d0a8ff', ink: '#141033', bgInk: '#0d0a26' },
    fire: { shadow: '#7d2a3e', mid: '#e07a4a', lit: '#fff0b8', rim: '#ffb347', ink: '#2a0c0c', bgInk: '#280b0b' },
    eclipse: { shadow: '#5a2c86', mid: '#c086b8', lit: '#fff0c4', rim: '#ffd166', ink: '#1e0f2a', bgInk: '#1b0e2a' },
    abyss: { shadow: '#552a86', mid: '#c06aa8', lit: '#ffe6f2', rim: '#ff6ab8', ink: '#140820', bgInk: '#12061c' },
    celestial: { shadow: '#6e5ab0', mid: '#c9b6e8', lit: '#fffbe6', rim: '#ffe08a', ink: '#261c4a', bgInk: '#221a42' },
    sanzu: { shadow: '#4a1838', mid: '#c0485a', lit: '#ffe0d4', rim: '#ff8a6a', ink: '#140610', bgInk: '#140610' },
    iron: { shadow: '#1e3044', mid: '#5a7288', lit: '#ffe6c0', rim: '#ff9a4a', ink: '#080c12', bgInk: '#080c12' },
    mirror: { shadow: '#3a4a88', mid: '#a8bce8', lit: '#fffaff', rim: '#bfe8ff', ink: '#141a3a', bgInk: '#141a3a' },
    bloodmaple: { shadow: '#4a0c1e', mid: '#b82a34', lit: '#ffe0c4', rim: '#ff6a4a', ink: '#120408', bgInk: '#120408' },
    bronze: { shadow: '#164a44', mid: '#3a9a86', lit: '#fff0c8', rim: '#ffd166', ink: '#061414', bgInk: '#061414' },
    meteor: { shadow: '#2a1c4a', mid: '#6a4a9a', lit: '#fff0d0', rim: '#ffcf6a', ink: '#0a0614', bgInk: '#0a0614' },
    ghostgate: { shadow: '#0a2a24', mid: '#2a8a74', lit: '#eafff2', rim: '#5affc8', ink: '#020806', bgInk: '#020806' },
    heaven: { shadow: '#7a4a6a', mid: '#e0b08a', lit: '#fffbe8', rim: '#ffe08a', ink: '#3a2438', bgInk: '#3a2438' },
  };
  const ART_KEYS = ['maple', 'bamboo', 'snow', 'storm', 'fire', 'eclipse', 'abyss', 'celestial', 'sanzu', 'iron', 'mirror', 'bloodmaple', 'bronze', 'meteor', 'ghostgate', 'heaven'];

  function artRgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function artMix(a, b, t) {
    const na = parseInt(a.slice(1), 16), nb = parseInt(b.slice(1), 16);
    const r = Math.round(lerp((na >> 16) & 255, (nb >> 16) & 255, t));
    const g = Math.round(lerp((na >> 8) & 255, (nb >> 8) & 255, t));
    const bl = Math.round(lerp(na & 255, nb & 255, t));
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
  }
  function artLinear(ctx, x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [p, c] of stops) g.addColorStop(p, c);
    return g;
  }
  function artRadial(ctx, x, y, r0, r1, stops) {
    const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
    for (const [p, c] of stops) g.addColorStop(p, c);
    return g;
  }
  function artInk(ctx, col, w) {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
  }
  function artPath(ctx, pts, close) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    if (close !== false) ctx.closePath();
  }
  function artStar(ctx, x, y, r, n, rot, inner) {
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = rot + (i / (n * 2)) * TAU;
      const rr = i % 2 ? r * (inner || 0.44) : r;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  // ---- generic sky / clouds / moon ----
  function artSky(ctx, stops) {
    ctx.fillStyle = artLinear(ctx, 0, 0, 0, ART_H, stops);
    ctx.fillRect(0, 0, ART_W, ART_H);
  }
  function artMoon(ctx, cx, cy, r, core, glow, ink, eclipse) {
    // concentric stylised halo rings
    ctx.save();
    const halo = artRadial(ctx, cx, cy, r * 0.6, r * 3.6, [[0, artRgba(glow, 0.5)], [0.45, artRgba(glow, 0.2)], [1, artRgba(glow, 0)]]);
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(cx, cy, r * 3.6, 0, TAU); ctx.fill();
    for (let i = 2; i >= 0; i--) {
      ctx.strokeStyle = artRgba(glow, 0.14 + i * 0.08);
      ctx.lineWidth = Math.max(3, r * 0.035);
      ctx.beginPath(); ctx.arc(cx, cy, r * (1.22 + i * 0.34), 0, TAU); ctx.stroke();
    }
    if (eclipse) {
      // corona
      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * TAU + 0.11;
        const len = r * (1.18 + 0.28 * Math.abs(Math.sin(i * 2.3 + 0.6)));
        ctx.strokeStyle = artRgba(glow, 0.5 + 0.22 * Math.sin(i * 1.7));
        ctx.lineWidth = Math.max(3, r * 0.045);
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02); ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len); ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = '#150a22';
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
      artInk(ctx, ink, Math.max(5, r * 0.045));
      ctx.stroke();
      // inner rim light
      ctx.strokeStyle = artRgba(core, 0.85);
      ctx.lineWidth = Math.max(3, r * 0.03);
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.9, -2.4, -0.4); ctx.stroke();
    } else {
      ctx.fillStyle = artRadial(ctx, cx - r * 0.28, cy - r * 0.32, r * 0.08, r * 1.15, [[0, '#ffffff'], [0.42, core], [1, artMix(core, glow, 0.6)]]);
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
      artInk(ctx, ink, Math.max(4, r * 0.035));
      ctx.stroke();
      // a couple of stylised lunar shapes
      ctx.fillStyle = artRgba(glow, 0.24);
      ctx.beginPath(); ctx.ellipse(cx - r * 0.28, cy - r * 0.16, r * 0.3, r * 0.22, -0.4, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + r * 0.24, cy + r * 0.26, r * 0.22, r * 0.16, 0.3, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  function artCloudBand(ctx, y, h, col, colDark, rim, seed, alpha) {
    const r = prng(seed || 1);
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    for (let layer = 0; layer < 2; layer++) {
      const yy = y + layer * h * 0.34;
      const hh = h * (1 - layer * 0.28);
      const cC = layer ? colDark : col;
      ctx.fillStyle = cC;
      ctx.beginPath();
      ctx.moveTo(-40, yy + hh);
      let x = -40;
      while (x < ART_W + 80) {
        const w = 110 + r() * 190;
        const bh = hh * (0.55 + r() * 0.65);
        ctx.bezierCurveTo(x, yy + hh * 0.3, x + w * 0.16, yy + hh - bh, x + w * 0.5, yy + hh - bh);
        ctx.bezierCurveTo(x + w * 0.84, yy + hh - bh * (0.85 + r() * 0.3), x + w, yy + hh * 0.35, x + w, yy + hh * 0.6);
        x += w * 0.74;
      }
      ctx.lineTo(ART_W + 80, yy + hh);
      ctx.closePath();
      ctx.fill();
      if (!layer) {
        ctx.strokeStyle = artRgba(rim, 0.54);
        ctx.lineWidth = Math.max(4, h * 0.05);
        ctx.beginPath();
        let xx = 0;
        while (xx < ART_W) {
          const w = 180 + r() * 160;
          const py = yy + hh * (0.26 + r() * 0.1);
          ctx.moveTo(xx, py);
          ctx.bezierCurveTo(xx + w * 0.3, py - h * 0.22, xx + w * 0.7, py - h * 0.26, xx + w, py);
          xx += w;
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  function artStars(ctx, n, col, seed, yMax) {
    const r = prng(seed || 7);
    ctx.save();
    for (let i = 0; i < n; i++) {
      const x = r() * ART_W, y = r() * (yMax || 560), s = 1.2 + r() * 2.6;
      ctx.fillStyle = artRgba(col, 0.35 + r() * 0.6);
      ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill();
      if (s > 2.9) {
        artInk(ctx, artRgba(col, 0.65), 1.6);
        ctx.beginPath(); ctx.moveTo(x - s * 3, y); ctx.lineTo(x + s * 3, y); ctx.moveTo(x, y - s * 3); ctx.lineTo(x, y + s * 3); ctx.stroke();
      }
    }
    ctx.restore();
  }
  function artMountain(ctx, base, amp, col, rim, ink, seed, step) {
    const r = prng(seed || 3);
    const pts = [[-60, ART_H]];
    let x = -60;
    while (x < ART_W + 100) {
      const w = (step || 240) * (0.7 + r() * 0.7);
      const peak = base - amp * (0.35 + r() * 0.75);
      pts.push([x + w * 0.42, peak]);
      pts.push([x + w * 0.7, base - amp * (0.1 + r() * 0.28)]);
      x += w;
    }
    pts.push([ART_W + 100, ART_H]);
    ctx.save();
    ctx.fillStyle = col;
    artPath(ctx, pts, true); ctx.fill();
    ctx.strokeStyle = rim; ctx.lineWidth = 7; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 1; i < pts.length - 1; i += 2) {
      ctx.moveTo(pts[i - 1][0] + 20, pts[i - 1][1] - 2);
      ctx.lineTo(pts[i][0], pts[i][1] + 2);
    }
    ctx.stroke();
    ctx.strokeStyle = artRgba(ink, 0.55); ctx.lineWidth = 6;
    artPath(ctx, pts, true); ctx.stroke();
    ctx.restore();
  }
  function artFloor(ctx, y0, stops, lineCol, lineAlpha, style) {
    ctx.save();
    ctx.fillStyle = artLinear(ctx, 0, y0, 0, ART_H, stops);
    ctx.fillRect(0, y0, ART_W, ART_H - y0);
    // horizon glow band
    ctx.fillStyle = artLinear(ctx, 0, y0 - 26, 0, y0 + 46, [[0, 'rgba(0,0,0,0)'], [0.5, artRgba(lineCol, 0.17)], [1, 'rgba(0,0,0,0)']]);
    ctx.fillRect(0, y0 - 26, ART_W, 72);
    ctx.restore();
  }
  function artFloorLines(ctx, y0, lineCol, alpha, vpx, vpy, n, style) {
    ctx.save();
    ctx.strokeStyle = artRgba(lineCol, alpha);
    ctx.lineWidth = 3;
    for (let i = 0; i <= n; i++) {
      const x = (i / n) * ART_W + (i % 2 ? 30 : -20);
      ctx.beginPath(); ctx.moveTo(vpx + (x - vpx) * 0.16, y0); ctx.lineTo(x, ART_H + 10); ctx.stroke();
    }
    for (let k = 1; k <= 5; k++) {
      const yy = y0 + Math.pow(k / 5, 1.7) * (ART_H - y0);
      ctx.globalAlpha = alpha * (0.35 + k * 0.12);
      ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(ART_W, yy); ctx.stroke();
    }
    ctx.restore();
  }

  // ---- props ----
  function artPagoda(ctx, x, base, s, C) {
    ctx.save();
    ctx.translate(x, base);
    const tiers = C.tiers || 5;
    const w0 = 190 * s, h0 = 88 * s;
    // body stack
    for (let t = 0; t < tiers; t++) {
      const k = t / (tiers - 1);
      const w = w0 * (1 - k * 0.42), h = h0 * (1 - k * 0.18);
      const y = -t * h0 * 0.78;
      // body
      ctx.fillStyle = C.body;
      ctx.fillRect(-w * 0.34, y - h, w * 0.68, h);
      ctx.fillStyle = artRgba(C.body2, 0.85);
      ctx.fillRect(-w * 0.34, y - h, w * 0.2, h);
      artInk(ctx, C.ink, 6 * s);
      ctx.strokeRect(-w * 0.34, y - h, w * 0.68, h);
      // windows glow
      const rows = 2, cols = 3;
      for (let ry = 0; ry < rows; ry++) for (let cx2 = 0; cx2 < cols; cx2++) {
        const wx = -w * 0.25 + cx2 * w * 0.22, wy = y - h * (0.78 - ry * 0.38);
        ctx.fillStyle = C.win;
        ctx.fillRect(wx, wy, w * 0.11, h * 0.24);
        ctx.fillStyle = artRgba('#ffffff', 0.6);
        ctx.fillRect(wx + 2, wy + 2, w * 0.04, h * 0.1);
      }
      // roof (sweeping eaves)
      const rw = w * 1.36, rh = 34 * s * (1 - k * 0.25);
      const ry = y - h - rh * 0.15;
      ctx.fillStyle = C.roof;
      ctx.beginPath();
      ctx.moveTo(-rw * 0.52, ry + rh * 0.4);
      ctx.quadraticCurveTo(-rw * 0.42, ry - rh * 0.1, -rw * 0.3, ry - rh * 0.5);
      ctx.lineTo(rw * 0.3, ry - rh * 0.5);
      ctx.quadraticCurveTo(rw * 0.42, ry - rh * 0.1, rw * 0.52, ry + rh * 0.4);
      ctx.quadraticCurveTo(rw * 0.36, ry + rh * 0.16, rw * 0.24, ry + rh * 0.1);
      ctx.lineTo(-rw * 0.24, ry + rh * 0.1);
      ctx.quadraticCurveTo(-rw * 0.36, ry + rh * 0.16, -rw * 0.52, ry + rh * 0.4);
      ctx.closePath(); ctx.fill();
      artInk(ctx, C.ink, 6.5 * s); ctx.stroke();
      // rim light
      ctx.strokeStyle = artRgba(C.roofLit, 0.9); ctx.lineWidth = 5 * s;
      ctx.beginPath(); ctx.moveTo(-rw * 0.36, ry - rh * 0.2); ctx.quadraticCurveTo(-rw * 0.2, ry - rh * 0.48, rw * 0.05, ry - rh * 0.48); ctx.stroke();
      // upturned tip highlights
      ctx.strokeStyle = C.trim; ctx.lineWidth = 5 * s;
      ctx.beginPath(); ctx.moveTo(-rw * 0.52, ry + rh * 0.36); ctx.quadraticCurveTo(-rw * 0.58, ry + rh * 0.2, -rw * 0.53, ry + rh * 0.06); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(rw * 0.52, ry + rh * 0.36); ctx.quadraticCurveTo(rw * 0.58, ry + rh * 0.2, rw * 0.53, ry + rh * 0.06); ctx.stroke();
    }
    // spire
    const topY = -(tiers - 1) * h0 * 0.78 - h0 * 0.86;
    ctx.strokeStyle = C.trim; ctx.lineWidth = 9 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, topY + 10); ctx.lineTo(0, topY - 78 * s); ctx.stroke();
    for (let i = 1; i <= 4; i++) {
      ctx.fillStyle = C.trim;
      ctx.beginPath(); ctx.arc(0, topY - i * 15 * s, 11 * s * (1 - i * 0.15), 0, TAU); ctx.fill();
    }
    ctx.fillStyle = C.glow || C.trim;
    artStar(ctx, 0, topY - 84 * s, 15 * s, 4, 0.4, 0.32); ctx.fill();
    ctx.restore();
  }
  function artTorii(ctx, x, base, s, C) {
    ctx.save();
    ctx.translate(x, base);
    const w = 300 * s, h = 290 * s;
    const ink = C.ink;
    // pillars
    ctx.fillStyle = C.red;
    ctx.fillRect(-w * 0.34, -h * 0.86, w * 0.1, h * 0.86);
    ctx.fillRect(w * 0.24, -h * 0.86, w * 0.1, h * 0.86);
    ctx.fillStyle = artRgba(C.shade, 0.85);
    ctx.fillRect(-w * 0.34, -h * 0.86, w * 0.035, h * 0.86);
    ctx.fillRect(w * 0.24, -h * 0.86, w * 0.035, h * 0.86);
    artInk(ctx, ink, 6 * s);
    ctx.strokeRect(-w * 0.34, -h * 0.86, w * 0.1, h * 0.86);
    ctx.strokeRect(w * 0.24, -h * 0.86, w * 0.1, h * 0.86);
    // top beam with upturned ends
    ctx.fillStyle = C.red;
    ctx.beginPath();
    ctx.moveTo(-w * 0.62, -h * 0.94);
    ctx.quadraticCurveTo(-w * 0.52, -h * 1.02, -w * 0.44, -h * 0.9);
    ctx.lineTo(w * 0.44, -h * 0.9);
    ctx.quadraticCurveTo(w * 0.52, -h * 1.02, w * 0.62, -h * 0.94);
    ctx.lineTo(w * 0.62, -h * 0.82);
    ctx.lineTo(-w * 0.62, -h * 0.82);
    ctx.closePath(); ctx.fill();
    artInk(ctx, ink, 6 * s); ctx.stroke();
    ctx.fillStyle = C.dark;
    ctx.fillRect(-w * 0.66, -h * 0.99, w * 1.32, h * 0.07);
    artInk(ctx, ink, 5 * s); ctx.strokeRect(-w * 0.66, -h * 0.99, w * 1.32, h * 0.07);
    // second beam
    ctx.fillStyle = C.red;
    ctx.fillRect(-w * 0.48, -h * 0.7, w * 0.96, h * 0.075);
    artInk(ctx, ink, 5 * s); ctx.strokeRect(-w * 0.48, -h * 0.7, w * 0.96, h * 0.075);
    // centre plaque
    ctx.fillStyle = C.plaque || '#2a1a28';
    ctx.fillRect(-w * 0.09, -h * 0.88, w * 0.18, h * 0.2);
    artInk(ctx, C.trim, 4 * s); ctx.strokeRect(-w * 0.09, -h * 0.88, w * 0.18, h * 0.2);
    ctx.fillStyle = C.trim;
    for (let i = 0; i < 3; i++) ctx.fillRect(-w * 0.035, -h * 0.84 + i * h * 0.045, w * 0.07, h * 0.024);
    // base stones
    ctx.fillStyle = C.stone || '#5a4a50';
    ctx.fillRect(-w * 0.4, -h * 0.07, w * 0.22, h * 0.07);
    ctx.fillRect(w * 0.18, -h * 0.07, w * 0.22, h * 0.07);
    artInk(ctx, ink, 4.5 * s);
    ctx.strokeRect(-w * 0.4, -h * 0.07, w * 0.22, h * 0.07);
    ctx.strokeRect(w * 0.18, -h * 0.07, w * 0.22, h * 0.07);
    ctx.restore();
  }
  function artLantern(ctx, x, y, s, C, glow) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = C.rope || '#2a1420'; ctx.lineWidth = 4 * s;
    ctx.beginPath(); ctx.moveTo(0, -120 * s); ctx.lineTo(0, -34 * s); ctx.stroke();
    // halo
    ctx.fillStyle = artRadial(ctx, 0, 0, 12 * s, 150 * s, [[0, artRgba(glow, 0.5)], [0.5, artRgba(glow, 0.16)], [1, artRgba(glow, 0)]]);
    ctx.beginPath(); ctx.arc(0, 0, 150 * s, 0, TAU); ctx.fill();
    // body
    ctx.fillStyle = artRadial(ctx, -14 * s, -12 * s, 4, 80 * s, [[0, '#fff6d0'], [0.45, glow], [1, C.body || '#ff9a3c']]);
    ctx.beginPath(); ctx.ellipse(0, 0, 52 * s, 62 * s, 0, 0, TAU); ctx.fill();
    artInk(ctx, C.ink || '#2a1420', 7 * s); ctx.stroke();
    // ribs
    ctx.strokeStyle = artRgba(C.ink || '#2a1420', 0.45); ctx.lineWidth = 3 * s;
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.ellipse(0, 0, Math.abs(i) * 17 * s + 2, 60 * s, 0, 0, TAU); ctx.stroke(); }
    // caps
    ctx.fillStyle = C.cap || '#2a1a28';
    ctx.fillRect(-32 * s, -72 * s, 64 * s, 16 * s);
    ctx.fillRect(-26 * s, 58 * s, 52 * s, 14 * s);
    artInk(ctx, C.ink || '#2a1420', 5 * s);
    ctx.strokeRect(-32 * s, -72 * s, 64 * s, 16 * s);
    ctx.strokeRect(-26 * s, 58 * s, 52 * s, 14 * s);
    // tassel
    ctx.strokeStyle = C.tassel || '#ffcf6a'; ctx.lineWidth = 5 * s;
    ctx.beginPath(); ctx.moveTo(0, 74 * s); ctx.lineTo(-8 * s, 118 * s); ctx.moveTo(0, 74 * s); ctx.lineTo(6 * s, 122 * s); ctx.stroke();
    ctx.restore();
  }
  function artStarLeaf(ctx, x, y, r, col, ink, rot) {
    artStar(ctx, x, y, r, 5, rot || 0, 0.42);
    ctx.fillStyle = col; ctx.fill();
    if (ink) { artInk(ctx, ink, Math.max(1.6, r * 0.1)); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath(); ctx.arc(x - r * 0.24, y - r * 0.26, r * 0.26, 0, TAU); ctx.fill();
  }
  function artMapleTree(ctx, x, base, s, C, seed, flip, dense) {
    const r = prng(seed || 5);
    ctx.save();
    ctx.translate(x, base);
    if (flip) ctx.scale(-1, 1);
    const ink = C.ink;
    // trunk + branches
    const branches = [
      [[0, 0], [10, -120], [-8, -250], [10, -360]],
      [[-6, -210], [-120, -300], [-190, -370]],
      [[4, -270], [120, -340], [180, -430]],
      [[-6, -330], [-60, -450], [-90, -560]],
      [[4, -350], [70, -460], [110, -590]],
      [[-130, -310], [-200, -450]],
      [[130, -360], [200, -480]],
    ];
    for (let b = 0; b < branches.length; b++) {
      const pts = branches[b];
      ctx.strokeStyle = C.trunk || '#2c1018';
      ctx.lineWidth = (b === 0 ? 34 : 16) * s * (0.7 + r() * 0.4);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(pts[0][0] * s, pts[0][1] * s);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * s, pts[i][1] * s);
      ctx.stroke();
      ctx.strokeStyle = artRgba(C.trunkLit || '#8a3a30', 0.55);
      ctx.lineWidth = 6 * s;
      ctx.beginPath(); ctx.moveTo(pts[0][0] * s - 6, pts[0][1] * s);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * s - 8, pts[i][1] * s + 3);
      ctx.stroke();
    }
    // leaf clumps
    const leaves = dense || 46;
    const cols = [C.leaf1, C.leaf2, C.leaf3, C.leaf4 || C.leaf1];
    for (let i = 0; i < leaves; i++) {
      const a = r() * TAU, rad = 150 + r() * 230;
      const lx = (-40 + Math.cos(a) * rad * 0.9 + r() * 80) * s;
      const ly = (-430 + Math.sin(a) * rad * 0.58 - r() * 60) * s;
      const rr = (13 + r() * 15) * s;
      artStarLeaf(ctx, lx, ly, rr, cols[Math.floor(r() * cols.length)], ink, r() * TAU);
    }
    ctx.restore();
  }
  function artBamboo(ctx, x, base, h, s, C, seed, depth) {
    const r = prng(seed || 9);
    ctx.save();
    ctx.translate(x, base);
    const lean = (r() - 0.5) * 0.16;
    const w = (10 + r() * 7) * s;
    ctx.strokeStyle = C.ink;
    ctx.lineCap = 'butt';
    for (let i = 0; i < 9; i++) {
      const y0 = -(i / 9) * h, y1 = -((i + 1) / 9) * h;
      const x0 = lean * y0 * 0.5, x1 = lean * y1 * 0.5;
      ctx.strokeStyle = depth ? C.dark : (i % 2 ? C.stalk : C.stalk2);
      ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      // highlight
      ctx.strokeStyle = artRgba(C.hi, depth ? 0.28 : 0.6);
      ctx.lineWidth = w * 0.28;
      ctx.beginPath(); ctx.moveTo(x0 - w * 0.3, y0); ctx.lineTo(x1 - w * 0.3, y1); ctx.stroke();
      // node
      ctx.strokeStyle = C.ink; ctx.lineWidth = 4 * s;
      ctx.beginPath(); ctx.moveTo(x0 - w * 0.7, y0); ctx.lineTo(x0 + w * 0.7, y0); ctx.stroke();
    }
    // leaf tufts near top
    for (let i = 0; i < 9; i++) {
      const yy = -(h * (0.55 + r() * 0.42)), xx = lean * yy * 0.5;
      const ang = -2.5 + r() * 1.6 + (r() > 0.5 ? Math.PI : 0);
      const len = (70 + r() * 90) * s;
      const ex = xx + Math.cos(ang) * len, ey = yy + Math.sin(ang) * len;
      ctx.fillStyle = i % 3 === 0 ? C.leaf1 : i % 3 === 1 ? C.leaf2 : C.leaf3;
      ctx.beginPath();
      ctx.moveTo(xx, yy);
      ctx.quadraticCurveTo(xx + Math.cos(ang - 0.35) * len * 0.6, yy + Math.sin(ang - 0.35) * len * 0.6, ex, ey);
      ctx.quadraticCurveTo(xx + Math.cos(ang + 0.35) * len * 0.6, yy + Math.sin(ang + 0.35) * len * 0.6, xx, yy);
      ctx.closePath(); ctx.fill();
      artInk(ctx, artRgba(C.ink, 0.7), 2.4 * s); ctx.stroke();
    }
    ctx.restore();
  }
  function artPine(ctx, x, base, s, C, seed, snow) {
    const r = prng(seed || 4);
    ctx.save();
    ctx.translate(x, base);
    // trunk
    ctx.fillStyle = C.trunk || '#2a1a22';
    ctx.beginPath(); ctx.moveTo(-24 * s, 0); ctx.lineTo(-12 * s, -260 * s); ctx.lineTo(12 * s, -260 * s); ctx.lineTo(28 * s, 0); ctx.closePath(); ctx.fill();
    artInk(ctx, C.ink, 5 * s); ctx.stroke();
    // bough tiers
    for (let t = 0; t < 6; t++) {
      const yy = -70 * s - t * 62 * s;
      const w = (190 - t * 24) * s * (0.9 + r() * 0.16);
      const h = (95 - t * 6) * s;
      const droop = 24 * s;
      ctx.fillStyle = t % 2 ? C.leaf2 : C.leaf1;
      ctx.beginPath();
      ctx.moveTo(0, yy - h);
      ctx.quadraticCurveTo(w * 0.32, yy - h * 0.5, w, yy + droop);
      ctx.quadraticCurveTo(w * 0.55, yy + droop * 0.45, w * 0.36, yy + droop * 0.9);
      ctx.quadraticCurveTo(w * 0.16, yy + droop * 0.4, 0, yy + droop * 1.05);
      ctx.quadraticCurveTo(-w * 0.16, yy + droop * 0.4, -w * 0.36, yy + droop * 0.9);
      ctx.quadraticCurveTo(-w * 0.55, yy + droop * 0.45, -w, yy + droop);
      ctx.quadraticCurveTo(-w * 0.32, yy - h * 0.5, 0, yy - h);
      ctx.closePath(); ctx.fill();
      artInk(ctx, C.ink, 5 * s); ctx.stroke();
      if (snow) {
        ctx.fillStyle = C.snow || '#f4fbff';
        ctx.beginPath();
        ctx.moveTo(0, yy - h);
        ctx.quadraticCurveTo(w * 0.32, yy - h * 0.5, w, yy + droop);
        ctx.quadraticCurveTo(w * 0.54, yy + droop * 0.36, w * 0.34, yy + droop * 0.52);
        ctx.quadraticCurveTo(w * 0.16, yy - h * 0.06, 0, yy - h * 0.32);
        ctx.quadraticCurveTo(-w * 0.16, yy - h * 0.06, -w * 0.34, yy + droop * 0.52);
        ctx.quadraticCurveTo(-w * 0.54, yy + droop * 0.36, -w, yy + droop);
        ctx.quadraticCurveTo(-w * 0.32, yy - h * 0.5, 0, yy - h);
        ctx.closePath(); ctx.fill();
        artInk(ctx, artRgba(C.ink, 0.8), 4.2 * s); ctx.stroke();
      }
    }
    ctx.restore();
  }
  function artCrystal(ctx, x, base, h, w, C, seed) {
    const r = prng(seed || 3);
    ctx.save();
    ctx.translate(x, base);
    ctx.fillStyle = artRadial(ctx, 0, -h * 0.4, 5, h * 1.6, [[0, artRgba(C.glow, 0.4)], [1, artRgba(C.glow, 0)]]);
    ctx.beginPath(); ctx.arc(0, -h * 0.4, h * 1.6, 0, TAU); ctx.fill();
    for (let i = 0; i < 4; i++) {
      const off = (i - 1.5) * w * 1.1 + (r() - 0.5) * 10;
      const hh = h * (0.55 + r() * 0.55);
      const ww = w * (0.42 + r() * 0.4);
      ctx.fillStyle = i % 2 ? C.c1 : C.c2;
      ctx.beginPath();
      ctx.moveTo(off, 0);
      ctx.lineTo(off - ww, -hh * 0.34);
      ctx.lineTo(off - ww * 0.3, -hh * 0.84);
      ctx.lineTo(off + ww * 0.1, -hh);
      ctx.lineTo(off + ww * 0.75, -hh * 0.7);
      ctx.lineTo(off + ww, -hh * 0.28);
      ctx.closePath(); ctx.fill();
      artInk(ctx, C.ink, 5);
      ctx.stroke();
      ctx.strokeStyle = artRgba('#ffffff', 0.55); ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(off + ww * 0.1, -hh); ctx.lineTo(off + ww * 0.2, -hh * 0.3); ctx.stroke();
    }
    ctx.restore();
  }
  function artFloatingRock(ctx, x, y, w, h, C, seed) {
    const r = prng(seed || 3);
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = artRgba(C.glow, 0.24);
    ctx.beginPath(); ctx.ellipse(0, 10, w * 1.1, h * 1.3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = C.rock;
    ctx.beginPath();
    ctx.moveTo(-w * 0.55, -h * 0.24);
    for (let i = 0; i <= 6; i++) ctx.lineTo(-w * 0.55 + (i / 6) * w * 1.1 + (r() - 0.5) * 12, -h * 0.3 + Math.sin(i * 1.7) * h * 0.12);
    ctx.lineTo(w * 0.48, h * 0.05);
    ctx.lineTo(w * 0.16, h * 0.88 + r() * 20);
    ctx.lineTo(-w * 0.06, h * 0.5);
    ctx.lineTo(-w * 0.3, h * 0.78);
    ctx.lineTo(-w * 0.4, h * 0.22);
    ctx.closePath(); ctx.fill();
    artInk(ctx, C.ink, 6); ctx.stroke();
    ctx.fillStyle = artRgba(C.rockLit, 0.75);
    ctx.beginPath(); ctx.moveTo(-w * 0.5, -h * 0.24); ctx.lineTo(w * 0.2, -h * 0.2); ctx.lineTo(w * 0.1, -h * 0.02); ctx.lineTo(-w * 0.34, -h * 0.06); ctx.closePath(); ctx.fill();
    artInk(ctx, C.ink, 4); ctx.stroke();
    // hanging chains
    for (let i = 0; i < 3; i++) artChain(ctx, -w * 0.4 + i * w * 0.36, h * 0.2, -w * 0.4 + i * w * 0.36 - 30, h * 2.3 + i * 50, C, 9);
    ctx.restore();
  }
  function artChain(ctx, x0, y0, x1, y1, C, n) {
    ctx.save();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 9;
    for (let i = 0; i < n; i++) {
      const t = i / n, t2 = (i + 0.62) / n;
      const xa = lerp(x0, x1, t), ya = lerp(y0, y1, t), xb = lerp(x0, x1, t2), yb = lerp(y0, y1, t2);
      ctx.beginPath(); ctx.ellipse((xa + xb) / 2, (ya + yb) / 2, Math.hypot(xb - xa, yb - ya) / 2 + 5, 6, Math.atan2(yb - ya, xb - xa), 0, TAU); ctx.stroke();
      ctx.strokeStyle = C.trim || '#c8a0c0'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse((xa + xb) / 2 - 2, (ya + yb) / 2 - 2, Math.hypot(xb - xa, yb - ya) / 2 + 3, 3, Math.atan2(yb - ya, xb - xa), Math.PI * 0.9, Math.PI * 1.7); ctx.stroke();
      ctx.strokeStyle = C.ink; ctx.lineWidth = 9;
    }
    ctx.restore();
  }
  function artBrazier(ctx, x, base, s, C, flames, seed) {
    ctx.save(); ctx.translate(x, base);
    const r = prng(seed || 2);
    // glow
    ctx.fillStyle = artRadial(ctx, 0, -100 * s, 10, 300 * s, [[0, artRgba(C.glow, 0.55)], [0.5, artRgba(C.glow, 0.2)], [1, artRgba(C.glow, 0)]]);
    ctx.beginPath(); ctx.arc(0, -100 * s, 300 * s, 0, TAU); ctx.fill();
    if (flames) {
      for (let i = 0; i < 7; i++) {
        const xx = (i - 3) * 24 * s + (r() - 0.5) * 14, hh = (120 + r() * 130) * s, ww = (30 + r() * 26) * s;
        ctx.fillStyle = i % 3 === 0 ? C.flame1 : i % 3 === 1 ? C.flame2 : C.flame3;
        ctx.beginPath();
        ctx.moveTo(xx - ww, -180 * s);
        ctx.bezierCurveTo(xx - ww * 1.2, -180 * s - hh * 0.4, xx - ww * 0.2, -180 * s - hh * 0.7, xx + (r() - 0.5) * 26, -180 * s - hh);
        ctx.bezierCurveTo(xx + ww * 0.5, -180 * s - hh * 0.55, xx + ww * 1.2, -180 * s - hh * 0.3, xx + ww, -180 * s);
        ctx.closePath(); ctx.fill();
        artInk(ctx, C.ink, 4.5 * s); ctx.stroke();
      }
    }
    // bowl
    ctx.fillStyle = C.bowl || '#2a1a20';
    ctx.beginPath(); ctx.moveTo(-84 * s, -190 * s); ctx.lineTo(84 * s, -190 * s); ctx.lineTo(58 * s, -128 * s); ctx.lineTo(-58 * s, -128 * s); ctx.closePath(); ctx.fill();
    artInk(ctx, C.ink, 6 * s); ctx.stroke();
    ctx.fillStyle = C.trim || '#ffb347';
    ctx.fillRect(-88 * s, -200 * s, 176 * s, 16 * s);
    artInk(ctx, C.ink, 5 * s); ctx.strokeRect(-88 * s, -200 * s, 176 * s, 16 * s);
    // legs
    ctx.strokeStyle = C.ink; ctx.lineWidth = 14 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-48 * s, -128 * s); ctx.lineTo(-70 * s, 0); ctx.moveTo(48 * s, -128 * s); ctx.lineTo(70 * s, 0); ctx.stroke();
    ctx.restore();
  }
  function artPalace(ctx, cx, base, s, C) {
    ctx.save(); ctx.translate(cx, base);
    const ink = C.ink;
    // stairs
    for (let i = 0; i < 5; i++) {
      const w = (620 - i * 74) * s, yy = -i * 22 * s;
      ctx.fillStyle = i % 2 ? C.stair1 : C.stair2;
      ctx.fillRect(-w / 2, yy - 22 * s, w, 24 * s);
      artInk(ctx, ink, 4.5 * s); ctx.strokeRect(-w / 2, yy - 22 * s, w, 24 * s);
    }
    // main hall body
    ctx.fillStyle = C.body;
    ctx.fillRect(-370 * s, -220 * s, 740 * s, 170 * s);
    artInk(ctx, ink, 6 * s); ctx.strokeRect(-370 * s, -220 * s, 740 * s, 170 * s);
    // columns
    for (let i = -3; i <= 3; i++) {
      ctx.fillStyle = C.col || C.trim;
      ctx.fillRect(i * 96 * s - 13 * s, -220 * s, 26 * s, 170 * s);
      artInk(ctx, ink, 4 * s); ctx.strokeRect(i * 96 * s - 13 * s, -220 * s, 26 * s, 170 * s);
    }
    // doorway glow
    ctx.fillStyle = C.doorGlow || '#ffd88a';
    ctx.fillRect(-60 * s, -196 * s, 120 * s, 146 * s);
    ctx.fillStyle = artRgba('#ffffff', 0.55); ctx.fillRect(-44 * s, -184 * s, 40 * s, 90 * s);
    artInk(ctx, ink, 5 * s); ctx.strokeRect(-60 * s, -196 * s, 120 * s, 146 * s);
    // lower roof
    for (let k = 0; k < 2; k++) {
      const w = (k ? 900 : 780) * s, yy = (k ? -330 : -252) * s, h = (k ? 105 : 88) * s;
      ctx.fillStyle = k ? C.roof2 : C.roof;
      ctx.beginPath();
      ctx.moveTo(-w * 0.5, yy + h * 0.45);
      ctx.quadraticCurveTo(-w * 0.43, yy + h * 0.05, -w * 0.34, yy - h * 0.48);
      ctx.lineTo(w * 0.34, yy - h * 0.48);
      ctx.quadraticCurveTo(w * 0.43, yy + h * 0.05, w * 0.5, yy + h * 0.45);
      ctx.quadraticCurveTo(w * 0.36, yy + h * 0.18, w * 0.24, yy + h * 0.12);
      ctx.lineTo(-w * 0.24, yy + h * 0.12);
      ctx.quadraticCurveTo(-w * 0.36, yy + h * 0.18, -w * 0.5, yy + h * 0.45);
      ctx.closePath(); ctx.fill();
      artInk(ctx, ink, 7 * s); ctx.stroke();
      ctx.strokeStyle = artRgba(C.roofLit, 0.9); ctx.lineWidth = 6 * s;
      ctx.beginPath(); ctx.moveTo(-w * 0.32, yy - h * 0.22); ctx.quadraticCurveTo(-w * 0.18, yy - h * 0.48, w * 0.08, yy - h * 0.5); ctx.stroke();
      // eaves tips
      ctx.strokeStyle = C.trim; ctx.lineWidth = 6 * s;
      ctx.beginPath(); ctx.moveTo(-w * 0.5, yy + h * 0.4); ctx.quadraticCurveTo(-w * 0.56, yy + h * 0.2, -w * 0.5, yy + h * 0.02); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w * 0.5, yy + h * 0.4); ctx.quadraticCurveTo(w * 0.56, yy + h * 0.2, w * 0.5, yy + h * 0.02); ctx.stroke();
    }
    // roof crest / jewel
    ctx.fillStyle = C.trim;
    artStar(ctx, 0, -470 * s, 30 * s, 6, 0.2, 0.34); ctx.fill();
    artInk(ctx, ink, 5 * s); ctx.stroke();
    // side pagodas
    artPagoda(ctx, -560 * s, 0, 0.62 * s, C.side || C);
    artPagoda(ctx, 560 * s, 0, 0.62 * s, C.side || C);
    ctx.restore();
  }
  function artCloudSea(ctx, y, C, seed, alpha) {
    const r = prng(seed || 8);
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    for (let layer = 0; layer < 3; layer++) {
      const yy = y + layer * 46, hh = 62 + layer * 16;
      ctx.fillStyle = layer === 0 ? C.c1 : layer === 1 ? C.c2 : C.c3;
      ctx.beginPath();
      ctx.moveTo(-40, ART_H);
      ctx.lineTo(-40, yy);
      let x = -40;
      while (x < ART_W + 80) {
        const w = 150 + r() * 130, bh = hh * (0.6 + r() * 0.6);
        ctx.bezierCurveTo(x, yy - bh * 0.2, x + w * 0.2, yy - bh, x + w * 0.5, yy - bh);
        ctx.bezierCurveTo(x + w * 0.8, yy - bh, x + w, yy - bh * 0.2, x + w, yy);
        x += w * 0.7;
      }
      ctx.lineTo(ART_W + 80, ART_H);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = artRgba(C.rim, 0.7); ctx.lineWidth = 5;
      ctx.beginPath();
      let xx = 0;
      while (xx < ART_W) {
        const w = 200 + r() * 160, py = yy - hh * (0.3 + r() * 0.2);
        ctx.moveTo(xx, py); ctx.bezierCurveTo(xx + w * 0.3, py - hh * 0.55, xx + w * 0.7, py - hh * 0.5, xx + w, py);
        xx += w;
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- stage compositions -----------------------------------------------------
  function artMaple(ctx, C) {
    artSky(ctx, [[0, '#1a0626'], [0.28, '#5a1038'], [0.52, '#c22a3e'], [0.66, '#ff7a3e'], [0.74, '#ffb35a'], [1, '#2a0812']]);
    artStars(ctx, 70, '#ffe6b8', 21, 430);
    artMoon(ctx, 960, 318, 158, C.moon || '#fff0c4', C.moonGlow || '#ffae5e', C.ink, false);
    artCloudBand(ctx, 250, 90, artRgba('#7a1a34', 0.9), artRgba('#3a0c26', 0.9), '#ff9a6a', 12, 0.9);
    artCloudBand(ctx, 430, 80, artRgba('#d84a3c', 0.82), artRgba('#7a1c32', 0.9), '#ffd08a', 33, 0.9);
    artMountain(ctx, 690, 310, '#5c1336', '#ff9a5a', C.ink, 5, 280);
    artMountain(ctx, 730, 190, '#8a1e36', '#ffb060', C.ink, 9, 220);
    // left pagoda + right pagoda / torii
    artMapleTree(ctx, 180, 780, 1.55, { trunk: '#2a0c16', trunkLit: '#8a3a30', leaf1: '#ff4d3d', leaf2: '#ff8a3a', leaf3: '#ffd05a', leaf4: '#e02a36', ink: C.ink }, 4, false, 58);
    artPagoda(ctx, 430, 760, 1.12, { tiers: 5, body: '#3a1028', body2: '#6a1a30', roof: '#260c1e', roofLit: '#ff9a5a', trim: '#ffd070', win: '#ffd27a', ink: C.ink, glow: '#ffd270' });
    artTorii(ctx, 1500, 790, 1.5, { red: '#e23a2e', dark: '#2a0c18', shade: '#8a1a1e', ink: C.ink, trim: '#ffd070', plaque: '#2a1020', stone: '#6a4a4a' });
    artPagoda(ctx, 1740, 780, 0.82, { tiers: 4, body: '#3a1028', body2: '#6a1a30', roof: '#260c1e', roofLit: '#ff9a5a', trim: '#ffd070', win: '#ffd27a', ink: C.ink, glow: '#ffd270' });
    artMapleTree(ctx, 1730, 820, 1.35, { trunk: '#2a0c16', trunkLit: '#8a3a30', leaf1: '#ff5a3a', leaf2: '#ffa04a', leaf3: '#ffd86a', leaf4: '#e02a36', ink: C.ink }, 14, true, 46);
    // hanging lanterns
    artLantern(ctx, 250, 190, 0.9, { ink: C.ink, body: '#ff9a3c', cap: '#2a1020', rope: '#2a1020' }, '#ffb45a');
    artLantern(ctx, 1370, 210, 0.8, { ink: C.ink, body: '#ff7a3c', cap: '#2a1020', rope: '#2a1020' }, '#ff8a4a');
    artLantern(ctx, 1680, 250, 0.68, { ink: C.ink, body: '#ffb35a', cap: '#2a1020', rope: '#2a1020' }, '#ffc060');
    // floor
    const fy = 670;
    artFloor(ctx, fy, [[0, '#6a1622'], [0.35, '#8a1e28'], [1, '#1e060e']], '#ffb45a', 0.5, 0);
    // moon reflection pool
    ctx.save();
    ctx.fillStyle = artRadial(ctx, 960, 850, 40, 640, [[0, 'rgba(255,170,90,0.38)'], [0.5, 'rgba(255,120,70,0.14)'], [1, 'rgba(255,120,70,0)']]);
    ctx.beginPath(); ctx.ellipse(960, 860, 660, 200, 0, 0, TAU); ctx.fill();
    ctx.restore();
    artFloorLines(ctx, fy, '#ffb45a', 0.4, 960, 610, 7, 0);
    // boards
    ctx.save(); ctx.strokeStyle = 'rgba(20,4,10,0.45)'; ctx.lineWidth = 5;
    for (let i = 0; i < 12; i++) { const yy = fy + 26 + Math.pow(i / 12, 1.55) * 410; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(ART_W, yy); ctx.stroke(); }
    ctx.restore();
    // scattered maple leaves
    const r = prng(77);
    for (let i = 0; i < 46; i++) {
      const yy = fy + 40 + r() * 350, xx = r() * ART_W, sz = 8 + r() * 13;
      ctx.save(); ctx.globalAlpha = 0.72 + r() * 0.25;
      artStarLeaf(ctx, xx, yy, sz, i % 3 ? '#ff5a3a' : '#ffc45a', artRgba(C.ink, 0.6), r() * TAU);
      ctx.restore();
    }
    // low stone lantern bases / grass tufts at the stage edges (kept graphic, no dark blobs)
    for (let i = 0; i < 4; i++) {
      const xx = i < 2 ? 90 + i * 120 : ART_W - 130 - (i - 2) * 140;
      const yy = 812 + (i % 2) * 22;
      ctx.fillStyle = '#d8a05a'; ctx.beginPath(); ctx.ellipse(xx, yy - 8, 46, 12, 0, 0, TAU); ctx.fill();
      artInk(ctx, C.ink, 5); ctx.stroke();
      ctx.fillStyle = '#8a2a30'; ctx.fillRect(xx - 16, yy - 44, 32, 34); artInk(ctx, C.ink, 5); ctx.strokeRect(xx - 16, yy - 44, 32, 34);
      ctx.fillStyle = '#ffd27a'; ctx.fillRect(xx - 8, yy - 36, 16, 18);
      for (let k = 0; k < 3; k++) { ctx.strokeStyle = '#6a1a24'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(xx - 34 + k * 12, yy + 4); ctx.quadraticCurveTo(xx - 40 + k * 14, yy - 18, xx - 30 + k * 10, yy - 34); ctx.stroke(); }
    }
  }
  function artMapleFg(ctx, C) {
    // big dark maple boughs framing the top corners + a lantern
    ctx.save();
    artMapleTree(ctx, -70, 160, 1.9, { trunk: '#180910', trunkLit: '#6a2a24', leaf1: '#e8302e', leaf2: '#ff5a2e', leaf3: '#ffb03c', leaf4: '#a8182e', ink: '#140610' }, 91, false, 34);
    artMapleTree(ctx, ART_W + 80, 190, 1.75, { trunk: '#180910', trunkLit: '#6a2a24', leaf1: '#ff4a30', leaf2: '#ff8a34', leaf3: '#ffd05a', leaf4: '#c81e30', ink: '#140610' }, 55, true, 30);
    // foreground branch sweeping across top
    ctx.strokeStyle = '#1a0a10'; ctx.lineWidth = 26; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 58); ctx.bezierCurveTo(260, 30, 520, 80, 760, 40); ctx.stroke();
    ctx.strokeStyle = '#3a161a'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(0, 50); ctx.bezierCurveTo(260, 22, 520, 72, 760, 32); ctx.stroke();
    const r = prng(31);
    for (let i = 0; i < 22; i++) {
      artStarLeaf(ctx, 30 + r() * 780, 20 + r() * 100, 16 + r() * 16, i % 3 ? '#ff5a32' : '#ffb03c', '#140610', r() * TAU);
    }
    artLantern(ctx, 1730, 120, 1.05, { ink: '#1a0a10', body: '#ff8a3a', cap: '#1a0a10', rope: '#1a0a10' }, '#ffb45a');
    ctx.restore();
  }

  function artBambooBackdrop(ctx, C) {
    artSky(ctx, [[0, '#041a1c'], [0.26, '#0a3a34'], [0.5, '#17705a'], [0.64, '#45c88a'], [0.72, '#b6ffc0'], [1, '#0a2a22']]);
    artStars(ctx, 40, '#e6fff0', 5, 360);
    artMoon(ctx, 1340, 300, 138, '#e8ffe8', '#7dffc9', C.ink, false);
    // distant mist bands
    artCloudBand(ctx, 300, 70, artRgba('#1c6a58', 0.7), artRgba('#0c3a32', 0.8), '#8dffd0', 8, 0.8);
    artCloudBand(ctx, 470, 66, artRgba('#4ac890', 0.56), artRgba('#1c6a58', 0.7), '#c6ffd8', 18, 0.8);
    artMountain(ctx, 690, 250, '#0a3a36', '#7dffc0', C.ink, 3, 300);
    artMountain(ctx, 730, 160, '#12524a', '#a0ffd0', C.ink, 11, 240);
    // back bamboo
    const r = prng(101);
    for (let i = 0; i < 22; i++) {
      const x = 60 + (i / 21) * 1800 + (r() - 0.5) * 50;
      artBamboo(ctx, x, 760 + r() * 40, 520 + r() * 220, 0.72 + r() * 0.25, { ink: C.ink, stalk: '#1c7a58', stalk2: '#12604a', dark: '#0e4c3c', hi: '#a8ffd0', leaf1: '#3ee89a', leaf2: '#8dffb8', leaf3: '#1e9a6a' }, 200 + i, true);
    }
    // mid bamboo stronger
    for (let i = 0; i < 16; i++) {
      const x = 100 + (i / 15) * 1700 + (r() - 0.5) * 60;
      if (x > 700 && x < 1220) continue;
      artBamboo(ctx, x, 790 + r() * 20, 600 + r() * 200, 1.0 + r() * 0.3, { ink: C.ink, stalk: '#2aa86e', stalk2: '#1c8a5a', dark: '#147050', hi: '#d0ffe0', leaf1: '#7dffb0', leaf2: '#c8ff9a', leaf3: '#2ac47e' }, 300 + i, false);
    }
    // small torii / stone lanterns
    artTorii(ctx, 1520, 790, 0.86, { red: '#d8443a', dark: '#12241e', shade: '#7a1c1e', ink: C.ink, trim: '#ffe08a', plaque: '#16261e', stone: '#3a5a4a' });
    artLantern(ctx, 260, 300, 0.85, { ink: C.ink, body: '#e8ffb0', cap: '#10241e', rope: '#10241e' }, '#b8ff9a');
    artLantern(ctx, 1640, 330, 0.78, { ink: C.ink, body: '#9dffd0', cap: '#10241e', rope: '#10241e' }, '#8dffd0');
    // floor: mossy stone slabs with teal pools
    const fy = 672;
    artFloor(ctx, fy, [[0, '#1a4a3e'], [0.4, '#2a6a50'], [1, '#0c2a22']], '#9cffd2', 0.45, 1);
    // circular stone motifs
    ctx.save();
    for (let i = 0; i < 5; i++) {
      const cx = 220 + i * 390, cy = 860 + (i % 2) * 36;
      ctx.fillStyle = '#1c4e40'; ctx.beginPath(); ctx.ellipse(cx, cy, 190, 62, 0, 0, TAU); ctx.fill();
      artInk(ctx, artRgba('#08241e', 0.8), 5); ctx.stroke();
      ctx.strokeStyle = artRgba('#a6ffd8', 0.35); ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(cx, cy - 6, 160, 44, 0, 0.2, Math.PI - 0.2); ctx.stroke();
      artStarLeaf(ctx, cx - 60, cy + 6, 16, '#3ee89a', C.ink, 0.4);
      artStarLeaf(ctx, cx + 80, cy - 2, 12, '#b6ffb0', C.ink, 1.4);
    }
    ctx.restore();
    // glowing mist bands over floor
    ctx.save(); ctx.fillStyle = artLinear(ctx, 0, 690, 0, 820, [[0, 'rgba(140,255,210,0.28)'], [1, 'rgba(140,255,210,0)']]); ctx.fillRect(0, 690, ART_W, 140); ctx.restore();
    // bamboo leaf litter
    for (let i = 0; i < 44; i++) {
      const xx = r() * ART_W, yy = 720 + r() * 330, ang = r() * TAU, len = 26 + r() * 26;
      ctx.save(); ctx.translate(xx, yy); ctx.rotate(ang);
      ctx.fillStyle = i % 3 ? '#7dffb0' : '#c8ff9a'; ctx.beginPath(); ctx.moveTo(-len, 0); ctx.quadraticCurveTo(0, -9, len, 0); ctx.quadraticCurveTo(0, 9, -len, 0); ctx.fill();
      artInk(ctx, artRgba(C.ink, 0.65), 2.4); ctx.stroke(); ctx.restore();
    }
    // fireflies
    for (let i = 0; i < 26; i++) {
      const xx = r() * ART_W, yy = 500 + r() * 300;
      ctx.fillStyle = artRadial(ctx, xx, yy, 1, 26, [[0, 'rgba(220,255,170,0.9)'], [0.3, 'rgba(160,255,180,0.4)'], [1, 'rgba(160,255,180,0)']]);
      ctx.beginPath(); ctx.arc(xx, yy, 26, 0, TAU); ctx.fill();
    }
  }
  function artBambooFg(ctx, C) {
    artBamboo(ctx, -30, 1080, 980, 2.4, { ink: '#061a16', stalk: '#0c3028', stalk2: '#0a2822', dark: '#08221c', hi: '#3a8a6a', leaf1: '#1a5a40', leaf2: '#2a7a52', leaf3: '#104432' }, 501, false);
    artBamboo(ctx, 1960, 1080, 1020, 2.5, { ink: '#061a16', stalk: '#0c3028', stalk2: '#0a2822', dark: '#08221c', hi: '#3a8a6a', leaf1: '#1a5a40', leaf2: '#2a7a52', leaf3: '#104432' }, 502, false);
    artBamboo(ctx, 90, 1080, 880, 1.9, { ink: '#08201c', stalk: '#124a3c', stalk2: '#0e3a30', dark: '#0a2e26', hi: '#58b890', leaf1: '#2a8a5c', leaf2: '#3aa86a', leaf3: '#1a6444' }, 503, false);
    const r = prng(44);
    for (let i = 0; i < 18; i++) {
      const xx = 1240 + r() * 640, yy = 40 + r() * 220;
      ctx.save(); ctx.translate(xx, yy); ctx.rotate(-0.6 + r() * 1.2);
      ctx.fillStyle = i % 2 ? '#0c3028' : '#124a3c';
      ctx.beginPath(); ctx.moveTo(-70, 0); ctx.quadraticCurveTo(0, -18, 70, 0); ctx.quadraticCurveTo(0, 18, -70, 0); ctx.fill();
      artInk(ctx, '#061a16', 4); ctx.stroke(); ctx.restore();
    }
  }

  function artSnowBackdrop(ctx, C) {
    artSky(ctx, [[0, '#08122e'], [0.28, '#1c3868'], [0.52, '#5580c0'], [0.66, '#b8d8f6'], [0.73, '#f4fbff'], [1, '#6a88b8']]);
    artStars(ctx, 110, '#f4f8ff', 31, 390);
    artMoon(ctx, 590, 262, 144, '#f6fcff', '#a8d4ff', C.ink, false);
    artCloudBand(ctx, 250, 86, artRgba('#6a90c8', 0.85), artRgba('#2a4470', 0.85), '#d8ecff', 15, 0.9);
    artCloudBand(ctx, 430, 80, artRgba('#b8d4f0', 0.9), artRgba('#6a88b4', 0.85), '#ffffff', 28, 0.9);
    artMountain(ctx, 700, 290, '#3a5a8e', '#d8ecff', C.ink, 6, 300);
    artMountain(ctx, 740, 190, '#6a8cba', '#ffffff', C.ink, 13, 230);
    // pines
    artPine(ctx, 150, 800, 1.7, { ink: C.ink, trunk: '#2a2838', leaf1: '#24506a', leaf2: '#356a88', snow: '#f4fbff' }, 5, true);
    artPine(ctx, 360, 790, 1.25, { ink: C.ink, trunk: '#2a2838', leaf1: '#24506a', leaf2: '#356a88', snow: '#f4fbff' }, 9, true);
    artPine(ctx, 1770, 800, 1.85, { ink: C.ink, trunk: '#2a2838', leaf1: '#24506a', leaf2: '#356a88', snow: '#f4fbff' }, 7, true);
    artPine(ctx, 1600, 790, 1.2, { ink: C.ink, trunk: '#2a2838', leaf1: '#24506a', leaf2: '#356a88', snow: '#f4fbff' }, 12, true);
    // shrine roof behind right
    artPagoda(ctx, 1450, 780, 1.0, { tiers: 4, body: '#2a3048', body2: '#4a5878', roof: '#1a2038', roofLit: '#c8e0ff', trim: '#ffd88a', win: '#ffd890', ink: C.ink, glow: '#ffd890' });
    // big torii
    artTorii(ctx, 1130, 810, 1.95, { red: '#e23a30', dark: '#241c2c', shade: '#8a1e1e', ink: C.ink, trim: '#ffd88a', plaque: '#2a2238', stone: '#8a9ab8' });
    artLantern(ctx, 250, 300, 0.86, { ink: C.ink, body: '#ffd2a0', cap: '#1c2030', rope: '#1c2030' }, '#ffd2a0');
    artLantern(ctx, 860, 250, 0.72, { ink: C.ink, body: '#a8d8ff', cap: '#1c2030', rope: '#1c2030' }, '#a8d8ff');
    // snow floor
    const fy = 678;
    artFloor(ctx, fy, [[0, '#b9d3ee'], [0.35, '#8aacd6'], [1, '#3a5a8c']], '#ffffff', 0.5, 2);
    // soft snow banks only at the far edges (keeps the combat lane clean)
    ctx.save();
    for (const [xx, rr] of [[90, 320], [ART_W - 80, 340]]) {
      ctx.fillStyle = '#eaf4ff';
      ctx.beginPath(); ctx.ellipse(xx, fy + 70, rr, 86, 0, Math.PI, TAU); ctx.fill();
      artInk(ctx, artRgba('#6a88b0', 0.5), 5); ctx.stroke();
    }
    ctx.restore();
    // stone path lines in perspective
    artFloorLines(ctx, fy + 24, '#ffffff', 0.28, 960, 600, 5, 2);
    // warm lantern pools
    for (const [lx, col] of [[330, '255,210,160'], [1500, '255,214,160']]) {
      ctx.fillStyle = artRadial(ctx, lx, fy + 130, 20, 330, [[0, 'rgba(' + col + ',0.4)'], [1, 'rgba(' + col + ',0)']]);
      ctx.beginPath(); ctx.ellipse(lx, fy + 130, 330, 110, 0, 0, TAU); ctx.fill();
    }
    // snow flecks
    const r = prng(88);
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = 'rgba(255,255,255,' + (0.35 + r() * 0.5) + ')';
      ctx.beginPath(); ctx.arc(r() * ART_W, fy + r() * 380, 3 + r() * 6, 0, TAU); ctx.fill();
    }
  }
  function artSnowFg(ctx, C) {
    // snow-laden pine boughs top corners
    artPine(ctx, -70, 260, 2.2, { ink: '#0c1428', trunk: '#141828', leaf1: '#163848', leaf2: '#1e4a5c', snow: '#eaf6ff' }, 71, true);
    artPine(ctx, ART_W + 70, 240, 2.1, { ink: '#0c1428', trunk: '#141828', leaf1: '#163848', leaf2: '#1e4a5c', snow: '#eaf6ff' }, 73, true);
    artLantern(ctx, 240, 130, 1.0, { ink: '#101828', body: '#ffcf9a', cap: '#101828', rope: '#101828' }, '#ffd2a0');
    ariaSnowFg();
  }
  function ariaSnowFg() {
    const r = prng(66);
    const ctx = window.__snowFgCtx;
    if (!ctx) return;
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + r() * 0.45) + ')';
      ctx.beginPath(); ctx.arc(r() * ART_W, r() * ART_H, 3 + r() * 8, 0, TAU); ctx.fill();
    }
  }

  function artStormBackdrop(ctx, C) {
    artSky(ctx, [[0, '#060416'], [0.26, '#1a1040'], [0.5, '#38226e'], [0.64, '#6a48c0'], [0.72, '#a88aff'], [1, '#120c28']]);
    artStars(ctx, 26, '#d8c8ff', 17, 300);
    artMoon(ctx, 1360, 300, 136, '#f0e6ff', '#b08cff', C.ink, false);
    // storm cloud banks
    artCloudBand(ctx, 180, 130, artRgba('#2c1a52', 0.96), artRgba('#140c32', 0.98), '#9a7aff', 6, 1);
    artCloudBand(ctx, 330, 110, artRgba('#4a2e86', 0.95), artRgba('#221442', 0.96), '#c8a8ff', 19, 1);
    artCloudBand(ctx, 500, 90, artRgba('#6a4ac0', 0.75), artRgba('#38226e', 0.85), '#e0d0ff', 27, 0.9);
    // lightning bolts
    function bolt(x0, y0, x1, y1, seed, col, w) {
      const r = prng(seed);
      ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      const pts = [[x0, y0]];
      for (let i = 1; i < 8; i++) {
        const t = i / 8;
        pts.push([lerp(x0, x1, t) + (r() - 0.5) * 150, lerp(y0, y1, t) + (r() - 0.5) * 30]);
      }
      pts.push([x1, y1]);
      for (const [lw, c] of [[w * 7, artRgba(col, 0.18)], [w * 3.4, artRgba(col, 0.4)], [w, '#ffffff']]) {
        ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
      }
      // branch
      const bi = 4; const bx = pts[bi][0], by = pts[bi][1];
      ctx.strokeStyle = artRgba(col, 0.75); ctx.lineWidth = w * 0.7; ctx.beginPath(); ctx.moveTo(bx, by);
      ctx.lineTo(bx + 130, by + 80); ctx.lineTo(bx + 170, by + 180); ctx.stroke();
      ctx.restore();
    }
    bolt(260, -20, 420, 660, 5, '#d8c4ff', 9);
    bolt(1650, 60, 1500, 640, 11, '#b8a0ff', 8);
    bolt(960, 40, 1040, 420, 17, '#e8d8ff', 6);
    // cliffs + pagodas
    artMountain(ctx, 720, 300, '#22164a', '#a88cff', C.ink, 8, 320);
    artMountain(ctx, 760, 200, '#33205e', '#c8b0ff', C.ink, 14, 250);
    artPagoda(ctx, 430, 780, 1.05, { tiers: 5, body: '#221840', body2: '#3a2a66', roof: '#151030', roofLit: '#b090ff', trim: '#d8c0ff', win: '#b8a0ff', ink: C.ink, glow: '#c8b0ff' });
    artPagoda(ctx, 1670, 790, 0.95, { tiers: 4, body: '#221840', body2: '#3a2a66', roof: '#151030', roofLit: '#b090ff', trim: '#d8c0ff', win: '#b8a0ff', ink: C.ink, glow: '#c8b0ff' });
    artTorii(ctx, 1270, 800, 1.35, { red: '#d8405a', dark: '#1a1230', shade: '#7a1c3a', ink: C.ink, trim: '#d8c0ff', plaque: '#1c1438', stone: '#4a4268' });
    artLantern(ctx, 300, 300, 0.8, { ink: C.ink, body: '#ff5a6a', cap: '#160f2c', rope: '#160f2c' }, '#ff5a6a');
    artLantern(ctx, 1570, 290, 0.8, { ink: C.ink, body: '#c8a8ff', cap: '#160f2c', rope: '#160f2c' }, '#c8a8ff');
    // wet floor
    const fy = 676;
    artFloor(ctx, fy, [[0, '#2a2250'], [0.35, '#3a2c6a'], [1, '#0c0820']], '#c8a8ff', 0.55, 3);
    ctx.save();
    ctx.fillStyle = artRadial(ctx, 1360, 840, 30, 620, [[0, 'rgba(190,150,255,0.4)'], [0.5, 'rgba(130,90,220,0.16)'], [1, 'rgba(130,90,220,0)']]);
    ctx.beginPath(); ctx.ellipse(1360, 850, 640, 190, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = artRadial(ctx, 330, 860, 20, 480, [[0, 'rgba(255,90,120,0.25)'], [1, 'rgba(255,90,120,0)']]);
    ctx.beginPath(); ctx.ellipse(330, 860, 480, 140, 0, 0, TAU); ctx.fill();
    // lightning reflection
    ctx.strokeStyle = 'rgba(220,200,255,0.55)'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(360, 800); ctx.lineTo(420, 880); ctx.lineTo(380, 940); ctx.lineTo(460, 1020); ctx.stroke();
    ctx.restore();
    artFloorLines(ctx, fy, '#d8c0ff', 0.38, 960, 610, 8, 3);
    // rain
    const r = prng(91);
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0; i < 130; i++) {
      const xx = r() * (ART_W + 200) - 100, yy = 80 + r() * 820, len = 40 + r() * 90;
      ctx.strokeStyle = 'rgba(210,196,255,' + (0.14 + r() * 0.34) + ')'; ctx.lineWidth = 2 + r() * 2.6;
      ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx - len * 0.28, yy + len); ctx.stroke();
    }
    ctx.restore();
  }
  function artStormFg(ctx, C) {
    // dark cliff/eaves top corners + hanging chain + lantern
    ctx.fillStyle = '#0a0720';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(360, 0); ctx.lineTo(300, 70); ctx.lineTo(200, 100); ctx.lineTo(150, 190); ctx.lineTo(80, 230); ctx.lineTo(40, 330); ctx.lineTo(0, 360); ctx.closePath(); ctx.fill();
    artInk(ctx, '#050312', 8); ctx.stroke();
    ctx.fillStyle = '#0a0720';
    ctx.beginPath(); ctx.moveTo(ART_W, 0); ctx.lineTo(ART_W - 420, 0); ctx.lineTo(ART_W - 340, 80); ctx.lineTo(ART_W - 240, 120); ctx.lineTo(ART_W - 190, 220); ctx.lineTo(ART_W - 90, 260); ctx.lineTo(ART_W - 40, 370); ctx.lineTo(ART_W, 400); ctx.closePath(); ctx.fill();
    artInk(ctx, '#050312', 8); ctx.stroke();
    artLantern(ctx, 1740, 190, 1.05, { ink: '#08051a', body: '#ff5a6a', cap: '#08051a', rope: '#08051a' }, '#ff5a6a');
    artChain(ctx, 120, 140, 90, 560, { ink: '#060416', trim: '#8a70c8' }, 11);
    // foreground rain streaks
    const r = prng(93);
    for (let i = 0; i < 40; i++) {
      const xx = r() * (ART_W + 200) - 100, yy = 160 + r() * 800, len = 130 + r() * 160;
      ctx.strokeStyle = 'rgba(200,184,255,' + (0.16 + r() * 0.2) + ')'; ctx.lineWidth = 3 + r() * 2;
      ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx - len * 0.28, yy + len); ctx.stroke();
    }
  }

  function artFireBackdrop(ctx, C) {
    artSky(ctx, [[0, '#190607'], [0.25, '#52120f'], [0.48, '#b83018'], [0.64, '#ff7a24'], [0.72, '#ffc45a'], [1, '#200808']]);
    artStars(ctx, 20, '#ffe0a0', 4, 260);
    artMoon(ctx, 1230, 330, 168, '#ffe0a0', '#ff7a2e', C.ink, false);
    artCloudBand(ctx, 190, 110, artRgba('#3a0e0a', 0.96), artRgba('#1c0606', 0.98), '#ff9a4a', 5, 1);
    artCloudBand(ctx, 350, 100, artRgba('#7a2414', 0.92), artRgba('#3a0e0a', 0.94), '#ffc060', 16, 1);
    artCloudBand(ctx, 500, 80, artRgba('#d85a20', 0.68), artRgba('#6a1c10', 0.8), '#ffe0a0', 23, 0.9);
    artMountain(ctx, 710, 250, '#3a100e', '#ff8a3a', C.ink, 7, 300);
    artMountain(ctx, 750, 170, '#5a1a12', '#ffb04a', C.ink, 12, 240);
    // burning fortress wall + gate
    ctx.save();
    ctx.fillStyle = '#2a0e0c';
    ctx.fillRect(560, 560, 360, 230); ctx.fillRect(1380, 560, 360, 230);
    ctx.fillRect(900, 500, 480, 290);
    artInk(ctx, C.ink, 8);
    ctx.strokeRect(560, 560, 360, 230); ctx.strokeRect(1380, 560, 360, 230); ctx.strokeRect(900, 500, 480, 290);
    // wall crenellations
    for (let i = 0; i < 9; i++) { ctx.fillStyle = '#2a0e0c'; ctx.fillRect(560 + i * 40, 535, 26, 32); ctx.fillRect(1380 + i * 40, 535, 26, 32); ctx.fillRect(900 + i * 52, 472, 34, 34); }
    // gate arch
    ctx.fillStyle = '#0c0406';
    ctx.beginPath(); ctx.moveTo(1040, 790); ctx.lineTo(1040, 640); ctx.quadraticCurveTo(1140, 560, 1240, 640); ctx.lineTo(1240, 790); ctx.closePath(); ctx.fill();
    artInk(ctx, '#ff9a3a', 7); ctx.stroke();
    // windows
    for (const [wx, wy] of [[620, 640], [700, 640], [780, 640], [840, 640], [1450, 640], [1530, 640], [1610, 640], [1690, 640]]) {
      ctx.fillStyle = '#ff9a3a'; ctx.fillRect(wx, wy, 34, 56);
      ctx.fillStyle = '#ffe08a'; ctx.fillRect(wx + 7, wy + 8, 14, 26);
      artInk(ctx, C.ink, 4); ctx.strokeRect(wx, wy, 34, 56);
    }
    ctx.restore();
    // roof towers
    artPagoda(ctx, 330, 800, 1.25, { tiers: 5, body: '#2c0f0e', body2: '#56201a', roof: '#180808', roofLit: '#ff9a4a', trim: '#ffc060', win: '#ffb04a', ink: C.ink, glow: '#ffb04a' });
    artPagoda(ctx, 1680, 800, 1.15, { tiers: 5, body: '#2c0f0e', body2: '#56201a', roof: '#180808', roofLit: '#ff9a4a', trim: '#ffc060', win: '#ffb04a', ink: C.ink, glow: '#ffb04a' });
    // flames on wall
    const r = prng(37);
    for (let i = 0; i < 16; i++) {
      const xx = 560 + i * 80 + r() * 40, hh = 70 + r() * 130;
      const col = i % 3 === 0 ? '#ffe08a' : i % 3 === 1 ? '#ffb040' : '#ff6a24';
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(xx - 34, 560);
      ctx.bezierCurveTo(xx - 42, 520 - hh * 0.4, xx - 8, 500 - hh * 0.7, xx + (r() - 0.5) * 30, 500 - hh);
      ctx.bezierCurveTo(xx + 26, 520 - hh * 0.5, xx + 42, 530 - hh * 0.2, xx + 36, 560);
      ctx.closePath(); ctx.fill();
      artInk(ctx, C.ink, 4.5); ctx.stroke();
    }
    // braziers
    artBrazier(ctx, 660, 850, 1.0, { ink: C.ink, glow: '#ff9a3a', flame1: '#ffdf8a', flame2: '#ff9a3a', flame3: '#ff5a22', trim: '#ffc060' }, true, 3);
    artBrazier(ctx, 1520, 860, 1.0, { ink: C.ink, glow: '#ff9a3a', flame1: '#ffdf8a', flame2: '#ff9a3a', flame3: '#ff5a22', trim: '#ffc060' }, true, 8);
    // floor: charred wood with lava cracks
    const fy = 674;
    artFloor(ctx, fy, [[0, '#3a1814'], [0.35, '#56201a'], [1, '#120606']], '#ffb04a', 0.5, 4);
    // glowing cracks
    ctx.save();
    for (let i = 0; i < 14; i++) {
      let xx = r() * ART_W, yy = fy + 40 + r() * 360;
      ctx.strokeStyle = artRgba(i % 2 ? '#ff8a2a' : '#ffd05a', 0.8); ctx.lineWidth = 6 + r() * 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(xx, yy);
      for (let k = 0; k < 4; k++) { xx += (r() - 0.5) * 160; yy += 20 + r() * 50; ctx.lineTo(xx, yy); }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,240,200,0.5)'; ctx.lineWidth = 2.4; ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = artRadial(ctx, 960, 900, 30, 680, [[0, 'rgba(255,150,60,0.24)'], [1, 'rgba(255,120,40,0)']]);
    ctx.beginPath(); ctx.ellipse(960, 900, 680, 210, 0, 0, TAU); ctx.fill();
    artFloorLines(ctx, fy, '#ffb45a', 0.35, 960, 610, 8, 4);
    // embers
    for (let i = 0; i < 50; i++) {
      const xx = r() * ART_W, yy = 280 + r() * 730, rr = 2 + r() * 5;
      ctx.fillStyle = artRadial(ctx, xx, yy, 0.5, rr * 3.4, [[0, 'rgba(255,230,150,0.95)'], [0.4, 'rgba(255,150,60,0.6)'], [1, 'rgba(255,120,40,0)']]);
      ctx.beginPath(); ctx.arc(xx, yy, rr * 3.4, 0, TAU); ctx.fill();
    }
  }
  function artFireFg(ctx, C) {
    // dark burning rock bottom-left (rim-lit maroon, kept low so it doesn't swallow the floor)
    ctx.save();
    const rg = ctx.createLinearGradient(0, 800, 360, 1080);
    rg.addColorStop(0, '#5a1e18'); rg.addColorStop(0.55, '#34100f'); rg.addColorStop(1, '#160708');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.moveTo(0, ART_H); ctx.lineTo(0, 890); ctx.lineTo(90, 840); ctx.lineTo(190, 862); ctx.lineTo(280, 930); ctx.lineTo(330, ART_H); ctx.closePath(); ctx.fill();
    artInk(ctx, '#0c0405', 9); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,150,70,0.55)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(16, 884); ctx.lineTo(86, 848); ctx.lineTo(180, 868); ctx.stroke();
    ctx.strokeStyle = '#0c0405'; ctx.lineWidth = 30; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ART_W, 40); ctx.bezierCurveTo(ART_W - 260, 60, ART_W - 480, 30, ART_W - 700, 90); ctx.stroke();
    artChain(ctx, 1740, 90, 1770, 470, { ink: '#0c0405', trim: '#b85a2a' }, 10);
    const r = prng(52);
    for (let i = 0; i < 28; i++) {
      const xx = r() * ART_W, yy = r() * 500;
      ctx.fillStyle = artRadial(ctx, xx, yy, 0.5, 18, [[0, 'rgba(255,220,140,0.9)'], [0.4, 'rgba(255,140,50,0.5)'], [1, 'rgba(255,120,40,0)']]);
      ctx.beginPath(); ctx.arc(xx, yy, 18, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function artEclipseBackdrop(ctx, C) {
    artSky(ctx, [[0, '#100724'], [0.26, '#38144c'], [0.5, '#7a3068'], [0.64, '#e08a5a'], [0.72, '#ffd07a'], [1, '#1c1030']]);
    artStars(ctx, 80, '#ffe8b8', 19, 380);
    // golden halo rings in sky
    ctx.save();
    for (const [rx, ry, rr, a] of [[480, 240, 120, 0.55], [1420, 250, 140, 0.5], [960, 210, 250, 0.32]]) {
      ctx.strokeStyle = artRgba('#ffd166', a); ctx.lineWidth = 16;
      ctx.beginPath(); ctx.ellipse(rx, ry, rr, rr * 0.42, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = artRgba('#fff0b0', a * 0.8); ctx.lineWidth = 5;
      ctx.beginPath(); ctx.ellipse(rx, ry, rr, rr * 0.42, 0, 0, TAU); ctx.stroke();
    }
    ctx.restore();
    artMoon(ctx, 960, 320, 176, '#fff0c4', '#ffc44a', C.ink, true);
    // stylised rays from eclipse
    ctx.save(); ctx.translate(960, 320);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.2;
      ctx.fillStyle = artRgba('#ffd166', 0.1 + (i % 2) * 0.06);
      ctx.beginPath(); ctx.moveTo(Math.cos(a - 0.1) * 180, Math.sin(a - 0.1) * 180); ctx.lineTo(Math.cos(a - 0.14) * 680, Math.sin(a - 0.14) * 680); ctx.lineTo(Math.cos(a + 0.14) * 680, Math.sin(a + 0.14) * 680); ctx.lineTo(Math.cos(a + 0.1) * 180, Math.sin(a + 0.1) * 180); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    artCloudBand(ctx, 260, 90, artRgba('#6a2a72', 0.88), artRgba('#38184c', 0.9), '#ffd27a', 10, 0.9);
    artCloudBand(ctx, 470, 80, artRgba('#b86a86', 0.72), artRgba('#5a2a5e', 0.86), '#ffe0a0', 22, 0.9);
    // side pagodas
    artPagoda(ctx, 250, 800, 1.05, { tiers: 5, body: '#2a1840', body2: '#4a2a5c', roof: '#170e28', roofLit: '#ffd27a', trim: '#ffd166', win: '#ffd88a', ink: C.ink, glow: '#ffd166' });
    artPagoda(ctx, 1690, 800, 1.0, { tiers: 5, body: '#2a1840', body2: '#4a2a5c', roof: '#170e28', roofLit: '#ffd27a', trim: '#ffd166', win: '#ffd88a', ink: C.ink, glow: '#ffd166' });
    // palace
    artPalace(ctx, 960, 800, 1.05, {
      ink: C.ink, body: '#2f1c48', body2: '#4c2c60', roof: '#241238', roof2: '#180c2a', roofLit: '#ffd27a', trim: '#ffd166',
      col: '#c89a4a', doorGlow: '#ffe4a0', stair1: '#3a2850', stair2: '#513a68', glow: '#ffd166',
      side: { tiers: 4, body: '#2a1840', body2: '#4a2a5c', roof: '#170e28', roofLit: '#ffd27a', trim: '#ffd166', win: '#ffd88a', ink: C.ink, glow: '#ffd166' },
    });
    artLantern(ctx, 350, 300, 0.85, { ink: C.ink, body: '#ffd27a', cap: '#1c1030', rope: '#1c1030' }, '#ffd27a');
    artLantern(ctx, 1570, 320, 0.85, { ink: C.ink, body: '#ffb96a', cap: '#1c1030', rope: '#1c1030' }, '#ffd27a');
    // jade-gold floor
    const fy = 672;
    artFloor(ctx, fy, [[0, '#3a2a58'], [0.36, '#2c2048'], [1, '#120c22']], '#ffd166', 0.55, 5);
    ctx.save();
    ctx.fillStyle = artRadial(ctx, 960, 900, 40, 700, [[0, 'rgba(255,214,120,0.32)'], [0.5, 'rgba(200,150,220,0.12)'], [1, 'rgba(255,214,120,0)']]);
    ctx.beginPath(); ctx.ellipse(960, 900, 700, 210, 0, 0, TAU); ctx.fill();
    ctx.restore();
    artFloorLines(ctx, fy, '#ffd166', 0.5, 960, 610, 8, 5);
    // golden inlay circle
    ctx.save();
    ctx.strokeStyle = artRgba('#ffd166', 0.65); ctx.lineWidth = 10;
    ctx.beginPath(); ctx.ellipse(960, 880, 480, 150, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = artRgba('#fff0b0', 0.5); ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(960, 880, 380, 118, 0, 0, TAU); ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      artStarLeaf(ctx, 960 + Math.cos(a) * 480, 880 + Math.sin(a) * 150, 13, '#ffe08a', C.ink, a);
    }
    ctx.restore();
    // gold clouds
    artCloudSea(ctx, 720, { c1: 'rgba(255,214,130,0.22)', c2: 'rgba(255,230,170,0.16)', c3: 'rgba(255,240,200,0.1)', rim: '#fff0c0' }, 42, 0.9);
  }
  function artEclipseFg(ctx, C) {
    // hanging golden rings and tassels, floating orbs
    ctx.save();
    for (const [x, y, r] of [[210, 150, 90], [1730, 170, 100], [1380, 90, 55]]) {
      ctx.strokeStyle = '#1a1024'; ctx.lineWidth = 22;
      ctx.beginPath(); ctx.moveTo(x, -30); ctx.lineTo(x, y - r); ctx.stroke();
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 18;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#fff4c8'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(x - 4, y - 4, r * 0.82, Math.PI * 1.05, Math.PI * 1.7); ctx.stroke();
      artInk(ctx, '#1a1024', 7); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 8;
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(x + i * 14, y + r); ctx.lineTo(x + i * 22, y + r + 80); ctx.stroke(); }
    }
    ctx.restore();
  }

  function artAbyssBackdrop(ctx, C) {
    artSky(ctx, [[0, '#05030f'], [0.24, '#1e0834'], [0.46, '#55124a'], [0.62, '#b81e62'], [0.7, '#ff4a8a'], [1, '#12061c']]);
    artStars(ctx, 80, '#ffd8f0', 23, 380);
    artMoon(ctx, 1320, 310, 172, '#ffe0f0', '#ff4a9a', C.ink, true);
    ctx.save();
    for (const [rx, ry, rr, a] of [[420, 250, 130, 0.4], [1640, 220, 110, 0.35]]) {
      ctx.strokeStyle = artRgba('#ff7ab8', a); ctx.lineWidth = 12;
      ctx.beginPath(); ctx.ellipse(rx, ry, rr, rr * 0.4, 0, 0, TAU); ctx.stroke();
    }
    ctx.restore();
    artCloudBand(ctx, 230, 100, artRgba('#3a1044', 0.94), artRgba('#1a0826', 0.96), '#ff6ab0', 8, 1);
    artCloudBand(ctx, 430, 84, artRgba('#7a1e64', 0.8), artRgba('#35103e', 0.86), '#ffb0d0', 20, 0.9);
    // floating rocks + chains
    artFloatingRock(ctx, 250, 250, 190, 120, { rock: '#1e1230', rockLit: '#6a3a7a', glow: '#ff5a9a', ink: C.ink, trim: '#c88ab8' }, 3);
    artFloatingRock(ctx, 560, 160, 140, 90, { rock: '#1e1230', rockLit: '#6a3a7a', glow: '#ff5a9a', ink: C.ink, trim: '#c88ab8' }, 7);
    artFloatingRock(ctx, 1660, 250, 210, 130, { rock: '#1e1230', rockLit: '#6a3a7a', glow: '#ff5a9a', ink: C.ink, trim: '#c88ab8' }, 9);
    artFloatingRock(ctx, 1500, 130, 120, 70, { rock: '#1e1230', rockLit: '#6a3a7a', glow: '#58e8ff', ink: C.ink, trim: '#c88ab8' }, 12);
    // jagged black spires
    for (const [sx, sw, sh] of [[130, 150, 560], [380, 120, 420], [1730, 170, 600], [1520, 110, 380], [700, 90, 260]]) {
      ctx.fillStyle = '#0c0718';
      ctx.beginPath(); ctx.moveTo(sx - sw, 800); ctx.lineTo(sx - sw * 0.3, 800 - sh); ctx.lineTo(sx + sw * 0.16, 800 - sh * 0.72); ctx.lineTo(sx + sw * 0.36, 800 - sh * 0.9); ctx.lineTo(sx + sw, 800); ctx.closePath(); ctx.fill();
      artInk(ctx, '#04020a', 8); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,100,170,0.5)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(sx - sw * 0.28, 800 - sh * 0.96); ctx.lineTo(sx - sw * 0.1, 800 - sh * 0.62); ctx.stroke();
    }
    // broken torii
    ctx.save(); ctx.translate(480, 800); ctx.rotate(-0.08);
    artTorii(ctx, 0, 0, 1.25, { red: '#b8305e', dark: '#140a20', shade: '#6a1836', ink: C.ink, trim: '#ff8ab8', plaque: '#1a0c28', stone: '#3a2a4a' });
    ctx.restore();
    artTorii(ctx, 1640, 800, 1.3, { red: '#a82a56', dark: '#140a20', shade: '#661432', ink: C.ink, trim: '#ff8ab8', plaque: '#1a0c28', stone: '#3a2a4a' });
    // crystals
    artCrystal(ctx, 300, 840, 230, 62, { c1: '#58e8ff', c2: '#2a9ad8', glow: '#6aeaff', ink: C.ink }, 2);
    artCrystal(ctx, 1770, 860, 260, 70, { c1: '#ff5a9a', c2: '#a82272', glow: '#ff6ab0', ink: C.ink }, 6);
    artCrystal(ctx, 1130, 850, 150, 42, { c1: '#ff8ac0', c2: '#c83a8a', glow: '#ff7ab8', ink: C.ink }, 8);
    // obsidian floor with rune cracks
    const fy = 674;
    artFloor(ctx, fy, [[0, '#2a1238'], [0.32, '#1c0c2a'], [1, '#07030e']], '#ff6ab0', 0.55, 6);
    ctx.save();
    ctx.fillStyle = artRadial(ctx, 1320, 880, 30, 640, [[0, 'rgba(255,90,160,0.36)'], [0.5, 'rgba(190,60,160,0.14)'], [1, 'rgba(255,90,160,0)']]);
    ctx.beginPath(); ctx.ellipse(1320, 890, 660, 200, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = artRadial(ctx, 360, 900, 20, 460, [[0, 'rgba(90,230,255,0.24)'], [1, 'rgba(90,230,255,0)']]);
    ctx.beginPath(); ctx.ellipse(360, 900, 470, 140, 0, 0, TAU); ctx.fill();
    const r = prng(64);
    for (let i = 0; i < 13; i++) {
      let xx = r() * ART_W, yy = fy + 44 + r() * 350;
      ctx.strokeStyle = artRgba(i % 3 === 0 ? '#5ce8ff' : '#ff5a9a', 0.8); ctx.lineWidth = 6 + r() * 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(xx, yy);
      for (let k = 0; k < 4; k++) { xx += (r() - 0.5) * 170; yy += 18 + r() * 52; ctx.lineTo(xx, yy); }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,230,250,0.5)'; ctx.lineWidth = 2.4; ctx.stroke();
    }
    ctx.restore();
    artFloorLines(ctx, fy, '#ff8ac0', 0.42, 960, 610, 8, 6);
    artCrystal(ctx, 220, 1000, 150, 46, { c1: '#58e8ff', c2: '#2a9ad8', glow: '#6aeaff', ink: C.ink }, 12);
    artCrystal(ctx, 1700, 1010, 160, 52, { c1: '#ff5a9a', c2: '#a82272', glow: '#ff6ab0', ink: C.ink }, 15);
  }
  function artAbyssFg(ctx, C) {
    ctx.save();
    // dark rock + chains + crystals at corners
    ctx.fillStyle = '#08040f';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(340, 0); ctx.lineTo(300, 100); ctx.lineTo(180, 150); ctx.lineTo(120, 300); ctx.lineTo(30, 360); ctx.lineTo(0, 520); ctx.closePath(); ctx.fill();
    artInk(ctx, '#030108', 9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ART_W, 0); ctx.lineTo(ART_W - 360, 0); ctx.lineTo(ART_W - 300, 110); ctx.lineTo(ART_W - 200, 190); ctx.lineTo(ART_W - 150, 360); ctx.lineTo(ART_W - 50, 430); ctx.lineTo(ART_W, 620); ctx.closePath(); ctx.fill();
    artInk(ctx, '#030108', 9); ctx.stroke();
    artChain(ctx, 1720, 260, 1680, 700, { ink: '#08040f', trim: '#b06a98' }, 12);
    artChain(ctx, 160, 320, 220, 760, { ink: '#08040f', trim: '#58b8c8' }, 12);
    artCrystal(ctx, 1740, 1080, 260, 76, { c1: '#ff5a9a', c2: '#8a1a5a', glow: '#ff6ab0', ink: '#08040f' }, 31);
    artCrystal(ctx, 150, 1080, 220, 66, { c1: '#58e8ff', c2: '#1a5a8a', glow: '#6aeaff', ink: '#08040f' }, 33);
    ctx.restore();
  }

  function artCelestialBackdrop(ctx, C) {
    artSky(ctx, [[0, '#1a1446'], [0.24, '#443478'], [0.46, '#8a72b8'], [0.6, '#d8b8d8'], [0.68, '#ffe8b8'], [1, '#5a4a78']]);
    artStars(ctx, 130, '#fff4d0', 29, 390);
    artMoon(ctx, 960, 300, 186, '#fff6d8', '#ffd87a', C.ink, false);
    ctx.save();
    for (const [rr, a] of [[270, 0.34], [350, 0.22], [450, 0.14]]) {
      ctx.strokeStyle = artRgba('#ffe08a', a); ctx.lineWidth = 12;
      ctx.beginPath(); ctx.ellipse(960, 300, rr, rr * 0.86, 0, 0, TAU); ctx.stroke();
    }
    ctx.restore();
    artCloudBand(ctx, 270, 100, artRgba('#8a72b8', 0.8), artRgba('#54407e', 0.82), '#fff0c4', 7, 0.9);
    artCloudBand(ctx, 450, 90, artRgba('#e0c8dc', 0.85), artRgba('#9a80b8', 0.8), '#fffbe6', 21, 0.9);
    artMountain(ctx, 710, 260, '#6a5a98', '#ffe8b0', C.ink, 4, 320);
    artMountain(ctx, 750, 160, '#9a8ac0', '#fff6d0', C.ink, 14, 250);
    // floating pillars/orbs
    for (const [x, y, s] of [[300, 300, 0.9], [1640, 320, 0.9]]) {
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = '#d8c4e8'; ctx.fillRect(-26 * s, -140 * s, 52 * s, 280 * s);
      artInk(ctx, C.ink, 7); ctx.strokeRect(-26 * s, -140 * s, 52 * s, 280 * s);
      ctx.fillStyle = '#ffe08a'; ctx.fillRect(-38 * s, -160 * s, 76 * s, 26 * s); ctx.fillRect(-38 * s, 134 * s, 76 * s, 26 * s);
      artInk(ctx, C.ink, 6); ctx.strokeRect(-38 * s, -160 * s, 76 * s, 26 * s); ctx.strokeRect(-38 * s, 134 * s, 76 * s, 26 * s);
      ctx.fillStyle = artRadial(ctx, 0, 0, 2, 90 * s, [[0, 'rgba(255,240,180,0.9)'], [0.4, 'rgba(255,214,120,0.4)'], [1, 'rgba(255,214,120,0)']]);
      ctx.beginPath(); ctx.arc(0, 0, 90 * s, 0, TAU); ctx.fill();
      ctx.restore();
    }
    artPagoda(ctx, 240, 800, 1.0, { tiers: 5, body: '#3a2a5e', body2: '#5a4680', roof: '#221840', roofLit: '#ffe8b0', trim: '#ffe08a', win: '#fff0b0', ink: C.ink, glow: '#ffe08a' });
    artPagoda(ctx, 1700, 800, 1.0, { tiers: 5, body: '#3a2a5e', body2: '#5a4680', roof: '#221840', roofLit: '#ffe8b0', trim: '#ffe08a', win: '#fff0b0', ink: C.ink, glow: '#ffe08a' });
    // celestial gate / palace
    artPalace(ctx, 960, 805, 1.22, {
      ink: C.ink, body: '#3a2c62', body2: '#5a4884', roof: '#2a1e4c', roof2: '#1c1438', roofLit: '#fff0c4', trim: '#ffe08a',
      col: '#e8d4a0', doorGlow: '#fff4c8', stair1: '#d8c8e4', stair2: '#f0e4f0', glow: '#ffe08a',
      side: { tiers: 4, body: '#3a2a5e', body2: '#5a4680', roof: '#221840', roofLit: '#ffe8b0', trim: '#ffe08a', win: '#fff0b0', ink: C.ink, glow: '#ffe08a' },
    });
    // hanging golden orbs
    for (const [x, y, r] of [[520, 200, 28], [1400, 220, 32], [760, 130, 20], [1180, 150, 22]]) {
      ctx.strokeStyle = '#3a2c62'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, y - r); ctx.stroke();
      ctx.fillStyle = artRadial(ctx, x - r * 0.3, y - r * 0.3, 2, r * 2.6, [[0, '#ffffff'], [0.35, '#ffe9a8'], [0.7, '#ffd166'], [1, 'rgba(255,209,102,0)']]);
      ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, TAU); ctx.fill();
      artStar(ctx, x, y, r, 6, 0.3, 0.4); ctx.fillStyle = '#fff8d8'; ctx.fill();
      artInk(ctx, C.ink, 5); ctx.stroke();
    }
    artLantern(ctx, 360, 280, 0.8, { ink: C.ink, body: '#fff0b0', cap: '#2a1e44', rope: '#2a1e44' }, '#fff0b0');
    artLantern(ctx, 1560, 290, 0.8, { ink: C.ink, body: '#ffd88a', cap: '#2a1e44', rope: '#2a1e44' }, '#ffe0a0');
    // white-gold cloud sea
    artCloudSea(ctx, 690, { c1: 'rgba(255,246,220,0.6)', c2: 'rgba(255,236,190,0.5)', c3: 'rgba(255,248,230,0.36)', rim: '#fffbe6' }, 47, 0.95);
    // marble floor
    const fy = 676;
    artFloor(ctx, fy, [[0, '#e8dcc8'], [0.34, '#cdbedc'], [1, '#6a5a88']], '#ffe08a', 0.5, 7);
    ctx.save();
    ctx.fillStyle = artRadial(ctx, 960, 900, 40, 700, [[0, 'rgba(255,240,180,0.38)'], [0.5, 'rgba(255,230,170,0.14)'], [1, 'rgba(255,230,170,0)']]);
    ctx.beginPath(); ctx.ellipse(960, 900, 700, 210, 0, 0, TAU); ctx.fill();
    ctx.restore();
    artFloorLines(ctx, fy, '#ffe08a', 0.5, 960, 610, 8, 7);
    ctx.save();
    ctx.strokeStyle = artRgba('#ffe08a', 0.6); ctx.lineWidth = 10;
    ctx.beginPath(); ctx.ellipse(960, 890, 500, 155, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = artRgba('#7a6ab0', 0.5); ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(960, 890, 380, 118, 0, 0, TAU); ctx.stroke();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; artStarLeaf(ctx, 960 + Math.cos(a) * 500, 890 + Math.sin(a) * 155, 14, '#fff0b0', C.ink, a); }
    ctx.restore();
    // sparkles
    const r = prng(73);
    for (let i = 0; i < 34; i++) {
      const xx = r() * ART_W, yy = 200 + r() * 620;
      ctx.fillStyle = artRadial(ctx, xx, yy, 1, 22, [[0, 'rgba(255,250,220,0.9)'], [1, 'rgba(255,240,180,0)']]);
      ctx.beginPath(); ctx.arc(xx, yy, 22, 0, TAU); ctx.fill();
    }
  }
  function artCelestialFg(ctx, C) {
    ctx.save();
    // golden cloud puffs bottom corners + ornate hanging lanterns
    for (const [x, y, s, flip] of [[120, 1040, 1.9, 1], [1810, 1030, 2.0, -1]]) {
      ctx.save(); ctx.translate(x, y); ctx.scale(flip, 1);
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 ? '#f8ecd0' : '#fff8e8';
        ctx.beginPath(); ctx.ellipse(i * 70 - 60, -i * 34, 130 - i * 16, 76 - i * 10, 0, Math.PI, TAU); ctx.fill();
        artInk(ctx, '#2a2048', 7); ctx.stroke();
      }
      ctx.restore();
    }
    artLantern(ctx, 1780, 170, 1.1, { ink: '#201838', body: '#ffe6a0', cap: '#201838', rope: '#201838' }, '#ffe6a0');
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(90, 0); ctx.lineTo(90, 120); ctx.stroke();
    artStar(ctx, 90, 160, 46, 8, 0.2, 0.36); ctx.fillStyle = '#ffe6a0'; ctx.fill(); artInk(ctx, '#201838', 7); ctx.stroke();
    ctx.restore();
  }

  // ============================================================================
  // v8: eight additional painted stage themes (levels 9-16 / indices 8-15)
  // ============================================================================
  function artWisp(ctx, x, y, s, col, ink, seed) {
    const r = prng(seed || 3);
    ctx.save();
    ctx.fillStyle = artRadial(ctx, x, y, 2, 130 * s, [[0, artRgba(col, 0.62)], [0.42, artRgba(col, 0.24)], [1, artRgba(col, 0)]]);
    ctx.beginPath(); ctx.arc(x, y, 130 * s, 0, TAU); ctx.fill();
    for (let i = 0; i < 3; i++) {
      const ox = (i - 1) * 14 * s, oy = (r() - 0.5) * 10 * s, hh = (34 + r() * 24) * s;
      ctx.fillStyle = i === 1 ? artMix(col, '#ffffff', 0.55) : col;
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy + 16 * s);
      ctx.bezierCurveTo(x + ox + 17 * s, y + oy + 4 * s, x + ox + 10 * s, y + oy - hh * 0.7, x + ox + (r() - 0.5) * 10 * s, y + oy - hh);
      ctx.bezierCurveTo(x + ox - 12 * s, y + oy - hh * 0.5, x + ox - 16 * s, y + oy + 2 * s, x + ox, y + oy + 16 * s);
      ctx.closePath(); ctx.fill();
      artInk(ctx, artRgba(ink, 0.65), 2.6 * s); ctx.stroke();
    }
    ctx.restore();
  }
  function artLily(ctx, x, y, s, col, col2, stem, ink, rot, glow) {
    ctx.save();
    const hh = 96 * s;
    ctx.translate(x, y);
    ctx.strokeStyle = stem; ctx.lineWidth = 4.4 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-12 * s, -hh * 0.55, 0, -hh); ctx.stroke();
    ctx.strokeStyle = artRgba(ink, 0.75); ctx.lineWidth = 1.6 * s; ctx.stroke();
    ctx.translate(0, -hh);
    if (glow) {
      ctx.fillStyle = artRadial(ctx, 0, 0, 2, 74 * s, [[0, artRgba(glow, 0.42)], [0.5, artRgba(glow, 0.14)], [1, artRgba(glow, 0)]]);
      ctx.beginPath(); ctx.arc(0, 0, 74 * s, 0, TAU); ctx.fill();
    }
    ctx.rotate(rot || 0);
    for (let i = 0; i < 7; i++) {
      const a = -2.9 + i * 0.82 + (i % 2 ? 0.16 : -0.1);
      const len = (54 + (i % 3) * 12) * s;
      const ex = Math.cos(a) * len, ey = Math.sin(a) * len;
      const nx = -Math.sin(a), ny = Math.cos(a);
      const w = 8 * s;
      ctx.fillStyle = i % 2 ? col2 : col;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(ex * 0.3 + nx * w * 1.9, ey * 0.3 + ny * w * 1.9, ex * 0.85 + nx * w * 1.2, ey * 0.85 + ny * w * 1.2, ex + nx * w * 0.2, ey + ny * w * 0.2);
      ctx.bezierCurveTo(ex * 0.9 - nx * w * 1.6, ey * 0.9 - ny * w * 1.6, ex * 0.34 - nx * w * 1.8, ey * 0.34 - ny * w * 1.8, 0, 0);
      ctx.closePath(); ctx.fill();
      artInk(ctx, ink, 2.6 * s); ctx.stroke();
      // curled tip
      ctx.strokeStyle = col2; ctx.lineWidth = 2.6 * s;
      ctx.beginPath(); ctx.moveTo(ex + nx * w * 0.2, ey + ny * w * 0.2);
      ctx.quadraticCurveTo(ex + Math.cos(a + 0.8) * 18 * s, ey + Math.sin(a + 0.8) * 18 * s, ex + Math.cos(a + 1.5) * 8 * s, ey + Math.sin(a + 1.5) * 8 * s);
      ctx.stroke();
    }
    // long stamens
    for (let i = 0; i < 6; i++) {
      const a = -2.5 + i * 0.94;
      const len = (58 + (i % 2) * 18) * s;
      const ex = Math.cos(a) * len, ey = Math.sin(a) * len - 8 * s;
      ctx.strokeStyle = i % 2 ? col2 : col; ctx.lineWidth = 2.2 * s;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(ex * 0.5, ey * 0.35 - 12 * s, ex, ey); ctx.stroke();
      ctx.fillStyle = '#fff0c0'; ctx.beginPath(); ctx.arc(ex, ey, 3.6 * s, 0, TAU); ctx.fill();
      artInk(ctx, ink, 1.6 * s); ctx.stroke();
    }
    ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(0, 0, 6 * s, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function artLilyField(ctx, y0, y1, n, seed, C, size) {
    const r = prng(seed || 5);
    ctx.save();
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const yy = lerp(y0, y1, Math.pow(t, 0.72)) + (r() - 0.5) * 26;
      const xx = r() * (ART_W + 160) - 80;
      const s = (size || 1) * (0.48 + 0.7 * ((yy - y0) / Math.max(1, y1 - y0))) * (0.8 + r() * 0.45);
      artLily(ctx, xx, yy, s, r() > 0.35 ? C.petal : C.petal2, C.petal2, C.stem, C.ink, (r() - 0.5) * 0.5, C.glow);
    }
    ctx.restore();
  }
  function artWater(ctx, y0, y1, stops, col, colDark, seed, refl) {
    ctx.save();
    ctx.fillStyle = artLinear(ctx, 0, y0, 0, y1, stops);
    ctx.fillRect(0, y0, ART_W, y1 - y0);
    if (refl) {
      ctx.fillStyle = artRadial(ctx, refl.x, refl.y, 10, refl.w || 300, [[0, artRgba(refl.col || col, 0.44)], [0.5, artRgba(refl.col || col, 0.16)], [1, artRgba(refl.col || col, 0)]]);
      ctx.beginPath(); ctx.ellipse(refl.x, refl.y, (refl.w || 300), (refl.h || 150), 0, 0, TAU); ctx.fill();
    }
    const r = prng(seed || 11);
    for (let i = 0; i < 72; i++) {
      const yy = y0 + Math.pow(r(), 1.35) * (y1 - y0);
      const xx = r() * ART_W, len = 60 + r() * 330, lw = 2 + r() * 5.5;
      ctx.strokeStyle = artRgba(i % 3 ? colDark : col, 0.16 + r() * 0.34);
      ctx.lineWidth = lw; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(xx, yy);
      ctx.bezierCurveTo(xx + len * 0.3, yy - 4, xx + len * 0.7, yy + 4, xx + len, yy); ctx.stroke();
    }
    ctx.restore();
  }
  function artGear(ctx, x, y, r, teeth, C, rot) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot || 0);
    ctx.fillStyle = C.body; ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a0 = (i / teeth) * TAU, a1 = ((i + 0.36) / teeth) * TAU, a2 = ((i + 0.5) / teeth) * TAU, a3 = ((i + 0.86) / teeth) * TAU;
      ctx.lineTo(Math.cos(a0) * r * 0.84, Math.sin(a0) * r * 0.84);
      ctx.lineTo(Math.cos(a1) * r * 0.84, Math.sin(a1) * r * 0.84);
      ctx.lineTo(Math.cos(a1 + 0.03) * r, Math.sin(a1 + 0.03) * r);
      ctx.lineTo(Math.cos(a2 - 0.03) * r, Math.sin(a2 - 0.03) * r);
      ctx.lineTo(Math.cos(a2) * r * 0.84, Math.sin(a2) * r * 0.84);
      ctx.lineTo(Math.cos(a3) * r * 0.84, Math.sin(a3) * r * 0.84);
    }
    ctx.closePath(); ctx.fill(); artInk(ctx, C.ink, Math.max(4, r * 0.025)); ctx.stroke();
    ctx.fillStyle = C.body2; ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, TAU); ctx.fill();
    artInk(ctx, C.ink, Math.max(3, r * 0.02)); ctx.stroke();
    // spokes
    ctx.save(); ctx.strokeStyle = C.body; ctx.lineWidth = r * 0.1;
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2); ctx.lineTo(Math.cos(a) * r * 0.64, Math.sin(a) * r * 0.64); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = C.hi || C.trim || '#ffd166'; ctx.beginPath(); ctx.arc(0, 0, r * 0.26, 0, TAU); ctx.fill();
    artInk(ctx, C.ink, Math.max(3, r * 0.02)); ctx.stroke();
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(0, 0, r * 0.1, 0, TAU); ctx.fill();
    // rim highlight
    ctx.strokeStyle = artRgba(C.hi || '#ffe0a0', 0.55); ctx.lineWidth = Math.max(3, r * 0.03);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.8, Math.PI * 1.05, Math.PI * 1.6); ctx.stroke();
    ctx.restore();
  }
  function artMeteor(ctx, x, y, r, ang, len, C, seed) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(ang || -0.6);
    ctx.fillStyle = artRadial(ctx, 0, 0, 2, r * 4.4, [[0, artRgba(C.glow || '#ffcf6a', 0.72)], [0.4, artRgba(C.glow || '#ffcf6a', 0.26)], [1, artRgba(C.glow || '#ffcf6a', 0)]]);
    ctx.beginPath(); ctx.arc(0, 0, r * 4.4, 0, TAU); ctx.fill();
    // tail
    const g = ctx.createLinearGradient(-len, 0, 0, 0);
    g.addColorStop(0, artRgba(C.tail || '#b06aff', 0)); g.addColorStop(0.55, artRgba(C.tail || '#b06aff', 0.5)); g.addColorStop(1, artRgba(C.core || '#fff0c0', 0.96));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -r * 0.8); ctx.quadraticCurveTo(-len * 0.6, -r * 0.5, -len, -r * 0.12); ctx.lineTo(-len, r * 0.12); ctx.quadraticCurveTo(-len * 0.6, r * 0.5, 0, r * 0.8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.core || '#fff0c0'; ctx.beginPath(); ctx.moveTo(0, -r * 0.42); ctx.quadraticCurveTo(-len * 0.5, -r * 0.24, -len * 0.82, 0); ctx.quadraticCurveTo(-len * 0.5, r * 0.24, 0, r * 0.42); ctx.closePath(); ctx.fill();
    // rock
    const rr = prng(seed || 4);
    ctx.fillStyle = C.rock || '#3a2a4a'; ctx.beginPath();
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; const q = r * (0.78 + rr() * 0.34); ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
    ctx.closePath(); ctx.fill(); artInk(ctx, C.ink || '#1a1024', Math.max(4, r * 0.09)); ctx.stroke();
    ctx.fillStyle = artRgba(C.core || '#ffe0a0', 0.85); ctx.beginPath(); ctx.arc(-r * 0.12, -r * 0.1, r * 0.46, 0, TAU); ctx.fill();
    ctx.fillStyle = C.glow || '#ffb85a'; ctx.beginPath(); ctx.arc(-r * 0.18, -r * 0.16, r * 0.22, 0, TAU); ctx.fill();
    // sparks
    for (let i = 0; i < 10; i++) {
      const tt = rr(); const px = -tt * len * 0.9, py = (rr() - 0.5) * r * 2.2 * (0.4 + tt);
      ctx.fillStyle = artRgba(i % 2 ? C.core || '#fff0c0' : C.glow || '#ffb85a', 0.4 + rr() * 0.5);
      ctx.beginPath(); ctx.arc(px, py, 1.6 + rr() * 3.4, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  function artStele(ctx, x, base, s, C, seed, broken) {
    const r = prng(seed || 4);
    ctx.save(); ctx.translate(x, base);
    ctx.fillStyle = C.stone || '#2e2a44';
    ctx.beginPath();
    if (broken) { ctx.moveTo(-46 * s, 0); ctx.lineTo(-40 * s, -150 * s); ctx.lineTo(-16 * s, -128 * s); ctx.lineTo(4 * s, -160 * s); ctx.lineTo(30 * s, -110 * s); ctx.lineTo(44 * s, -132 * s); ctx.lineTo(48 * s, 0); }
    else { ctx.moveTo(-48 * s, 0); ctx.lineTo(-44 * s, -170 * s); ctx.quadraticCurveTo(-40 * s, -204 * s, 0, -212 * s); ctx.quadraticCurveTo(40 * s, -204 * s, 44 * s, -170 * s); ctx.lineTo(48 * s, 0); }
    ctx.closePath(); ctx.fill(); artInk(ctx, C.ink || '#120c1e', 6 * s); ctx.stroke();
    ctx.fillStyle = C.stone2 || '#4a4466';
    ctx.beginPath(); ctx.moveTo(-36 * s, -16 * s); ctx.lineTo(-32 * s, -164 * s); ctx.lineTo(0, -190 * s); ctx.lineTo(30 * s, -160 * s); ctx.lineTo(34 * s, -16 * s); ctx.closePath(); ctx.fill();
    artInk(ctx, artRgba(C.ink || '#120c1e', 0.6), 3 * s); ctx.stroke();
    // glowing runes
    ctx.strokeStyle = artRgba(C.glow || '#ffd166', 0.9); ctx.lineWidth = 4.4 * s; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const yy = -150 * s + i * 30 * s;
      ctx.beginPath();
      ctx.moveTo(-16 * s, yy); ctx.lineTo(12 * s, yy);
      if (i % 2) { ctx.moveTo(0, yy - 8 * s); ctx.lineTo(0, yy + 8 * s); ctx.lineTo(10 * s, yy + 8 * s); }
      else { ctx.moveTo(-10 * s, yy - 8 * s); ctx.lineTo(-10 * s, yy + 8 * s); ctx.lineTo(6 * s, yy - 8 * s); ctx.lineTo(6 * s, yy + 8 * s); }
      ctx.stroke();
    }
    ctx.fillStyle = artRadial(ctx, 0, -120 * s, 4, 110 * s, [[0, artRgba(C.glow || '#ffd166', 0.3)], [1, artRgba(C.glow || '#ffd166', 0)]]);
    ctx.beginPath(); ctx.arc(0, -120 * s, 110 * s, 0, TAU); ctx.fill();
    // base slab
    ctx.fillStyle = C.stone2 || '#4a4466'; ctx.fillRect(-62 * s, -10 * s, 124 * s, 20 * s); artInk(ctx, C.ink || '#120c1e', 5 * s); ctx.strokeRect(-62 * s, -10 * s, 124 * s, 20 * s);
    // cracks
    ctx.strokeStyle = artRgba(C.ink || '#120c1e', 0.7); ctx.lineWidth = 2.4 * s;
    for (let i = 0; i < 3; i++) { let px = (r() - 0.5) * 50 * s, py = -30 * s - r() * 100 * s; ctx.beginPath(); ctx.moveTo(px, py); for (let k = 0; k < 3; k++) { px += (r() - 0.5) * 22 * s; py -= 10 * s + r() * 16 * s; ctx.lineTo(px, py); } ctx.stroke(); }
    ctx.restore();
  }
  function artBoat(ctx, x, y, s, C) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    // glow under
    ctx.fillStyle = artRadial(ctx, 0, 22, 4, 220, [[0, artRgba(C.glow || '#ffd27a', 0.32)], [1, artRgba(C.glow || '#ffd27a', 0)]]);
    ctx.beginPath(); ctx.ellipse(0, 26, 230, 52, 0, 0, TAU); ctx.fill();
    // hull
    ctx.fillStyle = C.hull || '#1a1418';
    ctx.beginPath(); ctx.moveTo(-168, 6); ctx.quadraticCurveTo(-104, 58, 0, 58); ctx.quadraticCurveTo(110, 58, 176, 0); ctx.quadraticCurveTo(130, 22, 78, 24); ctx.lineTo(-116, 24); ctx.quadraticCurveTo(-146, 22, -168, 6); ctx.closePath(); ctx.fill();
    artInk(ctx, C.ink || '#0c0a0e', 7); ctx.stroke();
    ctx.fillStyle = C.hullLit || '#3a2a2a'; ctx.beginPath(); ctx.moveTo(-152, 10); ctx.quadraticCurveTo(-96, 42, 0, 42); ctx.quadraticCurveTo(100, 42, 160, 8); ctx.lineTo(120, 18); ctx.lineTo(-110, 18); ctx.closePath(); ctx.fill();
    // prow
    ctx.fillStyle = C.hull || '#1a1418'; ctx.beginPath(); ctx.moveTo(150, 2); ctx.quadraticCurveTo(206, -18, 220, -56); ctx.quadraticCurveTo(232, -22, 204, 12); ctx.closePath(); ctx.fill(); artInk(ctx, C.ink || '#0c0a0e', 6); ctx.stroke();
    // lantern post
    ctx.strokeStyle = C.ink || '#0c0a0e'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(-96, 20); ctx.lineTo(-96, -132); ctx.lineTo(-62, -150); ctx.stroke();
    ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(-88, -144, 13, 0, TAU); ctx.fill(); artInk(ctx, C.ink || '#0c0a0e', 4); ctx.stroke();
    ctx.fillStyle = artRadial(ctx, -88, -144, 2, 80, [[0, 'rgba(255,210,122,0.7)'], [1, 'rgba(255,210,122,0)']]); ctx.beginPath(); ctx.arc(-88, -144, 80, 0, TAU); ctx.fill();
    // ferryman silhouette
    ctx.fillStyle = C.ferry || '#0a0810';
    ctx.beginPath(); ctx.moveTo(40, 22); ctx.quadraticCurveTo(36, -38, 44, -62); ctx.quadraticCurveTo(56, -82, 68, -60); ctx.quadraticCurveTo(76, -30, 72, 22); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(56, -82, 18, 0, TAU); ctx.fill();
    ctx.fillStyle = C.hat || '#221a22'; ctx.beginPath(); ctx.ellipse(56, -94, 38, 10, 0.05, 0, TAU); ctx.fill(); artInk(ctx, C.ink || '#0c0a0e', 5); ctx.stroke();
    ctx.strokeStyle = C.ink || '#0c0a0e'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(84, -70); ctx.lineTo(140, 64); ctx.stroke();
    ctx.restore();
  }
  function artReeds(ctx, x, base, h, s, C, seed) {
    const r = prng(seed || 6);
    ctx.save(); ctx.translate(x, base);
    for (let i = 0; i < 14; i++) {
      const lean = (r() - 0.5) * 0.5, hh = h * (0.55 + r() * 0.55), xx = (r() - 0.5) * 120 * s;
      ctx.strokeStyle = i % 3 ? C.stalk : C.stalk2; ctx.lineWidth = (4 + r() * 4) * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(xx, 0); ctx.quadraticCurveTo(xx + lean * hh * 0.4, -hh * 0.55, xx + lean * hh, -hh); ctx.stroke();
      ctx.strokeStyle = artRgba(C.ink, 0.45); ctx.lineWidth = 1.6 * s; ctx.stroke();
      if (i % 3 === 0) {
        // cattail / seed head
        const tx = xx + lean * hh, ty = -hh;
        ctx.fillStyle = C.head || '#6a5236'; ctx.beginPath(); ctx.ellipse(tx, ty - 16 * s, 9 * s, 28 * s, lean * 0.6, 0, TAU); ctx.fill(); artInk(ctx, C.ink, 3 * s); ctx.stroke();
      }
    }
    ctx.restore();
  }
  function artPillar(ctx, x, base, h, s, C) {
    ctx.save(); ctx.translate(x, base);
    // glow halo
    ctx.fillStyle = artRadial(ctx, 0, -h * 0.55 * s, 10, h * 0.55 * s, [[0, artRgba(C.glow || '#ffe6a0', 0.34)], [0.55, artRgba(C.glow || '#ffe6a0', 0.12)], [1, artRgba(C.glow || '#ffe6a0', 0)]]);
    ctx.beginPath(); ctx.arc(0, -h * 0.55 * s, h * 0.55 * s, 0, TAU); ctx.fill();
    // base
    ctx.fillStyle = C.stone2 || '#d8c8a8'; ctx.fillRect(-52 * s, -34 * s, 104 * s, 34 * s); artInk(ctx, C.ink, 6 * s); ctx.strokeRect(-52 * s, -34 * s, 104 * s, 34 * s);
    ctx.fillStyle = C.stone || '#f0e4c8'; ctx.fillRect(-40 * s, -56 * s, 80 * s, 22 * s); artInk(ctx, C.ink, 5 * s); ctx.strokeRect(-40 * s, -56 * s, 80 * s, 22 * s);
    // shaft
    ctx.fillStyle = C.stone || '#f0e4c8';
    ctx.beginPath(); ctx.moveTo(-30 * s, -56 * s); ctx.lineTo(-26 * s, -h * s + 40 * s); ctx.lineTo(26 * s, -h * s + 40 * s); ctx.lineTo(30 * s, -56 * s); ctx.closePath(); ctx.fill(); artInk(ctx, C.ink, 6 * s); ctx.stroke();
    // fluting
    ctx.strokeStyle = artRgba(C.ink, 0.34); ctx.lineWidth = 3 * s;
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 10 * s, -64 * s); ctx.lineTo(i * 9 * s, -h * s + 48 * s); ctx.stroke(); }
    // gold rings
    ctx.fillStyle = C.trim || '#ffd166';
    for (const yy of [-h * 0.32, -h * 0.68]) { ctx.fillRect(-36 * s, yy * s, 72 * s, 16 * s); artInk(ctx, C.ink, 4 * s); ctx.strokeRect(-36 * s, yy * s, 72 * s, 16 * s); }
    // capital
    ctx.fillStyle = C.stone || '#f0e4c8'; ctx.fillRect(-46 * s, -h * s, 92 * s, 44 * s); artInk(ctx, C.ink, 6 * s); ctx.strokeRect(-46 * s, -h * s, 92 * s, 44 * s);
    ctx.fillStyle = C.trim || '#ffd166'; ctx.fillRect(-56 * s, -h * s - 14 * s, 112 * s, 18 * s); artInk(ctx, C.ink, 5 * s); ctx.strokeRect(-56 * s, -h * s - 14 * s, 112 * s, 18 * s);
    // light orb
    ctx.fillStyle = artRadial(ctx, 0, -h * s - 44 * s, 2, 70 * s, [[0, '#ffffff'], [0.35, C.glow || '#ffe6a0'], [0.7, artRgba(C.glow || '#ffe6a0', 0.5)], [1, artRgba(C.glow || '#ffe6a0', 0)]]);
    ctx.beginPath(); ctx.arc(0, -h * s - 44 * s, 70 * s, 0, TAU); ctx.fill();
    artStar(ctx, 0, -h * s - 44 * s, 20 * s, 6, 0.3, 0.4); ctx.fillStyle = '#fffbe6'; ctx.fill(); artInk(ctx, C.ink, 4 * s); ctx.stroke();
    ctx.restore();
  }
  function artSkull(ctx, x, y, s, C) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(C.rot || 0);
    ctx.fillStyle = C.bone || '#e8e2cc';
    ctx.beginPath(); ctx.ellipse(0, -18 * s, 30 * s, 28 * s, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-18 * s, 2 * s); ctx.lineTo(-16 * s, 24 * s); ctx.lineTo(16 * s, 24 * s); ctx.lineTo(18 * s, 2 * s); ctx.closePath(); ctx.fill();
    artInk(ctx, C.ink || '#081412', 4 * s); ctx.stroke();
    artInk(ctx, C.ink || '#081412', 4 * s); ctx.beginPath(); ctx.ellipse(0, -18 * s, 30 * s, 28 * s, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = C.ink || '#081412';
    ctx.beginPath(); ctx.ellipse(-11 * s, -20 * s, 8 * s, 10 * s, -0.2, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(11 * s, -20 * s, 8 * s, 10 * s, 0.2, 0, TAU); ctx.fill();
    if (C.glow) {
      ctx.fillStyle = artRgba(C.glow, 0.85);
      ctx.beginPath(); ctx.arc(-11 * s, -20 * s, 3.4 * s, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(11 * s, -20 * s, 3.4 * s, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = C.ink || '#081412'; ctx.beginPath(); ctx.moveTo(0, -6 * s); ctx.lineTo(-4 * s, 2 * s); ctx.lineTo(4 * s, 2 * s); ctx.closePath(); ctx.fill();
    for (let i = -2; i <= 2; i++) { ctx.fillRect(i * 7 * s - 2 * s, 14 * s, 4 * s, 10 * s); }
    ctx.restore();
  }
  function artFurnace(ctx, x, base, s, C) {
    ctx.save(); ctx.translate(x, base);
    const ink = C.ink || '#0a0e14';
    // glow pool
    ctx.fillStyle = artRadial(ctx, 0, -90 * s, 10, 380 * s, [[0, artRgba(C.glow || '#ff7a2a', 0.6)], [0.45, artRgba(C.glow || '#ff7a2a', 0.22)], [1, artRgba(C.glow || '#ff7a2a', 0)]]);
    ctx.beginPath(); ctx.arc(0, -90 * s, 380 * s, 0, TAU); ctx.fill();
    // chimney
    ctx.fillStyle = '#1c242e'; ctx.beginPath(); ctx.moveTo(-66 * s, -250 * s); ctx.lineTo(-80 * s, -500 * s); ctx.lineTo(-38 * s, -500 * s); ctx.lineTo(-30 * s, -250 * s); ctx.closePath(); ctx.fill(); artInk(ctx, ink, 7 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(40 * s, -250 * s); ctx.lineTo(48 * s, -470 * s); ctx.lineTo(86 * s, -470 * s); ctx.lineTo(70 * s, -250 * s); ctx.closePath(); ctx.fill(); artInk(ctx, ink, 7 * s); ctx.stroke();
    ctx.fillStyle = '#2a3644'; ctx.fillRect(-92 * s, -520 * s, 62 * s, 24 * s); artInk(ctx, ink, 6 * s); ctx.strokeRect(-92 * s, -520 * s, 62 * s, 24 * s);
    // body
    ctx.fillStyle = C.body || '#26303c';
    ctx.beginPath(); ctx.moveTo(-190 * s, 0); ctx.lineTo(-160 * s, -210 * s); ctx.quadraticCurveTo(-130 * s, -270 * s, 0, -276 * s); ctx.quadraticCurveTo(130 * s, -270 * s, 160 * s, -210 * s); ctx.lineTo(190 * s, 0); ctx.closePath(); ctx.fill(); artInk(ctx, ink, 9 * s); ctx.stroke();
    ctx.fillStyle = C.body2 || '#3a4656';
    ctx.beginPath(); ctx.moveTo(-150 * s, -30 * s); ctx.lineTo(-128 * s, -196 * s); ctx.quadraticCurveTo(-96 * s, -242 * s, 0, -246 * s); ctx.quadraticCurveTo(96 * s, -242 * s, 128 * s, -196 * s); ctx.lineTo(150 * s, -30 * s); ctx.closePath(); ctx.fill();
    artInk(ctx, artRgba(ink, 0.6), 5 * s); ctx.stroke();
    // furnace mouth (arched, blazing)
    ctx.fillStyle = '#120a08';
    ctx.beginPath(); ctx.moveTo(-86 * s, 0); ctx.lineTo(-86 * s, -110 * s); ctx.quadraticCurveTo(-82 * s, -176 * s, 0, -178 * s); ctx.quadraticCurveTo(82 * s, -176 * s, 86 * s, -110 * s); ctx.lineTo(86 * s, 0); ctx.closePath(); ctx.fill();
    artInk(ctx, ink, 9 * s); ctx.stroke();
    ctx.fillStyle = artRadial(ctx, 0, -50 * s, 6, 130 * s, [[0, '#fff8d0'], [0.28, '#ffd166'], [0.56, '#ff7a1e'], [0.8, '#b8240c'], [1, 'rgba(120,20,8,0)']]);
    ctx.beginPath(); ctx.moveTo(-76 * s, 0); ctx.lineTo(-76 * s, -104 * s); ctx.quadraticCurveTo(-72 * s, -162 * s, 0, -164 * s); ctx.quadraticCurveTo(72 * s, -162 * s, 76 * s, -104 * s); ctx.lineTo(76 * s, 0); ctx.closePath(); ctx.fill();
    // molten pour
    ctx.fillStyle = 'rgba(255,120,30,0.9)'; ctx.beginPath(); ctx.moveTo(-20 * s, -14 * s); ctx.quadraticCurveTo(-8 * s, 22 * s, 0, 56 * s); ctx.quadraticCurveTo(10 * s, 20 * s, 24 * s, -14 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe6a0'; ctx.beginPath(); ctx.moveTo(-8 * s, -14 * s); ctx.quadraticCurveTo(-4 * s, 18 * s, 0, 44 * s); ctx.quadraticCurveTo(5 * s, 18 * s, 10 * s, -14 * s); ctx.closePath(); ctx.fill();
    // rivets & bands
    ctx.fillStyle = '#151c24';
    for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc(-128 * s + i * 37 * s, -214 * s, 7 * s, 0, TAU); ctx.fill(); ctx.fillStyle = '#5a6a7a'; ctx.beginPath(); ctx.arc(-130 * s + i * 37 * s, -216 * s, 3 * s, 0, TAU); ctx.fill(); ctx.fillStyle = '#151c24'; }
    // pipes
    ctx.strokeStyle = '#18202a'; ctx.lineWidth = 22 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(150 * s, -160 * s); ctx.lineTo(260 * s, -160 * s); ctx.lineTo(292 * s, -60 * s); ctx.lineTo(292 * s, 0); ctx.stroke();
    ctx.strokeStyle = C.body2 || '#3a4656'; ctx.lineWidth = 9 * s; ctx.stroke();
    ctx.strokeStyle = '#18202a'; ctx.lineWidth = 18 * s;
    ctx.beginPath(); ctx.moveTo(-160 * s, -120 * s); ctx.lineTo(-250 * s, -120 * s); ctx.lineTo(-250 * s, -30 * s); ctx.stroke();
    ctx.strokeStyle = C.pipe || '#c05a28'; ctx.lineWidth = 7 * s; ctx.stroke();
    ctx.restore();
  }
  function artCart(ctx, x, base, s, C) {
    ctx.save(); ctx.translate(x, base);
    ctx.fillStyle = C.body || '#232c36';
    ctx.beginPath(); ctx.moveTo(-70 * s, -42 * s); ctx.lineTo(70 * s, -42 * s); ctx.lineTo(58 * s, 12 * s); ctx.lineTo(-58 * s, 12 * s); ctx.closePath(); ctx.fill(); artInk(ctx, C.ink || '#0a0e14', 6 * s); ctx.stroke();
    ctx.fillStyle = C.body2 || '#3a4656'; ctx.fillRect(-70 * s, -54 * s, 140 * s, 14 * s); artInk(ctx, C.ink || '#0a0e14', 4 * s); ctx.strokeRect(-70 * s, -54 * s, 140 * s, 14 * s);
    // ore heap glowing
    ctx.fillStyle = C.ore || '#ff8a2a';
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-40 * s + i * 16 * s, -58 * s - (i % 2) * 9 * s, 12 * s, 0, TAU); ctx.fill(); artInk(ctx, C.ink || '#0a0e14', 3.4 * s); ctx.stroke(); }
    ctx.fillStyle = '#ffe0a0'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-28 * s + i * 18 * s, -62 * s, 4 * s, 0, TAU); ctx.fill(); }
    // wheels
    for (const wx of [-42 * s, 42 * s]) {
      ctx.fillStyle = '#12181e'; ctx.beginPath(); ctx.arc(wx, 34 * s, 26 * s, 0, TAU); ctx.fill(); artInk(ctx, C.ink || '#0a0e14', 6 * s); ctx.stroke();
      ctx.fillStyle = '#5a6878'; ctx.beginPath(); ctx.arc(wx, 34 * s, 14 * s, 0, TAU); ctx.fill(); artInk(ctx, C.ink || '#0a0e14', 4 * s); ctx.stroke();
    }
    ctx.restore();
  }
  function artGate(ctx, cx, base, s, C) {
    const ink = C.ink || '#040c0a';
    ctx.save(); ctx.translate(cx, base);
    // portal glow
    ctx.fillStyle = artRadial(ctx, 0, -260 * s, 20, 430 * s, [[0, artRgba(C.glow, 0.72)], [0.36, artRgba(C.glow, 0.34)], [0.72, artRgba(C.glow, 0.1)], [1, artRgba(C.glow, 0)]]);
    ctx.beginPath(); ctx.arc(0, -260 * s, 430 * s, 0, TAU); ctx.fill();
    // portal interior
    ctx.fillStyle = '#04120e';
    ctx.beginPath(); ctx.moveTo(-176 * s, 0); ctx.lineTo(-176 * s, -300 * s); ctx.quadraticCurveTo(-160 * s, -420 * s, 0, -438 * s); ctx.quadraticCurveTo(160 * s, -420 * s, 176 * s, -300 * s); ctx.lineTo(176 * s, 0); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.moveTo(-176 * s, 0); ctx.lineTo(-176 * s, -300 * s); ctx.quadraticCurveTo(-160 * s, -420 * s, 0, -438 * s); ctx.quadraticCurveTo(160 * s, -420 * s, 176 * s, -300 * s); ctx.lineTo(176 * s, 0); ctx.closePath(); ctx.clip();
    // vortex swirls inside
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = artRgba(i % 2 ? C.glow : C.glow2 || '#eaffd0', 0.16 + i * 0.08); ctx.lineWidth = (16 - i * 2) * s;
      ctx.beginPath(); ctx.ellipse((i - 2.5) * 22 * s, -220 * s, (60 + i * 26) * s, (150 + i * 22) * s, 0.4 + i * 0.2, 0.3, Math.PI * 1.6); ctx.stroke();
    }
    ctx.fillStyle = artRadial(ctx, 0, -250 * s, 10, 180 * s, [[0, 'rgba(240,255,245,0.95)'], [0.3, artRgba(C.glow, 0.7)], [0.7, artRgba(C.glow, 0.25)], [1, artRgba(C.glow, 0)]]);
    ctx.beginPath(); ctx.ellipse(0, -250 * s, 190 * s, 230 * s, 0, 0, TAU); ctx.fill();
    ctx.restore();
    // door leaves (open)
    ctx.fillStyle = '#0a1a16'; ctx.beginPath(); ctx.moveTo(-176 * s, 0); ctx.lineTo(-176 * s, -300 * s); ctx.lineTo(-214 * s, -322 * s); ctx.lineTo(-214 * s, 0); ctx.closePath(); ctx.fill(); artInk(ctx, ink, 8 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(176 * s, 0); ctx.lineTo(176 * s, -300 * s); ctx.lineTo(214 * s, -322 * s); ctx.lineTo(214 * s, 0); ctx.closePath(); ctx.fill(); artInk(ctx, ink, 8 * s); ctx.stroke();
    // pillars
    for (const sx of [-1, 1]) {
      ctx.fillStyle = C.pillar || '#14241e';
      ctx.fillRect(sx * 250 * s - 44 * s, -470 * s, 88 * s, 470 * s); artInk(ctx, ink, 9 * s); ctx.strokeRect(sx * 250 * s - 44 * s, -470 * s, 88 * s, 470 * s);
      ctx.fillStyle = C.pillar2 || '#243a30';
      ctx.fillRect(sx * 250 * s - 32 * s, -450 * s, 26 * s, 430 * s);
      // carved bands
      ctx.fillStyle = C.trim || '#5affc8';
      for (const yy of [-420, -300, -160, -40]) { ctx.fillRect(sx * 250 * s - 50 * s, yy * s, 100 * s, 14 * s); artInk(ctx, ink, 5 * s); ctx.strokeRect(sx * 250 * s - 50 * s, yy * s, 100 * s, 14 * s); }
      // plinth
      ctx.fillStyle = C.pillar2 || '#243a30'; ctx.fillRect(sx * 250 * s - 74 * s, -30 * s, 148 * s, 30 * s); artInk(ctx, ink, 8 * s); ctx.strokeRect(sx * 250 * s - 74 * s, -30 * s, 148 * s, 30 * s);
      // skulls on plinth
      artSkull(ctx, sx * 250 * s - (sx > 0 ? 40 : 0) * s, -30 * s, 0.92 * s, { ink, bone: '#ded8be', glow: C.glow, rot: sx * 0.12 });
      artSkull(ctx, sx * 250 * s + (sx > 0 ? 46 : -46) * s, -24 * s, 0.72 * s, { ink, bone: '#cfc9b0', glow: C.glow, rot: -sx * 0.16 });
    }
    // beam + roof
    ctx.fillStyle = C.pillar || '#14241e'; ctx.fillRect(-310 * s, -500 * s, 620 * s, 44 * s); artInk(ctx, ink, 9 * s); ctx.strokeRect(-310 * s, -500 * s, 620 * s, 44 * s);
    ctx.fillStyle = C.roof || '#0c1814';
    ctx.beginPath(); ctx.moveTo(-390 * s, -500 * s); ctx.quadraticCurveTo(-360 * s, -606 * s, -180 * s, -624 * s); ctx.lineTo(0, -604 * s); ctx.lineTo(180 * s, -624 * s); ctx.quadraticCurveTo(360 * s, -606 * s, 390 * s, -500 * s); ctx.lineTo(330 * s, -520 * s); ctx.lineTo(0, -544 * s); ctx.lineTo(-330 * s, -520 * s); ctx.closePath(); ctx.fill(); artInk(ctx, ink, 10 * s); ctx.stroke();
    // roof ridge horns
    ctx.fillStyle = C.roof || '#0c1814';
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 180 * s, -622 * s); ctx.quadraticCurveTo(sx * 312 * s, -668 * s, sx * 344 * s, -744 * s); ctx.quadraticCurveTo(sx * 270 * s, -686 * s, sx * 220 * s, -652 * s); ctx.closePath(); ctx.fill(); artInk(ctx, ink, 9 * s); ctx.stroke(); }
    // oni face on roof
    ctx.fillStyle = C.pillar || '#14241e'; ctx.beginPath(); ctx.ellipse(0, -560 * s, 96 * s, 58 * s, 0, 0, TAU); ctx.fill(); artInk(ctx, ink, 8 * s); ctx.stroke();
    ctx.fillStyle = C.glow; for (const sx of [-1, 1]) { ctx.save(); ctx.translate(sx * 38 * s, -566 * s); ctx.rotate(sx * -0.22); ctx.beginPath(); ctx.ellipse(0, 0, 22 * s, 11 * s, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#fffbe6'; ctx.beginPath(); ctx.ellipse(sx * 4 * s, 0, 8 * s, 5 * s, 0, 0, TAU); ctx.fill(); ctx.fillStyle = C.glow; ctx.restore(); }
    ctx.strokeStyle = ink; ctx.lineWidth = 7 * s; ctx.beginPath(); ctx.moveTo(-22 * s, -534 * s); ctx.quadraticCurveTo(0, -546 * s, 22 * s, -534 * s); ctx.stroke();
    // hanging chains + wisps
    artChain(ctx, -250 * s, -500 * s, -330 * s, -230 * s, { ink, trim: C.trim || '#5affc8' }, 9);
    artChain(ctx, 250 * s, -500 * s, 336 * s, -210 * s, { ink, trim: C.trim || '#5affc8' }, 9);
    // plaque
    ctx.fillStyle = '#0a1410'; ctx.fillRect(-72 * s, -582 * s, 144 * s, 56 * s); artInk(ctx, C.trim || '#5affc8', 6 * s); ctx.strokeRect(-72 * s, -582 * s, 144 * s, 56 * s);
    ctx.fillStyle = C.glow; ctx.font = 'bold ' + Math.round(38 * s) + 'px "STKaiti","KaiTi",serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('鬼门', 0, -552 * s);
    ctx.restore();
  }
  function artSun(ctx, cx, cy, r, core, glow, ink) {
    ctx.save();
    ctx.fillStyle = artRadial(ctx, cx, cy, r * 0.5, r * 4.2, [[0, artRgba(glow, 0.62)], [0.4, artRgba(glow, 0.25)], [1, artRgba(glow, 0)]]);
    ctx.beginPath(); ctx.arc(cx, cy, r * 4.2, 0, TAU); ctx.fill();
    // alternating rays
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU + 0.08, w = 0.055 + (i % 3) * 0.022;
      const len = r * (i % 2 ? 1.6 : 1.32);
      ctx.fillStyle = artRgba(glow, i % 2 ? 0.22 : 0.14);
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a - w) * r * 1.05, cy + Math.sin(a - w) * r * 1.05); ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len); ctx.lineTo(cx + Math.cos(a + w) * r * 1.05, cy + Math.sin(a + w) * r * 1.05); ctx.closePath(); ctx.fill();
    }
    for (let i = 2; i >= 0; i--) { ctx.strokeStyle = artRgba(glow, 0.18 + i * 0.1); ctx.lineWidth = Math.max(3, r * 0.03); ctx.beginPath(); ctx.arc(cx, cy, r * (1.16 + i * 0.28), 0, TAU); ctx.stroke(); }
    ctx.fillStyle = artRadial(ctx, cx - r * 0.26, cy - r * 0.28, r * 0.06, r * 1.1, [[0, '#ffffff'], [0.4, core], [1, artMix(core, glow, 0.55)]]);
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
    artInk(ctx, ink, Math.max(4, r * 0.035)); ctx.stroke();
    // stylised flame crest / sun bird motif
    ctx.strokeStyle = artRgba('#fff8e0', 0.8); ctx.lineWidth = Math.max(4, r * 0.04);
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.7, Math.PI * 1.08, Math.PI * 1.52); ctx.stroke();
    ctx.restore();
  }
  function artAurora(ctx, y0, col1, col2, seed, alpha) {
    const r = prng(seed || 7);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const y = y0 + i * 34 + r() * 20, h = 60 + r() * 80, a = (alpha || 0.28) * (0.6 + r() * 0.6);
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, artRgba(i % 2 ? col2 : col1, 0)); g.addColorStop(0.45, artRgba(i % 2 ? col2 : col1, a)); g.addColorStop(1, artRgba(col1, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(-40, y + h);
      let x = -40;
      while (x < ART_W + 60) { const w = 240 + r() * 330; ctx.bezierCurveTo(x + w * 0.25, y - h * 0.4, x + w * 0.7, y + h * 0.5, x + w, y + h * 0.6); x += w * 0.8; }
      ctx.lineTo(ART_W + 60, y + h * 2.2); ctx.lineTo(-40, y + h * 2.2); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  function artWing(ctx, x, y, s, flip, C) {
    ctx.save(); ctx.translate(x, y); ctx.scale(flip, 1);
    // arm
    ctx.strokeStyle = C.ink; ctx.lineWidth = 26 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(180 * s, -100 * s, 360 * s, -160 * s); ctx.stroke();
    ctx.strokeStyle = C.gold; ctx.lineWidth = 12 * s; ctx.stroke();
    for (let i = 0; i < 9; i++) {
      const t = i / 8, bx = 40 * s + t * 320 * s, by = -20 * s - t * 140 * s - Math.sin(t * 3.1) * 34 * s;
      const len = (150 + (1 - t) * 130) * s, ang = -1.62 + t * 0.86;
      const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len;
      ctx.fillStyle = i % 2 ? C.feather : C.feather2;
      ctx.beginPath(); ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + Math.cos(ang - 0.5) * len * 0.6, by + Math.sin(ang - 0.5) * len * 0.6, ex, ey);
      ctx.quadraticCurveTo(bx + Math.cos(ang + 0.5) * len * 0.7, by + Math.sin(ang + 0.5) * len * 0.7, bx + 14 * s, by + 8 * s);
      ctx.closePath(); ctx.fill(); artInk(ctx, C.ink, 6 * s); ctx.stroke();
      ctx.strokeStyle = artRgba(C.hi || '#ffe6a0', 0.7); ctx.lineWidth = 4 * s;
      ctx.beginPath(); ctx.moveTo(bx + 8 * s, by - 2 * s); ctx.quadraticCurveTo(bx + Math.cos(ang - 0.1) * len * 0.55, by + Math.sin(ang - 0.1) * len * 0.55, ex * 0.94 + bx * 0.06, ey * 0.94 + by * 0.06); ctx.stroke();
    }
    // joint gear
    artGear(ctx, 0, 0, 44 * s, 10, { body: C.gold, body2: C.gold2 || '#8a6a2a', hi: '#fff0c0', ink: C.ink }, 0.2);
    ctx.restore();
  }

  // ---- L9 三途川 · 彼岸花海 / 黄泉渡口 ----
  function artSanzuBackdrop(ctx, C) {
    artSky(ctx, [[0, '#07040c'], [0.22, '#1c0818'], [0.44, '#4a0e24'], [0.58, '#a8142e'], [0.68, '#ff5648'], [0.74, '#ffb07a'], [1, '#160710']]);
    artStars(ctx, 46, '#e8ffe8', 41, 360);
    artMoon(ctx, 1380, 286, 156, '#f2fff4', '#a8ffd8', C.ink, false);
    artCloudBand(ctx, 210, 96, artRgba('#3a0a1c', 0.94), artRgba('#140510', 0.96), '#ff6a5a', 12, 0.96);
    artCloudBand(ctx, 392, 82, artRgba('#7a1428', 0.82), artRgba('#2a0816', 0.92), '#ffb07a', 27, 0.9);
    artCloudBand(ctx, 520, 66, artRgba('#2a1a1e', 0.5), artRgba('#140a10', 0.74), '#d8ffd8', 33, 0.72);
    // far black hills + withered trees
    artMountain(ctx, 646, 230, '#240a18', '#ff6a5a', C.ink, 11, 280);
    artMountain(ctx, 684, 150, '#3c0e20', '#ff9a72', C.ink, 17, 230);
    for (const [tx, ts, fl] of [[210, 0.9, 1], [1730, 1.0, -1], [700, 0.62, 1], [1300, 0.6, -1]]) {
      ctx.save(); ctx.strokeStyle = '#160810'; ctx.lineWidth = 16 * ts; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tx, 700);
      ctx.bezierCurveTo(tx - 20 * fl * ts, 620, tx + 44 * fl * ts, 560, tx + 10 * fl * ts, 480);
      ctx.bezierCurveTo(tx - 30 * fl * ts, 430, tx + 70 * fl * ts, 420, tx + 110 * fl * ts, 372); ctx.stroke();
      ctx.lineWidth = 8 * ts; ctx.beginPath(); ctx.moveTo(tx + 20 * fl * ts, 560); ctx.quadraticCurveTo(tx + 90 * fl * ts, 520, tx + 140 * fl * ts, 470); ctx.stroke();
      ctx.lineWidth = 5 * ts; ctx.beginPath(); ctx.moveTo(tx - 4 * fl * ts, 620); ctx.quadraticCurveTo(tx - 80 * fl * ts, 580, tx - 110 * fl * ts, 520); ctx.stroke();
      ctx.restore();
    }
    // spider lily sea on the far bank
    artLilyField(ctx, 590, 672, 42, 83, { petal: '#ff2e44', petal2: '#ff7a5a', stem: '#1a4a34', ink: C.ink, glow: '#ff5a5a' }, 0.86);
    // black river with pale-moon reflection + ghost fires
    artWater(ctx, 604, 792, [[0, '#2a0a16'], [0.35, '#140610'], [0.72, '#1c0a12'], [1, '#3a0e18']], '#ff6a6a', '#5a1a2a', 81, { x: 1380, y: 700, w: 340, h: 120, col: '#c8ffe0' });
    ctx.save();
    for (let i = 0; i < 34; i++) { const r = prng(90 + i); const yy = 624 + r() * 150; ctx.strokeStyle = artRgba(i % 2 ? '#ff8a7a' : '#c8ffe0', 0.18 + r() * 0.28); ctx.lineWidth = 2 + r() * 4; const xx = r() * ART_W, len = 40 + r() * 200; ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + len, yy + (r() - 0.5) * 6); ctx.stroke(); }
    ctx.restore();
    // ferry + pier
    artBoat(ctx, 360, 742, 1.02, { ink: '#0c0810', hull: '#1c1016', hullLit: '#3a2428', glow: '#ffd27a', ferry: '#0a0810', hat: '#2a1e22' });
    ctx.save(); ctx.strokeStyle = '#1a1014'; ctx.lineWidth = 16; ctx.lineCap = 'butt';
    for (const px of [150, 220, 290]) { ctx.beginPath(); ctx.moveTo(px, 760); ctx.lineTo(px - 12, 642); ctx.stroke(); ctx.strokeStyle = artRgba('#ff8a6a', 0.5); ctx.lineWidth = 4; ctx.stroke(); ctx.strokeStyle = '#1a1014'; ctx.lineWidth = 16; }
    ctx.fillStyle = '#221418'; ctx.fillRect(130, 634, 190, 18); artInk(ctx, C.ink, 6); ctx.strokeRect(130, 634, 190, 18);
    ctx.restore();
    // stone lanterns + floating ghost lamps + wisps
    artLantern(ctx, 1130, 520, 0.7, { ink: C.ink, body: '#d8e8d0', cap: '#1a1016', rope: '#1a1016' }, '#a8ffd8');
    artLantern(ctx, 1640, 480, 0.66, { ink: C.ink, body: '#ffd8a8', cap: '#1a1016', rope: '#1a1016' }, '#ffb07a');
    for (const [wx, wy, ws, hole] of [[1150, 560, 0.7, '#a8ffd8'], [1490, 540, 0.55, '#a8ffd8'], [820, 580, 0.5, '#ffd27a'], [1700, 600, 0.62, '#a8ffd8'], [520, 560, 0.5, '#a8ffd8']]) artWisp(ctx, wx, wy, ws, hole, C.ink, wx);
    for (const [lx, ly, ls] of [[860, 300, 0.72], [1180, 360, 0.6], [1580, 380, 0.66]]) {
      ctx.strokeStyle = '#1a1016'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx, ly - 40 * ls); ctx.stroke();
      artLantern(ctx, lx, ly, ls, { ink: '#140c12', body: '#d8f4e0', cap: '#140c12', rope: '#140c12' }, '#a8ffd8');
    }
    // floor: blood-stone walkway between lily banks
    const fy = 672;
    artFloor(ctx, fy, [[0, '#3a1018'], [0.3, '#260c14'], [0.6, '#1a0812'], [1, '#0a0508']], '#ff6a5a', 0.55, 0);
    ctx.save();
    ctx.fillStyle = artRadial(ctx, 1380, 900, 40, 660, [[0, 'rgba(180,255,220,0.22)'], [0.5, 'rgba(255,110,90,0.12)'], [1, 'rgba(255,110,90,0)']]);
    ctx.beginPath(); ctx.ellipse(1380, 900, 660, 200, 0, 0, TAU); ctx.fill();
    ctx.restore();
    artFloorLines(ctx, fy, '#ff7a6a', 0.36, 960, 610, 7, 0);
    // red glow veins / cracks
    const r = prng(51);
    for (let i = 0; i < 12; i++) {
      let xx = r() * ART_W, yy = fy + 40 + r() * 320;
      ctx.strokeStyle = artRgba(i % 3 ? '#ff4a4a' : '#8dffc0', 0.6); ctx.lineWidth = 5 + r() * 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(xx, yy); for (let k = 0; k < 4; k++) { xx += (r() - 0.5) * 150; yy += 16 + r() * 44; ctx.lineTo(xx, yy); } ctx.stroke();
      ctx.strokeStyle = artRgba('#ffe6c0', 0.4); ctx.lineWidth = 1.8; ctx.stroke();
    }
    // near lily clusters on the banks
    artLilyField(ctx, 800, 1000, 22, 37, { petal: '#ff3048', petal2: '#ff8a60', stem: '#1a4a34', ink: C.ink, glow: '#ff5a5a' }, 1.24);
    for (let i = 0; i < 10; i++) { const rr = prng(140 + i); const xx = 120 + rr() * 420, yy = 960 + rr() * 80; artLily(ctx, xx, yy, 1.5 + rr() * 0.5, '#ff2e44', '#ff8a60', '#1a4a34', C.ink, (rr() - 0.5) * 0.5, '#ff5a5a'); }
    for (let i = 0; i < 26; i++) { const rr = prng(160 + i); const xx = rr() * ART_W, yy = fy + 24 + rr() * 360; ctx.save(); ctx.globalAlpha = 0.6 + rr() * 0.3; artStarLeaf(ctx, xx, yy, 7 + rr() * 10, i % 2 ? '#ff4a4a' : '#ff8a6a', artRgba(C.ink, 0.6), rr() * TAU); ctx.restore(); }
  }
  function artSanzuFg(ctx, C) {
    ctx.save();
    // foreground spider lilies framing the lower corners
    for (const [x, y, s, rot] of [[84, 1042, 2.5, -0.24], [190, 1066, 2.1, 0.18], [1780, 1052, 2.5, 0.2], [1672, 1072, 2.0, -0.2], [1120, 1082, 1.7, 0.1]]) {
      artLily(ctx, x, y, s, '#ff2e44', '#ff8a60', '#123a28', '#140610', rot, '#ff5a5a');
    }
    // hanging ghost lanterns at the top corners
    artLantern(ctx, 140, 126, 1.24, { ink: '#140c12', body: '#d8f4e0', cap: '#140c12', rope: '#140c12' }, '#a8ffd8');
    artLantern(ctx, 1782, 150, 1.16, { ink: '#140c12', body: '#ffd8b0', cap: '#140c12', rope: '#140c12' }, '#ffb07a');
    artWisp(ctx, 270, 210, 1.1, '#a8ffd8', '#140c12', 3);
    artWisp(ctx, 1650, 240, 0.9, '#a8ffd8', '#140c12', 8);
    // dark boughs top corners
    ctx.strokeStyle = '#120810'; ctx.lineWidth = 30; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-20, 40); ctx.bezierCurveTo(180, 10, 300, 90, 480, 54); ctx.stroke();
    ctx.strokeStyle = '#3a1820'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(-20, 30); ctx.bezierCurveTo(180, 2, 300, 82, 480, 46); ctx.stroke();
    ctx.strokeStyle = '#120810'; ctx.lineWidth = 26; ctx.beginPath(); ctx.moveTo(1940, 60); ctx.bezierCurveTo(1760, 20, 1660, 100, 1520, 70); ctx.stroke();
    const r = prng(41);
    for (let i = 0; i < 14; i++) artStarLeaf(ctx, 40 + r() * 480, 20 + r() * 110, 14 + r() * 16, i % 3 ? '#ff3a48' : '#ff8a5a', '#140610', r() * TAU);
    ctx.restore();
  }

  // ---- L10 黑铁狱 · 熔炉矿坑 ----
  function artIronBackdrop(ctx, C) {
    artSky(ctx, [[0, '#04070c'], [0.2, '#0a111a'], [0.42, '#101e2c'], [0.58, '#241c20'], [0.66, '#5a2414'], [0.72, '#a8441c'], [1, '#0c0a0c']]);
    // cavern ceiling trusses & pipes
    ctx.save();
    ctx.fillStyle = '#070b10'; ctx.fillRect(0, 0, ART_W, 120);
    ctx.strokeStyle = '#1a2836'; ctx.lineWidth = 26; ctx.lineCap = 'butt';
    for (const [x0, y0, x1, y1] of [[0, 96, 520, 150], [480, 150, 920, 70], [900, 70, 1400, 150], [1360, 150, 1920, 80], [0, 26, 1920, 26]]) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
    ctx.strokeStyle = '#34485c'; ctx.lineWidth = 8;
    for (const [x0, y0, x1, y1] of [[0, 90, 520, 144], [480, 144, 920, 64], [900, 64, 1400, 144], [1360, 144, 1920, 74], [0, 20, 1920, 20]]) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
    ctx.strokeStyle = '#070b10'; ctx.lineWidth = 22;
    for (const px of [120, 360, 720, 1120, 1500, 1780]) { ctx.beginPath(); ctx.moveTo(px, 24); ctx.lineTo(px, 175); ctx.stroke(); }
    ctx.restore();
    artCloudBand(ctx, 200, 90, artRgba('#141c26', 0.9), artRgba('#080c12', 0.95), '#ff7a3a', 8, 0.9);
    artCloudBand(ctx, 420, 96, artRgba('#3a241c', 0.6), artRgba('#1a1014', 0.8), '#ffb060', 22, 0.75);
    // distant furnace haze
    ctx.fillStyle = artRadial(ctx, 960, 660, 40, 760, [[0, 'rgba(255,120,40,0.34)'], [0.5, 'rgba(255,90,30,0.14)'], [1, 'rgba(255,90,30,0)']]);
    ctx.beginPath(); ctx.ellipse(960, 660, 760, 280, 0, 0, TAU); ctx.fill();
    // far mine structures / catwalks
    ctx.save();
    ctx.strokeStyle = '#0c131c'; ctx.lineWidth = 14;
    for (const [x0, y0, x1, y1] of [[40, 560, 420, 540], [1500, 540, 1880, 560], [380, 560, 460, 700], [1540, 540, 1470, 700]]) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
    ctx.strokeStyle = '#2a3a4a'; ctx.lineWidth = 5;
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(40 + i * 46, 560 - i * 2); ctx.lineTo(40 + i * 46, 600 - i * 2); ctx.stroke(); }
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(1500 + i * 46, 540 + i * 2); ctx.lineTo(1500 + i * 46, 580 + i * 2); ctx.stroke(); }
    ctx.restore();
    // big gears behind
    artGear(ctx, 330, 500, 210, 14, { body: '#1c2836', body2: '#2c3c4e', hi: '#ff9a4a', ink: C.ink }, 0.2);
    artGear(ctx, 1720, 470, 250, 16, { body: '#1a2432', body2: '#283646', hi: '#ff9a4a', ink: C.ink }, 0.35);
    artGear(ctx, 1600, 640, 130, 12, { body: '#222e3c', body2: '#34465a', hi: '#ffb060', ink: C.ink }, 0.1);
    // furnace + crucible + cart
    artFurnace(ctx, 620, 792, 1.06, { ink: '#080c12', body: '#26303c', body2: '#3a4656', glow: '#ff7a2a', pipe: '#c05a28' });
    artFurnace(ctx, 1560, 790, 0.72, { ink: '#080c12', body: '#222c38', body2: '#34404e', glow: '#ff9a3a', pipe: '#a04a22' });
    artCart(ctx, 235, 792, 1.15, { ink: '#080c12', body: '#232c36', body2: '#3a4656', ore: '#ff8a2a' });
    // rails
    ctx.save();
    ctx.strokeStyle = '#0a1016'; ctx.lineWidth = 14;
    ctx.beginPath(); ctx.moveTo(120, 812); ctx.lineTo(620, 808); ctx.stroke();
    ctx.strokeStyle = '#4a5a6a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(120, 808); ctx.lineTo(620, 804); ctx.stroke();
    ctx.strokeStyle = '#16202a'; ctx.lineWidth = 12;
    for (let x = 140; x < 640; x += 62) { ctx.beginPath(); ctx.moveTo(x, 792); ctx.lineTo(x, 826); ctx.stroke(); }
    ctx.restore();
    // molten iron channel / falls
    ctx.save();
    const lg = ctx.createLinearGradient(0, 690, 0, 800);
    lg.addColorStop(0, '#ffe6a0'); lg.addColorStop(0.35, '#ff9a2a'); lg.addColorStop(1, '#a82a0c');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.moveTo(760, 706); ctx.bezierCurveTo(900, 700, 1040, 724, 1120, 760); ctx.bezierCurveTo(1240, 790, 1360, 786, 1460, 770); ctx.lineTo(1460, 800); ctx.bezierCurveTo(1300, 818, 1040, 806, 900, 776); ctx.bezierCurveTo(820, 758, 780, 742, 748, 730); ctx.closePath(); ctx.fill();
    artInk(ctx, '#3a1008', 8); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,248,210,0.85)'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(768, 716); ctx.bezierCurveTo(900, 712, 1040, 736, 1124, 770); ctx.stroke();
    ctx.restore();
    // anvil & chains
    ctx.save(); ctx.translate(1040, 790);
    ctx.fillStyle = '#1a222c'; ctx.beginPath(); ctx.moveTo(-70, 0); ctx.lineTo(-52, -30); ctx.lineTo(-22, -30); ctx.lineTo(-22, -62); ctx.lineTo(22, -62); ctx.lineTo(22, -30); ctx.lineTo(52, -30); ctx.lineTo(70, 0); ctx.closePath(); ctx.fill(); artInk(ctx, C.ink, 7); ctx.stroke();
    ctx.fillStyle = '#344050'; ctx.fillRect(-54, -76, 108, 16); artInk(ctx, C.ink, 5); ctx.strokeRect(-54, -76, 108, 16);
    ctx.restore();
    for (const [x0, y0, x1, y1, n] of [[80, 120, 250, 600, 16], [1870, 110, 1700, 560, 16], [1300, 120, 1380, 400, 10], [540, 120, 500, 330, 8]]) artChain(ctx, x0, y0, x1, y1, { ink: '#060a0e', trim: '#6a7a8a' }, n);
    // embers & smoke glow spots
    const r = prng(91);
    for (let i = 0; i < 46; i++) { const xx = r() * ART_W, yy = 200 + r() * 520; ctx.fillStyle = artRadial(ctx, xx, yy, 1, 14 + r() * 16, [[0, 'rgba(255,200,120,0.8)'], [1, 'rgba(255,120,40,0)']]); ctx.beginPath(); ctx.arc(xx, yy, 24, 0, TAU); ctx.fill(); }
    // floor: riveted steel + glowing seams
    const fy = 674;
    artFloor(ctx, fy, [[0, '#232c36'], [0.3, '#161e26'], [0.7, '#0e141a'], [1, '#060809']], '#ff8a3a', 0.5, 4);
    artFloorLines(ctx, fy, '#ff8a3a', 0.34, 960, 610, 8, 4);
    ctx.save();
    ctx.strokeStyle = 'rgba(6,10,14,0.6)'; ctx.lineWidth = 5;
    for (let i = 0; i < 9; i++) { const yy = fy + 24 + Math.pow(i / 9, 1.5) * 380; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(ART_W, yy); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(120,150,180,0.18)'; ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) { const yy = fy + 20 + Math.pow(i / 9, 1.5) * 380; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(ART_W, yy); ctx.stroke(); }
    for (let i = 0; i < 30; i++) { const rr = prng(200 + i); const xx = 40 + rr() * 1840, yy = fy + 34 + rr() * 350; ctx.fillStyle = '#0c1218'; ctx.beginPath(); ctx.arc(xx, yy, 6, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(150,180,210,0.5)'; ctx.beginPath(); ctx.arc(xx - 2, yy - 2, 2.4, 0, TAU); ctx.fill(); }
    ctx.restore();
    // molten cracks & puddles
    const rr = prng(64);
    for (let i = 0; i < 10; i++) {
      let xx = rr() * ART_W, yy = fy + 50 + rr() * 300;
      ctx.strokeStyle = artRgba('#ff7a2a', 0.85); ctx.lineWidth = 7 + rr() * 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(xx, yy); for (let k = 0; k < 4; k++) { xx += (rr() - 0.5) * 170; yy += 18 + rr() * 48; ctx.lineTo(xx, yy); } ctx.stroke();
      ctx.strokeStyle = 'rgba(255,240,190,0.8)'; ctx.lineWidth = 2.6; ctx.stroke();
    }
    for (const [px, py, pw] of [[300, 980, 260], [1420, 1020, 320], [940, 950, 180]]) {
      ctx.fillStyle = artRadial(ctx, px, py, 4, pw, [[0, 'rgba(255,240,180,0.9)'], [0.35, 'rgba(255,150,50,0.72)'], [0.75, 'rgba(200,70,20,0.4)'], [1, 'rgba(160,50,16,0)']]);
      ctx.beginPath(); ctx.ellipse(px, py, pw, pw * 0.28, 0, 0, TAU); ctx.fill();
    }
    // near-deck props (drawn after the floor so they sit on the walkway)
    ctx.save();
    ctx.strokeStyle = '#0a1016'; ctx.lineWidth = 15; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(110, 850); ctx.lineTo(560, 838); ctx.stroke();
    ctx.strokeStyle = '#4a5a6a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(110, 844); ctx.lineTo(560, 832); ctx.stroke();
    ctx.strokeStyle = '#16202a'; ctx.lineWidth = 13;
    for (let x = 130; x < 570; x += 58) { ctx.beginPath(); ctx.moveTo(x, 828); ctx.lineTo(x, 862); ctx.stroke(); }
    ctx.restore();
    artCart(ctx, 360, 846, 1.9, { ink: '#060a0e', body: '#232c36', body2: '#3a4656', ore: '#ff8a2a' });
    artCart(ctx, 1600, 900, 1.45, { ink: '#060a0e', body: '#1e2630', body2: '#34404e', ore: '#ff9a3a' });
    // near anvil + glowing ingot
    ctx.save(); ctx.translate(1160, 940); ctx.scale(1.55, 1.55);
    ctx.fillStyle = artRadial(ctx, 0, -30, 4, 150, [[0, 'rgba(255,150,60,0.42)'], [1, 'rgba(255,150,60,0)']]); ctx.beginPath(); ctx.arc(0, -30, 150, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1a222c'; ctx.beginPath(); ctx.moveTo(-78, 0); ctx.lineTo(-56, -34); ctx.lineTo(-24, -34); ctx.lineTo(-24, -68); ctx.lineTo(24, -68); ctx.lineTo(24, -34); ctx.lineTo(56, -34); ctx.lineTo(78, 0); ctx.closePath(); ctx.fill(); artInk(ctx, '#04070a', 8); ctx.stroke();
    ctx.fillStyle = '#344050'; ctx.fillRect(-60, -84, 120, 18); artInk(ctx, '#04070a', 6); ctx.strokeRect(-60, -84, 120, 18);
    ctx.fillStyle = '#ffd27a'; ctx.fillRect(-24, -104, 48, 16); artInk(ctx, '#7a3a10', 4); ctx.strokeRect(-24, -104, 48, 16);
    ctx.restore();
    // foreground chain stanchions at the deck edges
    for (const px of [90, 1840]) { ctx.fillStyle = '#0c131a'; ctx.fillRect(px - 16, 820, 32, 120); artInk(ctx, '#04070a', 6); ctx.strokeRect(px - 16, 820, 32, 120); artGear(ctx, px, 820, 34, 10, { body: '#26303c', body2: '#3a4656', hi: '#ff9a4a', ink: '#04070a' }, 0.2); }
    artChain(ctx, -40, 700, 520, 730, { ink: '#04070a', trim: '#6a7a8a' }, 14);
    artChain(ctx, 1960, 700, 1400, 730, { ink: '#04070a', trim: '#6a7a8a' }, 14);
    // extra sparks rising from the forge
    const r2 = prng(87);
    for (let i = 0; i < 26; i++) { const xx = 380 + r2() * 500, yy = 560 + r2() * 380; ctx.fillStyle = artRadial(ctx, xx, yy, 1, 8 + r2() * 12, [[0, 'rgba(255,230,160,0.95)'], [1, 'rgba(255,120,40,0)']]); ctx.beginPath(); ctx.arc(xx, yy, 20, 0, TAU); ctx.fill(); }
  }
  function artIronFg(ctx, C) {
    ctx.save();
    // heavy chains + hook at the top
    for (const [x0, y0, x1, y1, n, w] of [[-30, 10, 290, 300, 12, 26], [1950, 20, 1640, 330, 12, 26], [760, -10, 820, 150, 6, 20]]) {
      ctx.strokeStyle = '#05080c'; ctx.lineWidth = w; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = '#3a4858'; ctx.lineWidth = w * 0.36; ctx.beginPath(); ctx.moveTo(x0 + 3, y0 + 3); ctx.lineTo(x1 + 3, y1 + 3); ctx.stroke();
      artChain(ctx, x0, y0, x1, y1, { ink: '#04070a', trim: '#6a7a8a' }, n);
    }
    // hook
    ctx.strokeStyle = '#05080c'; ctx.lineWidth = 30; ctx.beginPath(); ctx.moveTo(290, 300); ctx.quadraticCurveTo(300, 390, 226, 396); ctx.quadraticCurveTo(166, 396, 176, 342); ctx.stroke();
    ctx.strokeStyle = '#4a5c6e'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(290, 304); ctx.quadraticCurveTo(300, 382, 232, 388); ctx.stroke();
    // corner gear + girder frame
    artGear(ctx, -10, 640, 190, 12, { body: '#141c26', body2: '#24303e', hi: '#ff9a4a', ink: '#04070a' }, 0.3);
    artGear(ctx, 1960, 760, 240, 14, { body: '#121a22', body2: '#202c3a', hi: '#ff9a4a', ink: '#04070a' }, 0.1);
    ctx.fillStyle = '#0a1016'; ctx.beginPath(); ctx.moveTo(0, 980); ctx.lineTo(280, 1000); ctx.lineTo(320, 1080); ctx.lineTo(0, 1080); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2c3a48'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(0, 992); ctx.lineTo(272, 1010); ctx.stroke();
    ctx.fillStyle = '#0a1016'; ctx.beginPath(); ctx.moveTo(1920, 960); ctx.lineTo(1650, 1000); ctx.lineTo(1610, 1080); ctx.lineTo(1920, 1080); ctx.closePath(); ctx.fill();
    // floating embers
    const r = prng(53);
    for (let i = 0; i < 30; i++) { const xx = r() * ART_W, yy = 180 + r() * 820; ctx.fillStyle = artRadial(ctx, xx, yy, 1, 10 + r() * 14, [[0, 'rgba(255,220,140,0.95)'], [1, 'rgba(255,110,40,0)']]); ctx.beginPath(); ctx.arc(xx, yy, 22, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffe6b0'; ctx.beginPath(); ctx.arc(xx, yy, 1.6 + r() * 2.4, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  // ---- L11 镜月湖 · 冰湖月夜 ----
  function artMirrorBackdrop(ctx, C) {
    artSky(ctx, [[0, '#080e24'], [0.22, '#17224c'], [0.42, '#33447e'], [0.56, '#7c8cc8'], [0.66, '#d0d8ff'], [0.72, '#f4f8ff'], [1, '#2a2c52']]);
    artStars(ctx, 110, '#f0f8ff', 47, 380);
    artMoon(ctx, 960, 300, 196, '#f8fdff', '#bfe4ff', C.ink, false);
    ctx.save();
    for (const [rr, a] of [[280, 0.3], [368, 0.18], [468, 0.1]]) { ctx.strokeStyle = artRgba('#d8ecff', a); ctx.lineWidth = 12; ctx.beginPath(); ctx.ellipse(960, 300, rr, rr * 0.9, 0, 0, TAU); ctx.stroke(); }
    ctx.restore();
    artAurora(ctx, 160, '#8fe8ff', '#c8b0ff', 31, 0.2);
    artCloudBand(ctx, 240, 86, artRgba('#4a5a94', 0.82), artRgba('#28325c', 0.86), '#d8ecff', 9, 0.86);
    artCloudBand(ctx, 430, 76, artRgba('#a8b4e8', 0.66), artRgba('#5a68a4', 0.78), '#ffffff', 25, 0.84);
    artMountain(ctx, 668, 260, '#2c3868', '#e8f4ff', C.ink, 7, 320);
    artMountain(ctx, 704, 180, '#4c5c96', '#f8fcff', C.ink, 13, 250);
    // distant shore trees + torii
    for (const [tx, ts, sn] of [[160, 1.15, 1], [300, 0.9, 1], [1640, 1.1, 1], [1790, 0.85, 1]]) artPine(ctx, tx, 704, ts, { ink: C.ink, trunk: '#1c2440', leaf1: '#2a3a66', leaf2: '#3a4c80', snow: '#e8f4ff' }, tx, true);
    artTorii(ctx, 1500, 700, 1.12, { red: '#8a3a4a', dark: '#1e1a34', shade: '#5a2638', ink: C.ink, trim: '#cfe6ff', plaque: '#1a1830', stone: '#7a88b0' });
    artPagoda(ctx, 1720, 700, 0.86, { tiers: 4, body: '#2a345e', body2: '#46548a', roof: '#1a2040', roofLit: '#dfe8ff', trim: '#bfe0ff', win: '#fff4c8', ink: C.ink, glow: '#e8f4ff' });
    // snowbanks & reeds along the far shore
    ctx.save();
    for (const [bx, by, bw, bh] of [[60, 706, 360, 34], [520, 700, 300, 24], [1200, 704, 300, 22], [1560, 706, 340, 32]]) {
      ctx.fillStyle = '#dce8ff'; ctx.beginPath(); ctx.ellipse(bx, by, bw, bh, 0, 0, TAU); ctx.fill(); artInk(ctx, artRgba(C.ink, 0.6), 4); ctx.stroke();
      ctx.fillStyle = '#f8fcff'; ctx.beginPath(); ctx.ellipse(bx - bw * 0.2, by - bh * 0.3, bw * 0.6, bh * 0.5, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
    // sunset-kissed cold mist over the far shore
    artCloudBand(ctx, 574, 64, artRgba('#b8c4f0', 0.52), artRgba('#5a68a4', 0.66), '#ffffff', 35, 0.72);
    // mirror lake: a wide band between far shore and the frozen promenade
    artWater(ctx, 600, 686, [[0, '#c8d8ff'], [0.28, '#7a8cc8'], [0.66, '#2a3868'], [1, '#1a2650']], '#eef8ff', '#3a4a80', 93, { x: 960, y: 644, w: 480, h: 78, col: '#f4fbff' });
    // vertical moon reflection + ripples
    ctx.save();
    const rg = ctx.createLinearGradient(0, 600, 0, 686);
    rg.addColorStop(0, 'rgba(255,255,255,0.78)'); rg.addColorStop(0.55, 'rgba(210,236,255,0.4)'); rg.addColorStop(1, 'rgba(180,220,255,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(898, 600); ctx.lineTo(1022, 600); ctx.lineTo(1004, 686); ctx.lineTo(916, 686); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 26; i++) { const r = prng(300 + i); const yy = 606 + r() * 72, ww = 60 + r() * 180; ctx.strokeStyle = artRgba(i % 2 ? '#ffffff' : '#cfe8ff', 0.26 + r() * 0.34); ctx.lineWidth = 2.4 + r() * 4; ctx.beginPath(); ctx.moveTo(960 - ww, yy); ctx.quadraticCurveTo(960, yy + (r() - 0.5) * 8, 960 + ww, yy); ctx.stroke(); }
    ctx.restore();
    // ice floes & crystals along the shore
    for (const [ix, iy, iw, ih] of [[220, 668, 150, 20], [1470, 672, 170, 22], [1700, 660, 120, 16], [640, 674, 110, 15]]) {
      ctx.fillStyle = '#dff0ff'; ctx.beginPath(); ctx.ellipse(ix, iy, iw, ih, 0, 0, TAU); ctx.fill(); artInk(ctx, '#24305a', 5); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(ix - iw * 0.2, iy - ih * 0.3, iw * 0.55, ih * 0.45, 0, 0, TAU); ctx.fill();
    }
    artCrystal(ctx, 1640, 676, 180, 50, { c1: '#d8f4ff', c2: '#7fc8ff', glow: '#bfe8ff', ink: C.ink }, 4);
    artCrystal(ctx, 260, 680, 140, 40, { c1: '#e0f0ff', c2: '#8fb8ff', glow: '#cfe6ff', ink: C.ink }, 9);
    artReeds(ctx, 150, 684, 230, 1.05, { stalk: '#3a4670', stalk2: '#55628c', head: '#8a7a5a', ink: C.ink }, 21);
    artReeds(ctx, 1790, 684, 250, 1.1, { stalk: '#3a4670', stalk2: '#55628c', head: '#8a7a5a', ink: C.ink }, 27);
    // ice lanterns on posts
    for (const [lx, ly, ls] of [[420, 660, 0.7], [1280, 652, 0.64]]) {
      ctx.strokeStyle = '#1a2440'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(lx, 682); ctx.lineTo(lx, ly); ctx.stroke();
      artLantern(ctx, lx, ly, ls, { ink: '#18203c', body: '#e8f6ff', cap: '#18203c', rope: '#18203c' }, '#bfe8ff');
    }
    // floor: frozen lakeshore / ice path
    const fy = 676;
    artFloor(ctx, fy, [[0, '#cdd9ee'], [0.28, '#9fb2d8'], [0.62, '#5a6a9a'], [1, '#26305a']], '#e8f4ff', 0.55, 6);
    ctx.save();
    ctx.fillStyle = artRadial(ctx, 960, 890, 40, 720, [[0, 'rgba(255,255,255,0.5)'], [0.45, 'rgba(200,228,255,0.24)'], [1, 'rgba(200,228,255,0)']]);
    ctx.beginPath(); ctx.ellipse(960, 890, 720, 210, 0, 0, TAU); ctx.fill();
    // mirror crack lines
    const r = prng(57);
    for (let i = 0; i < 16; i++) {
      let xx = 100 + r() * 1720, yy = fy + 40 + r() * 320;
      ctx.strokeStyle = artRgba(i % 3 ? '#f4fbff' : '#7fd8ff', 0.55); ctx.lineWidth = 3 + r() * 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(xx, yy); for (let k = 0; k < 3; k++) { xx += (r() - 0.5) * 180; yy += 12 + r() * 40; ctx.lineTo(xx, yy); } ctx.stroke();
      ctx.strokeStyle = artRgba('#1a2a5a', 0.4); ctx.lineWidth = 1.6; ctx.stroke();
    }
    ctx.restore();
    artFloorLines(ctx, fy, '#eef8ff', 0.42, 960, 610, 8, 6);
    // snow banks at floor edges + foreground crystals
    for (const [bx, by, bw] of [[90, 1010, 220], [1830, 1010, 240], [560, 1040, 160], [1360, 1044, 180]]) {
      ctx.fillStyle = '#e8f2ff'; ctx.beginPath(); ctx.ellipse(bx, by, bw, 44, 0, 0, TAU); ctx.fill(); artInk(ctx, artRgba('#1c284c', 0.6), 5); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(bx - bw * 0.2, by - 14, bw * 0.55, 22, 0, 0, TAU); ctx.fill();
    }
    artCrystal(ctx, 300, 980, 260, 64, { c1: '#e8f6ff', c2: '#88c8ff', glow: '#cfeaff', ink: C.ink }, 13);
    artCrystal(ctx, 1660, 990, 280, 70, { c1: '#dff0ff', c2: '#9ab8ff', glow: '#d8e6ff', ink: C.ink }, 17);
    const rs = prng(71);
    for (let i = 0; i < 28; i++) { const xx = rs() * ART_W, yy = 220 + rs() * 700; ctx.fillStyle = artRadial(ctx, xx, yy, 1, 12 + rs() * 14, [[0, 'rgba(255,255,255,0.9)'], [1, 'rgba(200,230,255,0)']]); ctx.beginPath(); ctx.arc(xx, yy, 22, 0, TAU); ctx.fill(); }
  }
  function artMirrorFg(ctx, C) {
    ctx.save();
    artReeds(ctx, 86, 1070, 420, 2.1, { stalk: '#273256', stalk2: '#3a4876', head: '#8a7a5a', ink: '#0e1630' }, 33);
    artReeds(ctx, 1820, 1076, 440, 2.2, { stalk: '#273256', stalk2: '#3a4876', head: '#8a7a5a', ink: '#0e1630' }, 39);
    artReeds(ctx, 230, 1080, 300, 1.5, { stalk: '#2c3860', stalk2: '#42507e', head: '#8a7a5a', ink: '#0e1630' }, 45);
    artCrystal(ctx, 60, 1060, 300, 74, { c1: '#e8f6ff', c2: '#88c8ff', glow: '#cfeaff', ink: '#101a38' }, 2);
    artCrystal(ctx, 1880, 1050, 320, 80, { c1: '#dff0ff', c2: '#9ab8ff', glow: '#d8e6ff', ink: '#101a38' }, 6);
    // hanging frost lanterns top corners
    ctx.strokeStyle = '#16203c'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(150, 0); ctx.lineTo(150, 120); ctx.stroke();
    artLantern(ctx, 150, 168, 1.12, { ink: '#101a34', body: '#e8f8ff', cap: '#101a34', rope: '#101a34' }, '#c8ecff');
    ctx.strokeStyle = '#16203c'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(1770, 0); ctx.lineTo(1770, 100); ctx.stroke();
    artLantern(ctx, 1770, 146, 1.06, { ink: '#101a34', body: '#dfeeff', cap: '#101a34', rope: '#101a34' }, '#bfe0ff');
    // frost branches
    ctx.strokeStyle = '#101830'; ctx.lineWidth = 24; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-20, 70); ctx.bezierCurveTo(160, 30, 300, 90, 470, 40); ctx.stroke();
    ctx.strokeStyle = '#dff0ff'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-20, 58); ctx.bezierCurveTo(160, 18, 300, 78, 470, 28); ctx.stroke();
    ctx.strokeStyle = '#101830'; ctx.lineWidth = 22; ctx.beginPath(); ctx.moveTo(1940, 64); ctx.bezierCurveTo(1780, 26, 1680, 86, 1540, 50); ctx.stroke();
    ctx.strokeStyle = '#dff0ff'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(1940, 52); ctx.bezierCurveTo(1780, 14, 1680, 74, 1540, 38); ctx.stroke();
    ctx.restore();
  }

  // ---- L12 血枫林 · 血月枫林 ----
  function artBloodmapleBackdrop(ctx, C) {
    artSky(ctx, [[0, '#0a0308'], [0.22, '#260612'], [0.42, '#5a0a18'], [0.56, '#a81424'], [0.66, '#ff3a2a'], [0.73, '#ffb060'], [1, '#180508']]);
    artStars(ctx, 38, '#ffd8c0', 53, 360);
    artMoon(ctx, 960, 326, 188, '#ffd0a0', '#ff3a1a', C.ink, false);
    ctx.save();
    for (const [rr, a] of [[256, 0.34], [340, 0.22], [440, 0.12]]) { ctx.strokeStyle = artRgba('#ff6a3a', a); ctx.lineWidth = 14; ctx.beginPath(); ctx.ellipse(960, 326, rr, rr * 0.82, 0, 0, TAU); ctx.stroke(); }
    ctx.restore();
    artCloudBand(ctx, 226, 100, artRgba('#3a0a14', 0.95), artRgba('#140408', 0.97), '#ff5a3a', 4, 0.96);
    artCloudBand(ctx, 430, 86, artRgba('#8a1424', 0.8), artRgba('#300810', 0.9), '#ffb070', 17, 0.9);
    artMountain(ctx, 676, 250, '#2a0812', '#ff5a3a', C.ink, 13, 300);
    artMountain(ctx, 714, 170, '#4a0c1a', '#ff8a5a', C.ink, 21, 240);
    // dense blood-maple forest
    const red = { trunk: '#180810', trunkLit: '#6a2020', leaf1: '#e01e2a', leaf2: '#ff3a2a', leaf3: '#ffb040', leaf4: '#a81226', ink: C.ink };
    const dark = { trunk: '#12060c', trunkLit: '#4a1618', leaf1: '#a81424', leaf2: '#d8242a', leaf3: '#ff6a3a', leaf4: '#7a0e1e', ink: C.ink };
    artMapleTree(ctx, 150, 806, 1.92, dark, 9, false, 64);
    artMapleTree(ctx, 400, 800, 1.44, red, 13, false, 50);
    artMapleTree(ctx, 700, 796, 1.12, dark, 19, false, 40);
    artMapleTree(ctx, 1770, 806, 1.94, dark, 7, true, 64);
    artMapleTree(ctx, 1520, 800, 1.5, red, 15, true, 52);
    artMapleTree(ctx, 1230, 798, 1.08, dark, 23, true, 38);
    // torii + stone lanterns
    artTorii(ctx, 1090, 802, 1.36, { red: '#b81e26', dark: '#1a060a', shade: '#6a0e16', ink: C.ink, trim: '#ffb060', plaque: '#1a080c', stone: '#4a2a2a' });
    artTorii(ctx, 1840, 812, 1.0, { red: '#8a1420', dark: '#150508', shade: '#4a0a12', ink: C.ink, trim: '#ff9a5a', plaque: '#140608', stone: '#3a2020' });
    for (const [lx, ly, ls] of [[1320, 620, 0.82], [1620, 640, 0.72], [520, 660, 0.7]]) {
      ctx.fillStyle = '#2a1418'; ctx.fillRect(lx - 22 * ls, ly, 44 * ls, 96 * ls); artInk(ctx, C.ink, 6); ctx.strokeRect(lx - 22 * ls, ly, 44 * ls, 96 * ls);
      artLantern(ctx, lx, ly, ls, { ink: C.ink, body: '#ff4a2a', cap: '#1a080c', rope: '#1a080c' }, '#ff5a3a');
    }
    // blood mist
    artCloudBand(ctx, 570, 74, artRgba('#7a1020', 0.44), artRgba('#2a0810', 0.62), '#ff7a5a', 31, 0.7);
    // floor: dark crimson earth with blood pools & roots
    const fy = 672;
    artFloor(ctx, fy, [[0, '#5a0e18'], [0.3, '#360a12'], [0.62, '#1e060c'], [1, '#0a0306']], '#ff5a3a', 0.55, 0);
    ctx.save();
    ctx.fillStyle = artRadial(ctx, 960, 890, 40, 700, [[0, 'rgba(255,70,50,0.34)'], [0.5, 'rgba(190,40,40,0.14)'], [1, 'rgba(255,70,50,0)']]);
    ctx.beginPath(); ctx.ellipse(960, 890, 700, 210, 0, 0, TAU); ctx.fill();
    ctx.restore();
    artFloorLines(ctx, fy, '#ff6a4a', 0.38, 960, 610, 7, 0);
    // blood pools
    for (const [px, py, pw] of [[330, 950, 220], [1460, 990, 280], [900, 890, 130]]) {
      ctx.fillStyle = 'rgba(60,6,10,0.9)'; ctx.beginPath(); ctx.ellipse(px, py, pw, pw * 0.3, 0, 0, TAU); ctx.fill(); artInk(ctx, artRgba('#1a0408', 0.7), 4); ctx.stroke();
      ctx.fillStyle = artRadial(ctx, px - pw * 0.2, py - 6, 2, pw * 0.7, [[0, 'rgba(255,90,60,0.5)'], [1, 'rgba(255,60,40,0)']]); ctx.beginPath(); ctx.ellipse(px - pw * 0.2, py - 6, pw * 0.7, pw * 0.16, 0, 0, TAU); ctx.fill();
    }
    // roots
    ctx.save(); ctx.strokeStyle = '#1a070c'; ctx.lineWidth = 20; ctx.lineCap = 'round';
    for (const [x0, x1, y0] of [[120, 380, 760], [1560, 1860, 760], [860, 1040, 720]]) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.bezierCurveTo(x0 + 60, y0 + 70, x1 - 80, y0 + 90, x1, y0 + 140); ctx.stroke(); ctx.strokeStyle = '#5a1a1a'; ctx.lineWidth = 6; ctx.stroke(); ctx.strokeStyle = '#1a070c'; ctx.lineWidth = 20; }
    ctx.restore();
    // scattered red leaves
    const r = prng(77);
    for (let i = 0; i < 54; i++) { const xx = r() * ART_W, yy = fy + 30 + r() * 360; ctx.save(); ctx.globalAlpha = 0.72 + r() * 0.26; artStarLeaf(ctx, xx, yy, 8 + r() * 13, i % 3 ? '#ff3a2a' : '#ffb040', artRgba(C.ink, 0.6), r() * TAU); ctx.restore(); }
    // spider lilies at edges
    for (let i = 0; i < 12; i++) { const rr = prng(120 + i); const xx = (i < 5 ? 90 + rr() * 300 : 1540 + rr() * 300), yy = 850 + rr() * 180; artLily(ctx, xx, yy, 1.3 + rr() * 0.5, '#ff2a3a', '#ff8a5a', '#1a3a2a', C.ink, (rr() - 0.5) * 0.5, '#ff4a3a'); }
  }
  function artBloodmapleFg(ctx, C) {
    ctx.save();
    const bough = { trunk: '#0e0408', trunkLit: '#5a1a1a', leaf1: '#c81624', leaf2: '#ff3a2a', leaf3: '#ffb040', leaf4: '#8a0e1e', ink: '#0c0306' };
    artMapleTree(ctx, -80, 160, 2.0, bough, 91, false, 36);
    artMapleTree(ctx, ART_W + 90, 190, 1.86, bough, 55, true, 32);
    ctx.strokeStyle = '#0c0306'; ctx.lineWidth = 30; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 60); ctx.bezierCurveTo(260, 28, 540, 84, 800, 40); ctx.stroke();
    ctx.strokeStyle = '#4a1414'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(0, 50); ctx.bezierCurveTo(260, 20, 540, 74, 800, 32); ctx.stroke();
    const r = prng(35);
    for (let i = 0; i < 26; i++) artStarLeaf(ctx, 30 + r() * 820, 20 + r() * 110, 16 + r() * 18, i % 3 ? '#ff3a2a' : '#ffb040', '#0e0408', r() * TAU);
    artLantern(ctx, 1720, 150, 1.16, { ink: '#140608', body: '#ff4a2a', cap: '#140608', rope: '#140608' }, '#ff5a3a');
    artLantern(ctx, 360, 120, 0.9, { ink: '#140608', body: '#ff8a3a', cap: '#140608', rope: '#140608' }, '#ff9a4a');
    // foreground lilies bottom corners
    for (const [x, y, s, rot] of [[76, 1052, 2.3, -0.24], [1730, 1060, 2.4, 0.2], [1600, 1078, 1.8, -0.16]]) artLily(ctx, x, y, s, '#ff2a3a', '#ff8a5a', '#123a28', '#0e0408', rot, '#ff4a3a');
    ctx.restore();
  }

  // ---- L13 铜雀台 · 机关城 ----
  function artBronzeBackdrop(ctx, C) {
    artSky(ctx, [[0, '#041214'], [0.22, '#0a2628'], [0.44, '#124448'], [0.58, '#2a7a6e'], [0.68, '#e0b05a'], [0.74, '#ffe6a8'], [1, '#14201c']]);
    artStars(ctx, 54, '#eafff0', 59, 340);
    // orrery moon: bronze-green rings
    artMoon(ctx, 1360, 296, 148, '#f2fff0', '#7fe8c8', C.ink, false);
    ctx.save();
    for (const [rr, a, w] of [[220, 0.5, 14], [292, 0.34, 10], [372, 0.22, 8]]) { ctx.strokeStyle = artRgba('#e8c05a', a); ctx.lineWidth = w; ctx.beginPath(); ctx.ellipse(1360, 296, rr, rr * 0.86, 0, 0, TAU); ctx.stroke(); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; artStar(ctx, 1360 + Math.cos(a) * 220, 296 + Math.sin(a) * 189, 13, 4, a, 0.42); ctx.fillStyle = '#ffe6a0'; ctx.fill(); artInk(ctx, C.ink, 3); ctx.stroke(); }
    ctx.restore();
    artCloudBand(ctx, 228, 86, artRgba('#1a5a54', 0.86), artRgba('#0a2a2a', 0.92), '#ffe0a0', 7, 0.9);
    artCloudBand(ctx, 420, 82, artRgba('#c89a54', 0.66), artRgba('#5a4a36', 0.8), '#fff0c0', 19, 0.86);
    artMountain(ctx, 690, 220, '#1a4a44', '#ffd88a', C.ink, 9, 300);
    artMountain(ctx, 724, 150, '#2a645a', '#ffe6a8', C.ink, 15, 240);
    // machine city: gears, wings, palace
    artGear(ctx, 356, 520, 232, 14, { body: '#1a5a52', body2: '#2a7a6c', hi: '#ffd166', ink: C.ink }, 0.22);
    artGear(ctx, 1580, 500, 256, 16, { body: '#1a5a52', body2: '#2a7a6c', hi: '#ffd166', ink: C.ink }, 0.38);
    artGear(ctx, 760, 640, 140, 12, { body: '#1e665c', body2: '#318a78', hi: '#ffe6a0', ink: C.ink }, 0.1);
    artGear(ctx, 1250, 630, 120, 10, { body: '#1e665c', body2: '#318a78', hi: '#ffe6a0', ink: C.ink }, 0.3);
    artWing(ctx, 880, 560, 1.26, 1, { ink: C.ink, gold: '#e8b45a', gold2: '#8a6a2a', feather: '#2a8a78', feather2: '#1e6a60', hi: '#fff0c0' });
    artWing(ctx, 1040, 560, 1.26, -1, { ink: C.ink, gold: '#e8b45a', gold2: '#8a6a2a', feather: '#2a8a78', feather2: '#1e6a60', hi: '#fff0c0' });
    artPalace(ctx, 960, 806, 1.14, {
      ink: C.ink, body: '#1e5a54', body2: '#2a7a70', roof: '#123a38', roof2: '#0c2a28', roofLit: '#ffe6a0', trim: '#e8b45a',
      col: '#e8c05a', doorGlow: '#fff0b8', stair1: '#1a4a46', stair2: '#266e64', glow: '#ffd166',
      side: { tiers: 5, body: '#1a504a', body2: '#26706a', roof: '#0e322e', roofLit: '#ffe0a0', trim: '#e8b45a', win: '#ffe6a0', ink: C.ink, glow: '#ffd166' },
    });
    // pipes & conduits
    ctx.save();
    for (const [x0, y0, x1, y1, w, col] of [[0, 740, 380, 740, 30, '#b8863a'], [380, 740, 420, 690, 30, '#b8863a'], [1540, 730, 1920, 730, 34, '#b8863a'], [1540, 730, 1500, 690, 34, '#b8863a'], [650, 760, 840, 760, 22, '#8a6a30'], [1080, 760, 1270, 760, 22, '#8a6a30']]) {
      ctx.strokeStyle = C.ink; ctx.lineWidth = w + 10; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,240,190,0.55)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x0, y0 - w * 0.24); ctx.lineTo(x1, y1 - w * 0.24); ctx.stroke();
    }
    ctx.restore();
    // bronze tower lanterns / braziers
    for (const [lx, ly, ls] of [[220, 330, 0.86], [560, 280, 0.78], [1660, 320, 0.86], [1480, 270, 0.7]]) {
      ctx.strokeStyle = C.ink; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx, ly - 36 * ls); ctx.stroke();
      artLantern(ctx, lx, ly, ls, { ink: C.ink, body: '#ffd880', cap: '#1a3a36', rope: '#1a3a36' }, '#ffe0a0');
    }
    artBrazier(ctx, 600, 812, 0.9, { ink: C.ink, glow: '#ffd166', bowl: '#1e5a54', trim: '#e8b45a', flame1: '#ffe6a0', flame2: '#ffb84a', flame3: '#ff8a2a' }, true, 5);
    artBrazier(ctx, 1340, 812, 0.9, { ink: C.ink, glow: '#ffd166', bowl: '#1e5a54', trim: '#e8b45a', flame1: '#ffe6a0', flame2: '#ffb84a', flame3: '#ff8a2a' }, true, 8);
    // floor: bronze machine deck with gear inlay
    const fy = 676;
    artFloor(ctx, fy, [[0, '#1e5a52'], [0.28, '#17443f'], [0.62, '#0e2c2a'], [1, '#061212']], '#ffd166', 0.55, 5);
    ctx.save();
    ctx.fillStyle = artRadial(ctx, 960, 900, 40, 720, [[0, 'rgba(255,220,130,0.34)'], [0.5, 'rgba(120,220,190,0.14)'], [1, 'rgba(255,220,130,0)']]);
    ctx.beginPath(); ctx.ellipse(960, 900, 720, 210, 0, 0, TAU); ctx.fill();
    ctx.restore();
    artFloorLines(ctx, fy, '#ffd166', 0.46, 960, 610, 8, 5);
    // inlaid great gear ring
    ctx.save();
    ctx.strokeStyle = artRgba('#ffd166', 0.62); ctx.lineWidth = 12; ctx.beginPath(); ctx.ellipse(960, 892, 500, 152, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = artRgba('#7fe8c8', 0.5); ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(960, 892, 420, 126, 0, 0, TAU); ctx.stroke();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; ctx.fillStyle = '#e8c05a'; ctx.save(); ctx.translate(960 + Math.cos(a) * 500, 892 + Math.sin(a) * 152); ctx.rotate(a); ctx.fillRect(-20, -9, 40, 18); artInk(ctx, C.ink, 4); ctx.strokeRect(-20, -9, 40, 18); ctx.restore(); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; ctx.strokeStyle = artRgba('#e8c05a', 0.42); ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(960 + Math.cos(a) * 120, 892 + Math.sin(a) * 38); ctx.lineTo(960 + Math.cos(a) * 400, 892 + Math.sin(a) * 120); ctx.stroke(); }
    ctx.restore();
    // scattered gold cogs & dust
    const r = prng(83);
    for (let i = 0; i < 10; i++) { const xx = 80 + r() * 1760, yy = fy + 46 + r() * 330; ctx.save(); ctx.globalAlpha = 0.76 + r() * 0.2; artGear(ctx, xx, yy, 14 + r() * 20, 8, { body: '#c89a4a', body2: '#8a6a30', hi: '#fff0c0', ink: C.ink }, r() * TAU); ctx.restore(); }
    for (let i = 0; i < 34; i++) { const xx = r() * ART_W, yy = 180 + r() * 780; ctx.fillStyle = artRadial(ctx, xx, yy, 1, 12 + r() * 12, [[0, 'rgba(255,240,190,0.9)'], [1, 'rgba(255,220,130,0)']]); ctx.beginPath(); ctx.arc(xx, yy, 22, 0, TAU); ctx.fill(); }
  }
  function artBronzeFg(ctx, C) {
    ctx.save();
    // huge corner gears + pipe arch + hanging lanterns
    artGear(ctx, 30, 880, 260, 14, { body: '#164a44', body2: '#246e64', hi: '#ffd166', ink: '#051010' }, 0.24);
    artGear(ctx, 1900, 760, 280, 16, { body: '#164a44', body2: '#246e64', hi: '#ffd166', ink: '#051010' }, 0.12);
    artGear(ctx, 250, 1050, 130, 10, { body: '#1e5e56', body2: '#2e8076', hi: '#ffe6a0', ink: '#051010' }, 0.5);
    ctx.strokeStyle = '#051010'; ctx.lineWidth = 46; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-20, 70); ctx.bezierCurveTo(210, 20, 420, 96, 620, 54); ctx.stroke();
    ctx.strokeStyle = '#b8863a'; ctx.lineWidth = 26; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,190,0.6)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-20, 60); ctx.bezierCurveTo(210, 10, 420, 86, 620, 44); ctx.stroke();
    // bronze peacock / bird finial top right
    ctx.save(); ctx.translate(1740, 150); ctx.fillStyle = '#e8b45a';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-70, -90, -34, -160); ctx.quadraticCurveTo(-6, -108, 16, -96); ctx.quadraticCurveTo(30, -150, 74, -170); ctx.quadraticCurveTo(60, -84, 26, -44); ctx.quadraticCurveTo(44, -20, 34, 20); ctx.closePath(); ctx.fill(); artInk(ctx, C.ink, 7); ctx.stroke();
    ctx.fillStyle = '#2a8a78'; ctx.beginPath(); ctx.ellipse(4, -6, 22, 30, 0.2, 0, TAU); ctx.fill(); artInk(ctx, C.ink, 4); ctx.stroke();
    ctx.fillStyle = '#ffe6a0'; ctx.beginPath(); ctx.arc(-20, -74, 11, 0, TAU); ctx.fill(); artInk(ctx, C.ink, 4); ctx.stroke();
    ctx.restore();
    for (const [lx, ly, ls] of [[160, 210, 1.1], [1800, 250, 1.0]]) artLantern(ctx, lx, ly, ls, { ink: '#0a1e1c', body: '#ffe0a0', cap: '#0a1e1c', rope: '#0a1e1c' }, '#ffe6a0');
    const r = prng(39);
    for (let i = 0; i < 26; i++) { const xx = r() * ART_W, yy = 160 + r() * 860; ctx.fillStyle = artRadial(ctx, xx, yy, 1, 10 + r() * 12, [[0, 'rgba(255,240,190,0.95)'], [1, 'rgba(255,210,120,0)']]); ctx.beginPath(); ctx.arc(xx, yy, 22, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff4c8'; ctx.beginPath(); ctx.arc(xx, yy, 1.6 + r() * 2.2, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  // ---- L14 陨星原 · 陨落荒原 ----
  function artMeteorBackdrop(ctx, C) {
    artSky(ctx, [[0, '#0a0618'], [0.2, '#1c0c3a'], [0.38, '#3a1660'], [0.52, '#6a2a8a'], [0.62, '#c0508a'], [0.7, '#ffb45a'], [0.77, '#ffd88a'], [1, '#180c1a']]);
    artStars(ctx, 130, '#fff0d8', 61, 420);
    artAurora(ctx, 150, '#b06aff', '#ffcf6a', 23, 0.34);
    artAurora(ctx, 260, '#ff7ab0', '#ffe0a0', 29, 0.22);
    // falling meteors
    artMeteor(ctx, 1430, 258, 74, -0.7, 760, { ink: C.ink, rock: '#3a2a44', core: '#fff8d8', glow: '#ffb85a', tail: '#b06aff' }, 5);
    artMeteor(ctx, 420, 172, 30, -0.62, 340, { ink: C.ink, rock: '#3a2a44', core: '#fff0c0', glow: '#ffb85a', tail: '#ff7ab0' }, 9);
    artMeteor(ctx, 1020, 120, 22, -0.78, 260, { ink: C.ink, rock: '#3a2a44', core: '#fff0c0', glow: '#ffcf6a', tail: '#ff8ac0' }, 13);
    artCloudBand(ctx, 330, 96, artRgba('#3a1a56', 0.8), artRgba('#1a0c28', 0.9), '#ffb86a', 14, 0.86);
    artCloudBand(ctx, 500, 76, artRgba('#8a3a7a', 0.6), artRgba('#3a1838', 0.82), '#ffe0a0', 27, 0.82);
    // distant crater ridge
    artMountain(ctx, 676, 240, '#241436', '#ffb86a', C.ink, 11, 330);
    artMountain(ctx, 712, 140, '#3a224c', '#ffd88a', C.ink, 17, 260);
    // distant impact glow on horizon
    ctx.fillStyle = artRadial(ctx, 1130, 690, 20, 380, [[0, 'rgba(255,220,150,0.5)'], [0.45, 'rgba(255,150,90,0.2)'], [1, 'rgba(255,150,90,0)']]); ctx.beginPath(); ctx.ellipse(1130, 690, 380, 110, 0, 0, TAU); ctx.fill();
    // floating rocks & crystals
    artFloatingRock(ctx, 250, 360, 180, 108, { rock: '#2a1c3e', rockLit: '#6a4a8a', glow: '#ffcf6a', ink: C.ink, trim: '#b08ad0' }, 3);
    artFloatingRock(ctx, 1700, 400, 200, 120, { rock: '#2a1c3e', rockLit: '#6a4a8a', glow: '#ffcf6a', ink: C.ink, trim: '#b08ad0' }, 6);
    artFloatingRock(ctx, 760, 300, 120, 70, { rock: '#2a1c3e', rockLit: '#6a4a8a', glow: '#ff8ac0', ink: C.ink, trim: '#c09ad8' }, 8);
    // wasteland: craters, broken steles, dead trees, embedded meteor
    ctx.save();
    for (const [cx2, cy2, rx, ry] of [[330, 790, 230, 46], [1250, 820, 280, 54], [1600, 790, 180, 36], [760, 780, 160, 32]]) {
      ctx.fillStyle = '#160e22'; ctx.beginPath(); ctx.ellipse(cx2, cy2, rx, ry, 0, 0, TAU); ctx.fill(); artInk(ctx, artRgba('#080512', 0.8), 8); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,180,100,0.42)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.ellipse(cx2, cy2, rx * 0.82, ry * 0.7, 0, Math.PI * 0.08, Math.PI * 0.92); ctx.stroke();
      ctx.fillStyle = 'rgba(255,200,130,0.14)'; ctx.beginPath(); ctx.ellipse(cx2, cy2, rx * 0.7, ry * 0.55, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
    // dead trees
    for (const [tx, ts, fl] of [[150, 1.15, 1], [1840, 1.2, -1], [1010, 0.82, 1]]) {
      ctx.save(); ctx.strokeStyle = '#120a1c'; ctx.lineCap = 'round';
      ctx.lineWidth = 22 * ts; ctx.beginPath(); ctx.moveTo(tx, 800); ctx.bezierCurveTo(tx - 24 * fl * ts, 700, tx + 40 * fl * ts, 630, tx + 8 * fl * ts, 520); ctx.stroke();
      ctx.lineWidth = 13 * ts; ctx.beginPath(); ctx.moveTo(tx + 10 * fl * ts, 620); ctx.quadraticCurveTo(tx + 90 * fl * ts, 570, tx + 146 * fl * ts, 506); ctx.stroke();
      ctx.lineWidth = 9 * ts; ctx.beginPath(); ctx.moveTo(tx + 4 * fl * ts, 690); ctx.quadraticCurveTo(tx - 80 * fl * ts, 650, tx - 120 * fl * ts, 580); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,160,90,0.45)'; ctx.lineWidth = 5 * ts; ctx.beginPath(); ctx.moveTo(tx + 8 * fl * ts, 780); ctx.bezierCurveTo(tx - 16 * fl * ts, 690, tx + 32 * fl * ts, 630, tx + 8 * fl * ts, 530); ctx.stroke();
      ctx.restore();
    }
    artStele(ctx, 520, 800, 1.08, { ink: C.ink, stone: '#2a2040', stone2: '#40325c', glow: '#ffcf6a' }, 4, true);
    artStele(ctx, 1470, 806, 1.22, { ink: C.ink, stone: '#2a2040', stone2: '#40325c', glow: '#ffcf6a' }, 6, false);
    artStele(ctx, 870, 782, 0.8, { ink: C.ink, stone: '#2a2040', stone2: '#40325c', glow: '#ff7ab0' }, 8, true);
    artCrystal(ctx, 1680, 852, 220, 56, { c1: '#ffb86a', c2: '#b06aff', glow: '#ffd88a', ink: C.ink }, 7);
    artCrystal(ctx, 220, 856, 180, 48, { c1: '#ff8ac0', c2: '#7a3ad8', glow: '#ff9ac8', ink: C.ink }, 3);
    // floor: cracked wasteland
    const fy = 674;
    artFloor(ctx, fy, [[0, '#2e2044'], [0.3, '#221834'], [0.62, '#160e24'], [1, '#080512']], '#ffb86a', 0.55, 6);
    ctx.save();
    ctx.fillStyle = artRadial(ctx, 1130, 900, 40, 680, [[0, 'rgba(255,200,120,0.3)'], [0.5, 'rgba(180,90,220,0.14)'], [1, 'rgba(255,200,120,0)']]);
    ctx.beginPath(); ctx.ellipse(1130, 900, 680, 200, 0, 0, TAU); ctx.fill();
    ctx.restore();
    artFloorLines(ctx, fy, '#ffcf6a', 0.38, 960, 610, 8, 6);
    // glowing fissures & rune circles
    const r = prng(69);
    for (let i = 0; i < 14; i++) {
      let xx = r() * ART_W, yy = fy + 40 + r() * 330;
      ctx.strokeStyle = artRgba(i % 3 ? '#ffb45a' : '#b06aff', 0.86); ctx.lineWidth = 6 + r() * 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(xx, yy); for (let k = 0; k < 4; k++) { xx += (r() - 0.5) * 170; yy += 16 + r() * 44; ctx.lineTo(xx, yy); } ctx.stroke();
      ctx.strokeStyle = 'rgba(255,248,210,0.8)'; ctx.lineWidth = 2.4; ctx.stroke();
    }
    ctx.save();
    for (const [gx, gy, gw, gh] of [[900, 920, 260, 80], [1540, 990, 200, 60], [360, 1010, 180, 54]]) {
      ctx.strokeStyle = artRgba('#ffcf6a', 0.62); ctx.lineWidth = 7; ctx.beginPath(); ctx.ellipse(gx, gy, gw, gh, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = artRgba('#b06aff', 0.55); ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(gx, gy, gw * 0.72, gh * 0.72, 0, 0, TAU); ctx.stroke();
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; artStar(ctx, gx + Math.cos(a) * gw, gy + Math.sin(a) * gh, 12, 4, a, 0.42); ctx.fillStyle = '#ffe6b0'; ctx.fill(); artInk(ctx, C.ink, 3); ctx.stroke(); }
    }
    ctx.restore();
    // meteor rocks on the ground
    for (const [mx, my, ms] of [[600, 980, 1.0], [1720, 990, 1.2], [1080, 1050, 0.8]]) {
      ctx.save(); ctx.translate(mx, my);
      ctx.fillStyle = artRadial(ctx, 0, 0, 4, 120 * ms, [[0, 'rgba(255,210,130,0.55)'], [1, 'rgba(255,150,90,0)']]); ctx.beginPath(); ctx.ellipse(0, -8, 120 * ms, 42 * ms, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2a1e38'; ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const rr = (44 + (i % 3) * 12) * ms; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.62 - 16 * ms); } ctx.closePath(); ctx.fill(); artInk(ctx, C.ink, 6 * ms); ctx.stroke();
      ctx.fillStyle = '#ffcf6a'; ctx.beginPath(); ctx.arc(-8 * ms, -22 * ms, 10 * ms, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff4d0'; ctx.beginPath(); ctx.arc(-10 * ms, -24 * ms, 5 * ms, 0, TAU); ctx.fill();
      ctx.restore();
    }
    // star dust
    const rs = prng(71);
    for (let i = 0; i < 40; i++) { const xx = rs() * ART_W, yy = 140 + rs() * 860; ctx.fillStyle = artRadial(ctx, xx, yy, 1, 10 + rs() * 14, [[0, 'rgba(255,240,190,0.92)'], [1, 'rgba(255,190,110,0)']]); ctx.beginPath(); ctx.arc(xx, yy, 22, 0, TAU); ctx.fill(); }
  }
  function artMeteorFg(ctx, C) {
    ctx.save();
    // jagged dark rock arch left, broken stele right, glowing shards
    ctx.fillStyle = '#0c0714';
    ctx.beginPath(); ctx.moveTo(0, 1080); ctx.lineTo(0, 560); ctx.lineTo(70, 620); ctx.lineTo(130, 520); ctx.lineTo(220, 640); ctx.lineTo(300, 600); ctx.lineTo(380, 760); ctx.lineTo(430, 900); ctx.lineTo(400, 1080); ctx.closePath(); ctx.fill(); artInk(ctx, '#04020a', 10); ctx.stroke();
    ctx.fillStyle = '#1e1430'; ctx.beginPath(); ctx.moveTo(0, 720); ctx.lineTo(110, 690); ctx.lineTo(210, 800); ctx.lineTo(260, 980); ctx.lineTo(0, 1080); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,180,100,0.65)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(80, 800); ctx.lineTo(170, 1040); ctx.stroke();
    artStele(ctx, 1760, 1070, 1.9, { ink: '#0a0612', stone: '#1c1630', stone2: '#2a2248', glow: '#ffcf6a' }, 12, true);
    artCrystal(ctx, 1640, 1060, 280, 72, { c1: '#ffb86a', c2: '#b06aff', glow: '#ffd88a', ink: '#0a0612' }, 4);
    artCrystal(ctx, 250, 1080, 250, 64, { c1: '#ff8ac0', c2: '#7a3ad8', glow: '#ff9ac8', ink: '#0a0612' }, 6);
    // falling ember trail top right
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const lg = ctx.createLinearGradient(1500, 60, 1180, 240); lg.addColorStop(0, 'rgba(255,180,90,0)'); lg.addColorStop(0.6, 'rgba(255,190,110,0.36)'); lg.addColorStop(1, 'rgba(255,240,190,0.7)');
    ctx.strokeStyle = lg; ctx.lineWidth = 16; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(1560, 40); ctx.quadraticCurveTo(1400, 110, 1210, 232); ctx.stroke();
    ctx.restore();
    const r = prng(43);
    for (let i = 0; i < 30; i++) { const xx = r() * ART_W, yy = 120 + r() * 900; ctx.fillStyle = artRadial(ctx, xx, yy, 1, 10 + r() * 12, [[0, 'rgba(255,240,190,0.95)'], [1, 'rgba(255,190,110,0)']]); ctx.beginPath(); ctx.arc(xx, yy, 22, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff8e0'; ctx.beginPath(); ctx.arc(xx, yy, 1.8 + r() * 2.4, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  // ---- L15 九幽鬼门 · 鬼门关 ----
  function artGhostgateBackdrop(ctx, C) {
    artSky(ctx, [[0, '#020607'], [0.2, '#041210'], [0.38, '#0a2a24'], [0.54, '#145a4a'], [0.64, '#3affc8'], [0.72, '#8affd8'], [1, '#030a08']]);
    artStars(ctx, 42, '#c8fff0', 67, 320);
    artMoon(ctx, 960, 286, 182, '#f0fff4', '#4affc0', C.ink, false);
    artCloudBand(ctx, 200, 100, artRgba('#03100e', 0.96), artRgba('#010706', 0.98), '#3affc8', 6, 0.96);
    artCloudBand(ctx, 400, 84, artRgba('#0a2a24', 0.86), artRgba('#041210', 0.94), '#8affd8', 18, 0.9);
    artCloudBand(ctx, 560, 70, artRgba('#145a4a', 0.44), artRgba('#08201c', 0.72), '#c8fff0', 24, 0.7);
    artMountain(ctx, 664, 230, '#04100e', '#3affc8', C.ink, 9, 300);
    artMountain(ctx, 700, 150, '#0a201c', '#8affd8', C.ink, 15, 240);
    // jagged spires framing the gate
    for (const [sx, sw, sh] of [[110, 130, 520], [360, 100, 380], [1810, 150, 540], [1560, 100, 360], [620, 70, 230], [1320, 76, 250]]) {
      ctx.fillStyle = '#04120e';
      ctx.beginPath(); ctx.moveTo(sx - sw, 820); ctx.lineTo(sx - sw * 0.28, 820 - sh); ctx.lineTo(sx + sw * 0.14, 820 - sh * 0.7); ctx.lineTo(sx + sw * 0.36, 820 - sh * 0.9); ctx.lineTo(sx + sw, 820); ctx.closePath(); ctx.fill(); artInk(ctx, '#010605', 9); ctx.stroke();
      ctx.strokeStyle = 'rgba(90,255,210,0.4)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(sx - sw * 0.26, 820 - sh * 0.94); ctx.lineTo(sx - sw * 0.08, 820 - sh * 0.58); ctx.stroke();
    }
    // ghost fires and mist behind gate
    for (const [wx, wy, ws] of [[560, 640, 1.1], [1390, 630, 1.2], [790, 600, 0.7], [1170, 590, 0.74], [1620, 670, 0.9], [300, 680, 0.8]]) artWisp(ctx, wx, wy, ws, '#5affd0', C.ink, wx);
    // the great ghost gate
    artGate(ctx, 960, 822, 1.42, { ink: '#010605', pillar: '#0c1e1a', pillar2: '#1a3830', roof: '#081410', glow: '#5affc8', glow2: '#eaffd8', trim: '#3affc8' });
    // side chains, braziers, withered trees, skull piles
    for (const [x0, y0, x1, y1, n] of [[120, 120, 420, 690, 18], [1800, 120, 1520, 680, 18], [420, 690, 660, 800, 8], [1520, 680, 1280, 800, 8]]) artChain(ctx, x0, y0, x1, y1, { ink: '#010605', trim: '#3affc8' }, n);
    for (const [bx, bs, sd] of [[470, 1.05, 3], [1460, 1.05, 7]]) artBrazier(ctx, bx, 812, bs, { ink: '#010605', glow: '#4affc0', bowl: '#0c1e1a', trim: '#3affc8', flame1: '#eaffd8', flame2: '#5affd0', flame3: '#1ab894' }, true, sd);
    for (const [tx, ts, fl] of [[230, 1.2, 1], [1740, 1.24, -1]]) {
      ctx.save(); ctx.strokeStyle = '#06120e'; ctx.lineCap = 'round';
      ctx.lineWidth = 24 * ts; ctx.beginPath(); ctx.moveTo(tx, 820); ctx.bezierCurveTo(tx - 30 * fl * ts, 700, tx + 50 * fl * ts, 640, tx + 6 * fl * ts, 500); ctx.stroke();
      ctx.lineWidth = 13 * ts; ctx.beginPath(); ctx.moveTo(tx + 8 * fl * ts, 600); ctx.quadraticCurveTo(tx + 100 * fl * ts, 550, tx + 160 * fl * ts, 470); ctx.stroke();
      ctx.lineWidth = 9 * ts; ctx.beginPath(); ctx.moveTo(tx + 2 * fl * ts, 690); ctx.quadraticCurveTo(tx - 90 * fl * ts, 650, tx - 130 * fl * ts, 560); ctx.stroke();
      ctx.strokeStyle = 'rgba(90,255,210,0.34)'; ctx.lineWidth = 5 * ts; ctx.beginPath(); ctx.moveTo(tx + 6 * fl * ts, 800); ctx.bezierCurveTo(tx - 22 * fl * ts, 690, tx + 40 * fl * ts, 630, tx + 6 * fl * ts, 510); ctx.stroke();
      ctx.restore();
    }
    // skull piles by the pillars
    for (const [px, py, ps] of [[480, 810, 1.2], [1430, 816, 1.24], [560, 812, 0.9]]) {
      artSkull(ctx, px, py, ps, { ink: C.ink, bone: '#ded8be', glow: '#5affc8', rot: 0.1 });
      artSkull(ctx, px - 46 * ps, py + 6 * ps, ps * 0.82, { ink: C.ink, bone: '#c8c2a8', glow: '#5affc8', rot: -0.18 });
      artSkull(ctx, px + 48 * ps, py + 8 * ps, ps * 0.78, { ink: C.ink, bone: '#d4ceb4', glow: '#5affc8', rot: 0.22 });
    }
    // hanging skull lanterns
    for (const [lx, ly, ls] of [[330, 260, 0.86], [1580, 270, 0.9], [720, 210, 0.66], [1220, 220, 0.7]]) {
      ctx.strokeStyle = '#04120e'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx, ly - 46 * ls); ctx.stroke();
      artLantern(ctx, lx, ly, ls, { ink: '#04120e', body: '#c8ffe0', cap: '#04120e', rope: '#04120e' }, '#5affc8');
    }
    // floor: dark stone bridge with green runes & ghost fire reflections
    const fy = 674;
    artFloor(ctx, fy, [[0, '#10241e'], [0.3, '#0a1814'], [0.62, '#06100c'], [1, '#020604']], '#5affc8', 0.55, 6);
    ctx.save();
    ctx.fillStyle = artRadial(ctx, 960, 900, 40, 720, [[0, 'rgba(90,255,200,0.34)'], [0.5, 'rgba(30,150,120,0.16)'], [1, 'rgba(90,255,200,0)']]);
    ctx.beginPath(); ctx.ellipse(960, 900, 720, 210, 0, 0, TAU); ctx.fill();
    ctx.restore();
    artFloorLines(ctx, fy, '#5affc8', 0.42, 960, 610, 8, 6);
    // stone slab seams + rune circle in front of the gate
    ctx.save();
    ctx.strokeStyle = 'rgba(2,8,6,0.6)'; ctx.lineWidth = 5;
    for (let i = 0; i < 8; i++) { const yy = fy + 26 + Math.pow(i / 8, 1.6) * 370; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(ART_W, yy); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(90,255,200,0.22)'; ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) { const yy = fy + 22 + Math.pow(i / 8, 1.6) * 370; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(ART_W, yy); ctx.stroke(); }
    ctx.strokeStyle = artRgba('#5affc8', 0.6); ctx.lineWidth = 10; ctx.beginPath(); ctx.ellipse(960, 900, 380, 112, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = artRgba('#8affd8', 0.42); ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(960, 900, 280, 82, 0, 0, TAU); ctx.stroke();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; artStar(ctx, 960 + Math.cos(a) * 380, 900 + Math.sin(a) * 112, 14, 4, a, 0.42); ctx.fillStyle = '#c8ffe0'; ctx.fill(); artInk(ctx, C.ink, 3.4); ctx.stroke(); }
    ctx.restore();
    // glowing cracks + ghost fire puddles
    const r = prng(73);
    for (let i = 0; i < 12; i++) {
      let xx = r() * ART_W, yy = fy + 46 + r() * 310;
      ctx.strokeStyle = artRgba(i % 2 ? '#5affc8' : '#2ab894', 0.8); ctx.lineWidth = 5 + r() * 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(xx, yy); for (let k = 0; k < 4; k++) { xx += (r() - 0.5) * 160; yy += 16 + r() * 44; ctx.lineTo(xx, yy); } ctx.stroke();
      ctx.strokeStyle = 'rgba(230,255,240,0.7)'; ctx.lineWidth = 2; ctx.stroke();
    }
    // bones & skulls scattered
    for (const [bx, by, bs, rt] of [[300, 950, 0.9, 0.2], [1520, 990, 1.0, -0.3], [1180, 1020, 0.74, 0.4], [720, 1000, 0.8, -0.2]]) {
      artSkull(ctx, bx, by, bs, { ink: C.ink, bone: '#cfc9ae', glow: '#5affc8', rot: rt });
      ctx.strokeStyle = '#c8c2a8'; ctx.lineWidth = 9 * bs; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(bx + 30 * bs, by + 20 * bs); ctx.lineTo(bx + 90 * bs, by + 8 * bs); ctx.stroke(); artInk(ctx, C.ink, 3 * bs); ctx.stroke();
    }
  }
  function artGhostgateFg(ctx, C) {
    ctx.save();
    // heavy chains + hooks top corners
    for (const [x0, y0, x1, y1, n] of [[-20, 20, 260, 300, 12], [1940, 20, 1680, 320, 12]]) {
      artChain(ctx, x0, y0, x1, y1, { ink: '#010605', trim: '#5affc8' }, n);
      ctx.strokeStyle = '#010605'; ctx.lineWidth = 30; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(x1 - 10, y1 + 90, x1 - 70, y1 + 84); ctx.quadraticCurveTo(x1 - 120, y1 + 70, x1 - 100, y1 + 24); ctx.stroke();
      ctx.strokeStyle = '#3affc8'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(x1, y1 + 6); ctx.quadraticCurveTo(x1 - 10, y1 + 82, x1 - 66, y1 + 78); ctx.stroke();
    }
    // skull lanterns + ghost braziers at the bottom corners
    artBrazier(ctx, 110, 1060, 1.7, { ink: '#010605', glow: '#4affc0', bowl: '#0c1e1a', trim: '#3affc8', flame1: '#eaffd8', flame2: '#5affd0', flame3: '#1ab894' }, true, 11);
    artBrazier(ctx, 1830, 1060, 1.7, { ink: '#010605', glow: '#4affc0', bowl: '#0c1e1a', trim: '#3affc8', flame1: '#eaffd8', flame2: '#5affd0', flame3: '#1ab894' }, true, 13);
    artSkull(ctx, 300, 1040, 1.7, { ink: '#010605', bone: '#d8d2b8', glow: '#5affc8', rot: 0.12 });
    artSkull(ctx, 1640, 1030, 1.5, { ink: '#010605', bone: '#cfc9ae', glow: '#5affc8', rot: -0.16 });
    artSkull(ctx, 1720, 1054, 1.05, { ink: '#010605', bone: '#c8c2a8', glow: '#5affc8', rot: 0.3 });
    // ghost wisps drifting across the frame
    for (const [wx, wy, ws] of [[420, 260, 0.9], [1500, 240, 0.8], [900, 180, 0.6], [1340, 520, 0.7]]) artWisp(ctx, wx, wy, ws, '#5affd0', '#010605', wx);
    // dark root/frame silhouettes bottom
    ctx.fillStyle = '#020806'; ctx.beginPath(); ctx.moveTo(0, 1080); ctx.lineTo(0, 980); ctx.quadraticCurveTo(120, 940, 210, 1000); ctx.quadraticCurveTo(280, 1050, 320, 1080); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(1920, 1080); ctx.lineTo(1920, 960); ctx.quadraticCurveTo(1800, 940, 1700, 1010); ctx.quadraticCurveTo(1640, 1060, 1600, 1080); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // ---- L16 高天原 · 日月同辉天界 ----
  function artHeavenBackdrop(ctx, C) {
    artSky(ctx, [[0, '#1a2048'], [0.18, '#38346e'], [0.34, '#7a4a7e'], [0.48, '#d07a62'], [0.6, '#ffc070'], [0.7, '#ffe8a8'], [0.78, '#fff8dc'], [1, '#4a3048']]);
    artStars(ctx, 78, '#fff8e0', 71, 360);
    artAurora(ctx, 170, '#ffe08a', '#ffb86a', 13, 0.26);
    artCloudBand(ctx, 250, 94, artRgba('#8a5a86', 0.78), artRgba('#4a3060', 0.84), '#ffe8b0', 7, 0.86);
    artCloudBand(ctx, 430, 88, artRgba('#ffd0a0', 0.78), artRgba('#c07a70', 0.84), '#fff8dc', 19, 0.9);
    // sun (left) and moon (right) together
    artSun(ctx, 618, 306, 126, '#fff4c0', '#ffb84a', C.ink);
    artMoon(ctx, 1336, 282, 128, '#fffdf0', '#ffe0a8', C.ink, false);
    // interlocking light rays between sun & moon
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 8; i++) {
      const a = 0.1 + i * 0.34, len = 520 + (i % 3) * 160;
      ctx.strokeStyle = artRgba(i % 2 ? '#fff4c0' : '#ffd27a', 0.12 + (i % 3) * 0.04); ctx.lineWidth = 22 - i * 2;
      ctx.beginPath(); ctx.moveTo(618 + Math.cos(a) * 150, 306 + Math.sin(a) * 150); ctx.lineTo(618 + Math.cos(a) * len, 306 + Math.sin(a) * len); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(1336 - Math.cos(a) * 150, 282 + Math.sin(a) * 150); ctx.lineTo(1336 - Math.cos(a) * len, 282 + Math.sin(a) * len); ctx.stroke();
    }
    ctx.restore();
    // distant golden mountains
    artMountain(ctx, 700, 240, '#8a5878', '#ffe6a8', C.ink, 7, 320);
    artMountain(ctx, 736, 170, '#c0887a', '#fff4d0', C.ink, 13, 260);
    // floating islands with mini pagodas & pavilions
    for (const [ix, iy, iw, is] of [[300, 470, 200, 0.76], [1640, 450, 220, 0.82], [2020, 520, 150, 0.6], [820, 410, 140, 0.55]]) {
      ctx.save(); ctx.translate(ix, iy);
      ctx.fillStyle = '#b8846a'; ctx.beginPath(); ctx.moveTo(-iw, 0); ctx.quadraticCurveTo(-iw * 0.4, 28, 0, 34); ctx.quadraticCurveTo(iw * 0.5, 26, iw, 0); ctx.quadraticCurveTo(iw * 0.4, -58, 0, -64); ctx.quadraticCurveTo(-iw * 0.44, -54, -iw, 0); ctx.closePath(); ctx.fill(); artInk(ctx, C.ink, 7); ctx.stroke();
      ctx.fillStyle = '#ffe0a0'; ctx.beginPath(); ctx.ellipse(-iw * 0.2, -58, iw * 0.5, 22, 0, 0, TAU); ctx.fill(); artInk(ctx, C.ink, 5); ctx.stroke();
      ctx.fillStyle = '#fff8e0'; ctx.beginPath(); ctx.ellipse(-iw * 0.2, -68, iw * 0.34, 14, 0, 0, TAU); ctx.fill();
      artPagoda(ctx, 0, -52, is, { tiers: 4, body: '#f4e6c8', body2: '#e0c89a', roof: '#c8845a', roofLit: '#fff0b8', trim: '#ffd166', win: '#fff8d0', ink: C.ink, glow: '#ffe08a' });
      // hanging roots/clouds
      ctx.strokeStyle = 'rgba(255,240,200,0.6)'; ctx.lineWidth = 6; for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(k * iw * 0.4, 20); ctx.lineTo(k * iw * 0.4, 64); ctx.stroke(); }
      ctx.restore();
    }
    // heavenly palace on the cloud sea, huge and radiant
    artPalace(ctx, 960, 812, 1.38, {
      ink: C.ink, body: '#f0e2c4', body2: '#fff4dc', roof: '#b86a5a', roof2: '#8a4a52', roofLit: '#fff0b0', trim: '#ffd166',
      col: '#ffe0a0', doorGlow: '#fffbe0', stair1: '#f0e0c0', stair2: '#fff6e0', glow: '#ffe08a',
      side: { tiers: 5, body: '#eadcc0', body2: '#fff0d0', roof: '#b06052', roofLit: '#fff4c0', trim: '#ffd166', win: '#fff8d0', ink: C.ink, glow: '#ffe08a' },
    });
    // golden torii before the palace
    artTorii(ctx, 470, 824, 1.52, { red: '#e06a4a', dark: '#3a2030', shade: '#a84438', ink: C.ink, trim: '#ffd166', plaque: '#3a2030', stone: '#f0e0b8' });
    artTorii(ctx, 1450, 824, 1.52, { red: '#e06a4a', dark: '#3a2030', shade: '#a84438', ink: C.ink, trim: '#ffd166', plaque: '#3a2030', stone: '#f0e0b8' });
    // divine pillars rising into the clouds
    artPillar(ctx, 240, 840, 520, 1.04, { ink: C.ink, stone: '#fff4dc', stone2: '#e8d4b0', trim: '#ffd166', glow: '#fff0b8' });
    artPillar(ctx, 1680, 840, 540, 1.06, { ink: C.ink, stone: '#fff4dc', stone2: '#e8d4b0', trim: '#ffd166', glow: '#fff0b8' });
    // cloud sea
    artCloudSea(ctx, 690, { c1: 'rgba(255,248,220,0.72)', c2: 'rgba(255,232,186,0.6)', c3: 'rgba(255,244,220,0.46)', rim: '#fffbe6' }, 31, 0.98);
    // floating lanterns / orbs
    for (const [lx, ly, ls] of [[560, 230, 0.84], [1420, 250, 0.84], [980, 180, 0.66], [1120, 360, 0.6]]) artLantern(ctx, lx, ly, ls, { ink: C.ink, body: '#fff0b8', cap: '#4a3040', rope: '#4a3040' }, '#ffe6a0');
    // floor: white-gold celestial mirror deck with rose-gold inlay
    const fy = 678;
    artFloor(ctx, fy, [[0, '#fff0d4'], [0.28, '#f0d8b8'], [0.58, '#d8a888'], [1, '#7a5068']], '#fff0c0', 0.6, 7);
    ctx.save();
    ctx.fillStyle = artRadial(ctx, 960, 900, 40, 740, [[0, 'rgba(255,250,220,0.72)'], [0.42, 'rgba(255,224,160,0.34)'], [1, 'rgba(255,224,160,0)']]);
    ctx.beginPath(); ctx.ellipse(960, 900, 740, 214, 0, 0, TAU); ctx.fill();
    ctx.restore();
    artFloorLines(ctx, fy, '#ffd88a', 0.52, 960, 610, 8, 7);
    // golden sun/moon inlay circle + rays
    ctx.save();
    ctx.strokeStyle = artRgba('#ffd166', 0.72); ctx.lineWidth = 13; ctx.beginPath(); ctx.ellipse(960, 894, 520, 158, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = artRgba('#fff8dc', 0.66); ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(960, 894, 420, 128, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = artRgba('#ffb86a', 0.5); ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(960, 894, 320, 98, 0, 0, TAU); ctx.stroke();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; artStar(ctx, 960 + Math.cos(a) * 520, 894 + Math.sin(a) * 158, 16, i % 2 ? 8 : 4, a, 0.42); ctx.fillStyle = i % 2 ? '#fff8dc' : '#ffd166'; ctx.fill(); artInk(ctx, C.ink, 3.6); ctx.stroke(); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; ctx.strokeStyle = artRgba(i % 2 ? '#ffd166' : '#ffb86a', 0.36); ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(960 + Math.cos(a) * 150, 894 + Math.sin(a) * 46); ctx.lineTo(960 + Math.cos(a) * 430, 894 + Math.sin(a) * 130); ctx.stroke(); }
    ctx.restore();
    // cloud wisps + petals along floor edges
    for (const [bx, by, bw, bh, col] of [[90, 1010, 250, 56, '#fff6dc'], [1840, 1000, 280, 60, '#fff6dc'], [560, 1050, 200, 44, '#ffe8c0'], [1380, 1054, 210, 46, '#ffe8c0']]) {
      ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(bx, by, bw, bh, 0, 0, TAU); ctx.fill(); artInk(ctx, artRgba(C.ink, 0.45), 5); ctx.stroke();
      ctx.fillStyle = '#fffbe8'; ctx.beginPath(); ctx.ellipse(bx - bw * 0.18, by - bh * 0.28, bw * 0.6, bh * 0.5, 0, 0, TAU); ctx.fill();
    }
    // golden petals / light motes
    const r = prng(79);
    for (let i = 0; i < 36; i++) { const xx = r() * ART_W, yy = 160 + r() * 780; ctx.fillStyle = artRadial(ctx, xx, yy, 1, 12 + r() * 14, [[0, 'rgba(255,250,220,0.95)'], [1, 'rgba(255,220,140,0)']]); ctx.beginPath(); ctx.arc(xx, yy, 22, 0, TAU); ctx.fill(); }
    for (let i = 0; i < 20; i++) { const xx = r() * ART_W, yy = fy + 30 + r() * 300; ctx.save(); ctx.globalAlpha = 0.66 + r() * 0.3; artStarLeaf(ctx, xx, yy, 8 + r() * 10, i % 2 ? '#ffe6a0' : '#ffb86a', artRgba(C.ink, 0.5), r() * TAU); ctx.restore(); }
  }
  function artHeavenFg(ctx, C) {
    ctx.save();
    // radiant golden cloud puffs framing the bottom corners
    for (const [x, y, s, flip] of [[110, 1050, 2.1, 1], [1820, 1040, 2.2, -1]]) {
      ctx.save(); ctx.translate(x, y); ctx.scale(flip, 1);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? '#ffe8bc' : '#fff6dc';
        ctx.beginPath(); ctx.ellipse(i * 72 - 60, -i * 36, 140 - i * 16, 82 - i * 10, 0, Math.PI, TAU); ctx.fill(); artInk(ctx, '#4a3040', 7); ctx.stroke();
      }
      ctx.restore();
    }
    // ornate golden branches / cloud scrolls top corners
    ctx.strokeStyle = '#3a2438'; ctx.lineWidth = 30; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-20, 36); ctx.bezierCurveTo(200, 10, 360, 90, 560, 40); ctx.stroke();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 14; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,248,220,0.85)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-20, 26); ctx.bezierCurveTo(200, 0, 360, 80, 560, 30); ctx.stroke();
    ctx.strokeStyle = '#3a2438'; ctx.lineWidth = 28; ctx.beginPath(); ctx.moveTo(1940, 46); ctx.bezierCurveTo(1760, 16, 1640, 96, 1480, 54); ctx.stroke();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 13; ctx.stroke();
    // sun & moon finials hanging
    for (const [x, y, r, kind] of [[1540, 160, 44, 'sun'], [400, 150, 36, 'moon'], [1780, 210, 30, 'star']]) {
      ctx.strokeStyle = '#3a2438'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, y - r); ctx.stroke();
      if (kind === 'sun') artSun(ctx, x, y, r, '#fff6c8', '#ffc45a', '#3a2438');
      else if (kind === 'moon') artMoon(ctx, x, y, r, '#fffdf0', '#ffe0a8', '#3a2438', false);
      else { artStar(ctx, x, y, r, 8, 0.2, 0.38); ctx.fillStyle = '#ffe6a0'; ctx.fill(); artInk(ctx, '#3a2438', 6); ctx.stroke(); }
    }
    artLantern(ctx, 1720, 132, 1.06, { ink: '#3a2438', body: '#fff0b8', cap: '#3a2438', rope: '#3a2438' }, '#ffe6a0');
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(96, 0); ctx.lineTo(96, 110); ctx.stroke();
    artStar(ctx, 96, 150, 48, 8, 0.2, 0.36); ctx.fillStyle = '#ffe6a0'; ctx.fill(); artInk(ctx, '#3a2438', 7); ctx.stroke();
    const r = prng(47);
    for (let i = 0; i < 22; i++) { const xx = r() * ART_W, yy = 120 + r() * 840; ctx.fillStyle = artRadial(ctx, xx, yy, 1, 10 + r() * 14, [[0, 'rgba(255,250,220,0.95)'], [1, 'rgba(255,220,140,0)']]); ctx.beginPath(); ctx.arc(xx, yy, 22, 0, TAU); ctx.fill(); ctx.fillStyle = '#fffbe6'; ctx.beginPath(); ctx.arc(xx, yy, 2 + r() * 2.6, 0, TAU); ctx.fill(); }
    ctx.restore();
  }


  // ---- stage dispatcher ----
  function buildStageArt(key, classic) {
    const k = ART_KEYS.includes(key) ? key : 'maple';
    const bg = document.createElement('canvas'); bg.width = ART_W; bg.height = ART_H;
    const fg = document.createElement('canvas'); fg.width = ART_W; fg.height = ART_H;
    const b = bg.getContext('2d'), f = fg.getContext('2d');
    const C = { ink: (TOON_ART[k] || TOON_ART.maple).bgInk };
    if (k === 'maple') { artMaple(b, C); artMapleFg(f, C); }
    else if (k === 'bamboo') { artBambooBackdrop(b, C); artBambooFg(f, C); }
    else if (k === 'snow') { window.__snowFgCtx = f; artSnowBackdrop(b, C); artSnowFg(f, C); }
    else if (k === 'storm') { artStormBackdrop(b, C); artStormFg(f, C); }
    else if (k === 'fire') { artFireBackdrop(b, C); artFireFg(f, C); }
    else if (k === 'eclipse') { artEclipseBackdrop(b, C); artEclipseFg(f, C); }
    else if (k === 'abyss') { artAbyssBackdrop(b, C); artAbyssFg(f, C); }
    else if (k === 'celestial') { artCelestialBackdrop(b, C); artCelestialFg(f, C); }
    else if (k === 'sanzu') { artSanzuBackdrop(b, C); artSanzuFg(f, C); }
    else if (k === 'iron') { artIronBackdrop(b, C); artIronFg(f, C); }
    else if (k === 'mirror') { artMirrorBackdrop(b, C); artMirrorFg(f, C); }
    else if (k === 'bloodmaple') { artBloodmapleBackdrop(b, C); artBloodmapleFg(f, C); }
    else if (k === 'bronze') { artBronzeBackdrop(b, C); artBronzeFg(f, C); }
    else if (k === 'meteor') { artMeteorBackdrop(b, C); artMeteorFg(f, C); }
    else if (k === 'ghostgate') { artGhostgateBackdrop(b, C); artGhostgateFg(f, C); }
    else if (k === 'heaven') { artHeavenBackdrop(b, C); artHeavenFg(f, C); }
    return { bg, fg, key: k };
  }

  // ============================================================================
  // GLSL ES 3.00 shader sources
  // ============================================================================
  const GLSL = {};
  GLSL.fullscreenVS = `#version 300 es
precision highp float;
out vec2 vUv;
void main(){
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

  GLSL.noise = `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1,0)), u.x), mix(hash12(i + vec2(0,1)), hash12(i + vec2(1,1)), u.x), u.y);
}
float fbm2(vec2 p){
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.3; a *= 0.5; }
  return s;
}
`;
  GLSL.rot = `vec2 rot2(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c*p.x - s*p.y, s*p.x + c*p.y); }`;

  // ---- sky --------------------------------------------------------------------
  GLSL.skyFS = `#version 300 es
precision highp float;
in vec2 vUv;
layout(location=0) out vec4 oColor;
layout(location=1) out vec4 oNormal;
uniform mat4 uInvVP;
uniform vec3 uCamPos;
uniform vec3 uMoonDir;
uniform float uTime;
uniform float uMoonSize;
uniform vec3 uSkyTop, uSkyMid, uSkyHorizon, uSkyGlow, uCloud, uCloudDark, uMoon, uMoonGlow, uFog, uAuroraCol;
uniform float uStars, uClouds, uEclipse, uAurora, uLightning, uGain;
${GLSL.noise}
void main(){
  vec2 ndc = vUv * 2.0 - 1.0;
  vec4 fp = uInvVP * vec4(ndc, 1.0, 1.0);
  vec3 dir = normalize(fp.xyz / fp.w - uCamPos);
  float h = dir.y;
  float az = atan(dir.z, dir.x);

  // base gradient
  vec3 col = mix(uSkyHorizon, uSkyMid, smoothstep(-0.03, 0.26, h));
  col = mix(col, uSkyTop, smoothstep(0.16, 0.72, h));
  float horizonGlow = pow(max(0.0, 1.0 - abs(h) / 0.34), 2.2);
  col += uSkyGlow * horizonGlow * 0.2;
  float hz = smoothstep(0.1, -0.04, h);
  col = mix(col, uFog, hz * 0.7);

  // stars
  float starMask = 0.0;
  {
    vec2 suv = vec2(az / 6.2831853 + 0.5, asin(clamp(h, -1.0, 1.0)) / 3.14159265 + 0.5);
    for (int i = 0; i < 2; i++) {
      float sc = i == 0 ? 38.0 : 62.0;
      vec2 g = suv * vec2(sc * 2.0, sc);
      vec2 id = floor(g);
      vec2 f = fract(g) - 0.5;
      float rnd = hash12(id + float(i) * 19.3);
      float starOn = step(i == 0 ? 0.9 : 0.93, hash12(id + 31.7 + float(i) * 9.1));
      float th = 0.055 + 0.075 * rnd;
      float d = length(f + (vec2(hash12(id + 3.1), hash12(id + 7.7)) - 0.5) * 0.5);
      float tw = 0.55 + 0.45 * sin(uTime * (1.2 + rnd * 2.4) + rnd * 30.0);
      starMask += smoothstep(th, 0.0, d) * tw * (0.3 + rnd * 0.8) * starOn;
    }
    starMask *= smoothstep(0.02, 0.22, h) * uStars;
  }
  col += vec3(0.78, 0.86, 1.0) * starMask * 0.7;

  // moon / eclipse
  float md = acos(clamp(dot(dir, uMoonDir), -1.0, 1.0));
  float rad = uMoonSize;
  float disc = smoothstep(rad * 1.015, rad * 0.96, md);
  // local coordinates for lunar mottling
  vec3 tang = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)) + vec3(1e-4));
  vec3 bitan = cross(uMoonDir, tang);
  vec2 mq = vec2(dot(dir, tang), dot(dir, bitan)) / rad;
  float mott = fbm2(mq * 2.5 + 4.0) * 0.6 + fbm2(mq * 7.0 - 2.0) * 0.4;
  float limb = sqrt(max(0.0, 1.0 - dot(mq, mq) * 0.92));
  vec3 moonSurf = uMoon * (0.62 + 0.55 * smoothstep(0.28, 0.8, mott)) * (0.55 + 0.55 * limb);
  float corona = exp(-max(0.0, md - rad) * 17.0);
  float halo = exp(-md * md / (rad * rad * 5.0));
  float rays = pow(max(0.0, 1.0 - abs(md - rad) / (rad * 2.0)), 3.0);
  vec3 moonCol = vec3(0.0);
  if (uEclipse > 0.01) {
    float ring = smoothstep(rad * 1.48, rad * 1.03, md) * smoothstep(rad * 0.9, rad * 1.03, md);
    float ringTight = smoothstep(rad * 1.12, rad * 1.02, md) * smoothstep(rad * 0.95, rad * 1.02, md);
    vec3 ecl = uMoonGlow * ring * (1.6 + 2.2 * pow(fbm2(mq * 3.0 + uTime * 0.05), 2.0)) + uMoon * ringTight * 1.6;
    moonCol = mix(moonSurf * disc * 1.08, ecl + moonSurf * disc * 0.025, uEclipse);
    moonCol += uMoonGlow * (corona * 0.18 + halo * 0.1 + rays * 0.05) * (1.0 - 0.35 * uEclipse);
  } else {
    moonCol = moonSurf * disc * 0.98 + uMoonGlow * (corona * 0.18 + halo * 0.09 + rays * 0.05);
  }
  col += moonCol;

  // aurora curtains
  if (uAurora > 0.01) {
    float aur = 0.0;
    for (int i = 0; i < 2; i++) {
      float band = h - (0.28 + 0.12 * sin(az * 2.0 + uTime * 0.25 + float(i) * 2.1) + float(i) * 0.1);
      float curtain = exp(-band * band * 90.0) * (0.45 + 0.55 * sin(az * 13.0 + uTime * 0.8 + float(i) * 2.0 + sin(az * 4.0 + uTime * 0.35) * 2.0) * 0.5 + 0.5);
      aur += curtain * smoothstep(-0.02, 0.16, h) * (1.0 - smoothstep(0.5, 0.8, h));
    }
    col += uAuroraCol * aur * uAurora * 0.85;
  }

  // clouds: anisotropic fbm drifting across the sky
  float cover = 0.0;
  vec3 cloudCol = vec3(0.0);
  {
    vec2 cuv = vec2(az * 0.62 + uTime * 0.0045, h * 2.35);
    float q = fbm2(cuv * vec2(2.2, 3.4) + vec2(2.7, 0.4));
    float q2 = fbm2(cuv * vec2(5.8, 7.5) - vec2(uTime * 0.012, 0.2));
    float band = smoothstep(-0.02, 0.1, h) * (1.0 - smoothstep(0.42, 0.86, h) * 0.6);
    cover = smoothstep(0.47 - uClouds * 0.2, 0.74, q * 0.76 + q2 * 0.3) * band;
    float lit = 0.3 + 0.7 * exp(-md * 2.2);
    cloudCol = mix(uCloudDark, uCloud, lit * (0.45 + 0.4 * q2));
    cloudCol *= 0.42 + 0.34 * lit;
    cloudCol += uCloud * uLightning * (0.35 + 0.8 * q2);
  }
  // draw clouds over sky & partly over the moon (moon glows through thin cloud)
  col = mix(col, cloudCol, cover * 0.78);
  col += moonCol * cover * 0.16;
  col = max(col, vec3(0.0));

  // lightning glow in the sky
  if (uLightning > 0.001) {
    col += uCloud * uLightning * (0.22 + 0.25 * smoothstep(0.25, 0.9, h));
    col += vec3(0.75, 0.8, 1.0) * uLightning * 0.08;
  }
  col *= uGain;
  oColor = vec4(max(col, 0.0), 1.0);
  oNormal = vec4(0.0, 0.0, 0.0, 0.0);
}`.replace('vect_placeholder: ;', '');

  // ---- lit opaque geometry ----------------------------------------------------
  GLSL.litVS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec3 aCol;
layout(location=3) in vec4 aMat;
uniform mat4 uVP;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vCol;
out vec4 vMat;
void main(){
  vWorld = aPos;
  vNormal = aNrm;
  vCol = aCol;
  vMat = aMat;
  gl_Position = uVP * vec4(aPos, 1.0);
}`;

  GLSL.litFS = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vCol;
in vec4 vMat;
layout(location=0) out vec4 oColor;
layout(location=1) out vec4 oNormal;
uniform mat4 uLightVP;
uniform vec3 uCamPos, uSunDir, uSunCol, uRimDir, uRimCol, uSkyAmb, uGndAmb, uFogCol, uFogSun, uMoonDir, uMoonCol;
uniform vec3 uEnvTop, uEnvHorizon;
uniform vec3 uPointPos[6];
uniform vec4 uPointCol[6];
uniform sampler2DShadow uShadow;
uniform sampler2D uNoise;
uniform float uTime, uFogDensity, uFogHeight, uShadowTexel, uShadowStrength, uReflect, uGroundType, uGGloss, uGMetal;
uniform vec3 uGBase, uGAlt, uGAccent, uGGrout;
uniform float uWind;
${GLSL.noise}
float gH(vec4 n){
  if (uGroundType < 0.5) return n.r * 0.7 + n.g * 0.3;
  if (uGroundType < 1.5) return n.r * 0.6 + n.b * 0.4;
  if (uGroundType < 2.5) return n.r * 0.5 + n.g * 0.5;
  if (uGroundType < 3.5) return n.r * 0.55 + n.g * 0.45;
  if (uGroundType < 4.5) return n.r * 0.6 + n.b * 0.4;
  if (uGroundType < 5.5) return n.r * 0.4 + n.b * 0.6;
  if (uGroundType < 6.5) return n.r * 0.7 + n.b * 0.3;
  return n.r * 0.5 + n.g * 0.5;
}
void main(){
  vec3 N = normalize(vNormal);
  vec3 albedo = vCol;
  float rough = vMat.x, metal = vMat.y, emis = vMat.z, mode = vMat.w;
  float t = uTime;
  vec2 p = vWorld.xz;
  float groundRefl = 0.0;
  float gNoise = 0.5;

  if (mode > 0.5) {
    vec4 nA = texture(uNoise, p * 0.14);
    vec4 nB = texture(uNoise, p * 0.47 + vec2(0.31, 0.17));
    vec4 nC = texture(uNoise, p * 1.63 + vec2(0.1, 0.61));
    gNoise = nB.g;
    float e = 0.16;
    vec4 nAx = texture(uNoise, (p + vec2(e, 0.0)) * 0.14);
    vec4 nAz = texture(uNoise, (p + vec2(0.0, e)) * 0.14);
    float h0 = gH(nA), hx = gH(nAx), hz = gH(nAz);
    float bump = 0.5;
    groundRefl = 0.65;

    if (mode < 1.5) {
      if (uGroundType < 0.5) {
        // lacquered timber planks
        vec2 q = vec2(p.x * 0.42, p.y * 1.26);
        float row = floor(q.y);
        float fy = fract(q.y);
        float seam = smoothstep(0.0, 0.055, fy) * smoothstep(1.0, 0.945, fy);
        float ex = fract(q.x * 0.62 + row * 0.37);
        float ends = smoothstep(0.0, 0.03, ex) * smoothstep(1.0, 0.97, ex);
        float grain = 0.5 + 0.5 * sin(q.x * 9.5 + nB.g * 8.0 + row * 2.3);
        float plank = hash12(vec2(row, 3.1));
        vec3 base = mix(uGBase, uGAlt, 0.2 + 0.42 * plank + 0.22 * nB.g);
        base = mix(base, base * 0.42, (1.0 - seam * ends));
        base += uGAccent * pow(grain, 5.0) * 0.08 * seam;
        base *= 0.8 + 0.35 * nC.b;
        albedo = base;
        rough = 0.3 + 0.28 * nB.g + (1.0 - seam) * 0.35;
        metal = 0.03;
        emis = 0.0;
        bump = 0.5;
        // occasional crimson leaf stain
        albedo = mix(albedo, uGAccent * 0.32, smoothstep(0.78, 0.92, nB.g) * 0.3);
      } else if (uGroundType < 1.5) {
        // mossy flagstones
        vec2 q = p / 2.15 + vec2(0.13, 0.07);
        vec2 f = fract(q);
        vec2 id = floor(q);
        float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
        float grout = smoothstep(0.065, 0.018, edge);
        float th = hash12(id + 5.3);
        vec3 stone = mix(uGBase, uGAlt, 0.25 + 0.5 * th + 0.25 * nB.g);
        stone *= 0.72 + 0.42 * nC.b;
        float moss = smoothstep(0.36, 0.7, nA.r * 0.62 + nB.g * 0.48 + (1.0 - edge) * 0.35);
        vec3 mossC = mix(uGBase * 0.55, uGAccent * 0.55, 0.25 + 0.4 * nB.g);
        albedo = mix(stone, mossC, moss * 0.88);
        albedo = mix(albedo, uGGrout, grout * 0.85);
        rough = 0.68 + 0.2 * nB.g;
        metal = 0.02;
        bump = 0.75;
      } else if (uGroundType < 2.5) {
        // snow
        float drift = nA.r * 0.55 + nB.g * 0.5;
        vec3 snow = mix(uGBase, uGAlt, smoothstep(0.25, 0.82, drift));
        float stone = smoothstep(0.68, 0.8, nA.a * 0.7 + nC.b * 0.38);
        albedo = mix(snow, uGGrout * 1.8, stone * 0.42);
        albedo += uGAccent * pow(nC.b, 10.0) * 0.7;
        rough = 0.8;
        metal = 0.0;
        emis = pow(nC.b, 14.0) * 0.55;
        bump = 0.35;
        groundRefl = 0.35;
      } else if (uGroundType < 3.5) {
        // rain-slick stone & puddles
        vec2 q = p / 2.35 + vec2(0.07, 0.12);
        vec2 f = fract(q);
        float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
        float grout = smoothstep(0.055, 0.015, edge);
        float th = hash12(floor(q) + 9.1);
        vec3 stone = mix(uGBase, uGAlt, 0.2 + 0.5 * th + 0.3 * nB.g);
        float puddle = smoothstep(0.45, 0.68, nA.r * 0.72 + nB.g * 0.46 + (1.0 - grout) * 0.12);
        puddle *= 1.0 - grout * 0.6;
        albedo = mix(stone, stone * 0.45 + uGAccent * 0.06, puddle);
        albedo = mix(albedo, uGGrout, grout * 0.8);
        albedo *= 0.75 + 0.4 * nC.b;
        rough = mix(0.62, 0.075, puddle);
        metal = mix(0.04, 0.22, puddle);
        groundRefl = mix(0.4, 1.35, puddle);
        // rain ripples in puddles
        vec2 rp = p * 1.8;
        float r1 = sin(rp.x * 3.1 + t * 2.4 + sin(rp.y * 2.2 + t * 1.3) * 1.5);
        float r2 = sin(rp.y * 4.3 - t * 2.0 + nA.r * 5.0);
        N = normalize(vec3(-(hx - h0) * 0.8 - r1 * puddle * 0.25, 1.0, -(hz - h0) * 0.8 - r2 * puddle * 0.25));
        bump = 0.0;
      } else if (uGroundType < 4.5) {
        // cracked basalt with lava veins
        vec2 q = p / 2.3 + vec2(0.2, 0.1);
        vec2 f = fract(q);
        float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
        float grout = smoothstep(0.06, 0.015, edge);
        vec3 stone = mix(uGBase, uGAlt, 0.3 + 0.5 * nB.g + 0.2 * hash12(floor(q)));
        stone *= 0.7 + 0.45 * nC.b;
        float crack = smoothstep(0.55, 0.83, nA.a * 0.75 + nB.g * 0.25);
        crack = max(crack, grout * 0.6);
        float pulse = 0.65 + 0.35 * sin(t * 2.1 + p.x * 0.8 + p.y * 0.6 + nA.r * 6.0);
        albedo = mix(stone, uGGrout, grout * 0.7);
        emis = crack * crack * (1.5 + 2.7 * pulse);
        albedo = mix(albedo, uGAccent * 0.6, crack * 0.35);
        rough = 0.58 + 0.26 * nB.g;
        metal = 0.03;
        bump = 0.7;
        groundRefl = 0.35;
      } else if (uGroundType < 5.5) {
        // jade & gold inlay
        vec2 q = p / 2.55 + vec2(0.05, 0.09);
        vec2 f = fract(q);
        vec2 id = floor(q);
        float edgeX = min(f.x, 1.0 - f.x), edgeY = min(f.y, 1.0 - f.y);
        float trim = smoothstep(0.06, 0.015, min(edgeX, edgeY));
        float diag = smoothstep(0.035, 0.0, abs(fract((f.x + f.y) * 1.0) - 0.5) - 0.0);
        float ringD = abs(length(p) - 6.2);
        trim = max(trim, smoothstep(0.1, 0.02, ringD) * 0.9);
        float th = hash12(id + 2.4);
        vec3 base = mix(uGBase, uGAlt, 0.22 + 0.48 * th + 0.2 * nB.g);
        base *= 0.78 + 0.32 * nC.b;
        float vein = smoothstep(0.62, 0.86, 1.0 - abs(nB.g * 2.0 - 1.0));
        base += uGAccent * vein * 0.1;
        albedo = mix(base, uGAccent, trim * 0.9);
        rough = mix(0.2 + 0.16 * nB.g, 0.2, trim);
        metal = mix(0.15, 0.92, trim);
        emis = trim * 0.7;
        bump = 0.22;
        groundRefl = 1.0;
      } else if (uGroundType < 6.5) {
        // obsidian with magenta / cyan rifts
        vec2 q = p / 2.8 + vec2(0.02, 0.14);
        vec2 f = fract(q);
        float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
        float grout = smoothstep(0.05, 0.012, edge);
        vec3 stone = mix(uGBase, uGAlt, 0.3 + 0.45 * nB.g + 0.2 * hash12(floor(q)));
        stone *= 0.6 + 0.55 * nC.b;
        float crack = smoothstep(0.58, 0.86, nA.a * 0.65 + nB.g * 0.35);
        float crack2 = smoothstep(0.55, 0.84, 1.0 - abs(nA.r * 2.0 - 1.0) * 0.9 + nC.b * 0.2);
        crack = max(crack, grout * 0.75);
        float pulse = 0.6 + 0.4 * sin(t * 1.8 + p.x * 0.8 - p.y * 0.5 + nA.r * 7.0);
        vec3 ccol = mix(uGAccent, vec3(0.35, 0.85, 1.0), smoothstep(0.35, 0.68, crack2));
        albedo = mix(stone, uGGrout, grout * 0.66);
        albedo = mix(albedo, ccol * 0.45, crack * 0.4);
        emis = crack * crack * (1.0 + 2.4 * pulse) + crack2 * 0.5 * pulse;
        rough = 0.2 + 0.28 * nB.g;
        metal = 0.22;
        bump = 0.55;
        groundRefl = 0.85;
      } else {
        // celestial marble
        vec2 q = p / 2.7 + vec2(0.08, 0.04);
        vec2 f = fract(q);
        vec2 id = floor(q);
        float edge = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
        float trim = smoothstep(0.075, 0.02, edge);
        float th = hash12(id + 7.7);
        vec3 base = mix(uGBase, uGAlt, 0.25 + 0.45 * th + 0.25 * nB.g);
        float vein = smoothstep(0.58, 0.86, 1.0 - abs(nA.r * 2.0 - 1.0) * 0.85 + nB.g * 0.25);
        base = mix(base, uGAccent * 0.8, vein * 0.32);
        base *= 0.82 + 0.28 * nC.b;
        albedo = mix(base, uGAccent, trim * 0.92);
        rough = mix(0.28 + 0.2 * nB.g, 0.18, trim);
        metal = mix(0.12, 0.9, trim);
        emis = trim * 0.55 + vein * 0.2;
        bump = 0.3;
        groundRefl = 0.95;
      }
      if (bump > 0.0) {
        N = normalize(vec3(-(hx - h0) * bump * 2.2, 1.0, -(hz - h0) * bump * 2.2));
      }
    } else {
      // water surface
      float w1 = sin(p.x * 0.55 + p.y * 0.33 + t * 0.9);
      float w2 = sin(p.y * 0.82 - p.x * 0.21 - t * 1.25 + nA.r * 5.0);
      float w3 = sin((p.x + p.y) * 1.35 + t * 1.9 + nB.g * 6.0);
      vec3 wn = normalize(vec3(-(w1 * 0.11 + w3 * 0.08), 1.0, -(w2 * 0.13 + w3 * 0.07)));
      N = wn;
      vec3 deep = mix(uGBase * 0.35, uGAlt * 0.5, nB.g);
      albedo = mix(deep, uGAccent * 0.18, 0.3);
      rough = 0.07 + nC.b * 0.08;
      metal = 0.0;
      groundRefl = 1.7;
      emis = 0.0;
    }
  }

  vec3 V = normalize(uCamPos - vWorld);
  float NoV = max(dot(N, V), 0.001);
  vec3 L = uSunDir;

  // ---- shadow map PCF ----
  float shadow = 1.0;
  {
    vec4 ls = uLightVP * vec4(vWorld + N * 0.035, 1.0);
    vec3 sc = ls.xyz * 0.5 + 0.5;
    if (sc.x > 0.002 && sc.x < 0.998 && sc.y > 0.002 && sc.y < 0.998 && sc.z < 1.0 && sc.z > 0.0) {
      float bias = 0.0011 + 0.0012 * (1.0 - max(dot(N, L), 0.0));
      // 5-tap PCF (centre + rotated corners): soft penumbra at half the taps
      vec2 tx = vec2(uShadowTexel) * 1.45;
      float s = texture(uShadow, vec3(sc.xy, sc.z - bias));
      s += texture(uShadow, vec3(sc.xy + vec2(tx.x, tx.y * 0.55), sc.z - bias));
      s += texture(uShadow, vec3(sc.xy + vec2(-tx.x, -tx.y * 0.55), sc.z - bias));
      s += texture(uShadow, vec3(sc.xy + vec2(-tx.x * 0.55, tx.y), sc.z - bias));
      s += texture(uShadow, vec3(sc.xy + vec2(tx.x * 0.55, -tx.y), sc.z - bias));
      shadow = s / 5.0;
    }
  }
  float sh = mix(1.0, shadow, uShadowStrength);

  // ---- direct moonlight (GGX) ----
  float NoL = max(dot(N, L), 0.0);
  vec3 H = normalize(L + V);
  float NoH = max(dot(N, H), 0.0);
  float VoH = max(dot(V, H), 0.0);
  float r = clamp(rough, 0.045, 1.0);
  float a = r * r;
  float a2 = a * a;
  float denom = NoH * NoH * (a2 - 1.0) + 1.0;
  float D = a2 / (3.14159265 * denom * denom + 1e-6);
  float k = (r + 1.0) * (r + 1.0) / 8.0;
  float G = (NoL / (NoL * (1.0 - k) + k + 1e-5)) * (NoV / (NoV * (1.0 - k) + k + 1e-5));
  vec3 F0 = mix(vec3(0.04), albedo, metal);
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - VoH, 5.0);
  vec3 spec = min(D * G * F / (4.0 * NoL * NoV + 1e-4) * NoL, vec3(24.0)) * uSunCol * sh;
  vec3 diff = albedo * (1.0 - metal) * NoL * uSunCol * sh * 0.3183;

  // ---- hemisphere ambient + fake IBL ----
  vec3 hemi = mix(uGndAmb, uSkyAmb, N.y * 0.5 + 0.5);
  vec3 col = diff + spec + albedo * (1.0 - metal * 0.5) * hemi * 0.85;

  // environment reflection
  vec3 R = reflect(-V, N);
  vec3 envCol = mix(uEnvHorizon, uEnvTop, clamp(R.y * 0.8 + 0.28, 0.0, 1.0));
  envCol += uMoonCol * pow(max(dot(R, uMoonDir), 0.0), 48.0) * 0.95;
  float fres = pow(1.0 - NoV, 5.0);
  float envAmt = (0.035 + 0.55 * metal) * (1.0 - r * 0.72) * (0.6 + 0.55 * uReflect) + groundRefl * (0.07 + 0.34 * fres) * (1.0 - r * 0.55);
  if (mode > 0.5) envAmt += groundRefl * 0.1 * pow(1.0 - NoV, 2.0);
  col += envCol * mix(F0, vec3(1.0), fres) * envAmt;
  if (mode > 0.5) {
    // broken, glittering moon reflection on the polished deck / wet stone / water
    float mg = pow(max(dot(R, uMoonDir), 0.0), mix(96.0, 26.0, r));
    col += uMoonCol * mg * groundRefl * (0.16 + 0.3 * gNoise);
  }

  // rim / back light (kept tight and subtle so it separates silhouettes without tinting the body)
  float rim = pow(1.0 - NoV, 4.6);
  float rimSide = 0.3 + 0.7 * max(dot(N, uRimDir), 0.0);
  col += uRimCol * rim * rimSide * (mode > 0.5 ? 0.04 : 0.24) * (0.55 + 0.75 * metal);

  // emissive
  col += albedo * emis * 1.55;

  // dynamic point lights
  for (int i = 0; i < 6; i++) {
    vec3 dp = uPointPos[i] - vWorld;
    float dist = length(dp);
    float range = max(uPointCol[i].a, 0.001);
    float att = clamp(1.0 - dist / range, 0.0, 1.0);
    att = att * att / (1.0 + dist * dist * 0.09);
    if (att > 0.001) {
      vec3 Lp = dp / max(dist, 1e-4);
      float nl = max(dot(N, Lp), 0.0);
      vec3 lc = uPointCol[i].rgb * att;
      col += albedo * (1.0 - metal) * lc * nl * 0.38;
      vec3 Hp = normalize(Lp + V);
      float sp = pow(max(dot(N, Hp), 0.0), mix(64.0, 8.0, r));
      col += lc * sp * mix(F0, vec3(1.0), 0.3) * (0.35 + metal) * nl;
    }
  }

  // ---- height + distance fog (kept off the foreground so the deck stays rich) ----
  float dist = length(vWorld - uCamPos);
  float hf = exp(-max(vWorld.y, 0.0) * uFogHeight);
  float fog = 1.0 - exp(-max(0.0, dist - 11.0) * uFogDensity * (0.68 + 0.62 * hf));
  fog = clamp(fog, 0.0, 0.92);
  float towardSun = pow(max(dot(normalize(vWorld - uCamPos), -uMoonDir), 0.0), 5.0);
  vec3 fcol = mix(uFogCol, uFogSun, towardSun * 0.62);
  col = mix(col, fcol, fog);

  oColor = vec4(max(col, 0.0), 1.0);
  oNormal = vec4(normalize(N) * 0.5 + 0.5, 1.0);
}`;

  // ---- depth-only shadow pass ---------------------------------------------------
  GLSL.shadowVS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform mat4 uLightVP;
void main(){ gl_Position = uLightVP * vec4(aPos, 1.0); }`;
  GLSL.shadowFS = `#version 300 es
precision highp float;
out vec4 o;
void main(){ o = vec4(1.0); }`;

  // ---- additive FX mesh (ribbons, beams, lightning, arcs) ------------------------
  GLSL.fxVS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aCol;
layout(location=2) in vec2 aUv;
uniform mat4 uVP;
out vec4 vCol;
out vec2 vUv;
out vec3 vWorld;
void main(){
  vWorld = aPos;
  vCol = aCol;
  vUv = aUv;
  gl_Position = uVP * vec4(aPos, 1.0);
}`;
  GLSL.fxFS = `#version 300 es
precision highp float;
in vec4 vCol;
in vec2 vUv;
in vec3 vWorld;
out vec4 o;
uniform sampler2D uNoise;
uniform float uTime;
void main(){
  float n = texture(uNoise, vUv * vec2(1.7, 2.6) + vec2(0.13, -uTime * 0.55)).r;
  float n2 = texture(uNoise, vUv * vec2(4.3, 4.1) - vec2(uTime * 0.21, uTime * 0.8)).g;
  float k = 0.74 + 0.42 * n + 0.2 * n2;
  float a = vCol.a;
  vec3 col = vCol.rgb * k * a;
  o = vec4(col, a);
}`;

  // ---- ghost / afterimage mesh (lit vertex layout, additive) --------------------
  GLSL.ghostVS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aCol;
uniform mat4 uVP;
out vec3 vCol;
out vec3 vWorld;
void main(){ vWorld = aPos; vCol = aCol; gl_Position = uVP * vec4(aPos, 1.0); }`;
  GLSL.ghostFS = `#version 300 es
precision highp float;
in vec3 vCol;
in vec3 vWorld;
out vec4 o;
void main(){
  o = vec4(vCol, 1.0);
}`;

  // ---- procedural quad sprites & ground decals ----------------------------------
  GLSL.quadVS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aUv;
layout(location=2) in vec4 aCol;
layout(location=3) in vec4 aPar;
uniform mat4 uVP;
out vec2 vUv;
out vec4 vCol;
out vec4 vPar;
out vec3 vWorld;
void main(){
  vWorld = aPos;
  vUv = aUv;
  vCol = aCol;
  vPar = aPar;
  gl_Position = uVP * vec4(aPos, 1.0);
}`;
  GLSL.quadFS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec4 vCol;
in vec4 vPar;
in vec3 vWorld;
out vec4 o;
uniform sampler2D uNoise;
uniform float uTime;
uniform float uScale;
${GLSL.noise}
${GLSL.rot}
void main(){
  vec2 q = vUv;
  float shape = vPar.x;
  float pr = vPar.y;
  float seed = vPar.z;
  float ang = vPar.w;
  float alpha = 0.0;
  vec3 tint = vCol.rgb;
  float r = length(q);
  if (shape < 0.5) {
    // soft glow
    alpha = pow(max(0.0, 1.0 - r), 2.2) * 1.2 + exp(-r * r * 7.0) * 0.35;
  } else if (shape < 1.5) {
    // billboard shock ring
    float rr = 0.72;
    float d = abs(r - rr);
    float th = 0.06 + 0.1 * pr;
    alpha = smoothstep(th, 0.0, d) + smoothstep(th * 3.0, 0.0, d) * 0.28;
    tint = mix(tint, vec3(1.0), smoothstep(th * 0.5, 0.0, d) * 0.7);
  } else if (shape < 2.5) {
    // 4-point sparkle / star
    vec2 p = rot2(q, ang);
    float cross = max(exp(-abs(p.x) * 24.0) * exp(-abs(p.y) * 2.4), exp(-abs(p.y) * 24.0) * exp(-abs(p.x) * 2.4));
    float core = exp(-r * r * 26.0) * 1.2;
    alpha = cross * 0.9 + core;
    tint = mix(tint, vec3(1.0), clamp(core * 1.3, 0.0, 0.8));
  } else if (shape < 3.5) {
    // petal / leaf
    vec2 p = rot2(q, ang);
    p.x *= 1.0 + 0.4 * abs(p.y);
    float leaf = 1.0 - smoothstep(0.1, 0.95, abs(p.x) * 1.45 + abs(p.y) * 0.92);
    float vein = exp(-abs(p.x) * 26.0) * 0.25;
    alpha = clamp(leaf * (0.72 + 0.3 * sin(p.y * 5.0 + seed * 9.0)) + vein * leaf, 0.0, 1.0);
    tint = mix(tint * 0.62, tint, smoothstep(-0.5, 0.5, p.y));
  } else if (shape < 4.5) {
    // snowflake / ice crystal
    vec2 p = rot2(q, ang);
    float a6 = atan(p.y, p.x);
    float arms = pow(abs(cos(a6 * 3.0 + seed * 5.0)), 10.0) * smoothstep(0.95, 0.12, r);
    float core = exp(-r * r * 14.0);
    alpha = clamp(arms * 0.9 + core * 1.1, 0.0, 1.0);
    tint = mix(tint, vec3(1.0), 0.35);
  } else if (shape < 5.5) {
    // crystal shard (diamond)
    vec2 p = rot2(q, ang);
    float dia = abs(p.x) * 1.5 + abs(p.y) * 0.82;
    float body = 1.0 - smoothstep(0.72, 0.98, dia);
    float edge = smoothstep(0.55, 0.93, dia) * body;
    float glint = exp(-abs(p.x) * 14.0) * body;
    alpha = body * (0.45 + 0.5 * edge) + glint * 0.5;
    tint = mix(tint * 0.8, vec3(1.0), edge * 0.7 + glint * 0.5);
  } else if (shape < 6.5) {
    // smoke / mist puff
    vec2 p = q * 1.15 + vec2(seed * 3.1, seed * 1.7);
    float n = fbm2(p * 2.2 + vec2(uTime * 0.03, -uTime * 0.02));
    float n2 = fbm2(p * 4.7 + 7.0);
    float edge = smoothstep(1.0, 0.25, r);
    alpha = edge * edge * smoothstep(0.3, 0.78, n * 0.7 + n2 * 0.45) * 1.15;
  } else if (shape < 7.5) {
    // ground rune / magic circle
    vec2 p = rot2(q, ang + uTime * 0.12 * (seed > 0.5 ? 1.0 : -1.0));
    float rr = length(p);
    float a = atan(p.y, p.x);
    float ring1 = smoothstep(0.03, 0.0, abs(rr - 0.88));
    float ring2 = smoothstep(0.018, 0.0, abs(rr - 0.7));
    float ticks = step(0.82, fract(a / 6.2831853 * 20.0 + seed * 0.3 + uTime * 0.16)) * smoothstep(0.66, 0.7, rr) * smoothstep(0.88, 0.83, rr);
    float inner = smoothstep(0.02, 0.0, abs(rr - 0.46)) * 0.7;
    float poly = abs(sin(a * 3.0 + seed * 6.0 + uTime * 0.7));
    float star = smoothstep(0.07, 0.0, abs(poly - 0.5)) * smoothstep(0.68, 0.58, rr) * smoothstep(0.22, 0.34, rr) * 0.55;
    float fill = exp(-rr * rr * 4.0) * 0.14;
    float sweep = step(fract(a / 6.2831853 + 0.25), pr) * smoothstep(0.06, 0.0, abs(rr - 0.79)) * 0.8;
    alpha = (ring1 + ring2 * 0.75 + ticks * 0.85 + inner + star + fill + sweep) * smoothstep(1.02, 0.94, rr);
    tint = mix(tint, vec3(1.0), (ring1 + ticks * 0.5 + sweep * 0.5) * 0.45);
  } else if (shape < 8.5) {
    // expanding ground shock ring
    float ring = smoothstep(0.13, 0.0, abs(r - 0.8)) * 1.15;
    float glow = smoothstep(0.46, 0.0, abs(r - 0.8)) * 0.4;
    float inner = smoothstep(0.75, 0.0, r) * 0.16;
    alpha = (ring + glow + inner) * smoothstep(1.0, 0.9, r);
    tint = mix(tint, vec3(1.0), ring * 0.45);
  } else if (shape < 9.5) {
    // contact blob shadow
    alpha = smoothstep(1.0, 0.02, r);
    alpha *= alpha;
    tint = vec3(0.0);
  } else if (shape < 10.5) {
    // lane strip with chevrons for travelling hazards
    float edge = smoothstep(0.16, 0.02, abs(abs(q.y) - 0.76));
    float chev = step(0.56, fract(q.x * 2.6 - abs(q.y) * 0.38 - uTime * 1.9)) * smoothstep(0.9, 0.5, abs(q.y)) * 0.62;
    float fill = smoothstep(0.95, 0.3, abs(q.y)) * 0.11;
    alpha = edge + chev + fill;
    tint = mix(tint, vec3(1.0), edge * 0.25);
  } else if (shape < 11.5) {
    // rain streak / falling trail
    vec2 p = rot2(q, ang);
    alpha = exp(-p.x * p.x * 16.0) * smoothstep(1.0, 0.25, abs(p.y));
  } else if (shape < 12.5) {
    // crescent slash / wave arc
    vec2 p = rot2(q, ang);
    float curve = p.y - 0.34 * (p.x * p.x - 0.4) + 0.18;
    float band = exp(-abs(curve) * 9.0) * smoothstep(1.0, 0.22, abs(p.x));
    float core = exp(-abs(curve) * 36.0) * smoothstep(0.92, 0.16, abs(p.x));
    alpha = band * 0.88 + core * 1.35;
    tint = mix(tint, vec3(1.0), clamp(core * 0.85, 0.0, 0.85));
  } else if (shape < 13.5) {
    // vertical light curtain / flame plume / energy beam
    float x = abs(q.x);
    float body = smoothstep(1.0, 0.05, x);
    float core = exp(-x * x * 16.0);
    float n = vnoise(vec2(q.x * 3.2 + seed * 7.0, q.y * 3.0 - uTime * 2.4 + seed * 3.0));
    float n2 = vnoise(vec2(q.x * 8.0 - seed * 4.0, q.y * 8.0 - uTime * 4.2));
    float streak = 0.38 + 0.42 * n + 0.3 * n2;
    float vfade = smoothstep(-1.0, -0.72, q.y) * smoothstep(1.0, 0.62, q.y);
    alpha = (body * streak * 0.9 + core * 0.95) * vfade * (0.7 + 0.3 * pr);
    tint = mix(tint, vec3(1.0), clamp(core * 0.65, 0.0, 0.8));
  } else if (shape < 14.5) {
    // falling sword glyph, pointing down
    vec2 p = rot2(q, ang);
    float ax = abs(p.x);
    float t = clamp((p.y + 0.95) / 1.15, 0.0, 1.0);
    float halfW = 0.045 + 0.18 * t;
    float blade = smoothstep(halfW * 1.05, halfW * 0.45, ax) * step(-0.95, p.y) * step(p.y, 0.24);
    float guard = smoothstep(0.055, 0.0, abs(p.y - 0.3)) * smoothstep(0.4, 0.28, ax);
    float hilt = smoothstep(0.065, 0.015, ax) * step(0.3, p.y) * step(p.y, 0.68);
    float pommel = exp(-(p.x * p.x * 80.0 + (p.y - 0.74) * (p.y - 0.74) * 45.0));
    float core = exp(-ax * 26.0) * step(-0.95, p.y) * step(p.y, 0.28);
    alpha = blade * 0.95 + guard * 0.95 + hilt * 0.72 + pommel * 0.9 + core * 0.85;
    tint = mix(tint, vec3(1.0), clamp(core * 0.8 + guard * 0.35, 0.0, 0.9));
  } else if (shape < 15.5) {
    // impact star burst (thick spikes + hot core)
    vec2 p = rot2(q, ang);
    float a6 = atan(p.y, p.x);
    float spikes = pow(abs(cos(a6 * 4.0 + seed * 2.4)), 5.0) * 0.55 + pow(abs(cos(a6 * 4.0 + 0.8 + seed * 2.4)), 14.0) * 0.6;
    float rad = 0.2 + spikes * 0.78;
    float body = smoothstep(rad + 0.08, rad - 0.1, r);
    float core = exp(-r * r * 20.0) * 1.15;
    alpha = body * 0.9 + core;
    tint = mix(tint, vec3(1.0), clamp(core * 1.1 + body * 0.35, 0.0, 0.9));
  } else if (shape < 16.5) {
    // ink splat: irregular blob + droplets (drawn with the ink batch)
    vec2 p = rot2(q, ang);
    float a6 = atan(p.y, p.x);
    float n = 0.62 + 0.18 * sin(a6 * 5.0 + seed * 9.0) + 0.12 * sin(a6 * 9.0 - seed * 4.0);
    float body = smoothstep(n + 0.05, n - 0.06, r);
    float drops = 0.0;
    for (int i = 0; i < 5; i++) {
      float aa = seed * 3.1 + float(i) * 1.37;
      vec2 dp = vec2(cos(aa), sin(aa)) * (0.74 + 0.12 * float(i % 3));
      drops += smoothstep(0.09 + 0.035 * float(i % 2), 0.03, length(p - dp));
    }
    alpha = clamp(body * 0.95 + drops, 0.0, 1.0);
    tint = mix(tint, vec3(1.0), 0.0);
  } else {
    // rough brush / speed streak
    vec2 p = rot2(q, ang);
    float band = exp(-abs(p.y) * (7.0 + 5.0 * pr)) * smoothstep(1.0, 0.15, abs(p.x));
    float rough = 0.72 + 0.28 * vnoise(vec2(p.x * 6.0 + seed * 4.0, p.y * 8.0 + seed));
    alpha = band * rough;
  }
  alpha = clamp(alpha, 0.0, 3.0) * vCol.a;
  o = vec4(tint * alpha * uScale, alpha);
}`;

  // ---- SSAO -------------------------------------------------------------------
  GLSL.aoFS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uDepth, uNormal, uNoise;
uniform mat4 uInvVP;
uniform vec3 uCamPos;
uniform vec2 uRes;
uniform float uFocal, uRadius, uStrength, uTime;
${GLSL.noise}
void main(){
  float d = texture(uDepth, vUv).r;
  if (d > 0.9999) { o = vec4(1.0); return; }
  vec4 pw = uInvVP * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  vec3 P = pw.xyz / pw.w;
  vec3 N = texture(uNormal, vUv).xyz * 2.0 - 1.0;
  if (dot(N, N) < 0.01) { o = vec4(1.0); return; }
  N = normalize(N);
  float dist = length(uCamPos - P);
  float srad = uRadius * uFocal * uRes.y * 0.5 / max(dist, 0.5);
  float rnd = hash12(gl_FragCoord.xy + uTime * 0.37);
  float occ = 0.0;
  for (int i = 0; i < 10; i++) {
    float a = rnd * 6.2831853 + float(i) * 2.39996;
    float rr = sqrt((float(i) + 0.5) / 10.0) * srad;
    vec2 suv = vUv + vec2(cos(a), sin(a)) * rr / uRes;
    float sd = texture(uDepth, suv).r;
    if (sd > 0.9999) continue;
    vec4 sp = uInvVP * vec4(suv * 2.0 - 1.0, sd * 2.0 - 1.0, 1.0);
    vec3 S = sp.xyz / sp.w;
    vec3 dv = S - P;
    float dl = length(dv);
    if (dl > 0.025 && dl < uRadius * 2.0) {
      float occl = max(0.0, dot(dv / dl, N) - 0.12);
      occ += occl * (1.0 - smoothstep(uRadius * 0.55, uRadius * 2.0, dl));
    }
  }
  float ao = clamp(1.0 - occ * uStrength, 0.0, 1.0);
  o = vec4(ao, ao, ao, 1.0);
}`;
  GLSL.aoBlurFS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uTex, uDepth;
uniform vec2 uRes;
uniform float uNear, uFar;
float lin(float d){ float z = d * 2.0 - 1.0; return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear)); }
void main(){
  vec2 px = 1.0 / uRes;
  float z0 = lin(texture(uDepth, vUv).r);
  float sum = 0.0, wsum = 0.0;
  for (int y = -1; y <= 2; y++) {
    for (int x = -1; x <= 2; x++) {
      vec2 uv = vUv + (vec2(float(x), float(y)) - 0.5) * px * 1.35;
      float z = lin(texture(uDepth, uv).r);
      float w = exp(-abs(z - z0) * 0.9 - float(x * x + y * y) * 0.22);
      sum += texture(uTex, uv).r * w;
      wsum += w;
    }
  }
  float ao = sum / max(wsum, 1e-4);
  o = vec4(ao, ao, ao, 1.0);
}`;

  // ---- post: downsample, bright pass, separable blur, god rays -------------------
  GLSL.downFS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uTex;
uniform vec2 uTexel;
void main(){
  vec3 c = texture(uTex, vUv + uTexel * vec2(-0.5, -0.5)).rgb + texture(uTex, vUv + uTexel * vec2(0.5, -0.5)).rgb
         + texture(uTex, vUv + uTexel * vec2(-0.5, 0.5)).rgb + texture(uTex, vUv + uTexel * vec2(0.5, 0.5)).rgb;
  o = vec4(c * 0.25, 1.0);
}`;
  GLSL.brightFS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uThreshold;
void main(){
  vec3 c = texture(uTex, vUv + uTexel * vec2(-0.5, -0.5)).rgb + texture(uTex, vUv + uTexel * vec2(0.5, -0.5)).rgb
         + texture(uTex, vUv + uTexel * vec2(-0.5, 0.5)).rgb + texture(uTex, vUv + uTexel * vec2(0.5, 0.5)).rgb;
  c *= 0.25;
  float br = max(c.r, max(c.g, c.b));
  float knee = uThreshold * 0.55 + 0.0001;
  float soft = clamp(br - uThreshold + knee, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee + 0.0001);
  float contrib = max(soft, br - uThreshold) / max(br, 0.0001);
  o = vec4(c * contrib, 1.0);
}`;
  GLSL.blurFS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform vec2 uDir;
void main(){
  vec2 stepv = uDir * uTexel;
  vec3 c = texture(uTex, vUv).rgb * 0.227027;
  c += texture(uTex, vUv + stepv * 1.0).rgb * 0.1945946;
  c += texture(uTex, vUv - stepv * 1.0).rgb * 0.1945946;
  c += texture(uTex, vUv + stepv * 2.0).rgb * 0.1216216;
  c += texture(uTex, vUv - stepv * 2.0).rgb * 0.1216216;
  c += texture(uTex, vUv + stepv * 3.0).rgb * 0.054054;
  c += texture(uTex, vUv - stepv * 3.0).rgb * 0.054054;
  c += texture(uTex, vUv + stepv * 4.0).rgb * 0.016216;
  c += texture(uTex, vUv - stepv * 4.0).rgb * 0.016216;
  o = vec4(c, 1.0);
}`;
  GLSL.godrayFS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uScene, uDepth;
uniform vec2 uMoon;
uniform float uStrength;
void main(){
  const int N = 14;
  vec2 delta = (uMoon - vUv) * (0.92 / float(N));
  vec2 p = vUv;
  vec3 col = vec3(0.0);
  float w = 1.0;
  float wsum = 0.0;
  for (int i = 0; i < N; i++) {
    p += delta;
    vec2 uv = clamp(p, 0.001, 0.999);
    float d = texture(uDepth, uv).r;
    float sky = smoothstep(0.9995, 0.99995, d);
    vec3 c = texture(uScene, uv).rgb;
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float contrib = smoothstep(0.06, 1.4, lum) * sky;
    col += c * contrib * w;
    wsum += contrib * w;
    w *= 0.94;
  }
  float md = length(vUv - uMoon);
  float mask = exp(-md * 2.1) * 0.9 + 0.1;
  col = col / 14.0 * mask * uStrength;
  o = vec4(col, 1.0);
}`;

  // ---- composite: DOF + AO + bloom + rays + flare + ACES + grading + cut ---------
  GLSL.compositeFS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uScene, uDepth, uAO, uBloom0, uBloom1, uBloom2, uDof, uRays;
uniform vec2 uRes;
uniform float uTime, uExposure, uBloomStrength, uRayStrength, uAOStrength, uFocus, uNear, uFar, uAspect;
uniform float uCA, uMotion, uFlash, uFlare, uGrain, uVignette, uSat, uContrast;
uniform vec2 uMoonScreen;
uniform vec3 uFlashColor, uFlareColor, uCutColor, uShadowTint, uHighTint, uCut;
${GLSL.noise}
${GLSL.rot}
float lin(float d){ float z = d * 2.0 - 1.0; return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear)); }
vec3 aces(vec3 x){
  x = max(x, 0.0);
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
vec3 toSRGB(vec3 c){
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
void main(){
  vec2 uv = vUv;
  vec2 c = uv - 0.5;
  float d = texture(uDepth, uv).r;
  float dist = lin(d);
  float coc = smoothstep(uFocus + 13.0, uFocus + 44.0, dist) * 0.78;
  float nearCoc = (1.0 - smoothstep(uFocus - 15.0, uFocus - 6.0, dist)) * 0.55;
  coc = max(coc, nearCoc);
  if (d > 0.9999) coc *= 0.13;
  // chromatic aberration direction (radial)
  vec2 cad = normalize(c + vec2(1e-5)) * (0.0008 + uCA * 0.0058) * (0.35 + length(c) * 1.3);
  vec3 sceneC;
  if (uMotion > 0.0005) {
    vec3 acc = vec3(0.0);
    float wsum = 0.0;
    for (int i = 0; i < 6; i++) {
      float f = float(i) / 5.0 - 0.5;
      vec2 su = uv + c * uMotion * f;
      float w = 1.0 - abs(f) * 0.6;
      acc += vec3(texture(uScene, su + cad).r, texture(uScene, su).g, texture(uScene, su - cad).b) * w;
      wsum += w;
    }
    sceneC = acc / wsum;
  } else {
    sceneC = vec3(texture(uScene, uv + cad).r, texture(uScene, uv).g, texture(uScene, uv - cad).b);
  }
  vec3 dofC = vec3(texture(uDof, uv + cad * 0.5).r, texture(uDof, uv).g, texture(uDof, uv - cad * 0.5).b);
  vec3 col = mix(sceneC, dofC, coc);

  // ambient occlusion
  float ao = texture(uAO, uv).r;
  col *= mix(1.0, ao, uAOStrength);

  // bloom
  vec3 bloom = texture(uBloom0, uv).rgb * 0.58 + texture(uBloom1, uv).rgb * 0.5 + texture(uBloom2, uv).rgb * 0.62;
  col += bloom * uBloomStrength;

  // volumetric light shafts (mostly a sky / horizon phenomenon, subtle over foreground)
  col += texture(uRays, uv).rgb * uRayStrength * mix(0.18, 1.0, smoothstep(0.965, 0.9998, d));

  // impact flash (HDR, before tonemap)
  col += uFlashColor * uFlash;

  // lens flare + anamorphic streak from the moon
  if (uFlare > 0.001) {
    float vis = smoothstep(0.9992, 0.99995, texture(uDepth, clamp(uMoonScreen, 0.001, 0.999)).r);
    vec2 mv = (uMoonScreen - 0.5) * vec2(uAspect, 1.0);
    vec2 q = (uv - 0.5) * vec2(uAspect, 1.0);
    vec2 df = q - mv;
    float anam = exp(-abs(df.y) * 95.0) * exp(-abs(df.x) * 2.6);
    float halo = exp(-length(df) * 14.0);
    float star = exp(-abs(df.x) * 10.0) * exp(-abs(df.y) * 10.0);
    vec3 fl = uFlareColor * (anam * 0.55 + halo * 0.2 + star * 0.2);
    for (int i = 0; i < 3; i++) {
      float t = 1.3 + float(i) * 0.62;
      vec2 gp = mv * (1.0 - t);
      float rr = 0.022 + float(i) * 0.017;
      vec2 dg = q - gp;
      float gh = smoothstep(rr, rr * 0.25, length(dg)) * 0.7 + smoothstep(rr * 2.4, rr * 0.6, length(dg)) * 0.12;
      vec3 gc = mix(uFlareColor, vec3(0.55, 0.72, 1.0), float(i) * 0.42);
      fl += gc * gh * 0.13;
    }
    col += fl * uFlare * vis;
  }

  // ultimate / finisher screen slash overlay
  if (uCut.z > 0.001) {
    float t = uCut.x;
    vec2 p = (uv - 0.5) * vec2(uAspect, 1.0);
    p = rot2(p, uCut.y * 0.35);
    for (int i = 0; i < 3; i++) {
      float ang = -0.52 + float(i) * 0.52;
      vec2 q2 = rot2(p, ang);
      float len = 0.72 - float(i) * 0.1;
      float taper = smoothstep(len * 1.25, len * 0.2, abs(q2.x));
      float w = 0.011 + 0.008 * float(i);
      float line = exp(-abs(q2.y) / w) * taper;
      float glow = exp(-abs(q2.y) / (w * 4.5)) * taper * 0.32;
      float reveal = smoothstep(0.0, 0.16, t - float(i) * 0.055) * (1.0 - smoothstep(0.58, 1.0, t));
      vec3 cc = mix(uCutColor, vec3(1.0), 0.6);
      col += cc * (line * 3.8 + glow) * reveal * uCut.z;
    }
    col += uCutColor * exp(-length(p) * 3.5) * 0.9 * sin(clamp(t, 0.0, 1.0) * 3.14159) * uCut.z;
  }

  // exposure + filmic tonemap
  col *= uExposure;
  col = aces(col);

  // grade
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSat);
  col = (col - 0.5) * uContrast + 0.5;
  col *= mix(vec3(1.0), uShadowTint, (1.0 - l) * 0.34);
  col += uHighTint * l * 0.035;
  col = max(col, 0.0);

  // vignette and HUD readability gradients (top HUD, bottom deck)
  vec2 vc = uv - 0.5;
  float vig = 1.0 - smoothstep(0.32, 0.95, length(vc * vec2(1.06, 1.18))) * 0.62;
  float topShade = 1.0 - smoothstep(0.84, 1.0, uv.y) * 0.42;
  float botShade = 1.0 - smoothstep(0.17, 0.0, uv.y) * 0.62;
  col *= vig * topShade * botShade;

  col = toSRGB(col);
  // film grain
  float grain = hash12(gl_FragCoord.xy + fract(uTime) * 311.7) - 0.5;
  col += grain * uGrain * (0.35 + 0.65 * (1.0 - l));
  o = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

  GLSL.fxaaFS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uTex;
uniform vec2 uTexel;
void main(){
  vec3 rgbM = texture(uTex, vUv).rgb;
  vec3 rgbNW = texture(uTex, vUv + vec2(-1.0, -1.0) * uTexel).rgb;
  vec3 rgbNE = texture(uTex, vUv + vec2(1.0, -1.0) * uTexel).rgb;
  vec3 rgbSW = texture(uTex, vUv + vec2(-1.0, 1.0) * uTexel).rgb;
  vec3 rgbSE = texture(uTex, vUv + vec2(1.0, 1.0) * uTexel).rgb;
  float lM = dot(rgbM, vec3(0.299, 0.587, 0.114));
  float lNW = dot(rgbNW, vec3(0.299, 0.587, 0.114));
  float lNE = dot(rgbNE, vec3(0.299, 0.587, 0.114));
  float lSW = dot(rgbSW, vec3(0.299, 0.587, 0.114));
  float lSE = dot(rgbSE, vec3(0.299, 0.587, 0.114));
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
  float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
  float dirReduce = max((lNW + lNE + lSW + lSE) * 0.25 * 0.125, 1.0 / 128.0);
  float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
  dir = clamp(dir * rcpDirMin, vec2(-8.0), vec2(8.0)) * uTexel;
  vec3 rgbA = 0.5 * (texture(uTex, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture(uTex, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 rgbB = rgbA * 0.5 + 0.25 * (texture(uTex, vUv + dir * -0.5).rgb + texture(uTex, vUv + dir * 0.5).rgb);
  float lB = dot(rgbB, vec3(0.299, 0.587, 0.114));
  vec3 res = (lB < lMin || lB > lMax) ? rgbA : rgbB;
  o = vec4(res, 1.0);
}`;

  // ============================================================================
  // 2D-anime look shaders: painted backdrop, toon ramp, ink outline, face atlas,
  // anime composite (clean grade, subtle bloom, cut-in, impact frames).
  // ============================================================================
  GLSL.backdropFS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uBg;
uniform vec2 uShift;
uniform float uZoom, uAspect, uTime, uGain;
vec3 s2l(vec3 c){ return pow(max(c, 0.0), vec3(2.2)); }
void main(){
  float ta = 16.0 / 9.0;
  vec2 t = vUv - 0.5;
  if (uAspect > ta) t.y *= ta / uAspect; else t.x *= uAspect / ta;
  t = t / uZoom + 0.5 + uShift;
  vec3 c = s2l(texture(uBg, t).rgb);
  // very subtle breathing light band so the painting feels alive
  float band = sin((t.x * 1.7 + t.y * 1.1) * 3.0 + uTime * 0.22) * 0.5 + 0.5;
  c *= 1.0 + 0.045 * band;
  o = vec4(c * uGain, 1.0);
}`;

  GLSL.faceVS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aUv;
uniform mat4 uVP;
out vec2 vUv;
void main(){ vUv = aUv; gl_Position = uVP * vec4(aPos, 1.0); }`;
  GLSL.faceFS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uAtlas;
vec3 s2l(vec3 c){ return pow(max(c, 0.0), vec3(2.2)); }
void main(){
  vec4 c = texture(uAtlas, vUv);
  if (c.a < 0.02) discard;
  o = vec4(s2l(c.rgb), c.a);
}`;

  GLSL.toonFS = `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vCol;
in vec4 vMat;
layout(location=0) out vec4 oColor;
layout(location=1) out vec4 oNormal;
uniform vec3 uCamPos, uSunDir, uSunCol, uRimDir, uRimCol, uShadowCol, uMidCol, uLitCol, uAmbCol;
uniform vec3 uPointPos[6];
uniform vec4 uPointCol[6];
uniform float uTime;
void main(){
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorld);
  vec3 albedo = vCol;
  float rough = vMat.x, metal = vMat.y, emis = vMat.z;
  vec3 L = normalize(uSunDir);
  float ndl = dot(N, L);
  // 3-band hard cel ramp (shadow / mid / lit)
  float b1 = smoothstep(-0.10, -0.005, ndl + 0.12 * N.y);
  float b2 = smoothstep(0.34, 0.42, ndl + 0.07 * N.y);
  vec3 col = mix(albedo * uShadowCol, albedo * uMidCol, b1);
  col = mix(col, albedo * uLitCol, b2);
  // metals keep a bright base fill so blades / gold trim never fall into dark cloth shadow
  col += albedo * (0.55 * metal + 0.28 * metal * metal);

  // graphic hard specular on metal / lacquer
  vec3 H = normalize(L + V);
  float nh = max(dot(N, H), 0.0);
  float spec = smoothstep(0.82, 0.88, nh) * (0.25 + 0.75 * metal) * (1.0 - 0.5 * rough);
  col += (vec3(1.0, 0.96, 0.86) * 0.85 + albedo * 0.35) * spec;
  // secondary sharp glint
  float nh2 = max(dot(N, normalize(uRimDir + V)), 0.0);
  col += uRimCol * smoothstep(0.74, 0.82, nh2) * (0.14 + 0.3 * metal);

  // strong saturated rim light (crisp anime edge light, kept to a thin contour)
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.6);
  float rimSide = 0.35 + 0.65 * max(dot(N, normalize(uRimDir)), 0.0);
  float rim = smoothstep(0.42, 0.8, fres * (0.6 + 0.6 * rimSide));
  col += uRimCol * rim * 0.85;

  // self illumination / glow accents
  col += albedo * emis * 2.2 + vec3(1.0, 0.94, 0.82) * emis * 0.16;

  // dynamic impact / lantern lights as flat colour bands
  for (int i = 0; i < 6; i++) {
    vec3 dp = uPointPos[i] - vWorld;
    float dist = length(dp);
    float range = max(uPointCol[i].a, 0.001);
    float att = clamp(1.0 - dist / range, 0.0, 1.0);
    att = att * att;
    if (att > 0.002) {
      vec3 Lp = dp / max(dist, 1e-4);
      float band = smoothstep(0.05, 0.2, dot(N, Lp));
      vec3 lc = uPointCol[i].rgb * att;
      col += (albedo * 0.75 + 0.25) * lc * band * 0.34;
    }
  }
  col += albedo * uAmbCol * 0.22;
  oColor = vec4(albedo, 1.0);
  oNormal = vec4(normalize(N) * 0.5 + 0.5, 1.0);
}`;

  GLSL.outlineFS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uDepth, uNormal;
uniform vec2 uTexel, uRes;
uniform float uNear, uFar, uThick, uStrength, uInnerStrength;
uniform vec3 uInk;
float lin(float d){
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
}
void main(){
  vec4 nc = texture(uNormal, vUv);
  float mc = nc.a;
  float zc = lin(texture(uDepth, vUv).r);
  vec3 nC = nc.rgb * 2.0 - 1.0;
  float r = uThick;
  vec2 px = uTexel * r;
  float bg = step(mc, 0.5);
  float sil = 0.0, inner = 0.0;
  // silhouette ring (bold outer ink)
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.785398 + 0.39;
    vec2 off = vec2(cos(a), sin(a)) * px;
    vec4 nn = texture(uNormal, vUv + off);
    float mn = nn.a;
    float zn = lin(texture(uDepth, vUv + off).r);
    if (bg > 0.5) {
      if (mn > 0.5) sil = 1.0;
    } else {
      if (mn < 0.5) sil = max(sil, 0.9);
    }
  }
  // thin interior ink: normal discontinuities + depth jumps
  for (int i = 0; i < 4; i++) {
    float a = float(i) * 1.570796 + 0.785398;
    vec2 off = vec2(cos(a), sin(a)) * px * 0.62;
    vec4 nn = texture(uNormal, vUv + off);
    float mn = nn.a;
    float zn = lin(texture(uDepth, vUv + off).r);
    if (bg < 0.5) {
      if (mn < 0.5) inner = max(inner, 0.9);
      else {
        vec3 nN = nn.rgb * 2.0 - 1.0;
        float d = dot(nC, nN);
        inner = max(inner, smoothstep(0.58, 0.2, d) * 0.8);
        float dz = abs(zn - zc) / max(zc, 0.4);
        inner = max(inner, smoothstep(0.12, 0.3, dz) * 0.85);
      }
    }
  }
  float a = bg > 0.5 ? sil * uStrength : clamp(sil * 0.92 + inner * uInnerStrength, 0.0, 1.0) * uStrength;
  // don't ink the far background / sky
  if (zc > 180.0 && bg > 0.5 && sil < 0.5) a = 0.0;
  o = vec4(uInk, clamp(a, 0.0, 0.96));
}`;

  GLSL.animeFS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uScene, uBloom0, uBloom1, uBloom2, uFg, uInk;
uniform vec2 uRes, uFgShift;
uniform float uInkOn;
uniform float uTime, uExposure, uBloomStrength, uSat, uContrast, uVignette, uGrain, uCA, uAspect;
uniform float uFlash, uImpact, uCinema, uFgZoom, uFgAlpha, uCutInBlend;
uniform vec3 uFlashColor, uImpactColor, uCinemaCol, uCutColor, uShadowTint, uHighTint;
uniform vec3 uCut;
${GLSL.noise}
${GLSL.rot}
vec3 curve(vec3 x){ x = max(x, 0.0); return x / (1.0 + x * 0.17); }
vec3 toSRGB(vec3 c){ c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
void main(){
  vec2 uv = vUv;
  vec2 c = uv - 0.5;
  vec2 cad = normalize(c + vec2(1e-5)) * (0.0005 + uCA * 0.003) * length(c);
  vec3 col;
  if (uCA > 0.001) col = vec3(texture(uScene, uv + cad).r, texture(uScene, uv).g, texture(uScene, uv - cad).b);
  else col = texture(uScene, uv).rgb;
  vec3 bloom = texture(uBloom0, uv).rgb * 0.5 + texture(uBloom1, uv).rgb * 0.55 + texture(uBloom2, uv).rgb * 0.6;
  col += bloom * uBloomStrength;
  {
    vec4 ik = texture(uInk, uv);
    col = mix(col, ik.rgb, clamp(ik.a * 1.55, 0.0, 1.0));
  }
  col += uFlashColor * uFlash;
  // impact frame: inverted centre burst + white ring
  if (uImpact > 0.001) {
    float ir = length(c * vec2(uAspect, 1.0));
    float inv = (1.0 - smoothstep(0.16, 0.55, ir)) * uImpact;
    col = mix(col, vec3(1.0) - col * 0.92, inv * 0.09);
    col += uImpactColor * uImpact * (0.02 + 0.18 * exp(-ir * 5.5));
  }
  // in-engine cut-in: ink-edged speed lines at the frame edges + letterbox bars
  if (uCinema > 0.001) {
    vec2 q = c * vec2(uAspect, 1.0);
    float a = atan(q.y, q.x);
    float rr = length(q);
    float lines = pow(abs(sin(a * 26.0 + 1.7)), 18.0) * smoothstep(0.36, 0.86, rr);
    col = mix(col, uCinemaCol * 0.85 + 0.04, lines * uCinema * 0.3);
    float inkLine = pow(abs(sin(a * 13.0 + 0.4)), 26.0) * smoothstep(0.4, 0.9, rr);
    col = mix(col, vec3(0.015, 0.012, 0.03), inkLine * uCinema * 0.4);
    // letterbox bars
    float bar = 0.11;
    float bars = smoothstep(bar + 0.004, bar - 0.002, uv.y) + smoothstep(1.0 - bar - 0.004, 1.0 - bar + 0.002, uv.y);
    col = mix(col, vec3(0.012, 0.01, 0.025), clamp(bars, 0.0, 1.0));
    col += uCinemaCol * smoothstep(bar + 0.014, bar, uv.y) * (1.0 - smoothstep(bar, bar - 0.004, uv.y)) * 0.35;
    col += uCinemaCol * smoothstep(1.0 - bar - 0.014, 1.0 - bar, uv.y) * (1.0 - smoothstep(1.0 - bar, 1.0 - bar + 0.004, uv.y)) * 0.35;
  }
  // finisher slash overlay: brief hard-edged ink stroke with a white core (no full-screen glow)
  if (uCut.z > 0.001) {
    float t = uCut.x;
    vec2 p = c * vec2(uAspect, 1.0);
    p = rot2(p, uCut.y * 0.35);
    for (int i = 0; i < 2; i++) {
      float ang = -0.48 + float(i) * 0.96;
      vec2 q2 = rot2(p, ang);
      float len = 0.82 - float(i) * 0.14;
      float taper = smoothstep(len * 1.18, len * 0.3, abs(q2.x));
      float w = 0.007 + 0.003 * float(i);
      float ink = exp(-abs(q2.y) / (w * 2.3)) * taper;
      float core = exp(-abs(q2.y) / (w * 0.62)) * taper;
      float reveal = smoothstep(0.0, 0.055, t - float(i) * 0.04) * (1.0 - smoothstep(0.2, 0.42, t));
      col = mix(col, vec3(0.02, 0.012, 0.04), clamp(ink * 1.7 * reveal * uCut.z, 0.0, 0.95));
      col = mix(col, mix(uCutColor, vec3(1.0), 0.55), clamp(core * 1.15 * reveal * uCut.z, 0.0, 0.92));
    }
  }
  // painted foreground layer (parallax)
  if (uFgAlpha > 0.001) {
    float ta = 16.0 / 9.0;
    vec2 t = uv - 0.5;
    if (uAspect > ta) t.y *= ta / uAspect; else t.x *= uAspect / ta;
    t = t / uFgZoom + 0.5 + uFgShift;
    vec4 fg = texture(uFg, clamp(t, 0.001, 0.999));
    vec3 fgl = pow(max(fg.rgb, 0.0), vec3(2.2));
    col = mix(col, fgl, fg.a * uFgAlpha);
  }
  // exposure + clean anime tone curve
  col = curve(col * uExposure);
  col = toSRGB(col);
  // grade: saturated, crisp, clean blacks
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSat);
  col = (col - 0.5) * uContrast + 0.5;
  col = max(col, 0.0);
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.22);
  col *= mix(vec3(1.0), uShadowTint, (1.0 - l) * 0.22);
  col += uHighTint * l * 0.03;
  // gentle vignette + HUD readability (top/bottom)
  vec2 vc = uv - 0.5;
  float vig = 1.0 - smoothstep(0.38, 1.0, length(vc * vec2(1.04, 1.16))) * uVignette * 0.36;
  float topShade = 1.0 - smoothstep(0.88, 1.0, uv.y) * 0.22;
  float botShade = 1.0 - smoothstep(0.12, 0.0, uv.y) * 0.3;
  col *= vig * topShade * botShade;
  float grain = hash12(gl_FragCoord.xy + fract(uTime) * 311.7) - 0.5;
  col += grain * uGrain * (0.4 + 0.6 * (1.0 - l));
  o = vec4(clamp(col, 0.0, 1.0), 1.0);
  if (uCutInBlend > 1.5) o = vec4(vec3(texture(uInk, uv).a), 1.0);
}`;

  // ============================================================================
  // WebGL2 plumbing : programs, render targets, procedural noise, camera, batches
  // ============================================================================
  class Program {
    constructor(gl, name, vsSrc, fsSrc) {
      this.gl = gl;
      this.name = name;
      const vs = this.compile(gl.VERTEX_SHADER, vsSrc, name + '.vert');
      const fs = this.compile(gl.FRAGMENT_SHADER, fsSrc, name + '.frag');
      const p = gl.createProgram();
      gl.attachShader(p, vs);
      gl.attachShader(p, fs);
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        const log = gl.getProgramInfoLog(p) || 'unknown link error';
        gl.deleteProgram(p);
        throw new Error('Stage3D: shader link failed for "' + name + '": ' + log);
      }
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      this.prog = p;
      this.uniforms = new Map();
    }
    compile(type, src, label) {
      const gl = this.gl;
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s) || 'unknown compile error';
        gl.deleteShader(s);
        throw new Error('Stage3D: shader compile failed for "' + label + '": ' + log);
      }
      return s;
    }
    u(name) {
      if (!this.uniforms.has(name)) this.uniforms.set(name, this.gl.getUniformLocation(this.prog, name));
      return this.uniforms.get(name);
    }
    use() {
      this.gl.useProgram(this.prog);
      return this;
    }
    // Every setter makes its own program current first: uniform locations are only
    // valid against the currently bound program (WebGL2).
    set1f(n, v) { this.use(); this.gl.uniform1f(this.u(n), v); return this; }
    set1i(n, v) { this.use(); this.gl.uniform1i(this.u(n), v); return this; }
    set2f(n, a, b) { this.use(); this.gl.uniform2f(this.u(n), a, b); return this; }
    set3f(n, v) { this.use(); this.gl.uniform3f(this.u(n), v[0], v[1], v[2]); return this; }
    set3fv(n, v) { this.use(); this.gl.uniform3fv(this.u(n), v); return this; }
    set4f(n, a, b, c, d) { this.use(); this.gl.uniform4f(this.u(n), a, b, c, d); return this; }
    set4fv(n, v) { this.use(); this.gl.uniform4fv(this.u(n), v); return this; }
    setMat4(n, m) { this.use(); this.gl.uniformMatrix4fv(this.u(n), false, m); return this; }
  }

  function createNoiseTexture(gl, size = 256) {
    const data = new Uint8Array(size * size * 4);
    // periodic value noise helpers
    const h2 = (x, y, s) => {
      let n = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
      n = (n ^ (n >>> 13)) * 1274126177;
      n = n ^ (n >>> 16);
      return (n >>> 0) / 4294967295;
    };
    const smooth = (t) => t * t * (3 - 2 * t);
    const pnoise = (x, y, cells, seed) => {
      const xi = Math.floor(x * cells), yi = Math.floor(y * cells);
      const fx = x * cells - xi, fy = y * cells - yi;
      const x0 = ((xi % cells) + cells) % cells, y0 = ((yi % cells) + cells) % cells;
      const x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
      const u = smooth(fx), v = smooth(fy);
      const a = h2(x0, y0, seed), b = h2(x1, y0, seed), c = h2(x0, y1, seed), d = h2(x1, y1, seed);
      return lerp(lerp(a, b, u), lerp(c, d, u), v);
    };
    const pfbm = (x, y, base, seed, oct = 4) => {
      let s = 0, amp = 0.5, norm = 0;
      for (let o = 0; o < oct; o++) {
        s += pnoise(x, y, base << o, seed + o * 17) * amp;
        norm += amp;
        amp *= 0.5;
      }
      return s / norm;
    };
    const cellMap = new Float32Array(size * size);
    {
      // periodic worley F1 on a 6x6 grid
      const cells = 6;
      const pts = [];
      for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) pts.push([h2(i, j, 77), h2(i, j, 131)]);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const u = x / size, v = y / size;
          const cx = u * cells, cy = v * cells;
          const ix = Math.floor(cx), iy = Math.floor(cy);
          let best = 9;
          for (let oy = -1; oy <= 1; oy++)
            for (let ox = -1; ox <= 1; ox++) {
              const gx = ix + ox, gy = iy + oy;
              const wx = ((gx % cells) + cells) % cells, wy = ((gy % cells) + cells) % cells;
              const p = pts[wy * cells + wx];
              const px = gx + p[0], py = gy + p[1];
              const d = Math.hypot(cx - px, cy - py);
              if (d < best) best = d;
            }
          cellMap[y * size + x] = Math.min(1, best / 1.35);
        }
      }
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size, v = y / size;
        const i = (y * size + x) * 4;
        data[i] = Math.round(255 * pfbm(u, v, 4, 11, 4));
        data[i + 1] = Math.round(255 * pfbm(u, v, 11, 37, 3));
        data[i + 2] = Math.round(255 * (0.5 * pfbm(u, v, 23, 59, 2) + 0.5 * h2(x, y, 5)));
        data[i + 3] = Math.round(255 * cellMap[y * size + x]);
      }
    }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    return tex;
  }

  class RT {
    constructor(gl, w, h, internal = gl.RGBA16F, format = gl.RGBA, type = gl.HALF_FLOAT, filter = gl.LINEAR) {
      this.gl = gl;
      this.w = Math.max(1, Math.round(w));
      this.h = Math.max(1, Math.round(h));
      this.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, this.w, this.h, 0, format, type, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
      const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Stage3D: incomplete render target (' + st + ')');
    }
    dispose() {
      this.gl.deleteFramebuffer(this.fbo);
      this.gl.deleteTexture(this.tex);
    }
  }

  // batch of world-space quads using the procedural quad shader (13 floats/vert)
  class QuadBatch {
    constructor(cap = 4096) {
      this.buf = new VBuf(13, cap);
    }
    reset() {
      this.buf.reset();
    }
    vert(x, y, z, u, v, c, a, p) {
      const b = this.buf;
      b.ensure(13);
      const ar = b.a;
      let o = b.n;
      ar[o++] = x; ar[o++] = y; ar[o++] = z;
      ar[o++] = u; ar[o++] = v;
      ar[o++] = c[0]; ar[o++] = c[1]; ar[o++] = c[2]; ar[o++] = a;
      ar[o++] = p[0]; ar[o++] = p[1]; ar[o++] = p[2]; ar[o++] = p[3];
      b.n = o;
    }
    // p0..p3 are world corners (already ordered), uv corners correspond
    quad(p0, p1, p2, p3, uv, c, a, p) {
      // p0 bottom-left, p1 bottom-right, p2 top-right, p3 top-left; uv same order
      const cols = Array.isArray(c[0]) ? c : [c, c, c, c];
      const alphas = Array.isArray(a) ? a : [a, a, a, a];
      this.vert(p0[0], p0[1], p0[2], uv[0][0], uv[0][1], cols[0], alphas[0], p);
      this.vert(p1[0], p1[1], p1[2], uv[1][0], uv[1][1], cols[1], alphas[1], p);
      this.vert(p2[0], p2[1], p2[2], uv[2][0], uv[2][1], cols[2], alphas[2], p);
      this.vert(p0[0], p0[1], p0[2], uv[0][0], uv[0][1], cols[0], alphas[0], p);
      this.vert(p2[0], p2[1], p2[2], uv[2][0], uv[2][1], cols[2], alphas[2], p);
      this.vert(p3[0], p3[1], p3[2], uv[3][0], uv[3][1], cols[3], alphas[3], p);
    }
    // camera-facing billboard centred at (x,y,z); w,h world units
    billboard(cam, x, y, z, w, h, c, a, shape, pr = 0, seed = 0, ang = 0) {
      const r = cam.right, u = cam.up;
      const hw = w * 0.5, hh = h * 0.5;
      const p0 = [x - r[0] * hw - u[0] * hh, y - r[1] * hw - u[1] * hh, z - r[2] * hw - u[2] * hh];
      const p1 = [x + r[0] * hw - u[0] * hh, y + r[1] * hw - u[1] * hh, z + r[2] * hw - u[2] * hh];
      const p2 = [x + r[0] * hw + u[0] * hh, y + r[1] * hw + u[1] * hh, z + r[2] * hw + u[2] * hh];
      const p3 = [x - r[0] * hw + u[0] * hh, y - r[1] * hw + u[1] * hh, z - r[2] * hw + u[2] * hh];
      const uv = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      this.quad(p0, p1, p2, p3, uv, c, a, [shape, pr, seed, ang]);
    }
    // flat quad on the XZ plane at height y; yaw rotates around Y
    ground(x, z, w, d, y, c, a, shape, pr = 0, seed = 0, ang = 0, yaw = 0) {
      const cs = Math.cos(yaw), sn = Math.sin(yaw);
      const hw = w * 0.5, hd = d * 0.5;
      const mk = (lx, lz) => [x + lx * cs - lz * sn, y, z + lx * sn + lz * cs];
      const p0 = mk(-hw, -hd), p1 = mk(hw, -hd), p2 = mk(hw, hd), p3 = mk(-hw, hd);
      const uv = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      this.quad(p0, p1, p2, p3, uv, c, a, [shape, pr, seed, ang]);
    }
  }

  // additive FX mesh batch (pos3, colour4, uv2 = 9 floats)
  class FxBatch {
    constructor(cap = 16384) {
      this.buf = new VBuf(9, cap);
    }
    reset() {
      this.buf.reset();
    }
    vert(p, c, a, u, v) {
      const b = this.buf;
      b.ensure(9);
      const ar = b.a;
      let o = b.n;
      ar[o++] = p[0]; ar[o++] = p[1]; ar[o++] = p[2];
      ar[o++] = c[0]; ar[o++] = c[1]; ar[o++] = c[2]; ar[o++] = a;
      ar[o++] = u; ar[o++] = v;
      b.n = o;
    }
    tri(a, b, c, col, alpha, ua = [0, 0], ub = [0, 0], uc = [0, 0]) {
      this.vert(a, col, alpha, ua[0], ua[1]);
      this.vert(b, col, alpha, ub[0], ub[1]);
      this.vert(c, col, alpha, uc[0], uc[1]);
    }
    quad(a, b, c, d, col, alpha, uvs) {
      const ca = Array.isArray(alpha) ? alpha : [alpha, alpha, alpha, alpha];
      const cc = Array.isArray(col[0]) ? col : [col, col, col, col];
      const uv = uvs || [[0, 0], [1, 0], [1, 1], [0, 1]];
      this.vert(a, cc[0], ca[0], uv[0][0], uv[0][1]);
      this.vert(b, cc[1], ca[1], uv[1][0], uv[1][1]);
      this.vert(c, cc[2], ca[2], uv[2][0], uv[2][1]);
      this.vert(a, cc[0], ca[0], uv[0][0], uv[0][1]);
      this.vert(c, cc[2], ca[2], uv[2][0], uv[2][1]);
      this.vert(d, cc[3], ca[3], uv[3][0], uv[3][1]);
    }
  }

  // camera-facing ribbon along world points; widths & alphas arrays
  function fxRibbon(fx, pts, widths, col, alphas, cam, uvScale = 1) {
    if (pts.length < 2) return;
    const view = cam.pos;
    const left = [], right = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
      let t = vsub(next, prev);
      if (vlen(t) < 1e-5) t = [1, 0, 0];
      const vd = vnorm(vsub(view, p));
      let w = vcross(t, vd);
      if (vlen(w) < 1e-4) w = [0, 1, 0];
      w = vnorm(w);
      const hw = (widths[i] || 0.1) * 0.5;
      left.push([p[0] - w[0] * hw, p[1] - w[1] * hw, p[2] - w[2] * hw]);
      right.push([p[0] + w[0] * hw, p[1] + w[1] * hw, p[2] + w[2] * hw]);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const aL = left[i], aR = right[i], bL = left[i + 1], bR = right[i + 1];
      const a0 = alphas[i], a1 = alphas[i + 1];
      const v0 = (i / (pts.length - 1)) * uvScale, v1 = ((i + 1) / (pts.length - 1)) * uvScale;
      fx.vert(aL, col, a0, 0, v0);
      fx.vert(bL, col, a1, 0, v1);
      fx.vert(bR, col, a1, 1, v1);
      fx.vert(aL, col, a0, 0, v0);
      fx.vert(bR, col, a1, 1, v1);
      fx.vert(aR, col, a0, 1, v0);
    }
  }

  // additive billboarded lightning / streak ribbon with a bright core
  function fxBolt(fx, a, b, col, width, alpha, cam, jag = 0.4, seed = 1) {
    const r = prng(seed * 91 + 7);
    const n = 9;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const base = vlerp(a, b, t);
      const j = i === 0 || i === n ? 0 : 1;
      const off = [(r() - 0.5) * jag * j, (r() - 0.5) * jag * 0.7 * j, (r() - 0.5) * jag * 0.4 * j];
      pts.push([base[0] + off[0], base[1] + off[1], base[2] + off[2]]);
    }
    const ws = pts.map((_, i) => width * (0.55 + 0.45 * Math.sin((i / n) * PI)));
    fxRibbon(fx, pts, ws, col, alphasRibbon(n + 1, alpha), cam);
    // white hot core
    const ws2 = ws.map((w) => w * 0.36);
    fxRibbon(fx, pts, ws2, [1.0, 0.96, 0.9], alphasRibbon(n + 1, alpha * 1.1), cam);
  }
  function alphasRibbon(n, alpha) {
    const a = [];
    for (let i = 0; i < n; i++) a.push(alpha * (0.55 + 0.45 * Math.sin((i / (n - 1)) * PI)));
    return a;
  }

  // build world-space arc ribbon in the XY plane (facing the camera) - used for
  // slash flashes, crescents and impact arcs. Angles in radians, 0 = +X.
  function fxArc(fx, cx, cy, cz, radius, a0, a1, width, col, alpha, segs = 22, mirror = 1, innerColor = null) {
    const pts = [], ws = [], al = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const ang = lerp(a0, a1, t);
      const rr = radius * (0.86 + 0.14 * Math.sin(t * PI));
      pts.push([cx + Math.cos(ang) * rr * mirror, cy + Math.sin(ang) * rr, cz]);
      ws.push(width * (0.16 + 0.84 * Math.sin(t * PI)));
      al.push(alpha * (0.28 + 0.72 * Math.sin(t * PI)));
    }
    fxRibbon(fx, pts, ws, col, al, { pos: [cx, cy, cz + 40] });
    if (innerColor) {
      const ws2 = ws.map((w) => w * 0.38);
      fxRibbon(fx, pts, ws2, innerColor, al.map((x) => x * 1.25), { pos: [cx, cy, cz + 40] });
    }
  }

  // camera construction. Camera sits low and almost level so the horizon rests
  // around 53% of screen height and the ground line around 79%.
  const CAM_FOV = (35 * PI) / 180;
  function setupCamera(stage, d, time) {
    const [p, e] = d.units;
    const px = finite(p.x, 384), ex = finite(e.x, 560);
    const midX = ((px + ex) * 0.5 - 384) / 38;
    const gap = Math.abs(px - ex) / 38;
    const anyUlt = d.units.some((f) => f.act === 'attack' && attacks[f.attack]?.ult);
    const anyExec = d.units.some((f) => f.act === 'attack' && (f.attack === 'execute' || f.attack === 'counter'));
    const fin = stage.finisher && stage.finisher.t < 0.5;
    // GGST-like staging: close camera when the fighters are near (characters ~55-62%
    // of screen height), dolly out as the gap grows so both always stay framed.
    let dist;
    if (stage.hybrid) {
      // WIDE stadium shot: far dolly so the painted stage is the star and pixel
      // fighters are ~24-35% of screen height. No dramatic push-in — only tiny
      // 2-3% emphasis on ult/execute and a subtle hit punch. Gap only nudges the
      // dolly for very wide separations.
      // v8 wide arena: the pixel Stage supplies a 768x432 camera view (world is
      // 1152 wide, scrolled by ui.camX); the painted backdrop only pans subtly,
      // so keep a constant far dolly (no gap drift) with tiny cinematic emphasis.
      dist = 24.0;
      if (anyUlt) dist *= 0.98;
      if (anyExec) dist *= 0.985;
      if (fin) dist *= 0.985;
      if (d.phase === 'awaken') dist *= 0.99;
      if (d.phase === 'ready') dist *= 1.02;
      dist -= (stage.punch || 0) * 0.14;
      dist = clamp(dist, 21, 34);
    } else {
      dist = 12.6 + Math.max(0, gap - 2.7) * 0.6;
      if (anyUlt) dist *= 0.93;
      if (anyExec) dist *= 0.94;
      if (fin) dist *= 0.92;
      if (d.phase === 'awaken') dist *= 0.94;
      if (d.phase === 'ready') dist *= 1.03;
      dist -= (stage.punch || 0) * 0.32;
      dist = clamp(dist, 9.4, 22);
    }
    // low camera dolly keeps ground line & horizon stable
    const targetY = dist * 0.1827;
    const camY = dist * 0.162;
    // v8: track the Stage camera window (camX 0..384, world 1152 wide) instead of
    // the unit midpoint. Projected view centre = world 576 = (camX-192)/38 + 576.
    const follow = stage.hybrid
      ? ((stage.ui && typeof stage.ui.camX === 'number' ? stage.ui.camX : 192) - 192) / 38
      : midX;
    const c = stage.cam;
    const k = 1 - Math.exp(-3.4 * (stage._simDt || 0.016));
    c.dist += (dist - c.dist) * k;
    c.follow += (follow - c.follow) * k;
    c.time = time;
    // the far hybrid dolly halves screen-space shake, so compensate amplitude
    const shake = (stage.shake || 0) * (stage.hybrid ? 0.12 : 0.06);
    const shx = Math.sin(time * 91.3) * shake + Math.sin(time * 47.1) * shake * 0.5;
    const shy = Math.cos(time * 77.7) * shake * 0.75;
    const bob = Math.sin(time * 0.42) * 0.028;
    const droneX = Math.sin(time * 0.23) * 0.08;
    const D = c.dist;
    const eye = [c.follow + shx + droneX, D * 0.162 + shy + bob, D];
    const target = [c.follow + droneX * 0.5, D * 0.1827 + shy * 0.35, 0];
    const view = M4.lookAt(eye, target, [0, 1, 0]);
    const proj = M4.perspective(CAM_FOV, stage.renderW / Math.max(1, stage.renderH), 0.35, 260);
    const vp = M4.mul(proj, view);
    const invVP = M4.invert(vp);
    const cam = {
      pos: eye, target, view, proj, vp, invVP,
      right: [view[0], view[4], view[8]],
      up: [view[1], view[5], view[9]],
      forward: [-view[2], -view[6], -view[10]],
      fov: CAM_FOV, aspect: stage.renderW / Math.max(1, stage.renderH), near: 0.35, far: 260, dist: D,
      focus: Math.hypot(eye[0] - c.follow, eye[1] - 2.2, eye[2] - 0),
    };
    stage.camState = cam;
    return cam;
  }
  function projectPoint(cam, p) {
    const m = cam.vp;
    const x = p[0], y = p[1], z = p[2];
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
    const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    const iw = cw !== 0 ? 1 / cw : 0;
    return [(cx * iw) * 0.5 + 0.5, (cy * iw) * 0.5 + 0.5, cw];
  }
  function computeMoonDir(theme) {
    const D = 19.2;
    const cam = [0, D * 0.162, D], tar = [0, D * 0.1827, 0];
    const f = vnorm(vsub(tar, cam));
    const r = [1, 0, 0];
    const u = vnorm(vcross(r, f));
    const tv = Math.tan(CAM_FOV / 2);
    const nx = 2 * theme.sky.moonX, ny = 1 - 2 * theme.sky.moonY;
    return vnorm([f[0] + r[0] * nx * tv * (16 / 9) + u[0] * ny * tv, f[1] + r[1] * nx * tv * (16 / 9) + u[1] * ny * tv, f[2] + r[2] * nx * tv * (16 / 9) + u[2] * ny * tv]);
  }

  // ============================================================================
  // Fighters : procedural characters, attack choreography, cloth & sword trails
  // ============================================================================
  const HX = (h) => hexLin(h);

  function makeSpec(unit, elite, theme, isPlayer) {
    const C = {};
    let stance, scale, bladeLen, bladeW, bladeCurve, twoHand = false, trail, edge, aura, hairStyle;
    if (unit === 'ronin') {
      Object.assign(C, {
        hair: HX('#f8fbff'), hair2: HX('#b9c8ec'), hairHi: HX('#ffffff'), skin: HX('#ffd9bd'), skin2: HX('#e8a88c'),
        robe: HX('#fcf7ea'), robe2: HX('#d6d0c0'), teal: HX('#25f2dc'), teal2: HX('#0f9a98'), navy: HX('#18224e'), navy2: HX('#0a1028'),
        trim: HX('#ffd166'), boot: HX('#1c1830'), wrap: HX('#2e2a44'), eye: HX('#38f0ff'), blade: HX('#eef8ff'), grip: HX('#1d1926'),
        dark: HX('#17141f'), ink: HX('#141026'), accent: HX('#25f2dc'), glow: HX('#9afcff'),
      });
      stance = { hipY: 1.62, ff: 0.28, fb: -0.36, lean: 0.06, hsx: 0.46, hsy: 2.05, hox: 0.14, hoy: 2.02, ang: 1.03 };
      scale = 1.07; bladeLen = 1.95; bladeW = 0.18; bladeCurve = 0.11; twoHand = true;
      trail = HX('#9ffaff'); edge = HX('#c8ffff'); aura = HX('#7ff4ff'); hairStyle = 'ronin';
    } else if (unit === 'oni') {
      Object.assign(C, {
        skin: HX('#e83e28'), skin2: HX('#a01c18'), skinShade: HX('#b0201a'), armor: HX('#1a0a10'), armor2: HX('#c2202a'), armor3: HX('#a81e24'),
        gold: HX('#ffd166'), gold2: HX('#fff0a8'), mane: HX('#ef2a18'), mane2: HX('#ff7a2a'), horn: HX('#fff0cc'), horn2: HX('#d8b98a'),
        cloth: HX('#2a0c12'), boot: HX('#140a0c'), blade: HX('#f2e2c8'), grip: HX('#1a0f10'), eye: HX('#fff06a'),
        dark: HX('#180a0e'), ink: HX('#1a080c'), accent: HX('#ff8a3c'), glow: HX('#ff8a3c'), rope: HX('#ffd166'),
      });
      stance = { hipY: 1.58, ff: 0.40, fb: -0.46, lean: 0.09, hsx: 0.54, hsy: 2.02, hox: -0.1, hoy: 2.16, ang: 1.12 };
      scale = 1.21; bladeLen = 2.36; bladeW = 0.23; bladeCurve = 0.06;
      trail = HX('#ff9a4a'); edge = HX('#ffb347'); aura = HX('#ff7a3c'); hairStyle = 'oni';
    } else if (unit === 'raven') {
      Object.assign(C, {
        skin: HX('#e8d4bc'), cloak: HX('#3a2f7a'), cloak2: HX('#181238'), green: HX('#4cffc0'), green2: HX('#1a9a80'),
        mask: HX('#f6efdf'), beak: HX('#ffd166'), hat: HX('#3a2f68'), hat2: HX('#5a4c94'), trim: HX('#ffd166'),
        blade: HX('#e6f2ee'), grip: HX('#12121c'), boot: HX('#181630'), eye: HX('#58ffc0'), dark: HX('#0c0a1c'),
        accent: HX('#4cffc0'), glow: HX('#8cffd8'), feather: HX('#4a3f8a'), feather2: HX('#36c8a8'), ink: HX('#0a0818'),
      });
      stance = { hipY: 1.62, ff: 0.32, fb: -0.38, lean: 0.1, hsx: 0.46, hsy: 2.12, hox: 0.02, hoy: 2.05, ang: 0.94 };
      scale = 1.12; bladeLen = 1.85; bladeW = 0.145; bladeCurve = 0.14;
      trail = HX('#6cffc0'); edge = HX('#8affd0'); aura = HX('#6cffc0'); hairStyle = 'raven';
    } else if (unit === 'fox') {
      Object.assign(C, {
        skin: HX('#ffe2c8'), fur: HX('#ffffff'), fur2: HX('#cfe0ff'), hair: HX('#ffffff'), hair2: HX('#b8d4ff'), hairHi: HX('#ffffff'),
        robe: HX('#dceeff'), robe2: HX('#8fc4f0'), cyan: HX('#48e8ff'), cyan2: HX('#1a78c8'), orange: HX('#ff8a3c'),
        mask: HX('#ffffff'), dark: HX('#1c2858'), trim: HX('#ffd166'), blade: HX('#e8fbff'), grip: HX('#203048'), boot: HX('#1e3050'),
        eye: HX('#7cf4ff'), accent: HX('#4ae8ff'), glow: HX('#aef8ff'), armor: HX('#ffffff'), armor2: HX('#7ecbe6'), ink: HX('#0e1430'),
      });
      stance = { hipY: 1.64, ff: 0.32, fb: -0.38, lean: 0.08, hsx: 0.48, hsy: 2.06, hox: 0.06, hoy: 2.02, ang: 1.0 };
      scale = 1.15; bladeLen = 1.88; bladeW = 0.15; bladeCurve = 0.12;
      trail = HX('#a8f4ff'); edge = HX('#c8f8ff'); aura = HX('#8fe8ff'); hairStyle = 'fox';
    } else {
      Object.assign(C, {
        skin: HX('#ffe0c4'), hair: HX('#f4f0ff'), hair2: HX('#c8c0e8'), hairHi: HX('#ffffff'), robe: HX('#3a1258'), robe2: HX('#1e0a32'),
        gold: HX('#ffd166'), gold2: HX('#fff0a8'), crimson: HX('#c81e3e'), fur: HX('#f8f0e0'), mask: HX('#f4d488'), blade: HX('#ffeeb0'),
        grip: HX('#2a162c'), boot: HX('#1c0c22'), eye: HX('#fff2a8'), armor: HX('#ffd166'), armor2: HX('#8a1a4a'),
        dark: HX('#180a20'), ink: HX('#1a0a20'), accent: HX('#ffe08a'), glow: HX('#fff0a8'),
      });
      stance = { hipY: 1.68, ff: 0.34, fb: -0.40, lean: 0.06, hsx: 0.58, hsy: 2.12, hox: 0.02, hoy: 2.15, ang: 1.1 };
      scale = 1.26; bladeLen = 2.3; bladeW = 0.2; bladeCurve = 0.08;
      trail = HX('#ffe08a'); edge = HX('#fff4c0'); aura = HX('#ffd86a'); hairStyle = 'emperor';
    }
    if (elite) {
      scale *= 1.065;
      if (unit === 'oni') {
        C.skin = HX('#ff5a34'); C.armor = HX('#180a10'); C.armor2 = HX('#e02a1e'); C.armor3 = HX('#ff6a30'); C.gold = HX('#ffe08a');
        C.mane = HX('#ff4a1e'); C.mane2 = HX('#ffb04a'); C.blade = HX('#f2d8b8'); C.rope = HX('#ffe08a');
        edge = HX('#ffb347'); trail = HX('#ffb347'); aura = HX('#ffb04a'); C.accent = HX('#ffb04a'); C.glow = HX('#ffb04a');
      } else if (unit === 'raven') {
        C.cloak = HX('#3a2a86'); C.cloak2 = HX('#1a1244'); C.green = HX('#d0b0ff'); C.green2 = HX('#7a4ac8');
        C.mask = HX('#eee4ff'); C.beak = HX('#ffe08a'); C.hat = HX('#33286a'); C.hat2 = HX('#5444a0'); C.trim = HX('#ffd166');
        C.blade = HX('#efe4ff'); C.eye = HX('#e0c8ff'); C.feather = HX('#4a3a98'); C.feather2 = HX('#c8a0ff'); C.glow = HX('#d8b8ff');
        edge = HX('#d0b0ff'); trail = HX('#d0b0ff'); aura = HX('#c3a0ff'); C.accent = HX('#c3a0ff'); C.glow = HX('#d0b0ff');
      } else if (unit === 'fox') {
        C.fur = HX('#fff0e6'); C.fur2 = HX('#f0b8c8'); C.robe = HX('#3a1e52'); C.robe2 = HX('#241030');
        C.cyan = HX('#ffb04a'); C.cyan2 = HX('#a84a1e'); C.orange = HX('#ff7a3a'); C.mask = HX('#fff0e0');
        C.dark = HX('#1e1028'); C.trim = HX('#ffcf8a'); C.blade = HX('#ffe4c0'); C.eye = HX('#ffd27a');
        C.grip = HX('#2e1936'); C.armor = HX('#ffe0b4'); C.armor2 = HX('#8a4a86');
        edge = HX('#ffb15c'); trail = HX('#ffb15c'); aura = HX('#ffb15c'); C.accent = HX('#ffb15c'); C.glow = HX('#ffb15c');
      } else {
        C.robe = HX('#2a0c48'); C.robe2 = HX('#140620'); C.gold = HX('#ffe08a'); C.gold2 = HX('#fff8c8');
        C.crimson = HX('#e01e3a'); C.hair = HX('#ffffff'); C.mask = HX('#ffe4a0'); C.blade = HX('#fff4c0');
        C.eye = HX('#ffffff'); C.armor = HX('#ffe08a'); C.armor2 = HX('#6a0a3a'); C.accent = HX('#fff0b0');
        edge = HX('#fff4c0'); trail = HX('#fff0b0'); aura = HX('#fff0b0'); C.glow = HX('#fff0b0');
      }
    }
    const cloth = [];
    if (unit === 'ronin') {
      // long flowing teal scarf (two tails) + white haori coat tails + shoulder drape
      cloth.push({ at: 'neck', off: [-0.2, -0.06, 0.24], z: 0.24, len: 2.85, w0: 0.44, w1: 0.2, segs: 11, col: C.teal, tip: C.teal, emis: 0.08, grav: -4.4, phase: 0.3, trim: null });
      cloth.push({ at: 'neck', off: [-0.22, -0.1, -0.16], z: -0.16, len: 2.5, w0: 0.36, w1: 0.17, segs: 10, col: C.teal, tip: C.teal2, emis: 0.06, grav: -4.8, phase: 2.1, trim: null });
      cloth.push({ at: 'hip', off: [-0.16, 0.2, 0.26], z: 0.26, len: 1.75, w0: 0.56, w1: 0.62, segs: 8, col: C.robe, tip: C.robe2, emis: 0.01, grav: -6.6, phase: 1.2, trim: C.teal, trimW: 0.055 });
      cloth.push({ at: 'hip', off: [-0.18, 0.18, -0.24], z: -0.24, len: 1.65, w0: 0.52, w1: 0.58, segs: 8, col: C.robe, tip: C.robe2, emis: 0.01, grav: -6.8, phase: 4.0, trim: C.teal, trimW: 0.05 });
      cloth.push({ at: 'neck', off: [-0.14, -0.06, 0.28], z: 0.28, len: 1.0, w0: 0.54, w1: 0.42, segs: 6, col: C.robe, tip: C.robe2, emis: 0.01, grav: -7.4, phase: 2.8, trim: C.teal, trimW: 0.04 });
    } else if (unit === 'oni') {
      for (let i = 0; i < 3; i++) cloth.push({ at: 'head', off: [-0.26, 0.12 - i * 0.09, 0], z: (i - 1) * 0.2, len: 1.35 + i * 0.28, w0: 0.42, w1: 0.18, segs: 7, col: C.mane, tip: C.mane2, emis: 0.16, grav: -5.4, phase: 0.6 + i * 1.8, trim: null });
      cloth.push({ at: 'hip', off: [-0.24, 0.26, 0.24], z: 0.24, len: 1.85, w0: 0.34, w1: 0.16, segs: 8, col: C.crimson || C.armor3, tip: C.gold, emis: 0.04, grav: -6.6, phase: 2.4, trim: C.gold, trimW: 0.045 });
      cloth.push({ at: 'hip', off: [-0.26, 0.22, -0.22], z: -0.22, len: 1.7, w0: 0.3, w1: 0.15, segs: 8, col: C.armor2, tip: C.gold, emis: 0.04, grav: -6.8, phase: 4.2, trim: C.gold, trimW: 0.04 });
      cloth.push({ at: 'neck', off: [-0.2, -0.04, 0.3], z: 0.3, len: 1.1, w0: 0.5, w1: 0.28, segs: 6, col: C.armor3, tip: C.mane2, emis: 0.08, grav: -6.0, phase: 5.1, trim: null });
    } else if (unit === 'raven') {
      cloth.push({ at: 'neck', off: [-0.28, -0.06, 0.3], z: 0.3, len: 2.8, w0: 0.9, w1: 1.25, segs: 10, col: C.cloak, tip: C.cloak2, emis: 0.02, grav: -6.8, phase: 0.2, trim: C.green, trimW: 0.06 });
      cloth.push({ at: 'neck', off: [-0.28, -0.1, -0.26], z: -0.26, len: 2.5, w0: 0.68, w1: 0.95, segs: 9, col: C.cloak2, tip: C.cloak, emis: 0.02, grav: -7.2, phase: 2.7, trim: C.green, trimW: 0.05 });
      cloth.push({ at: 'head', off: [-0.3, 0.26, 0.22], z: 0.22, len: 1.6, w0: 0.16, w1: 0.08, segs: 7, col: C.green, tip: C.green2, emis: 0.14, grav: -5.0, phase: 1.1, trim: null });
      cloth.push({ at: 'head', off: [-0.32, 0.24, -0.2], z: -0.2, len: 1.45, w0: 0.14, w1: 0.07, segs: 7, col: C.green2, tip: C.green, emis: 0.12, grav: -5.2, phase: 3.6, trim: null });
      cloth.push({ at: 'hip', off: [-0.24, 0.2, 0.28], z: 0.28, len: 1.5, w0: 0.42, w1: 0.5, segs: 7, col: C.feather, tip: C.cloak2, emis: 0.01, grav: -6.8, phase: 4.8, trim: C.green, trimW: 0.04 });
    } else if (unit === 'fox') {
      cloth.push({ at: 'neck', off: [-0.16, -0.06, 0.2], z: 0.2, len: 2.1, w0: 0.42, w1: 0.2, segs: 9, col: C.cyan, tip: C.cyan2, emis: 0.12, grav: -4.6, phase: 0.8, trim: null });
      cloth.push({ at: 'hip', off: [-0.26, 0.22, 0.26], z: 0.26, len: 1.45, w0: 0.5, w1: 0.42, segs: 7, col: C.robe, tip: C.robe2, emis: 0.02, grav: -7.0, phase: 2.2, trim: C.cyan, trimW: 0.05 });
      cloth.push({ at: 'hip', off: [-0.28, 0.18, -0.24], z: -0.24, len: 1.35, w0: 0.46, w1: 0.36, segs: 7, col: C.robe2, tip: C.robe, emis: 0.02, grav: -7.2, phase: 4.5, trim: C.cyan, trimW: 0.045 });
      cloth.push({ at: 'neck', off: [-0.16, -0.04, 0.32], z: 0.32, len: 1.0, w0: 0.5, w1: 0.3, segs: 6, col: C.robe, tip: C.robe2, emis: 0.01, grav: -7.0, phase: 5.5, trim: C.cyan, trimW: 0.04 });
    } else {
      // emperor: huge layered cape + sashes + long sleeves
      cloth.push({ at: 'neck', off: [-0.32, -0.06, 0.0], z: 0.0, len: 3.2, w0: 1.25, w1: 1.85, segs: 11, col: C.robe, tip: C.robe2, emis: 0.05, grav: -7.2, phase: 0.4, trim: C.gold, trimW: 0.08 });
      cloth.push({ at: 'hip', off: [-0.26, 0.28, 0.26], z: 0.26, len: 2.1, w0: 0.32, w1: 0.18, segs: 8, col: C.crimson, tip: C.gold, emis: 0.1, grav: -5.8, phase: 2.0, trim: C.gold, trimW: 0.05 });
      cloth.push({ at: 'hip', off: [-0.28, 0.24, -0.24], z: -0.24, len: 1.95, w0: 0.3, w1: 0.16, segs: 8, col: C.crimson, tip: C.gold, emis: 0.1, grav: -6.0, phase: 4.1, trim: C.gold, trimW: 0.045 });
      cloth.push({ at: 'neck', off: [-0.32, -0.1, 0.36], z: 0.36, len: 2.5, w0: 0.62, w1: 0.9, segs: 9, col: C.robe2, tip: C.robe, emis: 0.04, grav: -7.0, phase: 1.5, trim: C.gold, trimW: 0.055 });
      cloth.push({ at: 'head', off: [-0.34, 0.1, -0.22], z: -0.22, len: 2.4, w0: 0.44, w1: 0.2, segs: 9, col: C.hair, tip: C.hair2, emis: 0.03, grav: -5.2, phase: 3.2, trim: null });
    }
    return {
      unit, elite, player: !!isPlayer, scale, stance, twoHand, bladeLen, bladeW, bladeCurve, trail, edge, aura, hairStyle,
      c: C, cloth, theme, swordName: unit,
    };
  }

  function ik2(a, target, l1, l2, pole) {
    let dx = target[0] - a[0], dy = target[1] - a[1];
    let d = Math.hypot(dx, dy);
    const maxD = l1 + l2 - 0.004;
    if (d > maxD) {
      const s = maxD / (d || 1);
      dx *= s; dy *= s; d = maxD;
    }
    if (d < 0.02) {
      dx = 0.02; dy = 0; d = 0.02;
    }
    const base = Math.atan2(dy, dx);
    const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const A = Math.acos(ca);
    const ang = base + pole * A;
    const knee = [a[0] + Math.cos(ang) * l1, a[1] + Math.sin(ang) * l1, a[2] + (target[2] - a[2]) * 0.4];
    return { knee, end: [a[0] + dx, a[1] + dy, target[2]] };
  }

  function mixPose(a, b, t) {
    const o = {};
    for (const k of ['hipX', 'hipY', 'lean', 'head', 'footFx', 'footFy', 'footBx', 'footBy', 'handSx', 'handSy', 'handOx', 'handOy', 'ang', 'yaw']) o[k] = lerp(a[k], b[k], t);
    o.grip = t < 0.5 ? a.grip : b.grip;
    return o;
  }

  function atk(w, l) {
    w = Object.assign({ hx: 0.1, hy: 2.72, ang: 2.35, lean: -0.06, hip: 1.56, hipx: -0.05, yaw: -0.28, ff: -0.05, fb: -0.08, ox: 0.28, oy: 2.3 }, w);
    l = Object.assign({ hx: 0.94, hy: 2.08, ang: 0.12, lean: 0.38, hip: 1.46, hipx: 0.12, yaw: 0.3, ff: 0.3, fb: 0.12, ox: -0.08, oy: 2.08 }, l);
    return { w, l };
  }
  const ATK = {
    cut: atk({ hx: 0.16, hy: 2.6, ang: 2.28 }, { hx: 0.95, hy: 2.06, ang: 0.12 }),
    thrust: atk({ hx: -0.18, hy: 2.35, ang: 0.18, lean: 0.14, hip: 1.52, hipx: -0.12, yaw: -0.4, ox: 0.22, oy: 2.28 }, { hx: 1.16, hy: 2.25, ang: 0.0, lean: 0.52, hip: 1.42, hipx: 0.26, yaw: 0.28, ff: 0.52, fb: 0.3, ox: -0.14, oy: 2.04 }),
    chop: atk({ hx: 0.0, hy: 2.96, ang: 2.66, hip: 1.58 }, { hx: 1.0, hy: 1.68, ang: -0.5, lean: 0.44, hip: 1.4, hipx: 0.16, ff: 0.38, fb: 0.14, yaw: 0.34 }),
    rise: atk({ hx: 0.72, hy: 1.42, ang: -0.9, lean: 0.34, hip: 1.34, hipx: 0.04, yaw: -0.25, ff: 0.16, fb: -0.18, ox: 0.34, oy: 2.1 }, { hx: 0.52, hy: 3.06, ang: 1.58, lean: -0.14, hip: 1.72, hipx: 0.1, yaw: 0.22, ff: 0.34, fb: 0.06, ox: 0.05, oy: 2.45 }),
    cleave: atk({ hx: -0.18, hy: 2.38, ang: 2.92, yaw: -0.52, hip: 1.58 }, { hx: 1.02, hy: 2.18, ang: 0.02, lean: 0.42, hip: 1.44, hipx: 0.14, ff: 0.4, fb: 0.14, yaw: 0.56 }),
    dive: atk({ hx: 0.12, hy: 2.98, ang: 2.72, lean: 0.04, hip: 1.6, yaw: -0.16 }, { hx: 0.98, hy: 1.5, ang: -0.55, lean: 0.42, hip: 1.42, hipx: 0.14, ff: 0.32, fb: 0.12, yaw: 0.26 }),
    lunge: atk({ hx: -0.26, hy: 2.3, ang: 0.25, lean: 0.16, hip: 1.48, hipx: -0.14, yaw: -0.46, ox: 0.2, oy: 2.28 }, { hx: 1.32, hy: 2.22, ang: 0.0, lean: 0.58, hip: 1.38, hipx: 0.28, ff: 0.64, fb: 0.32, yaw: 0.36, ox: -0.16, oy: 2.0 }),
    execute: atk({ hx: -0.36, hy: 2.46, ang: 0.32, lean: 0.16, hip: 1.42, hipx: -0.16, yaw: -0.52, ox: 0.18, oy: 2.32 }, { hx: 1.34, hy: 2.08, ang: -0.06, lean: 0.6, hip: 1.32, hipx: 0.3, ff: 0.72, fb: 0.36, yaw: 0.4, ox: -0.18, oy: 1.98 }),
    counter: atk({ hx: -0.24, hy: 2.38, ang: 0.22, lean: 0.12, hip: 1.5, hipx: -0.12, yaw: -0.5, ox: 0.22, oy: 2.3 }, { hx: 1.3, hy: 2.18, ang: -0.02, lean: 0.56, hip: 1.36, hipx: 0.28, ff: 0.64, fb: 0.34, yaw: 0.4, ox: -0.16, oy: 2.0 }),
    charge: atk({ hx: -0.26, hy: 2.24, ang: 2.86, yaw: -0.55, hip: 1.54, lean: 0.0, ox: 0.32, oy: 2.26 }, { hx: 1.02, hy: 1.86, ang: 0.04, lean: 0.46, hip: 1.42, hipx: 0.16, ff: 0.42, fb: 0.16, yaw: 0.55, ox: -0.12, oy: 2.04 }),
    chargeMax: atk({ hx: -0.34, hy: 2.28, ang: 2.92, yaw: -0.65, hip: 1.52, lean: -0.02, ox: 0.36, oy: 2.28 }, { hx: 1.06, hy: 1.9, ang: 0.0, lean: 0.5, hip: 1.4, hipx: 0.18, ff: 0.52, fb: 0.2, yaw: 0.65, ox: -0.16, oy: 2.0 }),
    moon: atk({ hx: -0.32, hy: 1.72, ang: 2.66, lean: 0.22, hip: 1.32, hipx: -0.16, yaw: -0.7, ff: -0.08, fb: -0.16, ox: 0.36, oy: 2.1 }, { hx: 1.3, hy: 2.12, ang: 0.04, lean: 0.56, hip: 1.36, hipx: 0.3, ff: 0.72, fb: 0.34, yaw: 0.7, ox: -0.2, oy: 1.96 }),
    sweep: atk({ hx: -0.04, hy: 1.86, ang: 3.02, lean: 0.14, hip: 1.4, yaw: -0.56, hipx: -0.06, ff: -0.04, fb: -0.12, ox: 0.3, oy: 2.1 }, { hx: 0.98, hy: 1.78, ang: -0.08, lean: 0.38, hip: 1.36, hipx: 0.14, ff: 0.36, fb: 0.14, yaw: 0.56, ox: -0.08, oy: 1.94 }),
    stab: atk({ hx: -0.2, hy: 2.34, ang: 0.2, lean: 0.12, hip: 1.52, hipx: -0.12, yaw: -0.4, ox: 0.22, oy: 2.26 }, { hx: 1.22, hy: 2.2, ang: 0.0, lean: 0.48, hip: 1.43, hipx: 0.24, ff: 0.5, fb: 0.28, yaw: 0.3, ox: -0.12, oy: 2.04 }),
    riposte: atk({ hx: -0.24, hy: 2.45, ang: 0.28, lean: 0.12, hip: 1.48, hipx: -0.14, yaw: -0.55, ox: 0.2, oy: 2.3 }, { hx: 1.28, hy: 2.14, ang: -0.02, lean: 0.56, hip: 1.36, hipx: 0.28, ff: 0.62, fb: 0.32, yaw: 0.42, ox: -0.16, oy: 2.0 }),
    heavy: atk({ hx: 0.0, hy: 3.0, ang: 2.68, hip: 1.58, yaw: -0.42, ox: 0.24, oy: 2.34 }, { hx: 1.0, hy: 1.54, ang: -0.62, lean: 0.48, hip: 1.38, hipx: 0.18, ff: 0.46, fb: 0.18, yaw: 0.44, ox: -0.12, oy: 2.0 }),
    breaker: atk({ hx: 0.0, hy: 2.9, ang: 2.62, hip: 1.55, yaw: -0.45, ox: 0.26, oy: 2.32 }, { hx: 1.0, hy: 1.68, ang: -0.48, lean: 0.44, hip: 1.4, hipx: 0.16, ff: 0.4, fb: 0.16, yaw: 0.46, ox: -0.1, oy: 2.02 }),
    grab: atk({ hx: 0.0, hy: 2.2, ang: 2.0, lean: 0.14, hip: 1.46, yaw: -0.22, ff: -0.04, fb: -0.08, ox: 0.65, oy: 2.35 }, { hx: -0.05, hy: 2.05, ang: 2.05, lean: 0.44, hip: 1.4, hipx: 0.16, yaw: 0.24, ff: 0.4, fb: 0.18, ox: 1.18, oy: 2.22 }),
    blink: atk({ hx: -0.36, hy: 1.9, ang: 0.5, lean: 0.34, hip: 1.38, hipx: -0.16, yaw: -0.52, ff: 0.04, fb: -0.16, ox: 0.24, oy: 2.16 }, { hx: 1.34, hy: 2.12, ang: -0.02, lean: 0.56, hip: 1.34, hipx: 0.3, ff: 0.66, fb: 0.34, yaw: 0.45, ox: -0.18, oy: 1.98 }),
    inferno: atk({ hx: -0.16, hy: 3.04, ang: 2.86, yaw: -0.55, hip: 1.52, hipx: -0.08, ox: 0.32, oy: 2.36 }, { hx: 1.06, hy: 1.86, ang: -0.28, lean: 0.54, hip: 1.38, hipx: 0.2, ff: 0.62, fb: 0.24, yaw: 0.68, ox: -0.16, oy: 1.98 }),
    tempest: atk({ hx: -0.34, hy: 2.42, ang: 2.94, yaw: -0.7, hip: 1.48, hipx: -0.08, ox: 0.3, oy: 2.3 }, { hx: 1.02, hy: 2.1, ang: 0.14, lean: 0.5, hip: 1.4, hipx: 0.2, ff: 0.58, fb: 0.22, yaw: 0.95, ox: -0.14, oy: 2.0 }),
    glacier: atk({ hx: 0.04, hy: 2.64, ang: 2.48, yaw: -0.5, hip: 1.52, hipx: -0.08, ox: 0.28, oy: 2.32 }, { hx: 1.02, hy: 2.0, ang: 0.0, lean: 0.46, hip: 1.42, hipx: 0.18, ff: 0.5, fb: 0.2, yaw: 0.58, ox: -0.12, oy: 2.02 }),
    judgment: atk({ hx: 0.0, hy: 3.06, ang: 2.74, yaw: -0.6, hip: 1.5, hipx: -0.1, ox: 0.3, oy: 2.4 }, { hx: 1.16, hy: 1.94, ang: -0.16, lean: 0.58, hip: 1.34, hipx: 0.22, ff: 0.66, fb: 0.26, yaw: 0.68, ox: -0.16, oy: 1.98 }),
  };

  function basePose(spec, f, time, air) {
    const st = spec.stance;
    const br = Math.sin(time * 1.9 + f.id * 1.7);
    const p = {
      hipX: 0, hipY: st.hipY + br * 0.018, lean: st.lean + br * 0.012, head: 0,
      footFx: st.ff, footFy: 0.12, footBx: st.fb, footBy: 0.12,
      handSx: st.hsx, handSy: st.hsy + br * 0.02, handOx: st.hox, handOy: st.hoy + br * 0.02,
      ang: st.ang + Math.sin(time * 1.3 + f.id) * 0.035, yaw: 0, grip: spec.twoHand ? 1 : 0,
    };
    if (air) {
      p.hipY = st.hipY + 0.1;
      p.lean = 0.12;
      p.footFx = 0.34; p.footFy = 0.42; p.footBx = -0.26; p.footBy = 0.3;
      p.handSx = 0.4; p.handSy = 2.36; p.ang = 1.12; p.handOx = 0.06; p.handOy = 2.24;
    }
    return p;
  }

  function poseFromAtk(cfg, base, spec, key) {
    return {
      hipX: cfg.hipx, hipY: cfg.hip, lean: cfg.lean, head: 0,
      footFx: base.footFx + cfg.ff, footFy: 0.12, footBx: base.footBx + cfg.fb, footBy: 0.12,
      handSx: cfg.hx, handSy: cfg.hy, handOx: cfg.ox, handOy: cfg.oy,
      ang: cfg.ang, yaw: cfg.yaw, grip: spec.twoHand && key !== 'grab' ? 1 : 0,
    };
  }

  function computePose(spec, f, time, stage) {
    const air = f.y > 0.14;
    const base = basePose(spec, f, time, air);
    let p;
    const act = f.act;
    if (act === 'attack' && f.attack && attacks[f.attack]) {
      const a = attacks[f.attack];
      const key = f.attack;
      const cfg = ATK[key] || ATK.cut;
      const wind = poseFromAtk(cfg.w, base, spec, key);
      const live = poseFromAtk(cfg.l, base, spec, key);
      if (key === 'dive' && air) {
        // plunge with the blade overhead, then cut down as the feet touch the deck
        p = poseFromAtk(ATK.dive.w, base, spec, key);
        p.hipY = 1.66; p.lean = 0.1; p.footFy = 0.46; p.footBy = 0.34; p.footFx = 0.34; p.footBx = -0.24;
        p.hx = 0.12; p.handSx = 0.12; p.handSy = 2.98; p.ang = 2.72;
        p.grip = 1;
      } else if (f.age < a.wind) {
        // anticipation: coil in, then hold with a tiny tension tremor before the snap
        const tw = f.age / Math.max(0.02, a.wind);
        const k = smooth(0, 0.78, tw);
        p = mixPose(base, wind, k);
        const tension = smooth(0.7, 1, tw);
        p.handSy += Math.sin(time * 52) * 0.012 * tension;
        p.lean += Math.sin(time * 44) * 0.01 * tension;
      } else if (f.age < a.wind + a.live) {
        // snap: whip past the strike pose (overshoot) then settle into the follow-through
        const t = (f.age - a.wind) / Math.max(0.02, a.live);
        const ov = {};
        for (const kk of ['hipX', 'hipY', 'lean', 'head', 'footFx', 'footFy', 'footBx', 'footBy', 'handSx', 'handSy', 'handOx', 'handOy', 'ang', 'yaw']) ov[kk] = live[kk] + (live[kk] - wind[kk]) * 0.24;
        if (t < 0.42) p = mixPose(wind, ov, easeOut(t / 0.42));
        else p = mixPose(ov, live, smooth(0, 1, (t - 0.42) / 0.58));
      } else {
        // follow-through: drift further, then recover to the stance with a settle bounce
        const rec = clamp((f.age - a.wind - a.live) / Math.max(0.02, a.end - a.wind - a.live), 0, 1);
        const ov = {};
        for (const kk of ['hipX', 'hipY', 'lean', 'head', 'footFx', 'footFy', 'footBx', 'footBy', 'handSx', 'handSy', 'handOx', 'handOy', 'ang', 'yaw']) ov[kk] = live[kk] + (live[kk] - wind[kk]) * 0.3;
        if (rec < 0.16) p = mixPose(live, ov, smooth(0, 1, rec / 0.16));
        else {
          const u = (rec - 0.16) / 0.84;
          p = mixPose(ov, base, smooth(0, 1, u));
          const b = Math.sin(u * Math.PI * 2) * (1 - u) * 0.035;
          p.lean += b;
          p.hipY -= Math.abs(b) * 0.5;
        }
      }
      p.grip = spec.twoHand && key !== 'grab' ? 1 : 0;
    } else if (act === 'run' && !air) {
      const ph = f.walk * 10.5 + f.id * 1.4 + 0.3;
      const sn = Math.sin(ph), cs = Math.cos(ph);
      p = Object.assign({}, base, {
        hipY: spec.stance.hipY - 0.07 + Math.abs(sn) * 0.035, hipX: 0.05, lean: 0.28 + sn * 0.03,
        footFx: 0.28 + sn * 0.34, footFy: 0.12 + Math.max(0, sn) * 0.25,
        footBx: -0.32 - sn * 0.34, footBy: 0.12 + Math.max(0, -sn) * 0.25,
        handSx: 0.44 + sn * 0.1, handSy: 2.04 + Math.abs(cs) * 0.05, ang: 1.02 + sn * 0.1,
        handOx: 0.04 - sn * 0.26, handOy: 1.96 + sn * 0.08, grip: spec.twoHand ? 1 : 0,
      });
    } else if (act === 'dash') {
      const back = f.step && f.face && f.step !== f.face;
      if (back) {
        p = Object.assign({}, base, {
          hipY: 1.46, lean: -0.28, hipX: -0.12, footFx: 0.42, footFy: 0.12, footBx: -0.18, footBy: 0.12,
          handSx: 0.4, handSy: 2.1, ang: 1.2, handOx: 0.1, handOy: 2.15, yaw: -0.2, grip: spec.twoHand ? 1 : 0,
        });
      } else {
        p = Object.assign({}, base, {
          hipY: 1.34, lean: 0.68, hipX: 0.16, footFx: 0.84, footFy: 0.12, footBx: -0.6, footBy: 0.17,
          handSx: 0.56, handSy: 1.9, ang: 0.04, handOx: -0.18, handOy: 2.0, yaw: 0.26, grip: spec.twoHand ? 1 : 0,
        });
      }
    } else if (act === 'block') {
      const guard = f.guardWindow > 0 ? 1 : 0;
      p = Object.assign({}, base, {
        hipY: 1.32, lean: 0.2, hipX: 0.02, footFx: 0.44, footFy: 0.12, footBx: -0.44, footBy: 0.12,
        handSx: 0.52 + guard * 0.03, handSy: 2.2, ang: 1.36, handOx: 0.68, handOy: 2.12,
        head: 0.02, yaw: 0.05, grip: spec.twoHand ? 1 : 0,
      });
    } else if (act === 'recoil') {
      const k = 1 - Math.exp(-f.age * 16);
      const wob = Math.sin(f.age * 36) * Math.exp(-f.age * 8);
      p = Object.assign({}, base, {
        hipY: 1.52, lean: -0.46 * k + wob * 0.12, hipX: -0.2 * k, head: -0.06 * k + wob * 0.08,
        footFx: 0.16, footFy: 0.12, footBx: -0.48, footBy: 0.12,
        handSx: 0.02, handSy: 2.58, ang: 1.54, handOx: -0.08, handOy: 2.4, yaw: -0.2 * k + wob * 0.1, grip: spec.twoHand ? 1 : 0,
      });
    } else if (act === 'hurt') {
      // heavy recoil: snap back with a settle wobble (reads as a real impact)
      const k = clamp(f.age / 0.075, 0, 1);
      const wob = Math.sin(f.age * 42) * Math.exp(-f.age * 10);
      const hv = f.staggered > 0 || f.glow > 0.35 ? 1.25 : 1.0;
      p = Object.assign({}, base, {
        hipY: 1.54 - 0.12 * k * hv, lean: (-0.52 * k + wob * 0.16) * hv, hipX: -0.24 * k * hv, head: -0.09 * k + wob * 0.1,
        footFx: 0.08, footFy: 0.12, footBx: -0.4, footBy: 0.12,
        handSx: 0.02, handSy: 2.48, ang: 1.44, handOx: -0.18, handOy: 2.32, yaw: (-0.2 * k + wob * 0.16) * hv, grip: 0,
      });
    } else if (act === 'stun') {
      const heavy = f.staggered > 0;
      const wob = Math.sin(f.age * (heavy ? 11 : 17)) * (heavy ? 0.07 : 0.045);
      if (heavy) {
        p = Object.assign({}, base, {
          hipY: 1.14, lean: 0.42 + wob, hipX: wob * 0.4, head: 0.08,
          footFx: 0.42, footFy: 0.12, footBx: -0.42, footBy: 0.12,
          handSx: 0.36 + wob * 0.6, handSy: 1.46, ang: 0.28, handOx: 0.16, handOy: 1.72, yaw: wob * 0.5, grip: 0,
        });
      } else {
        p = Object.assign({}, base, {
          hipY: 1.44, lean: 0.24 + wob, hipX: wob * 0.4, head: 0.06,
          footFx: 0.34, footFy: 0.12, footBx: -0.4, footBy: 0.12,
          handSx: 0.3 + wob, handSy: 2.0, ang: 1.14, handOx: 0.08, handOy: 2.0, yaw: wob * 0.6, grip: spec.twoHand ? 0 : 0,
        });
      }
    } else if (act === 'down') {
      const k = smooth(0, 0.34, f.age);
      const down = {
        hipY: 0.42, hipX: -0.06, lean: 1.3, head: 0.06,
        footFx: 0.98, footFy: 0.12, footBx: 0.54, footBy: 0.12,
        handSx: 0.86, handSy: 0.24, ang: -0.36, handOx: 1.2, handOy: 0.3, yaw: 0.16, grip: 0,
      };
      p = mixPose(air ? base : base, down, k);
      p.grip = 0;
    } else if (act === 'charge') {
      const c = clamp(f.charge || 0, 0, 1);
      const shake = c > 0.88 ? Math.sin(time * 66) * 0.035 : 0;
      p = Object.assign({}, base, {
        hipY: 1.52 - 0.36 * c, hipX: -0.1 * c + shake, lean: 0.22 + 0.08 * c,
        footFx: 0.44 + 0.06 * c, footFy: 0.12, footBx: -0.44 - 0.08 * c, footBy: 0.12,
        handSx: -0.24 - 0.14 * c, handSy: 1.72 + 0.46 * c, ang: 2.24 + 0.42 * c,
        handOx: 0.54 + 0.08 * c, handOy: 1.92, yaw: -0.2 * c, grip: spec.twoHand ? 1 : 0,
      });
    } else if (act === 'cast') {
      const dur = f.duration || 0.9;
      const end = f.age > dur - 0.44;
      if (end) {
        p = Object.assign({}, base, {
          hipY: 1.42, lean: 0.34, hipX: 0.08, footFx: 0.38, footFy: 0.12, footBx: -0.38, footBy: 0.12,
          handSx: 0.82, handSy: 1.94, ang: 0.14, handOx: 0.16, handOy: 2.1, yaw: 0.2, grip: 0,
        });
      } else {
        const sway = Math.sin(f.age * 5.2);
        p = Object.assign({}, base, {
          hipY: 1.66, lean: -0.06 + sway * 0.02, footFx: 0.34, footFy: 0.12, footBx: -0.4, footBy: 0.12,
          handSx: 0.32, handSy: 2.78 + sway * 0.08, ang: 1.46, handOx: 0.58, handOy: 2.56 + sway * 0.06, yaw: 0.1, grip: 0,
        });
      }
    } else if (act === 'perceive') {
      const k = smooth(0, 0.28, f.age);
      p = Object.assign({}, base, {
        hipY: 1.4 + 0.1 * k, lean: 0.26, hipX: 0.08, footFx: 0.5, footFy: 0.12, footBx: -0.42, footBy: 0.12,
        handSx: 0.62, handSy: 1.56, ang: 0.36, handOx: 0.88, handOy: 2.02, yaw: -0.16, grip: 0,
      });
    } else if (air) {
      p = base;
    } else {
      p = base;
    }
    if (air && act !== 'down' && act !== 'attack' && act !== 'cast') {
      const airP = basePose(spec, f, time, true);
      p = mixPose(p, airP, 0.75);
    }
    return p;
  }

  function smoothPose(prev, target, dt, act) {
    if (!prev) return Object.assign({}, target);
    let rate = 16;
    if (act === 'attack') rate = 56;
    else if (act === 'dash') rate = 40;
    else if (act === 'hurt') rate = 40;
    else if (act === 'down') rate = 9;
    else if (act === 'block' || act === 'recoil') rate = 24;
    else if (act === 'run') rate = 21;
    else if (act === 'stun') rate = 20;
    else if (act === 'charge') rate = 26;
    const k = 1 - Math.exp(-rate * Math.min(0.05, dt || 0.016));
    const o = {};
    for (const key of ['hipX', 'hipY', 'lean', 'head', 'footFx', 'footFy', 'footBx', 'footBy', 'handSx', 'handSy', 'handOx', 'handOy', 'ang', 'yaw']) o[key] = lerp(prev[key], target[key], k);
    o.grip = target.grip;
    return o;
  }

  // ---- cloth simulation --------------------------------------------------------
  function initCloth(fi, spec) {
    fi.cloth = spec.cloth.map((def, idx) => {
      const n = def.segs + 1;
      const sc = spec.scale;
      return {
        def, n, idx, phase: def.phase || idx * 1.7, len: def.len * sc, segLen: (def.len * sc) / def.segs,
        w0: def.w0 * sc, w1: def.w1 * sc, pts: null, prev: null, inited: false,
        c0: def.col, c1: def.tip || def.col, trim: def.trim || null, trimW: (def.trimW || 0.045) * sc, emis: def.emis || 0.02,
      };
    });
  }
  function stepClothFrame(stage, fi, f, root, sk, time, dt) {
    const spec = fi.spec;
    const sc = spec.scale;
    const face = f.face >= 0 ? 1 : -1;
    const d = Math.min(0.034, Math.max(0.008, dt || 0.016));
    const air = f.y > 0.14;
    for (const ch of fi.cloth) {
      const def = ch.def;
      let node;
      if (def.at === 'neck') node = [sk.neck[0], sk.neck[1] - 0.04, 0];
      else if (def.at === 'head') node = [sk.headC[0], sk.headC[1] + 0.05, 0];
      else node = [sk.hip[0], sk.hip[1] + 0.14, 0];
      const anchorLocal = [node[0] + def.off[0], node[1] + def.off[1], def.z];
      const anchor = M4.point(root, anchorLocal);
      if (!ch.inited) {
        ch.pts = [];
        ch.prev = [];
        for (let i = 0; i < ch.n; i++) {
          const t = i / (ch.n - 1);
          const p = [anchor[0] - face * ch.len * t * 0.62, anchor[1] - ch.len * t * 0.38 + 0.06 * Math.sin(i * 0.8 + ch.phase), anchor[2] + 0.16 * Math.sin(t * 2.2 + ch.phase)];
          ch.pts.push(p);
          ch.prev.push(p.slice());
        }
        ch.inited = true;
      }
      ch.pts[0] = anchor;
      ch.prev[0] = anchor;
      const trail = (f.act === 'run' ? 2.1 : 0) + (f.act === 'dash' ? 5.6 : 0) + (f.act === 'attack' ? 1.6 : 0) + (air ? 0.8 : 0);
      const gust = 1 + 0.35 * Math.sin(time * 0.7 + ch.phase);
      const ax = -face * trail + (2.4 * gust) * Math.sin(time * 1.08 + ch.phase * 1.7) - 0.6;
      const ay = ch.def.grav + 0.7 * Math.sin(time * 1.35 + ch.phase);
      const az = 2.2 * gust * Math.cos(time * 0.92 + ch.phase * 1.3);
      for (let i = 1; i < ch.n; i++) {
        const p = ch.pts[i], pv = ch.prev[i];
        let vx = (p[0] - pv[0]) * 0.965, vy = (p[1] - pv[1]) * 0.965, vz = (p[2] - pv[2]) * 0.965;
        ch.prev[i] = [p[0], p[1], p[2]];
        p[0] += vx + ax * d * d;
        p[1] += vy + ay * d * d;
        p[2] += vz + az * d * d;
      }
      for (let it = 0; it < 3; it++) {
        for (let i = 1; i < ch.n; i++) {
          const a = ch.pts[i - 1], b = ch.pts[i];
          let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
          const l = Math.hypot(dx, dy, dz) || 1e-5;
          const k = ch.segLen / l;
          b[0] = a[0] + dx * k;
          b[1] = a[1] + dy * k;
          b[2] = a[2] + dz * k;
        }
        for (let i = 1; i < ch.n; i++) {
          const b = ch.pts[i];
          if (b[1] < 0.055) b[1] = 0.055 + (b[1] - 0.055) * 0.2;
          if (b[0] < -17) b[0] = -17;
          if (b[0] > 17) b[0] = 17;
          if (b[2] < -14) b[2] = -14;
          if (b[2] > 9) b[2] = 9;
        }
      }
    }
  }

  function addClothGeometry(stage, fi, mb, time) {
    for (const ch of fi.cloth) {
      const pts = ch.pts;
      if (!pts) continue;
      const n = pts.length;
      const L = [], R = [], N = [], Wd = [];
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
        let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
        const tl = Math.hypot(tx, ty, tz) || 1e-5;
        tx /= tl; ty /= tl; tz /= tl;
        // primary width axis: tangent x Z
        let wx = ty * 1 - tz * 0, wy = tz * 0 - tx * 1, wz = tx * 0 - ty * 0;
        // cross(tangent, [0,0,1]) = (ty, -tx, 0)
        wx = ty; wy = -tx; wz = 0;
        let wl = Math.hypot(wx, wy, wz);
        if (wl < 0.05) { wx = 0; wy = 1; wz = 0; wl = 1; }
        wx /= wl; wy /= wl; wz /= wl;
        // normal (tangent x width)
        let nx = ty * wz - tz * wy, ny = tz * wx - tx * wz, nz = tx * wy - ty * wx;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const tw = 0.3 * Math.sin(time * 1.9 + i * 0.55 + ch.phase);
        const ctw = Math.cos(tw), stw = Math.sin(tw);
        // twist width around tangent using normal
        const w2x = wx * ctw + nx * stw, w2y = wy * ctw + ny * stw, w2z = wz * ctw + nz * stw;
        const t = i / (n - 1);
        const hw = lerp(ch.w0, ch.w1, t) * 0.5;
        Wd.push([w2x, w2y, w2z, hw]);
        L.push([p[0] - w2x * hw, p[1] - w2y * hw, p[2] - w2z * hw]);
        R.push([p[0] + w2x * hw, p[1] + w2y * hw, p[2] + w2z * hw]);
        N.push([nx, ny, nz]);
      }
      const tri = (a, b, c, na, nb, nc, ca, cb, cc, rough, metal, emis) => {
        mb.push(a[0], a[1], a[2], na[0], na[1], na[2], ca, rough, metal, emis);
        mb.push(b[0], b[1], b[2], nb[0], nb[1], nb[2], cb, rough, metal, emis);
        mb.push(c[0], c[1], c[2], nc[0], nc[1], nc[2], cc, rough, metal, emis);
      };
      // optional trim underlay: a slightly wider strip in trim colour
      if (ch.trim) {
        const LL = [], RR = [];
        for (let i = 0; i < n; i++) {
          const [wx, wy, wz, hw] = Wd[i];
          const h2 = hw + ch.trimW;
          const p = pts[i];
          LL.push([p[0] - wx * h2, p[1] - wy * h2, p[2] - wz * h2 - 0.012]);
          RR.push([p[0] + wx * h2, p[1] + wy * h2, p[2] + wz * h2 - 0.012]);
        }
        const cT = ch.trim;
        for (let i = 0; i < n - 1; i++) {
          tri(LL[i], RR[i], RR[i + 1], N[i], N[i], N[i + 1], cT, cT, cT, 0.55, 0.35, 0.1 + ch.emis);
          tri(LL[i], RR[i + 1], LL[i + 1], N[i], N[i + 1], N[i + 1], cT, cT, cT, 0.55, 0.35, 0.1 + ch.emis);
        }
      }
      for (let i = 0; i < n - 1; i++) {
        const t0 = i / (n - 1), t1 = (i + 1) / (n - 1);
        const c0 = colMix(ch.c0, ch.c1, t0 * t0), c1 = colMix(ch.c0, ch.c1, t1 * t1);
        tri(L[i], R[i], R[i + 1], N[i], N[i], N[i + 1], c0, c0, c1, 0.8, 0.02, ch.emis);
        tri(L[i], R[i + 1], L[i + 1], N[i], N[i + 1], N[i + 1], c0, c1, c1, 0.8, 0.02, ch.emis);
      }
    }
  }

  // ---- katana ------------------------------------------------------------------
  function addKatana(stage, f, fi, mb, root, hand, ang, glow, edgeCol, trailCol) {
    const spec = fi.spec;
    const L = spec.bladeLen;
    const w0 = spec.bladeW;
    const curve = spec.bladeCurve;
    const C = spec.c;
    const swordM = M4.mul(M4.trans(hand[0], hand[1], hand[2]), M4.rotZ(ang - PI / 2));
    const SM = M4.mul(root, swordM);
    const add = (tpl, M, c, ro = 0.6, me = 0.2, em = 0) => mb.add(tpl, M4.mul(SM, M), c, ro, me, em);
    // grip & fittings
    add(T().cyl, M4.trs(0, -0.16, 0, 0, 0, 0, 0.05, 0.48, 0.05), C.grip, 0.62, 0.12);
    for (let i = 0; i < 4; i++) add(T().torus, M4.trs(0, -0.33 + i * 0.11, 0, 0, 0, 0, 0.052, 0.6, 0.052), i % 2 ? C.trim || C.gold || C.cyan : C.grip, 0.55, 0.35);
    add(T().sphere, M4.trs(0, -0.44, 0, 0, 0, 0, 0.078, 0.08, 0.078), C.trim || C.gold || C.cyan, 0.28, 0.88, 0.15);
    // guard (tsuba)
    add(T().cyl, M4.trs(0, 0.15, 0, 0, 0, 0, 0.185, 0.055, 0.17), C.trim || C.gold || C.cyan, 0.24, 0.92, 0.25);
    add(T().torus, M4.trs(0, 0.15, 0, 0, 0, 0, 0.16, 0.5, 0.16), C.grip, 0.5, 0.4);
    // blade ribbon samples
    const SEG = 7;
    const y0 = 0.21;
    const rows = [];
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      const y = y0 + L * t;
      const xc = -curve * t * t;
      const w = w0 * (1 - 0.82 * Math.pow(t, 1.7)) + 0.006 * (1 - t);
      rows.push({ xc, y, w, t });
    }
    const P = (x, y, z) => [x, y, z];
    const addW = (M, c, ro, me, em) => mb.add(T().box, M, c, ro, me, em);
    // blade material: faceted wedge pushed through world transform
    const tri = (pts, c, ro, me, em, side) => {
      const wp = pts.map((p) => M4.point(SM, p));
      let n = vnorm(vcross(vsub(wp[1], wp[0]), vsub(wp[2], wp[0])));
      if (n[2] * side < 0) n = vmul(n, -1);
      for (const q of wp) mb.push(q[0], q[1], q[2], n[0], n[1], n[2], c, ro, me, em);
    };
    const thick = 0.036 * (spec.scale > 1.12 ? 1.25 : 1.0);
    for (let i = 0; i < SEG; i++) {
      const a = rows[i], b = rows[i + 1];
      const aL = [a.xc - a.w * 0.5, a.y, 0], aR = [a.xc + a.w * 0.5, a.y, 0], aF = [a.xc, a.y, thick];
      const bL = [b.xc - b.w * 0.5, b.y, 0], bR = [b.xc + b.w * 0.5, b.y, 0], bF = [b.xc, b.y, thick];
      // front (camera side)
      tri([aL, aF, bF], C.blade, 0.17, 0.96, 0.18 + glow * 0.02, 1);
      tri([aL, bF, bL], C.blade, 0.17, 0.96, 0.18 + glow * 0.02, 1);
      tri([aF, aR, bR], C.blade, 0.15, 0.96, 0.18 + glow * 0.02, 1);
      tri([aF, bR, bF], C.blade, 0.15, 0.96, 0.18 + glow * 0.02, 1);
      // back
      const aB = [a.xc, a.y, -thick], bB = [b.xc, b.y, -thick];
      tri([aL, bL, bB], colMul(C.blade, 0.85), 0.22, 0.95, 0.08, -1);
      tri([aL, bB, aB], colMul(C.blade, 0.85), 0.22, 0.95, 0.08, -1);
      tri([aR, bR, bB], colMul(C.blade, 0.85), 0.22, 0.95, 0.08, -1);
      tri([aR, bB, aB], colMul(C.blade, 0.85), 0.22, 0.95, 0.08, -1);
      // glowing cutting edge (the +X edge, facing forward/down on a swing)
      const e0 = [a.xc + a.w * 0.5 + 0.012, a.y, 0.012], e1 = [a.xc + a.w * 0.5 + 0.012, a.y, -0.014];
      const e2 = [b.xc + b.w * 0.5 + 0.012, b.y, 0.012], e3 = [b.xc + b.w * 0.5 + 0.012, b.y, -0.014];
      const m = 1 + glow * 0.5;
      tri([e0, e1, e3], edgeCol, 0.16, 0.35, 1.9 * m, 1);
      tri([e0, e3, e2], edgeCol, 0.16, 0.35, 1.9 * m, 1);
      // dark spine strip
      const s0 = [a.xc - a.w * 0.5 - 0.006, a.y, 0.008], s1 = [a.xc - a.w * 0.5 - 0.006, a.y, -0.01];
      const s2 = [b.xc - b.w * 0.5 - 0.006, b.y, 0.008], s3 = [b.xc - b.w * 0.5 - 0.006, b.y, -0.01];
      tri([s0, s2, s3], colMul(C.blade, 0.55), 0.35, 0.85, 0.05, 1);
      tri([s0, s3, s1], colMul(C.blade, 0.55), 0.35, 0.85, 0.05, 1);
    }
    // tip point
    const tipL = rows[SEG];
    const tip = [tipL.xc, tipL.y + 0.12, 0];
    const k = 0.09;
    for (const s of [-1, 1]) {
      tri([tipL.xc - tipL.w * 0.5, tipL.y, 0], [tipL.xc, tipL.y, thick * s], tip, C.blade, 0.16, 0.96, 0.2 + glow * 0.02, s);
      tri([tipL.xc + tipL.w * 0.5, tipL.y, 0], [tipL.xc, tipL.y, thick * s], tip, C.blade, 0.16, 0.96, 0.2 + glow * 0.02, s);
    }
    // hand guard tassel for flavour
    if (spec.unit === 'oni' || spec.unit === 'emperor') {
      add(T().box, M4.trs(0.08, -0.6, 0, 0, 0, 0.2, 0.05, 0.36, 0.03), edgeCol, 0.6, 0.1, 0.6);
    }
    // scabbard at hip for ronin / raven
    const baseL = M4.point(SM, [0, y0 + 0.04, 0]);
    const tipLw = M4.point(SM, [tipL.xc - curve * 0.1, tipL.y + 0.12, 0]);
    const mid = M4.point(SM, [tipL.xc * 0.35, y0 + L * 0.55, 0]);
    return { base: baseL, mid, tip: tipLw, hand: M4.point(SM, [0, 0, 0]), edgeCol, trailCol, swordM, SM };
  }

  // ---- fox tails ----------------------------------------------------------------
  function addFoxTails(stage, fi, mb, root, p, hip, time, f) {
    const spec = fi.spec;
    const C = spec.c;
    const elite = spec.elite;
    const count = elite ? 3 : 2;
    for (let k = 0; k < count; k++) {
      const base = [hip[0] - 0.28, hip[1] + 0.14 + (k - (count - 1) / 2) * 0.06, (k - (count - 1) / 2) * 0.26];
      const dir = (k - (count - 1) / 2);
      const phase = k * 1.9 + 0.4;
      const pts = [];
      for (let i = 0; i <= 5; i++) {
        const t = i / 5;
        const sw = Math.sin(time * 2.1 + phase + t * 2.4) * (0.16 + 0.2 * t);
        pts.push([
          base[0] - 1.05 * t - 0.2 * t * t,
          base[1] + 0.24 * Math.sin(t * 2.6) + 0.5 * t * (0.6 + 0.4 * Math.sin(phase)) + sw * 0.35,
          base[2] + dir * 0.44 * t + 0.16 * Math.sin(time * 1.6 + phase + t * 2.0) * t,
        ]);
      }
      for (let i = 0; i < 5; i++) {
        const t = i / 5;
        const c = i >= 3 ? colMix(C.fur, C.cyan, 0.55) : C.fur;
        const rad = lerp(0.27, 0.12, t) * (elite ? 1.05 : 1);
        const pos = pts[i];
        const loc = M4.mul(root, M4.trans((pos[0] + pts[i + 1][0]) * 0.5, (pos[1] + pts[i + 1][1]) * 0.5, (pos[2] + pts[i + 1][2]) * 0.5));
        mb.add(T().blob, M4.mul(loc, M4.trs(0, 0, 0, 0, 0, 0.3, rad * 1.8, rad * 1.35, rad * 0.95)), c, 0.86, 0, 0.04 + (i >= 3 ? 0.12 : 0));
      }
      // bright tip tuft
      const tp = pts[5];
      const tl = M4.mul(root, M4.trans(tp[0], tp[1], tp[2]));
      mb.add(T().blob, M4.mul(tl, M4.trs(0, 0, 0, 0, 0, 0.3, 0.18, 0.18, 0.13)), colMix(C.cyan, C.fur, 0.25), 0.8, 0, 0.3);
    }
  }

  // ---- main fighter builder -----------------------------------------------------
  function buildFighter(stage, f, fi, time, dt) {
    const spec = fi.spec;
    const mb = fi.mb;
    mb.reset();
    const target = computePose(spec, f, time, stage);
    const p = smoothPose(fi.pose, target, dt, f.act);
    fi.pose = p;
    const face = f.face >= 0 ? 1 : -1;
    const C = spec.c;
    const sc = spec.scale;
    const fxp = clamp(finite(f.x, 384), 46, 722), fyp = Math.max(0, finite(f.y, 0));
    const rx = (fxp - 384) / 38, ry = fyp / 38;
    let jx = 0, jy = 0;
    if (f.glow > 0.001) {
      jx += Math.sin(time * 180 + f.id) * 0.035 * f.glow * 8;
      jy += Math.abs(Math.sin(time * 140 + f.id)) * 0.02 * f.glow * 8;
    }
    const yaw = -face * 0.15 + p.yaw;
    const root = M4.mul(M4.trans(rx + jx, ry + jy, 0), M4.mul(M4.rotY(yaw), M4.scale(face * sc, sc, sc)));
    const add = (tpl, M, c, ro = 0.68, me = 0.02, em = 0) => mb.add(tpl, M4.mul(root, M), c, ro, me, em);
    const lbox = (x, y, z, sx, sy, sz, c, ro = 0.68, me = 0.02, em = 0, ry = 0, rx = 0, rz = 0) => add(T().box, M4.trs(x, y, z, rx, ry, rz, sx, sy, sz), c, ro, me, em);
    const lball = (x, y, z, sx, sy, sz, c, ro = 0.65, me = 0.02, em = 0, ry = 0, rx = 0, rz = 0) => add(T().sphere, M4.trs(x, y, z, rx, ry, rz, sx, sy, sz), c, ro, me, em);
    const ltaper = (a, b, r, c, ro = 0.7, me = 0.02, em = 0) => add(T().taper, M4.alignY(a, b, r), c, ro, me, em);
    const lcyl = (a, b, r, c, ro = 0.7, me = 0.02, em = 0) => add(T().cyl, M4.alignY(a, b, r), c, ro, me, em);
    const lcone = (a, b, r, c, ro = 0.75, me = 0, em = 0, zs = 1) => add(T().cone, M4.alignY(a, b, r, zs), c, ro, me, em);

    // ------ skeleton (tall, lean GGST-ish proportions: ~5.5-6 heads tall) ------
    const LEG = 1.16, TORSO = 1.13;
    const hip = [p.hipX, p.hipY * LEG, 0];
    const td = [Math.sin(p.lean), Math.cos(p.lean), 0];
    const chest = [hip[0] + td[0] * 1.02 * TORSO, hip[1] + td[1] * 1.02 * TORSO, 0];
    const neck = [hip[0] + td[0] * 1.18 * TORSO, hip[1] + td[1] * 1.18 * TORSO, 0];
    const headC = [chest[0] + td[0] * 0.52 + p.head * 0.25, chest[1] + td[1] * 0.52 + 0.24, 0.02];
    const shBase = [chest[0] + td[0] * 0.13 + 0.02, chest[1] + td[1] * 0.13 + 0.035, 0];
    const shS = [shBase[0], shBase[1], 0.36];
    const shO = [shBase[0] - 0.01, shBase[1] - 0.01, -0.34];
    // legs (long)
    const hipLF = [hip[0], hip[1] - 0.02, 0.19], hipLB = [hip[0], hip[1] - 0.02, -0.19];
    const tgtF = [p.footFx, Math.max(0.12, p.footFy), 0.24], tgtB = [p.footBx, Math.max(0.12, p.footBy), -0.24];
    const legF = ik2(hipLF, tgtF, 0.98, 1.0, 1);
    const legB = ik2(hipLB, tgtB, 0.98, 1.0, 1);
    // arms (hand targets are lifted with the taller torso)
    const handSY = p.handSy * 1.16 + 0.12, handOY = p.handOy * 1.16 + 0.12;
    const handSTgt = [p.handSx, handSY, 0.42];
    const handS = ik2(shS, handSTgt, 0.74, 0.7, -1);
    let offTgt;
    if (p.grip > 0.5) offTgt = [handS.end[0] - Math.cos(p.ang) * 0.34, handS.end[1] - Math.sin(p.ang) * 0.34, 0.32];
    else offTgt = [p.handOx, handOY, -0.18];
    const handO = ik2(shO, offTgt, 0.7, 0.68, -1);

    const sk = { hip, chest, neck, headC, shBase, shS, shO, legF, legB, handS, handO, td };
    fi.sk = sk;

    // ------ legs ------
    const legCol = spec.unit === 'ronin' ? C.navy : spec.unit === 'oni' ? C.armor : spec.unit === 'fox' ? C.robe : spec.unit === 'emperor' ? C.robe2 : C.cloak;
    const legCol2 = spec.unit === 'ronin' ? C.navy2 : spec.unit === 'oni' ? C.cloth : C.dark;
    const bootCol = spec.unit === 'oni' ? C.armor : spec.unit === 'fox' ? C.boot : spec.unit === 'emperor' ? C.boot : C.boot;
    for (const [leg, hipJ, isFront] of [[legF, hipLF, true], [legB, hipLB, false]]) {
      const knee = leg.knee, ankle = leg.end;
      // baggy trouser/skirt leg
      ltaper(hipJ, knee, spec.unit === 'ronin' ? 0.24 : spec.unit === 'oni' ? 0.26 : 0.2, legCol, 0.78, 0.02);
      lball(knee[0], knee[1], knee[2], 0.19, 0.19, 0.19, legCol, 0.78, 0.02);
      ltaper(knee, ankle, spec.unit === 'ronin' ? 0.17 : spec.unit === 'oni' ? 0.19 : 0.145, legCol2, 0.72, 0.04);
      // boot
      const fz = ankle[2];
      const fy = ankle[1] - 0.035;
      add(T().box, M4.trs(ankle[0] + 0.13, fy, fz, 0, 0, 0, 0.48, 0.17, 0.25), bootCol, 0.55, 0.08);
      add(T().sphere, M4.trs(ankle[0] + 0.35, fy + 0.015, fz, 0, 0, 0, 0.15, 0.1, 0.13), bootCol, 0.5, 0.1);
      if (spec.unit === 'oni') {
        add(T().box, M4.trs(ankle[0] + 0.1, ankle[1] + 0.24, fz, 0, 0, 0, 0.3, 0.16, 0.3), C.armor2, 0.38, 0.36, 0.03);
        add(T().box, M4.trs(ankle[0] + 0.15, ankle[1] + 0.3, fz, 0, 0, 0, 0.2, 0.06, 0.22), C.gold, 0.3, 0.9, 0.2);
        add(T().cone, M4.trs(ankle[0] + 0.28, ankle[1] + 0.25, fz, 0, 0, -0.6, 0.07, 0.2, 0.07), C.gold, 0.3, 0.9, 0.15);
      } else if (spec.unit === 'ronin') {
        add(T().cyl, M4.trs(ankle[0] - 0.04, ankle[1] + 0.13, fz, 0, 0, 0, 0.16, 0.16, 0.16), C.teal, 0.6, 0.05, 0.12);
      } else if (spec.unit === 'emperor') {
        add(T().box, M4.trs(ankle[0] + 0.08, ankle[1] + 0.25, fz, 0, 0, 0, 0.34, 0.2, 0.32), C.gold, 0.3, 0.9, 0.2);
      } else if (spec.unit === 'fox') {
        add(T().box, M4.trs(ankle[0] + 0.08, ankle[1] + 0.23, fz, 0, 0, 0, 0.28, 0.15, 0.28), C.cyan, 0.4, 0.3, 0.25);
      }
    }
    // hakama / robe skirt
    if (spec.unit === 'ronin') {
      // wide hakama: long flared silhouette from waist to mid-shin
      add(T().taper, M4.trs(hip[0] - 0.01, hip[1] - 0.56, 0, 0, 0, -p.lean * 0.45, 0.62, 1.3, 0.6), C.navy, 0.84, 0.02);
      add(T().taper, M4.trs(hip[0] - 0.04, hip[1] - 0.82, 0.05, 0, 0, -p.lean * 0.45, 0.5, 0.8, 0.52), C.navy2, 0.86, 0.02);
      // split hakama: white/teal front panel, teal piping, ink fold lines
      add(T().box, M4.trs(hip[0] + 0.22, hip[1] - 0.52, 0.38, 0, 0, 0.08, 0.34, 1.02, 0.055), C.robe, 0.82, 0.02);
      add(T().box, M4.trs(hip[0] + 0.22, hip[1] - 0.52, 0.415, 0, 0, 0.08, 0.07, 0.96, 0.035), C.teal, 0.62, 0.06, 0.12);
      add(T().box, M4.trs(hip[0] + 0.22, hip[1] - 0.52, 0.43, 0, 0, 0.08, 0.17, 0.16, 0.025), C.trim, 0.3, 0.9, 0.35);
      add(T().box, M4.trs(hip[0] - 0.28, hip[1] - 0.46, 0.39, 0, 0, 0.16, 0.05, 0.86, 0.04), C.ink, 0.8, 0.01);
      add(T().box, M4.trs(hip[0] + 0.02, hip[1] - 0.72, 0.42, 0, 0, 0.04, 0.04, 0.62, 0.035), C.teal2, 0.7, 0.04, 0.08);
      // white haori tails over the hips
      add(T().box, M4.trs(hip[0] - 0.22, hip[1] + 0.14, 0.42, 0, 0, 0.16, 0.26, 0.68, 0.06), C.robe, 0.84, 0.01);
      add(T().box, M4.trs(hip[0] - 0.26, hip[1] + 0.16, -0.3, 0, 0, 0.12, 0.3, 0.64, 0.06), C.robe, 0.84, 0.01);
    } else if (spec.unit === 'oni') {
      // long armoured tassets / skirt
      add(T().taper, M4.trs(hip[0], hip[1] - 0.52, 0, 0, 0, -p.lean * 0.4, 0.58, 1.2, 0.56), C.armor, 0.84, 0.04, 0.02);
      add(T().taper, M4.trs(hip[0] - 0.02, hip[1] - 0.72, 0.04, 0, 0, -p.lean * 0.4, 0.46, 0.8, 0.46), C.cloth, 0.86, 0.02);
      for (const [tx, tz, ty, ry, sy] of [[0.24, 0.42, -0.3, 0, 1.1], [-0.22, 0.43, -0.32, 0.2, 1.05], [0.06, 0.47, -0.24, 0, 1.15], [-0.3, 0.36, -0.3, 0.5, 0.95], [0.16, -0.36, 0.44, 0, 1.1]]) {
        add(T().box, M4.trs(hip[0] + tx, hip[1] + ty, tz, 0, ry, 0.1, 0.36, sy, 0.11), C.armor2, 0.42, 0.32, 0);
        add(T().box, M4.trs(hip[0] + tx, hip[1] + ty - sy * 0.46, tz + 0.03, 0, ry, 0.1, 0.4, 0.11, 0.13), C.gold, 0.28, 0.9, 0.32);
        add(T().box, M4.trs(hip[0] + tx, hip[1] + ty + sy * 0.3, tz + 0.035, 0, ry, 0.1, 0.08, sy * 0.6, 0.04), C.ink, 0.8, 0.02);
      }
    } else if (spec.unit === 'fox') {
      add(T().taper, M4.trs(hip[0], hip[1] - 0.58, 0, 0, 0, -p.lean * 0.4, 0.64, 1.3, 0.64), C.robe, 0.84, 0.01);
      add(T().taper, M4.trs(hip[0] - 0.02, hip[1] - 0.78, 0.06, 0, 0, -p.lean * 0.4, 0.52, 0.86, 0.52), C.robe2, 0.84, 0.01);
      add(T().box, M4.trs(hip[0] - 0.24, hip[1] - 0.2, 0.4, 0, 0, 0.12, 0.2, 0.95, 0.07), C.cyan, 0.72, 0.05, 0.22);
      add(T().box, M4.trs(hip[0] + 0.06, hip[1] - 0.24, 0.43, 0, 0, 0.06, 0.24, 0.9, 0.07), C.robe2, 0.84, 0.01);
      add(T().box, M4.trs(hip[0] - 0.34, hip[1] - 0.4, 0.42, 0, 0, 0.2, 0.045, 0.8, 0.045), C.ink, 0.82, 0.01);
    } else if (spec.unit === 'emperor') {
      // layered imperial robe: long purple skirt, black under-robe, crimson/gold front panel
      add(T().taper, M4.trs(hip[0], hip[1] - 0.68, 0, 0, 0, -p.lean * 0.4, 0.76, 1.5, 0.74), C.robe, 0.76, 0.08, 0.05);
      add(T().taper, M4.trs(hip[0] - 0.04, hip[1] - 0.78, 0.16, 0, 0, -p.lean * 0.4, 0.58, 1.26, 0.56), C.robe2, 0.72, 0.12, 0.05);
      add(T().box, M4.trs(hip[0] + 0.24, hip[1] - 0.72, 0.45, 0, 0, 0.08, 0.42, 1.5, 0.09), C.crimson, 0.62, 0.1, 0.1);
      add(T().box, M4.trs(hip[0] + 0.24, hip[1] - 0.72, 0.5, 0, 0, 0.08, 0.1, 1.42, 0.045), C.gold, 0.24, 0.92, 0.55);
      for (let k = -2; k <= 2; k++) add(T().box, M4.trs(hip[0] + 0.27, hip[1] - 0.72 + k * 0.27, 0.53, 0, 0, 0.08, 0.22, 0.06, 0.03), C.gold2, 0.22, 0.94, 0.6);
      add(T().box, M4.trs(hip[0] - 0.36, hip[1] - 0.52, 0.42, 0, 0, 0.2, 0.055, 1.0, 0.05), C.ink, 0.82, 0.02);
      add(T().box, M4.trs(hip[0] + 0.06, hip[1] - 0.52, 0.46, 0, 0, 0.06, 0.05, 1.05, 0.045), C.gold, 0.3, 0.9, 0.35);
    } else {
      add(T().taper, M4.trs(hip[0], hip[1] - 0.62, 0, 0, 0, -p.lean * 0.4, 0.66, 1.34, 0.66), C.cloak2, 0.86, 0.02);
      add(T().taper, M4.trs(hip[0] - 0.04, hip[1] - 0.3, 0.12, 0, 0, -p.lean * 0.4, 0.5, 1.1, 0.52), C.cloak, 0.84, 0.02);
      add(T().box, M4.trs(hip[0] - 0.22, hip[1] - 0.3, 0.39, 0, 0, 0.12, 0.22, 1.0, 0.07), C.feather, 0.8, 0.02);
      add(T().box, M4.trs(hip[0] + 0.02, hip[1] - 0.4, 0.44, 0, 0, 0.05, 0.05, 0.9, 0.04), C.ink, 0.84, 0.01);
    }

    // ------ torso ------
    const tM = (along, fwd, z, sx, sy, sz, rz = 0) => {
      const px = hip[0] + td[0] * along + Math.cos(p.lean) * fwd;
      const py = hip[1] + td[1] * along - Math.sin(p.lean) * fwd;
      return M4.trs(px, py, z, 0, 0, -p.lean + rz, sx, sy, sz);
    };
    // pelvis
    lball(hip[0], hip[1] + 0.08, 0, 0.29, 0.24, 0.33, spec.unit === 'ronin' ? C.navy : spec.unit === 'oni' ? C.armor : spec.unit === 'fox' ? C.robe2 : spec.unit === 'emperor' ? C.robe2 : C.cloak2, 0.76, 0.03);
    // base torso
    const torsoCol = spec.unit === 'ronin' ? C.robe : spec.unit === 'oni' ? C.armor2 : spec.unit === 'fox' ? C.robe : spec.unit === 'emperor' ? C.robe : C.cloak;
    add(T().sphere, tM(0.48, 0, 0, 0.27, 0.52, 0.34), torsoCol, 0.72, spec.unit === 'oni' || spec.unit === 'emperor' ? 0.25 : 0.02, spec.unit === 'emperor' ? 0.04 : 0.01);
    add(T().sphere, tM(0.2, 0.01, 0, 0.25, 0.28, 0.31), spec.unit === 'oni' ? C.armor2 : spec.unit === 'ronin' ? C.navy : spec.unit === 'raven' ? C.cloak2 : C.robe2, 0.74, 0.04);

    if (spec.unit === 'ronin') {
      // white haori with teal lapels & sash
      add(T().sphere, tM(0.62, 0.03, 0.02, 0.28, 0.38, 0.35), C.robe, 0.8, 0.01, 0.02);
      // inner dark shirt V
      add(T().box, tM(0.72, 0.05, 0.33, 0.16, 0.46, 0.06), C.navy, 0.76, 0.02);
      // teal lapels crossing the chest
      add(T().box, M4.mul(tM(0.66, 0.06, 0.35, 0.075, 0.68, 0.05), M4.rotZ(0.42)), C.teal, 0.66, 0.05, 0.1);
      add(T().box, M4.mul(tM(0.66, 0.06, 0.355, 0.075, 0.68, 0.05), M4.rotZ(-0.42)), C.teal, 0.66, 0.05, 0.1);
      // haori hem strips
      add(T().box, M4.mul(tM(0.32, 0.02, 0.35, 0.07, 0.5, 0.045), M4.rotZ(0.1)), C.teal, 0.66, 0.05, 0.08);
      // teal sash + knot
      add(T().cyl, tM(0.14, 0, 0, 0.35, 0.16, 0.37), C.teal, 0.68, 0.06, 0.08);
      add(T().sphere, M4.trs(hip[0] - 0.22, hip[1] + 0.27, 0.3, 0, 0, 0, 0.12, 0.12, 0.12), C.teal2, 0.6, 0.05, 0.06);
      add(T().box, M4.trs(hip[0] - 0.28, hip[1] + 0.08, 0.33, 0, 0, 0.2, 0.1, 0.34, 0.04), C.teal2, 0.7, 0.03);
      // gold clasp
      add(T().torus, M4.trs(hip[0] + 0.3, hip[1] + 0.82, 0.34, 0, 0, 0.2, 0.085, 0.6, 0.085), C.trim, 0.25, 0.92, 0.4);
      // shoulder cloth + wide white haori sleeves
      add(T().sphere, M4.trs(shS[0], shS[1], shS[2] - 0.03, 0, 0, -p.lean, 0.31, 0.24, 0.3), C.robe, 0.82, 0.01);
      add(T().sphere, M4.trs(shO[0], shO[1], -0.27, 0, 0, -p.lean, 0.29, 0.23, 0.29), C.robe, 0.82, 0.01);
      add(T().taper, M4.alignY(shS, [shS[0] - 0.06, shS[1] - 0.62, shS[2] + 0.06], 0.34, 0.85), C.robe, 0.84, 0.01);
      add(T().taper, M4.alignY(shO, [shO[0] - 0.06, shO[1] - 0.62, shO[2] - 0.04], 0.33, 0.85), C.robe, 0.84, 0.01);
      add(T().box, M4.trs(shO[0] - 0.02, shO[1] - 0.12, -0.34, 0, 0, 0.1, 0.1, 0.72, 0.04), C.teal, 0.62, 0.06, 0.1);
      // ink under-lapels for interior line accents
      add(T().box, M4.mul(tM(0.66, 0.06, 0.335, 0.1, 0.74, 0.045), M4.rotZ(0.42)), C.ink, 0.84, 0.02);
      add(T().box, M4.mul(tM(0.66, 0.06, 0.34, 0.1, 0.74, 0.045), M4.rotZ(-0.42)), C.ink, 0.84, 0.02);
      // sheathed second blade at the hip
      const shA = [hip[0] - 0.2, hip[1] + 0.05, -0.32], shB = [hip[0] - 1.1, hip[1] - 0.45, -0.38];
      lcyl(shA, shB, 0.065, C.dark, 0.42, 0.2);
      lball(shA[0], shA[1], shA[2], 0.09, 0.09, 0.09, C.trim, 0.3, 0.85, 0.15);
    } else if (spec.unit === 'oni') {
      // red lacquer cuirass with gold lacing
      add(T().sphere, tM(0.66, 0.02, 0.03, 0.31, 0.4, 0.37), C.armor2, 0.38, 0.36, 0.05);
      add(T().box, tM(0.7, 0.04, 0.34, 0.21, 0.46, 0.07), C.armor3, 0.4, 0.38, 0.03);
      add(T().box, tM(0.48, 0.03, 0.33, 0.34, 0.24, 0.08), C.armor, 0.42, 0.36, 0.02);
      for (let k = 0; k < 3; k++) {
        add(T().box, tM(0.56 + k * 0.16, 0.05, 0.38, 0.34, 0.055, 0.045), C.gold, 0.28, 0.9, 0.25);
        add(T().box, tM(0.5 + k * 0.16, 0.055, 0.385, 0.12, 0.04, 0.04), C.armor3, 0.5, 0.2);
      }
      // big gold chest emblem
      add(T().torus, M4.trs(chest[0] + 0.14, chest[1] + 0.08, 0.38, 0, 0, -p.lean, 0.16, 0.5, 0.16), C.gold, 0.26, 0.92, 0.45);
      add(T().sphere, M4.trs(chest[0] + 0.17, chest[1] + 0.08, 0.39, 0, 0, 0, 0.075, 0.075, 0.04), C.mane2, 0.3, 0.4, 1.6);
      // rope belt
      add(T().torus, M4.trs(hip[0], hip[1] + 0.24, 0, 0, 0, -p.lean, 0.4, 0.44, 0.42), C.rope, 0.8, 0.08);
      add(T().sphere, M4.trs(hip[0] + 0.28, hip[1] + 0.26, 0.46, 0, 0, 0, 0.18, 0.18, 0.16), C.gold, 0.3, 0.88, 0.35);
      add(T().torus, M4.trs(hip[0] + 0.28, hip[1] + 0.26, 0.52, 0, 0, 0, 0.1, 0.5, 0.1), C.gold2 || C.gold, 0.24, 0.9, 0.45);
      // huge layered shoulder guards
      for (const [sh, zoff, sgn] of [[shS, 0.06, 1], [shO, -0.04, -1]]) {
        add(T().sphere, M4.trs(sh[0] + 0.02, sh[1] + 0.02, sh[2] + zoff, 0, 0, -p.lean, 0.35, 0.22, 0.38), C.armor2, 0.4, 0.36, 0.04);
        add(T().box, M4.trs(sh[0] + 0.02, sh[1] + 0.14, sh[2] + zoff, 0.12, 0, -p.lean - 0.2, 0.56, 0.12, 0.62), C.armor3, 0.38, 0.4, 0.03);
        add(T().box, M4.trs(sh[0] + 0.02, sh[1] + 0.22, sh[2] + zoff, 0.12, 0, -p.lean - 0.2, 0.44, 0.06, 0.5), C.gold, 0.28, 0.92, 0.32);
        add(T().cone, M4.trs(sh[0] + 0.06, sh[1] + 0.38, sh[2] + zoff, 0, 0, -0.25, 0.075, 0.34, 0.075), C.gold, 0.3, 0.9, 0.25);
        if (fi.spec.elite) add(T().cone, M4.trs(sh[0] - 0.08, sh[1] + 0.36, sh[2] + zoff + 0.1, 0, 0, -0.35, 0.065, 0.3, 0.065), C.gold2 || C.gold, 0.28, 0.92, 0.3);
      }
      // waist sash knots
      add(T().box, M4.trs(hip[0] - 0.26, hip[1] + 0.1, 0.45, 0, 0, 0.16, 0.16, 0.62, 0.06), C.mane, 0.75, 0.02, 0.06);
      add(T().box, M4.trs(hip[0] - 0.26, hip[1] + 0.1, 0.49, 0, 0, 0.16, 0.07, 0.58, 0.035), C.gold, 0.3, 0.9, 0.3);
    } else if (spec.unit === 'raven') {
      // layered dark robe with green sash and a feather mantle
      add(T().sphere, tM(0.62, 0.02, 0.02, 0.29, 0.38, 0.36), C.cloak, 0.82, 0.03);
      add(T().box, M4.mul(tM(0.7, 0.06, 0.34, 0.1, 0.62, 0.05), M4.rotZ(0.35)), C.cloak2, 0.8, 0.03);
      add(T().box, M4.mul(tM(0.7, 0.06, 0.345, 0.07, 0.62, 0.05), M4.rotZ(0.35)), C.green, 0.5, 0.3, 0.35);
      add(T().cyl, tM(0.16, 0, 0, 0.34, 0.14, 0.37), C.green2, 0.62, 0.1, 0.15);
      add(T().box, M4.trs(hip[0] + 0.25, hip[1] + 0.26, 0.32, 0, 0, 0, 0.16, 0.14, 0.08), C.trim, 0.32, 0.82, 0.3);
      // feather mantle around shoulders and back
      for (let i = 0; i < 11; i++) {
        const a = (i / 11 - 0.5) * 2.3;
        const px = shBase[0] - 0.12 + Math.sin(a) * 0.42;
        const pz = Math.cos(a) * 0.46;
        const py = shBase[1] + 0.02 - Math.abs(a) * 0.05;
        const tip = [px - 0.34 - Math.abs(a) * 0.1, py - 0.36 - (i % 3) * 0.08, pz * 1.12];
        lcone([px, py, pz], tip, 0.18, i % 3 === 0 ? C.feather2 : C.feather, 0.82, 0.02, i % 4 === 0 ? 0.25 : 0.03, 0.35);
      }
      // shoulder caps
      add(T().sphere, M4.trs(shS[0], shS[1], shS[2] - 0.03, 0, 0, -p.lean, 0.24, 0.18, 0.25), C.cloak2, 0.82, 0.03);
      add(T().sphere, M4.trs(shO[0], shO[1], -0.27, 0, 0, -p.lean, 0.23, 0.17, 0.24), C.cloak2, 0.82, 0.03);
      add(T().torus, M4.trs(shS[0] + 0.02, shS[1] + 0.05, shS[2], 0, 0, -p.lean, 0.15, 0.5, 0.15), C.green, 0.4, 0.6, 0.4);
      // talisman at belt
      add(T().box, M4.trs(hip[0] + 0.28, hip[1] + 0.02, 0.34, 0, 0, 0.1, 0.1, 0.34, 0.03), C.mask, 0.6, 0.05, 0.15);
    } else if (spec.unit === 'fox') {
      // white kimono + pale armour, cyan and orange cords
      add(T().sphere, tM(0.62, 0.02, 0.02, 0.27, 0.38, 0.34), C.robe, 0.82, 0.02);
      add(T().box, M4.mul(tM(0.68, 0.05, 0.32, 0.09, 0.56, 0.06), M4.rotZ(0.36)), C.cyan, 0.55, 0.15, 0.28);
      add(T().box, M4.mul(tM(0.68, 0.05, 0.325, 0.09, 0.56, 0.06), M4.rotZ(-0.36)), C.robe2, 0.82, 0.03);
      add(T().box, tM(0.56, 0.06, 0.345, 0.24, 0.26, 0.08), C.armor, 0.34, 0.42, 0.08);
      add(T().box, tM(0.56, 0.07, 0.385, 0.08, 0.2, 0.04), C.cyan, 0.4, 0.3, 0.45);
      add(T().torus, M4.trs(chest[0] + 0.14, chest[1] + 0.02, 0.38, 0, 0, -p.lean, 0.12, 0.4, 0.12), C.orange, 0.4, 0.5, 0.25);
      add(T().cyl, tM(0.16, 0, 0, 0.33, 0.14, 0.36), C.orange, 0.62, 0.08, 0.1);
      add(T().sphere, M4.trs(hip[0] + 0.27, hip[1] + 0.25, 0.31, 0, 0, 0, 0.12, 0.12, 0.12), C.cyan, 0.35, 0.35, 0.4);
      // fur collar
      for (let i = 0; i < 8; i++) {
        const a = (i / 8 - 0.5) * 2.4;
        add(T().blob, M4.trs(shBase[0] - 0.02 + Math.sin(a) * 0.3, shBase[1] + 0.06 - Math.abs(a) * 0.03, Math.cos(a) * 0.34, 0, 0, 0, 0.2, 0.17, 0.2), i % 2 ? C.fur : C.fur2, 0.9, 0, 0.05);
      }
      // shoulder armour
      for (const [sh, zoff] of [[shS, 0.02], [shO, -0.02]]) {
        add(T().sphere, M4.trs(sh[0], sh[1] + 0.02, sh[2] + zoff, 0, 0, -p.lean, 0.25, 0.16, 0.28), C.armor, 0.36, 0.35, 0.1);
        add(T().box, M4.trs(sh[0] + 0.02, sh[1] + 0.15, sh[2] + zoff, 0, 0, -p.lean - 0.2, 0.42, 0.07, 0.5), C.cyan, 0.35, 0.5, 0.38);
      }
      if (spec.elite) {
        // 夜叉: dark horns and a jagged aura collar
        for (const s of [-1, 1]) {
          const b = [headC[0] - 0.02, headC[1] + 0.26, 0.17 * s];
          lcone(b, [b[0] + 0.12, b[1] + 0.42, b[2] + 0.12 * s], 0.1, C.dark, 0.35, 0.35, 0.2, 0.5);
          lcone([b[0] + 0.08, b[1] + 0.3, b[2] + 0.08 * s], [b[0] + 0.22, b[1] + 0.62, b[2] + 0.16 * s], 0.06, C.orange, 0.3, 0.5, 0.9, 0.5);
        }
      }
    } else {
      // emperor: imperial robes & sun armour
      add(T().sphere, tM(0.62, 0.02, 0.02, 0.31, 0.42, 0.38), C.robe, 0.68, 0.12, 0.05);
      add(T().sphere, tM(0.68, 0.03, 0.04, 0.29, 0.35, 0.37), C.armor, 0.26, 0.82, 0.3);
      add(T().box, tM(0.72, 0.06, 0.36, 0.22, 0.42, 0.07), C.armor2, 0.42, 0.34, 0.06);
      for (let k = 0; k < 3; k++) add(T().box, tM(0.56 + k * 0.15, 0.06, 0.405, 0.36, 0.07, 0.045), C.gold, 0.22, 0.94, 0.55);
      add(T().torus, M4.trs(chest[0] + 0.15, chest[1] + 0.08, 0.42, 0, 0, -p.lean, 0.19, 0.48, 0.19), C.gold2 || C.gold, 0.2, 0.95, 0.75);
      add(T().sphere, M4.trs(chest[0] + 0.16, chest[1] + 0.08, 0.44, 0, 0, 0, 0.1, 0.1, 0.05), C.crimson, 0.3, 0.4, 1.2);
      // wide sash and gold belt
      add(T().cyl, tM(0.14, 0, 0, 0.36, 0.18, 0.39), C.crimson, 0.62, 0.08, 0.08);
      add(T().torus, M4.trs(hip[0], hip[1] + 0.3, 0, 0, 0, -p.lean, 0.42, 0.5, 0.44), C.gold, 0.22, 0.94, 0.5);
      add(T().sphere, M4.trs(hip[0] + 0.34, hip[1] + 0.3, 0.34, 0, 0, 0, 0.16, 0.18, 0.12), C.gold2 || C.gold, 0.2, 0.95, 0.8);
      // huge layered pauldrons with sun discs
      for (const [sh, zoff, sgn] of [[shS, 0.06, 1], [shO, -0.02, -1]]) {
        add(T().sphere, M4.trs(sh[0], sh[1] + 0.03, sh[2] + zoff, 0, 0, -p.lean, 0.34, 0.22, 0.38), C.robe2, 0.62, 0.14, 0.06);
        add(T().box, M4.trs(sh[0] + 0.02, sh[1] + 0.16, sh[2] + zoff, 0.14, 0, -p.lean - 0.25, 0.56, 0.14, 0.64), C.gold, 0.22, 0.94, 0.55);
        add(T().box, M4.trs(sh[0] + 0.04, sh[1] + 0.27, sh[2] + zoff, 0.14, 0, -p.lean - 0.25, 0.48, 0.09, 0.56), C.armor2, 0.35, 0.6, 0.2);
        add(T().torus, M4.trs(sh[0] + 0.08, sh[1] + 0.2, sh[2] + zoff, 0.3, 0.2, -p.lean - 0.25, 0.2, 0.4, 0.2), C.gold2 || C.gold, 0.2, 0.95, 0.8);
        if (spec.elite) {
          add(T().cone, M4.trs(sh[0] + 0.08, sh[1] + 0.48, sh[2] + zoff, 0, 0, -0.2, 0.08, 0.46, 0.08), C.gold2 || C.gold, 0.18, 0.96, 0.9);
          add(T().cone, M4.trs(sh[0] - 0.12, sh[1] + 0.44, sh[2] + zoff, 0, 0, -0.35, 0.07, 0.38, 0.07), C.gold2 || C.gold, 0.18, 0.96, 0.9);
        }
      }
      // floating celestial halo behind the shoulders
      add(T().torus, M4.trs(chest[0] - 0.36, chest[1] + 0.18, -0.36, Math.PI / 2, 0, 0.15, 0.92, 0.34, 0.92), C.gold, 0.2, 0.95, 0.9);
      if (spec.elite) add(T().torus, M4.trs(chest[0] - 0.42, chest[1] + 0.18, -0.42, Math.PI / 2, 0, 0.4, 1.18, 0.24, 1.18), C.gold2 || C.gold, 0.18, 0.96, 1.0);
      for (let k = 0; k < (spec.elite ? 10 : 7); k++) {
        const a = (k / (spec.elite ? 10 : 7)) * TAU + 0.3;
        const bx = chest[0] - 0.36 + Math.cos(a) * 0.92, by = chest[1] + 0.18 + Math.sin(a) * 0.92;
        lcone([bx, by, -0.36], [chest[0] - 0.36 + Math.cos(a) * 1.24, chest[1] + 0.18 + Math.sin(a) * 1.24, -0.36], 0.065, C.gold2 || C.gold, 0.2, 0.95, 0.9, 0.5);
      }
    }

    // ------ arms ------
    const armCol = spec.unit === 'ronin' ? C.robe : spec.unit === 'oni' ? C.armor : spec.unit === 'fox' ? C.robe : spec.unit === 'emperor' ? C.robe : C.cloak;
    const armCol2 = spec.unit === 'ronin' ? C.wrap : spec.unit === 'oni' ? C.armor2 : spec.unit === 'fox' ? C.robe2 : spec.unit === 'emperor' ? C.robe2 : C.cloak2;
    for (const [arm, sh, isSword] of [[handS, shS, true], [handO, shO, false]]) {
      const elbow = arm.knee, hand = arm.end;
      // shoulder joint
      lball(sh[0], sh[1], sh[2], 0.19, 0.19, 0.19, isSword ? armCol : armCol2, 0.78, 0.03);
      // upper arm (wide sleeve for some)
      const thick = spec.unit === 'emperor' ? 0.22 : spec.unit === 'ronin' ? 0.2 : spec.unit === 'oni' ? 0.23 : 0.18;
      ltaper(sh, elbow, thick, isSword ? armCol : armCol2, 0.78, 0.03);
      lball(elbow[0], elbow[1], elbow[2], thick * 0.92, thick * 0.92, thick * 0.92, isSword ? armCol : armCol2, 0.78, 0.03);
      // forearm
      const fthick = spec.unit === 'emperor' ? 0.18 : spec.unit === 'oni' ? 0.19 : 0.145;
      ltaper(elbow, hand, fthick, isSword ? armCol2 : armCol2, 0.72, 0.06);
      // cuff / bracer
      if (spec.unit === 'ronin') {
        add(T().cyl, M4.alignY([elbow[0] + (hand[0] - elbow[0]) * 0.1, elbow[1] + (hand[1] - elbow[1]) * 0.1, elbow[2] + (hand[2] - elbow[2]) * 0.1], [elbow[0] + (hand[0] - elbow[0]) * 0.26, elbow[1] + (hand[1] - elbow[1]) * 0.26, elbow[2] + (hand[2] - elbow[2]) * 0.26], 0.18), C.teal, 0.55, 0.08, 0.15);
      } else if (spec.unit === 'oni') {
        add(T().cyl, M4.alignY([elbow[0] + (hand[0] - elbow[0]) * 0.2, elbow[1] + (hand[1] - elbow[1]) * 0.2, elbow[2] + (hand[2] - elbow[2]) * 0.2], [elbow[0] + (hand[0] - elbow[0]) * 0.62, elbow[1] + (hand[1] - elbow[1]) * 0.62, elbow[2] + (hand[2] - elbow[2]) * 0.62], 0.21), C.armor, 0.42, 0.36, 0.02);
        add(T().cyl, M4.alignY([elbow[0] + (hand[0] - elbow[0]) * 0.5, elbow[1] + (hand[1] - elbow[1]) * 0.5, elbow[2] + (hand[2] - elbow[2]) * 0.5], [elbow[0] + (hand[0] - elbow[0]) * 0.66, elbow[1] + (hand[1] - elbow[1]) * 0.66, elbow[2] + (hand[2] - elbow[2]) * 0.66], 0.23), C.gold, 0.3, 0.9, 0.25);
      } else if (spec.unit === 'emperor') {
        add(T().cyl, M4.alignY([elbow[0] + (hand[0] - elbow[0]) * 0.35, elbow[1] + (hand[1] - elbow[1]) * 0.35, elbow[2] + (hand[2] - elbow[2]) * 0.35], [elbow[0] + (hand[0] - elbow[0]) * 0.75, elbow[1] + (hand[1] - elbow[1]) * 0.75, elbow[2] + (hand[2] - elbow[2]) * 0.75], 0.185), C.gold, 0.25, 0.92, 0.4);
        add(T().torus, M4.alignY(sh, elbow, 0.01), C.gold, 0.2, 0.9, 0.3);
      } else if (spec.unit === 'fox') {
        add(T().cyl, M4.alignY([elbow[0] + (hand[0] - elbow[0]) * 0.3, elbow[1] + (hand[1] - elbow[1]) * 0.3, elbow[2] + (hand[2] - elbow[2]) * 0.3], [elbow[0] + (hand[0] - elbow[0]) * 0.72, elbow[1] + (hand[1] - elbow[1]) * 0.72, elbow[2] + (hand[2] - elbow[2]) * 0.72], 0.16), C.cyan, 0.42, 0.35, 0.25);
      } else if (spec.unit === 'raven') {
        add(T().cone, M4.alignY(sh, [sh[0] - 0.25, sh[1] - 0.3, sh[2] - 0.05], 0.21, 0.35), C.feather, 0.82, 0.02, 0.04);
      }
      // hand
      const handCol = spec.unit === 'oni' ? C.skin : spec.unit === 'ronin' ? C.wrap : spec.unit === 'emperor' ? C.skin : spec.unit === 'fox' ? C.robe2 : C.dark;
      add(T().sphere, M4.trs(hand[0], hand[1], hand[2], 0, 0, 0, 0.135, 0.135, 0.135), handCol, 0.7, 0.04);
      if (spec.unit === 'oni') {
        add(T().sphere, M4.trs(hand[0] + 0.05, hand[1] + 0.02, hand[2], 0, 0, 0, 0.16, 0.15, 0.16), C.armor2, 0.42, 0.36, 0.02);
        for (let k = -1; k <= 1; k++) add(T().cone, M4.trs(hand[0] + 0.2, hand[1] + k * 0.06, hand[2] - 0.05, 0, 0, -1.3, 0.035, 0.12, 0.035), C.horn, 0.4, 0.2);
      }
    }

    // ------ head & hair / masks (anime redesign: big heads, painted faces, bold hair) ------
    const headTilt = -p.lean * 0.5 - p.head * 0.4;
    const headRoot = M4.mul(root, M4.trs(headC[0], headC[1], headC[2], 0, 0, headTilt));
    const headB = M4.mul(headRoot, M4.rotY(0.30));
    const hp = (tpl, lx, ly, lz, sx, sy, sz, c, ro = 0.62, me = 0.02, em = 0, rx = 0, ry = 0, rz = 0) => mb.add(tpl, M4.mul(headB, M4.trs(lx, ly, lz, rx, ry, rz, sx, sy, sz)), c, ro, me, em);
    const hseg = (a, b, r, c, ro = 0.58, me = 0.05, em = 0) => mb.add(T().cone, M4.mul(headB, M4.alignY(a, b, r, 0.72)), c, ro, me, em);
    // neck
    lcyl([neck[0], neck[1] - 0.04, 0], [headC[0] - td[0] * 0.08, headC[1] - 0.24, 0.01], 0.13, C.skin, 0.7, 0.02);
    // painted anime face overlay (attached to the head orientation, in front of the skull)
    const atlas = stage.faceAtlas;
    const ukey = spec.unit + (spec.elite ? 'Elite' : '');
    let fuv = [0, 0, 0.1667, 0.2];
    if (atlas && atlas.cells && atlas.cells[ukey]) fuv = atlas.cells[ukey][faceExprFor(f)];
    const faceQuad = {
      corners: [[-0.41, 0.385, 0.375], [0.41, 0.385, 0.375], [0.41, -0.385, 0.375], [-0.41, -0.385, 0.375]].map((q) => M4.point(headB, q)),
      uv: fuv,
    };

    if (spec.unit === 'ronin') {
      const skinC = C.skin;
      hp(T().sphere, 0, 0, 0, 0.33, 0.36, 0.28, skinC, 0.66, 0.02);
      hp(T().sphere, 0.02, -0.19, 0.06, 0.25, 0.21, 0.23, skinC, 0.66, 0.02);
      for (const s of [-1, 1]) hp(T().sphere, s * 0.33, -0.03, -0.01, 0.07, 0.12, 0.085, skinC, 0.66, 0.02);
      // wild silver-white hair mass (big silhouette)
      hp(T().sphere, -0.06, 0.15, -0.05, 0.41, 0.37, 0.33, C.hair, 0.54, 0.04, 0.03);
      hp(T().sphere, 0.0, 0.31, -0.06, 0.33, 0.23, 0.3, C.hair, 0.54, 0.04, 0.03);
      hp(T().sphere, -0.18, 0.06, -0.18, 0.34, 0.36, 0.27, C.hair2, 0.58, 0.04, 0.02);
      const rl = [
        [-0.12, 0.34, -0.06, -0.80, 0.82, -0.26, 0.17], [0.0, 0.40, -0.04, -0.14, 0.98, -0.16, 0.18],
        [0.14, 0.36, 0.0, 0.62, 0.88, 0.02, 0.16], [-0.24, 0.20, -0.14, -1.02, 0.44, -0.40, 0.16],
        [0.22, 0.20, -0.12, 0.88, 0.50, -0.32, 0.14], [-0.1, 0.28, -0.22, -0.42, 0.74, -0.64, 0.16],
        [0.08, 0.26, -0.24, 0.30, 0.64, -0.64, 0.14], [-0.26, 0.04, 0.0, -0.68, -0.24, 0.06, 0.135],
        [0.28, 0.08, 0.02, 0.68, -0.12, 0.14, 0.12], [-0.2, 0.14, -0.2, -0.74, -0.32, -0.5, 0.17],
        [0.06, 0.12, -0.24, 0.2, -0.48, -0.58, 0.16], [-0.02, 0.38, 0.06, 0.06, 0.72, 0.42, 0.11],
        [-0.3, 0.06, 0.12, -0.56, -0.3, 0.24, 0.095], [0.31, 0.08, 0.1, 0.58, -0.24, 0.22, 0.09],
      ];
      for (const [ax, ay, az, bx, by, bz, r] of rl) hseg([ax, ay, az], [ax + (bx - ax) * 0.9, ay + (by - ay) * 0.84, az + (bz - az) * 0.9], r * 0.93, C.hair, 0.54, 0.04, 0.04);
      // highlight strands on top locks
      for (const [ax, ay, az, bx, by, bz, r] of [
        [-0.1, 0.38, -0.02, -0.6, 0.78, -0.2, 0.062], [0.06, 0.42, 0.0, 0.42, 0.84, 0.02, 0.058],
        [-0.2, 0.24, -0.12, -0.82, 0.52, -0.34, 0.052], [0.22, 0.24, -0.1, 0.7, 0.6, -0.24, 0.045],
      ]) hseg([ax, ay, az], [bx, by, bz], r, C.hairHi, 0.5, 0.03, 0.08);
      // bangs framing the face (leave the eyes clear)
      hseg([-0.26, 0.38, 0.16], [-0.48, 0.1, 0.36], 0.115, C.hair, 0.54, 0.04, 0.04);
      hseg([0.26, 0.38, 0.16], [0.48, 0.12, 0.35], 0.115, C.hair, 0.54, 0.04, 0.04);
      hseg([-0.06, 0.43, 0.22], [-0.2, 0.24, 0.42], 0.085, C.hairHi, 0.52, 0.04, 0.06);
      hseg([0.14, 0.43, 0.22], [0.24, 0.26, 0.41], 0.08, C.hair, 0.54, 0.04, 0.04);
      hseg([-0.3, 0.06, 0.18], [-0.44, -0.28, 0.28], 0.08, C.hair, 0.54, 0.04, 0.04);
      hseg([0.32, 0.08, 0.16], [0.46, -0.24, 0.26], 0.075, C.hair, 0.54, 0.04, 0.04);
      // teal hachimaki headband + knot + tails + gold clasp
      hp(T().torus, -0.02, 0.29, 0.0, 0.36, 0.13, 0.315, C.teal, 0.5, 0.1, 0.12);
      hp(T().sphere, -0.36, 0.28, 0.02, 0.1, 0.09, 0.1, C.teal2, 0.5, 0.1, 0.08);
      hseg([-0.38, 0.27, 0.02], [-0.92, 0.08, 0.18], 0.07, C.teal, 0.55, 0.06, 0.1);
      hseg([-0.38, 0.25, -0.02], [-0.86, -0.18, -0.22], 0.06, C.teal2, 0.55, 0.06, 0.08);
      hp(T().sphere, -0.4, 0.33, 0.06, 0.06, 0.06, 0.06, C.trim, 0.26, 0.9, 0.3);
      // scarf wrap around the neck
      add(T().torus, M4.trs(neck[0] - 0.01, neck[1] + 0.02, 0.02, 0, 0, 0, 0.34, 0.62, 0.34), C.teal, 0.55, 0.05, 0.1);
    } else if (spec.unit === 'oni') {
      const skinC = C.skin;
      hp(T().sphere, 0, 0, 0, 0.36, 0.38, 0.29, skinC, 0.58, 0.04, 0.03);
      hp(T().sphere, 0.02, -0.19, 0.06, 0.28, 0.23, 0.25, skinC, 0.58, 0.04, 0.03);
      // pointed ears + gold earrings
      for (const s of [-1, 1]) {
        hseg([s * 0.34, 0.02, -0.02], [s * 0.52, 0.2, -0.06], 0.1, skinC, 0.6, 0.04, 0.03);
        hp(T().torus, s * 0.44, -0.12, 0.0, 0.075, 0.7, 0.075, C.gold, 0.26, 0.9, 0.35);
      }
      // wild crimson mane (long flame locks)
      hp(T().sphere, -0.06, 0.14, -0.08, 0.45, 0.42, 0.36, C.mane, 0.66, 0.04, 0.1);
      const mane = [
        [-0.12, 0.32, 0.0, -0.8, 0.8, -0.12, 0.2], [0.04, 0.36, -0.04, 0.14, 1.0, -0.14, 0.19],
        [-0.26, 0.16, -0.1, -1.1, 0.36, -0.32, 0.19], [0.24, 0.2, -0.1, 0.94, 0.46, -0.28, 0.18],
        [-0.16, 0.24, -0.24, -0.64, 0.7, -0.7, 0.19], [0.14, 0.24, -0.24, 0.44, 0.66, -0.72, 0.18],
        [-0.3, 0.02, 0.02, -0.78, -0.28, 0.02, 0.16], [0.32, 0.04, 0.0, 0.82, -0.14, 0.06, 0.15],
        [-0.2, 0.08, -0.28, -0.62, -0.42, -0.62, 0.18], [0.1, 0.06, -0.3, 0.28, -0.56, -0.68, 0.17],
        [-0.02, 0.36, 0.08, 0.14, 0.78, 0.44, 0.14], [-0.28, 0.24, 0.14, -0.62, 0.52, 0.38, 0.13],
        [0.28, 0.24, 0.14, 0.64, 0.54, 0.34, 0.12],
      ];
      for (let mi = 0; mi < mane.length; mi++) {
        const [ax, ay, az, bx, by, bz, r] = mane[mi];
        hseg([ax, ay, az], [bx, by, bz], r, mi % 3 === 0 ? C.mane2 : C.mane, 0.66, 0.05, 0.12);
      }
      for (const [ax, ay, az, bx, by, bz, r] of [[-0.16, 0.34, -0.02, -0.66, 0.72, -0.14, 0.075], [0.06, 0.4, -0.04, 0.22, 0.86, -0.1, 0.07]]) hseg([ax, ay, az], [bx, by, bz], r, C.mane2, 0.62, 0.05, 0.16);
      // huge ivory horns (in front of the mane), sweeping up/out with dark roots + gold bands
      for (const s of [-1, 1]) {
        const A = [0.18 * s, 0.28, 0.14], B = [0.46 * s, 0.6, 0.22], Cc = [0.72 * s, 0.94, 0.25], D = [0.68 * s, 1.26, 0.38];
        hseg(A, B, 0.18, C.armor3, 0.4, 0.2, 0.1);
        hseg(B, Cc, 0.15, C.horn, 0.34, 0.1, 0.12);
        hseg(Cc, D, 0.085, C.horn, 0.34, 0.1, 0.12);
        hp(T().torus, B[0], B[1], B[2], 0.16, 0.8, 0.16, C.gold, 0.26, 0.9, 0.4, 0, 0, 0.6);
        hp(T().torus, Cc[0], Cc[1], Cc[2], 0.115, 0.8, 0.115, C.gold, 0.26, 0.9, 0.4, 0, 0, 0.8);
        hseg([Cc[0] + 0.02 * s, Cc[1] + 0.1, 0.25], [Cc[0] + 0.16 * s, Cc[1] + 0.38, 0.34], 0.07, C.gold2 || C.gold, 0.24, 0.9, 0.5);
        if (spec.elite) hseg([D[0] + 0.06 * s, D[1] + 0.06, D[2] + 0.02], [D[0] + 0.28 * s, D[1] + 0.34, D[2] + 0.08], 0.06, C.gold, 0.24, 0.9, 0.5);
      }
      // forehead crest + centre gem
      hp(T().torus, 0.02, 0.35, 0.22, 0.17, 0.65, 0.12, C.gold, 0.24, 0.92, 0.4, 0.15);
      hp(T().cone, 0.02, 0.5, 0.24, 0.07, 0.24, C.gold, 0.24, 0.92, 0.45, 0, 0, 0.25);
      hp(T().sphere, 0.02, 0.36, 0.29, 0.075, 0.09, 0.055, C.crimson || C.mane, 0.3, 0.4, 1.8);
      // lower tusks jutting from the jaw
      for (const s of [-1, 1]) {
        hseg([0.15 * s, -0.34, 0.14], [0.22 * s, -0.08, 0.3], 0.055, C.horn, 0.35, 0.15, 0.1);
        hseg([0.27 * s, -0.16, 0.16], [0.32 * s, 0.0, 0.32], 0.04, C.horn, 0.35, 0.15, 0.1);
      }
    } else if (spec.unit === 'raven') {
      hp(T().sphere, -0.02, 0.02, -0.02, 0.38, 0.40, 0.32, C.cloak2, 0.82, 0.03);
      hp(T().sphere, -0.04, -0.16, -0.06, 0.32, 0.24, 0.28, C.cloak, 0.82, 0.03);
      // dark feather cowl behind the head
      hp(T().sphere, -0.1, 0.16, -0.24, 0.46, 0.4, 0.26, C.cloak, 0.84, 0.02);
      // beak: amber-gold crow tengu beak (emerges below the eyes so the mask stays readable)
      hseg([0.02, -0.04, 0.36], [0.16, -0.12, 0.72], 0.13, C.beak, 0.4, 0.14, 0.12);
      hseg([0.16, -0.12, 0.72], [0.34, -0.28, 0.94], 0.055, C.beak, 0.4, 0.14, 0.12);
      hseg([0.02, -0.1, 0.36], [0.2, -0.22, 0.68], 0.085, C.hat2, 0.5, 0.1, 0.02);
      hp(T().sphere, 0.07, 0.0, 0.5, 0.075, 0.05, 0.07, C.beak, 0.25, 0.85, 0.35);
      // wide kasa hat tilted back (raised so the face is clear) + green band + gold crest
      hp(T().cone, -0.06, 0.68, -0.2, 0.82, 0.4, C.hat, 0.55, 0.06, 0.02, -0.36);
      hp(T().torus, -0.06, 0.58, -0.16, 0.72, 0.75, 0.72, C.hat2, 0.55, 0.08, 0.02, -0.36);
      hp(T().torus, -0.06, 0.61, -0.17, 0.5, 0.9, 0.5, C.green, 0.42, 0.2, 0.3, -0.36);
      hp(T().sphere, 0.34, 0.7, 0.16, 0.1, 0.12, 0.06, C.trim, 0.24, 0.9, 0.45);
      hp(T().sphere, 0.29, 0.66, 0.22, 0.06, 0.07, 0.04, C.green, 0.3, 0.3, 1.2);
      // crow feather crest sweeping behind
      const fc = [
        [0.02, 0.72, -0.3, -0.5, 1.18, -0.62, 0.1, C.feather2], [0.16, 0.7, -0.26, -0.24, 1.14, -0.56, 0.085, C.green],
        [0.3, 0.62, -0.28, 0.7, 0.98, -0.62, 0.09, C.cloak], [0.4, 0.5, -0.16, 0.94, 0.68, -0.36, 0.08, C.feather],
        [-0.14, 0.62, -0.34, -0.78, 0.94, -0.72, 0.09, C.cloak2], [0.06, 0.74, -0.16, 0.04, 1.24, -0.32, 0.07, C.green2],
      ];
      for (const [ax, ay, az, bx, by, bz, r, cc] of fc) hseg([ax, ay, az], [bx, by, bz], r, cc, 0.62, 0.06, 0.12);
      // feather tufts at the cheeks
      for (const s of [-1, 1]) {
        hseg([s * 0.32, 0.02, 0.12], [s * 0.62, 0.18, 0.28], 0.1, C.feather, 0.8, 0.03, 0.04);
        hseg([s * 0.34, -0.08, 0.1], [s * 0.66, -0.22, 0.24], 0.085, C.feather2, 0.78, 0.04, 0.1);
        hseg([s * 0.3, 0.18, 0.04], [s * 0.6, 0.34, 0.12], 0.075, C.cloak, 0.84, 0.02, 0.02);
      }
    } else if (spec.unit === 'fox') {
      hp(T().sphere, 0, 0, 0, 0.35, 0.38, 0.29, C.mask, 0.5, 0.1, 0.04);
      hp(T().sphere, 0.02, -0.17, 0.06, 0.26, 0.21, 0.23, C.mask, 0.5, 0.1, 0.04);
      // big fox ears (white with coloured inner + dark tips)
      for (const s of [-1, 1]) {
        hseg([s * 0.22, 0.3, 0.0], [s * 0.4, 0.98, 0.02], 0.2, C.fur, 0.6, 0.04, 0.05);
        hseg([s * 0.24, 0.36, 0.1], [s * 0.38, 0.88, 0.08], 0.115, C.orange, 0.55, 0.08, 0.12);
        hseg([s * 0.4, 0.84, 0.02], [s * 0.44, 1.08, 0.03], 0.07, C.dark, 0.55, 0.08, 0.08);
      }
      // white hair mass + wild locks behind
      hp(T().sphere, -0.06, 0.14, -0.1, 0.42, 0.4, 0.33, C.fur, 0.68, 0.03, 0.05);
      hp(T().sphere, 0.0, 0.3, -0.1, 0.36, 0.26, 0.3, C.fur, 0.68, 0.03, 0.05);
      const fl = [
        [-0.1, 0.36, -0.06, -0.62, 0.8, -0.28, 0.16], [0.08, 0.38, -0.06, 0.55, 0.82, -0.24, 0.15],
        [-0.24, 0.2, -0.14, -0.86, 0.32, -0.42, 0.15], [0.24, 0.22, -0.14, 0.84, 0.36, -0.38, 0.14],
        [-0.16, 0.18, -0.24, -0.5, 0.36, -0.66, 0.15], [0.1, 0.14, -0.26, 0.34, 0.14, -0.72, 0.15],
        [-0.3, 0.04, 0.04, -0.68, -0.32, 0.12, 0.115], [0.32, 0.08, 0.02, 0.68, -0.24, 0.1, 0.11],
        [-0.06, 0.36, 0.1, -0.2, 0.66, 0.38, 0.1], [0.16, 0.36, 0.1, 0.3, 0.62, 0.36, 0.095],
      ];
      for (let i = 0; i < fl.length; i++) { const [ax, ay, az, bx, by, bz, r] = fl[i]; hseg([ax, ay, az], [bx, by, bz], r, i % 4 === 3 ? C.fur2 : C.fur, 0.66, 0.04, 0.05); }
      for (const [ax, ay, az, bx, by, bz, r] of [[-0.08, 0.4, -0.04, -0.5, 0.74, -0.24, 0.06], [0.1, 0.4, -0.02, 0.42, 0.76, -0.2, 0.055]]) hseg([ax, ay, az], [bx, by, bz], r, C.hairHi || C.fur, 0.62, 0.04, 0.12);
      // forehead gold ornament + red cords
      hp(T().sphere, 0.0, 0.44, 0.22, 0.1, 0.1, 0.06, C.trim, 0.26, 0.88, 0.45);
      hp(T().sphere, 0.0, 0.44, 0.27, 0.055, 0.065, 0.035, C.cyan, 0.3, 0.4, 1.6);
      hseg([-0.12, 0.4, 0.18], [-0.32, 0.24, 0.24], 0.035, C.orange, 0.55, 0.06, 0.1);
      hseg([0.12, 0.4, 0.18], [0.32, 0.24, 0.24], 0.035, C.orange, 0.55, 0.06, 0.1);
      if (spec.elite) {
        // 夜叉: dark horns + jagged aura collar
        for (const s of [-1, 1]) {
          const b = [0.18 * s, 0.42, 0.04];
          hseg(b, [b[0] + 0.16 * s, b[1] + 0.46, b[2] + 0.08], 0.11, C.dark, 0.35, 0.3, 0.18);
          hseg([b[0] + 0.1 * s, b[1] + 0.32, b[2] + 0.06], [b[0] + 0.3 * s, b[1] + 0.68, b[2] + 0.14], 0.06, C.orange, 0.3, 0.5, 0.9);
        }
        for (let k = 0; k < 5; k++) { const a = (k - 2) * 0.34; hseg([0.02, 0.5, 0.24], [0.1 + Math.sin(a) * 0.35, 0.78 + Math.cos(a) * 0.16, 0.3], 0.055, C.orange, 0.3, 0.5, 0.9); }
      }
    } else {
      // emperor: long white hair, golden half-mask, crescent-moon crown, floating orbs
      hp(T().sphere, 0, 0, 0, 0.35, 0.38, 0.29, C.skin, 0.66, 0.02);
      hp(T().sphere, 0.02, -0.2, 0.06, 0.27, 0.22, 0.24, C.skin, 0.66, 0.02);
      for (const s of [-1, 1]) hp(T().sphere, s * 0.35, -0.03, -0.01, 0.075, 0.13, 0.09, C.skin, 0.66, 0.02);
      hp(T().sphere, -0.08, 0.16, -0.08, 0.45, 0.42, 0.36, C.hair, 0.54, 0.04, 0.04);
      const el = [
        [-0.12, 0.34, -0.08, -0.84, 0.76, -0.3, 0.17], [0.02, 0.4, -0.06, -0.1, 0.98, -0.2, 0.18],
        [0.16, 0.34, -0.04, 0.66, 0.84, -0.12, 0.16], [-0.26, 0.18, -0.16, -1.02, 0.26, -0.42, 0.16],
        [0.24, 0.2, -0.14, 0.9, 0.36, -0.34, 0.15], [-0.16, 0.24, -0.24, -0.56, 0.56, -0.68, 0.17],
        [0.12, 0.22, -0.26, 0.4, 0.44, -0.7, 0.16], [-0.3, 0.02, 0.02, -0.72, -0.36, 0.08, 0.14],
        [0.32, 0.04, 0.0, 0.72, -0.28, 0.08, 0.135], [-0.2, 0.08, -0.26, -0.68, -0.5, -0.56, 0.17],
        [0.08, 0.06, -0.28, 0.24, -0.56, -0.64, 0.16], [-0.02, 0.4, 0.06, 0.08, 0.74, 0.4, 0.11],
      ];
      for (let i = 0; i < el.length; i++) { const [ax, ay, az, bx, by, bz, r] = el[i]; hseg([ax, ay, az], [bx, by, bz], r, C.hair, 0.54, 0.04, 0.05); }
      for (const [ax, ay, az, bx, by, bz, r] of [[-0.1, 0.4, -0.04, -0.62, 0.74, -0.24, 0.06], [0.08, 0.42, -0.02, 0.44, 0.82, -0.08, 0.058], [-0.22, 0.22, -0.14, -0.86, 0.36, -0.36, 0.05]]) hseg([ax, ay, az], [bx, by, bz], r, C.hairHi, 0.5, 0.03, 0.1);
      // bangs
      hseg([-0.26, 0.38, 0.16], [-0.48, 0.1, 0.36], 0.11, C.hair, 0.54, 0.04, 0.05);
      hseg([0.26, 0.38, 0.16], [0.48, 0.12, 0.35], 0.11, C.hair, 0.54, 0.04, 0.05);
      hseg([-0.3, 0.06, 0.18], [-0.44, -0.3, 0.28], 0.08, C.hair, 0.54, 0.04, 0.05);
      hseg([0.32, 0.08, 0.16], [0.46, -0.26, 0.26], 0.075, C.hair, 0.54, 0.04, 0.05);
      // crescent-moon crown: gold ring partly veiled by a dark topknot
      hp(T().torus, 0, 0.62, -0.08, 0.72, 0.36, 0.72, C.gold, 0.22, 0.92, 0.55, Math.PI / 2);
      hp(T().sphere, 0, 1.02, 0.08, 0.56, 0.34, 0.3, C.hair2, 0.56, 0.04, 0.05);
      hp(T().sphere, 0, 0.94, 0.18, 0.34, 0.2, 0.22, C.hair, 0.56, 0.04, 0.05);
      // crown rays + sun jewel
      for (let k = 0; k < 7; k++) {
        const a = (k / 6 - 0.5) * 2.2;
        const bx = Math.sin(a) * 0.62, by = 0.6 + Math.cos(a) * 0.5;
        hp(T().cone, bx * 1.02, by + 0.18, -0.04, 0.075, 0.42 + (k % 2) * 0.16, C.gold2 || C.gold, 0.2, 0.94, 0.6, 0, 0, Math.sin(a) * 0.6);
        hp(T().sphere, bx * 1.12, by + 0.42, -0.02, 0.07, 0.08, 0.07, C.gold2 || C.gold, 0.18, 0.95, 0.9);
      }
      hp(T().torus, 0, 0.56, 0.06, 0.32, 0.5, 0.28, C.gold2 || C.gold, 0.2, 0.94, 0.65);
      hp(T().sphere, 0.02, 0.42, 0.26, 0.12, 0.14, 0.07, C.gold2 || C.gold, 0.2, 0.92, 0.75);
      hp(T().sphere, 0.02, 0.42, 0.32, 0.065, 0.075, 0.035, C.crimson, 0.3, 0.35, 1.9);
      // floating orbs orbiting the crown
      const orbN = spec.elite ? 7 : 5;
      for (let k = 0; k < orbN; k++) {
        const a = (k / orbN) * TAU + time * 0.6;
        const rr = 0.95 + (k % 2) * 0.22;
        hp(T().sphere, Math.cos(a) * rr, 0.62 + Math.sin(a * 2.0 + k) * 0.34, -0.2 + Math.sin(a) * rr * 0.35, 0.085, 0.1, 0.085, k % 2 ? C.gold2 || C.gold : C.gold, 0.2, 0.35, 2.2 + (spec.elite ? 0.6 : 0));
      }
      // beard/moustache hint + stern jaw
      hseg([0.27, -0.16, 0.1], [0.42, -0.34, 0.16], 0.04, C.hair, 0.5, 0.08, 0.04);
      hseg([0.27, -0.16, -0.1], [0.42, -0.34, -0.16], 0.04, C.hair, 0.5, 0.08, 0.04);
    }

    // fox tails (after torso, before sword)
    if (spec.unit === 'fox') addFoxTails(stage, fi, mb, root, p, hip, time, f);

    // ------ katana ------
    const key = f.attack;
    let edgeCol = spec.edge, trailCol = spec.trail;
    if (key === 'inferno') { edgeCol = hexLin('#ffb347'); trailCol = hexLin('#ffb347'); }
    else if (key === 'tempest') { edgeCol = spec.elite && spec.unit === 'raven' ? hexLin('#d6b6ff') : hexLin('#9dffcf'); trailCol = edgeCol; }
    else if (key === 'glacier') { edgeCol = hexLin('#b8f6ff'); trailCol = edgeCol; }
    else if (key === 'judgment') { edgeCol = hexLin('#fff0b0'); trailCol = edgeCol; }
    else if (key === 'execute') { edgeCol = hexLin('#fff0c0'); trailCol = hexLin('#fff0c0'); }
    else if (key === 'moon') { edgeCol = hexLin('#d6ffff'); trailCol = hexLin('#c8fbff'); }
    else if (key === 'counter') { edgeCol = hexLin('#c8ffff'); trailCol = hexLin('#b8fbff'); }
    else if (key === 'rise' || key === 'cleave') { trailCol = colMix(spec.trail, [1, 1, 1], 0.22); edgeCol = trailCol; }
    else if (key === 'heavy' || key === 'breaker' || key === 'chargeMax') { trailCol = colMix(spec.trail, [1, 0.95, 0.8], 0.25); }
    let glow = 1.0;
    const ta = f.attack ? attacks[f.attack] : null;
    if (f.act === 'attack' && ta) {
      glow += 0.65;
      if (f.age < ta.wind) glow += 0.8 * clamp(f.age / Math.max(0.02, ta.wind), 0, 1);
      else glow += 1.1;
      if (ta.ult) glow += 0.8;
      if (key === 'execute') glow += 0.7;
    }
    if (f.act === 'charge') glow += 2.2 * clamp(f.charge || 0, 0, 1);
    if (f.energy >= 100) glow += 0.45;
    if (f.act === 'block' && f.guardWindow > 0) glow += 0.9;
    if (f.act === 'cast') glow += 0.8;
    if (f.act === 'stun' || f.act === 'down' || f.act === 'hurt') glow *= 0.55;
    const blade = addKatana(stage, f, fi, mb, root, handS.end, p.ang, glow, edgeCol, trailCol);
    // world anchor for cloth & FX
    stepClothFrame(stage, fi, f, root, sk, time, dt);
    addClothGeometry(stage, fi, mb, time);
    // chest/head world positions for VFX
    return {
      blade,
      chest: M4.point(root, [chest[0] + 0.08, chest[1] + 0.05, 0.15]),
      head: M4.point(root, [headC[0], headC[1], headC[2]]),
      hip: M4.point(root, [hip[0], hip[1], hip[2]]),
      hand: M4.point(root, [handS.end[0], handS.end[1], handS.end[2]]),
      root, pose: p, sk, face, scale: sc, glow, edgeCol, trailCol, faceQuad,
    };
  }

  // ============================================================================
  // Procedural anime face atlas (painted with Canvas 2D) + face-quad helper.
  // One 256x256 cell per unit x expression (idle / attack / hurt); mapped onto a
  // depth-tested overlay quad attached to each fighter's head.
  // ============================================================================
  const FACE_UNITS = ['ronin', 'oni', 'oniElite', 'raven', 'ravenElite', 'fox', 'foxElite', 'emperor', 'emperorElite'];
  const FACE_EXPR = ['idle', 'attack', 'hurt'];
  const FACE_DEFS = {
    ronin: { kind: 'human', iris: '#9af8ff', iris2: '#1e9ad8', lash: '#101020', brow: '#dbe6ff', mark: '#22f0dc', accent: '#22f0dc', style: 'hero' },
    oni: { kind: 'oni', iris: '#ffe45c', iris2: '#ff5a1a', lash: '#180a0e', brow: '#2a0a0c', mark: '#ffcf5a', accent: '#ff7a3c', style: 'fierce' },
    oniElite: { kind: 'oni', iris: '#fff4b0', iris2: '#ff4a10', lash: '#140608', brow: '#2a0a0c', mark: '#ffd166', accent: '#ffb347', style: 'fierce', elite: true },
    raven: { kind: 'raven', mask: '#f2ead8', mask2: '#c8c0ae', edge: '#17122c', iris: '#42ffb4', iris2: '#0a8a6a', brow: '#2a2440', mark: '#8a5cff', accent: '#38ffb0' },
    ravenElite: { kind: 'raven', mask: '#e6dcf6', mask2: '#b8a8d8', edge: '#1a1234', iris: '#d0b0ff', iris2: '#6a2ac8', brow: '#2a1c48', mark: '#ffcf6a', accent: '#c3a0ff', elite: true },
    fox: { kind: 'fox', mask: '#fbfdff', mask2: '#d2e4f8', edge: '#1b2448', iris: '#5ae8ff', iris2: '#1a6ad0', brow: '#2a3458', mark: '#ff5a3a', accent: '#62e4ff' },
    foxElite: { kind: 'fox', mask: '#fff0e0', mask2: '#f0c8b8', edge: '#2a1430', iris: '#ffb44a', iris2: '#c84a1a', brow: '#3a1830', mark: '#ff3a5a', accent: '#ffb15c', elite: true },
    emperor: { kind: 'emperor', mask: '#f4d488', mask2: '#c8944a', edge: '#281022', iris: '#fff4b0', iris2: '#ff9020', brow: '#2a1420', mark: '#a11b2e', accent: '#ffe08a' },
    emperorElite: { kind: 'emperor', mask: '#ffe4a0', mask2: '#e0a850', edge: '#1e0c1e', iris: '#ffffff', iris2: '#ff6a10', brow: '#2a1020', mark: '#d01e3a', accent: '#fff0b0', elite: true },
  };

  function faceInk(ctx, w, col) {
    ctx.strokeStyle = col || '#140c18';
    ctx.lineWidth = w;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
  }
  function facePoly(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }
  function faceStar(ctx, x, y, r, n, rot) {
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = rot + (i / (n * 2)) * TAU;
      const rr = i % 2 ? r * 0.43 : r;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  // Anime eye, drawn in local coordinates (side = +1 for the eye on the right side
  // of the face from the viewer's perspective).
  function faceEye(ctx, x, y, w, h, def, expr, side, opts) {
    opts = opts || {};
    const mask = !!opts.mask;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(side, 1);
    if (opts.slant) ctx.rotate(-opts.slant);
    const lid = expr === 1 ? 0.76 : expr === 2 ? 0.5 : 1.0;
    const hh = h * 0.5 * lid;
    if (expr === 2 && !mask) {
      // squeezed-shut hurt eye (><)
      faceInk(ctx, 11, '#160c14');
      ctx.beginPath(); ctx.moveTo(-w * 0.42, -h * 0.2); ctx.lineTo(-w * 0.05, 0); ctx.lineTo(-w * 0.42, h * 0.22); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-w * 0.1, -h * 0.24); ctx.stroke();
      ctx.restore();
      return;
    }
    if (mask) {
      // dark socket + luminous stylised eye
      ctx.fillStyle = def.edge;
      ctx.beginPath(); ctx.ellipse(0, 0, w * 0.58, h * 0.62, 0, 0, TAU); ctx.fill();
      faceInk(ctx, 7, '#0a0812'); ctx.stroke();
      // glowing sclera / iris
      const gr = ctx.createRadialGradient(-w * 0.1, -h * 0.1, 2, 0, 0, Math.max(w, h) * 0.5);
      gr.addColorStop(0, '#ffffff');
      gr.addColorStop(0.34, def.iris);
      gr.addColorStop(0.72, def.iris2);
      gr.addColorStop(1, '#120a18');
      ctx.fillStyle = gr;
      ctx.beginPath();
      if (def.kind === 'fox' || def.kind === 'raven') ctx.ellipse(0, 0, w * 0.42, h * (expr === 1 ? 0.34 : 0.42), 0.1, 0, TAU);
      else ctx.ellipse(0, 0, w * 0.4, h * 0.4, 0, 0, TAU);
      ctx.fill();
      faceInk(ctx, 6, '#0a0812'); ctx.stroke();
      // slit iris / highlight
      ctx.fillStyle = '#0a0812';
      ctx.beginPath(); ctx.ellipse(0, 0, w * 0.1, h * 0.3, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath(); ctx.arc(-w * 0.14, -h * 0.16, w * 0.1, 0, TAU); ctx.fill();
      if (expr === 1) {
        ctx.fillStyle = def.iris;
        ctx.globalAlpha = 0.45;
        ctx.beginPath(); ctx.ellipse(0, 0, w * 0.64, h * 0.56, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      return;
    }
    // sclera
    const inner = -w * 0.5, outer = w * 0.5;
    ctx.beginPath();
    ctx.moveTo(inner, 3);
    ctx.bezierCurveTo(inner + w * 0.14, -hh * 1.12, outer - w * 0.14, -hh * 1.14, outer, -h * 0.08);
    ctx.bezierCurveTo(outer - w * 0.12, hh * 0.9, inner + w * 0.24, hh * 1.05, inner, 3);
    ctx.closePath();
    ctx.fillStyle = '#fffaf0';
    ctx.fill();
    ctx.save();
    ctx.clip();
    // iris
    const r = Math.min(w, h) * (opts.big ? 0.4 : 0.34);
    const ix = w * 0.04, iy = 1;
    const ig = ctx.createLinearGradient(0, iy - r, 0, iy + r);
    ig.addColorStop(0, '#1a1024');
    ig.addColorStop(0.35, def.iris2);
    ig.addColorStop(0.72, def.iris);
    ig.addColorStop(1, '#fff7cc');
    ctx.fillStyle = ig;
    ctx.beginPath(); ctx.ellipse(ix, iy, r, r * 1.06, 0, 0, TAU); ctx.fill();
    faceInk(ctx, 5, '#1a0e18'); ctx.stroke();
    // pupil
    ctx.fillStyle = '#120a16';
    ctx.beginPath(); ctx.ellipse(ix, iy + 1, r * 0.42, r * 0.5, 0, 0, TAU); ctx.fill();
    // highlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(ix - r * 0.42, iy - r * 0.42, r * 0.34, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(ix + r * 0.36, iy + r * 0.36, r * 0.16, 0, TAU); ctx.fill();
    // coloured lower reflection
    ctx.fillStyle = def.iris;
    ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.ellipse(ix + r * 0.1, iy + r * 0.62, r * 0.48, r * 0.26, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
    // upper lash (thick ink, winged outer corner)
    ctx.fillStyle = '#140c16';
    ctx.beginPath();
    ctx.moveTo(inner - w * 0.06, 3);
    ctx.bezierCurveTo(inner + w * 0.1, -hh * 1.3, outer - w * 0.08, -hh * 1.36, outer + w * 0.16, -h * 0.16);
    ctx.bezierCurveTo(outer + w * 0.02, -hh * 0.56, outer - w * 0.2, -hh * 0.78, outer - w * 0.24, -hh * 0.82);
    ctx.bezierCurveTo(inner + w * 0.2, -hh * 0.94, inner + w * 0.04, -hh * 0.42, inner - w * 0.06, 3);
    ctx.closePath();
    ctx.fill();
    // lower lash small tick
    faceInk(ctx, 5, '#211018');
    ctx.beginPath(); ctx.moveTo(outer - w * 0.36, hh * 0.62); ctx.quadraticCurveTo(outer - w * 0.2, hh * 0.86, outer - w * 0.04, hh * 0.74); ctx.stroke();
    // eyelid crease
    faceInk(ctx, 4, 'rgba(60,24,36,0.55)');
    ctx.beginPath(); ctx.moveTo(inner + w * 0.1, -hh * 1.2); ctx.quadraticCurveTo(-w * 0.02, -hh * 1.52, outer - w * 0.12, -hh * 1.28); ctx.stroke();
    ctx.restore();
  }

  function faceBrow(ctx, side, def, expr, mask) {
    const oni = def.kind === 'oni';
    ctx.save();
    ctx.translate(side * (oni ? 62 : 60), oni ? -54 : -60);
    ctx.scale(side, 1);
    ctx.fillStyle = mask ? def.edge : def.brow;
    // angry = inner end low, outer end high (negative canvas rotation)
    let ang = expr === 1 ? -0.44 : expr === 2 ? 0.34 : -0.14;
    if (mask) ang *= 0.85;
    if (oni) ang -= 0.12;
    let y0 = expr === 2 ? -8 : 0;
    ctx.rotate(ang);
    ctx.beginPath();
    if (mask) {
      ctx.moveTo(-44, -4 + y0); ctx.quadraticCurveTo(-10, -16 + y0, 34, -8 + y0);
      ctx.quadraticCurveTo(46, -10 + y0, 48, -2 + y0); ctx.quadraticCurveTo(10, 2 + y0, -44, 9 + y0);
    } else {
      ctx.moveTo(-40, 4 + y0); ctx.quadraticCurveTo(-8, -12 + y0, 36, -4 + y0);
      ctx.quadraticCurveTo(46, -2 + y0, 42, 6 + y0); ctx.quadraticCurveTo(4, 3 + y0, -38, 15 + y0);
    }
    ctx.closePath();
    ctx.fill();
    faceInk(ctx, 4, mask ? '#0a0812' : 'rgba(20,10,20,0.85)');
    ctx.stroke();
    ctx.restore();
  }

  function faceMouth(ctx, def, expr) {
    const kind = def.kind;
    if (kind === 'fox') {
      // painted mask nose + mouth
      ctx.fillStyle = '#1c2030';
      ctx.beginPath(); ctx.moveTo(-13, 36); ctx.quadraticCurveTo(0, 28, 13, 36); ctx.quadraticCurveTo(0, 52, -13, 36); ctx.fill();
      faceInk(ctx, 5, '#0e1220'); ctx.stroke();
      faceInk(ctx, 6, '#261a2a');
      if (expr === 1) {
        ctx.fillStyle = '#3a1020'; ctx.beginPath(); ctx.ellipse(0, 70, 24, 16, 0, 0, TAU); ctx.fill(); faceInk(ctx, 5, '#1a0c14'); ctx.stroke();
        ctx.fillStyle = '#fff8ee'; facePoly(ctx, [[-16, 58], [-8, 58], [-11, 68]]); ctx.fill();
        facePoly(ctx, [[8, 58], [16, 58], [11, 68]]); ctx.fill();
      } else {
        ctx.beginPath(); ctx.moveTo(-24, 62); ctx.quadraticCurveTo(0, 78, 24, 62); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, 52); ctx.lineTo(0, 66); ctx.stroke();
      }
      return;
    }
    if (kind === 'raven') {
      // lower mask edge + small beak base shadow
      faceInk(ctx, 6, def.edge);
      ctx.beginPath(); ctx.moveTo(-40, 42); ctx.quadraticCurveTo(0, 58, 40, 42); ctx.stroke();
      return;
    }
    if (kind === 'emperor') {
      faceInk(ctx, 7, '#2a1020');
      if (expr === 1) {
        ctx.fillStyle = '#3a0e18'; ctx.beginPath(); ctx.ellipse(0, 62, 22, 15, 0, 0, TAU); ctx.fill(); faceInk(ctx, 5, '#160810'); ctx.stroke();
        ctx.fillStyle = '#fff0d8'; ctx.fillRect(-14, 50, 28, 7);
      } else if (expr === 2) {
        faceInk(ctx, 8, '#2a1020'); ctx.beginPath(); ctx.moveTo(-20, 60); ctx.quadraticCurveTo(0, 52, 20, 60); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(-18, 60); ctx.quadraticCurveTo(0, 68, 18, 58); ctx.stroke();
        faceInk(ctx, 4, 'rgba(255,225,170,0.55)'); ctx.beginPath(); ctx.moveTo(-10, 68); ctx.quadraticCurveTo(0, 72, 10, 67); ctx.stroke();
      }
      return;
    }
    if (kind === 'oni') {
      // fanged mouth
      if (expr === 1) {
        ctx.fillStyle = '#3a0a12'; ctx.beginPath(); ctx.moveTo(-36, 52); ctx.quadraticCurveTo(0, 44, 36, 52); ctx.quadraticCurveTo(30, 92, 0, 96); ctx.quadraticCurveTo(-30, 92, -36, 52); ctx.closePath(); ctx.fill();
        faceInk(ctx, 7, '#180608'); ctx.stroke();
        ctx.fillStyle = '#c8281e'; ctx.beginPath(); ctx.ellipse(0, 86, 18, 10, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff6e0';
        facePoly(ctx, [[-26, 54], [-12, 56], [-19, 78]]); ctx.fill();
        facePoly(ctx, [[26, 54], [12, 56], [19, 78]]); ctx.fill();
        facePoly(ctx, [[-8, 54], [0, 55], [-3, 68]]); ctx.fill();
        facePoly(ctx, [[8, 54], [0, 55], [3, 68]]); ctx.fill();
      } else if (expr === 2) {
        ctx.fillStyle = '#2a0810'; ctx.beginPath(); ctx.moveTo(-26, 62); ctx.quadraticCurveTo(0, 52, 26, 62); ctx.quadraticCurveTo(20, 82, 0, 84); ctx.quadraticCurveTo(-20, 82, -26, 62); ctx.closePath(); ctx.fill();
        faceInk(ctx, 6, '#150608'); ctx.stroke();
        ctx.fillStyle = '#fff6e0'; facePoly(ctx, [[-14, 58], [-5, 58], [-9, 72]]); ctx.fill(); facePoly(ctx, [[14, 58], [5, 58], [9, 72]]); ctx.fill();
      } else {
        ctx.fillStyle = '#2a0810'; ctx.beginPath(); ctx.moveTo(-32, 60); ctx.quadraticCurveTo(0, 52, 32, 60); ctx.quadraticCurveTo(24, 80, 0, 83); ctx.quadraticCurveTo(-24, 80, -32, 60); ctx.closePath(); ctx.fill();
        faceInk(ctx, 7, '#150608'); ctx.stroke();
        ctx.fillStyle = '#fff6e0';
        facePoly(ctx, [[-24, 58], [-12, 58], [-18, 80]]); ctx.fill();
        facePoly(ctx, [[24, 58], [12, 58], [18, 80]]); ctx.fill();
        facePoly(ctx, [[-24, 60], [24, 60], [0, 68]]); ctx.fillStyle = '#fff6e0'; ctx.fill();
      }
      return;
    }
    // human (ronin)
    faceInk(ctx, 7, '#3a1418');
    if (expr === 1) {
      ctx.fillStyle = '#3a0c16'; ctx.beginPath(); ctx.moveTo(-26, 58); ctx.quadraticCurveTo(0, 48, 26, 58); ctx.quadraticCurveTo(20, 88, 0, 90); ctx.quadraticCurveTo(-20, 88, -26, 58); ctx.closePath(); ctx.fill();
      faceInk(ctx, 6, '#1c0810'); ctx.stroke();
      ctx.fillStyle = '#fff8ea'; ctx.fillRect(-20, 54, 40, 9);
      ctx.fillStyle = '#c8383a'; ctx.beginPath(); ctx.ellipse(0, 82, 13, 7, 0, 0, TAU); ctx.fill();
    } else if (expr === 2) {
      ctx.fillStyle = '#2e0c14'; ctx.beginPath(); ctx.ellipse(0, 68, 22, 12, 0, 0, TAU); ctx.fill(); faceInk(ctx, 6, '#1c0810'); ctx.stroke();
      ctx.fillStyle = '#fff8ea'; ctx.fillRect(-17, 61, 34, 8);
      faceInk(ctx, 3, '#8a5a52'); ctx.beginPath(); ctx.moveTo(-17, 69); ctx.lineTo(17, 69); ctx.stroke();
    } else {
      // confident smirk
      ctx.fillStyle = '#3a1418';
      ctx.beginPath(); ctx.moveTo(-22, 66); ctx.quadraticCurveTo(6, 78, 30, 58); ctx.quadraticCurveTo(8, 88, -22, 74); ctx.closePath(); ctx.fill();
      faceInk(ctx, 5, '#2a0e14'); ctx.stroke();
      ctx.fillStyle = '#fff8ea'; ctx.fillRect(-14, 68, 24, 5);
    }
  }

  function drawFaceCell(ctx, def, expr) {
    const kind = def.kind;
    // subtle face shading is left to the 3D head; only features are painted here.
    if (kind === 'fox') {
      // full fox mask plate
      const g = ctx.createLinearGradient(0, -110, 0, 110);
      g.addColorStop(0, def.mask); g.addColorStop(0.62, def.mask); g.addColorStop(1, def.mask2);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -112);
      ctx.bezierCurveTo(78, -108, 100, -44, 96, 8);
      ctx.bezierCurveTo(92, 62, 52, 96, 0, 108);
      ctx.bezierCurveTo(-52, 96, -92, 62, -96, 8);
      ctx.bezierCurveTo(-100, -44, -78, -108, 0, -112);
      ctx.closePath();
      ctx.fill();
      faceInk(ctx, 9, def.edge); ctx.stroke();
      // red markings above eyes / cheeks
      ctx.fillStyle = def.mark;
      facePoly(ctx, [[-74, -58], [-26, -68], [-34, -44], [-82, -36]]); ctx.fill();
      facePoly(ctx, [[74, -58], [26, -68], [34, -44], [82, -36]]); ctx.fill();
      ctx.globalAlpha = 0.9;
      facePoly(ctx, [[-92, 18], [-62, 24], [-68, 42], [-96, 38]]); ctx.fill();
      facePoly(ctx, [[92, 18], [62, 24], [68, 42], [96, 38]]); ctx.fill();
      ctx.globalAlpha = 1;
      faceInk(ctx, 5, def.edge);
      ctx.beginPath(); ctx.moveTo(-64, -84); ctx.quadraticCurveTo(0, -104, 64, -84); ctx.stroke();
      // forehead diamond
      ctx.fillStyle = def.accent; facePoly(ctx, [[0, -88], [13, -72], [0, -56], [-13, -72]]); ctx.fill(); faceInk(ctx, 5, def.edge); ctx.stroke();
      // eyes + brows
      for (const s of [-1, 1]) {
        faceEye(ctx, s * 52, -12, 60, 52, def, expr, s, { mask: true });
        faceBrow(ctx, s, def, expr, true);
      }
      // whisker marks
      faceInk(ctx, 5, def.accent);
      for (const s of [-1, 1]) {
        for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(s * (58 + k * 5), 26 + k * 10); ctx.quadraticCurveTo(s * (82 + k * 3), 20 + k * 12, s * (96 - k * 2), 26 + k * 12); ctx.stroke(); }
      }
      faceMouth(ctx, def, expr);
      return;
    }
    if (kind === 'raven') {
      // bone-white tengu mask plate (upper 2/3), lower face is dark hood
      const g = ctx.createLinearGradient(0, -112, 0, 70);
      g.addColorStop(0, def.mask); g.addColorStop(0.7, def.mask); g.addColorStop(1, def.mask2);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -114);
      ctx.bezierCurveTo(86, -110, 104, -40, 94, 22);
      ctx.bezierCurveTo(84, 54, 46, 70, 0, 74);
      ctx.bezierCurveTo(-46, 70, -84, 54, -94, 22);
      ctx.bezierCurveTo(-104, -40, -86, -110, 0, -114);
      ctx.closePath(); ctx.fill();
      faceInk(ctx, 9, def.edge); ctx.stroke();
      // feather / crow markings
      ctx.fillStyle = def.mark;
      facePoly(ctx, [[-80, -70], [-30, -84], [-42, -52], [-88, -40]]); ctx.fill();
      facePoly(ctx, [[80, -70], [30, -84], [42, -52], [88, -40]]); ctx.fill();
      faceInk(ctx, 5, def.edge);
      ctx.beginPath(); ctx.moveTo(-58, -88); ctx.quadraticCurveTo(-20, -102, 0, -100); ctx.quadraticCurveTo(20, -102, 58, -88); ctx.stroke();
      // beak base ridge (the 3D beak sits in front)
      ctx.fillStyle = def.mask2;
      facePoly(ctx, [[0, -6], [26, 22], [0, 60], [-26, 22]]); ctx.fill();
      faceInk(ctx, 6, def.edge); ctx.stroke();
      for (const s of [-1, 1]) {
        faceEye(ctx, s * 54, -16, 62, 54, def, expr, s, { mask: true });
        faceBrow(ctx, s, def, expr, true);
      }
      // crimson / accent eye-corner streaks
      faceInk(ctx, 6, def.accent);
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 88, -4); ctx.lineTo(s * 102, 14); ctx.moveTo(s * 80, 6); ctx.lineTo(s * 92, 26); ctx.stroke(); }
      return;
    }
    if (kind === 'emperor') {
      // golden half-mask + exposed stern mouth
      const g = ctx.createLinearGradient(0, -110, 0, 50);
      g.addColorStop(0, '#fff0b8'); g.addColorStop(0.35, def.mask); g.addColorStop(1, def.mask2);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -112);
      ctx.bezierCurveTo(84, -108, 102, -42, 94, 12);
      ctx.bezierCurveTo(84, 42, 48, 54, 0, 56);
      ctx.bezierCurveTo(-48, 54, -84, 42, -94, 12);
      ctx.bezierCurveTo(-102, -42, -84, -108, 0, -112);
      ctx.closePath(); ctx.fill();
      faceInk(ctx, 9, def.edge); ctx.stroke();
      // crimson sun markings
      ctx.fillStyle = def.mark;
      facePoly(ctx, [[-82, -58], [-34, -74], [-40, -42], [-88, -32]]); ctx.fill();
      facePoly(ctx, [[82, -58], [34, -74], [40, -42], [88, -32]]); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -92); ctx.lineTo(0, -66); ctx.moveTo(-12, -79); ctx.lineTo(12, -79); ctx.strokeStyle = def.mark; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.stroke();
      // gold forehead crest
      ctx.fillStyle = '#fff4c8'; facePoly(ctx, [[0, -78], [16, -58], [0, -38], [-16, -58]]); ctx.fill(); faceInk(ctx, 5, def.edge); ctx.stroke();
      ctx.fillStyle = def.mark; ctx.beginPath(); ctx.arc(0, -58, 5, 0, TAU); ctx.fill();
      for (const s of [-1, 1]) {
        faceEye(ctx, s * 54, -8, 62, 50, def, expr, s, { mask: true });
        faceBrow(ctx, s, def, expr, true);
      }
      // cheek gold lines
      faceInk(ctx, 5, '#c89a4a');
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 66, 34); ctx.quadraticCurveTo(s * 82, 42, s * 86, 58); ctx.stroke(); }
      faceMouth(ctx, def, expr);
      return;
    }
    // human / oni: skin comes from the 3D head; paint brows, eyes, markings, mouth
    const oni = kind === 'oni';
    for (const s of [-1, 1]) {
      if (oni) faceEye(ctx, s * 60, -4, 62, 46, def, expr, s, { big: true, slant: 0.17 });
      else faceEye(ctx, s * 62, -8, 68, 60, def, expr, s, { big: true, slant: 0.06 });
      faceBrow(ctx, s, def, expr, false);
    }
    // nose
    faceInk(ctx, 5, 'rgba(90,36,40,0.75)');
    ctx.beginPath(); ctx.moveTo(3, 26); ctx.lineTo(10, 40); ctx.quadraticCurveTo(2, 46, -7, 41); ctx.stroke();
    if (kind === 'oni') {
      // forehead war paint + cheek stripes
      ctx.fillStyle = def.mark;
      facePoly(ctx, [[0, -92], [17, -66], [0, -40], [-17, -66]]); ctx.fill();
      faceInk(ctx, 5, '#2a0a0c'); ctx.stroke();
      for (const s of [-1, 1]) {
        faceInk(ctx, 8, def.mark);
        ctx.beginPath(); ctx.moveTo(s * 76, 10); ctx.quadraticCurveTo(s * 96, 22, s * 88, 42); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(s * 70, 34); ctx.quadraticCurveTo(s * 84, 44, s * 78, 60); ctx.stroke();
      }
      faceMouth(ctx, def, expr);
      return;
    }
    // ronin: teal forehead mark + cheek blush + headband hint
    ctx.fillStyle = def.accent;
    facePoly(ctx, [[0, -88], [9, -76], [0, -64], [-9, -76]]); ctx.fill();
    faceInk(ctx, 3, '#0c6a68'); ctx.stroke();
    ctx.fillStyle = def.accent;
    facePoly(ctx, [[-30, -92], [-74, -84], [-76, -74], [-30, -80]]); ctx.fill();
    facePoly(ctx, [[30, -92], [74, -84], [76, -74], [30, -80]]); ctx.fill();
    ctx.fillStyle = 'rgba(255,120,110,0.28)';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 70, 40, 22, 12, 0.2 * s, 0, TAU); ctx.fill(); }
    faceMouth(ctx, def, expr);
  }

  function buildFaceAtlas() {
    const cell = 256, cols = 6, rows = 5;
    const c = document.createElement('canvas');
    c.width = cols * cell; c.height = rows * cell;
    const ctx = c.getContext('2d');
    const cells = {};
    FACE_UNITS.forEach((key, ui) => {
      const def = FACE_DEFS[key];
      cells[key] = [];
      for (let ei = 0; ei < 3; ei++) {
        const idx = ui * 3 + ei;
        const cx = (idx % cols) * cell, cy = Math.floor(idx / cols) * cell;
        ctx.save();
        ctx.beginPath(); ctx.rect(cx, cy, cell, cell); ctx.clip();
        ctx.translate(cx + cell / 2, cy + cell / 2);
        drawFaceCell(ctx, def, ei);
        ctx.restore();
        cells[key][ei] = [cx / c.width, cy / c.height, (cx + cell) / c.width, (cy + cell) / c.height];
      }
    });
    return { canvas: c, cells, cell };
  }

  function faceExprFor(f) {
    const a = f && f.act;
    if (a === 'hurt' || a === 'stun' || a === 'down') return 2;
    if (a === 'attack' || a === 'charge' || a === 'cast' || a === 'block' || a === 'recoil' || a === 'perceive') return 1;
    return 0;
  }

  function pushFaceQuad(buf, q) {
    if (!q) return;
    const c = q.corners, uv = q.uv;
    const order = [[0, 0, 1], [1, 2, 1], [2, 2, 3], [0, 0, 1], [2, 2, 3], [3, 0, 3]];
    buf.ensure(30);
    const a = buf.a;
    let o = buf.n;
    for (const [i, u, v] of order) {
      a[o++] = c[i][0]; a[o++] = c[i][1]; a[o++] = c[i][2];
      a[o++] = u === 0 ? uv[0] : uv[2];
      a[o++] = v === 1 ? uv[1] : uv[3];
    }
    buf.n = o;
  }

  // ============================================================================
  // VFX : event choreography, particles, auras, weather, trails and afterimages
  // ============================================================================
  const VC = {
    cyan: HX('#a8fbff'), gold: HX('#ffe08a'), warm: HX('#fff2c8'), red: HX('#ff8a3c'), orange: HX('#ffb04a'),
    violet: HX('#c9a3ff'), green: HX('#6cffc0'), pink: HX('#ff7ab0'), ice: HX('#b8f6ff'), white: [1.0, 0.97, 0.9],
  };
  const HDR = 2.9;
  const wpos = (x, y, z = 0) => [(x - 384) / 38, y / 38, z];
  function fpos(stage, f, height = 2.25) {
    const st = stage.fi && stage.fi[f.id] ? stage.fi[f.id].spec.scale : 1;
    return [(clamp(finite(f.x, 384), 46, 722) - 384) / 38, Math.max(0, f.y || 0) / 38 + height * st * 1.28, 0.25];
  }
  function actorColor(stage, f, key) {
    if (!f) return VC.cyan;
    if (!f.id) {
      if (key === 'execute') return VC.gold;
      if (key === 'counter' || key === 'moon') return colMix(VC.cyan, VC.white, 0.35);
      return VC.cyan;
    }
    const fi = stage.fi && stage.fi[1];
    const spec = fi ? fi.spec : null;
    let c = spec ? spec.trail : VC.orange;
    if (key === 'inferno') c = VC.orange;
    else if (key === 'tempest') c = spec && spec.unit === 'raven' && spec.elite ? VC.violet : VC.green;
    else if (key === 'glacier') c = VC.ice;
    else if (key === 'judgment') c = VC.gold;
    return c;
  }

  function resetFx(stage, keepFighters) {
    stage.parts = [];
    stage.rings = [];
    stage.arcs = [];
    stage.bolts = [];
    stage.flashes = [];
    stage.finisher = null;
    stage.shake = 0;
    stage.flash = 0;
    stage.ca = 0;
    stage.ghosts = [[], []];
    stage.trailPts = [[], []];
    stage.ghostTimers = [0, 0];
    stage.flashGhostTimers = [0, 0];
    if (!keepFighters && stage.fi) {
      for (const fi of stage.fi) {
        fi.pose = null;
        fi.trail = [];
        if (fi.cloth) for (const c of fi.cloth) c.inited = false;
      }
    }
  }

  function initFighterFx(stage, d) {
    const enemyUnit = d.encounter ? d.encounter.unit : 'oni';
    const elite = !!(d.level === 3 || d.level === 4 || d.level === 6 || d.level === 7 ||
      (d.encounter && /雷鸦|狱鬼|夜叉|真/.test(d.encounter.name || '')));
    stage.fi = [0, 1].map((i) => {
      const spec = makeSpec(i === 0 ? 'ronin' : enemyUnit, i === 1 && elite, stage.theme, i === 0);
      const fi = { id: i, spec, mb: new MB(i === 0 ? 9000 : 10000), pose: null, cloth: [], trail: [], ghosts: [], ghostTimer: 0, flashGhostTimer: 0, info: null };
      initCloth(fi, spec);
      return fi;
    });
  }

  // ---- particle helpers --------------------------------------------------------
  function addPart(stage, p) {
    if (stage.parts.length > 560) stage.parts.shift();
    stage.parts.push(p);
  }
  function spawnSparks(stage, x, y, z, color, count, speed = 6, opts = {}) {
    const up = opts.up ?? 1.2, bias = opts.bias ?? 0, hdr = opts.hdr ?? HDR;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU, el = Math.random() * 1.6 - 0.35;
      const sp = speed * (0.35 + Math.random() * 0.95);
      const streak = Math.random() < 0.42;
      addPart(stage, {
        kind: streak ? 'streak' : 'spark', x, y, z,
        vx: Math.cos(a) * sp * (0.6 + Math.random() * 0.7) + bias,
        vy: Math.sin(a) * sp * 0.65 + up * (0.4 + Math.random() * 0.9),
        vz: (Math.random() - 0.5) * sp * 0.8 + 0.6,
        life: 0.16 + Math.random() * 0.3, max: 0, size: 0.09 + Math.random() * 0.22,
        width: 0.045 + Math.random() * 0.075, color: colMul(color, hdr * (0.7 + Math.random() * 0.7)),
        grav: -7.5, drag: 2.3, rot: Math.random() * TAU, spin: (Math.random() - 0.5) * 8, additive: true, alpha: 1,
      });
      stage.parts[stage.parts.length - 1].max = stage.parts[stage.parts.length - 1].life;
    }
  }
  function spawnShards(stage, x, y, z, color, count, speed = 6.5, opts = {}) {
    const bias = opts.bias ?? 0;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = speed * (0.3 + Math.random() * 0.9);
      addPart(stage, {
        kind: 'shard', x, y, z, vx: Math.cos(a) * sp + bias, vy: 1.5 + Math.random() * sp * 0.8, vz: (Math.random() - 0.4) * sp * 0.8 + 0.7,
        life: 0.36 + Math.random() * 0.42, max: 0, size: 0.13 + Math.random() * 0.24,
        color: colMul(color, (opts.hdr ?? 2.4) * (0.75 + Math.random() * 0.6)),
        grav: -13.5, drag: 0.9, rot: Math.random() * TAU, spin: (Math.random() - 0.5) * 14, additive: true, alpha: 1,
      });
      const last = stage.parts[stage.parts.length - 1];
      last.max = last.life;
    }
  }
  function spawnDust(stage, x, z, count, color, opts = {}) {
    const c = color || [0.55, 0.45, 0.4];
    const y = opts.y ?? 0.12;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU, sp = (opts.speed ?? 1.4) * (0.3 + Math.random());
      addPart(stage, {
        kind: 'dust', x: x + (Math.random() - 0.5) * 0.5, y, z: z + (Math.random() - 0.5) * 0.8,
        vx: Math.cos(a) * sp, vy: 0.4 + Math.random() * (opts.up ?? 1.0), vz: Math.sin(a) * sp * 0.65,
        life: 0.45 + Math.random() * 0.55, max: 0, size: 0.35 + Math.random() * 0.55,
        color: colMul(c, 0.8 + Math.random() * 0.5), grav: -0.3, drag: 1.8, rot: Math.random() * TAU, spin: (Math.random() - 0.5) * 2,
        additive: false, alpha: opts.alpha ?? 0.26,
      });
      const last = stage.parts[stage.parts.length - 1];
      last.max = last.life;
    }
  }
  function spawnSmoke(stage, x, y, z, count, color, opts = {}) {
    const c = color || [0.3, 0.26, 0.3];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU, sp = (opts.speed ?? 1.1) * (0.3 + Math.random());
      addPart(stage, {
        kind: 'dust', x: x + (Math.random() - 0.5) * 0.5, y: y + (Math.random() - 0.5) * 0.4, z: z + (Math.random() - 0.3) * 0.7,
        vx: Math.cos(a) * sp, vy: 0.5 + Math.random() * (opts.up ?? 1.2), vz: Math.sin(a) * sp * 0.6,
        life: 0.7 + Math.random() * 0.8, max: 0, size: 0.7 + Math.random() * 0.9,
        color: colMul(c, 0.8 + Math.random() * 0.5), grav: opts.grav ?? 0.6, drag: 1.4, rot: Math.random() * TAU, spin: (Math.random() - 0.5) * 1.5,
        additive: false, alpha: opts.alpha ?? 0.22,
      });
      const last = stage.parts[stage.parts.length - 1];
      last.max = last.life;
    }
  }
  function spawnEmbers(stage, x, y, z, color, count, opts = {}) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU, sp = (opts.speed ?? 1.8) * (0.3 + Math.random());
      addPart(stage, {
        kind: 'ember', x: x + (Math.random() - 0.5) * (opts.spread ?? 1.4), y: y + Math.random() * 0.7, z: z + (Math.random() - 0.5) * 1.2,
        vx: Math.cos(a) * sp, vy: 0.7 + Math.random() * (opts.up ?? 2.2), vz: Math.sin(a) * sp * 0.7,
        life: 0.5 + Math.random() * 1.0, max: 0, size: 0.06 + Math.random() * 0.14,
        color: colMul(color, (opts.hdr ?? 3.2) * (0.6 + Math.random() * 0.8)), grav: opts.grav ?? 1.2, drag: 1.2,
        rot: Math.random() * TAU, spin: 0, additive: true, alpha: 0.9,
      });
      const last = stage.parts[stage.parts.length - 1];
      last.max = last.life;
    }
  }
  function spawnRing(stage, x, y, z, color, r0 = 0.5, r1 = 3.0, life = 0.36, opts = {}) {
    stage.rings.push({ x, y, z, color, r0, r1, life, age: 0, ground: !!opts.ground, width: opts.width ?? 1, seed: Math.random(), strength: opts.strength ?? 1, delay: 0 });
  }
  function spawnArc(stage, x, y, z, color, radius, width, dir, life = 0.18, opts = {}) {
    stage.arcs.push({
      x, y, z, color, radius, width, dir: dir || 1, life, age: 0, strength: opts.strength ?? 1,
      a0: opts.a0 ?? -1.25, a1: opts.a1 ?? 1.15, tilt: opts.tilt ?? 0, yaw: opts.yaw ?? 0, seed: Math.random(),
    });
  }
  function spawnBolt(stage, a, b, color, width = 0.5, life = 0.22, seed = 1, strength = 1) {
    stage.bolts.push({ a, b, color, width, life, age: 0, seed, strength });
  }
  function spawnFlash(stage, x, y, z, color, power = 1, range = 10, life = 0.22) {
    stage.flashes.push({ x, y, z, color, power, range, life, age: 0 });
    if (stage.flashes.length > 6) stage.flashes.shift();
  }
  function kick(stage, shake = 2, flash = 0, ca = 0) {
    stage.shake = Math.max(stage.shake, shake);
    stage.flash = Math.max(stage.flash, flash);
    stage.ca = Math.max(stage.ca, ca);
    if (shake >= 2.6) {
      stage.punch = Math.max(stage.punch || 0, Math.min(4.2, shake * 0.52));
      stage.impact = Math.max(stage.impact || 0, Math.min(0.95, (shake - 1.9) / 3.2));
    }
  }

  // ---- event handler ------------------------------------------------------------
  function handleEvent(stage, name, target, source, data) {
    const d = stage.duel;
    data = data || {};
    if (name === 'reset') { resetFx(stage, false); return; }
    if (name === 'start' || name === 'round' || name === 'over') return;
    if (name === 'finish') { kick(stage, 2.2, 0.06, 0.25); return; }
    if (name === 'awaken') {
      const f = target || (d && d.units[1]);
      const final = !!data.final;
      const col = final ? VC.gold : (stage.theme ? stage.theme.pal.accent : VC.gold);
      resetFx(stage, true);
      if (f) {
        const p = fpos(stage, f, 1.6);
        spawnRing(stage, p[0], 0.12, p[2], col, 0.8, final ? 6.2 : 4.8, 0.75, { ground: true, width: 2, strength: 1.2 });
        spawnRing(stage, p[0], p[1], p[2], col, 0.6, final ? 4.6 : 3.4, 0.55, { strength: 1.1 });
        spawnRing(stage, p[0], p[1] + 0.4, p[2], colMix(col, VC.white, 0.5), 0.4, final ? 3.6 : 2.8, 0.45, { strength: 0.95 });
        spawnSparks(stage, p[0], p[1], p[2], col, final ? 70 : 46, final ? 10 : 7.5, { up: 2.2 });
        spawnShards(stage, p[0], p[1], p[2], col, final ? 22 : 12, 8, { bias: 0 });
        spawnEmbers(stage, p[0], p[1], p[2], col, final ? 30 : 18, { speed: 3.2, up: 3.2 });
        spawnFlash(stage, p[0], p[1], 0.6, col, final ? 0.95 : 0.7, final ? 14 : 11, 0.5);
        spawnBolt(stage, [p[0] - 4.2, 12, -7], [p[0] + 0.4, 0.2, 0.2], col, final ? 1.0 : 0.7, 0.35, 3 + Math.random(), 1.3);
        spawnBolt(stage, [p[0] + 4.6, 12.5, -8], [p[0] - 0.8, 0.2, 0.4], col, final ? 0.8 : 0.55, 0.42, 7 + Math.random(), 1.1);
        spawnSmoke(stage, p[0], 0.4, 0.2, 12, colMul(stage.theme ? stage.theme.pal.stone : [0.3, 0.3, 0.3], 1.2), { speed: 2.2, up: 1.8, alpha: 0.25 });
        kick(stage, final ? 6.2 : 4.2, final ? 0.28 : 0.18, final ? 0.8 : 0.5);
      }
      return;
    }
    if (name === 'cast') {
      const f = target;
      const kind = source || 'wind';
      const hcol = data.color ? HX(data.color) : (stage.theme ? stage.theme.pal.accent : VC.gold);
      if (f) {
        const p = fpos(stage, f, 1.8);
        spawnRing(stage, p[0], 0.1, p[2], hcol, 0.6, 3.6, 0.6, { ground: true, strength: 1.1 });
        spawnRing(stage, p[0], p[1] + 0.2, p[2], hcol, 0.3, 2.2, 0.42, { strength: 0.8 });
        spawnSparks(stage, p[0], p[1], p[2], hcol, 18, 4.5, { up: 1.8 });
        spawnEmbers(stage, p[0], 1.0, p[2], hcol, 12, { speed: 2.2, up: 2.8 });
        spawnFlash(stage, p[0], p[1], 0.6, hcol, 0.7, 8, 0.35);
        kick(stage, 1.4, 0.05, 0.2);
      }
      return;
    }
    if (name === 'eruption') {
      const h = target;
      if (h) {
        const hc = h.color ? HX(h.color) : (stage.theme ? stage.theme.pal.accent : VC.gold);
        const x = (h.x - 384) / 38;
        spawnRing(stage, x, 0.08, 0, hc, 0.4, (h.radius || 40) / 38 * 3.2, 0.42, { ground: true, strength: 1.2 });
        spawnRing(stage, x, 0.5, 0, hc, 0.3, 1.8, 0.3, { strength: 0.8 });
        spawnEmbers(stage, x, 0.4, 0, hc, 12, { speed: 2.6, up: 3.0, spread: (h.radius || 33) / 28 });
        kick(stage, 2.6, 0.09, 0.25);
      }
      return;
    }
    const f = target;
    const fi = f && f.id != null && stage.fi ? stage.fi[f.id] : null;
    const fp = f ? fpos(stage, f, 2.15) : [0, 2, 0];
    const dir = source && source.face ? source.face : f && f.face ? f.face : 1;

    if (name === 'hit') {
      const key = data.key || null;
      const ult = !!data.ult;
      const crit = ult || key === 'counter' || key === 'execute' || data.execute;
      const grab = !!data.grab;
      const big = crit || key === 'chargeMax' || key === 'cleave' || data.guardBreak || data.armor;
      const src = source || null;
      let col = actorColor(stage, src || f, key);
      if (data.hazard) col = stage.theme ? stage.theme.pal.accent : VC.gold;
      if (grab) col = VC.orange;
      if (key === 'execute') col = VC.gold;
      const hx = fp[0] - dir * 0.28, hy = fp[1] + 0.05, hz = 0.35;
      const n = ult ? 26 : grab ? 18 : big ? 20 : 14;
      spawnSparks(stage, hx, hy, hz, col, n, ult ? 9.2 : big ? 7.4 : 5.8, { up: ult ? 1.6 : 1.0, bias: dir * (ult ? 1.7 : 1.1), hdr: ult ? 2.9 : 2.6 });
      if (big || crit) spawnShards(stage, hx, hy, hz, col, ult ? 10 : 7, ult ? 8.0 : 6.2, { bias: dir * 1.4 });
      spawnRing(stage, hx, hy, hz, col, ult ? 0.3 : 0.28, ult ? 2.2 : big ? 2.0 : 1.7, ult ? 0.4 : 0.3, { strength: ult ? 0.9 : 0.8 });
      if (ult) spawnRing(stage, hx, hy, hz, colMix(col, VC.white, 0.5), 0.25, 2.7, 0.44, { strength: 0.65 });
      spawnRing(stage, fp[0], 0.08, 0, col, 0.3, ult ? 2.0 : 1.7, 0.34, { ground: true, strength: 0.7 });
      spawnArc(stage, hx, hy, hz, col, ult ? 1.55 : big ? 1.3 : 1.05, ult ? 0.5 : big ? 0.36 : 0.27, dir, ult ? 0.23 : 0.16, { strength: ult ? 1.05 : 0.9 });
      spawnFlash(stage, hx, hy, hz, col, ult ? 0.55 : big ? 0.5 : 0.38, ult ? 11 : big ? 9 : 7, ult ? 0.28 : 0.2);
      if (grab) {
        spawnArc(stage, hx, hy, 0.4, VC.orange, 1.2, 0.34, dir, 0.16);
        spawnSmoke(stage, fp[0], 0.5, 0.2, 4, [0.4, 0.28, 0.24], { speed: 1.6, up: 1.2, alpha: 0.22 });
      }
      if (crit) {
        stage.finisher = { t: 0, dur: key === 'execute' ? 0.62 : 0.52, dir, color: col, strength: key === 'execute' ? 1.35 : ult ? 1.15 : 0.85 };
        spawnArc(stage, hx, hy, 0.6, col, 1.75, 0.54, dir, 0.27, { a0: -1.5, a1: 1.3, strength: 1.15 });
        stage.cinema = Math.max(stage.cinema || 0, key === 'execute' ? 1.0 : 0.85);
        stage.cinemaColor = col;
      }
      stage.impactColor = col;
      if (src) {
        const sp = fpos(stage, src, 1.9);
        spawnEmbers(stage, sp[0], sp[1], sp[2], col, ult ? 16 : 5, { speed: 2.4, up: 2.6 });
      }
      kick(stage, ult ? 5.0 : data.guardBreak ? 3.8 : big ? 2.8 : 1.5, ult ? 0.11 : crit ? 0.08 : 0.04, ult ? 0.7 : crit ? 0.55 : 0.2);
      return;
    }
    if (name === 'guard') {
      const col = f && f.id ? (stage.theme ? stage.theme.pal.accent : VC.gold) : VC.cyan;
      const gx = fp[0] + (f.face || 1) * 0.32, gy = fp[1] - 0.05;
      spawnSparks(stage, gx, gy, 0.4, colMix(col, VC.gold, 0.5), 14, 4.6, { bias: (f.face || 1) * 1.5, up: 0.9, hdr: 2.6 });
      spawnRing(stage, gx, gy, 0.4, colMix(col, VC.gold, 0.55), 0.25, 1.7, 0.24, { ground: false });
      spawnArc(stage, gx - (f.face || 1) * 0.15, gy + 0.1, 0.45, colMix(col, VC.gold, 0.4), 0.95, 0.2, -(f.face || 1), 0.14, { strength: 0.8 });
      spawnFlash(stage, gx, gy, 0.5, colMix(col, VC.gold, 0.5), 0.5, 7, 0.16);
      kick(stage, 1.4, 0.05, 0.15);
      return;
    }
    if (name === 'parry') {
      const col = VC.cyan;
      const gx = fp[0] + (f.face || 1) * 0.3, gy = fp[1] + 0.05;
      spawnSparks(stage, gx, gy, 0.45, col, 42, 9.5, { up: 1.6 });
      spawnSparks(stage, gx, gy, 0.45, VC.white, 14, 6.5, { up: 1.1, hdr: 4.0 });
      spawnShards(stage, gx, gy, 0.45, col, 14, 8.5, { bias: (f.face || 1) * 1.2 });
      spawnRing(stage, gx, gy, 0.42, col, 0.3, 2.7, 0.42, { strength: 1.15 });
      spawnRing(stage, gx, gy, 0.42, VC.white, 0.22, 3.4, 0.5, { strength: 0.95 });
      spawnRing(stage, fp[0], 0.08, 0, col, 0.35, 2.6, 0.38, { ground: true, strength: 0.9 });
      spawnBolt(stage, [gx - 1.6, gy + 1.4, 0.6], [gx + 1.0, gy - 0.8, 0.7], col, 0.42, 0.26, 11, 1.35);
      spawnBolt(stage, [gx + 0.5, gy + 2.2, 0.4], [gx - 0.9, gy + 0.1, 0.6], VC.white, 0.27, 0.2, 17, 1.2);
      spawnArc(stage, gx, gy, 0.5, col, 1.45, 0.44, f.face || 1, 0.22, { a0: -1.45, a1: 1.35, strength: 1.2 });
      spawnFlash(stage, gx, gy, 0.6, col, 0.8, 12, 0.35);
      spawnEmbers(stage, gx, gy, 0.4, col, 18, { speed: 3.2, up: 2.8 });
      stage.impactColor = col;
      stage.cinema = Math.max(stage.cinema || 0, 0.4);
      stage.cinemaColor = col;
      kick(stage, 4.0, 0.15, 0.65);
      return;
    }
    if (name === 'guardbreak') {
      const col = VC.gold;
      const gx = fp[0], gy = fp[1], gz = 0.3;
      spawnSparks(stage, gx, gy, gz, col, 34, 8.5, { up: 1.4 });
      spawnShards(stage, gx, gy, gz, colMix(col, VC.orange, 0.45), 16, 8, { bias: dir * 1.2 });
      spawnShards(stage, gx, gy, gz, VC.white, 7, 6, { bias: dir });
      spawnRing(stage, gx, gy, gz, col, 0.4, 4.0, 0.4, { strength: 1.3 });
      spawnRing(stage, fp[0], 0.08, 0, col, 0.4, 3.2, 0.36, { ground: true, strength: 1.1 });
      spawnArc(stage, gx, gy + 0.1, gz + 0.2, col, 1.5, 0.46, dir, 0.19, { strength: 1.05 });
      spawnFlash(stage, gx, gy, 0.4, col, 0.7, 10, 0.26);
      spawnSmoke(stage, gx, gy - 0.4, 0.2, 5, [0.42, 0.34, 0.28], { speed: 2.0, up: 1.2, alpha: 0.24 });
      stage.impactColor = col;
      kick(stage, 3.6, 0.12, 0.5);
      return;
    }
    if (name === 'clash') {
      const a = target, b = source;
      const ax = a ? (a.x - 384) / 38 : 0, bx = b ? (b.x - 384) / 38 : 0;
      const mx = (ax + bx) * 0.5, my = 2.35, mz = 0.45;
      spawnSparks(stage, mx, my, mz, VC.gold, 34, 9.2, { up: 1.5 });
      spawnSparks(stage, mx, my, mz, VC.white, 12, 6.5, { up: 1.1, hdr: 4.0 });
      spawnShards(stage, mx, my, mz, VC.gold, 12, 8, {});
      spawnRing(stage, mx, my, mz, VC.gold, 0.4, 4.2, 0.36, { strength: 1.35 });
      spawnRing(stage, mx, 0.08, 0, VC.gold, 0.4, 3.4, 0.34, { ground: true, strength: 1.0 });
      spawnBolt(stage, [ax, my + 0.4, 0.5], [bx, my - 0.2, 0.5], VC.gold, 0.38, 0.24, 23, 1.3);
      spawnArc(stage, mx, my, mz + 0.25, VC.gold, 1.35, 0.38, 1, 0.17, { strength: 1.05 });
      spawnFlash(stage, mx, my, 0.5, VC.gold, 0.6, 9, 0.22);
      stage.impactColor = VC.gold;
      kick(stage, 3.0, 0.1, 0.4);
      return;
    }
    if (name === 'slam') {
      const x = (f.x - 384) / 38;
      spawnRing(stage, x, 0.08, 0, VC.gold, 0.5, 5.4, 0.44, { ground: true, width: 2, strength: 1.4 });
      spawnRing(stage, x, 0.08, 0, VC.white, 0.3, 2.6, 0.3, { ground: true, strength: 1.1 });
      spawnRing(stage, x, 0.4, 0.1, VC.gold, 0.3, 2.4, 0.28, { strength: 0.9 });
      spawnDust(stage, x, 0.2, 14, [0.62, 0.5, 0.42], { speed: 2.7, up: 1.5, alpha: 0.3 });
      spawnShards(stage, x, 0.25, 0.2, VC.gold, 12, 7, { bias: (f.face || 1) * 0.8 });
      spawnSparks(stage, x, 0.3, 0.2, VC.gold, 16, 5.6, { up: 1.6 });
      spawnFlash(stage, x, 0.5, 0.3, VC.gold, 0.55, 8, 0.22);
      kick(stage, 2.8, 0.08, 0.35);
      return;
    }
    if (name === 'jump') {
      const x = (f.x - 384) / 38;
      if (data.air) {
        spawnRing(stage, x, Math.max(0.2, (f.y || 0) / 38 + 0.5), 0, VC.cyan, 0.25, 2.2, 0.28, { ground: false, strength: 0.9 });
        spawnDust(stage, x, 0.1, 3, [0.55, 0.6, 0.68], { speed: 1.0, up: 0.5, alpha: 0.18 });
      } else {
        spawnDust(stage, x, 0.1, 6, [0.55, 0.48, 0.42], { speed: 1.3, up: 0.7, alpha: 0.22 });
        spawnRing(stage, x, 0.07, 0, VC.cyan, 0.3, 1.7, 0.24, { ground: true, strength: 0.6 });
      }
      return;
    }
    if (name === 'land') {
      const x = (f.x - 384) / 38;
      spawnDust(stage, x, 0.1, 8, [0.58, 0.5, 0.44], { speed: 1.8, up: 0.9, alpha: 0.24 });
      spawnRing(stage, x, 0.07, 0, VC.cyan, 0.25, 1.6, 0.22, { ground: true, strength: 0.55 });
      return;
    }
    if (name === 'dash') {
      const x = (f.x - 384) / 38;
      const col = f.id ? (stage.theme ? stage.theme.pal.accent : VC.orange) : VC.cyan;
      spawnDust(stage, x, 0.1, 7, [0.55, 0.52, 0.5], { speed: 2.1, up: 0.8, alpha: 0.22 });
      spawnRing(stage, x, 0.07, 0, col, 0.2, 1.8, 0.22, { ground: true, strength: 0.7 });
      spawnSparks(stage, x, 0.6, 0.2, col, 8, 4.5, { up: 0.6, hdr: 2.2 });
      return;
    }
    if (name === 'feint') {
      const x = (f.x - 384) / 38;
      spawnSmoke(stage, x, 1.2, 0.2, 5, [0.44, 0.4, 0.48], { speed: 1.3, up: 0.7, alpha: 0.22 });
      spawnSparks(stage, x, 1.6, 0.3, [0.55, 0.5, 0.68], 7, 3.2, { up: 0.7, hdr: 1.8 });
      return;
    }
    if (name === 'blink') {
      const x = (f.x - 384) / 38;
      const col = [1.15, 0.72, 1.55];
      spawnRing(stage, x, 1.7, 0.3, col, 0.35, 3.2, 0.36, { strength: 1.2 });
      spawnRing(stage, x, 0.08, 0, col, 0.4, 3.0, 0.34, { ground: true, strength: 1.0 });
      spawnSparks(stage, x, 1.7, 0.3, col, 20, 6, { up: 1.2 });
      spawnEmbers(stage, x, 1.4, 0.2, col, 12, { speed: 2.2, up: 2.2 });
      kick(stage, 1.5, 0.07, 0.35);
      return;
    }
    if (name === 'chargeStart') {
      if (f) {
        const p = fpos(stage, f, 1.8);
        spawnRing(stage, p[0], 0.08, 0, f.id ? (stage.theme ? stage.theme.pal.accent : VC.orange) : VC.cyan, 0.3, 2.4, 0.36, { ground: true, strength: 0.8 });
      }
      return;
    }
    if (name === 'charged') {
      if (f) {
        const p = fpos(stage, f, 2.2);
        spawnRing(stage, p[0], p[1], p[2], VC.gold, 0.2, 2.0, 0.36, { strength: 0.9 });
        spawnEmbers(stage, p[0], p[1], p[2], VC.gold, 14, { speed: 1.8, up: 2.0 });
      }
      return;
    }
    if (name === 'empty') {
      return;
    }
    if (name === 'warning') {
      if (f) {
        const lbl = data.label || '破';
        const col = lbl === '投' ? hexLin('#ff9b6a') : lbl === '突' ? VC.cyan : VC.gold;
        const p = fpos(stage, f, 2.3);
        spawnRing(stage, p[0], p[1] + 0.3, p[2], col, 0.25, 2.0, 0.44, { strength: 1.0 });
        spawnArc(stage, p[0], p[1] + 0.2, 0.4, col, 1.10, 0.17, f.face || 1, 0.3, { a0: 1.0, a1: 2.15, strength: 0.9 });
        if (lbl === '投') spawnRing(stage, p[0], 0.08, 0, col, 0.3, 1.9, 0.36, { ground: true });
      }
      return;
    }
    if (name === 'super') {
      if (f) {
        const col = f.id ? (stage.theme ? stage.theme.pal.accent : VC.orange) : VC.cyan;
        const p = fpos(stage, f, 1.7);
        spawnRing(stage, p[0], 0.08, 0, col, 0.5, 4.6, 0.55, { ground: true, width: 2, strength: 1.3 });
        spawnRing(stage, p[0], p[1], p[2], col, 0.3, 3.4, 0.44, { strength: 1.1 });
        spawnEmbers(stage, p[0], p[1], p[2], col, 24, { speed: 2.3, up: 3.2 });
        spawnSparks(stage, p[0], p[1], p[2], col, 22, 5.2, { up: 2.2 });
        spawnFlash(stage, p[0], p[1], 0.5, col, 0.75, 10, 0.32);
        kick(stage, 2.6, 0.1, 0.45);
      }
      return;
    }
    if (name === 'stagger') {
      const col = VC.gold, src = source;
      const dir2 = src && src.face ? src.face : -1;
      spawnSparks(stage, fp[0], fp[1], 0.4, col, 48, 9.5, { up: 1.8, bias: dir2 * 1.2 });
      spawnSparks(stage, fp[0], fp[1], 0.4, VC.white, 16, 6.5, { up: 1.2, hdr: 4.0 });
      spawnShards(stage, fp[0], fp[1], 0.4, col, 22, 9, { bias: dir2 * 1.2 });
      spawnRing(stage, fp[0], fp[1], 0.4, col, 0.4, 3.6, 0.55, { strength: 1.2 });
      spawnRing(stage, fp[0], 0.08, 0, col, 0.5, 3.4, 0.5, { ground: true, width: 2, strength: 1.05 });
      spawnArc(stage, fp[0], fp[1] + 0.2, 0.5, col, 1.55, 0.44, dir2, 0.23, { strength: 1.0 });
      spawnBolt(stage, [fp[0] - 2.5, 11, -3], [fp[0], fp[1], 0.4], col, 0.55, 0.32, 31, 1.3);
      spawnFlash(stage, fp[0], fp[1], 0.5, col, 0.85, 12, 0.38);
      spawnEmbers(stage, fp[0], 1.0, 0.2, col, 20, { speed: 2.8, up: 2.8 });
      kick(stage, 4.6, 0.18, 0.65);
      return;
    }
    if (name === 'perceive') {
      if (f) {
        const col = VC.cyan;
        spawnRing(stage, fp[0], 0.08, 0, col, 0.35, 3.4, 0.42, { ground: true, width: 2, strength: 1.2 });
        spawnRing(stage, fp[0], fp[1], 0.3, col, 0.25, 2.6, 0.36, { strength: 1.0 });
        spawnSparks(stage, fp[0], fp[1], 0.3, col, 24, 7.5, { up: 1.6 });
        spawnArc(stage, fp[0], fp[1] + 0.1, 0.4, col, 1.6, 0.34, f.face || 1, 0.22, { a0: -0.8, a1: 1.4, strength: 1.1 });
        spawnFlash(stage, fp[0], fp[1], 0.4, col, 0.7, 9, 0.24);
        kick(stage, 2.4, 0.12, 0.65);
      }
      return;
    }
    if (name === 'evade') {
      if (f) {
        const col = VC.cyan;
        spawnRing(stage, fp[0], 0.08, 0, col, 0.3, 2.4, 0.32, { ground: true, strength: 0.9 });
        spawnSparks(stage, fp[0], fp[1] - 0.4, 0.2, col, 12, 4.2, { up: 0.9, hdr: 2.2 });
        spawnSmoke(stage, fp[0], 1.5, 0.1, 3, [0.42, 0.48, 0.55], { speed: 1.2, up: 0.5, alpha: 0.18 });
        kick(stage, 0.8, 0.04, 0.2);
      }
      return;
    }
    if (name === 'execute') {
      // execute can also arrive as a dedicated event
      if (f) {
        const col = VC.gold;
        spawnSparks(stage, fp[0], fp[1], 0.4, col, 44, 10, { up: 1.8 });
        spawnShards(stage, fp[0], fp[1], 0.4, col, 20, 9, {});
        spawnRing(stage, fp[0], fp[1], 0.4, col, 0.4, 5.2, 0.5, { strength: 1.5 });
        spawnRing(stage, fp[0], 0.08, 0, col, 0.4, 4.6, 0.46, { ground: true, strength: 1.3 });
        spawnFlash(stage, fp[0], fp[1], 0.5, col, 1.4, 14, 0.36);
        kick(stage, 5, 0.3, 1.0);
      }
      return;
    }
    if (name === 'tired') {
      if (f) {
        spawnDust(stage, (f.x - 384) / 38, 0.1, 4, [0.5, 0.48, 0.46], { speed: 1.0, up: 0.5, alpha: 0.16 });
      }
      return;
    }
    if (name === 'revive') {
      if (f) {
        const p = fpos(stage, f, 1.8);
        spawnRing(stage, p[0], 0.08, 0, VC.green, 0.4, 3.2, 0.55, { ground: true, strength: 1.1 });
        spawnSparks(stage, p[0], p[1], p[2], VC.green, 22, 4.5, { up: 2.2 });
        spawnEmbers(stage, p[0], 0.8, p[2], VC.gold, 12, { speed: 1.4, up: 2.4 });
        kick(stage, 1.2, 0.05, 0.2);
      }
      return;
    }
    if (name === 'dummyReset') {
      if (f) {
        const p = fpos(stage, f, 1.8);
        spawnRing(stage, p[0], 0.08, 0, VC.gold, 0.3, 2.6, 0.36, { ground: true, strength: 0.85 });
        spawnSparks(stage, p[0], p[1], p[2], VC.gold, 12, 4, { up: 1.4 });
      }
      return;
    }
    if (name === 'finish') {
      kick(stage, 2.2, 0.06, 0.25);
      return;
    }
  }

  // ---- per-frame VFX update ----------------------------------------------------
  function updateFx(stage, d, dt) {
    stage.time += dt;
    const t = stage.time;
    // particles
    for (const p of stage.parts) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy += (p.grav || 0) * dt;
      const dr = Math.exp(-(p.drag || 0) * dt);
      p.vx *= dr; p.vy *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.04) { p.y = 0.04; p.vy = Math.abs(p.vy) * 0.35; p.vx *= 0.7; }
      if (p.spin) p.rot += p.spin * dt;
    }
    stage.parts = stage.parts.filter((p) => p.life > 0);
    for (const r of stage.rings) r.age += dt;
    stage.rings = stage.rings.filter((r) => r.age < r.life);
    for (const a of stage.arcs) a.age += dt;
    stage.arcs = stage.arcs.filter((a) => a.age < a.life);
    for (const b of stage.bolts) b.age += dt;
    stage.bolts = stage.bolts.filter((b) => b.age < b.life);
    for (const f of stage.flashes) f.age += dt;
    stage.flashes = stage.flashes.filter((f) => f.age < f.life);
    for (const list of stage.ghosts) {
      for (const g of list) g.age += dt;
      list.splice(0, list.length, ...list.filter((g) => g.age < g.life));
    }
    for (let i = 0; i < 2; i++) {
      stage.ghostTimers[i] = Math.max(0, stage.ghostTimers[i] - dt);
      stage.flashGhostTimers[i] = Math.max(0, stage.flashGhostTimers[i] - dt);
    }
    if (stage.finisher) {
      stage.finisher.t += dt;
      if (stage.finisher.t >= stage.finisher.dur) stage.finisher = null;
    }
    stage.shake = Math.max(0, stage.shake - dt * (7 + stage.shake * 7));
    stage.flash *= Math.exp(-dt * 8.5);
    stage.ca *= Math.exp(-dt * 4.8);
    stage.punch = (stage.punch || 0) * Math.exp(-dt * 7.0);
    stage.impact = Math.max(0, (stage.impact || 0) - dt * 5.2);
    stage.cinema = Math.max(0, (stage.cinema || 0) - dt * 3.0);
    if (stage.flash < 0.002) stage.flash = 0;
    if (stage.ca < 0.002) stage.ca = 0;
    if (stage.punch < 0.01) stage.punch = 0;
    if (stage.impact < 0.01) stage.impact = 0;
    if (stage.cinema < 0.01) stage.cinema = 0;
    // lightning scheduling
    if (stage.theme && stage.theme.sky.lightning > 0) {
      stage.lightningTimer -= dt;
      if (stage.lightningTimer <= 0 && !stage.lightning) {
        const r = Math.random();
        stage.lightning = { t: 0, dur: 0.44 + Math.random() * 0.12, x: -7 + Math.random() * 14, seed: Math.floor(Math.random() * 9999), power: 0.75 + Math.random() * 0.25 };
        stage.lightningTimer = 2.0 + Math.random() * 2.8;
      }
      if (stage.lightning) {
        stage.lightning.t += dt;
        if (stage.lightning.t > stage.lightning.dur) { stage.lightning = null; stage.lightningTimer = Math.max(stage.lightningTimer, 0.8 + Math.random() * 1.4); }
      }
    }
    // weather particles are deterministic; nothing to update
  }

  function lightningStrength(stage, time) {
    const l = stage.lightning;
    if (!l) return 0;
    const env = l.t < 0.06 ? l.t / 0.06 : Math.max(0, 1 - (l.t - 0.06) / (l.dur - 0.06));
    return env * l.power * (0.72 + 0.28 * Math.sin(time * 63 + l.seed));
  }

  // ---- weather -----------------------------------------------------------------
  function renderWeather(stage, cam, add, alpha, fx, time) {
    const th = stage.theme;
    const type = th.weather;
    const P = th.pal;
    const hi = (n) => hash1(n * 0.731 + 1.37);
    const wrap = (v, lo, hi2) => lo + ((((v - lo) % (hi2 - lo)) + (hi2 - lo)) % (hi2 - lo));
    if (type === 'maple') {
      for (let i = 0; i < 74; i++) {
        const x = wrap(-16 + hi(i * 3 + 1) * 32 + time * (0.6 + hi(i * 5) * 0.8) + Math.sin(time * 0.9 + i) * 1.4, -17, 17);
        const y = wrap(10.4 - ((time * (0.55 + hi(i * 7) * 0.6) + hi(i * 9) * 11) % 11.2), -0.5, 10.8);
        const z = -8 + hi(i * 11) * 13;
        const near = z > 3.0;
        const s = (0.11 + hi(i * 13) * 0.12) * (near ? 2.4 : 1);
        const col = [P.leaf1, P.leaf2, P.leaf3][i % 3];
        alpha.billboard(cam, x, y, z, s * 1.55, s * 1.25, col, 0.78 * smooth(0, 0.6, y + 0.4) * (0.55 + 0.45 * hi(i * 17)), 3, 0, hi(i * 19), time * (0.6 + hi(i * 21) * 1.2) + i + Math.sin(time * 1.3 + i) * 0.8);
      }
      for (let i = 0; i < 12; i++) {
        const x = wrap(-15 + hi(i * 23) * 30 + Math.sin(time * 0.4 + i * 2) * 2, -16, 16);
        const y = wrap((hi(i * 29) * 8 + time * 0.25) % 8, 0.3, 8.6);
        const a = (0.22 + 0.3 * Math.sin(time * 1.7 + i * 2.1)) * 0.55;
        add.billboard(cam, x, y, -4 + hi(i * 31) * 8, 0.035 + hi(i * 37) * 0.05, 0.035 + hi(i * 37) * 0.05, colMul(P.glow, 1.3), Math.max(0, a), 0, 0, 0, 0);
      }
      for (let i = 0; i < 4; i++) {
        const x = -10 + i * 7 + Math.sin(time * 0.2 + i) * 1.5;
        alpha.billboard(cam, x, 1.0 + (i % 2) * 0.5, -10 - i * 1.6, 8 + i, 2.6, P.leaf3, 0.09, 6, 0, hi(i * 41), 0);
      }
    } else if (type === 'bamboo') {
      for (let i = 0; i < 62; i++) {
        const bx = -13 + hi(i * 3 + 1) * 26, bz = -8 + hi(i * 5) * 12, by = 0.8 + hi(i * 7) * 4.8;
        const x = bx + Math.sin(time * (0.3 + hi(i * 9) * 0.3) + i * 1.7) * 1.8;
        const y = by + Math.sin(time * (0.45 + hi(i * 11) * 0.35) + i * 2.3) * 1.1;
        const z = bz + Math.cos(time * 0.3 + i) * 1.0;
        const pulse = 0.35 + 0.65 * Math.max(0, Math.sin(time * (1.0 + hi(i * 13) * 1.4) + i * 2.4));
        const c = i % 4 === 0 ? P.accent : colMix(hexLin('#b8ff8a'), P.glow, 0.3);
        add.billboard(cam, x, y, z, 0.16 + hi(i * 15) * 0.16, 0.16 + hi(i * 15) * 0.16, colMul(c, 3.2), pulse * 0.75, 0, 0, hi(i * 17), 0);
        if (i % 3 === 0) add.billboard(cam, x, y, z, 0.5, 0.5, colMul(c, 0.9), pulse * 0.12, 0, 0, 0, 0);
      }
      for (let i = 0; i < 20; i++) {
        const x = wrap(-16 + hi(i * 21) * 32 + time * 0.7, -17, 17);
        const y = wrap(9.2 - ((time * 0.8 + hi(i * 23) * 9) % 9.5), 0, 9.6);
        const z = -7 + hi(i * 25) * 10;
        alpha.billboard(cam, x, y, z, 0.3 + hi(i * 27) * 0.22, 0.22 + hi(i * 27) * 0.14, P.leaf2, 0.68, 3, 0, hi(i * 29), time * 1.1 + i);
      }
      for (let i = 0; i < 7; i++) {
        const x = -14 + i * 4.5 + Math.sin(time * 0.16 + i) * 1.2;
        alpha.billboard(cam, x, 1.2 + (i % 3) * 0.4, -9 - i * 1.4, 7 + (i % 3) * 2, 2.2, P.leaf3, 0.13, 6, 0, hi(i * 31), 0);
      }
      for (let i = 0; i < 5; i++) {
        const x = -12 + i * 6 + Math.sin(time * 0.2 + i * 2) * 1.6;
        alpha.billboard(cam, x, 3.8 + (i % 2) * 1.1, -8 - i, 8, 3.2, P.glow, 0.055, 6, 0, hi(i * 37), 0);
      }
    } else if (type === 'snow') {
      for (let i = 0; i < 130; i++) {
        const x = wrap(-17 + hi(i * 3 + 1) * 34 + Math.sin(time * (0.35 + hi(i * 5) * 0.25) + i * 1.7) * 1.6 - time * 0.35, -17, 17);
        const y = wrap(10.2 - ((time * (0.7 + hi(i * 7) * 0.8) + hi(i * 9) * 11) % 11), -0.3, 10.6);
        const z = -9 + hi(i * 11) * 14;
        const near = z > 3.5;
        const s = (0.05 + hi(i * 13) * 0.075) * (near ? 2.2 : 1.15);
        alpha.billboard(cam, x, y, z, s, s, [1.0, 0.98, 0.95], 0.62 + 0.3 * hi(i * 15), 4, 0, i, time * 0.7 + i);
      }
      for (let i = 0; i < 24; i++) {
        const x = wrap(-16 + hi(i * 17) * 32 + Math.sin(time * 0.4 + i) * 1.2, -17, 17);
        const y = wrap(9 - ((time * 0.5 + hi(i * 19) * 8) % 9), 0.3, 9.5);
        const a = Math.max(0, Math.sin(time * 1.3 + i * 2.2)) * 0.5;
        add.billboard(cam, x, y, -6 + hi(i * 21) * 10, 0.1, 0.1, colMul(hexLin('#cfe6ff'), 2.2), a, 0, 0, 0, 0);
      }
      for (let i = 0; i < 6; i++) {
        const x = -13 + i * 5 + Math.sin(time * 0.15 + i) * 1.5;
        alpha.billboard(cam, x, 0.9 + (i % 2) * 0.4, -10 - i * 1.5, 8 + i, 2.4, hexLin('#c9dbf2'), 0.13, 6, 0, hi(i * 23), 0);
      }
    } else if (type === 'storm') {
      for (let i = 0; i < 160; i++) {
        const x = wrap(-17 + hi(i * 3 + 1) * 38 - ((time * 7.5 + hi(i * 5) * 5) % 38), -18, 20);
        const y = wrap(11.5 - ((time * (10 + hi(i * 7) * 4) + hi(i * 9) * 12) % 12), -0.5, 11.8);
        const z = -9 + hi(i * 11) * 15;
        add.billboard(cam, x, y, z, 0.055 + hi(i * 13) * 0.04, 1.0 + hi(i * 15) * 0.85, colMul(hexLin('#cfd9ff'), 1.5), 0.2 + hi(i * 17) * 0.22, 11, 0, 0, 0.22 + hi(i * 19) * 0.08);
      }
      for (let i = 0; i < 6; i++) {
        const x = -13 + i * 5 + Math.sin(time * 0.13 + i * 1.4) * 1.2;
        alpha.billboard(cam, x, 0.9 + (i % 2) * 0.5, -10 - i * 1.6, 9 + i, 2.8, hexLin('#5f4f94'), 0.16, 6, 0, hi(i * 21), 0);
      }
      for (let i = 0; i < 4; i++) add.billboard(cam, -12 + i * 8, 0.3, -10 - i, 10, 2.2, colMul(hexLin('#7a68b8'), 0.8), 0.09, 6, 0, hi(i * 23), 0);
    } else if (type === 'embers') {
      for (let i = 0; i < 96; i++) {
        const x = wrap(-16 + hi(i * 3 + 1) * 32 + Math.sin(time * (0.6 + hi(i * 5) * 0.6) + i * 2.1) * 1.5 + time * 0.5, -17, 17);
        const y = wrap(0.2 + ((time * (0.7 + hi(i * 7) * 1.0) + hi(i * 9) * 9) % 9.5), 0.1, 9.8);
        const z = -8 + hi(i * 11) * 12;
        const fl = 0.35 + 0.65 * Math.max(0, Math.sin(time * (2.0 + hi(i * 13) * 2.2) + i * 3.1));
        const c = i % 5 === 0 ? hexLin('#ffe08a') : i % 3 === 0 ? hexLin('#ff7a2a') : hexLin('#ffb04a');
        add.billboard(cam, x, y, z, 0.07 + hi(i * 15) * 0.14, 0.07 + hi(i * 15) * 0.14, colMul(c, 3.4), fl * (0.55 + 0.3 * hi(i * 17)), 0, 0, 0, 0);
        if (i % 4 === 0) add.billboard(cam, x, y, z, 0.55, 0.55, colMul(c, 0.9), fl * 0.16, 0, 0, 0, 0);
      }
      for (let i = 0; i < 18; i++) {
        const x = wrap(-15 + hi(i * 21) * 30 - time * 0.4, -17, 17);
        const y = wrap(9.2 - ((time * 0.55 + hi(i * 23) * 8) % 9.4), 0, 9.7);
        const z = -6 + hi(i * 25) * 10;
        alpha.billboard(cam, x, y, z, 0.13 + hi(i * 27) * 0.12, 0.09 + hi(i * 27) * 0.08, hexLin('#9a7a66'), 0.5, 3, 0, hi(i * 29), time * 1.6 + i);
      }
      for (let i = 0; i < 7; i++) {
        const x = -13 + i * 4.4 + Math.sin(time * 0.2 + i) * 1.2;
        alpha.billboard(cam, x, 1.1 + (i % 2) * 0.5, -8.5 - i * 1.2, 7 + i, 3.0, hexLin('#5c3a30'), 0.16, 6, 0, hi(i * 31), 0);
      }
    } else if (type === 'motes') {
      for (let i = 0; i < 86; i++) {
        const x = wrap(-16 + hi(i * 3 + 1) * 32 + Math.sin(time * (0.35 + hi(i * 5) * 0.35) + i * 1.9) * 1.6, -17, 17);
        const y = wrap(0.2 + ((time * (0.28 + hi(i * 7) * 0.35) + hi(i * 9) * 9.5) % 9.6), 0.1, 9.9);
        const z = -8 + hi(i * 11) * 12;
        const pulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(time * (1.0 + hi(i * 13) * 1.8) + i * 2.6), 2.0);
        const c = i % 4 === 0 ? hexLin('#fff6d0') : i % 3 === 0 ? hexLin('#ffc45c') : hexLin('#ffe08a');
        const s = 0.06 + hi(i * 15) * 0.13;
        if (i % 3 === 0) add.billboard(cam, x, y, z, s * 3.0, s * 3.0, colMul(c, 2.8), pulse * 0.7, 2, 0, i, time * 0.4 + i);
        else add.billboard(cam, x, y, z, s, s, colMul(c, 3.0), pulse * 0.75, 0, 0, 0, 0);
      }
      for (let i = 0; i < 5; i++) {
        const x = -12 + i * 6 + Math.sin(time * 0.2 + i * 1.7) * 1.6;
        alpha.billboard(cam, x, 0.9 + (i % 2) * 0.4, -10 - i * 1.6, 8 + i, 2.6, hexLin('#b49ac4'), 0.12, 6, 0, hi(i * 21), 0);
      }
    } else if (type === 'abyss') {
      for (let i = 0; i < 34; i++) {
        const x = wrap(-15 + hi(i * 3 + 1) * 30 + Math.sin(time * 0.5 + i) * 1.8, -17, 17);
        const y = wrap(0.2 + ((time * (0.5 + hi(i * 5) * 0.7) + hi(i * 7) * 8) % 8.6), 0.1, 9.0);
        const z = -8 + hi(i * 9) * 12;
        const c = i % 2 ? hexLin('#ff5a8a') : hexLin('#7fe8ff');
        const fl = 0.4 + 0.6 * Math.max(0, Math.sin(time * (1.7 + hi(i * 11) * 2) + i));
        add.billboard(cam, x, y, z, 0.07 + hi(i * 13) * 0.13, 0.07 + hi(i * 13) * 0.13, colMul(c, 3.2), fl * 0.7, 0, 0, 0, 0);
      }
      for (let i = 0; i < 22; i++) {
        const x = wrap(-16 + hi(i * 15) * 32 + Math.sin(time * 0.3 + i) * 1.2, -17, 17);
        const y = wrap(9.4 - ((time * (0.55 + hi(i * 17) * 0.4) + hi(i * 19) * 9) % 9.6), 0, 9.8);
        const z = -7 + hi(i * 21) * 11;
        const c = i % 3 === 0 ? hexLin('#8fe8ff') : i % 3 === 1 ? hexLin('#d8c3c8') : hexLin('#ff8ab8');
        if (i % 3 === 0) add.billboard(cam, x, y, z, 0.14 + hi(i * 23) * 0.12, 0.14 + hi(i * 23) * 0.12, colMul(c, 2.6), 0.5 + 0.3 * Math.sin(time * 2 + i), 2, 0, i, time + i);
        else alpha.billboard(cam, x, y, z, 0.12 + hi(i * 23) * 0.12, 0.09 + hi(i * 23) * 0.08, c, 0.56, 3, 0, hi(i * 25), time * 1.3 + i);
      }
      for (let i = 0; i < 7; i++) {
        const x = -13 + i * 4.4 + Math.sin(time * 0.17 + i) * 1.4;
        alpha.billboard(cam, x, 1.0 + (i % 3) * 0.4, -9 - i * 1.4, 8 + (i % 3) * 2, 2.8, hexLin('#7a3a88'), 0.16, 6, 0, hi(i * 29), 0);
      }
    } else if (type === 'stars') {
      for (let i = 0; i < 92; i++) {
        const x = wrap(-16 + hi(i * 3 + 1) * 32 + Math.sin(time * (0.3 + hi(i * 5) * 0.3) + i * 1.7) * 1.8 + time * 0.35, -17, 17);
        const y = wrap(0.2 + ((time * (0.25 + hi(i * 7) * 0.4) + hi(i * 9) * 9.5) % 9.6), 0.1, 9.9);
        const z = -8 + hi(i * 11) * 12;
        const pulse = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(time * (1.1 + hi(i * 13) * 1.6) + i * 2.4), 2.0);
        const c = i % 5 === 0 ? hexLin('#ffffff') : i % 3 === 0 ? hexLin('#ffd86a') : hexLin('#fff0b8');
        const s = 0.08 + hi(i * 15) * 0.16;
        add.billboard(cam, x, y, z, s * 3.2, s * 3.2, colMul(c, 2.8), pulse * 0.85, 2, 0, i, time * 0.5 + i);
        if (i % 5 === 0) add.billboard(cam, x, y, z, s * 1.2, s * 1.2, colMul(c, 3.6), pulse, 0, 0, 0, 0);
      }
      for (let i = 0; i < 6; i++) {
        const x = -13 + i * 5 + Math.sin(time * 0.15 + i * 1.6) * 1.5;
        alpha.billboard(cam, x, 0.8 + (i % 2) * 0.4, -10 - i * 1.5, 9 + i, 2.8, hexLin('#cfc2e8'), 0.13, 6, 0, hi(i * 21), 0);
      }
    }
    // far storm / celestial lightning bolts
    if (stage.lightning) {
      const l = stage.lightning;
      const k = lightningStrength(stage, time);
      if (k > 0.02) {
        const c = th.key === 'celestial' ? VC.gold : hexLin('#d8c8ff');
        const x = l.x;
        drawBoltQuads(add, cam, [x - 2.2, 15.5, -20], [x - 0.4, 0.1, -18], c, 0.85, 0.85 * k, l.seed, time);
        drawBoltQuads(add, cam, [x + 1.2, 15.5, -22], [x + 2.6, 2.0, -19], c, 0.5, 0.65 * k, l.seed + 3, time);
        drawBoltQuads(add, cam, [x - 0.4, 9.5, -18], [x - 3.4, 3.2, -17], c, 0.42, 0.55 * k, l.seed + 7, time);
        add.billboard(cam, x - 0.5, 9, -18, 11, 11, colMul(c, 2.0), 0.24 * k, 0, 0, 0, 0);
      }
    }
    // ambient lantern / architectural glows
    if (stage.envGlows) {
      for (let i = 0; i < stage.envGlows.length; i++) {
        const g = stage.envGlows[i];
        const fl = 0.82 + 0.18 * Math.sin(time * (1.3 + i * 0.3) + i * 2.1);
        add.billboard(cam, g.pos[0], g.pos[1], g.pos[2], g.size, g.size, colMul(g.col, 2.1), g.a * fl, 0, 0, i, 0);
      }
    }
  }

  // ---- auras, runes and charged states -----------------------------------------
  function renderAuras(stage, d, cam, add, fx, time) {
    const th = stage.theme;
    const accent = th ? th.pal.accent : VC.gold;
    for (let i = 0; i < 2; i++) {
      const f = d.units[i];
      const fi = stage.fi && stage.fi[i];
      if (!f || !fi) continue;
      const spec = fi.spec;
      const x = (clamp(finite(f.x, 384), 46, 722) - 384) / 38;
      const y0 = Math.max(0, f.y || 0) / 38;
      const gy = 0.07;
      const isEnemy = f.id === 1;
      const col = isEnemy ? (spec.elite ? colMix(accent, VC.gold, 0.35) : colMix(spec.aura, accent, 0.35)) : VC.cyan;
      // low health / awakened boss aura
      if (isEnemy && (d.awake || d.enrage)) {
        const fin = !!d.enrage;
        const ac = fin ? colMix(VC.gold, accent, 0.35) : accent;
        add.ground(x, 0, 4.4 + (fin ? 1.2 : 0), 4.4 + (fin ? 1.2 : 0), gy, colMul(ac, 1.6), 0.5 + 0.15 * Math.sin(time * 2.2), 7, 1, 0.4 + i * 0.3, 0);
        add.billboard(cam, x, y0 + 2.2, -0.15, fin ? 7.5 : 5.8, fin ? 7.5 : 5.8, colMul(ac, 1.2), fin ? 0.3 : 0.2, 0, 0, 0, 0);
        const n = fin ? 22 : 13;
        for (let k = 0; k < n; k++) {
          const a = time * (0.9 + k * 0.03) + k * 2.39996;
          const rr = 1.1 + 0.5 * Math.sin(time * 1.7 + k);
          const yy = y0 + 0.4 + ((time * (1.6 + (k % 5) * 0.25) + k * 0.37) % (fin ? 5.8 : 4.4));
          const bb = 0.12 + 0.28 * Math.max(0, Math.sin(time * 2.3 + k * 1.3));
          add.billboard(cam, x + Math.cos(a) * rr, yy, -0.2 + Math.sin(a) * rr * 0.5, 0.18 + bb * 0.5, 0.18 + bb * 0.5, colMul(fin ? VC.gold : ac, 2.8), 0.5 + 0.3 * bb, k % 3 === 0 ? 2 : 0, 0, k, time + k);
        }
        if (fin) {
          for (let k = 0; k < 3; k++) {
            const a = time * 1.1 + k * 2.1;
            add.billboard(cam, x + Math.cos(a) * 1.6, y0 + 2.4 + Math.sin(a * 1.7) * 0.8, 0.3, 1.4, 1.4, colMul(VC.gold, 1.8), 0.16, 1, 0, k, a);
          }
        }
      } else if (isEnemy && f.energy >= 100) {
        add.ground(x, 0, 3.4, 3.4, gy, colMul(spec.aura, 1.6), 0.35, 7, 1, 0.2 + i, 0);
      }
      // energy ready glow for the player
      if (!isEnemy && f.energy >= 99.5 && f.act !== 'down') {
        add.ground(x, 0, 3.0, 3.0, gy, colMul(VC.gold, 1.7), 0.32 + 0.12 * Math.sin(time * 3.2), 7, 1, 0.7, 0);
        add.billboard(cam, x, y0 + 1.7, 0.15, 4.4, 4.4, colMul(VC.gold, 1.2), 0.13, 0, 0, 0, 0);
        for (let k = 0; k < 7; k++) {
          const yy = y0 + 0.8 + ((time * (0.8 + k * 0.1) + k * 0.7) % 3.2);
          const a = time * 0.8 + k * 1.9;
          add.billboard(cam, x + Math.cos(a) * (0.7 + k * 0.06), yy, 0.2 + Math.sin(a) * 0.35, 0.11, 0.11, colMul(VC.gold, 3.0), 0.6 * Math.max(0, Math.sin(time * 2 + k)), 0, 0, k, 0);
        }
      }
      // charge-up: gathering vortex + rune
      if (f.act === 'charge') {
        const p = clamp(f.charge || 0, 0, 1);
        const c = isEnemy ? spec.aura : VC.cyan;
        add.ground(x, 0, 3.0 + p * 1.6, 3.0 + p * 1.6, gy, colMul(c, 1.8), 0.35 + 0.35 * p, 7, p, 0.15 + i, 0);
        add.billboard(cam, x, y0 + 1.9, 0.2, 3.6 + p * 2.4, 3.6 + p * 2.4, colMul(c, 1.6), 0.2 + 0.22 * p, 0, 0, 0, 0);
        for (let k = 0; k < 22; k++) {
          const a = time * (3.4 + p * 2.4) + k * 0.85;
          const rr = (0.45 + 0.75 * ((k / 22 + time * 0.3) % 1)) * (0.7 + p * 0.9);
          const yy = y0 + 0.4 + ((k * 0.37 + time * (0.9 + p * 1.6)) % (2.9 + p * 1.2));
          add.billboard(cam, x + Math.cos(a) * rr, yy, 0.25 + Math.sin(a) * rr * 0.55, 0.12 + p * 0.12, 0.12 + p * 0.12, colMul(k % 2 ? c : VC.white, 2.8), 0.5 + 0.4 * p, k % 3 === 0 ? 2 : 0, 0, k, a);
        }
        if (p > 0.85) add.billboard(cam, x, y0 + 2.3, 0.4, 4.8, 4.8, colMul(VC.white, 2.0), 0.12 + 0.1 * Math.sin(time * 22), 0, 0, 0, 0);
      }
      // attack windup aura: armour / warn / ult
      if (f.act === 'attack' && f.attack) {
        const a = attacks[f.attack];
        if (a && f.age < a.wind + a.live * 0.4 && (a.armor || a.ult || a.warn || a.execute)) {
          const k = clamp(f.age / Math.max(0.02, a.wind), 0, 1);
          const c = isEnemy ? (spec.elite ? colMix(accent, VC.gold, 0.3) : spec.aura) : (a.ult ? VC.cyan : VC.gold);
          if (a.ult) {
            add.ground(x, 0, 4.4, 4.4, gy, colMul(c, 1.8), 0.35 + 0.25 * k, 7, k, 0.6, 0);
            add.billboard(cam, x, y0 + 2.0, 0.15, 4.4 + 1.6 * k, 4.4 + 1.6 * k, colMul(c, 1.7), 0.18 + 0.15 * k, 0, 0, 0, 0);
            for (let j = 0; j < 18; j++) {
              const a2 = time * 3.2 + j * 0.6;
              const rr = 0.8 + 0.8 * ((j / 18 + time * 0.5) % 1);
              add.billboard(cam, x + Math.cos(a2) * rr, y0 + 0.8 + ((j * 0.41 + time * 1.8) % 3.2), 0.2 + Math.sin(a2) * 0.4, 0.12, 0.12, colMul(c, 2.8), 0.55 * k, j % 2 ? 2 : 0, 0, j, a2);
            }
          } else {
            add.billboard(cam, x, y0 + 1.7, 0.1, 2.4 + 1.0 * k, 2.4 + 1.0 * k, colMul(c, 1.5), 0.16 + 0.18 * k, 0, 0, 0, 0);
            for (let j = 0; j < 8; j++) {
              const a2 = time * 2.4 + j * 0.8;
              add.billboard(cam, x + Math.cos(a2) * 0.85, y0 + 2.6 + Math.sin(time * 2.5 + j) * 0.6, 0.1 + Math.sin(a2) * 0.4, 0.1, 0.34, colMul(c, 2.4), 0.35 + 0.35 * k, 2, 0, j, 0);
            }
          }
        }
      }
      // guard sparkle
      if (f.act === 'block' && f.guardWindow > 0) {
        const gx = x + (f.face || 1) * 0.55, gyy = y0 + 2.15;
        add.billboard(cam, gx, gyy, 0.35, 1.1, 1.1, colMul(isEnemy ? spec.aura : VC.cyan, 2.4), 0.45 + 0.25 * Math.sin(time * 22), 1, 0.4, 0, 0);
        add.billboard(cam, gx, gyy, 0.35, 2.2, 2.2, colMul(isEnemy ? spec.aura : VC.cyan, 1.3), 0.16, 0, 0, 0, 0);
      }
      // casting: rune under foot + orb at raised hand
      if (f.act === 'cast') {
        const c = isEnemy ? accent : VC.cyan;
        add.ground(x, 0, 4.0, 4.0, gy, colMul(c, 1.8), 0.5 + 0.18 * Math.sin(time * 4), 7, 0.7, 0.33 + i, 0);
        add.billboard(cam, x, y0 + 2.9, 0.4, 1.2 + 0.25 * Math.sin(time * 6), 1.2 + 0.25 * Math.sin(time * 6), colMul(c, 2.6), 0.6, 0, 0, 0, 0);
        for (let j = 0; j < 12; j++) {
          const a2 = time * 2.6 + j * 0.9;
          add.billboard(cam, x + Math.cos(a2) * (1.0 + 0.2 * Math.sin(time + j)), y0 + 1.2 + ((j * 0.43 + time * 1.4) % 2.8), 0.3 + Math.sin(a2) * 0.5, 0.1, 0.1, colMul(c, 2.8), 0.65, j % 2 ? 2 : 0, 0, j, a2);
        }
      }
      // posture-broken: circling stars
      if (f.act === 'stun' && f.staggered > 0) {
        add.ground(x, 0, 3.6, 3.6, gy, colMul(VC.gold, 1.8), 0.5, 7, 1, 0.5, 0);
        for (let j = 0; j < 6; j++) {
          const a2 = time * 4.2 + j * 1.05;
          add.billboard(cam, x + Math.cos(a2) * 0.85, y0 + 3.1 + Math.sin(a2 * 2 + time * 3) * 0.22, 0.3 + Math.sin(a2) * 0.4, 0.32, 0.32, colMul(VC.gold, 3.4), 0.85, 2, 0, j, a2);
        }
        add.billboard(cam, x, y0 + 2.1, 0.1, 3.0, 3.0, colMul(VC.gold, 1.3), 0.22 + 0.1 * Math.sin(time * 10), 0, 0, 0, 0);
      }
      // downed: low dust
      if (f.act === 'down') {
        add.billboard(cam, x, 0.25, 0.1, 2.4, 1.0, [0.16, 0.1, 0.12], 0.3, 6, 0, 0.2, 0);
      }
    }
  }

  // ---- trails & afterimages -----------------------------------------------------
  function sampleTrail(stage, f, fi, time) {
    const info = fi.info;
    if (!info) return;
    const trail = stage.trailPts[f.id];
    let active = false, life = 0.16, strength = 1;
    if (f.act === 'attack' && f.attack && attacks[f.attack]) {
      const a = attacks[f.attack];
      if (f.age >= a.wind - 0.03 && f.age <= a.wind + a.live + 0.13) {
        active = true;
        life = a.ult ? 0.22 : a.execute ? 0.2 : 0.13;
        strength = a.ult ? 1.35 : a.execute ? 1.25 : a.key === 'counter' ? 1.15 : 1;
      }
    }
    if (active) {
      // only record while the blade is actually sweeping (prevents a held pose from
      // stacking dozens of sprites into a white blob)
      const last = trail[trail.length - 1];
      const tp = info.blade.tip;
      const moved = !last || Math.hypot(tp[0] - last.tip[0], tp[1] - last.tip[1], tp[2] - last.tip[2]) > 0.07;
      if (moved) {
        trail.push({ base: info.blade.base, mid: info.blade.mid, tip: info.blade.tip, t: time, life, color: info.trailCol, strength });
        if (trail.length > 16) trail.shift();
      }
    }
    while (trail.length && time - trail[0].t > trail[0].life) trail.shift();
  }
  function buildTrails(stage, add, cam, time, ink) {
    const inkC = ink || add;
    // Slash trails: a bold ink-outlined crescent slash during the live window plus a
    // chain of comet sprites following the blade tip.
    for (let fi2 = 0; fi2 < 2; fi2++) {
      const pts = stage.trailPts[fi2];
      if (pts.length < 2) continue;
      const f0 = stage.duel && stage.duel.units ? stage.duel.units[fi2] : null;
      if (f0 && f0.act === 'attack' && f0.attack && attacks[f0.attack]) {
        const atk = attacks[f0.attack];
        const inLive = f0.age >= atk.wind - 0.015 && f0.age <= atk.wind + atk.live + 0.05;
        if (inLive) {
          const first = pts[0], last = pts[pts.length - 1];
          const dx = last.tip[0] - first.tip[0], dy = last.tip[1] - first.tip[1];
          const len = Math.hypot(dx, dy);
          if (len > 0.4) {
            const mx = (first.tip[0] + last.tip[0]) * 0.5, my = (first.tip[1] + last.tip[1]) * 0.5;
            const mz = (first.tip[2] + last.tip[2]) * 0.5 + 0.24;
            const ang = Math.atan2(dy, dx);
            const col = last.color, white = [1, 1, 1];
            const pop = 0.82 + 0.3 * clamp((f0.age - atk.wind) / Math.max(0.02, atk.live), 0, 1);
            const sm = Math.min(1.22, Math.sqrt(last.strength));
            const w = Math.min(3.2, 1.0 + len * 1.0) * pop * sm;
            const h = Math.min(2.2, 0.68 + len * 0.5) * pop * sm;
            inkC.billboard(cam, mx, my, mz, w * 1.1, h * 1.1, [0, 0, 0], 0.86, 12, 0, 0.2, ang);
            add.billboard(cam, mx, my, mz + 0.02, w * 0.94, h * 0.94, colMul(col, 1.3), 0.72, 12, 0, 0.4, ang);
            add.billboard(cam, mx, my, mz + 0.03, w * 0.66, h * 0.62, colMix(colMul(col, 1.45), white, 0.18), 0.62, 12, 0, 0.6, ang);
            add.billboard(cam, mx, my, mz + 0.04, w * 0.26, h * 0.18, white, 0.12, 12, 0, 0.8, ang);
            // ink brush speed-lines trailing behind the swing
            const rr = prng(fi2 * 31 + 7);
            for (let k = 0; k < 4; k++) {
              const off = (k - 1.5) * 0.34;
              const px = mx - Math.sin(ang) * off * w * 0.7, py = my + Math.cos(ang) * off * h * 0.7;
              inkC.billboard(cam, px - Math.cos(ang) * w * 0.42, py - Math.sin(ang) * w * 0.42, mz - 0.02, w * 0.7, 0.12 + rr() * 0.06, [0, 0, 0], 0.66, 17, 0.6, k, ang + Math.PI);
              add.billboard(cam, px - Math.cos(ang) * w * 0.38, py - Math.sin(ang) * w * 0.38, mz, w * 0.5, 0.08 + rr() * 0.04, colMix(col, white, 0.6), 0.7, 17, 0.4, k, ang + Math.PI);
            }
          }
        }
      }
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const fa = Math.max(0, 1 - (time - a.t) / a.life), fb = Math.max(0, 1 - (time - b.t) / b.life);
        if (fa <= 0.005 || fb <= 0.005) continue;
        const col = b.color;
        const white = [1.0, 0.98, 0.94];
        const steps = 2;
        for (let k = 0; k < steps; k++) {
          const t = k / steps;
          const tip = vlerp(a.tip, b.tip, t);
          const f = lerp(fa, fb, t);
          const sz = (0.28 + 0.34 * f) * Math.min(1.25, b.strength);
          // soft wide halo + hot core along the tip path
          add.billboard(cam, tip[0], tip[1], tip[2], sz * 2.1, sz * 2.1, colMul(colMix(col, white, 0.1), 1.05), 0.055 * f, 0, 0, 0, 0);
          add.billboard(cam, tip[0], tip[1], tip[2], sz * 1.0, sz * 1.0, colMix(colMul(col, 1.45), white, 0.22), 0.3 * f, 2, 0, i + k, i * 0.7 + k);
        }
        // a glowing edge stroke from mid to tip
        const midS = vlerp(a.mid, b.mid, 0.5);
        add.billboard(cam, midS[0], midS[1], midS[2], 0.32 * b.strength, 0.32 * b.strength, colMul(colMix(col, white, 0.2), 1.2), 0.1 * (fa + fb) * 0.5, 0, 0, 0, 0);
      }
      // bright spark at the current tip
      const last = pts[pts.length - 1];
      add.billboard(cam, last.tip[0], last.tip[1], last.tip[2], 0.32, 0.32, colMix(colMul(last.color, 1.8), [1, 1, 1], 0.45), 0.3, 2, 0, 1, 0.4);
      add.billboard(cam, last.tip[0], last.tip[1], last.tip[2], 0.8, 0.8, colMul(last.color, 1.0), 0.06, 0, 0, 0, 0);
    }
  }
  function captureGhost(stage, f, fi, time, tint, alpha0, life) {
    const src = fi.mb.buf.a;
    const count = fi.mb.buf.n;
    if (!count) return;
    const verts = count / 13;
    const raw = new Float32Array(verts * 6);
    for (let i = 0, o = 0; i < count; i += 13, o += 6) {
      raw[o] = src[i];
      raw[o + 1] = src[i + 1];
      raw[o + 2] = src[i + 2];
      raw[o + 3] = src[i + 6];
      raw[o + 4] = src[i + 7];
      raw[o + 5] = src[i + 8];
    }
    const list = stage.ghosts[f.id];
    list.push({ raw, tint, alpha0, life, age: 0 });
    if (list.length > 3) list.shift();
  }
  function captureGhosts(stage, f, fi, time, dt) {
    if (!fi.info || f.act === 'down' || f.act === 'cast') return;
    const spec = fi.spec;
    let hot = false;
    let tint = f.id ? colMix(spec.trail, VC.gold, 0.15) : colMix(VC.cyan, VC.white, 0.2);
    if (f.act === 'dash') hot = true;
    if (f.act === 'perceive') hot = true;
    if (f.act === 'attack' && f.attack && attacks[f.attack]) {
      const a = attacks[f.attack];
      // every strike leaves a smear silhouette through the live window (readable arcs)
      if (f.age >= a.wind - 0.02 && f.age <= a.wind + a.live + 0.06) hot = true;
      tint = colMix(spec.trail, VC.white, a.ult || a.attack === 'execute' ? 0.16 : 0.05);
    }
    if (f.act === 'charge' && f.charge > 0.72) hot = true;
    stage.ghostTimers[f.id] = Math.max(0, stage.ghostTimers[f.id] - dt);
    if (hot && stage.ghostTimers[f.id] <= 0) {
      captureGhost(stage, f, fi, time, tint, f.id ? 0.065 : 0.08, f.act === 'dash' ? 0.12 : 0.085);
      stage.ghostTimers[f.id] = 0.08;
    }
    stage.flashGhostTimers[f.id] = Math.max(0, stage.flashGhostTimers[f.id] - dt);
    if (f.glow > 0.015 && stage.flashGhostTimers[f.id] <= 0) {
      captureGhost(stage, f, fi, time, [0.95, 0.82, 0.6], 0.026 + Math.min(0.026, f.glow * 0.3), 0.04);
      stage.flashGhostTimers[f.id] = 0.07;
    }
  }
  function buildGhostBatch(stage, buf) {
    buf.reset();
    for (let i = 0; i < 2; i++) {
      for (const g of stage.ghosts[i]) {
        const k = 1 - g.age / g.life;
        const fade = Math.pow(Math.max(0, k), 1.6) * g.alpha0 * 0.9;
        const raw = g.raw;
        buf.ensure(raw.length);
        const a = buf.a;
        let o = buf.n;
        for (let j = 0; j < raw.length; j += 6) {
          a[o++] = raw[j]; a[o++] = raw[j + 1]; a[o++] = raw[j + 2];
          a[o++] = (raw[j + 3] * 0.05 + g.tint[0] * 0.95) * fade;
          a[o++] = (raw[j + 4] * 0.05 + g.tint[1] * 0.95) * fade;
          a[o++] = (raw[j + 5] * 0.05 + g.tint[2] * 0.95) * fade;
        }
        buf.n = o;
      }
    }
  }

  // Quad-only lightning: a chain of glowing stars + soft halos along a jagged path.
  function drawBoltQuads(add, cam, a, b, color, width, alpha, seed = 1, time = 0) {
    const r = prng(seed * 91 + 7);
    const n = 15;
    let lx = 0, lz = 0;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const env = Math.sin(t * PI);
      const jx = (r() - 0.5) * 2.4 * env + lx * 0.2;
      const jz = (r() - 0.5) * 1.4 * env + lz * 0.2;
      lx = jx; lz = jz;
      const x = lerp(a[0], b[0], t) + jx * width;
      const y = lerp(a[1], b[1], t) + (r() - 0.5) * 0.18 * env;
      const z = lerp(a[2], b[2], t) + jz * width;
      const flick = 0.7 + 0.3 * Math.sin(time * 41 + i * 2.3 + seed);
      const w = width * (3.0 + 2.0 * env);
      add.billboard(cam, x, y, z, w * 1.0, w * 1.0, colMul(colMix(color, VC.white, 0.2), 1.9), alpha * flick * 0.95, 2, 0, i + seed, i * 0.7 + seed);
      add.billboard(cam, x, y, z, w * 3.4, w * 3.4, colMul(color, 1.0), alpha * 0.28, 0, 0, 0, 0);
      if (i % 4 === 1) {
        add.billboard(cam, x + (r() - 0.5) * 1.4, y - 0.4, z, w * 0.7, w * 0.7, colMul(color, 2.0), alpha * 0.5, 2, 0, i, 0.5);
      }
    }
  }

  // ---- build transient VFX (rings, arcs, bolts, particles) -----------------------
  function renderTransient(stage, d, cam, add, alpha, fx, time, ink) {
    const dbg = stage.debug || {};
    const inkC = ink || alpha;
    // rings
    if (!dbg.rings) for (const r of stage.rings) {
      const p = clamp(r.age / r.life, 0, 1);
      const e = 1 - (1 - p) ** 2;
      const rad = lerp(r.r0, r.r1, e);
      const fade = Math.pow(1 - p, 1.3) * r.strength;
      if (r.ground) {
        add.ground(r.x, r.z, rad * 2.5, rad * 2.5, 0.065 + (r.width || 1) * 0.01, colMul(r.color, 1.55), 0.78 * fade, 8, p, r.seed, 0);
        add.ground(r.x, r.z, rad * 1.4, rad * 1.4, 0.07, colMul(r.color, 1.0), 0.22 * fade, 0, 0, r.seed, 0);
      } else {
        add.billboard(cam, r.x, r.y, r.z, rad * 2.5, rad * 2.5, colMul(r.color, 1.7), 0.8 * fade, 1, p, r.seed, 0);
        add.billboard(cam, r.x, r.y, r.z, rad * 1.35, rad * 1.35, colMul(r.color, 1.0), 0.2 * fade, 0, 0, 0, 0);
      }
    }
    // bold anime slash arcs: ink outline -> saturated crescent -> white hot core + speed lines
    if (!dbg.arcs) for (const a of stage.arcs) {
      const p = clamp(a.age / a.life, 0, 1);
      const fade = Math.pow(1 - p, 1.2) * a.strength;
      const pop = 0.82 + 0.32 * p;
      const ang = a.dir > 0 ? -0.58 : Math.PI + 0.58;
      const cx = a.x + a.dir * 0.16, cy = a.y + 0.15;
      const big = a.strength >= 0.9;
      // ink underlay (slightly larger, crisp dark contour)
      inkC.billboard(cam, cx - a.dir * 0.05, cy + 0.04, a.z + 0.02, a.radius * 3.05 * pop, a.radius * 2.45 * pop, [0, 0, 0], 0.82 * Math.min(1, fade), 12, 0, a.seed + 0.2, ang);
      if (big) {
        // ink splat + radiating brush speed-lines
        inkC.billboard(cam, a.x, a.y, a.z + 0.01, a.radius * 2.5, a.radius * 2.5, [0, 0, 0], 0.62 * fade, 16, 0, a.seed, a.seed * 3.1);
        const rr = prng(a.seed * 97 + 3);
        for (let k = 0; k < 6; k++) {
          const aa = a.dir > 0 ? -1.6 + k * 0.52 + (rr() - 0.5) * 0.2 : Math.PI + 1.6 - k * 0.52 + (rr() - 0.5) * 0.2;
          const dd = a.radius * (1.15 + rr() * 0.9);
          const lx = a.x + Math.cos(aa) * dd, ly = a.y + Math.sin(aa) * dd;
          inkC.billboard(cam, lx, ly, a.z + 0.03, a.radius * (1.3 + rr() * 1.1), 0.14 + rr() * 0.09, [0, 0, 0], 0.7 * fade, 17, 0.65, a.seed + k, aa);
          add.billboard(cam, lx, ly, a.z + 0.05, a.radius * (0.9 + rr() * 0.8), 0.1 + rr() * 0.06, colMix(a.color, VC.white, 0.45), 0.58 * fade, 17, 0.4, a.seed + k, aa);
        }
      }
      add.billboard(cam, cx, cy, a.z + 0.02, a.radius * 2.8 * pop, a.radius * 2.25 * pop, colMul(a.color, 0.8), 0.07 * fade, 0, 0, 0, 0);
      add.billboard(cam, cx, cy, a.z + 0.06, a.radius * 2.1 * pop, a.radius * 1.7 * pop, colMul(a.color, 1.15), 0.46 * fade, 12, 0, a.seed, ang);
      add.billboard(cam, cx, cy, a.z + 0.08, a.radius * 1.55 * pop, a.radius * 1.22 * pop, colMix(colMul(a.color, 1.35), VC.white, 0.12), 0.36 * fade, 12, 0, a.seed + 0.4, ang);
    }
    // bolts (chain of additive sparks)
    if (!dbg.bolts) for (const b of stage.bolts) {
      const p = clamp(b.age / b.life, 0, 1);
      const fade = Math.pow(1 - p, 1.15) * b.strength;
      drawBoltQuads(add, cam, b.a, b.b, b.color, b.width * 0.62, fade, b.seed, time);
      drawBoltQuads(add, cam, b.a, b.b, VC.white, b.width * 0.3, fade * 0.8, b.seed + 5, time);
    }
    // impact star / flash lights (anime impact-frame style burst)
    if (!dbg.flashes) for (const fl of stage.flashes) {
      const p = clamp(fl.age / fl.life, 0, 1);
      const fade = Math.pow(1 - p, 1.8) * Math.min(1.25, fl.power);
      add.billboard(cam, fl.x, fl.y, fl.z, 1.8 + 1.2 * fl.power, 1.8 + 1.2 * fl.power, colMul(fl.color, 1.25), fade * 0.15, 0, 0, 0, 0);
      if (fl.power >= 0.45) {
        const sz = 1.8 + 2.2 * fl.power;
        add.billboard(cam, fl.x, fl.y, fl.z + 0.04, sz * (0.72 + 0.5 * p), sz * (0.72 + 0.5 * p), colMix(colMul(fl.color, 1.6), VC.white, 0.28), fade * 0.48, 15, 0, fl.x * 1.7 + fl.y, 0.35 + fl.seed * 0.2);
        inkC.billboard(cam, fl.x, fl.y, fl.z + 0.02, sz * 0.9, sz * 0.9, [0, 0, 0], Math.min(0.75, fade * 0.8), 16, 0, fl.x + fl.y, fl.seed || 1.3);
      }
    }
    // transient particles
    if (!dbg.parts) for (const p of stage.parts) {
      const age = 1 - p.life / p.max;
      const fin = smooth(0, 0.1, age);
      const fout = 1 - smooth(0.68, 1, age);
      const a = fin * fout * (p.alpha ?? 1);
      if (a <= 0.003) continue;
      if (p.kind === 'streak' || p.kind === 'spark') {
        if (!(p.kind === 'streak' ? dbg.streaks : dbg.sparks)) {
          // Fast sparks and their streaks share one additive star sprite (simple, driver-safe).
          const sz = p.size * (p.kind === 'streak' ? 2.8 : 2.2) + (p.kind === 'streak' ? 0.1 : 0);
          add.billboard(cam, p.x, p.y, p.z, sz, sz, p.color, a, 2, 0, p.rot, p.rot);
        }
      } else if (p.kind === 'shard') {
        if (!dbg.shards) {
          inkC.billboard(cam, p.x, p.y, p.z - 0.01, p.size * 2.35, p.size * 2.35, [0, 0, 0], Math.min(0.8, a * 0.85), 5, 0, p.rot, p.rot + 0.3);
          add.billboard(cam, p.x, p.y, p.z, p.size * 2.0, p.size * 2.0, p.color, a, 5, 0, p.rot, p.rot + 0.3);
        }
      } else if (p.kind === 'ember') {
        if (!dbg.embers) add.billboard(cam, p.x, p.y, p.z, p.size * 2.2, p.size * 2.2, p.color, a * (0.6 + 0.4 * Math.sin(time * 20 + p.rot)), 0, 0, 0, 0);
      } else {
        // dust / smoke (alpha blend)
        if (!dbg.dust) {
          const sz = p.size * (0.7 + age * 1.8);
          alpha.billboard(cam, p.x, p.y, p.z, sz * 2.1, sz * 2.1, p.color, a * 0.8, 6, 0, p.rot, p.rot);
        }
      }
    }
  }

  // ============================================================================
  // Trial spells / hazards in 3D — all 15 kinds + telegraphed warnings.
  // Rendered entirely with additive procedural quads (stable on all GPUs).
  // ============================================================================
  function hzBeam(add, cam, x, z, y0, y1, w, col, alpha, seed, time, pr = 1) {
    add.billboard(cam, x, (y0 + y1) * 0.5, z, w, y1 - y0, col, alpha, 13, pr, seed, 0);
  }
  function hzSword(add, cam, x, y, z, w, h, col, alpha, seed, ang = 0) {
    add.billboard(cam, x, y, z, w, h, col, alpha, 14, 0, seed, ang);
  }
  function hzCrescent(add, cam, x, y, z, w, h, col, alpha, seed, ang, pr = 1) {
    add.billboard(cam, x, y, z, w, h, col, alpha, 12, pr, seed, ang);
  }

  function renderHazards(stage, d, cam, add, alpha, fx, time, ink) {
    const th = stage.theme;
    const list = d.hazards || [];
    if (!list.length) return;
    const inkC = ink || alpha;
    for (let idx = 0; idx < list.length; idx++) {
      const h = list[idx];
      const age = finite(h.age, 0), wait = finite(h.wait, 1);
      if (age < -0.06) continue;
      const kind = h.kind || 'wind';
      const base = h.color ? HX(h.color) : (th ? th.pal.accent : VC.gold);
      const x = (clamp(finite(h.x, 384), -80, 900) - 384) / 38;
      const originX = (clamp(finite(h.origin, h.x || 384), 0, 768) - 384) / 38;
      const dir = h.dir || 1;
      const radius = (h.radius || 34) / 38;
      const seed = hash1(idx * 17.3 + 2.1);
      const isSpeed = !!h.speed;
      const isBeam = kind === 'beam';
      const tele = age < wait;
      const t = age - wait;
      const prog = clamp(age / Math.max(0.05, wait), 0, 1);
      const pulse = 0.62 + 0.32 * Math.sin(time * 9.2 + idx * 2.1);
      const white = VC.white;

      // ============ telegraph ==================================================
      if (tele) {
        if (isSpeed) {
          const laneCenter = originX + dir * 10.5;
          inkC.ground(laneCenter, 0, 22.7, 1.75, 0.06, [0, 0, 0], 0.42 + 0.16 * pulse, 10, prog, seed, 0);
          inkC.ground(originX, 0, 3.3, 3.3, 0.062, [0, 0, 0], 0.55, 8, prog, seed + 0.2, 0);
          add.ground(laneCenter, 0, 22, 1.35, 0.064, colMul(base, 1.5), 0.48 + 0.2 * pulse, 10, prog, seed, 0);
          add.ground(originX, 0, 2.8, 2.8, 0.066, colMul(base, 1.6), 0.55, 7, prog, 0.25 + seed, 0);
          if (isBeam) {
            const a = 0.24 + 0.22 * pulse + 0.16 * prog;
            hzBeam(inkC, cam, originX, -0.05, 0.06, 8.9, 4.4, [0, 0, 0], a * 0.7 + 0.2, seed, time);
            hzBeam(add, cam, originX, 0.0, 0.08, 8.8, 3.6, colMul(base, 0.6), a * 0.22, seed, time);
            hzBeam(add, cam, originX, 0.05, 0.08, 8.8, 1.7 + 0.5 * prog, base, a * 0.62, seed + 0.3, time);
            hzBeam(add, cam, originX, 0.08, 0.08, 8.8, 0.38, colMix(base, white, 0.25), a * 0.85, seed + 0.6, time);
            add.ground(originX, 0, 2.4, 2.4, 0.068, colMul(base, 2.0), 0.75, 8, 0.6, seed, 0);
            add.billboard(cam, originX, 4.2, 0.15, 3.4, 8.8, colMul(base, 1.2), 0.12 + 0.07 * pulse, 0, 0, 0, 0);
          } else {
            add.ground(originX + dir * 3.4, 0, 6.4, 0.9, 0.066, colMul(base, 1.9), 0.35 + 0.2 * pulse, 0, 0, 0, 0);
          }
        } else {
          const sz = radius * 2.5;
          inkC.ground(x, 0, sz * 1.12, sz * 1.12, 0.062, [0, 0, 0], 0.58, 8, prog, seed + 0.2, 0);
          inkC.ground(x, 0, sz * 0.94, sz * 0.94, 0.064, [0, 0, 0], 0.36, 7, prog, seed, 0);
          add.ground(x, 0, sz, sz, 0.066, colMul(base, 1.7), 0.9, 7, prog, seed, 0);
          add.ground(x, 0, sz * 0.82, sz * 0.82, 0.068, colMul(base, 1.2), 0.55, 8, prog, seed + 0.3, 0);
          add.ground(x, 0, sz * 1.35, sz * 1.35, 0.063, colMul(base, 0.8), 0.24, 0, 0, seed, 0);
          const bh = kind === 'bolt' || kind === 'chain' ? 8.8 : 6.6;
          const a = 0.26 + 0.2 * pulse + 0.16 * prog;
          hzBeam(inkC, cam, x, 0.02, 0.06, bh + 0.1, 2.0 + 0.6 * prog, [0, 0, 0], a * 0.9, seed, time);
          hzBeam(add, cam, x, 0.0, 0.08, bh, 1.5 + 0.5 * prog, colMul(base, 0.6), a * 0.34, seed, time);
          hzBeam(add, cam, x, 0.04, 0.08, bh, 0.38, colMix(base, white, 0.25), a * 0.8, seed + 0.3, time);
          // descending warning glyph
          const py = 6.5 - prog * 4.1;
          if (kind === 'sword' || kind === 'rain') {
            hzSword(add, cam, x, py, 0.2, 1.1, 3.0, colMul(base, 1.3), 0.78 + 0.2 * pulse, seed, 0.05);
            add.billboard(cam, x, py, 0.3, 2.2, 2.2, colMul(base, 1.4), 0.3, 0, 0, 0, 0);
          } else if (kind === 'star') {
            add.billboard(cam, x, py, 0.22, 1.5, 1.5, colMul(base, 2.4), 0.9, 2, 0, seed, time * 2 + idx);
            add.billboard(cam, x, py, 0.22, 0.7, 0.7, colMul(white, 2.4), 0.75, 0, 0, 0, 0);
          } else if (kind === 'ice' || kind === 'frost' || kind === 'shard') {
            add.billboard(cam, x, py, 0.22, 0.9, 1.5, colMul(colMix(base, white, 0.4), 2.4), 0.82, 5, 0, seed, time * 1.8 + idx);
          } else if (kind === 'lava') {
            add.billboard(cam, x, py * 0.7, 0.22, 1.3, 1.3, colMul(base, 2.6), 0.72, 0, 0, 0, 0);
            add.billboard(cam, x, py * 0.7, 0.22, 0.5, 0.5, colMul(white, 2.2), 0.65, 2, 0, seed, time * 2);
          } else {
            add.billboard(cam, x, py, 0.22, 1.1, 1.1, colMul(base, 2.4), 0.78, 2, 0, seed, time * 2 + idx);
            add.billboard(cam, x, py, 0.22, 2.2, 2.2, colMul(base, 1.1), 0.35, 0, 0, 0, 0);
          }
          for (let k = 0; k < 4; k++) {
            const a2 = time * 1.6 + k * 1.57 + idx;
            add.billboard(cam, x + Math.cos(a2) * radius * 1.2, 0.12 + 0.1 * Math.sin(time * 5 + k), 0.1 + Math.sin(a2) * 0.25, 0.12, 0.12, colMul(base, 3.0), 0.5 + 0.4 * pulse, 2, 0, k, a2);
          }
        }
        continue;
      }

      // ============ active ======================================================
      if (isSpeed && !isBeam) {
        let cc = base, rad = 1.0, hgt = 2.7, tilt = 1.45;
        if (kind === 'wind') { cc = colMix(HX('#6cffba'), base, 0.25); rad = 1.0; hgt = 2.9; }
        else if (kind === 'blade') { cc = colMix(HX('#8dffd4'), base, 0.25); rad = 0.72; hgt = 2.2; tilt = 1.2; }
        else if (kind === 'fire') { cc = colMix(HX('#ff8a2a'), base, 0.2); rad = 1.08; hgt = 3.1; }
        else if (kind === 'eclipse') { cc = colMix(HX('#ffd27a'), base, 0.35); rad = 1.08; hgt = 3.1; }
        else if (kind === 'night') { cc = colMix(HX('#b48cff'), base, 0.35); rad = 1.15; hgt = 3.2; }
        const ang = dir > 0 ? tilt : -tilt;
        const pulseW = 0.88 + 0.12 * Math.sin(time * 22 + idx);
        // ink contour + ground brush ring behind the crescent wave
        inkC.ground(x - dir * 0.4, 0, 4.8 + rad * 2.2, 3.0, 0.062, [0, 0, 0], 0.5, 0, 0, seed, 0);
        inkC.billboard(cam, x, 1.12, 0.08, rad * 5.2, rad * 4.6, [0, 0, 0], 0.82 * pulseW, 12, 0, seed + 0.1, ang);
        add.ground(x - dir * 0.5, 0, 4.2 + rad * 2, 2.6, 0.066, colMul(cc, 1.4), 0.46, 0, 0, seed, 0);
        add.ground(x, 0, 2.8, 2.2, 0.07, colMul(cc, 1.9), 0.45, 8, 0.5, seed, 0);
        add.billboard(cam, x, 1.1, 0.15, rad * 6.0, rad * 5.0, colMul(cc, 0.75), 0.24, 0, 0, 0, 0);
        // layered crescent waves
        hzCrescent(add, cam, x, 1.12, 0.1, rad * 4.8, rad * 4.2, colMul(cc, 1.25), 0.78 * pulseW, seed, ang);
        hzCrescent(add, cam, x, 1.15, 0.16, rad * 3.9, rad * 3.4, colMix(colMul(cc, 1.7), white, 0.18), 0.78 * pulseW, seed + 0.35, ang);
        hzCrescent(add, cam, x, 1.2, 0.22, rad * 3.0, rad * 2.6, colMix(colMul(cc, 2.0), white, 0.42), 0.82 * pulseW, seed + 0.7, ang);
        if (kind === 'blade') {
          hzCrescent(add, cam, x - dir * 0.3, 1.0, 0.18, rad * 3.4, rad * 2.4, colMul(cc, 2.4), 0.8, seed + 1.1, ang);
          hzCrescent(add, cam, x - dir * 0.6, 0.9, 0.12, rad * 2.8, rad * 2.1, colMix(cc, white, 0.5), 0.65, seed + 1.4, ang);
        } else if (kind === 'fire') {
          hzCrescent(add, cam, x - dir * 0.35, 1.3, 0.08, rad * 4.8, rad * 4.0, colMul(HX('#ff5a2a'), 1.3), 0.5, seed + 0.9, ang);
          for (let k = 0; k < 8; k++) {
            const a2 = time * 7 + k * 1.3 + idx;
            add.billboard(cam, x - dir * (0.7 + k * 0.28) + Math.sin(a2) * 0.25, 0.55 + ((k * 0.37 + time * 2.1) % 1.7), 0.15 + Math.cos(a2) * 0.4, 0.28 + 0.18 * Math.sin(a2), 0.28 + 0.18 * Math.sin(a2), colMul(k % 2 ? HX('#ffd27a') : HX('#ff7a2a'), 2.8), 0.72, 0, 0, k, 0);
          }
        } else if (kind === 'night') {
          hzCrescent(add, cam, x - dir * 0.55, 0.92, 0.08, rad * 3.4, rad * 2.6, colMul(HX('#8fe8ff'), 1.8), 0.72, seed + 1.0, ang);
        } else if (kind === 'eclipse') {
          hzCrescent(add, cam, x - dir * 0.35, 0.95, 0.08, rad * 3.2, rad * 2.5, colMul(HX('#c9a3ff'), 1.6), 0.62, seed + 1.0, ang);
        }
        for (let k = 0; k < 6; k++) {
          const a2 = time * 5 + k * 1.9 + idx;
          add.billboard(cam, x - dir * (0.3 + k * 0.32) + Math.sin(a2) * 0.3, 0.7 + ((k * 0.41 + time * 1.7) % 1.9), 0.2 + Math.cos(a2) * 0.45, 0.13, 0.13, colMul(cc, 3.0), 0.68, k % 2 ? 2 : 0, 0, k, a2);
        }
        continue;
      }

      if (isBeam) {
        const cc = base;
        const pb = 0.88 + 0.12 * Math.sin(time * 19 + idx);
        // ink outline curtain + brush ring
        hzBeam(inkC, cam, x, -0.35, 0.05, 9.9, 6.2, [0, 0, 0], 0.5, seed, time);
        inkC.ground(x, 0, 4.9, 4.0, 0.062, [0, 0, 0], 0.55, 0, 0, 0, 0);
        inkC.ground(x, 0, 3.5, 3.5, 0.064, [0, 0, 0], 0.6, 8, 0.5, seed, 0);
        add.ground(x, 0, 4.4, 3.6, 0.066, colMul(cc, 1.8), 0.7, 0, 0, 0, 0);
        add.ground(x, 0, 3.0, 3.0, 0.07, colMul(cc, 2.0), 0.78, 8, 0.5, seed, 0);
        // layered full-height light curtain (kept saturated rather than white)
        hzBeam(add, cam, x, -0.5, 0.06, 9.8, 5.6, colMul(cc, 0.55), 0.12 * pb, seed, time);
        hzBeam(add, cam, x, 0.0, 0.06, 9.8, 3.8, colMul(cc, 0.95), 0.24 * pb, seed + 0.2, time);
        hzBeam(add, cam, x, 0.3, 0.06, 9.8, 2.2, colMul(cc, 1.35), 0.44 * pb, seed + 0.4, time);
        hzBeam(add, cam, x, 0.45, 0.06, 9.9, 1.0, colMul(cc, 1.8), 0.7 * pb, seed + 0.6, time);
        hzBeam(add, cam, x, 0.5, 0.06, 9.9, 0.32, colMix(cc, white, 0.4), 0.92 * pb, seed + 0.8, time);
        add.billboard(cam, x, 4.9, 0.35, 4.8, 10.4, colMul(cc, 1.0), 0.12, 0, 0, 0, 0);
        add.billboard(cam, x, 0.35, 0.3, 3.2, 1.4, colMul(cc, 1.6), 0.3, 0, 0, 0, 0);
        for (let k = 0; k < 14; k++) {
          const yy = 0.3 + ((k * 0.73 + time * 3.2) % 8.6);
          add.billboard(cam, x + Math.sin(k * 2.1 + time * 4) * 0.6, yy, 0.55 + Math.cos(k * 1.7) * 0.25, 0.16, 0.85, colMul(cc, 2.8), 0.72, 11, 0, k, 0);
        }
        continue;
      }

      if (kind === 'ice' || kind === 'frost' || kind === 'shard') {
        const k = smooth(0, 0.16, t) * (1 - smooth(0.28, 0.42, t));
        const cc = kind === 'shard' ? HX('#b8f6ff') : colMix(HX('#8fe8ff'), base, kind === 'frost' ? 0.5 : 0.3);
        inkC.ground(x, 0, radius * 2.9, radius * 2.9, 0.062, [0, 0, 0], 0.55 * k + 0.1, 8, 0.5, seed, 0);
        add.ground(x, 0, radius * 2.7, radius * 2.7, 0.066, colMul(cc, 1.8), 0.8 * k + 0.12, 0, 0, seed, 0);
        add.ground(x, 0, radius * 2.4, radius * 2.4, 0.072, colMul(cc, 2.0), 0.8 * k + 0.08, 8, 0.6, seed, 0);
        add.billboard(cam, x, 0.5, 0.25, 4.4, 4.4, colMul(cc, 1.3), 0.34 * k, 0, 0, 0, 0);
        const spikes = kind === 'shard'
          ? [[-0.34, 2.0, 0.72, 0.16], [0.28, 1.55, 0.6, -0.12], [0.02, 2.5, 0.55, 0.04]]
          : [[-0.42, 3.1, 0.85, 0.2], [0.36, 2.6, 0.78, -0.16], [0.0, 3.6, 0.72, 0.05]];
        spikes.forEach(([ox, sh, sw, lean], si) => {
          const hh = sh * (0.45 + 0.55 * k);
          inkC.billboard(cam, x + ox, hh * 0.5 + 0.1, 0.13 + si * 0.07, sw * 2.25, hh * 1.52, [0, 0, 0], 0.85 * (0.35 + 0.65 * k), 5, 0, seed + si + 0.1, lean);
          add.billboard(cam, x + ox, hh * 0.5 + 0.1, 0.18 + si * 0.07, sw * 1.9, hh * 1.35, colMul(cc, 1.1), 0.66 * (0.35 + 0.65 * k), 5, 0, seed + si, lean);
          add.billboard(cam, x + ox + lean * 0.2, hh * 0.56 + 0.1, 0.25 + si * 0.07, sw * 0.72, hh * 0.95, colMix(colMul(cc, 1.75), white, 0.3), 0.82 * (0.35 + 0.65 * k), 5, 0, seed + si + 0.4, lean);
          add.billboard(cam, x + ox + lean * 0.35, hh * 0.9 + 0.1, 0.28 + si * 0.07, 0.42, 0.42, colMix(colMul(cc, 2.0), white, 0.5), 0.7 * k, 2, 0, si, time * 2 + si);
        });
        for (let si = 0; si < 7; si++) {
          const a2 = si * 1.07 + seed * 5;
          add.billboard(cam, x + Math.cos(a2) * (0.4 + 0.4 * si / 7), 0.2 + ((si * 0.27 + time * 2.2) % 1.5), 0.3 + Math.sin(a2) * 0.4, 0.26, 0.26, colMul(cc, 2.8), (0.6 + 0.3 * Math.sin(time * 12 + si)) * k, 5, 0, si, a2);
        }
        continue;
      }

      if (kind === 'lava') {
        const k = smooth(0, 0.12, t) * (1 - smooth(0.3, 0.42, t));
        const cc = colMix(HX('#ff7a2a'), base, 0.18);
        add.ground(x, 0, radius * 2.9, radius * 2.9, 0.066, colMul(cc, 1.7), 0.75 * k + 0.12, 0, 0, seed, 0);
        add.ground(x, 0, radius * 2.6, radius * 2.6, 0.072, colMul(HX('#ffd27a'), 2.0), 0.8 * k + 0.08, 8, 0.5, seed, 0);
        inkC.billboard(cam, x, 1.8, 0.2, 6.8, 7.4, [0, 0, 0], 0.52 * k, 0, 0, 0, 0);
        add.billboard(cam, x, 1.8, 0.3, 6.0, 6.8, colMul(cc, 1.4), 0.44 * k, 0, 0, 0, 0);
        const hh = 4.2 * (0.55 + 0.45 * k);
        hzBeam(inkC, cam, x, 0.06, 0.06, hh * 1.04, 2.7, [0, 0, 0], 0.8 * k, seed, time);
        hzBeam(add, cam, x, 0.1, 0.08, hh, 2.2, colMul(HX('#ff5a1a'), 0.95), 0.56 * k, seed, time);
        hzBeam(add, cam, x + Math.sin(time * 9 + idx) * 0.14, 0.25, 0.08, hh * 0.86, 1.15, colMul(HX('#ffb347'), 1.15), 0.68 * k, seed + 0.4, time);
        hzBeam(add, cam, x, 0.38, 0.08, hh * 0.68, 0.42, colMul(HX('#ffe08a'), 1.5), 0.82 * k, seed + 0.8, time);
        for (let j = 0; j < 14; j++) {
          const a2 = j * 0.9 + time * 4.0;
          add.billboard(cam, x + Math.sin(a2) * radius * (0.3 + 0.4 * (j / 14)), 0.4 + ((j * 0.37 + time * 3.6) % (2.6 * k + 0.5)), 0.3 + Math.cos(a2) * 0.4, 0.18 + 0.14 * hash1(j + idx * 3), 0.18 + 0.14 * hash1(j + idx * 3), colMul(j % 2 ? HX('#ffd27a') : HX('#ff6a2a'), 3.2), 0.8 * k, j % 3 === 0 ? 2 : 0, 0, j, a2);
        }
        continue;
      }

      if (kind === 'bolt' || kind === 'chain') {
        const k = t < 0.055 ? t / 0.055 : 1 - smooth(0.15, 0.4, t);
        const cc = kind === 'chain' ? colMix(HX('#ff8a3c'), base, 0.3) : colMix(HX('#c9a3ff'), base, 0.25);
        add.ground(x, 0, radius * 2.8, radius * 2.8, 0.066, colMul(cc, 1.9), 0.9 * k + 0.08, 0, 0, seed, 0);
        add.ground(x, 0, radius * 2.5, radius * 2.5, 0.072, colMul(cc, 2.2), 0.85 * k + 0.08, 8, 0.5, seed, 0);
        add.billboard(cam, x, 0.45, 0.25, 5.0, 2.4, colMul(cc, 2.2), 0.55 * k, 0, 0, 0, 0);
        add.billboard(cam, x, 8.8, -0.2, 6.0, 4.0, colMul(cc, 1.5), 0.3 * k, 0, 0, 0, 0);
        hzBeam(inkC, cam, x, 0.0, 0.08, 9.8, 2.2, [0, 0, 0], 0.66 * k, seed, time);
        drawBoltQuads(inkC, cam, [x + 0.5, 10.4, -0.4], [x + 0.1, 0.1, 0.15], [0, 0, 0], 0.72, 0.8 * k, seed * 100 + 9, time);
        hzBeam(add, cam, x, 0.0, 0.1, 9.6, 1.6, colMul(cc, 0.55), 0.12 * k, seed, time);
        drawBoltQuads(add, cam, [x + 0.5, 10.4, -0.4], [x + 0.1, 0.1, 0.15], cc, 0.5, 0.85 * k, seed * 100 + 9, time);
        drawBoltQuads(add, cam, [x - 0.6, 10.2, -0.2], [x - 0.15, 0.1, 0.2], cc, 0.36, 0.72 * k, seed * 100 + 21, time);
        drawBoltQuads(add, cam, [x + 0.2, 8.2, 0.0], [x + 0.9, 0.1, 0.2], colMix(cc, VC.white, 0.35), 0.2, 0.48 * k, seed * 100 + 33, time);
        for (let j = 0; j < 8; j++) {
          const a2 = j * 0.8 + idx;
          add.billboard(cam, x + Math.cos(a2) * (0.4 + 0.4 * j / 8), 0.3 + ((j * 0.31 + time * 4.0) % 1.7), 0.25 + Math.sin(a2) * 0.4, 0.16, 0.6, colMul(cc, 3.0), 0.72 * k, 11, 0, j, 0);
        }
        continue;
      }

      if (kind === 'sword' || kind === 'star' || kind === 'rain') {
        const tActive = clamp(t / 0.34, 0, 1);
        const e = tActive * tActive;
        const k = t < 0.3 ? 1 : 1 - smooth(0.3, 0.42, t);
        const cc = kind === 'star' ? colMix(HX('#8fe8ff'), base, 0.4) : kind === 'rain' ? colMix(HX('#ffd27a'), base, 0.3) : colMix(HX('#ffd27a'), base, 0.35);
        add.ground(x, 0, radius * 2.9, radius * 2.9, 0.066, colMul(cc, 1.8), 0.85 * k, 0, 0, seed, 0);
        add.ground(x, 0, radius * 2.5, radius * 2.5, 0.072, colMul(cc, 2.2), 0.85 * k, 8, 0.5, seed, 0);
        const yDrop = lerp(9.2, 1.0, e);
        const big = kind === 'sword';
        const num = kind === 'rain' ? 4 : kind === 'star' ? 3 : 1;
        inkC.billboard(cam, x, (yDrop + 9.8) * 0.5, 0.03, big ? 2.3 : 1.4, 9.8 - yDrop, [0, 0, 0], 0.6 * k, 13, 0.5, seed, 0);
        add.billboard(cam, x, (yDrop + 9.8) * 0.5, 0.05, big ? 1.8 : 1.1, 9.8 - yDrop, colMul(cc, 0.8), 0.16 * k, 13, 0.5, seed, 0);
        add.billboard(cam, x, (yDrop + 9.8) * 0.5, 0.1, big ? 0.55 : 0.34, 9.8 - yDrop, colMul(cc, 1.6), 0.32 * k, 13, 0.8, seed + 0.4, 0);
        for (let j = 0; j < num; j++) {
          const off = num === 1 ? 0 : (j - (num - 1) / 2) * (kind === 'rain' ? 0.9 : 0.6);
          const yy = yDrop + (j % 2) * 0.7 + 0.3;
          if (kind === 'sword' || kind === 'rain') {
            hzSword(inkC, cam, x + off, yy, 0.18 + j * 0.04, big ? 2.42 : 1.32, big ? 5.95 : 3.85, [0, 0, 0], (big ? 0.9 : 0.8) * k, seed + j, off * 0.16);
            hzSword(add, cam, x + off, yy, 0.2 + j * 0.04, big ? 2.0 : 1.05, big ? 5.4 : 3.4, colMul(cc, big ? 1.65 : 1.4), (big ? 0.95 : 0.88) * k, seed + j, off * 0.16);
            hzSword(add, cam, x + off, yy, 0.25 + j * 0.04, big ? 1.1 : 0.58, big ? 4.6 : 2.8, colMix(colMul(cc, 2.0), white, 0.35), (big ? 0.7 : 0.62) * k, seed + j + 0.5, off * 0.16);
            add.billboard(cam, x + off, yy - 1.0, 0.15, 1.2, 2.6, colMul(cc, 1.3), 0.32 * k, 0, 0, 0, 0);
          } else {
            inkC.billboard(cam, x + off, yy, 0.22, 3.3 + 0.6 * (j % 2), 3.3 + 0.6 * (j % 2), [0, 0, 0], 0.72 * k, 15, 0, j + idx, 0.3 + j * 0.3);
            add.billboard(cam, x + off, yy, 0.25, 2.2 + 0.5 * (j % 2), 2.2 + 0.5 * (j % 2), colMul(cc, 2.1), 0.9 * k, 2, 0, j + idx, time * 3 + j);
            add.billboard(cam, x + off, yy, 0.25, 0.75, 0.75, colMix(colMul(cc, 2.2), white, 0.5), 0.8 * k, 0, 0, 0, 0);
            add.billboard(cam, x + off, yy - 1.2, 0.2, 0.45, 2.8, colMul(cc, 1.7), 0.35 * k, 11, 0, j, 0);
          }
        }
        if (tActive > 0.72) {
          const ik = smooth(0.72, 0.9, tActive) * (1 - smooth(0.92, 1, tActive) * 0.5);
          inkC.billboard(cam, x, 0.55, 0.36, 6.2 * (1 + 0.4 * ik), 3.2 * (1 + 0.4 * ik), [0, 0, 0], 0.78 * ik * k, 16, 0, seed, 0.5);
          inkC.billboard(cam, x, 1.0, 0.38, 4.2 * (1 + 0.4 * ik), 4.2 * (1 + 0.4 * ik), [0, 0, 0], 0.62 * ik * k, 15, 0, seed + 0.3, 0.4);
          add.billboard(cam, x, 0.55, 0.4, 5.2 * (1 + 0.4 * ik), 2.4 * (1 + 0.4 * ik), colMul(cc, 2.2), 0.72 * ik * k, 0, 0, 0, 0);
          add.billboard(cam, x, 1.0, 0.42, 3.0 * (1 + 0.3 * ik), 3.0 * (1 + 0.3 * ik), colMix(colMul(cc, 2.4), VC.white, 0.6), 0.85 * ik * k, 15, 0, seed + 0.5, 0.5);
          add.ground(x, 0, 4.8, 4.8, 0.074, colMul(cc, 2.2), 0.7 * ik * k, 8, 0.6, seed, 0);
          spawnHazardHitFlash(stage, x, cc, ik);
        }
        for (let j = 0; j < 7; j++) {
          const a2 = j * 0.9 + idx + time * 3;
          add.billboard(cam, x + Math.cos(a2) * (0.3 + 0.7 * hash1(j + idx * 3)), 0.3 + ((j * 0.29 + time * 3.1) % (1.2 + e * 1.8)), 0.3 + Math.sin(a2) * 0.4, 0.22, 0.22, colMul(cc, 3.0), 0.7 * k, j % 2 ? 5 : 2, 0, j, a2);
        }
        continue;
      }

      // unknown hazard fallback
      add.ground(x, 0, radius * 2.6, radius * 2.6, 0.066, colMul(base, 1.8), 0.8, 7, 0.7, seed, 0);
      hzBeam(add, cam, x, 0.1, 0.05, 5.5, 1.6, base, 0.6, seed, time);
      add.billboard(cam, x, 2.2, 0.2, 3.6, 3.6, colMul(base, 1.5), 0.35, 0, 0, 0, 0);
    }
  }

  // repeated active frames of falling spells should not add a flash every frame
  function spawnHazardHitFlash(stage, x, col, k) {
    if (!stage._hazFlash || stage.time - stage._hazFlash.t > 0.18) {
      stage._hazFlash = { t: stage.time, x };
      spawnFlash(stage, x, 0.5, 0.3, col, 0.9 * k, 9, 0.22);
      spawnShards(stage, x, 0.4, 0.2, col, 6, 6, {});
      spawnSparks(stage, x, 0.4, 0.2, col, 10, 5.5, { up: 1.4 });
    }
  }

  // ============================================================================
  // Stage3D : WebGL2 pipeline, DOM integration and public Stage-compatible API
  // ============================================================================
  const _LIT_LAYOUT = [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 4, 36]];
  const _FX_LAYOUT = [[0, 3, 0], [1, 4, 12], [2, 2, 28]];
  const _QUAD_LAYOUT = [[0, 3, 0], [1, 2, 12], [2, 4, 20], [3, 4, 36]];
  const _GHOST_LAYOUT = [[0, 3, 0], [1, 3, 12]];

  class Stage3D {
    constructor() {
      this.ui = new Stage();
      this.hybrid = true; // pixel fighters/fx from Stage over the painted 3D stage
      this._reducedAtLoad = false; // mirrors Stage's lowMotion const (read at page load)
      this._pix = null;
      this._pixCtx = null;
      this._pixDims = '';
      this._loaded = false;
      this._contextLost = false;
      this._canvas = null;
      this._style = null;
      this._gl = null;
      this._ro = null;
      this._lastNow = 0;
      this._simDt = 0.016;
      this._resizePending = false;
      this._lastVfxError = null;
      this._envReady = false;
      this._hazFlash = null;
      this.duel = null;
      this.theme = THEME_LIST[0];
      this.themeIndex = 0;
      this.classic = false;
      this.moonDir = computeMoonDir(this.theme);
      this.time = 0;
      this._t = 0;
      this.cam = { dist: 19.2, follow: 0, time: 0 };
      this._perf = { acc: 0, n: 0, scale: 1, cooldown: 0 };
      this.camState = null;
      this.cssW = 0;
      this.cssH = 0;
      this.renderW = 1280;
      this.renderH = 720;
      this.fx = null;
      this._fxBatch = null;
      this.fxBatch = new FxBatch(32768);
      this.quadAdd = new QuadBatch(16200);
      this.quadShadow = new QuadBatch(512);
      this.quadInk = new QuadBatch(2048);
      this.quadAlpha = new QuadBatch(4096);
      this.ghostBatch = new VBuf(6, 16384);
      this.faceBuf = new VBuf(5, 64);
      this.tune = { exposure: 0.96, bloom: 0.12, grain: 0.012, sat: 1.16, contrast: 1.07, outline: 1.0, ink: 0.8, adaptive: true };
      this.debug = { weather: false, auras: false, hazards: false, transient: false, trails: false, ghosts: false, bloom: false, outline: false, faces: false, cinema: false };
      this.art = null;
      this._artTex = {};
      this._artReady = false;
      this.faceAtlas = null;
      this.faceTex = null;
      this.toon = null;
      this.impact = 0;
      this.punch = 0;
      this.cinema = 0;
      this.grade = { shadow: [1, 1, 1], high: [1, 1, 1] };
      this.env = null;
      this.envGlows = [];
      this.theme = THEME_LIST[0];
      resetFx(this, true);
      this._onResize = () => { this._resizePending = true; };
      this._onLost = (e) => { e.preventDefault(); this._contextLost = true; };
      this._onRestored = () => {
        try {
          this._artTex = {};
          this._artReady = false;
          this._initGLResources();
          this._createTargets(this.renderW, this.renderH);
          this._contextLost = false;
        } catch (e) {
          this._contextLost = true;
        }
      };
    }

    // ---- Stage-compatible getters / delegation ---------------------------------
    get scenery() { return this.ui.scenery; }
    get level() { return this.ui.level; }
    get id() { return this.ui.id; }
    get clock() { return this.ui.clock; }
    get awake() { return this.ui.awake; }
    set awake(v) { this.ui.awake = v; }
    get enrage() { return this.ui.enrage; }
    set enrage(v) { this.ui.enrage = v; }
    label(f, msg, color, life, large) { return this.ui.label(f, msg, color, life, large); }

    // ---- DOM / WebGL bootstrap -------------------------------------------------
    _injectDom() {
      if (!this._style) {
        const st = document.createElement('style');
        st.id = 'stage3d-mode';
        st.textContent =
          '#landscape,#action,#world>.shading{display:none!important}' +
          '#world{background:#0b0714}' +
          'canvas.stage3d-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;background:#0b0714}' +
          '#world>canvas.stage3d-canvas{z-index:0}' +
          'canvas.stage3d-pix{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;z-index:0;image-rendering:pixelated!important;image-rendering:crisp-edges}';
        document.head.appendChild(st);
        this._style = st;
      }
      const world = document.getElementById('world');
      if (!world) throw new Error('Stage3D: #world element was not found');
      let c = world.querySelector('canvas.stage3d-canvas');
      if (!c) {
        c = document.createElement('canvas');
        c.className = 'stage3d-canvas';
        c.setAttribute('aria-hidden', 'true');
        const flash = document.getElementById('flash');
        if (flash && flash.parentNode === world) world.insertBefore(c, flash);
        else world.appendChild(c);
      }
      try { this._reducedAtLoad = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
      this._canvas = c;
      this._canvas.addEventListener('webglcontextlost', this._onLost, false);
      this._canvas.addEventListener('webglcontextrestored', this._onRestored, false);
      // 2D pixel-art actor/FX layer (pixel fighters from Stage, composited with the 3D camera)
      if (this.hybrid) {
        let p = world.querySelector('canvas.stage3d-pix');
        if (!p) {
          p = document.createElement('canvas');
          p.className = 'stage3d-pix';
          p.setAttribute('aria-hidden', 'true');
          const flash2 = document.getElementById('flash');
          if (flash2 && flash2.parentNode === world) world.insertBefore(p, flash2);
          else world.appendChild(p);
        }
        this._pix = p;
        this._pixCtx = p.getContext('2d');
        if (this._pixCtx) this._pixCtx.imageSmoothingEnabled = false;
      }
    }
    _cleanupDom() {
      try {
        if (this._canvas) {
          this._canvas.removeEventListener('webglcontextlost', this._onLost, false);
          this._canvas.removeEventListener('webglcontextrestored', this._onRestored, false);
          if (this._canvas.parentNode) this._canvas.parentNode.removeChild(this._canvas);
        }
        if (this._pix && this._pix.parentNode) this._pix.parentNode.removeChild(this._pix);
        if (this._style && this._style.parentNode) this._style.parentNode.removeChild(this._style);
      } catch (e) {}
      this._canvas = null;
      this._pix = null;
      this._pixCtx = null;
      this._style = null;
    }
    _initGL() {
      let gl = null;
      try {
        gl = this._canvas.getContext('webgl2', {
          alpha: false, antialias: false, depth: false, stencil: false,
          powerPreference: 'high-performance', preserveDrawingBuffer: false, desynchronized: false,
          failIfMajorPerformanceCaveat: false,
        });
      } catch (e) {
        gl = null;
      }
      if (!gl) throw new Error('Stage3D: WebGL2 is unavailable in this browser (or was disabled).');
      this._gl = gl;
      let hdr = false;
      try {
        hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
      } catch (e) {}
      this.hdr = hdr;
      this._maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
      this.shadowSize = this._maxTex >= 4096 ? 2048 : 1024;
    }

    _makeVAO(buf, layout, stride) {
      const gl = this._gl;
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      for (const [loc, size, off] of layout) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off);
      }
      gl.bindVertexArray(null);
      return vao;
    }
    _slot(layout, stride, usage = this._gl.DYNAMIC_DRAW) {
      const gl = this._gl;
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, stride * 64, usage);
      const vao = this._makeVAO(buf, layout, stride);
      return { buf, vao, count: 0, stride, floats: stride / 4 };
    }
    _initGLResources() {
      const gl = this._gl;
      const P = (name, vs, fs) => new Program(gl, name, vs, fs);
      this.prog = {
        backdrop: P('backdrop', GLSL.fullscreenVS, GLSL.backdropFS),
        lit: P('lit', GLSL.litVS, GLSL.toonFS),
        ghost: P('ghost', GLSL.ghostVS, GLSL.ghostFS),
        quad: P('quad', GLSL.quadVS, GLSL.quadFS),
        face: P('face', GLSL.faceVS, GLSL.faceFS),
        outline: P('outline', GLSL.fullscreenVS, GLSL.outlineFS),
        down: P('down', GLSL.fullscreenVS, GLSL.downFS),
        bright: P('bright', GLSL.fullscreenVS, GLSL.brightFS),
        blur: P('blur', GLSL.fullscreenVS, GLSL.blurFS),
        anime: P('anime', GLSL.fullscreenVS, GLSL.animeFS),
        fxaa: P('fxaa', GLSL.fullscreenVS, GLSL.fxaaFS),
      };
      this.fsVAO = gl.createVertexArray();
      this.noiseTex = createNoiseTexture(gl, 256);
      this.faceAtlas = buildFaceAtlas();
      this.faceTex = this._canvasTex(this.faceAtlas.canvas, false, false);
      this._createBuffers();
      this._artReady = false;
    }
    _canvasTex(canvas, flipY, mip) {
      const gl = this._gl;
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!flipY);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (mip) gl.generateMipmap(gl.TEXTURE_2D);
      return tex;
    }
    _ensureArt() {
      if (!this.theme) return;
      const key = this.theme.key || 'maple';
      // 16 themes: keep only the active theme's bg/fg textures resident (each
      // pair is ~20 MB with mipmaps) so switching through every stage stays light.
      for (const k in this._artTex) {
        if (k !== key) {
          try {
            const old = this._artTex[k];
            if (old.bg) this._gl.deleteTexture(old.bg.tex || old.bg);
            if (old.fg) this._gl.deleteTexture(old.fg.tex || old.fg);
          } catch (e) {}
          delete this._artTex[k];
        }
      }
      if (!this._artTex[key]) {
        const built = buildStageArt(key, this.classic);
        this._artTex[key] = {
          bg: this._canvasTex(built.bg, true, true),
          fg: this._canvasTex(built.fg, true, true),
        };
      }
      this.art = this._artTex[key];
      this._artReady = true;
    }
    _createBuffers() {
      const gl = this._gl;
      this.db = {
        chars: [this._slot(_LIT_LAYOUT, 52), this._slot(_LIT_LAYOUT, 52)],
        ghost: this._slot(_GHOST_LAYOUT, 24),
        qAdd: this._slot(_QUAD_LAYOUT, 52),
        qShadow: this._slot(_QUAD_LAYOUT, 52),
        qInk: this._slot(_QUAD_LAYOUT, 52),
        qAlpha: this._slot(_QUAD_LAYOUT, 52),
        face: this._slot([[0, 3, 0], [1, 2, 12]], 20),
      };
    }
    _uploadEnv() { this._envReady = true; }
    _uploadDynamic() {
      const gl = this._gl;
      const up = (slot, buf) => {
        const data = buf.a.subarray(0, buf.n);
        gl.bindBuffer(gl.ARRAY_BUFFER, slot.buf);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
        slot.count = buf.n / slot.floats;
      };
      up(this.db.chars[0], this.fi[0].mb.buf);
      up(this.db.chars[1], this.fi[1].mb.buf);
      up(this.db.ghost, this.ghostBatch);
      up(this.db.qAdd, this.quadAdd.buf);
      up(this.db.qShadow, this.quadShadow.buf);
      up(this.db.qInk, this.quadInk.buf);
      up(this.db.qAlpha, this.quadAlpha.buf);
      up(this.db.face, this.faceBuf);
    }

    // ---- render targets --------------------------------------------------------
    _newRT(w, h, internal, format, type, filter) {
      return new RT(this._gl, w, h, internal, format, type, filter);
    }
    _disposeTargets() {
      const gl = this._gl;
      if (!gl) return;
      if (this.scene) {
        try {
          gl.deleteFramebuffer(this.scene.fbo);
          gl.deleteTexture(this.scene.color0);
          gl.deleteTexture(this.scene.color1);
          gl.deleteTexture(this.scene.depthTex);
        } catch (e) {}
        this.scene = null;
      }
      if (this.rt) {
        for (const k in this.rt) {
          const v = this.rt[k];
          if (Array.isArray(v)) for (const r of v) if (r && r.dispose) r.dispose();
          else if (v && v.dispose) v.dispose();
        }
        this.rt = null;
      }
    }
    _createTargets(w, h) {
      const gl = this._gl;
      this._disposeTargets();
      w = Math.max(64, Math.round(w) || 1280);
      h = Math.max(64, Math.round(h) || 720);
      const hdr = this.hdr;
      const CI = hdr ? gl.RGBA16F : gl.RGBA8;
      const CT = hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
      const hw = Math.max(1, Math.ceil(w / 2)), hh = Math.max(1, Math.ceil(h / 2));
      const qw = Math.max(1, Math.ceil(w / 4)), qh = Math.max(1, Math.ceil(h / 4));
      const ew = Math.max(1, Math.ceil(w / 8)), eh = Math.max(1, Math.ceil(h / 8));
      void hw; void hh;
      // --- scene MRT + depth texture ---
      const sc = {};
      sc.fbo = gl.createFramebuffer();
      sc.color0 = gl.createTexture();
      sc.color1 = gl.createTexture();
      sc.depthTex = gl.createTexture();
      gl.bindFramebuffer(gl.FRAMEBUFFER, sc.fbo);
      for (const [tex, att, filter] of [[sc.color0, gl.COLOR_ATTACHMENT0, gl.LINEAR], [sc.color1, gl.COLOR_ATTACHMENT1, gl.LINEAR]]) {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, CI, w, h, 0, gl.RGBA, CT, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, att, gl.TEXTURE_2D, tex, 0);
      }
      gl.bindTexture(gl.TEXTURE_2D, sc.depthTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sc.depthTex, 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      let st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Stage3D: scene framebuffer incomplete (0x' + st.toString(16) + ')');
      sc.w = w; sc.h = h;
      this.scene = sc;
      // --- post targets: 3-level bloom + LDR ---
      const rt = {};
      rt.bloomA = [this._newRT(hw, hh, CI, gl.RGBA, CT, gl.LINEAR), this._newRT(qw, qh, CI, gl.RGBA, CT, gl.LINEAR), this._newRT(ew, eh, CI, gl.RGBA, CT, gl.LINEAR)];
      rt.bloomT = [this._newRT(hw, hh, CI, gl.RGBA, CT, gl.LINEAR), this._newRT(qw, qh, CI, gl.RGBA, CT, gl.LINEAR), this._newRT(ew, eh, CI, gl.RGBA, CT, gl.LINEAR)];
      rt.ink = this._newRT(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
      rt.ldr = this._newRT(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
      this.rt = rt;
      this.rtSizes = { hw, hh, qw, qh, ew, eh };
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
    _resize(force) {
      const world = document.getElementById('world');
      if (!world || !this._gl) return false;
      let cw = world.clientWidth || world.offsetWidth || 0;
      let ch = world.clientHeight || world.offsetHeight || 0;
      if (cw < 16 || ch < 16) {
        const r = world.getBoundingClientRect();
        cw = r.width || 1280;
        ch = r.height || 720;
      }
      cw = Math.round(cw); ch = Math.round(ch);
      if (!force && cw === this.cssW && ch === this.cssH && this.rt) return false;
      // 30HX-class GPU: supersample 1.35x at 720p-ish, 1.0x at 1080p; adaptive
      // resolution steps down automatically if a weaker GPU can't hold 60fps.
      let scale = Math.min(1.35, 1920 / cw, 1080 / ch);
      scale *= this._perf.scale || 1;
      scale = Math.max(0.5, Math.min(1.35, scale));
      let w = Math.round(cw * scale), h = Math.round(ch * scale);
      w = clamp(w, 320, 1920);
      h = clamp(h, 200, 1080);
      this.cssW = cw; this.cssH = ch;
      this.renderW = w; this.renderH = h;
      if (this._canvas) {
        if (this._canvas.width !== w) this._canvas.width = w;
        if (this._canvas.height !== h) this._canvas.height = h;
      }
      this._createTargets(w, h);
      this._resizePending = false;
      return true;
    }

    // ---- public API ------------------------------------------------------------
    async load() {
      if (this._loaded) return;
      this._injectDom();
      try {
        this._initGL();
      } catch (e) {
        this._cleanupDom();
        throw e instanceof Error ? e : new Error(String(e));
      }
      try {
        await this.ui.load();
        this._initGLResources();
        this._resize(true);
        window.addEventListener('resize', this._onResize, { passive: true });
        if (typeof ResizeObserver !== 'undefined') {
          this._ro = new ResizeObserver(this._onResize);
          this._ro.observe(document.getElementById('world'));
        }
        this._loaded = true;
      } catch (e) {
        try { if (this._ro) this._ro.disconnect(); } catch (e2) {}
        try { window.removeEventListener('resize', this._onResize); } catch (e2) {}
        this._loaded = false;
        this._cleanupDom();
        throw e instanceof Error ? e : new Error(String(e));
      }
    }

    enter(d) {
      this.duel = d;
      this.ui.enter(d);
      const idx = typeof d.level === 'number' && d.level >= 0 && d.level < THEME_LIST.length ? d.level : 0;
      this.themeIndex = idx;
      this.classic = d.level < 0;
      this.theme = THEME_LIST[idx];
      this.moonDir = computeMoonDir(this.theme);
      this.time = 0;
      this._t = 0;
      const camFollow = this.hybrid ? (((this.ui && typeof this.ui.camX === 'number' ? this.ui.camX : 192) - 192) / 38) : 0;
      this.cam = { dist: this.hybrid ? 24.0 : 13.0, follow: camFollow, time: 0 };
      this.lightning = null;
      this.lightningTimer = this.theme.sky.lightning > 0 ? 0.55 + Math.random() * 0.4 : 0;
      this._hazFlash = null;
      this._lastNow = 0;
      this._lastVfxError = null;
      this.impact = 0;
      this.punch = 0;
      this.cinema = 0;
      this.impactColor = this.theme.pal.accent;
      this.cinemaColor = this.theme.pal.accent;
      const art = TOON_ART[this.theme.key] || TOON_ART.maple;
      this.toon = {
        shadow: HX(art.shadow), mid: HX(art.mid), lit: HX(art.lit), rim: HX(art.rim), ink: HX(art.ink),
        amb: this.theme.light ? colMul(this.theme.light.skyAmb, 0.9) : [0.3, 0.3, 0.6],
      };
      const grads = {
        maple: { s: [1.0, 0.96, 1.02], h: [1.05, 1.0, 0.94] },
        bamboo: { s: [0.94, 1.0, 1.0], h: [1.0, 1.04, 0.98] },
        snow: { s: [0.94, 0.98, 1.06], h: [1.02, 1.02, 1.0] },
        storm: { s: [0.95, 0.95, 1.06], h: [1.0, 1.0, 1.05] },
        fire: { s: [1.03, 0.97, 0.96], h: [1.07, 1.0, 0.92] },
        eclipse: { s: [1.02, 0.96, 1.04], h: [1.06, 1.0, 0.94] },
        abyss: { s: [1.03, 0.96, 1.03], h: [1.06, 0.98, 1.0] },
        celestial: { s: [1.0, 0.99, 1.04], h: [1.05, 1.02, 0.95] },
        sanzu: { s: [1.05, 0.96, 0.98], h: [1.06, 0.99, 0.94] },
        iron: { s: [0.97, 0.99, 1.05], h: [1.08, 1.0, 0.92] },
        mirror: { s: [0.96, 1.0, 1.05], h: [1.02, 1.02, 1.0] },
        bloodmaple: { s: [1.05, 0.95, 0.98], h: [1.07, 0.99, 0.93] },
        bronze: { s: [0.97, 1.02, 0.99], h: [1.06, 1.03, 0.94] },
        meteor: { s: [1.03, 0.96, 1.04], h: [1.07, 0.98, 0.96] },
        ghostgate: { s: [0.95, 1.01, 1.02], h: [1.0, 1.05, 1.0] },
        heaven: { s: [1.02, 1.0, 1.02], h: [1.06, 1.03, 0.94] },
      };
      const gg = grads[this.theme.key] || grads.maple;
      this.grade = { shadow: gg.s, high: gg.h };
      // painted 2D-anime stage (original 3D env builders are retired)
      this.env = null;
      this.envGlows = [];
      try { this._ensureArt(); } catch (e) { this._lastVfxError = e; }
      initFighterFx(this, d);
      resetFx(this, true);
    }

    clear() {
      try { this.ui.clear(); } catch (e) {}
      resetFx(this, false);
      this._hazFlash = null;
    }

    event(name, target, source, data) {
      try { this.ui.event(name, target, source, data); } catch (e) {}
      try {
        handleEvent(this, name, target, source, data || {});
      } catch (e) {
        this._lastVfxError = e;
      }
    }

    update(dt, d) {
      if (!d) return;
      this.duel = d;
      dt = Math.min(0.075, Math.max(0, finite(dt, 0.016)));
      this.ui.update(dt, d);
      try { updateFx(this, d, dt); } catch (e) { this._lastVfxError = e; }
    }

    draw(d) {
      if (!d) return;
      this.duel = d;
      const now = performance.now();
      let dt = this._lastNow ? Math.min(0.05, Math.max(0.001, (now - this._lastNow) / 1000)) : 0.016;
      this._lastNow = now;
      this._simDt = dt;
      // Adaptive internal resolution: if the GPU can't hold ~45fps, step the render
      // scale down (with hysteresis) so combat stays responsive; full quality returns
      // when the frame budget allows.
      if (this.tune.adaptive && this._loaded) {
        const pf = this._perf;
        pf.cooldown = Math.max(0, pf.cooldown - dt);
        if (dt < 0.2) { pf.acc += dt; pf.n++; }
        if (pf.n >= 70) {
          const avg = pf.acc / pf.n;
          pf.acc = 0; pf.n = 0;
          if (avg > 0.026 && pf.scale > 0.62) {
            pf.scale = Math.max(0.62, pf.scale * 0.82);
            pf.cooldown = 1.2;
            this._resize(true);
          } else if (avg < 0.0145 && pf.scale < 1 && pf.cooldown <= 0) {
            pf.scale = Math.min(1, pf.scale * 1.1);
            this._resize(true);
          }
        }
      }
      this.ui.awake = d.awake;
      this.ui.enrage = d.enrage;
      if (this._loaded && this._gl && !this._contextLost && !this._gl.isContextLost()) {
        try {
          this._drawFrame(d, dt);
        } catch (e) {
          this._lastVfxError = e;
        }
      }
      try { this.ui.draw(d); } catch (e) { this._lastVfxError = 'ui.draw: ' + e; }
      if (this.hybrid) { try { this._drawPixLayer(d); } catch (e) { this._lastVfxError = e; } }
    }

    // ---- frame -----------------------------------------------------------------
    _drawFrame(d, dt) {
      const gl = this._gl;
      if (this._resizePending || !this.rt || !this.scene) this._resize(false);
      // also follow css size changes (transform-independent)
      const world = document.getElementById('world');
      if (world && (world.clientWidth !== this.cssW || world.clientHeight !== this.cssH) && world.clientWidth > 16) this._resize(false);
      if (!this.rt || !this.scene) return;
      if (!this.art || !this._artReady) { try { this._ensureArt(); } catch (e) { this._lastVfxError = e; } }
      if (!this.fi || this.fi.length < 2) initFighterFx(this, d);
      const time = this.time;
      const cam = setupCamera(this, d, time);
      if (this.hybrid) { this._renderHybridPasses(cam, time); return; }
      // ---- build characters ----
      for (let i = 0; i < 2; i++) {
        this.fi[i].info = buildFighter(this, d.units[i], this.fi[i], time, dt);
      }
      // ---- batches ----
      this.fxBatch.reset();
      this.quadAdd.reset();
      this.quadShadow.reset();
      this.quadInk.reset();
      this.quadAlpha.reset();
      this.faceBuf.reset();
      if (!this.debug.faces && this.faceAtlas) {
        for (let i = 0; i < 2; i++) {
          const q = this.fi[i].info && this.fi[i].info.faceQuad;
          if (q) pushFaceQuad(this.faceBuf, q);
        }
      }
      // contact blob shadows
      for (let i = 0; i < 2; i++) {
        const f = d.units[i], fi = this.fi[i];
        if (!f || !fi || !fi.info) continue;
        const x = (clamp(finite(f.x, 384), 46, 722) - 384) / 38;
        const air = Math.min(1, (f.y || 0) / 150);
        const sz = (2.9 + air * 0.7) * fi.spec.scale;
        const a = 0.62 * (1 - air * 0.55);
        this.quadShadow.ground(x, 0.0, sz, sz * 1.12, 0.045, [0, 0, 0], a, 9, 0, 0, 0, 0);
      }
      const dbg = this.debug || {};
      if (!dbg.weather) renderWeather(this, cam, this.quadAdd, this.quadAlpha, this.fxBatch, time);
      if (!dbg.auras) { try { renderAuras(this, d, cam, this.quadAdd, this.fxBatch, time, this.quadInk); } catch (e) { this._lastVfxError = e; } }
      if (!dbg.hazards) { try { renderHazards(this, d, cam, this.quadAdd, this.quadAlpha, this.fxBatch, time, this.quadInk); } catch (e) { this._lastVfxError = e; } }
      if (!dbg.transient) { try { renderTransient(this, d, cam, this.quadAdd, this.quadAlpha, this.fxBatch, time, this.quadInk); } catch (e) { this._lastVfxError = e; } }
      for (let i = 0; i < 2; i++) sampleTrail(this, d.units[i], this.fi[i], time);
      if (!dbg.trails) { try { buildTrails(this, this.quadAdd, cam, time, this.quadInk); } catch (e) { this._lastVfxError = e; } }
      // afterimages
      if (!dbg.ghosts) {
        for (let i = 0; i < 2; i++) captureGhosts(this, d.units[i], this.fi[i], time, dt);
        buildGhostBatch(this, this.ghostBatch);
      } else {
        this.ghostBatch.reset();
      }
      // upload dynamic geometry
      this._uploadDynamic();
      // ---- light matrix & point lights ----
      this._prepareLights(d, cam);
      const moonP = [cam.pos[0] + this.moonDir[0] * 150, cam.pos[1] + this.moonDir[1] * 150, cam.pos[2] + this.moonDir[2] * 150];
      const mp = projectPoint(cam, moonP);
      const moonUV = mp[2] > 0 ? [mp[0], mp[1]] : [0.5, 0.72];
      this.moonUV = moonUV;
      this._renderPasses(d, cam, moonUV, time);
    }

    _prepareLights(d, cam) {
      const th = this.theme;
      const pos = new Float32Array(18), col = new Float32Array(24);
      const put = (i, p, c, inten, range) => {
        pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2];
        col[i * 4] = c[0] * inten; col[i * 4 + 1] = c[1] * inten; col[i * 4 + 2] = c[2] * inten; col[i * 4 + 3] = range;
      };
      for (let i = 0; i < 2; i++) {
        const l = th.lanterns[i];
        if (l) put(i, [l.x, l.y - 0.3, l.z + 0.6], l.col, 1.05, 11.5);
        else put(i, [i ? 8 : -8, 4, -4], th.pal.glow, 0.5, 9);
      }
      const [p, e] = d.units;
      const fi0 = this.fi[0], fi1 = this.fi[1];
      const pcol = (fi0 && fi0.spec) ? (p.energy >= 100 ? colMix(VC.gold, VC.cyan, 0.4) : VC.cyan) : VC.cyan;
      const ecol = fi1 && fi1.spec ? (fi1.spec.elite ? colMix(fi1.spec.aura, VC.gold, 0.25) : fi1.spec.aura) : VC.orange;
      const ppos = fi0 && fi0.info ? fi0.info.chest : [0, 2, 0.3];
      const epos = fi1 && fi1.info ? fi1.info.chest : [3, 2, 0.3];
      let pI = 0.22 + (p.act === 'charge' ? (p.charge || 0) * 2.0 : 0) + (p.act === 'attack' ? 0.55 : 0) + (p.energy >= 100 ? 0.35 : 0);
      let eI = 0.16 + (d.awake ? 0.6 : 0) + (d.enrage ? 0.8 : 0) + (e.act === 'attack' ? 0.45 : 0) + (e.act === 'cast' ? 0.6 : 0);
      if (p.act === 'down') pI *= 0.3;
      if (e.act === 'down') eI *= 0.2;
      put(2, [ppos[0], ppos[1] + 0.3, ppos[2] + 0.6], pcol, pI, 7.5);
      put(3, [epos[0], epos[1] + 0.3, epos[2] + 0.6], ecol, eI, 8.5);
      const fl = (this.flashes || []).map((f) => ({ f, k: f.power * (1 - f.age / f.life) })).sort((a, b) => b.k - a.k);
      for (let i = 0; i < 2; i++) {
        const it = fl[i];
        if (it) put(4 + i, [it.f.x, it.f.y + 0.2, it.f.z + 0.4], it.f.color, 1.7 * it.k, Math.max(6, it.f.range * 0.8));
        else put(4 + i, [0, -50, 0], [0, 0, 0], 0, 1);
      }
      this.lightPos = pos;
      this.lightCol = col;
    }

    _drawFull(rt, w, h, prog, texs) {
      const gl = this._gl;
      gl.bindFramebuffer(gl.FRAMEBUFFER, rt ? rt.fbo : null);
      gl.viewport(0, 0, w, h);
      gl.bindVertexArray(this.fsVAO);
      prog.use();
      for (let i = 0; i < texs.length; i++) {
        if (texs[i] == null) continue;
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, texs[i].tex || texs[i]);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // ---- hybrid 2.5D: painted 3D stage + pixel fighters from Stage ------------
    _renderHybridPasses(cam, time) {
      const gl = this._gl;
      const W = this.renderW, H = this.renderH;
      const { hw, hh, qw, qh, ew, eh } = this.rtSizes;
      const rt = this.rt;
      const bgTex = this.art && this.art.bg, fgTex = this.art && this.art.fg;
      const followX = this.cam ? (this.cam.follow || 0) : 0;
      const absF = Math.abs(followX);
      // WIDE framing: the 16:9 painting fills the screen almost exactly (only a tiny
      // crop so the parallax pan never exposes an edge); foreground gets extra depth.
      const bgZoom = clamp(24 / Math.max(1, cam.dist), 1.0, 1.05) + absF * 0.0026;
      const bgShift = [-followX * 0.0012, 0];
      const fgZoom = 1.10 + absF * 0.0065;
      const fgShift = [-followX * 0.0055, 0];

      // painted backdrop only — all fighters, weather, hazards and combat FX come
      // from the pixel Stage layer composited on top (see _drawPixLayer).
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fbo);
      gl.viewport(0, 0, W, H);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      gl.clearColor(0, 0, 0, 1);
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(this.fsVAO);
      if (bgTex) {
        const bp = this.prog.backdrop.use();
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, bgTex);
        bp.set1i('uBg', 0);
        bp.set2f('uShift', bgShift[0], bgShift[1]);
        bp.set1f('uZoom', bgZoom);
        bp.set1f('uAspect', W / H);
        bp.set1f('uTime', time);
        bp.set1f('uGain', 1.0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      // subtle bloom on bright painted peaks (moons / lanterns)
      if (this.tune.bloom > 0.001) {
        const bright = this.prog.bright;
        bright.set1i('uTex', 0);
        bright.set2f('uTexel', 1 / W, 1 / H);
        bright.set1f('uThreshold', 1.05);
        this._drawFull(rt.bloomA[0], hw, hh, bright, [this.scene.color0]);
        const bl = this.prog.blur, down = this.prog.down;
        bl.set1i('uTex', 0);
        bl.set2f('uTexel', 1 / hw, 1 / hh);
        bl.set2f('uDir', 1.35, 0);
        this._drawFull(rt.bloomT[0], hw, hh, bl, [rt.bloomA[0].tex]);
        bl.set2f('uDir', 0, 1.35);
        this._drawFull(rt.bloomA[0], hw, hh, bl, [rt.bloomT[0].tex]);
        down.set1i('uTex', 0);
        down.set2f('uTexel', 1 / hw, 1 / hh);
        this._drawFull(rt.bloomA[1], qw, qh, down, [rt.bloomA[0].tex]);
        bl.set2f('uTexel', 1 / qw, 1 / qh);
        bl.set2f('uDir', 1.3, 0);
        this._drawFull(rt.bloomT[1], qw, qh, bl, [rt.bloomA[1].tex]);
        bl.set2f('uDir', 0, 1.3);
        this._drawFull(rt.bloomA[1], qw, qh, bl, [rt.bloomT[1].tex]);
        down.set2f('uTexel', 1 / qw, 1 / qh);
        this._drawFull(rt.bloomA[2], ew, eh, down, [rt.bloomA[1].tex]);
        bl.set2f('uTexel', 1 / ew, 1 / eh);
        bl.set2f('uDir', 1.25, 0);
        this._drawFull(rt.bloomT[2], ew, eh, bl, [rt.bloomA[2].tex]);
        bl.set2f('uDir', 0, 1.25);
        this._drawFull(rt.bloomA[2], ew, eh, bl, [rt.bloomT[2].tex]);
      }

      // anime grade + painted foreground parallax
      {
        const safe = this.scene.color0;
        const cp = this.prog.anime.use();
        cp.set1i('uScene', 0);
        cp.set1i('uBloom0', 1);
        cp.set1i('uBloom1', 2);
        cp.set1i('uBloom2', 3);
        cp.set1i('uFg', 4);
        cp.set1i('uInk', 5);
        cp.set1f('uInkOn', 0);
        cp.set1f('uCutInBlend', 0);
        cp.set2f('uRes', W, H);
        cp.set1f('uTime', time);
        cp.set1f('uExposure', this.tune.exposure);
        cp.set1f('uBloomStrength', this.tune.bloom * 0.7);
        cp.set1f('uSat', this.tune.sat);
        cp.set1f('uContrast', this.tune.contrast);
        cp.set1f('uVignette', 1);
        cp.set1f('uGrain', this.tune.grain);
        cp.set1f('uCA', 0);
        cp.set1f('uAspect', W / H);
        cp.set1f('uFlash', 0);
        cp.set3f('uFlashColor', [1, 0.95, 0.82]);
        cp.set1f('uImpact', 0);
        cp.set3f('uImpactColor', [1, 0.72, 0.32]);
        cp.set1f('uCinema', 0);
        cp.set3f('uCinemaCol', [1, 0.7, 0.2]);
        cp.set1f('uFgZoom', fgZoom);
        cp.set2f('uFgShift', fgShift[0], fgShift[1]);
        cp.set1f('uFgAlpha', fgTex ? 1.0 : 0.0);
        cp.set3f('uShadowTint', this.grade.shadow);
        cp.set3f('uHighTint', this.grade.high);
        cp.set3f('uCut', 0, 0, 0);
        cp.set3f('uCutColor', [0, 0, 0]);
        this._drawFull(rt.ldr, W, H, cp, [
          this.scene.color0,
          this.tune.bloom > 0.001 ? rt.bloomA[0].tex : safe,
          this.tune.bloom > 0.001 ? rt.bloomA[1].tex : safe,
          this.tune.bloom > 0.001 ? rt.bloomA[2].tex : safe,
          fgTex || safe,
          safe,
        ]);
      }

      // FXAA to canvas (painted stage only; pixel layer is drawn on its own
      // canvas above with nearest-neighbour sampling so sprites stay crisp)
      {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, W, H);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        const fp = this.prog.fxaa.use();
        fp.set1i('uTex', 0);
        fp.set2f('uTexel', 1 / W, 1 / H);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, rt.ldr.tex);
        gl.bindVertexArray(this.fsVAO);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindVertexArray(null);
      }
    }

    // Lightweight screen-space ambience for the eight new themes (drawn on the
    // overlay beneath the fighters): petals, embers, snow, ghost wisps, star dust.
    _drawAmbient(ctx, w, h, t) {
      const key = this.theme && this.theme.key;
      const cfg = {
        sanzu: { n: 46, type: 'petal', cols: ['#ff3a4a', '#ff8a60', '#ffd27a', '#ff2e44'], glow: ['#8affc0', '#c8ffe0'] },
        iron: { n: 54, type: 'ember', cols: ['#ffb45a', '#ff7a2a', '#ffe0a0', '#ff5a1e'] },
        mirror: { n: 54, type: 'snow', cols: ['#ffffff', '#e8f6ff', '#bfe4ff'] },
        bloodmaple: { n: 42, type: 'leaf', cols: ['#ff3a2a', '#ff8a4a', '#ffb040', '#c81e2a'] },
        bronze: { n: 44, type: 'mote', cols: ['#ffe6a0', '#ffd166', '#7fe8c8'] },
        meteor: { n: 46, type: 'star', cols: ['#ffd88a', '#ff8ac0', '#b06aff', '#fff0c0'] },
        ghostgate: { n: 42, type: 'wisp', cols: ['#5affc8', '#8affd8', '#eaffd8'] },
        heaven: { n: 48, type: 'gold', cols: ['#ffe6a0', '#fff8dc', '#ffb86a', '#ffd166'] },
      }[key];
      if (!cfg) return;
      const additive = cfg.type === 'ember' || cfg.type === 'mote' || cfg.type === 'star' || cfg.type === 'wisp' || cfg.type === 'gold';
      ctx.save();
      if (additive) ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < cfg.n; i++) {
        const r = prng(700 + i * 13);
        const sp = 0.35 + r() * 1.2;
        const dir = r() > 0.5 ? 1 : -1;
        let x = ((r() * w * 1.1 + t * (10 + sp * 26) * dir) % (w * 1.1) + w * 1.1) % (w * 1.1) - w * 0.05;
        let y;
        const rise = cfg.type === 'ember' || cfg.type === 'wisp';
        if (rise) y = h * 0.94 - ((r() * h * 0.9 + t * (16 + sp * 44)) % (h * 0.96));
        else y = ((r() * h * 0.98 + t * (10 + sp * 30)) % (h * 0.98));
        const tw = 0.5 + 0.5 * Math.sin(t * (1.3 + sp * 2.4) + i * 1.9);
        const s = 1.5 + r() * 3.2;
        const col = cfg.cols[i % cfg.cols.length];
        const a = (0.24 + 0.5 * r()) * (0.45 + 0.55 * tw);
        ctx.globalAlpha = a;
        if (cfg.type === 'petal' || cfg.type === 'leaf') {
          ctx.save(); ctx.translate(x, y); ctx.rotate(t * (1.1 + sp * 2.2) + i); ctx.fillStyle = col;
          ctx.beginPath(); ctx.ellipse(0, 0, s * 1.7, s * 0.8, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(255,240,200,0.5)'; ctx.beginPath(); ctx.ellipse(-s * 0.4, -s * 0.2, s * 0.5, s * 0.24, 0, 0, TAU); ctx.fill();
          ctx.restore();
        } else if (cfg.type === 'snow') {
          ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, s * 0.72, 0, TAU); ctx.fill();
          if (s > 3.2) { ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x + s, y); ctx.moveTo(x, y - s); ctx.lineTo(x, y + s); ctx.stroke(); }
        } else if (cfg.type === 'ember' || cfg.type === 'wisp') {
          ctx.fillStyle = col; ctx.globalAlpha = a * 0.32; ctx.beginPath(); ctx.arc(x, y, s * 2.8, 0, TAU); ctx.fill();
          ctx.globalAlpha = a * 0.85; ctx.beginPath(); ctx.arc(x, y, s * 1.25, 0, TAU); ctx.fill();
          ctx.fillStyle = '#fffbe6'; ctx.globalAlpha = a * 0.95; ctx.beginPath(); ctx.arc(x, y, s * 0.5, 0, TAU); ctx.fill();
        } else if (cfg.type === 'star') {
          if (i % 7 === 0) {
            const ph = ((t * 0.17 + i * 0.31) % 1);
            if (ph < 0.14) {
              const k = ph / 0.14, lx = x + 80 - k * 260, ly = y - 60 + k * 130;
              const gg = ctx.createLinearGradient(lx, ly, lx + 150, ly - 75);
              gg.addColorStop(0, 'rgba(255,240,200,0)'); gg.addColorStop(0.7, 'rgba(255,210,130,0.7)'); gg.addColorStop(1, 'rgba(255,250,230,0.95)');
              ctx.strokeStyle = gg; ctx.lineWidth = 3 + r() * 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 150, ly - 75); ctx.stroke();
            }
          }
          ctx.fillStyle = col; ctx.globalAlpha = a * 0.34; ctx.beginPath(); ctx.arc(x, y, s * 2.7, 0, TAU); ctx.fill();
          ctx.globalAlpha = a * 0.86; ctx.beginPath(); ctx.arc(x, y, s * 1.15, 0, TAU); ctx.fill();
          ctx.fillStyle = '#fffbe6'; ctx.globalAlpha = a * 0.95; ctx.beginPath(); ctx.arc(x, y, s * 0.55, 0, TAU); ctx.fill();
        } else {
          // gold / bronze motes: soft halo + 4-point sparkle on some
          ctx.fillStyle = col; ctx.globalAlpha = a * 0.3; ctx.beginPath(); ctx.arc(x, y, s * 2.8, 0, TAU); ctx.fill();
          ctx.globalAlpha = a * 0.82; ctx.beginPath(); ctx.arc(x, y, s * 1.2, 0, TAU); ctx.fill();
          if (i % 4 === 0) {
            ctx.strokeStyle = '#fffbe6'; ctx.lineWidth = 1.4; ctx.globalAlpha = a * 0.9;
            ctx.beginPath(); ctx.moveTo(x - s * 2.4, y); ctx.lineTo(x + s * 2.4, y); ctx.moveTo(x, y - s * 2.4); ctx.lineTo(x, y + s * 2.4); ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    // Draw the pixel Stage layer (#action: actors, slash arcs, trails, impacts,
    // hazards, weather) above the painted stage, mapped through the 3D camera so
    // it follows pans, dolly zooms, punches and shake; nearest-neighbour crisp.
    _drawPixLayer(d) {
      if (!this._pix || !this._pixCtx) return;
      const world = document.getElementById('world');
      if (world) world.style.transform = '';
      const cw = Math.max(2, this.cssW || 1256), ch = Math.max(2, this.cssH || 708);
      if (this._pix.width !== cw || this._pix.height !== ch) {
        this._pix.width = cw;
        this._pix.height = ch;
      }
      const ctx = this._pixCtx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      ctx.imageSmoothingEnabled = false;
      if (this.themeIndex >= 8) this._drawAmbient(ctx, cw, ch, this.time || 0);
      const src = this.ui && this.ui.ctx && this.ui.ctx.canvas;
      const cam = this.camState;
      if (!src || !cam) return;
      // WIDE stadium view: far camera (dist ~24) with a mild overlay magnification
      // K=1.18 -> 白夜 ~25%, 赤鬼 ~28%, bosses ~30-35% of screen height.
      const FLOOR = 341, K = 1.18;
      const follow = this.cam ? (this.cam.follow || 0) : 0;
      // v8: the Stage already renders a 768x432 camera view (world 1152 wide,
      // scrolled by ui.camX). Pin that view to the screen centre (+ camera shake);
      // fighters stay at ~25% height and never chase the camera.
      const p0 = projectPoint(cam, [follow, 0, 0]);
      const p1 = projectPoint(cam, [follow + 1, 0, 0]);
      const cx0 = p0[0] * cw, cy0 = (1 - p0[1]) * ch;
      let S = ((p1[0] - p0[0]) * cw) / 38 * K;
      if (!(S > 0.4) || !isFinite(S)) S = 1.45;
      const e = cx0 - 384 * S;
      const f = cy0 - FLOOR * S;
      // Ultimate wind-up veil: the pixel Stage's specialBackdrop only covers its
      // 768x432 canvas, which is narrower than the wide screen; paint the outer
      // border to match so the dark cut-in background fills the full frame.
      let veil = 0, veilRGB = '8,15,43';
      if (d && d.units) {
        for (const u of d.units) {
          if (u.act === 'attack' && attacks[u.attack] && attacks[u.attack].ult) {
            const atk = attacks[u.attack];
            const chg = clamp(u.age / Math.max(0.02, atk.wind), 0, 1);
            const al = chg * clamp(1 - (u.age - atk.wind) * 2.4, 0, 1) * (u.id ? 0.54 : 0.76);
            if (al > veil) { veil = al; veilRGB = u.id ? '38,0,13' : '8,15,43'; }
          }
        }
      }
      this._pixDbg = { veil, follow, S, e, f, cx0, cy0, cw, ch };
      // Stage's specialBackdrop only covers its 768x432 camera view. Under normal
      // motion (same flag Stage read at load) it paints the same dark alpha inside;
      // we match it on the outer border so the cut-in fills the full frame with no
      // seam. Under prefers-reduced-motion Stage skips it, so we skip ours too.
      // (No per-frame canvas readback -> keeps ult FPS high.)
      const reduced = this._reducedAtLoad === true;
      if (veil > 0.01 && !reduced) {
        const ux0 = e, ux1 = e + 768 * S, uy0 = f, uy1 = f + 432 * S;
        const xa = Math.max(0, Math.min(cw, ux0)), xb = Math.max(0, Math.min(cw, ux1));
        const ya = Math.max(0, Math.min(ch, uy0)), yb = Math.max(0, Math.min(ch, uy1));
        ctx.fillStyle = 'rgba(' + veilRGB + ',' + veil.toFixed(3) + ')';
        ctx.fillRect(0, 0, cw, ya);
        ctx.fillRect(0, yb, cw, ch - yb);
        ctx.fillRect(0, ya, xa, yb - ya);
        ctx.fillRect(xb, ya, cw - xb, yb - ya);
      }
      ctx.setTransform(S, 0, 0, S, e, f);
      ctx.drawImage(src, 0, 0);
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      // cinematic cut-in frame above the sprites (letterbox + edge speed lines)
      let cinema = Math.max(this.cinema || 0, this.ui.finisher ? 1 : 0);
      if (cinema < 0.6 && d && d.units) {
        for (const u of d.units) {
          if (u.act === 'attack' && attacks[u.attack] && attacks[u.attack].ult) cinema = Math.max(cinema, 0.85);
        }
      }
      if (cinema > 0.02) {
        const bar = Math.round(ch * 0.095);
        const col = this.cinemaColor || (this.theme && this.theme.pal && this.theme.pal.accent) || [1, 0.7, 0.2];
        const rgb = Math.round(col[0] * 255) + ',' + Math.round(col[1] * 255) + ',' + Math.round(col[2] * 255);
        const a = Math.min(1, cinema * 1.25);
        ctx.fillStyle = 'rgba(6,4,14,' + (0.96 * a).toFixed(3) + ')';
        ctx.fillRect(0, 0, cw, bar);
        ctx.fillRect(0, ch - bar, cw, bar);
        ctx.fillStyle = 'rgba(' + rgb + ',' + (0.9 * a).toFixed(3) + ')';
        const edge = Math.max(2, Math.round(ch * 0.004));
        ctx.fillRect(0, bar, cw, edge);
        ctx.fillRect(0, ch - bar - edge, cw, edge);
        // short ink/colour speed lines hugging the frame edges only
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        const rnd = prng(19 + Math.floor((this.time || 0) * 24));
        for (let i = 0; i < 18; i++) {
          const ang = rnd() * TAU, dx = Math.cos(ang), dy = Math.sin(ang) * 0.72;
          const r0 = 0.44 + rnd() * 0.12, r1 = r0 + 0.14 + rnd() * 0.2;
          const x0 = cw * 0.5 + dx * cw * r0, y0 = ch * 0.5 + dy * ch * r0;
          const x1 = cw * 0.5 + dx * cw * r1, y1 = ch * 0.5 + dy * ch * r1;
          ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,252,240,' + (0.1 + rnd() * 0.14).toFixed(3) + ')' : 'rgba(' + rgb + ',' + (0.12 + rnd() * 0.16).toFixed(3) + ')';
          ctx.lineWidth = 1.2 + rnd() * 2.6;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        }
        ctx.restore();
      }
    }

    _renderPasses(d, cam, moonUV, time) {
      const gl = this._gl;
      const th = this.theme, SK = th.sky;
      const W = this.renderW, H = this.renderH;
      const { hw, hh, qw, qh, ew, eh } = this.rtSizes;
      const rt = this.rt;
      const dbg = this.debug || {};
      const bgTex = this.art && this.art.bg, fgTex = this.art && this.art.fg;
      const followX = this.cam ? (this.cam.follow || 0) : 0;
      const bgZoom = clamp(12.6 / Math.max(1, cam.dist), 0.93, 1.25);
      const fgZoom = 1 + (bgZoom - 1) * 1.7;

      // ================= HDR scene (backdrop + characters + ink + faces + FX) ====
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fbo);
      gl.viewport(0, 0, W, H);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      gl.clearColor(0, 0, 0, 0);
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // ---- painted 2D backdrop ----
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(this.fsVAO);
      if (bgTex) {
        const bp = this.prog.backdrop.use();
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, bgTex);
        bp.set1i('uBg', 0);
        bp.set2f('uShift', -followX * 0.0075, 0);
        bp.set1f('uZoom', bgZoom);
        bp.set1f('uAspect', W / H);
        bp.set1f('uTime', time);
        bp.set1f('uGain', 1.0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      // ---- afterimage silhouettes (additive, drawn BEHIND the fighters so they
      // only read as coloured smear outlines instead of washing over the bodies) ----
      if (this.db.ghost.count && !dbg.ghosts) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        const gp = this.prog.ghost.use();
        gp.setMat4('uVP', cam.vp);
        gl.bindVertexArray(this.db.ghost.vao);
        gl.drawArrays(gl.TRIANGLES, 0, this.db.ghost.count);
        gl.disable(gl.BLEND);
      }

      // ---- toon characters ----
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      {
        const tp = this.prog.lit.use();
        tp.setMat4('uVP', cam.vp);
        tp.set3f('uCamPos', cam.pos);
        tp.set3f('uSunDir', SUN_DIR);
        tp.set3f('uRimDir', RIM_DIR);
        tp.set3f('uShadowCol', this.toon ? this.toon.shadow : [0.2, 0.2, 0.5]);
        tp.set3f('uMidCol', this.toon ? this.toon.mid : [0.7, 0.6, 0.8]);
        tp.set3f('uLitCol', this.toon ? this.toon.lit : [1.3, 1.2, 1.0]);
        tp.set3f('uRimCol', this.toon ? this.toon.rim : [1.0, 0.6, 0.2]);
        tp.set3f('uAmbCol', this.toon ? this.toon.amb : [0.3, 0.3, 0.6]);
        tp.set3fv('uPointPos[0]', this.lightPos);
        tp.set4fv('uPointCol[0]', this.lightCol);
        for (let i = 0; i < 2; i++) {
          const slot = this.db.chars[i];
          if (!slot.count) continue;
          gl.bindVertexArray(slot.vao);
          gl.drawArrays(gl.TRIANGLES, 0, slot.count);
        }
      }

      // ---- painted anime faces (textured overlay, depth-tested) ----
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      gl.depthMask(false);
      if (!dbg.faces && this.faceBuf.n && this.faceTex) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        const fp = this.prog.face.use();
        fp.setMat4('uVP', cam.vp);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.faceTex);
        fp.set1i('uAtlas', 0);
        gl.bindVertexArray(this.db.face.vao);
        gl.drawArrays(gl.TRIANGLES, 0, this.db.face.count);
        gl.disable(gl.BLEND);
      }

      // ---- quad batches: contact shadows, ink, additive anime FX, weather ----
      {
        const qp = this.prog.quad.use();
        qp.setMat4('uVP', cam.vp);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.noiseTex);
        qp.set1i('uNoise', 0);
        qp.set1f('uTime', time);
        qp.set1f('uScale', 1.0);
        const drawQ = (slot, additive, scale) => {
          if (!slot.count) return;
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
          qp.set1f('uScale', scale == null ? 1.0 : scale);
          gl.bindVertexArray(slot.vao);
          gl.drawArrays(gl.TRIANGLES, 0, slot.count);
        };
        drawQ(this.db.qShadow, false, 1.0);
        drawQ(this.db.qInk, false, 1.0);
        drawQ(this.db.qAdd, true, 0.95);
        drawQ(this.db.qAlpha, false, 1.0);
        gl.disable(gl.BLEND);
      }
      gl.depthMask(true);
      gl.disable(gl.DEPTH_TEST);

      // ================= bold ink outline -> separate target ====================
      let inkOn = false;
      if (!dbg.outline && this.tune.outline > 0.01) {
        inkOn = true;
        gl.bindFramebuffer(gl.FRAMEBUFFER, rt.ink.fbo);
        gl.viewport(0, 0, W, H);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        const op = this.prog.outline.use();
        op.set1i('uDepth', 0);
        op.set1i('uNormal', 1);
        op.set2f('uTexel', 1 / W, 1 / H);
        op.set2f('uRes', W, H);
        op.set1f('uNear', cam.near);
        op.set1f('uFar', cam.far);
        op.set1f('uThick', this.tune.outline * 2.0 * (H / 708));
        op.set1f('uStrength', 0.94);
        op.set1f('uInnerStrength', this.tune.ink);
        op.set3f('uInk', this.toon ? this.toon.ink : [0.02, 0.01, 0.04]);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.scene.depthTex);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.scene.color1);
        gl.bindVertexArray(this.fsVAO);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      // ================= subtle bloom on bright anime peaks =====================
      if (!dbg.bloom && this.tune.bloom > 0.001) {
        const bright = this.prog.bright;
        bright.set1i('uTex', 0);
        bright.set2f('uTexel', 1 / W, 1 / H);
        bright.set1f('uThreshold', 1.02);
        this._drawFull(rt.bloomA[0], hw, hh, bright, [this.scene.color0]);
        const bl = this.prog.blur;
        const down = this.prog.down;
        bl.set1i('uTex', 0);
        bl.set2f('uTexel', 1 / hw, 1 / hh);
        bl.set2f('uDir', 1.35, 0);
        this._drawFull(rt.bloomT[0], hw, hh, bl, [rt.bloomA[0].tex]);
        bl.set2f('uDir', 0, 1.35);
        this._drawFull(rt.bloomA[0], hw, hh, bl, [rt.bloomT[0].tex]);
        down.set1i('uTex', 0);
        down.set2f('uTexel', 1 / hw, 1 / hh);
        this._drawFull(rt.bloomA[1], qw, qh, down, [rt.bloomA[0].tex]);
        bl.set2f('uTexel', 1 / qw, 1 / qh);
        bl.set2f('uDir', 1.3, 0);
        this._drawFull(rt.bloomT[1], qw, qh, bl, [rt.bloomA[1].tex]);
        bl.set2f('uDir', 0, 1.3);
        this._drawFull(rt.bloomA[1], qw, qh, bl, [rt.bloomT[1].tex]);
        down.set2f('uTexel', 1 / qw, 1 / qh);
        this._drawFull(rt.bloomA[2], ew, eh, down, [rt.bloomA[1].tex]);
        bl.set2f('uTexel', 1 / ew, 1 / eh);
        bl.set2f('uDir', 1.25, 0);
        this._drawFull(rt.bloomT[2], ew, eh, bl, [rt.bloomA[2].tex]);
        bl.set2f('uDir', 0, 1.25);
        this._drawFull(rt.bloomA[2], ew, eh, bl, [rt.bloomT[2].tex]);
      }

      // ================= anime composite =======================================
      {
        const safe = this.scene.color0;
        const cp = this.prog.anime.use();
        cp.set1i('uScene', 0);
        cp.set1i('uBloom0', 1);
        cp.set1i('uBloom1', 2);
        cp.set1i('uBloom2', 3);
        cp.set1i('uFg', 4);
        cp.set1i('uInk', 5);
        cp.set1f('uInkOn', inkOn ? 1.0 : 0.0);
        cp.set1f('uCutInBlend', dbg.showInk ? 2.0 : 0.0);
        this._inkOn = inkOn;
        cp.set2f('uRes', W, H);
        cp.set1f('uTime', time);
        cp.set1f('uExposure', this.tune.exposure);
        cp.set1f('uBloomStrength', dbg.bloom ? 0 : this.tune.bloom);
        cp.set1f('uSat', this.tune.sat);
        cp.set1f('uContrast', this.tune.contrast);
        cp.set1f('uVignette', 1);
        cp.set1f('uGrain', this.tune.grain);
        cp.set1f('uCA', (this.ca || 0) * 0.55);
        cp.set1f('uAspect', W / H);
        cp.set1f('uFlash', this.flash || 0);
        cp.set3f('uFlashColor', [1.0, 0.95, 0.82]);
        cp.set1f('uImpact', this.impact || 0);
        cp.set3f('uImpactColor', this.impactColor || [1.0, 0.72, 0.32]);
        let cinema = dbg.cinema ? 0 : (this.cinema || 0);
        if (cinema > 0.001) {
          let col = th.pal.accent || [1, 0.7, 0.2];
          if (this.cinemaColor) col = this.cinemaColor;
          cp.set1f('uCinema', cinema);
          cp.set3f('uCinemaCol', col);
        } else {
          cp.set1f('uCinema', 0);
          cp.set3f('uCinemaCol', [1, 0.7, 0.2]);
        }
        cp.set1f('uFgZoom', fgZoom);
        cp.set2f('uFgShift', -followX * 0.019, 0);
        cp.set1f('uFgAlpha', fgTex ? 1.0 : 0.0);
        cp.set3f('uShadowTint', this.grade.shadow);
        cp.set3f('uHighTint', this.grade.high);
        if (this.finisher && !dbg.cinema) {
          const t = clamp(this.finisher.t / this.finisher.dur, 0, 1);
          cp.set3f('uCut', t, this.finisher.dir * 0.75, this.finisher.strength);
          cp.set3f('uCutColor', this.finisher.color);
        } else {
          cp.set3f('uCut', 0, 0, 0);
          cp.set3f('uCutColor', [0, 0, 0]);
        }
        this._drawFull(rt.ldr, W, H, cp, [
          this.scene.color0,
          dbg.bloom || this.tune.bloom < 0.001 ? safe : rt.bloomA[0].tex,
          dbg.bloom || this.tune.bloom < 0.001 ? safe : rt.bloomA[1].tex,
          dbg.bloom || this.tune.bloom < 0.001 ? safe : rt.bloomA[2].tex,
          fgTex || safe,
          inkOn ? rt.ink.tex : safe,
        ]);
      }

      // ================= FXAA to canvas ========================================
      {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, W, H);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        const fp = this.prog.fxaa.use();
        fp.set1i('uTex', 0);
        fp.set2f('uTexel', 1 / W, 1 / H);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, rt.ldr.tex);
        gl.bindVertexArray(this.fsVAO);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindVertexArray(null);
      }
    }

  }

  window.Stage3D = Stage3D;
})();
