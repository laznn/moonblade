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
  } else {
    alpha = exp(-r * r * 8.0) * (0.8 + 0.4 * vnoise(q * 4.0 + seed * 5.0));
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
    const fin = stage.finisher && stage.finisher.t < 0.5;
    let dist = 19.2 + clamp(gap - 3.5, 0, 7) * 0.16;
    if (anyUlt) dist -= 2.4;
    if (fin) dist -= 1.0;
    if (d.phase === 'awaken') dist -= 1.0;
    if (d.phase === 'ready') dist += 0.15;
    // low camera dolly keeps ground line & horizon stable
    const targetY = dist * 0.1827;
    const camY = dist * 0.162;
    const follow = midX * 0.3;
    const c = stage.cam;
    const k = 1 - Math.exp(-2.7 * (stage._simDt || 0.016));
    c.dist += (dist - c.dist) * k;
    c.follow += (follow - c.follow) * k;
    c.time = time;
    const shake = (stage.shake || 0) * 0.035;
    const shx = Math.sin(time * 91.3) * shake + Math.sin(time * 47.1) * shake * 0.5;
    const shy = Math.cos(time * 77.7) * shake * 0.75;
    const bob = Math.sin(time * 0.42) * 0.035;
    const droneX = Math.sin(time * 0.23) * 0.1;
    const D = c.dist;
    const eye = [c.follow + shx + droneX, D * 0.162 + shy + bob, D];
    const target = [c.follow + droneX * 0.5, D * 0.1827, 0];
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
        hair: HX('#f2f6ff'), hair2: HX('#c4d2ea'), skin: HX('#eac9ae'), robe: HX('#eee9dd'), robe2: HX('#cfc8b8'),
        teal: HX('#17e2d0'), teal2: HX('#0d8a89'), navy: HX('#111a3a'), navy2: HX('#080e22'), trim: HX('#e4b660'),
        boot: HX('#191622'), wrap: HX('#2b2738'), eye: HX('#d8ffff'), blade: HX('#e6eef7'), grip: HX('#1d1926'),
        dark: HX('#17141f'), accent: HX('#19e2d0'), glow: HX('#8ff8ff'),
      });
      stance = { hipY: 1.62, ff: 0.27, fb: -0.34, lean: 0.07, hsx: 0.45, hsy: 2.06, hox: 0.14, hoy: 2.02, ang: 1.03 };
      scale = 1.0; bladeLen = 1.62; bladeW = 0.115; bladeCurve = 0.11; twoHand = true;
      trail = HX('#9ffaff'); edge = HX('#a8fbff'); aura = HX('#7ff4ff'); hairStyle = 'ronin';
    } else if (unit === 'oni') {
      Object.assign(C, {
        skin: HX('#e0503a'), skin2: HX('#9e241c'), armor: HX('#4a1a1c'), armor2: HX('#b52c1e'), armor3: HX('#df4a28'),
        gold: HX('#ffd070'), mane: HX('#e8361c'), mane2: HX('#ff8a44'), horn: HX('#d8c39a'), horn2: HX('#b7a37d'),
        cloth: HX('#331618'), boot: HX('#140f11'), blade: HX('#b9a696'), grip: HX('#1a1315'), eye: HX('#ffe27a'),
        dark: HX('#181012'), accent: HX('#ff7a3c'), glow: HX('#ff8a3c'), rope: HX('#b88b4c'),
      });
      stance = { hipY: 1.58, ff: 0.38, fb: -0.44, lean: 0.09, hsx: 0.52, hsy: 2.02, hox: -0.1, hoy: 2.16, ang: 1.12 };
      scale = 1.13; bladeLen = 2.02; bladeW = 0.2; bladeCurve = 0.07;
      trail = HX('#ff9a4a'); edge = HX('#ff8a3c'); aura = HX('#ff7a3c'); hairStyle = 'oni';
    } else if (unit === 'raven') {
      Object.assign(C, {
        skin: HX('#d9c7b2'), cloak: HX('#121724'), cloak2: HX('#0b0f19'), green: HX('#37e0a4'), green2: HX('#146b5c'),
        mask: HX('#d8d3c2'), beak: HX('#a99a7e'), hat: HX('#191821'), hat2: HX('#262533'), trim: HX('#8a7a5c'),
        blade: HX('#dbe9e4'), grip: HX('#14141b'), boot: HX('#10121a'), eye: HX('#9cffd8'), dark: HX('#0d1017'),
        accent: HX('#37e0a4'), glow: HX('#6cffc0'), feather: HX('#1e3a38'), feather2: HX('#34c99a'),
      });
      stance = { hipY: 1.62, ff: 0.3, fb: -0.36, lean: 0.1, hsx: 0.44, hsy: 2.12, hox: 0.02, hoy: 2.05, ang: 0.94 };
      scale = 1.03; bladeLen = 1.55; bladeW = 0.095; bladeCurve = 0.13;
      trail = HX('#6cffc0'); edge = HX('#6cffc0'); aura = HX('#6cffc0'); hairStyle = 'raven';
    } else if (unit === 'fox') {
      Object.assign(C, {
        skin: HX('#f2d9c3'), fur: HX('#f2f5ff'), fur2: HX('#c6d4ea'), robe: HX('#e6edf6'), robe2: HX('#c0cede'),
        cyan: HX('#62e4ff'), cyan2: HX('#1a6c94'), orange: HX('#ff8a4a'), mask: HX('#fbfdfd'), dark: HX('#1b2940'),
        trim: HX('#d8c07a'), blade: HX('#e3f8ff'), grip: HX('#203246'), boot: HX('#22354d'), eye: HX('#b8f8ff'),
        accent: HX('#62e4ff'), glow: HX('#9af2ff'), armor: HX('#eef4fb'), armor2: HX('#7ecbe6'),
      });
      stance = { hipY: 1.64, ff: 0.3, fb: -0.36, lean: 0.08, hsx: 0.48, hsy: 2.06, hox: 0.06, hoy: 2.02, ang: 1.0 };
      scale = 1.07; bladeLen = 1.66; bladeW = 0.105; bladeCurve = 0.12;
      trail = HX('#a8f4ff'); edge = HX('#9af2ff'); aura = HX('#8fe8ff'); hairStyle = 'fox';
    } else {
      Object.assign(C, {
        skin: HX('#e8c9a8'), hair: HX('#1a1218'), robe: HX('#3a1a52'), robe2: HX('#241034'), gold: HX('#c9a458'),
        gold2: HX('#e6c47e'), crimson: HX('#7a1c2e'), fur: HX('#f3ead7'), mask: HX('#e2c07c'), blade: HX('#f0dfa8'),
        grip: HX('#2a162c'), boot: HX('#241226'), eye: HX('#fff2b0'), armor: HX('#c9a458'), armor2: HX('#8a2430'),
        dark: HX('#1c0f26'), accent: HX('#ffd86a'), glow: HX('#ffe08a'),
      });
      stance = { hipY: 1.68, ff: 0.32, fb: -0.38, lean: 0.06, hsx: 0.58, hsy: 2.12, hox: 0.02, hoy: 2.15, ang: 1.1 };
      scale = 1.16; bladeLen = 1.95; bladeW = 0.15; bladeCurve = 0.08;
      trail = HX('#ffe08a'); edge = HX('#ffe08a'); aura = HX('#ffd86a'); hairStyle = 'emperor';
    }
    if (elite) {
      scale *= 1.075;
      if (unit === 'oni') {
        C.skin = HX('#ea5a3e'); C.armor = HX('#3a1518'); C.armor2 = HX('#c83622'); C.armor3 = HX('#f05a2e'); C.gold = HX('#ffe08a');
        C.mane = HX('#f03a1e'); C.mane2 = HX('#ff8a44'); C.blade = HX('#b09a86'); edge = HX('#ffb347'); trail = HX('#ffb347'); aura = HX('#ffb04a');
        C.accent = HX('#ffb04a'); C.glow = HX('#ffb04a');
      } else if (unit === 'raven') {
        C.cloak = HX('#171326'); C.cloak2 = HX('#0c0a17'); C.green = HX('#b88cff'); C.green2 = HX('#4a2b86');
        C.mask = HX('#d2cbe4'); C.hat = HX('#1a1430'); C.hat2 = HX('#2a2148'); C.trim = HX('#d4b06a');
        C.blade = HX('#e8dcff'); C.eye = HX('#d6c2ff'); C.feather = HX('#2a2148'); C.feather2 = HX('#9a70e8');
        edge = HX('#c3a0ff'); trail = HX('#c3a0ff'); aura = HX('#c3a0ff'); C.accent = HX('#b58cff'); C.glow = HX('#c3a0ff');
      } else if (unit === 'fox') {
        C.fur = HX('#f3d9e6'); C.fur2 = HX('#b48bb8'); C.robe = HX('#3c1e4e'); C.robe2 = HX('#241230');
        C.cyan = HX('#ff9a3c'); C.cyan2 = HX('#7a3a1e'); C.orange = HX('#ffb15c'); C.mask = HX('#ffd9a8');
        C.dark = HX('#1e1028'); C.trim = HX('#ffcf8a'); C.blade = HX('#ffe4c0'); C.eye = HX('#ffd27a');
        C.grip = HX('#2e1936'); C.armor = HX('#ffe0b4'); C.armor2 = HX('#8a4a86'); C.robe2 = HX('#2a1436');
        edge = HX('#ffb15c'); trail = HX('#ffb15c'); aura = HX('#ffb15c'); C.accent = HX('#ffb15c'); C.glow = HX('#ffb15c'); C.robe = HX('#3c1e4e');
      } else {
        C.robe = HX('#4a1d5e'); C.robe2 = HX('#2a1038'); C.gold = HX('#e8cc84'); C.gold2 = HX('#f8e8b0');
        C.crimson = HX('#a11b2e'); C.hair = HX('#efebff'); C.mask = HX('#eed69a'); C.blade = HX('#f8ecc0');
        C.eye = HX('#ffffff'); C.armor = HX('#e2c47c'); C.armor2 = HX('#a82336'); C.accent = HX('#fff0b0');
        edge = HX('#fff4c0'); trail = HX('#fff0b0'); aura = HX('#fff0b0'); C.glow = HX('#fff0b0');
      }
    }
    const cloth = [];
    if (unit === 'ronin') {
      cloth.push({ at: 'neck', off: [-0.14, -0.08, 0.17], z: 0.17, len: 2.15, w0: 0.42, w1: 0.22, segs: 9, n: 0.17, col: C.teal, tip: C.teal, emis: 0.08, grav: -4.2, phase: 0.3, trim: null });
      cloth.push({ at: 'neck', off: [-0.16, -0.1, -0.14], z: -0.14, len: 1.95, w0: 0.36, w1: 0.18, segs: 8, col: C.teal, tip: C.teal2, emis: 0.06, grav: -4.6, phase: 2.1, trim: null });
      cloth.push({ at: 'neck', off: [-0.2, -0.16, 0.22], z: 0.22, len: 1.15, w0: 0.44, w1: 0.36, segs: 6, col: C.robe, tip: C.robe2, emis: 0.01, grav: -7.0, phase: 1.2, trim: C.teal });
      cloth.push({ at: 'neck', off: [-0.22, -0.16, -0.2], z: -0.2, len: 1.05, w0: 0.4, w1: 0.32, segs: 6, col: C.robe, tip: C.robe2, emis: 0.01, grav: -7.2, phase: 4.0, trim: C.teal });
    } else if (unit === 'oni') {
      for (let i = 0; i < 3; i++) cloth.push({ at: 'head', off: [-0.24, 0.1 - i * 0.08, 0], z: (i - 1) * 0.17, len: 1.0 + i * 0.2, w0: 0.34, w1: 0.16, segs: 6, col: C.mane, tip: C.mane2, emis: 0.15, grav: -5.8, phase: 0.6 + i * 1.8, trim: null });
      cloth.push({ at: 'hip', off: [-0.22, 0.22, 0.2], z: 0.2, len: 1.55, w0: 0.28, w1: 0.16, segs: 7, col: C.crimson || C.armor3, tip: C.gold, emis: 0.04, grav: -6.8, phase: 2.4, trim: null });
      cloth.push({ at: 'hip', off: [-0.24, 0.18, -0.18], z: -0.18, len: 1.4, w0: 0.26, w1: 0.14, segs: 7, col: C.armor2, tip: C.gold, emis: 0.04, grav: -7.0, phase: 4.2, trim: null });
    } else if (unit === 'raven') {
      cloth.push({ at: 'neck', off: [-0.26, -0.06, 0.26], z: 0.26, len: 2.35, w0: 0.78, w1: 1.05, segs: 9, col: C.cloak, tip: C.cloak2, emis: 0.02, grav: -7.0, phase: 0.2, trim: C.green, trimW: 0.05 });
      cloth.push({ at: 'neck', off: [-0.26, -0.1, -0.22], z: -0.22, len: 2.1, w0: 0.58, w1: 0.8, segs: 8, col: C.cloak2, tip: C.cloak, emis: 0.02, grav: -7.4, phase: 2.7, trim: C.green, trimW: 0.045 });
      cloth.push({ at: 'head', off: [-0.28, 0.22, 0.2], z: 0.2, len: 1.35, w0: 0.14, w1: 0.08, segs: 6, col: C.green, tip: C.green2, emis: 0.12, grav: -5.0, phase: 1.1, trim: null });
      cloth.push({ at: 'head', off: [-0.3, 0.2, -0.18], z: -0.18, len: 1.2, w0: 0.12, w1: 0.07, segs: 6, col: C.green2, tip: C.green, emis: 0.1, grav: -5.2, phase: 3.6, trim: null });
    } else if (unit === 'fox') {
      cloth.push({ at: 'neck', off: [-0.14, -0.08, 0.16], z: 0.16, len: 1.75, w0: 0.34, w1: 0.18, segs: 8, col: C.cyan, tip: C.cyan2, emis: 0.12, grav: -4.6, phase: 0.8, trim: null });
      cloth.push({ at: 'hip', off: [-0.24, 0.16, 0.22], z: 0.22, len: 1.1, w0: 0.4, w1: 0.32, segs: 5, col: C.robe, tip: C.robe2, emis: 0.02, grav: -7.2, phase: 2.2, trim: C.cyan });
      cloth.push({ at: 'hip', off: [-0.26, 0.14, -0.2], z: -0.2, len: 1.0, w0: 0.36, w1: 0.28, segs: 5, col: C.robe2, tip: C.robe, emis: 0.02, grav: -7.4, phase: 4.5, trim: C.cyan });
    } else {
      cloth.push({ at: 'neck', off: [-0.28, -0.08, 0.0], z: 0.0, len: 2.75, w0: 1.0, w1: 1.45, segs: 10, col: C.robe, tip: C.robe2, emis: 0.06, grav: -7.6, phase: 0.4, trim: C.gold, trimW: 0.07 });
      cloth.push({ at: 'hip', off: [-0.24, 0.24, 0.22], z: 0.22, len: 1.8, w0: 0.24, w1: 0.14, segs: 7, col: C.crimson, tip: C.gold, emis: 0.1, grav: -6.0, phase: 2.0, trim: null });
      cloth.push({ at: 'hip', off: [-0.26, 0.2, -0.2], z: -0.2, len: 1.65, w0: 0.22, w1: 0.13, segs: 7, col: C.crimson, tip: C.gold, emis: 0.1, grav: -6.2, phase: 4.1, trim: null });
      cloth.push({ at: 'neck', off: [-0.3, -0.1, 0.34], z: 0.34, len: 2.3, w0: 0.5, w1: 0.72, segs: 8, col: C.robe2, tip: C.robe, emis: 0.04, grav: -7.2, phase: 1.5, trim: C.gold, trimW: 0.05 });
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
        p = mixPose(base, wind, smooth(0, 0.92, f.age / Math.max(0.02, a.wind)));
      } else if (f.age < a.wind + a.live) {
        p = mixPose(wind, live, easeOut((f.age - a.wind) / Math.max(0.02, a.live)));
      } else {
        const rec = clamp((f.age - a.wind - a.live) / Math.max(0.02, a.end - a.wind - a.live), 0, 1);
        p = mixPose(live, base, smooth(0.12, 1, rec));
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
      p = Object.assign({}, base, {
        hipY: 1.5, lean: -0.3, hipX: -0.14, footFx: 0.2, footFy: 0.12, footBx: -0.46, footBy: 0.12,
        handSx: 0.08, handSy: 2.56, ang: 1.5, handOx: -0.04, handOy: 2.38, yaw: -0.14, grip: spec.twoHand ? 1 : 0,
      });
    } else if (act === 'hurt') {
      const k = clamp(f.age / 0.1, 0, 1);
      p = Object.assign({}, base, {
        hipY: 1.54 - 0.06 * k, lean: -0.34 * k, hipX: -0.14 * k, head: -0.04 * k,
        footFx: 0.1, footFy: 0.12, footBx: -0.34, footBy: 0.12,
        handSx: 0.06, handSy: 2.36, ang: 1.32, handOx: -0.1, handOy: 2.32, yaw: -0.12 * k, grip: spec.twoHand ? 0 : 0,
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
    if (act === 'attack') rate = 44;
    else if (act === 'dash') rate = 40;
    else if (act === 'hurt') rate = 32;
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

    // ------ skeleton ------
    const hip = [p.hipX, p.hipY, 0];
    const td = [Math.sin(p.lean), Math.cos(p.lean), 0];
    const chest = [hip[0] + td[0] * 0.95, hip[1] + td[1] * 0.95, 0];
    const neck = [hip[0] + td[0] * 1.08, hip[1] + td[1] * 1.08, 0];
    const headC = [chest[0] + td[0] * 0.44 + p.head * 0.25, chest[1] + td[1] * 0.44 + 0.17, 0.02];
    const shBase = [chest[0] + td[0] * 0.11 + 0.02, chest[1] + td[1] * 0.11 + 0.03, 0];
    const shS = [shBase[0], shBase[1], 0.34];
    const shO = [shBase[0] - 0.01, shBase[1] - 0.01, -0.32];
    // legs
    const hipLF = [hip[0], hip[1], 0.18], hipLB = [hip[0], hip[1], -0.18];
    const tgtF = [p.footFx, p.footFy, 0.22], tgtB = [p.footBx, p.footBy, -0.22];
    const legF = ik2(hipLF, tgtF, 0.82, 0.84, 1);
    const legB = ik2(hipLB, tgtB, 0.82, 0.84, 1);
    // arms
    const handSTgt = [p.handSx, p.handSy, 0.4];
    const handS = ik2(shS, handSTgt, 0.62, 0.62, -1);
    let offTgt;
    if (p.grip > 0.5) offTgt = [handS.end[0] - Math.cos(p.ang) * 0.29, handS.end[1] - Math.sin(p.ang) * 0.29, 0.32];
    else offTgt = [p.handOx, p.handOy, -0.17];
    const handO = ik2(shO, offTgt, 0.6, 0.6, -1);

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
      add(T().taper, M4.trs(hip[0] - 0.02, hip[1] - 0.14, 0, 0, 0, -p.lean * 0.5, 0.54, 0.56, 0.58), C.navy, 0.82, 0.02);
      // white haori tails at front / side
      add(T().box, M4.trs(hip[0] - 0.18, hip[1] + 0.12, 0.34, 0, 0, 0.12, 0.2, 0.62, 0.06), C.robe, 0.84, 0.01);
    } else if (spec.unit === 'oni') {
      add(T().taper, M4.trs(hip[0], hip[1] - 0.1, 0, 0, 0, -p.lean * 0.4, 0.58, 0.58, 0.6), C.cloth, 0.84, 0.02);
      // tassets
      for (const [tx, tz, ty, ry] of [[0.24, 0.26, -0.12, 0], [-0.2, 0.28, -0.14, 0.2], [0.05, 0.42, -0.08, 0], [-0.28, 0.14, -0.1, 0.5], [0.1, -0.34, -0.12, 0]]) {
        add(T().box, M4.trs(hip[0] + tx, hip[1] + ty, tz, 0, ry, 0.08, 0.34, 0.62, 0.1), C.armor2, 0.42, 0.32, 0);
        add(T().box, M4.trs(hip[0] + tx, hip[1] + ty - 0.3, tz + 0.02, 0, ry, 0.08, 0.36, 0.1, 0.12), C.gold, 0.3, 0.9, 0.3);
      }
    } else if (spec.unit === 'fox') {
      add(T().taper, M4.trs(hip[0], hip[1] - 0.12, 0, 0, 0, -p.lean * 0.4, 0.52, 0.54, 0.56), C.robe, 0.84, 0.01);
      add(T().box, M4.trs(hip[0] - 0.22, hip[1] - 0.1, 0.28, 0, 0, 0.1, 0.18, 0.7, 0.06), C.cyan, 0.75, 0.05, 0.2);
      add(T().box, M4.trs(hip[0] + 0.05, hip[1] - 0.1, 0.34, 0, 0, 0.05, 0.2, 0.64, 0.06), C.robe2, 0.84, 0.01);
    } else if (spec.unit === 'emperor') {
      // layered robe skirt
      add(T().taper, M4.trs(hip[0], hip[1] - 0.14, 0, 0, 0, -p.lean * 0.4, 0.58, 0.64, 0.62), C.robe, 0.74, 0.08, 0.04);
      add(T().taper, M4.trs(hip[0] - 0.04, hip[1] - 0.2, 0.14, 0, 0, -p.lean * 0.4, 0.45, 0.6, 0.48), C.robe2, 0.7, 0.12, 0.05);
      // gold front panel
      add(T().box, M4.trs(hip[0] + 0.22, hip[1] - 0.26, 0.36, 0, 0, 0.08, 0.32, 0.82, 0.08), C.crimson, 0.6, 0.1, 0.1);
      add(T().box, M4.trs(hip[0] + 0.22, hip[1] - 0.26, 0.405, 0, 0, 0.08, 0.08, 0.78, 0.04), C.gold, 0.24, 0.92, 0.55);
      for (let k = -1; k <= 1; k++) add(T().box, M4.trs(hip[0] + 0.25, hip[1] - 0.26 + k * 0.22, 0.42, 0, 0, 0.08, 0.16, 0.05, 0.03), C.gold2, 0.22, 0.94, 0.6);
    } else {
      add(T().taper, M4.trs(hip[0], hip[1] - 0.12, 0, 0, 0, -p.lean * 0.4, 0.52, 0.56, 0.56), C.cloak2, 0.84, 0.02);
      add(T().box, M4.trs(hip[0] - 0.2, hip[1] - 0.1, 0.27, 0, 0, 0.1, 0.16, 0.72, 0.06), C.feather, 0.8, 0.02);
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
      // shoulder cloth
      add(T().sphere, M4.trs(shS[0], shS[1], shS[2] - 0.03, 0, 0, -p.lean, 0.24, 0.2, 0.24), C.robe, 0.82, 0.01);
      add(T().sphere, M4.trs(shO[0], shO[1], -0.27, 0, 0, -p.lean, 0.22, 0.19, 0.22), C.robe, 0.82, 0.01);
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
      add(T().sphere, M4.trs(hip[0] + 0.28, hip[1] + 0.26, 0.32, 0, 0, 0, 0.16, 0.16, 0.16), C.gold, 0.3, 0.88, 0.35);
      // huge layered shoulder guards
      for (const [sh, zoff, sgn] of [[shS, 0.06, 1], [shO, -0.04, -1]]) {
        add(T().sphere, M4.trs(sh[0] + 0.02, sh[1] + 0.02, sh[2] + zoff, 0, 0, -p.lean, 0.35, 0.22, 0.38), C.armor2, 0.4, 0.36, 0.04);
        add(T().box, M4.trs(sh[0] + 0.02, sh[1] + 0.14, sh[2] + zoff, 0.12, 0, -p.lean - 0.2, 0.56, 0.12, 0.62), C.armor3, 0.38, 0.4, 0.03);
        add(T().box, M4.trs(sh[0] + 0.02, sh[1] + 0.22, sh[2] + zoff, 0.12, 0, -p.lean - 0.2, 0.44, 0.06, 0.5), C.gold, 0.28, 0.92, 0.32);
        add(T().cone, M4.trs(sh[0] + 0.06, sh[1] + 0.38, sh[2] + zoff, 0, 0, -0.25, 0.075, 0.34, 0.075), C.gold, 0.3, 0.9, 0.25);
        if (fi.spec.elite) add(T().cone, M4.trs(sh[0] - 0.08, sh[1] + 0.36, sh[2] + zoff + 0.1, 0, 0, -0.35, 0.065, 0.3, 0.065), C.gold2 || C.gold, 0.28, 0.92, 0.3);
      }
      // waist sash knots
      add(T().box, M4.trs(hip[0] - 0.26, hip[1] + 0.1, 0.26, 0, 0, 0.16, 0.14, 0.5, 0.06), C.mane, 0.75, 0.02, 0.04);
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

    // ------ head & hair / masks ------
    // neck
    lcyl([neck[0], neck[1] - 0.05, 0], [headC[0] - td[0] * 0.08, headC[1] - 0.17, 0.01], 0.12, spec.unit === 'oni' ? C.skin : spec.unit === 'emperor' ? C.skin : C.skin, 0.72, 0.02);
    const headB = M4.mul(root, M4.trs(headC[0], headC[1], headC[2], 0, 0, -p.lean * 0.55 - p.head * 0.4, 1, 1, 1));
    const hp = (tpl, lx, ly, lz, sx, sy, sz, c, ro = 0.65, me = 0.02, em = 0, rx = 0, ry = 0, rz = 0) => mb.add(tpl, M4.mul(headB, M4.trs(lx, ly, lz, rx, ry, rz, sx, sy, sz)), c, ro, me, em);
    const hseg = (a, b, r, c, ro = 0.6, me = 0.05, em = 0) => mb.add(T().cone, M4.mul(headB, M4.alignY(a, b, r, 0.7)), c, ro, me, em);
    const skinC = spec.unit === 'oni' ? C.skin : spec.unit === 'fox' ? C.skin : C.skin;
    hp(T().sphere, 0, 0, 0, 0.26, 0.29, 0.25, skinC, 0.66, 0.02);
    // jaw/chin
    hp(T().sphere, 0.08, -0.15, 0, 0.19, 0.17, 0.19, skinC, 0.66, 0.02);

    if (spec.unit === 'ronin') {
      // white spiky hair
      hp(T().sphere, -0.05, 0.1, 0, 0.28, 0.25, 0.27, C.hair, 0.55, 0.04, 0.05);
      hp(T().sphere, -0.14, 0.02, 0, 0.25, 0.3, 0.28, C.hair, 0.58, 0.04, 0.04);
      const spikes = [
        [[-0.14, 0.26, 0.02], [-0.46, 0.62, 0.08], 0.13], [[-0.04, 0.3, -0.12], [-0.12, 0.72, -0.28], 0.13],
        [[0.02, 0.3, 0.1], [0.12, 0.68, 0.24], 0.12], [[-0.2, 0.2, 0.16], [-0.52, 0.38, 0.34], 0.11],
        [[-0.16, 0.16, -0.18], [-0.48, 0.34, -0.36], 0.11], [[0.12, 0.22, 0.02], [0.36, 0.48, 0.06], 0.1],
        [[0.14, 0.12, 0.12], [0.36, 0.22, 0.22], 0.085], [[-0.1, 0.08, 0.22], [-0.3, 0.16, 0.46], 0.09],
        [[0.1, 0.12, -0.14], [0.3, 0.2, -0.3], 0.085],
      ];
      for (const [a, b, r] of spikes) hseg(a, b, r, C.hair, 0.52, 0.04, 0.06);
      // fringe strands falling over the brow
      hseg([0.14, 0.2, 0.12], [0.36, 0.02, 0.19], 0.085, C.hair, 0.52, 0.04, 0.05);
      hseg([0.17, 0.2, -0.06], [0.35, 0.0, -0.12], 0.075, C.hair2, 0.54, 0.04, 0.04);
      hp(T().sphere, 0.14, -0.15, 0.0, 0.16, 0.13, 0.245, C.teal, 0.6, 0.05, 0.14);
      hp(T().torus, 0.02, 0.02, 0.0, 0.24, 0.4, 0.25, C.teal2, 0.55, 0.08, 0.12, 0.2);
      // eyes: luminous slits
      for (const s of [-1, 1]) {
        hp(T().box, 0.24, 0.06, 0.105 * s, 0.045, 0.032, 0.09, C.eye, 0.3, 0.2, 4.8, 0, 0, 0);
        hp(T().box, 0.245, 0.095, 0.105 * s, 0.05, 0.025, 0.12, C.hair2, 0.55, 0.05, 0, 0, 0, s * 0.22);
      }
      // headband knot / tails
      hp(T().box, 0.06, 0.2, 0.27, 0.16, 0.06, 0.03, C.teal, 0.6, 0.05, 0.15);
    } else if (spec.unit === 'oni') {
      // crimson oni mask / face
      hp(T().sphere, 0.06, -0.02, 0, 0.24, 0.25, 0.24, C.skin, 0.48, 0.08, 0.05);
      hp(T().box, 0.2, 0.08, 0, 0.11, 0.09, 0.34, C.armor2, 0.42, 0.32, 0.03);
      hp(T().box, 0.235, 0.13, 0, 0.045, 0.04, 0.36, C.gold, 0.28, 0.9, 0.35);
      // red painted cheek / brow marks
      for (const s of [-1, 1]) {
        hp(T().box, 0.25, 0.0, 0.12 * s, 0.05, 0.15, 0.055, C.armor3, 0.4, 0.25, 0.15, 0, 0, s * 0.25);
      }
      // fangs
      for (const s of [-1, 1]) {
        hp(T().cone, 0.25, -0.2, 0.08 * s, 0.055, 0.17, C.horn, 0.35, 0.15, 0.08, 0, 0, Math.PI);
        hp(T().cone, 0.23, -0.19, 0.15 * s, 0.04, 0.11, C.horn, 0.35, 0.15, 0.08, 0, 0, Math.PI);
      }
      hp(T().box, 0.27, -0.11, 0, 0.06, 0.045, 0.24, C.dark, 0.5, 0.1);
      // glowing eyes
      for (const s of [-1, 1]) {
        hp(T().sphere, 0.24, 0.08, 0.11 * s, 0.055, 0.038, 0.075, C.eye, 0.25, 0.2, 6.5);
        hp(T().box, 0.23, 0.15, 0.11 * s, 0.07, 0.055, 0.15, C.armor2, 0.45, 0.3);
      }
      // horns: sweeping ivory + gold bands (dark roots)
      for (const s of [-1, 1]) {
        const a = [0.0, 0.18, 0.17 * s], b = [0.08, 0.42, 0.24 * s], c = [0.24, 0.64, 0.32 * s], d = [0.44, 0.78, 0.32 * s];
        hseg(a, b, 0.082, C.armor3, 0.4, 0.3, 0.06);
        hseg(b, c, 0.068, C.horn, 0.36, 0.16, 0.12);
        hseg(c, d, 0.036, C.horn, 0.36, 0.16, 0.12);
        hp(T().torus, b[0], b[1], b[2], 0.09, 0.5, 0.09, C.gold, 0.26, 0.9, 0.4, 0, 0, 0.4);
        hp(T().torus, c[0], c[1], c[2], 0.078, 0.5, 0.078, C.gold, 0.26, 0.9, 0.4, 0, 0, 0.7);
        if (spec.elite) hseg([c[0] + 0.06, c[1] + 0.1, c[2] + 0.1 * s], [c[0] + 0.24, c[1] + 0.34, c[2] + 0.14 * s], 0.038, C.gold, 0.26, 0.9, 0.5);
      }
      // wild mane: layered flame-like locks
      const mane = [
        [[-0.16, 0.28, 0.02], [-0.62, 0.62, 0.08], 0.19], [[-0.12, 0.22, 0.16], [-0.58, 0.36, 0.34], 0.17],
        [[-0.12, 0.22, -0.16], [-0.58, 0.34, -0.36], 0.17], [[-0.22, 0.08, 0.04], [-0.74, 0.12, 0.12], 0.18],
        [[-0.2, 0.0, 0.18], [-0.62, -0.16, 0.36], 0.15], [[-0.2, 0.0, -0.18], [-0.62, -0.18, -0.36], 0.15],
        [[0.0, 0.34, 0.02], [-0.22, 0.8, 0.1], 0.16], [[0.12, 0.3, 0.14], [0.1, 0.74, 0.3], 0.12],
      ];
      for (let mi = 0; mi < mane.length; mi++) hseg(mane[mi][0], mane[mi][1], mane[mi][2], mi % 3 === 0 ? C.mane2 : C.mane, 0.7, 0.05, 0.14);
      // forehead crest
      hp(T().torus, 0.11, 0.26, 0, 0.16, 0.36, 0.16, C.gold, 0.25, 0.92, 0.45, 0.2);
      hp(T().cone, 0.14, 0.38, 0, 0.065, 0.22, C.gold, 0.26, 0.92, 0.5, 0, 0, 0.3);
    } else if (spec.unit === 'raven') {
      // dark hair / feathers
      hp(T().sphere, -0.06, 0.08, 0, 0.26, 0.24, 0.26, C.cloak2, 0.68, 0.03);
      for (const [x, y, z, lx, ly, lz] of [[-0.12, 0.1, 0.16, -0.42, -0.14, 0.3], [-0.14, 0.12, -0.14, -0.46, -0.1, -0.28], [-0.16, 0.02, 0, -0.5, -0.22, 0.04]]) hseg([x, y, z], [lx, ly, lz], 0.12, C.cloak2, 0.8, 0.02, 0.04);
      // wide kasa hat
      hp(T().cone, -0.03, 0.44, 0, 0.68, 0.35, C.hat, 0.52, 0.06, 0.01);
      hp(T().torus, -0.03, 0.29, 0, 0.6, 0.9, 0.6, C.hat2, 0.55, 0.08, 0.02);
      hp(T().cyl, -0.03, 0.28, 0, 0.47, 0.09, C.green, 0.42, 0.2, 0.3);
      // wide mask + long beak
      hp(T().sphere, 0.18, -0.02, 0, 0.19, 0.2, 0.23, C.mask, 0.42, 0.12, 0.03);
      hp(T().box, 0.26, 0.08, 0, 0.12, 0.06, 0.34, C.hat2, 0.5, 0.1);
      hseg([0.26, -0.03, 0], [0.68, -0.14, 0], 0.1, C.beak, 0.42, 0.12, 0.02);
      hseg([0.3, 0.0, 0], [0.58, 0.0, 0], 0.055, C.hat2, 0.5, 0.1);
      for (const s of [-1, 1]) {
        hp(T().sphere, 0.26, 0.07, 0.1 * s, 0.045, 0.033, 0.06, C.eye, 0.25, 0.2, 6.0);
        hp(T().box, 0.25, 0.12, 0.1 * s, 0.06, 0.035, 0.12, C.hat2, 0.5, 0.1, 0, 0, 0, s * 0.3);
      }
      // feather crest on the hat
      for (const [s, x] of [[1, 0.02], [-1, -0.1]]) {
        hseg([x, 0.62, 0.22 * s], [x - 0.36, 1.05, 0.4 * s], 0.075, s > 0 ? C.feather2 : C.green2, 0.58, 0.05, 0.18);
        hseg([x, 0.6, 0.3 * s], [x - 0.48, 0.88, 0.52 * s], 0.055, C.green, 0.55, 0.05, 0.22);
      }
    } else if (spec.unit === 'fox') {
      // white hair
      hp(T().sphere, -0.06, 0.08, 0, 0.27, 0.25, 0.27, C.fur, 0.7, 0.03, 0.04);
      for (const [x, y, z, lx, ly, lz, r] of [[-0.12, 0.16, 0.14, -0.46, 0.04, 0.34, 0.12], [-0.14, 0.14, -0.14, -0.48, 0.0, -0.34, 0.12], [-0.18, 0.04, 0, -0.56, -0.28, 0.04, 0.13], [-0.08, 0.26, 0, -0.3, 0.5, 0.1, 0.11]]) hseg([x, y, z], [lx, ly, lz], r, C.fur, 0.72, 0.02, 0.05);
      // fox mask
      hp(T().sphere, 0.18, -0.03, 0, 0.2, 0.23, 0.23, C.mask, 0.38, 0.12, 0.07);
      hseg([0.26, -0.02, 0], [0.55, -0.11, 0], 0.095, C.mask, 0.38, 0.1, 0.08);
      hp(T().sphere, 0.5, -0.1, 0, 0.06, 0.055, 0.065, C.dark, 0.4, 0.1);
      // red / cyan markings
      for (const s of [-1, 1]) {
        hp(T().box, 0.33, 0.11, 0.1 * s, 0.1, 0.045, 0.06, C.cyan, 0.35, 0.2, 1.4, 0, 0, s * 0.4);
        hp(T().sphere, 0.28, 0.05, 0.11 * s, 0.05, 0.038, 0.055, C.eye, 0.25, 0.2, 6.5);
        hp(T().box, 0.22, 0.16, 0.15 * s, 0.12, 0.04, 0.07, C.orange, 0.4, 0.2, 0.6, 0, 0, s * 0.55);
      }
      hp(T().box, 0.35, 0.02, 0, 0.1, 0.035, 0.05, C.orange, 0.4, 0.2, 0.5);
      // ears: tall fox ears with dark tips
      for (const s of [-1, 1]) {
        const b = [-0.08, 0.34, 0.17 * s];
        hseg(b, [b[0] + 0.02, 0.82, 0.27 * s], 0.13, C.fur, 0.7, 0.02, 0.06);
        hseg([b[0] + 0.01, 0.66, 0.24 * s], [b[0] + 0.02, 0.88, 0.29 * s], 0.085, C.orange, 0.45, 0.2, 0.4);
        hseg(b, [b[0] + 0.16, 0.62, 0.24 * s], 0.06, C.cyan, 0.5, 0.15, 0.35);
      }
    } else {
      // emperor: crown, golden mask, long hair
      hp(T().sphere, -0.08, 0.08, 0, 0.27, 0.25, 0.27, C.hair, 0.42, 0.12, 0.06);
      for (const [x, y, z, lx, ly, lz, r] of [[-0.16, 0.1, 0.16, -0.62, -0.1, 0.34, 0.15], [-0.16, 0.08, -0.16, -0.64, -0.14, -0.34, 0.15], [-0.22, 0.0, 0, -0.74, -0.42, 0, 0.16], [-0.12, 0.28, 0, -0.34, 0.58, 0.08, 0.12]]) hseg([x, y, z], [lx, ly, lz], r, C.hair, 0.46, 0.1, 0.05);
      // golden mask covering brow & cheeks
      hp(T().sphere, 0.14, 0.0, 0, 0.21, 0.24, 0.23, C.mask, 0.3, 0.86, 0.35);
      hp(T().box, 0.24, 0.12, 0, 0.09, 0.075, 0.36, C.gold, 0.24, 0.92, 0.55);
      hp(T().box, 0.27, -0.08, 0, 0.06, 0.14, 0.2, C.gold, 0.24, 0.92, 0.45);
      for (const s of [-1, 1]) {
        hp(T().box, 0.3, 0.07, 0.105 * s, 0.055, 0.032, 0.09, C.eye, 0.2, 0.3, 8.0);
        hp(T().box, 0.29, 0.13, 0.11 * s, 0.08, 0.045, 0.14, C.gold, 0.22, 0.94, 0.55, 0, 0, s * 0.3);
        hp(T().torus, 0.37, -0.02, 0.18 * s, 0.07, 0.5, 0.07, C.gold, 0.22, 0.94, 0.6, 0, 0, s * 0.2);
      }
      // moustache and beard
      hseg([0.28, -0.13, 0.08], [0.48, -0.28, 0.14], 0.045, C.hair, 0.5, 0.08, 0.04);
      hseg([0.28, -0.13, -0.08], [0.48, -0.28, -0.14], 0.045, C.hair, 0.5, 0.08, 0.04);
      hp(T().cone, 0.18, -0.36, 0, 0.12, 0.34, C.hair, 0.55, 0.06, 0.04, 0, 0, Math.PI);
      // crown band + tall rays
      hp(T().torus, 0.0, 0.26, 0, 0.28, 0.5, 0.28, C.gold, 0.22, 0.94, 0.7, 0.1);
      hp(T().cyl, 0.0, 0.3, 0, 0.3, 0.12, C.gold, 0.22, 0.94, 0.65);
      const rays = spec.elite ? 9 : 7;
      for (let k = 0; k < rays; k++) {
        const a = (k / (rays - 1) - 0.5) * 2.3;
        const bx = 0.04 + Math.sin(a) * 0.28, bz = Math.cos(a) * 0.28;
        const len = 0.42 + (k % 2) * 0.22 + (spec.elite ? 0.16 : 0);
        hseg([bx, 0.36, bz], [bx + Math.sin(a) * 0.14, 0.36 + len, bz * 1.2], 0.055, C.gold, 0.2, 0.94, 0.85);
        hp(T().sphere, bx + Math.sin(a) * 0.14, 0.36 + len, bz * 1.2, 0.055, 0.065, 0.055, C.gold2 || C.gold, 0.18, 0.96, 1.1);
      }
      // halo disc behind the crown
      for (let k = 0; k < (spec.elite ? 2 : 1); k++) {
        hp(T().torus, -0.16 - k * 0.08, 0.28, 0, 0.62 + k * 0.24, 0.42, 0.62 + k * 0.24, k ? C.gold2 || C.gold : C.gold, 0.2, 0.95, 0.95, Math.PI / 2);
      }
      // floating flame orbs for the true emperor
      if (spec.elite) {
        for (let k = 0; k < 4; k++) {
          const a = k * 1.6 + time * 0.5;
          hp(T().sphere, Math.cos(a) * 0.52, 0.34 + Math.sin(a * 2) * 0.2, -0.26 + Math.sin(a) * 0.3, 0.09, 0.13, 0.09, C.gold2 || C.gold, 0.2, 0.3, 2.6);
        }
      }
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
      root, pose: p, sk, face, scale: sc, glow, edgeCol, trailCol,
    };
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
    return [(clamp(finite(f.x, 384), 46, 722) - 384) / 38, Math.max(0, f.y || 0) / 38 + height * st * 0.92, 0.25];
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
      const n = ult ? 46 : grab ? 22 : big ? 28 : 18;
      spawnSparks(stage, hx, hy, hz, col, n, ult ? 10.5 : big ? 8.2 : 6.6, { up: ult ? 2.0 : 1.2, bias: dir * (ult ? 2.0 : 1.2), hdr: ult ? 3.6 : 3.0 });
      if (big || crit) spawnShards(stage, hx, hy, hz, col, ult ? 20 : 10, ult ? 9 : 7, { bias: dir * 1.4 });
      spawnRing(stage, hx, hy, hz, col, ult ? 0.35 : 0.3, ult ? 3.3 : big ? 2.6 : 2.1, ult ? 0.44 : 0.32, { strength: ult ? 1.15 : 0.95 });
      if (ult) spawnRing(stage, hx, hy, hz, colMix(col, VC.white, 0.5), 0.25, 4.0, 0.5, { strength: 0.9 });
      spawnRing(stage, fp[0], 0.08, 0, col, 0.3, ult ? 2.8 : 2.0, 0.36, { ground: true, strength: 0.85 });
      spawnArc(stage, hx, hy, hz, col, ult ? 2.2 : big ? 1.8 : 1.4, ult ? 0.6 : big ? 0.4 : 0.3, dir, ult ? 0.26 : 0.17, { strength: ult ? 1.2 : 0.95 });
      spawnFlash(stage, hx, hy, hz, col, ult ? 0.75 : big ? 0.55 : 0.4, ult ? 13 : big ? 9 : 7, ult ? 0.3 : 0.2);
      if (grab) {
        spawnArc(stage, hx, hy, 0.4, VC.orange, 1.2, 0.34, dir, 0.16);
        spawnSmoke(stage, fp[0], 0.5, 0.2, 4, [0.4, 0.28, 0.24], { speed: 1.6, up: 1.2, alpha: 0.22 });
      }
      if (crit) {
        stage.finisher = { t: 0, dur: key === 'execute' ? 0.62 : 0.52, dir, color: col, strength: key === 'execute' ? 1.35 : ult ? 1.15 : 0.85 };
        spawnArc(stage, hx, hy, 0.6, col, 2.3, 0.62, dir, 0.3, { a0: -1.5, a1: 1.3, strength: 1.3 });
      }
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
      spawnArc(stage, gx, gy, 0.5, col, 1.9, 0.5, f.face || 1, 0.24, { a0: -1.45, a1: 1.35, strength: 1.4 });
      spawnFlash(stage, gx, gy, 0.6, col, 0.8, 12, 0.35);
      spawnEmbers(stage, gx, gy, 0.4, col, 18, { speed: 3.2, up: 2.8 });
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
      spawnArc(stage, gx, gy + 0.1, gz + 0.2, col, 2.1, 0.52, dir, 0.2, { strength: 1.2 });
      spawnFlash(stage, gx, gy, 0.4, col, 0.7, 10, 0.26);
      spawnSmoke(stage, gx, gy - 0.4, 0.2, 5, [0.42, 0.34, 0.28], { speed: 2.0, up: 1.2, alpha: 0.24 });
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
      spawnArc(stage, mx, my, mz + 0.25, VC.gold, 1.8, 0.42, 1, 0.18, { strength: 1.2 });
      spawnFlash(stage, mx, my, 0.5, VC.gold, 0.6, 9, 0.22);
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
      spawnArc(stage, fp[0], fp[1] + 0.2, 0.5, col, 2.1, 0.5, dir2, 0.26, { strength: 1.15 });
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
    if (stage.flash < 0.002) stage.flash = 0;
    if (stage.ca < 0.002) stage.ca = 0;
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
        life = a.ult ? 0.28 : a.execute ? 0.24 : 0.16;
        strength = a.ult ? 1.6 : a.execute ? 1.45 : a.key === 'counter' ? 1.25 : 1;
      }
    }
    if (active) {
      trail.push({ base: info.blade.base, mid: info.blade.mid, tip: info.blade.tip, t: time, life, color: info.trailCol, strength });
      if (trail.length > 26) trail.shift();
    }
    while (trail.length && time - trail[0].t > trail[0].life) trail.shift();
  }
  function buildTrails(stage, add, cam, time) {
    // Slash trails are rendered as a chain of additive comet sprites following the
    // blade tip + edge; robust and reads beautifully with bloom.
    for (let fi2 = 0; fi2 < 2; fi2++) {
      const pts = stage.trailPts[fi2];
      if (pts.length < 2) continue;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const fa = Math.max(0, 1 - (time - a.t) / a.life), fb = Math.max(0, 1 - (time - b.t) / b.life);
        if (fa <= 0.005 || fb <= 0.005) continue;
        const col = b.color;
        const white = [1.0, 0.98, 0.94];
        const steps = 3;
        for (let k = 0; k < steps; k++) {
          const t = k / steps;
          const tip = vlerp(a.tip, b.tip, t);
          const f = lerp(fa, fb, t);
          const sz = (0.34 + 0.42 * f) * b.strength;
          // soft wide halo + hot core along the tip path
          add.billboard(cam, tip[0], tip[1], tip[2], sz * 2.4, sz * 2.4, colMul(colMix(col, white, 0.15), 1.15), 0.2 * f * b.strength, 0, 0, 0, 0);
          add.billboard(cam, tip[0], tip[1], tip[2], sz * 1.15, sz * 1.15, colMix(colMul(col, 1.9), white, 0.45), 0.62 * f * b.strength, 2, 0, i + k, i * 0.7 + k);
        }
        // a glowing edge stroke from mid to tip
        const midS = vlerp(a.mid, b.mid, 0.5);
        add.billboard(cam, midS[0], midS[1], midS[2], 0.42 * b.strength, 0.42 * b.strength, colMul(colMix(col, white, 0.3), 1.5), 0.3 * (fa + fb) * 0.5 * b.strength, 0, 0, 0, 0);
      }
      // bright spark at the current tip
      const last = pts[pts.length - 1];
      add.billboard(cam, last.tip[0], last.tip[1], last.tip[2], 0.55 * last.strength, 0.55 * last.strength, colMix(colMul(last.color, 2.2), [1, 1, 1], 0.6), 0.7, 2, 0, 1, 0.4);
      add.billboard(cam, last.tip[0], last.tip[1], last.tip[2], 1.5 * last.strength, 1.5 * last.strength, colMul(last.color, 1.1), 0.22, 0, 0, 0, 0);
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
    if (list.length > 7) list.shift();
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
      if (f.age >= a.wind - 0.05 && f.age <= a.wind + a.live + 0.09) {
        if (a.ult || ['lunge', 'counter', 'blink', 'execute', 'chargeMax', 'judgment', 'cleave', 'dive'].includes(f.attack)) hot = true;
      }
    }
    if (f.act === 'charge' && f.charge > 0.72) hot = true;
    stage.ghostTimers[f.id] = Math.max(0, stage.ghostTimers[f.id] - dt);
    if (hot && stage.ghostTimers[f.id] <= 0) {
      captureGhost(stage, f, fi, time, tint, f.id ? 0.38 : 0.42, f.act === 'dash' ? 0.2 : 0.16);
      stage.ghostTimers[f.id] = 0.045;
    }
    stage.flashGhostTimers[f.id] = Math.max(0, stage.flashGhostTimers[f.id] - dt);
    if (f.glow > 0.015 && stage.flashGhostTimers[f.id] <= 0) {
      captureGhost(stage, f, fi, time, [0.85, 0.78, 0.66], 0.11 + Math.min(0.1, f.glow * 1.1), 0.065);
      stage.flashGhostTimers[f.id] = 0.03;
    }
  }
  function buildGhostBatch(stage, buf) {
    buf.reset();
    for (let i = 0; i < 2; i++) {
      for (const g of stage.ghosts[i]) {
        const k = 1 - g.age / g.life;
        const fade = Math.pow(Math.max(0, k), 1.5) * g.alpha0 * 0.85;
        const raw = g.raw;
        buf.ensure(raw.length);
        const a = buf.a;
        let o = buf.n;
        for (let j = 0; j < raw.length; j += 6) {
          a[o++] = raw[j]; a[o++] = raw[j + 1]; a[o++] = raw[j + 2];
          a[o++] = (raw[j + 3] * 0.35 + g.tint[0] * 0.55) * fade;
          a[o++] = (raw[j + 4] * 0.35 + g.tint[1] * 0.55) * fade;
          a[o++] = (raw[j + 5] * 0.35 + g.tint[2] * 0.55) * fade;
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
  function renderTransient(stage, d, cam, add, alpha, fx, time) {
    const dbg = stage.debug || {};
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
    // arcs (crescent slash sprites — quad-only, driver safe)
    if (!dbg.arcs) for (const a of stage.arcs) {
      const p = clamp(a.age / a.life, 0, 1);
      const fade = Math.pow(1 - p, 1.25) * a.strength;
      const pop = 0.84 + 0.26 * p;
      const ang = a.dir > 0 ? -0.58 : Math.PI + 0.58;
      const cx = a.x + a.dir * 0.16, cy = a.y + 0.15;
      add.billboard(cam, cx, cy, a.z + 0.02, a.radius * 3.2 * pop, a.radius * 2.6 * pop, colMul(a.color, 0.8), 0.2 * fade, 0, 0, 0, 0);
      add.billboard(cam, cx, cy, a.z + 0.06, a.radius * 2.5 * pop, a.radius * 2.0 * pop, colMul(a.color, 1.6), 0.68 * fade, 12, 0, a.seed, ang);
      add.billboard(cam, cx, cy, a.z + 0.08, a.radius * 2.0 * pop, a.radius * 1.55 * pop, colMix(colMul(a.color, 2.4), VC.white, 0.55), 0.85 * fade, 12, 0, a.seed + 0.4, ang);
    }
    // bolts (chain of additive sparks)
    if (!dbg.bolts) for (const b of stage.bolts) {
      const p = clamp(b.age / b.life, 0, 1);
      const fade = Math.pow(1 - p, 1.15) * b.strength;
      drawBoltQuads(add, cam, b.a, b.b, b.color, b.width * 0.62, fade, b.seed, time);
      drawBoltQuads(add, cam, b.a, b.b, VC.white, b.width * 0.3, fade * 0.8, b.seed + 5, time);
    }
    // impact glows / flash lights
    if (!dbg.flashes) for (const fl of stage.flashes) {
      const p = clamp(fl.age / fl.life, 0, 1);
      const fade = Math.pow(1 - p, 1.8) * Math.min(1.25, fl.power);
      add.billboard(cam, fl.x, fl.y, fl.z, 1.8 + 1.2 * fl.power, 1.8 + 1.2 * fl.power, colMul(fl.color, 1.5), fade * 0.55, 0, 0, 0, 0);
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
        if (!dbg.shards) add.billboard(cam, p.x, p.y, p.z, p.size * 2.0, p.size * 2.0, p.color, a, 5, 0, p.rot, p.rot + 0.3);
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

  function renderHazards(stage, d, cam, add, alpha, fx, time) {
    const th = stage.theme;
    const list = d.hazards || [];
    if (!list.length) return;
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
          add.ground(laneCenter, 0, 22, 1.35, 0.064, colMul(base, 1.5), 0.48 + 0.2 * pulse, 10, prog, seed, 0);
          add.ground(originX, 0, 2.8, 2.8, 0.066, colMul(base, 1.6), 0.55, 7, prog, 0.25 + seed, 0);
          if (isBeam) {
            const a = 0.24 + 0.22 * pulse + 0.16 * prog;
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
          add.ground(x, 0, sz, sz, 0.066, colMul(base, 1.7), 0.9, 7, prog, seed, 0);
          add.ground(x, 0, sz * 0.82, sz * 0.82, 0.068, colMul(base, 1.2), 0.55, 8, prog, seed + 0.3, 0);
          add.ground(x, 0, sz * 1.35, sz * 1.35, 0.063, colMul(base, 0.8), 0.24, 0, 0, seed, 0);
          const bh = kind === 'bolt' || kind === 'chain' ? 8.8 : 6.6;
          const a = 0.26 + 0.2 * pulse + 0.16 * prog;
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
        add.ground(x, 0, radius * 2.7, radius * 2.7, 0.066, colMul(cc, 1.8), 0.8 * k + 0.12, 0, 0, seed, 0);
        add.ground(x, 0, radius * 2.4, radius * 2.4, 0.072, colMul(cc, 2.0), 0.8 * k + 0.08, 8, 0.6, seed, 0);
        add.billboard(cam, x, 0.5, 0.25, 4.4, 4.4, colMul(cc, 1.3), 0.34 * k, 0, 0, 0, 0);
        const spikes = kind === 'shard'
          ? [[-0.34, 2.0, 0.72, 0.16], [0.28, 1.55, 0.6, -0.12], [0.02, 2.5, 0.55, 0.04]]
          : [[-0.42, 3.1, 0.85, 0.2], [0.36, 2.6, 0.78, -0.16], [0.0, 3.6, 0.72, 0.05]];
        spikes.forEach(([ox, sh, sw, lean], si) => {
          const hh = sh * (0.45 + 0.55 * k);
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
        add.billboard(cam, x, 1.8, 0.3, 6.0, 6.8, colMul(cc, 1.4), 0.44 * k, 0, 0, 0, 0);
        const hh = 4.2 * (0.55 + 0.45 * k);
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
        add.billboard(cam, x, (yDrop + 9.8) * 0.5, 0.05, big ? 1.8 : 1.1, 9.8 - yDrop, colMul(cc, 0.8), 0.16 * k, 13, 0.5, seed, 0);
        add.billboard(cam, x, (yDrop + 9.8) * 0.5, 0.1, big ? 0.55 : 0.34, 9.8 - yDrop, colMul(cc, 1.6), 0.32 * k, 13, 0.8, seed + 0.4, 0);
        for (let j = 0; j < num; j++) {
          const off = num === 1 ? 0 : (j - (num - 1) / 2) * (kind === 'rain' ? 0.9 : 0.6);
          const yy = yDrop + (j % 2) * 0.7 + 0.3;
          if (kind === 'sword' || kind === 'rain') {
            hzSword(add, cam, x + off, yy, 0.2 + j * 0.04, big ? 2.0 : 1.05, big ? 5.4 : 3.4, colMul(cc, big ? 1.65 : 1.4), (big ? 0.95 : 0.88) * k, seed + j, off * 0.16);
            hzSword(add, cam, x + off, yy, 0.25 + j * 0.04, big ? 1.1 : 0.58, big ? 4.6 : 2.8, colMix(colMul(cc, 2.0), white, 0.35), (big ? 0.7 : 0.62) * k, seed + j + 0.5, off * 0.16);
            add.billboard(cam, x + off, yy - 1.0, 0.15, 1.2, 2.6, colMul(cc, 1.3), 0.32 * k, 0, 0, 0, 0);
          } else {
            add.billboard(cam, x + off, yy, 0.25, 2.2 + 0.5 * (j % 2), 2.2 + 0.5 * (j % 2), colMul(cc, 2.1), 0.9 * k, 2, 0, j + idx, time * 3 + j);
            add.billboard(cam, x + off, yy, 0.25, 0.75, 0.75, colMix(colMul(cc, 2.2), white, 0.5), 0.8 * k, 0, 0, 0, 0);
            add.billboard(cam, x + off, yy - 1.2, 0.2, 0.45, 2.8, colMul(cc, 1.7), 0.35 * k, 11, 0, j, 0);
          }
        }
        if (tActive > 0.72) {
          const ik = smooth(0.72, 0.9, tActive) * (1 - smooth(0.92, 1, tActive) * 0.5);
          add.billboard(cam, x, 0.55, 0.4, 5.2 * (1 + 0.4 * ik), 2.4 * (1 + 0.4 * ik), colMul(cc, 2.2), 0.72 * ik * k, 0, 0, 0, 0);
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
      this.quadAdd = new QuadBatch(16384);
      this.quadShadow = new QuadBatch(512);
      this.quadAlpha = new QuadBatch(4096);
      this.ghostBatch = new VBuf(6, 16384);
      this.tune = { exposure: 0.93, bloom: 0.3, rays: 0.32, ao: 0.8, dof: 1.0, grain: 0.026, adaptive: true };
      this.debug = { weather: false, auras: false, hazards: false, transient: false, trails: false, ghosts: false, bloom: false, rays: false, dof: false, ao: false, flare: false };
      this.grade = { shadow: [1, 1, 1], high: [1, 1, 1] };
      this.env = null;
      this.envGlows = [];
      this.theme = THEME_LIST[0];
      resetFx(this, true);
      this._onResize = () => { this._resizePending = true; };
      this._onLost = (e) => { e.preventDefault(); this._contextLost = true; };
      this._onRestored = () => {
        try {
          this._initGLResources();
          this._envReady = false;
          if (this.env) this._uploadEnv();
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
          '#world>canvas.stage3d-canvas{z-index:0}';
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
      this._canvas = c;
      this._canvas.addEventListener('webglcontextlost', this._onLost, false);
      this._canvas.addEventListener('webglcontextrestored', this._onRestored, false);
    }
    _cleanupDom() {
      try {
        if (this._canvas) {
          this._canvas.removeEventListener('webglcontextlost', this._onLost, false);
          this._canvas.removeEventListener('webglcontextrestored', this._onRestored, false);
          if (this._canvas.parentNode) this._canvas.parentNode.removeChild(this._canvas);
        }
        if (this._style && this._style.parentNode) this._style.parentNode.removeChild(this._style);
      } catch (e) {}
      this._canvas = null;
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
        sky: P('sky', GLSL.fullscreenVS, GLSL.skyFS),
        lit: P('lit', GLSL.litVS, GLSL.litFS),
        shadow: P('shadow', GLSL.shadowVS, GLSL.shadowFS),
        ghost: P('ghost', GLSL.ghostVS, GLSL.ghostFS),
        quad: P('quad', GLSL.quadVS, GLSL.quadFS),
        fx: P('fx', GLSL.fxVS, GLSL.fxFS),
        ao: P('ao', GLSL.fullscreenVS, GLSL.aoFS),
        aoBlur: P('aoBlur', GLSL.fullscreenVS, GLSL.aoBlurFS),
        down: P('down', GLSL.fullscreenVS, GLSL.downFS),
        bright: P('bright', GLSL.fullscreenVS, GLSL.brightFS),
        blur: P('blur', GLSL.fullscreenVS, GLSL.blurFS),
        godray: P('godray', GLSL.fullscreenVS, GLSL.godrayFS),
        composite: P('composite', GLSL.fullscreenVS, GLSL.compositeFS),
        fxaa: P('fxaa', GLSL.fullscreenVS, GLSL.fxaaFS),
      };
      this.fsVAO = gl.createVertexArray();
      this.noiseTex = createNoiseTexture(gl, 256);
      this._createBuffers();
      this._envReady = false;
    }
    _createBuffers() {
      const gl = this._gl;
      this.sb = {
        near: this._slot(_LIT_LAYOUT, 52, gl.STATIC_DRAW),
        far: this._slot(_LIT_LAYOUT, 52, gl.STATIC_DRAW),
        ground: this._slot(_LIT_LAYOUT, 52, gl.STATIC_DRAW),
        water: this._slot(_LIT_LAYOUT, 52, gl.STATIC_DRAW),
      };
      this.db = {
        chars: [this._slot(_LIT_LAYOUT, 52), this._slot(_LIT_LAYOUT, 52)],
        ghost: this._slot(_GHOST_LAYOUT, 24),
        fx: this._slot(_FX_LAYOUT, 36),
        qAdd: this._slot(_QUAD_LAYOUT, 52),
        qShadow: this._slot(_QUAD_LAYOUT, 52),
        qAlpha: this._slot(_QUAD_LAYOUT, 52),
      };
    }
    _uploadEnv() {
      const gl = this._gl;
      if (!gl || !this.env || !this.sb) return;
      const up = (slot, mb) => {
        const data = mb.buf.a.subarray(0, mb.buf.n);
        gl.bindBuffer(gl.ARRAY_BUFFER, slot.buf);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        slot.count = mb.buf.n / 13;
      };
      up(this.sb.near, this.env.near);
      up(this.sb.far, this.env.far);
      up(this.sb.ground, this.env.ground);
      up(this.sb.water, this.env.water);
      this._envReady = true;
    }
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
      // Keep the additive FX VBO at a stable minimum size (avoids tiny dynamic buffers
      // and keeps the same allocation path for trails, arcs and bolts).
      {
        const buf = this.fxBatch.buf;
        let data = buf.a.subarray(0, buf.n);
        if (data.length < 12288) {
          const padded = new Float32Array(12288);
          padded.set(data);
          data = padded;
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, this.db.fx.buf);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
        this.db.fx.count = buf.n / this.db.fx.floats;
      }
      up(this.db.qAdd, this.quadAdd.buf);
      up(this.db.qShadow, this.quadShadow.buf);
      up(this.db.qAlpha, this.quadAlpha.buf);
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
      if (this.shadow) {
        try {
          gl.deleteFramebuffer(this.shadow.fbo);
          gl.deleteTexture(this.shadow.tex);
        } catch (e) {}
        this.shadow = null;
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
      // --- shadow map ---
      const ss = this.shadowSize;
      const sh = { size: ss };
      sh.fbo = gl.createFramebuffer();
      sh.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, sh.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, ss, ss, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, sh.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sh.tex, 0);
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
      st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Stage3D: shadow framebuffer incomplete (0x' + st.toString(16) + ')');
      this.shadow = sh;
      // --- post targets ---
      const rt = {};
      rt.aoA = this._newRT(hw, hh, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
      rt.aoB = this._newRT(hw, hh, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
      rt.dofA = this._newRT(hw, hh, CI, gl.RGBA, CT, gl.LINEAR);
      rt.dofB = this._newRT(hw, hh, CI, gl.RGBA, CT, gl.LINEAR);
      rt.rays = this._newRT(hw, hh, CI, gl.RGBA, CT, gl.LINEAR);
      rt.bloomA = [this._newRT(hw, hh, CI, gl.RGBA, CT, gl.LINEAR), this._newRT(qw, qh, CI, gl.RGBA, CT, gl.LINEAR), this._newRT(ew, eh, CI, gl.RGBA, CT, gl.LINEAR)];
      rt.bloomT = [this._newRT(hw, hh, CI, gl.RGBA, CT, gl.LINEAR), this._newRT(qw, qh, CI, gl.RGBA, CT, gl.LINEAR), this._newRT(ew, eh, CI, gl.RGBA, CT, gl.LINEAR)];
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
      const dpr = Math.min(1.6, window.devicePixelRatio || 1);
      // Render at CSS resolution on standard displays, supersample up to 1.5x on hi-DPI.
      let scale = Math.min(1.5, Math.max(1.0, dpr));
      scale = Math.min(scale, 1600 / cw, 900 / ch);
      scale *= this._perf.scale || 1;
      scale = Math.max(0.5, Math.min(1.5, scale));
      let w = Math.round(cw * scale), h = Math.round(ch * scale);
      w = clamp(w, 320, 1600);
      h = clamp(h, 200, 900);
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
      this.cam = { dist: 19.2, follow: 0, time: 0 };
      this.lightning = null;
      this.lightningTimer = this.theme.sky.lightning > 0 ? 0.55 + Math.random() * 0.4 : 0;
      this._hazFlash = null;
      this._lastNow = 0;
      this._lastVfxError = null;
      const grads = {
        maple: { s: [1.0, 0.93, 1.04], h: [1.06, 0.98, 0.9] },
        bamboo: { s: [0.9, 1.02, 0.98], h: [1.0, 1.03, 0.9] },
        snow: { s: [0.88, 0.95, 1.12], h: [1.02, 1.02, 0.96] },
        storm: { s: [0.88, 0.9, 1.14], h: [0.95, 0.94, 1.08] },
        fire: { s: [1.04, 0.92, 0.92], h: [1.1, 0.98, 0.82] },
        eclipse: { s: [1.0, 0.9, 1.1], h: [1.08, 0.98, 0.85] },
        abyss: { s: [1.02, 0.9, 1.08], h: [1.08, 0.94, 1.0] },
        celestial: { s: [1.0, 0.95, 1.06], h: [1.08, 1.0, 0.85] },
      };
      const gg = grads[this.theme.key] || grads.maple;
      this.grade = { shadow: gg.s, high: gg.h };
      // build set & fighters
      this.env = buildEnv(idx, this.theme, this.classic);
      this.envGlows = this.env.glows || [];
      initFighterFx(this, d);
      resetFx(this, true);
      this._envReady = false;
      if (this._gl && this.sb) {
        try { this._uploadEnv(); } catch (e) { this._envReady = false; }
      }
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
      try { this.ui.draw(d); } catch (e) {}
    }

    // ---- frame -----------------------------------------------------------------
    _drawFrame(d, dt) {
      const gl = this._gl;
      if (this._resizePending || !this.rt || !this.scene) this._resize(false);
      // also follow css size changes (transform-independent)
      const world = document.getElementById('world');
      if (world && (world.clientWidth !== this.cssW || world.clientHeight !== this.cssH) && world.clientWidth > 16) this._resize(false);
      if (!this.rt || !this.scene) return;
      if (!this._envReady && this.env) this._uploadEnv();
      if (!this.fi || this.fi.length < 2) initFighterFx(this, d);
      const time = this.time;
      const cam = setupCamera(this, d, time);
      // ---- build characters ----
      for (let i = 0; i < 2; i++) {
        this.fi[i].info = buildFighter(this, d.units[i], this.fi[i], time, dt);
      }
      // ---- batches ----
      this.fxBatch.reset();
      this.quadAdd.reset();
      this.quadShadow.reset();
      this.quadAlpha.reset();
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
      if (!dbg.auras) { try { renderAuras(this, d, cam, this.quadAdd, this.fxBatch, time); } catch (e) { this._lastVfxError = e; } }
      if (!dbg.hazards) { try { renderHazards(this, d, cam, this.quadAdd, this.quadAlpha, this.fxBatch, time); } catch (e) { this._lastVfxError = e; } }
      if (!dbg.transient) { try { renderTransient(this, d, cam, this.quadAdd, this.quadAlpha, this.fxBatch, time); } catch (e) { this._lastVfxError = e; } }
      for (let i = 0; i < 2; i++) sampleTrail(this, d.units[i], this.fi[i], time);
      if (!dbg.trails) { try { buildTrails(this, this.quadAdd, cam, time); } catch (e) { this._lastVfxError = e; } }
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
        if (l) put(i, [l.x, l.y - 0.3, l.z + 0.6], l.col, 1.55, 11.5);
        else put(i, [i ? 8 : -8, 4, -4], th.pal.glow, 0.6, 9);
      }
      const [p, e] = d.units;
      const fi0 = this.fi[0], fi1 = this.fi[1];
      const pcol = (fi0 && fi0.spec) ? (p.energy >= 100 ? colMix(VC.gold, VC.cyan, 0.4) : VC.cyan) : VC.cyan;
      const ecol = fi1 && fi1.spec ? (fi1.spec.elite ? colMix(fi1.spec.aura, VC.gold, 0.25) : fi1.spec.aura) : VC.orange;
      const ppos = fi0 && fi0.info ? fi0.info.chest : [0, 2, 0.3];
      const epos = fi1 && fi1.info ? fi1.info.chest : [3, 2, 0.3];
      let pI = 0.85 + (p.act === 'charge' ? (p.charge || 0) * 2.4 : 0) + (p.act === 'attack' ? 1.0 : 0) + (p.energy >= 100 ? 0.45 : 0);
      let eI = 0.65 + (d.awake ? 0.7 : 0) + (d.enrage ? 1.0 : 0) + (e.act === 'attack' ? 0.65 : 0) + (e.act === 'cast' ? 0.9 : 0);
      if (p.act === 'down') pI *= 0.3;
      if (e.act === 'down') eI *= 0.2;
      put(2, [ppos[0], ppos[1] + 0.3, ppos[2] + 0.6], pcol, pI, 7.5);
      put(3, [epos[0], epos[1] + 0.3, epos[2] + 0.6], ecol, eI, 8.5);
      const fl = (this.flashes || []).map((f) => ({ f, k: f.power * (1 - f.age / f.life) })).sort((a, b) => b.k - a.k);
      for (let i = 0; i < 2; i++) {
        const it = fl[i];
        if (it) put(4 + i, [it.f.x, it.f.y + 0.2, it.f.z + 0.4], it.f.color, 3.6 * it.k, Math.max(7, it.f.range * 0.85));
        else put(4 + i, [0, -50, 0], [0, 0, 0], 0, 1);
      }
      this.lightPos = pos;
      this.lightCol = col;
      // shadow matrix
      const target = [0, 3.2, -2];
      const eye = [target[0] + SUN_DIR[0] * 48, target[1] + SUN_DIR[1] * 48, target[2] + SUN_DIR[2] * 48];
      const lv = M4.lookAt(eye, target, [0, 1, 0]);
      const lp = M4.ortho(-28, 28, -22, 22, 1, 115);
      this.lightVP = M4.mul(lp, lv);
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

    _renderPasses(d, cam, moonUV, time) {
      const gl = this._gl;
      const th = this.theme, L = th.light, SK = th.sky;
      const W = this.renderW, H = this.renderH;
      const { hw, hh, qw, qh, ew, eh } = this.rtSizes;
      const rt = this.rt;
      // ================= shadow map ==========================================
      const ss = this.shadow.size;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow.fbo);
      gl.viewport(0, 0, ss, ss);
      gl.drawBuffers([gl.NONE]);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.clearDepth(1);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      {
        const sp = this.prog.shadow.use();
        sp.setMat4('uLightVP', this.lightVP);
        gl.bindVertexArray(this.sb.near.vao);
        if (this.sb.near.count) gl.drawArrays(gl.TRIANGLES, 0, this.sb.near.count);
        for (let i = 0; i < 2; i++) {
          gl.bindVertexArray(this.db.chars[i].vao);
          if (this.db.chars[i].count) gl.drawArrays(gl.TRIANGLES, 0, this.db.chars[i].count);
        }
      }
      // ================= HDR scene ============================================
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fbo);
      gl.viewport(0, 0, W, H);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      gl.clearColor(0, 0, 0, 1);
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const ltn = lightningStrength(this, time) * Math.min(1, SK.lightning);
      // --- sky ---
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(this.fsVAO);
      {
        const sp = this.prog.sky.use();
        sp.setMat4('uInvVP', cam.invVP);
        sp.set3f('uCamPos', cam.pos);
        sp.set3f('uMoonDir', this.moonDir);
        sp.set1f('uTime', time);
        sp.set1f('uMoonSize', SK.moonSize);
        sp.set3f('uSkyTop', SK.top);
        sp.set3f('uSkyMid', SK.mid);
        sp.set3f('uSkyHorizon', SK.horizon);
        sp.set3f('uSkyGlow', SK.glow);
        sp.set3f('uCloud', SK.cloud);
        sp.set3f('uCloudDark', SK.cloudDark);
        sp.set3f('uMoon', SK.moon);
        sp.set3f('uMoonGlow', SK.moonGlow);
        sp.set3f('uFog', L.fog);
        sp.set3f('uAuroraCol', colMix(th.pal.accent, th.pal.glow, 0.35));
        sp.set1f('uStars', SK.stars);
        sp.set1f('uClouds', SK.clouds);
        sp.set1f('uEclipse', SK.eclipse);
        sp.set1f('uAurora', SK.aurora);
        sp.set1f('uLightning', ltn);
        sp.set1f('uGain', SK.gain);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      // --- opaque ---
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      {
        const lp = this.prog.lit.use();
        lp.setMat4('uVP', cam.vp);
        lp.setMat4('uLightVP', this.lightVP);
        lp.set3f('uCamPos', cam.pos);
        lp.set3f('uSunDir', SUN_DIR);
        lp.set3f('uSunCol', colMul(L.sun, L.sunI));
        lp.set3f('uRimDir', RIM_DIR);
        lp.set3f('uRimCol', colMul(L.rim, L.rimI));
        lp.set3f('uSkyAmb', colMul(L.skyAmb, 1.35));
        lp.set3f('uGndAmb', colMul(L.gndAmb, 1.25));
        lp.set3f('uFogCol', L.fog);
        lp.set3f('uFogSun', colMix(L.fog, SK.glow, 0.55));
        lp.set3f('uMoonDir', this.moonDir);
        lp.set3f('uMoonCol', colMul(colMix(SK.moon, SK.moonGlow, 0.55), 1.5));
        lp.set3f('uEnvTop', SK.top);
        lp.set3f('uEnvHorizon', colMix(SK.horizon, SK.glow, 0.28));
        lp.set1f('uTime', time);
        lp.set1f('uFogDensity', L.fogDensity);
        lp.set1f('uFogHeight', L.fogHeight);
        lp.set1f('uShadowTexel', 1 / this.shadow.size);
        lp.set1f('uShadowStrength', L.shadow);
        lp.set1f('uReflect', 1.0);
        lp.set3f('uGBase', th.ground.base);
        lp.set3f('uGAlt', th.ground.alt);
        lp.set3f('uGAccent', th.ground.accent);
        lp.set3f('uGGrout', th.ground.grout);
        lp.set1f('uGroundType', th.ground.type);
        lp.set3fv('uPointPos[0]', this.lightPos);
        lp.set4fv('uPointCol[0]', this.lightCol);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.shadow.tex);
        lp.set1i('uShadow', 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.noiseTex);
        lp.set1i('uNoise', 1);
        const drawSlot = (slot) => {
          if (!slot.count) return;
          gl.bindVertexArray(slot.vao);
          gl.drawArrays(gl.TRIANGLES, 0, slot.count);
        };
        drawSlot(this.sb.far);
        drawSlot(this.sb.ground);
        drawSlot(this.sb.near);
        drawSlot(this.sb.water);
        for (let i = 0; i < 2; i++) drawSlot(this.db.chars[i]);
      }
      // --- ghosts / afterimages (additive) ---
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      gl.depthMask(false);
      if (this.db.ghost.count) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        const gp = this.prog.ghost.use();
        gp.setMat4('uVP', cam.vp);
        gl.bindVertexArray(this.db.ghost.vao);
        gl.drawArrays(gl.TRIANGLES, 0, this.db.ghost.count);
        gl.disable(gl.BLEND);
      }
      // --- quad batches: blob shadows, additive decals/sprites, FX mesh, alpha weather ---
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(false);
      const dbgDraw = this.debug || {};
      {
        const qp = this.prog.quad.use();
        qp.setMat4('uVP', cam.vp);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.noiseTex);
        qp.set1i('uNoise', 0);
        qp.set1f('uTime', time);
        qp.set1f('uScale', 1.0);
        const drawQ = (slot, additive) => {
          if (!slot.count) return;
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
          qp.set1f('uScale', additive ? 0.78 : 1.0);
          gl.bindVertexArray(slot.vao);
          gl.drawArrays(gl.TRIANGLES, 0, slot.count);
        };
        drawQ(this.db.qShadow, false);
        drawQ(this.db.qAdd, true);
        // NOTE: the additive ribbon/beam mesh batch was retired after it proved unstable
        // on some ANGLE backends; all VFX are now drawn as procedural additive quads.
        if (false && this.db.fx.count && !dbgDraw.noFx) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE);
          const fp = this.prog.fx.use();
          fp.setMat4('uVP', cam.vp);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, this.noiseTex);
          fp.set1i('uNoise', 0);
          fp.set1f('uTime', time);
          gl.bindVertexArray(this.db.fx.vao);
          gl.drawArrays(gl.TRIANGLES, 0, this.db.fx.count);
        }
        drawQ(this.db.qAlpha, false);
        gl.disable(gl.BLEND);
      }
      gl.depthMask(true);
      gl.disable(gl.DEPTH_TEST);

      const dbgPost = this.debug || {};
      // ================= SSAO ==================================================
      gl.disable(gl.BLEND);
      if (!dbgPost.ao) {
        const ao = this.prog.ao;
        ao.set1i('uDepth', 0);
        ao.set1i('uNormal', 1);
        ao.set1i('uNoise', 2);
        ao.setMat4('uInvVP', cam.invVP);
        ao.set3f('uCamPos', cam.pos);
        ao.set2f('uRes', hw, hh);
        ao.set1f('uFocal', cam.proj[5]);
        ao.set1f('uRadius', 0.82);
        ao.set1f('uStrength', 0.62);
        ao.set1f('uTime', time);
        this._drawFull(rt.aoA, hw, hh, ao, [this.scene.depthTex, this.scene.color1, this.noiseTex]);
      }
      if (!dbgPost.ao) {
        const ab = this.prog.aoBlur.use();
        ab.set1i('uTex', 0);
        ab.set1i('uDepth', 1);
        ab.set2f('uRes', hw, hh);
        ab.set1f('uNear', cam.near);
        ab.set1f('uFar', cam.far);
        this._drawFull(rt.aoB, hw, hh, ab, [rt.aoA.tex, this.scene.depthTex]);
      }
      // ================= DOF half-res blur =====================================
      if (!dbgPost.dof) {
        this.prog.down.set1i('uTex', 0);
        this.prog.down.set2f('uTexel', 1 / W, 1 / H);
        this._drawFull(rt.dofA, hw, hh, this.prog.down, [this.scene.color0]);
        const bl = this.prog.blur;
        bl.set1i('uTex', 0);
        bl.set2f('uTexel', 1 / hw, 1 / hh);
        bl.set2f('uDir', 1.55, 0);
        this._drawFull(rt.dofB, hw, hh, bl, [rt.dofA.tex]);
        bl.set2f('uDir', 0, 1.55);
        this._drawFull(rt.dofA, hw, hh, bl, [rt.dofB.tex]);
      }
      // ================= bloom =================================================
      if (!dbgPost.bloom) {
        const bright = this.prog.bright;
        bright.set1i('uTex', 0);
        bright.set2f('uTexel', 1 / W, 1 / H);
        bright.set1f('uThreshold', 1.5);
        this._drawFull(rt.bloomA[0], hw, hh, bright, [this.scene.color0]);
        const bl = this.prog.blur;
        const down = this.prog.down;
        bl.set1i('uTex', 0);
        // level 0 (half)
        bl.set2f('uTexel', 1 / hw, 1 / hh);
        bl.set2f('uDir', 1.35, 0);
        this._drawFull(rt.bloomT[0], hw, hh, bl, [rt.bloomA[0].tex]);
        bl.set2f('uDir', 0, 1.35);
        this._drawFull(rt.bloomA[0], hw, hh, bl, [rt.bloomT[0].tex]);
        // downsample + blur level 1 (quarter)
        down.set1i('uTex', 0);
        down.set2f('uTexel', 1 / hw, 1 / hh);
        this._drawFull(rt.bloomA[1], qw, qh, down, [rt.bloomA[0].tex]);
        bl.set2f('uTexel', 1 / qw, 1 / qh);
        bl.set2f('uDir', 1.3, 0);
        this._drawFull(rt.bloomT[1], qw, qh, bl, [rt.bloomA[1].tex]);
        bl.set2f('uDir', 0, 1.3);
        this._drawFull(rt.bloomA[1], qw, qh, bl, [rt.bloomT[1].tex]);
        // level 2 (eighth)
        down.set2f('uTexel', 1 / qw, 1 / qh);
        this._drawFull(rt.bloomA[2], ew, eh, down, [rt.bloomA[1].tex]);
        bl.set2f('uTexel', 1 / ew, 1 / eh);
        bl.set2f('uDir', 1.25, 0);
        this._drawFull(rt.bloomT[2], ew, eh, bl, [rt.bloomA[2].tex]);
        bl.set2f('uDir', 0, 1.25);
        this._drawFull(rt.bloomA[2], ew, eh, bl, [rt.bloomT[2].tex]);
      }
      // ================= volumetric light shafts ================================
      if (!dbgPost.rays) {
        const gr = this.prog.godray;
        gr.set1i('uScene', 0);
        gr.set1i('uDepth', 1);
        gr.set2f('uMoon', moonUV[0], moonUV[1]);
        gr.set1f('uStrength', 1.0);
        this._drawFull(rt.rays, hw, hh, gr, [this.scene.color0, this.scene.depthTex]);
      }
      // ================= composite =============================================
      {
        const dbg = this.debug || {};
        const safe = this.scene.color0;
        const cp = this.prog.composite;
        cp.set1i('uScene', 0);
        cp.set1i('uDepth', 1);
        cp.set1i('uAO', 2);
        cp.set1i('uBloom0', 3);
        cp.set1i('uBloom1', 4);
        cp.set1i('uBloom2', 5);
        cp.set1i('uDof', 6);
        cp.set1i('uRays', 7);
        cp.set2f('uRes', W, H);
        cp.set1f('uTime', time);
        cp.set1f('uExposure', L.exposure * this.tune.exposure);
        cp.set1f('uBloomStrength', dbg.bloom ? 0 : this.tune.bloom);
        cp.set1f('uRayStrength', dbg.rays ? 0 : SK.rays * this.tune.rays);
        cp.set1f('uAOStrength', dbg.ao ? 0 : this.tune.ao);
        cp.set1f('uFocus', cam.focus);
        cp.set1f('uNear', cam.near);
        cp.set1f('uFar', cam.far);
        cp.set1f('uAspect', W / H);
        cp.set1f('uCA', this.ca);
        let motion = 0;
        if (d.slow > 0) motion = Math.max(motion, 0.014);
        if (this.finisher) motion = Math.max(motion, 0.022);
        for (const f of d.units) if (f.act === 'dash' || (f.act === 'attack' && attacks[f.attack]?.ult)) motion = Math.max(motion, 0.018);
        if (d.phase === 'awaken') motion = Math.max(motion, 0.013);
        cp.set1f('uMotion', motion);
        cp.set1f('uFlash', this.flash);
        cp.set3f('uFlashColor', [1.0, 0.88, 0.68]);
        cp.set1f('uFlare', dbg.flare ? 0 : SK.flare);
        cp.set3f('uFlareColor', SK.moonGlow);
        cp.set1f('uGrain', this.tune.grain);
        cp.set1f('uVignette', 1);
        cp.set1f('uSat', 1.09);
        cp.set1f('uContrast', 1.045);
        cp.set2f('uMoonScreen', moonUV[0], moonUV[1]);
        cp.set3f('uShadowTint', this.grade.shadow);
        cp.set3f('uHighTint', this.grade.high);
        if (this.finisher && !dbg.cut) {
          const t = clamp(this.finisher.t / this.finisher.dur, 0, 1);
          cp.set3f('uCut', t, this.finisher.dir * 0.75, this.finisher.strength);
          cp.set3f('uCutColor', this.finisher.color);
        } else {
          cp.set3f('uCut', 0, 0, 0);
          cp.set3f('uCutColor', [0, 0, 0]);
        }
        this._drawFull(rt.ldr, W, H, cp, [
          this.scene.color0, this.scene.depthTex,
          dbg.ao ? safe : rt.aoB.tex,
          dbg.bloom ? safe : rt.bloomA[0].tex,
          dbg.bloom ? safe : rt.bloomA[1].tex,
          dbg.bloom ? safe : rt.bloomA[2].tex,
          dbg.dof ? safe : rt.dofA.tex,
          dbg.rays ? safe : rt.rays.tex,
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
