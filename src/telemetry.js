// 20 Hz ring buffer of handling data plus an event list (drifts, spinouts).
const RATE = 0.05,
  MAX = 12000; // ten minutes
export class Telemetry {
  constructor() {
    this.clear();
  }
  clear() {
    this.rows = [];
    this.events = [];
    this.t = 0;
    this.next = 0;
    this.spinouts = 0;
    this.peakSlip = 0;
    this.topSpeed = 0;
    this.driftTime = 0;
    this.armed = false;
    this.lastHit = -9;
    this.cur = null;
  }
  get last() {
    return this.rows.at(-1);
  }
  /** Call once per physics step, before collision state is cleared. */
  step(dt, car) {
    this.t += dt;
    const v = Math.hypot(car.vx, car.vz),
      deg = car.beta * 57.2958,
      a = Math.abs(deg);
    if (car.hitForce > 0.8) this.lastHit = this.t;
    if (v > 1) this.topSpeed = Math.max(this.topSpeed, v * 3.6);
    if (car.drifting) {
      this.driftTime += dt;
      this.cur ??= { type: 'drift', t: this.t, peak: 0, entry: v * 3.6 };
      if (a < 90) {
        this.cur.peak = Math.max(this.cur.peak, a);
        this.peakSlip = Math.max(this.peakSlip, a);
      }
    } else if (this.cur) {
      const d = this.cur;
      this.cur = null;
      d.duration = this.t - d.t;
      if (d.duration > 0.4) this.log(d);
    }
    // spinout: was travelling forwards, now facing backwards while still moving
    if (car.speed > 4 && a < 60) this.armed = true;
    if (this.armed && a > 100 && v > 3 && !car.reverse) {
      this.armed = false;
      this.spinouts++;
      this.log({
        type: 'spinout',
        t: this.t,
        speed: v * 3.6,
        slip: deg,
        surface: car.surface,
        cause: this.t - this.lastHit < 1.5 ? 'collision' : 'handling',
      });
    }
    if (v < 1) this.armed = false;
    if (this.t >= this.next) {
      this.next = this.t + RATE;
      if (this.rows.length >= MAX) this.rows.splice(0, 1000);
      this.rows.push({
        t: this.t,
        speed: v * 3.6,
        slip: v > 1 ? deg : 0,
        yaw: car.r * 57.2958,
        steer: car.steer * 57.2958,
        throttle: car.thr,
        brake: car.brk,
        drifting: +car.drifting,
        boost: car.boost,
        surface: car.surface,
        spinouts: this.spinouts,
      });
    }
  }
  log(e) {
    this.events.push(e);
    if (this.events.length > 500) this.events.shift();
    this.onEvent?.(e);
  }
  csv() {
    const f = (v) => (typeof v === 'number' ? +v.toFixed(3) : v),
      H = ['t', 'speed', 'slip', 'yaw', 'steer', 'throttle', 'brake', 'drifting', 'boost', 'surface', 'spinouts'];
    return (
      [
        'time_s,speed_kmh,slip_deg,yaw_deg_s,steer_deg,throttle,brake,drifting,boost,surface,spinouts',
        ...this.rows.map((r) => H.map((k) => f(r[k])).join(',')),
      ].join('\n') + '\n'
    );
  }
}
