// Points for sliding: the longer, the faster and the more sideways, the better. No Three.js in here, so that it can be
// tested on its own. People on the pavement never count, neither for nor against.
import { browserStore } from './store.js';

const LEAST = 10, // degrees sideways
  MOST = 60,
  SLOW = 5, // metres per second
  OVER = 0.5, // seconds without a slide that end it
  SHORT = 0.6, // seconds: less gives nothing
  CHAIN = 2, // seconds after a slide in which the next one counts more
  TOP = 5, // highest multiplier
  SPIN = 100, // degrees: the car has turned round
  HIT = 0.8, // car.hitForce
  SPOT = 20, // metres: who stays within goes round in circles
  HALF = 15, // seconds of that after which points count half
  NONE = 30;

export class DriftScore {
  constructor(store = browserStore()) {
    this.store = store;
    this.best = this.total = 0;
    try {
      const s = JSON.parse(store.getItem('drift')),
        count = (v) => Number.isFinite(v) && v >= 0;
      if (s?.v === 1 && count(s.best) && count(s.total)) [this.best, this.total] = [s.best, s.total];
    } catch {
      // nothing or nonsense saved, or storage is switched off
    }
    this.start();
  }
  /** A new drive begins. */
  start() {
    this.sum = this.top = 0; // points of this drive, and its best slide
    this.chain = 1;
    this.calm = Infinity; // seconds since the last slide
    this.at = null;
    this.round = 0;
    this.reset();
  }
  reset() {
    this.points = this.long = 0;
  }
  get sliding() {
    return this.long > 0;
  }
  /**
   * One step. car: see physics.js. fair: false if the handling was changed, then no best value is kept.
   * Returns { type: 'bank', points, chain, isNew }, { type: 'lost', points, chain } or null.
   */
  update(dt, car, fair = true) {
    const v = Math.hypot(car.vx, car.vz),
      a = Math.abs(car.beta) * 57.2958,
      bad = car.hitForce > HIT || (a > SPIN && v > 3 && !car.reverse),
      on = car.drifting && !car.reverse && a >= LEAST && a <= SPIN && v > SLOW;
    if (bad) {
      const lost = this.long >= SHORT ? { type: 'lost', points: Math.round(this.points), chain: this.chain } : null;
      this.reset();
      this.chain = 1;
      this.calm = Infinity;
      return lost;
    }
    if (on) {
      if (!this.long) this.chain = this.calm <= CHAIN ? Math.min(TOP, this.chain + 1) : 1;
      if (!this.at || Math.hypot(car.x - this.at[0], car.z - this.at[1]) > SPOT) {
        this.at = [car.x, car.z];
        this.round = 0;
      }
      this.round += dt;
      this.long += dt;
      this.calm = 0;
      this.points += Math.min(a, MOST) * v * dt * 0.5 * (this.round > NONE ? 0 : this.round > HALF ? 0.5 : 1);
      return null;
    }
    this.calm += dt;
    if (!this.long || this.calm < OVER) return null;
    const { long, chain } = this,
      points = Math.round(this.points) * chain;
    this.reset();
    if (long < SHORT) {
      // not a slide at all: as if nothing had been, also for the next one
      if (chain > 1) this.chain--;
      return null;
    }
    if (!points) return null;
    this.sum += points;
    this.top = Math.max(this.top, points);
    const isNew = fair && points > this.best;
    if (fair) {
      this.total += points;
      if (isNew) this.best = points;
      try {
        this.store.setItem('drift', JSON.stringify({ v: 1, best: this.best, total: this.total }));
      } catch {
        // then it only counts for this visit
      }
    }
    return { type: 'bank', points, chain, isNew };
  }
}
