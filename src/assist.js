// Easy driving for phones: the car pulls away, cruises, slows for bends and obstacles and straightens up by itself.
import { Area } from './area.js';
import { clamp, damp, angDiff } from './util.js';
const R = 0.95,
  CRUISE = 16.5,
  FAST = 29;
export class Assist {
  /** streets: [[ax, az, bx, bz], ...] centre lines used for gentle self-centring. */
  constructor(car, colliders, bounds, streets = []) {
    Object.assign(this, {
      car,
      col: colliders,
      area: new Area(bounds),
      streets,
      s: 0,
      parked: true,
      stuck: 0,
      back: 0,
      dir: 0,
      held: 0,
      t: 0,
      line: null,
    });
  }
  reset() {
    this.s = this.stuck = this.back = this.held = 0;
    this.parked = true;
    this.line = null;
  }
  /** Clear distance ahead along an arc of curvature k, starting at heading a. */
  clear(k, max, others = [], a = this.car.psi) {
    const c = this.car;
    let x = c.x + Math.cos(a) * 1.3,
      z = c.z + Math.sin(a) * 1.3;
    for (let d = 0; d < max; d += 0.9) {
      a += k * 0.9;
      x += Math.cos(a) * 0.9;
      z += Math.sin(a) * 0.9;
      let hit = !this.area.has(x, z, 9.4);
      if (!hit) this.col.query(x, z, R, () => (hit = true));
      if (hit || others.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < 4.4)) return d;
    }
    return max;
  }
  street() {
    const c = this.car;
    let best = 9,
      line = null;
    for (const q of this.streets) {
      if (Math.abs(q[0] - c.x) > 90 || Math.abs(q[1] - c.z) > 90) continue;
      const dx = q[2] - q[0],
        dz = q[3] - q[1],
        t = clamp(((c.x - q[0]) * dx + (c.z - q[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1),
        d = Math.hypot(q[0] + dx * t - c.x, q[1] + dz * t - c.z);
      let a = Math.atan2(dz, dx);
      if (Math.abs(angDiff(a, c.psi)) > Math.PI / 2) a += Math.PI;
      if (d < best && Math.abs(angDiff(a, c.psi)) < 0.5) {
        best = d;
        line = a;
      }
    }
    return line;
  }
  /** t: { left, right, brake, fast }. Returns the pedals and steering for this frame. */
  update(dt, t, others = []) {
    const c = this.car,
      v = c.speed,
      hold = c.hold ?? 1, // less on wet and white streets: slower, and looking further ahead
      want = (t.right ? 1 : 0) - (t.left ? 1 : 0),
      out = { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: 0, analog: true };
    this.s = damp(this.s, want, want ? 4.2 : 9, dt);
    if (want || t.fast) this.parked = false;
    if (t.brake) {
      this.held += dt;
      this.back = 0;
      this.stuck = 0;
      this.parked = v > -0.6;
      out.brake = v > 0.5 ? 1 : this.held > 0.45 ? 0.75 : 0;
      out.steer = this.s;
      if (Math.abs(v) < 0.5 && this.held <= 0.45) out.handbrake = 1;
      return out;
    }
    this.held = 0;
    if (this.parked) {
      if (Math.abs(v) > 0.3) out[v > 0 ? 'brake' : 'throttle'] = 0.5;
      out.steer = this.s;
      return out;
    }
    if (this.back > 0) {
      this.back -= dt;
      out.brake = 0.8;
      out.steer = this.dir;
      return out;
    } // backing off a wall
    if (v < -0.3) {
      out.throttle = 1;
      out.steer = -this.s;
      return out;
    }
    let steer = this.s,
      k = Math.tan(steer * 0.3) / 2.6;
    const reach = 9 + (v * 1.7) / hold,
      free = this.clear(k, reach, others);
    let target = (t.fast ? FAST : CRUISE) * Math.sqrt(hold) * (1 - 0.5 * Math.abs(this.s));
    if (!want && Math.abs(this.s) < 0.15) {
      // hands off: follow the street, lean away from walls
      if ((this.t -= dt) < 0) {
        this.t = 0.15;
        this.line = this.street();
      }
      if (this.line != null) steer += clamp(angDiff(this.line, c.psi) * 1.5, -0.3, 0.3);
      if (free < Math.min(15, reach * 0.8)) {
        const l = this.clear(-0.06, 15, others),
          r = this.clear(0.06, 15, others);
        if (Math.abs(l - r) > 1) steer += (r > l ? 1 : -1) * 0.4 * (1 - free / 15);
      }
    }
    target = Math.min(target, free < 1.7 ? 0 : Math.max(1.6, Math.sqrt(2 * 3.6 * hold * Math.max(0, free - 2.4))));
    out.steer = clamp(steer, -1, 1);
    if (v < target) out.throttle = clamp((target - v) * 0.45 + 0.12, 0, 1);
    else if (v > target + 0.8 || (!target && v > 0.1)) out.brake = clamp((v - target) * 0.3 + (target ? 0 : 0.3), 0, 1);
    this.stuck = v < 0.5 ? this.stuck + dt : 0;
    if (this.stuck > 1.1) {
      this.stuck = 0;
      const l = this.clear(0, 12, others, c.psi - 0.7),
        r = this.clear(0, 12, others, c.psi + 0.7);
      this.dir = r > l ? -1 : 1;
      this.back = 1.5;
    }
    return out;
  }
}
