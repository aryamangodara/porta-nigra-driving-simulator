export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

export function area(p) {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1];
  return a / 2;
}
export function inside(p, x, z) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i],
      [xj, zj] = p[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
/** Growable triangle soup with position / normal / uv / colour + one free vec2. */
export class Soup {
  constructor() {
    this.p = [];
    this.n = [];
    this.t = [];
    this.c = [];
    this.e = [];
  }
  v(p, n, t, c, e = [0, 0]) {
    this.p.push(p[0], p[1], p[2]);
    this.n.push(n[0], n[1], n[2]);
    this.t.push(t[0], t[1]);
    this.c.push(c[0], c[1], c[2]);
    this.e.push(e[0], e[1]);
  }
  tri(a, b, c, n, ta, tb, tc, col, e) {
    this.v(a, n, ta, col, e);
    this.v(b, n, tb, col, e);
    this.v(c, n, tc, col, e);
  }
  /** Quad a,b,c,d counter-clockwise seen from outside. */
  quad(a, b, c, d, t, col, e, n = normal(a, b, c)) {
    this.tri(a, b, c, n, t[0], t[1], t[2], col, e);
    this.tri(a, c, d, n, t[0], t[2], t[3], col, e);
  }
  build(THREE) {
    const g = new THREE.BufferGeometry(),
      f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.p, 3));
    g.setAttribute('normal', f(this.n, 3));
    g.setAttribute('uv', f(this.t, 2));
    g.setAttribute('color', f(this.c, 3));
    g.setAttribute('extra', f(this.e, 2));
    return g;
  }
}
export function normal(a, b, c) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const l = Math.hypot(...n) || 1;
  return n.map((x) => x / l);
}
