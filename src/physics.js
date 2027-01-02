// Arcade rear-wheel-drive drift controller: planar rigid body, axle slip model with a drift state,
// four ray-cast suspension struts, boost, and wall / pole collisions. SI units.
import { Area } from './area.js';
import { clamp, damp, lerp } from './util.js';
import { defaults } from './tuning.js';

const G = 9.81,
  GEARS = [3.7, 2.15, 1.45, 1.08, 0.86, 0.72],
  FINAL = 3.9,
  HW = 0.77,
  STEEP = 0.25; // steepest slope that is felt
/** What is left of the grip when it is fully wet, and when it is fully snowed in. */
const ROAD = [0.86, 0.66],
  STONES = [0.78, 0.62],
  LOOSE = [0.85, 0.75];
const S = (kind, mu, drag, rough, up, bump, weather = ROAD) => ({ kind, mu, drag, rough, up, bump, weather });
// surface codes from the map raster; mu is multiplied by the asphalt / gravel tuning values
export const SURF = {
  0: S('gravel', 1, 40, 0.4, 1, 0.012, LOOSE),
  1: S('asphalt', 1, 14, 0.04, 0, 0.001),
  2: S('asphalt', 0.92, 20, 0.5, 1, 0.006, STONES),
  3: S('asphalt', 0.96, 16, 0.12, 1, 0.002),
  4: S('grass', 1, 36, 0.6, 1, 0.014, LOOSE),
  5: S('asphalt', 0.95, 20, 0.1, 1, 0.001),
  6: S('gravel', 1, 42, 0.55, 1, 0.014, LOOSE),
  7: S('grass', 0.38, 900, 0.2, 1, 0.01, [1, 1]), // in the Mosel
};

