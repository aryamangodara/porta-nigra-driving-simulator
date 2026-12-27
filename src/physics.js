// Vehicle dynamics: planar rigid body with a load-sensitive two-axle tyre model,
// engine + automatic gearbox, sprung body motion and wall / pole collisions. SI units.
import { clamp, damp, lerp } from './util.js';

const G = 9.81, GEARS = [3.7, 2.15, 1.45, 1.08, 0.86, 0.72], FINAL = 3.9;
const torque = rpm => 265 * clamp(0.55 + rpm / 3800, 0, 1) * clamp(1 - ((rpm - 4600) / 4200) ** 2 * (rpm > 4600), 0, 1);
export const SURF = { // grip, rolling drag, roughness, raised?
  0: [0.8, 60, 0.3, 1], 1: [1.0, 14, 0.04, 0], 2: [0.88, 20, 0.5, 1], 3: [0.95, 16, 0.12, 1], 4: [0.55, 110, 0.7, 1], 5: [0.9, 20, 0.1, 1], 6: [0.85, 30, 0.25, 1],
};

export class Colliders {
  constructor(segs, poles, cell = 12) {
    this.cell = cell; this.map = new Map();
    const put = (x0, z0, x1, z1, o) => { for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) { const k = i * 4096 + j; (this.map.get(k) ?? this.map.set(k, []).get(k)).push(o); } };
    for (const s of segs) put(Math.min(s[0], s[2]) - 1.5, Math.min(s[1], s[3]) - 1.5, Math.max(s[0], s[2]) + 1.5, Math.max(s[1], s[3]) + 1.5, s);
    for (const p of poles) put(p[0] - 1.6, p[1] - 1.6, p[0] + 1.6, p[1] + 1.6, p);
  }
  /** Calls hit(nx, nz, depth) for everything a circle overlaps. */
  query(x, z, r, hit) {
    for (const o of this.map.get(Math.floor(x / this.cell) * 4096 + Math.floor(z / this.cell)) ?? []) {
      let px, pz, rr = r;
      if (o.length === 3) { px = o[0]; pz = o[1]; rr += o[2]; }
      else { const dx = o[2] - o[0], dz = o[3] - o[1], t = clamp(((x - o[0]) * dx + (z - o[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); px = o[0] + dx * t; pz = o[1] + dz * t; }
      const nx = x - px, nz = z - pz, d = Math.hypot(nx, nz); if (d < rr && d > 1e-5) hit(nx / d, nz / d, rr - d);
    }
  }
  rayBlocked(x0, z0, x1, z1) { // used by the chase camera
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 0.5); for (let i = 1; i <= n; i++) { const t = i / n; let h = false; this.query(lerp(x0, x1, t), lerp(z0, z1, t), 0.3, () => (h = true)); if (h) return Math.max(0, t - 1 / n); } return 1;
  }
}

export class Car {
  constructor(spec, surf, colliders, bounds) {
    Object.assign(this, { spec, surf, colliders, bounds, m: 1380, I: 2250, hcg: 0.52, a: spec.wb * 0.45, b: spec.wb * 0.55 });
    this.reset(0, 0, 0);
  }
  reset(x, z, psi) {
    Object.assign(this, { x, z, psi, vx: 0, vz: 0, r: 0, steer: 0, gear: 1, rpm: 850, thr: 0, brk: 0, shift: 0, ax: 0, ay: 0, slip: 0, spin: 0, lock: false,
      pitch: 0, roll: 0, heave: 0, dp: 0, dr: 0, dh: 0, h: [0, 0, 0, 0], y: 0, hitForce: 0, reverse: false, odo: 0 });
  }
  get fwd() { return [Math.cos(this.psi), Math.sin(this.psi)]; }
  get speed() { return this.vx * Math.cos(this.psi) + this.vz * Math.sin(this.psi); }

  step(dt, inp) {
    const c = Math.cos(this.psi), s = Math.sin(this.psi); let u = this.vx * c + this.vz * s, v = -this.vx * s + this.vz * c; const au = Math.abs(u);
    // ---- pedals: S brakes, then selects reverse at standstill
    let thr = inp.throttle, brk = inp.brake;
    if (!this.reverse && brk > 0.1 && u < 0.4 && thr < 0.1) this.reverse = true;
    if (this.reverse && thr > 0.1 && u > -0.4) this.reverse = false;
    if (this.reverse) [thr, brk] = [brk, thr];
    this.thr = damp(this.thr, thr, thr > this.thr ? 6 : 14, dt); this.brk = damp(this.brk, brk, 12, dt);
    // ---- speed-sensitive steering
    const maxS = lerp(0.6, 0.085, clamp(au / 38, 0, 1) ** 0.5), target = inp.steer * maxS;
    this.steer = damp(this.steer, target, inp.analog ? 14 : Math.abs(target) > Math.abs(this.steer) ? 4.2 : 8, dt);

    // ---- surfaces under each wheel
    const hw = 0.77; let mu = [0, 0], drag = 0, rough = 0;
    [[this.a, hw], [this.a, -hw], [-this.b, hw], [-this.b, -hw]].forEach(([f, o], i) => {
      const q = SURF[this.surf(this.x + c * f - s * o, this.z + s * f + c * o)] ?? SURF[0]; mu[i >> 1] += q[0] / 2; drag += q[1] / 4; rough += q[2] / 4; this.h[i] = damp(this.h[i], q[3] * 0.11, 26, dt);
    });
    this.rough = rough;

    // ---- engine and automatic gearbox
    const ratio = (this.reverse ? 3.6 : GEARS[this.gear - 1]) * FINAL, R = this.spec.R, wheelRpm = (au / R) * ratio * 9.549;
    this.shift = Math.max(0, this.shift - dt);
    if (!this.reverse && this.shift <= 0) {
      const up = lerp(2300, 6000, this.thr ** 1.5), dn = lerp(1150, 3300, this.thr ** 1.5);
      if (wheelRpm > up && this.gear < 6) { this.gear++; this.shift = 0.28; } else if (wheelRpm < dn && this.gear > 1) { this.gear--; this.shift = 0.2; }
    }
    const clutch = Math.max(wheelRpm, 850 + this.thr * 1500 * clamp(1 - au / 7, 0, 1)); this.rpm = damp(this.rpm, Math.min(clutch, 6500), 14, dt);
    let drive = this.shift > 0.08 ? 0 : (torque(this.rpm) * this.thr * ratio * 0.9) / R; if (wheelRpm > 6400 || (this.reverse && au > 9)) drive = 0;
    drive -= this.thr < 0.05 && au > 1.5 ? 28 * ratio * 0.35 : 0; if (this.reverse) drive = -drive;

    // ---- axle loads and tyre forces
    const L = this.a + this.b, W = this.m * G, tr = (this.m * this.ax * this.hcg) / L, Nf = Math.max(500, (W * this.b) / L - tr), Nr = Math.max(500, (W * this.a) / L + tr);
    const sg = Math.sign(u) || 0, still = clamp(au / 0.6, 0, 1), Bf = this.brk * 1.05 * mu[0] * Nf * sg * still, Br = this.brk * 0.72 * mu[1] * Nr * sg * still;
    const hb = inp.handbrake ? 1 : 0, capF = mu[0] * Nf, capR = mu[1] * Nr;
    const Fxf = clamp(drive - Bf, -capF * 0.97, capF * 0.94); let Fxr = clamp(-Br, -capR * 0.95, capR * 0.95); if (hb) Fxr = -sg * still * capR * 0.8;
    const d0 = Math.max(au, 1.5), af = Math.atan2(v + this.a * this.r, d0) - this.steer * (u < 0 ? -1 : 1), ar = Math.atan2(v - this.b * this.r, d0);
    const curve = a => Math.sin(1.45 * Math.atan(9.5 * a)), Fyf = -curve(af) * Math.sqrt(Math.max(0.05, 1 - (Fxf / capF) ** 2)) * capF, Fyr = -curve(ar) * (hb ? 0.42 : Math.sqrt(Math.max(0.05, 1 - (Fxr / capR) ** 2))) * capR * 1.04;
    const cs = Math.cos(this.steer), sn = Math.sin(this.steer), roll = still * sg * drag * this.m * 0.011 + 0.42 * u * au;
    const Fx = Fxf * cs - Fyf * sn + Fxr - roll, Fy = Fyf * cs + Fxf * sn + Fyr, esc = hb || au < 4 || u < 0 ? 0 : 2.6e4 * Math.sign(ar) * Math.max(0, Math.abs(ar) - 0.07) - 2200 * this.r, // stability control, off with the handbrake
      Mz = this.a * (Fyf * cs + Fxf * sn) - this.b * Fyr + esc;
    const ax = Fx / this.m, ay = Fy / this.m;
    this.vx += (ax * c - ay * s) * dt; this.vz += (ax * s + ay * c) * dt; this.r += (Mz / this.I) * dt;

    // ---- low speed: blend to a rolling (kinematic) model, which cannot jitter
    const k = clamp(1 - (Math.hypot(u, v) - 1) / 3, 0, 1);
    if (k > 0) {
      u = this.vx * c + this.vz * s; v = -this.vx * s + this.vz * c; const rk = (u * Math.tan(this.steer)) / L;
      this.r = lerp(this.r, rk, 1 - Math.exp(-18 * k * dt)); v = lerp(v, rk * this.b, 1 - Math.exp(-18 * k * dt));
      if ((this.brk > 0.1 || hb || this.thr < 0.02) && Math.abs(u) < 0.35) u *= Math.exp(-9 * dt);
      this.vx = u * c - v * s; this.vz = u * s + v * c;
    }
    this.x += this.vx * dt; this.z += this.vz * dt; this.psi += this.r * dt; this.odo += au * dt;
    this.ax = damp(this.ax, ax, 12, dt); this.ay = damp(this.ay, ay, 12, dt);
    const lat = Math.max(Math.abs(af) > 0.13 ? Math.abs(af) - 0.13 : 0, Math.abs(ar) > 0.11 ? Math.abs(ar) - 0.11 : 0) * 5;
    this.slip = damp(this.slip, clamp((lat + (this.brk > 0.9 ? 0.25 : 0) + hb * 0.9) * clamp((au - 2.5) / 6, 0, 1), 0, 1), 12, dt); this.lock = !!hb; this.spin += (u / R) * dt;

    // ---- sprung mass
    const spring = (x, d, t, w, z) => { d += ((t - x) * w * w - 2 * z * w * d) * dt; return [x + d * dt, d]; }, bump = (Math.random() - 0.5) * rough * clamp(au / 8, 0, 1.5);
    const gp = ((this.h[2] + this.h[3]) - (this.h[0] + this.h[1])) / 2 / L, gr = ((this.h[1] + this.h[3]) - (this.h[0] + this.h[2])) / 2 / (2 * hw);
    [this.pitch, this.dp] = spring(this.pitch, this.dp, -this.ax * 0.0052 + gp + bump * 0.02, 9.5, 0.42);
    [this.roll, this.dr] = spring(this.roll, this.dr, -this.ay * 0.0062 + gr + bump * 0.02, 9, 0.42);
    [this.heave, this.dh] = spring(this.heave, this.dh, (this.h[0] + this.h[1] + this.h[2] + this.h[3]) / 4 + bump * 0.06, 13, 0.38);
    this.collide();
  }

  /** Impulse at contact point (px,pz) with normal n pointing away from the obstacle. */
  impulse(px, pz, nx, nz, depth, ovx = 0, ovz = 0, massK = 1) {
    this.x += nx * depth * massK; this.z += nz * depth * massK; const rx = px - this.x, rz = pz - this.z;
    const cvx = this.vx - this.r * rz - ovx, cvz = this.vz + this.r * rx - ovz, vn = cvx * nx + cvz * nz; if (vn >= 0) return 0;
    const rn = rx * nz - rz * nx, j = (-(1.18) * vn * massK) / (1 / this.m + (rn * rn) / this.I), tx = -nz, tz = nx, vt = cvx * tx + cvz * tz, rt = rx * tz - rz * tx;
    const jt = clamp(-vt / (1 / this.m + (rt * rt) / this.I), -0.32 * j, 0.32 * j), jx = nx * j + tx * jt, jz = nz * j + tz * jt;
    this.vx += jx / this.m; this.vz += jz / this.m; this.r = clamp(this.r + (rx * jz - rz * jx) / this.I, -5, 5); this.hitForce = Math.max(this.hitForce, -vn); return -vn;
  }
  circles() { const [c, s] = this.fwd; return [1.28, 0, -1.28].map(d => [this.x + c * d, this.z + s * d]); }
  collide() {
    const R = 0.89;
    for (let i = 0; i < 3; i++) { const [x, z] = this.circles()[i]; this.colliders.query(x, z, R, (nx, nz, d) => this.impulse(x - nx * R, z - nz * R, nx, nz, d)); }
    const [x0, z0, x1, z1] = this.bounds, m = 9; for (const [x, z] of this.circles()) { if (x < x0 + m) this.impulse(x, z, 1, 0, x0 + m - x); if (x > x1 - m) this.impulse(x, z, -1, 0, x - x1 + m); if (z < z0 + m) this.impulse(x, z, 0, 1, z0 + m - z); if (z > z1 - m) this.impulse(x, z, 0, -1, z - z1 + m); }
  }
}