export class Colliders {
  constructor(segs, poles, cell = 12) {
    this.cell = cell;
    this.map = new Map();
    const put = (x0, z0, x1, z1, o) => {
      for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++)
        for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) {
          const k = i * 4096 + j;
          (this.map.get(k) ?? this.map.set(k, []).get(k)).push(o);
        }
    };
    for (const s of segs)
      put(
        Math.min(s[0], s[2]) - 1.5,
        Math.min(s[1], s[3]) - 1.5,
        Math.max(s[0], s[2]) + 1.5,
        Math.max(s[1], s[3]) + 1.5,
        s,
      );
    for (const p of poles) put(p[0] - 1.6, p[1] - 1.6, p[0] + 1.6, p[1] + 1.6, p);
  }
  /** Calls hit(nx, nz, depth) for everything a circle overlaps. */
  query(x, z, r, hit) {
    for (const o of this.map.get(Math.floor(x / this.cell) * 4096 + Math.floor(z / this.cell)) ?? []) {
      let px,
        pz,
        rr = r;
      if (o.length === 3) {
        px = o[0];
        pz = o[1];
        rr += o[2];
      } else {
        const dx = o[2] - o[0],
          dz = o[3] - o[1],
          t = clamp(((x - o[0]) * dx + (z - o[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        px = o[0] + dx * t;
        pz = o[1] + dz * t;
      }
      const nx = x - px,
        nz = z - pz,
        d = Math.hypot(nx, nz);
      if (d < rr && d > 1e-5) hit(nx / d, nz / d, rr - d);
    }
  }
  rayBlocked(x0, z0, x1, z1) {
    // used by the chase camera
    const L = Math.hypot(x1 - x0, z1 - z0),
      n = Math.ceil(L / 0.5);
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      let h = false;
      this.query(lerp(x0, x1, t), lerp(z0, z1, t), 0.3, () => (h = true));
      if (h) return Math.max(0, t - 1 / n);
    }
    return 1;
  }
}

export class Car {
  /** ground(x,z) -> surface code. tune: see tuning.js, read live every step. */
  constructor(spec, surf, colliders, bounds, tune = defaults()) {
    Object.assign(this, {
      spec,
      surf,
      colliders,
      area: new Area(bounds),
      tune,
      m: 1380,
      I: 2100,
      hcg: 0.5,
      a: spec.wb * 0.49,
      b: spec.wb * 0.51,
    });
    this.slope = null;
    this.wet = this.snow = 0; // 0 to 1, from the weather
    this.hold = 1; // what the weather leaves of the grip under the wheels
    this.reset(0, 0, 0);
  }
  reset(x, z, psi) {
    Object.assign(this, {
      x,
      z,
      psi,
      vx: 0,
      vz: 0,
      r: 0,
      steer: 0,
      gear: 1,
      rpm: 850,
      thr: 0,
      brk: 0,
      shift: 0,
      ax: 0,
      ay: 0,
      slip: 0,
      spin: 0,
      spinR: 0,
      lock: false,
      pitch: 0,
      roll: 0,
      heave: 0,
      dp: 0,
      dr: 0,
      dh: 0,
      hitForce: 0,
      reverse: false,
      odo: 0,
      beta: 0,
      drifting: false,
      boost: 0,
      boosting: false,
      surface: 'asphalt',
      rough: 0,
    });
    this.wheels = [
      [this.a, HW],
      [this.a, -HW],
      [-this.b, HW],
      [-this.b, -HW],
    ].map(([f, o]) => ({ f, o, h: 0, dh: 0, N: 0, load: 0, mu: 1 }));
    const c = Math.cos(psi),
      s = Math.sin(psi);
    for (const w of this.wheels) w.h = this.ground(x + c * w.f - s * w.o, z + s * w.f + c * w.o).y;
    this.h = this.wheels.map((w) => w.h);
    this.heave = this.h.reduce((p, q) => p + q) / 4;
  }
  get fwd() {
    return [Math.cos(this.psi), Math.sin(this.psi)];
  }
  get speed() {
    return this.vx * Math.cos(this.psi) + this.vz * Math.sin(this.psi);
  }

  /** What a downward ray from a wheel mount hits: height, grip, drag. */
  ground(x, z) {
    const q = SURF[this.surf(x, z)] ?? SURF[0],
      n = Math.sin(x * 5.1 + Math.sin(z * 3.7) * 2) * Math.sin(z * 4.3 + 1.3);
    return { y: q.up * 0.11 + n * q.bump, q };
  }
  /** Share of the dry grip that the weather leaves on this surface. */
  weather(q) {
    return lerp(lerp(1, q.weather[0], this.wet), q.weather[1], this.snow);
  }
  grip(q) {
    return (
      q.mu *
      this.weather(q) *
      (q.kind === 'gravel' ? this.tune.gravel : q.kind === 'grass' ? this.tune.gravel : this.tune.asphalt)
    );
  }

  /** Four independent ray-cast struts; wheel loads feed the tyre model. */
  suspension(dt, c, s) {
    const T = this.tune,
      k = T.springRate,
      cd = (T.damperRatio * 2 * Math.sqrt(4 * k * this.m)) / 4,
      L = this.a + this.b,
      arb = 26000;
    let F = 0,
      Mp = 0,
      Mr = 0,
      drag = 0,
      rough = 0,
      loose = 0,
      hold = 0;
    for (const w of this.wheels) {
      const g = this.ground(this.x + c * w.f - s * w.o, this.z + s * w.f + c * w.o),
        h0 = w.h;
      w.h += (g.y - w.h) * (1 - Math.exp(-38 * dt));
      w.dh = (w.h - h0) / dt;
      const rest = (this.m * G * (w.f > 0 ? this.b : this.a)) / L / 2 / k,
        y = this.heave - this.pitch * w.f - this.roll * w.o,
        dy = this.dh - this.dp * w.f - this.dr * w.o;
      const travel = clamp(rest + w.h - y, 0, 0.32),
        bumpStop = Math.max(0, travel - 0.2) * k * 5;
      w.N =
        travel > 0 ? Math.max(0, k * travel + bumpStop + cd * (w.dh - dy) + (arb * this.roll * Math.sign(w.o)) / 2) : 0;
      w.load = damp(w.load || w.N, w.N, 40, dt);
      w.mu = this.grip(g.q);
      F += w.N;
      Mp -= w.N * w.f;
      Mr -= w.N * w.o;
      drag += g.q.drag / 4;
      rough += g.q.rough / 4;
      loose += g.q.kind !== 'asphalt';
      hold += this.weather(g.q) / 4;
    }
    this.dh += (F / this.m - G) * dt;
    this.dp += ((Mp - this.m * this.ax * this.hcg) / 1900) * dt;
    this.dr += ((Mr - this.m * this.ay * this.hcg) / 620) * dt;
    this.heave += this.dh * dt;
    this.pitch = clamp(this.pitch + this.dp * dt, -0.2, 0.2);
    this.roll = clamp(this.roll + this.dr * dt, -0.22, 0.22);
    this.h = this.wheels.map((w) => w.h);
    this.rough = rough;
    this.hold = hold;
    this.surface = loose >= 2 ? 'gravel' : 'asphalt';
    return drag;
  }

  step(dt, inp) {
    const T = this.tune,
      c = Math.cos(this.psi),
      s = Math.sin(this.psi);
    let u = this.vx * c + this.vz * s,
      v = -this.vx * s + this.vz * c;
    const au = Math.abs(u),
      V = Math.hypot(u, v);
    // ---- pedals: S brakes, then selects reverse at standstill
    let thr = inp.throttle,
      brk = inp.brake;
    if (!this.reverse && brk > 0.1 && u < 0.4 && V < 2 && thr < 0.1) this.reverse = true;
    if (this.reverse && thr > 0.1 && u > -0.4) this.reverse = false;
    if (this.reverse) [thr, brk] = [brk, thr];
    this.thr = damp(this.thr, thr, thr > this.thr ? 7 : 14, dt);
    this.brk = damp(this.brk, brk, 12, dt);
    const hb = !!inp.handbrake && V > 0.5;

    // ---- drift state, with hysteresis around the slip-angle threshold
    this.beta = V > 1 ? Math.atan2(v, u) : 0;
    const slipA = Math.abs(this.beta),
      th = T.slipThreshold / 57.2958;
    if (!this.drifting)
      this.drifting = !this.reverse && u > 4 && (slipA > th || (hb && Math.abs(inp.steer) > 0.15 && u > 5));
    else if (this.reverse || V < 3 || (slipA < th * 0.55 && !hb)) this.drifting = false;
    this.slide = damp(this.slide ?? 0, +this.drifting, this.drifting ? 9 : 5, dt);
    const D = this.slide;

    // ---- steering: speed-sensitive lock, plus the assist turning the wheels into the slide
    const lock = lerp(0.6, 0.1, clamp(au / 40, 0, 1) ** 0.5),
      front = u > 2 ? clamp(Math.atan2(v + this.a * this.r, u), -0.8, 0.8) : 0;
    const target = clamp(
      inp.steer * lerp(lock, Math.max(lock, 0.36), D) +
        front * T.counterSteer * (1.35 - 0.35 * Math.abs(inp.steer)) * D,
      -0.68,
      0.68,
    );
    this.steer = damp(
      this.steer,
      target,
      inp.analog || D > 0.3 ? 11 : Math.abs(target) > Math.abs(this.steer) ? 6.5 : 11,
      dt,
    );

    const drag = this.suspension(dt, c, s),
      [n0, n1, n2, n3] = this.wheels,
      L = this.a + this.b;
    const Nf = n0.load + n1.load,
      Nr = n2.load + n3.load,
      muF = (n0.mu * n0.load + n1.mu * n1.load) / (Nf || 1),
      muR = (n2.mu * n2.load + n3.mu * n3.load) / (Nr || 1),
      capF = Math.max(1, muF * Nf),
      capR = Math.max(1, muR * Nr);

    // ---- gearbox is for revs and sound; pull comes straight from forwardForce
    const R = this.spec.R,
      ratio = (this.reverse ? 3.6 : GEARS[this.gear - 1]) * FINAL,
      spinUp = 1 + 0.35 * D * this.thr,
      wheelRpm = (au / R) * ratio * 9.549 * spinUp;
    this.shift = Math.max(0, this.shift - dt);
    if (!this.reverse && this.shift <= 0) {
      const up = lerp(2200, 5200, this.thr ** 1.5),
        dn = lerp(1100, 2550, this.thr ** 1.5);
      if (wheelRpm > up && this.gear < 6) {
        this.gear++;
        this.shift = 0.22;
      } else if (wheelRpm < dn && this.gear > 1) {
        this.gear--;
        this.shift = 0.2;
      }
    }
    this.rpm = damp(
      this.rpm,
      Math.min(6500, Math.max(wheelRpm, 850 + this.thr * 1900 * clamp(1 - au / 7, 0, 1))),
      14,
      dt,
    );
    let drive =
      Math.min(T.forwardForce, (T.forwardForce * 17) / Math.max(au, 1)) * this.thr * (this.shift > 0.1 ? 0.45 : 1);
    // as strong as the first gear, so that the car gets out backwards wherever it got in; ends at 36 km/h
    if (this.reverse) drive *= -clamp((10 - au) / 2, 0, 1);
    else if (this.thr < 0.05 && au > 1.5) drive = -420;

    // ---- boost: slides fill the tank, Shift empties it
    if (this.drifting && slipA < 1.6 && V > 5)
      this.boost = Math.min(1, this.boost + T.boostRate * clamp(slipA / 0.6, 0.15, 1) * clamp(V / 14, 0.3, 1.3) * dt);
    this.boosting = !!inp.boost && this.boost > 0 && !this.reverse;
    const push = this.boosting ? T.boostForce : 0;
    if (this.boosting) this.boost = Math.max(0, this.boost - dt / 2.2);

    // ---- tyres: rear axle drives, and gives up side grip for drive force
    const sg = Math.sign(u) || 0,
      still = clamp(au / 0.6, 0, 1),
      Bf = this.brk * 1.0 * capF * sg * still,
      Br = this.brk * 0.62 * capR * sg * still;
    const Fxf = clamp(-Bf, -capF * 0.95, capF * 0.95),
      Fxr = hb ? -sg * still * capR * 0.55 : clamp(drive - Br, -capR * 0.95, capR);
    const d0 = Math.max(au, 1.5),
      af = Math.atan2(v + this.a * this.r, d0) - this.steer * (u < 0 ? -1 : 1),
      ar = Math.atan2(v - this.b * this.r, d0),
      curve = (a) => Math.sin(1.4 * Math.atan(9 * a));
    const use = clamp(Math.abs(Fxr) / capR, 0, 1),
      side = hb ? 0.33 : lerp(1.1 * (1 - 0.42 * use ** 2), T.driftGrip * (1 - 0.3 * use ** 2), D);
    const Fyf = -curve(af) * capF * T.lateralGrip * Math.sqrt(1 - (Fxf / capF) ** 2 * 0.8),
      Fyr = -curve(ar) * capR * T.lateralGrip * side;
    const cs = Math.cos(this.steer),
      sn = Math.sin(this.steer),
      res = still * sg * drag * this.m * 0.011 + 0.45 * u * au;
    const Fx = Fxf * cs - Fyf * sn + Fxr + push - res,
      Fy = Fyf * cs + Fxf * sn + Fyr;
    const Mz =
      this.a * (Fyf * cs + Fxf * sn) -
      this.b * Fyr -
      T.angularDamping * this.I * this.r * clamp(V / 5, 0, 1) +
      (hb
        ? 0
        : T.counterSteer *
          D *
          this.I *
          5.5 *
          Math.sign(this.beta) *
          Math.max(0, slipA - lerp(0.35, 0.68, Math.abs(inp.steer))) *
          +(slipA < 1.75)); // assist also eases very deep angles
    const ax = Fx / this.m,
      ay = Fy / this.m;
    this.vx += (ax * c - ay * s) * dt;
    this.vz += (ax * s + ay * c) * dt;
    this.r += (Mz / this.I) * dt;

    if (this.slope && (V > 0.6 || this.thr > 0.1)) {
      const [gx, gz] = this.slope(this.x, this.z),
        steep = Math.hypot(gx, gz),
        // never more than the car can climb, on white grass as well: nobody should be trapped on a bank
        pull = (G * Math.min(steep, STEEP * (this.surface === 'gravel' ? this.hold : 1))) / (steep || 1);
      this.vx -= pull * gx * dt;
      this.vz -= pull * gz * dt;
    }

    // ---- low speed: blend to a rolling (kinematic) model, which cannot jitter
    const k = clamp(1 - (V - 1) / 3, 0, 1);
    if (k > 0) {
      u = this.vx * c + this.vz * s;
      v = -this.vx * s + this.vz * c;
      const rk = (u * Math.tan(this.steer)) / L;
      this.r = lerp(this.r, rk, 1 - Math.exp(-18 * k * dt));
      v = lerp(v, rk * this.b, 1 - Math.exp(-18 * k * dt));
      if ((this.brk > 0.1 || inp.handbrake || this.thr < 0.02) && Math.abs(u) < 0.35) u *= Math.exp(-9 * dt);
      this.vx = u * c - v * s;
      this.vz = u * s + v * c;
    }
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.psi += this.r * dt;
    this.odo += au * dt;
    this.ax = damp(this.ax, ax, 12, dt);
    this.ay = damp(this.ay, ay, 12, dt);
    const skid =
      (Math.max(0, Math.abs(ar) - 0.12) + Math.max(0, Math.abs(af) - 0.16) * 0.6) * 4 +
      (use > 0.97 && this.thr > 0.9 ? 0.3 : 0) +
      hb * 0.9;
    this.slip = damp(this.slip, clamp(skid * clamp((V - 2.5) / 5, 0, 1), 0, 1), 12, dt);
    this.lock = hb;
    this.spin += (u / R) * dt;
    this.spinR += hb ? 0 : ((u * spinUp) / R) * dt;
    this.collide();
    this.telemetry?.step(dt, this);
  }

  /** Impulse at contact point (px,pz) with normal n pointing away from the obstacle. */
  impulse(px, pz, nx, nz, depth, ovx = 0, ovz = 0, massK = 1) {
    this.x += nx * depth * massK;
    this.z += nz * depth * massK;
    const rx = px - this.x,
      rz = pz - this.z;
    const cvx = this.vx - this.r * rz - ovx,
      cvz = this.vz + this.r * rx - ovz,
      vn = cvx * nx + cvz * nz;
    if (vn >= 0) return 0;
    const rn = rx * nz - rz * nx,
      j = (-1.18 * vn * massK) / (1 / this.m + (rn * rn) / this.I),
      tx = -nz,
      tz = nx,
      vt = cvx * tx + cvz * tz,
      rt = rx * tz - rz * tx;
    const jt = clamp(-vt / (1 / this.m + (rt * rt) / this.I), -0.32 * j, 0.32 * j),
      jx = nx * j + tx * jt,
      jz = nz * j + tz * jt;
    this.vx += jx / this.m;
    this.vz += jz / this.m;
    this.r = clamp(this.r + (rx * jz - rz * jx) / this.I, -5, 5);
    this.hitForce = Math.max(this.hitForce, -vn);
    return -vn;
  }
  circles() {
    const [c, s] = this.fwd;
    return [1.28, 0, -1.28].map((d) => [this.x + c * d, this.z + s * d]);
  }
  collide() {
    const R = 0.89;
    for (let i = 0; i < 3; i++) {
      const [x, z] = this.circles()[i];
      this.colliders.query(x, z, R, (nx, nz, d) => this.impulse(x - nx * R, z - nz * R, nx, nz, d));
    }
    const m = 9;
    for (const [x, z] of this.circles()) {
      if (this.area.has(x, z, m)) continue;
      const d = this.area.dist(x, z);
      if (d < m) this.impulse(x, z, this.area.nx, this.area.nz, m - d);
    }
  }
}
