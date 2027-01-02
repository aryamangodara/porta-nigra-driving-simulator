// A shift as a taxi driver: five guests, what they pay and what they think of the ride. No Three.js in here, so that it can
// be tested on its own. All amounts are in cents.
import { GOALS } from './goals.js';
import { browserStore } from './store.js';

export const RIDES = 5,
  NEAR = 12; // metres: so close to the stop the car has to stand
const STAND = 1, // seconds
  DOOR = 0.8, // getting in or out
  PACE = 30 / 3.6, // metres per second that every guest finds reasonable
  LEAST = 400, // metres along the streets
  MOST = 1800,
  FARTHEST = 4200, // to the university, which lies far outside: always the last ride
  BUMP = 2, // car.hitForce from which a guest minds
  LOST = 300; // off the tip for being put back on the road or fished out of the river
/** Where the shift begins: the rank in front of the Hauptbahnhof. */
export const RANK = { x: 528, z: 272 };

/** Who wants to go where: [id in GOALS, wish]. Friendly, no real persons, no drinking, no jokes about accidents. */
export const GUESTS = [
  ['theater', 'To the theatre, please. The show starts in three minutes and I am in it.'],
  ['forum', 'To the university. The lecture started ten minutes ago, so no stress.'],
  ['hbf', 'To the Hauptbahnhof. My train is late, but this time I want to be there first.'],
  ['porta', 'To the Porta Nigra. They have been building since 170 AD, maybe it is finished now.'],
  ['korn', 'To the Kornmarkt. Slowly please, I am carrying a cake.'],
  ['rathaus', 'To the town hall. I have an appointment from last year.'],
  ['dom', 'To the cathedral, please. I want to hear the bells from close up, but not too close.'],
  ['markt', 'To the Hauptmarkt. I said five minutes, and that was ten minutes ago.'],
  ['zollkran', 'To the Zollkran. Grandpa says it still works, I say it does not. We have bet a cake.'],
  ['marx', 'To the Karl-Marx-Haus. And after that, let us talk about the fare.'],
  ['museum', 'To the Museum am Dom. My umbrella has been there since spring.'],
  ['alleen', 'To the Alleencenter. I only need milk. Last time that took two hours.'],
  ['bib', 'To the university library. My book was due in 2019.'],
  ['mpg', 'To the Max-Planck-Gymnasium. I am the teacher, so let us pretend we are not in a hurry.'],
  ['simeon', 'To the Simeonstiftplatz. I have the only key, and everyone has been waiting since nine.'],
  ['koenig', 'To the Dreikönigenhaus. I am one of the three, the others took the bus.'],
  ['liebfrauen', 'To the Liebfrauenkirche. It is right next to the cathedral, but it was here for me first.'],
].map(([id, wish]) => ({ id, wish }));
const UP = new Set(['forum', 'bib', 'mensa']), // the university, one destination as far as guests are concerned
  place = (id) => GOALS.find((g) => g.id === id);

export const fareOf = (way) => 400 + 200 * Math.ceil(way / 100);
/** late: seconds more than the way needs; after twice the time nothing is left. */
export const tipOf = (way, time, bumps, lost) => {
  const need = way / PACE,
    tip = (fareOf(way) / 2) * (1 - Math.max(0, time - need) / need) - bumps * 100 - lost * LOST;
  return Math.max(0, Math.round(tip / 10) * 10);
};

/**
 * The guests of a shift, drawn with random(). way(from, to): metres along the streets for somebody who respects the signs,
 * both { x, z }. Returns { guest, from, to, way } for each ride.
 */
export function plan(way, random = Math.random) {
  for (;;) {
    const rides = [],
      been = new Set();
    let at = RANK;
    while (rides.length < RIDES) {
      const last = rides.length === RIDES - 1,
        open = GUESTS.filter((g) => {
          const to = place(g.id).bay,
            m = been.has(g.id) || to === at ? 0 : way(at, to);
          return m >= LEAST && (UP.has(g.id) ? last && m <= FARTHEST : m <= MOST);
        });
      if (!open.length) break; // a dead end: draw again
      // the two at the university share one chance, or every other shift would end there
      const some = open.filter((g) => !UP.has(g.id)),
        up = open.filter((g) => UP.has(g.id)),
        k = Math.floor(random() * (some.length + Math.min(1, up.length))),
        guest = some[k] ?? up[Math.floor(random() * up.length)],
        to = place(guest.id).bay;
      rides.push({ guest, from: at, to, way: way(at, to) });
      been.add(guest.id);
      // the next one waits at the nearest other stop
      const near = GOALS.filter((g) => g.bay !== to)
        .map((g) => [way(to, g.bay), g.bay])
        .sort((a, b) => a[0] - b[0]);
      at = near[0][1];
    }
    if (rides.length === RIDES) return rides;
  }
}

/**
 * state: waiting (for the car at the next guest), in (getting in), driving, out (getting out), done
 */
export class Taxi {
  constructor(store = browserStore()) {
    this.store = store;
    this.rides = [];
    this.state = 'done';
    this.best = null;
    try {
      const s = JSON.parse(store.getItem('taxi'));
      if (s?.v === 1 && Number.isFinite(s.best) && s.best > 0) this.best = s.best;
    } catch {
      // nothing or nonsense saved, or storage is switched off
    }
  }
  start(rides) {
    this.rides = rides;
    this.state = 'waiting';
    Object.assign(this, { n: 0, time: 0, dist: 0, top: 0, fares: 0, tips: 0 });
    this.still = this.took = this.bumps = this.lost = this.calm = 0;
    this.here = false;
  }
  get ride() {
    return this.rides[this.n];
  }
  /** Where the car has to stop next, or null. */
  get stop() {
    return this.state === 'waiting' ? this.ride.from : this.state === 'driving' ? this.ride.to : null;
  }
  get fare() {
    return fareOf(this.ride.way);
  }
  get tip() {
    return tipOf(this.ride.way, this.took, this.bumps, this.lost);
  }
  /** The car stands still while somebody gets in or out. */
  get held() {
    return this.state === 'in' || this.state === 'out';
  }
  /** The car was put back on the road, or has been in the river. */
  fell() {
    if (this.state === 'driving') this.lost++;
  }
  /** car: { x, z, speed, hitForce }. Returns 'picked', 'paid', 'finished', 'near' (slow down now) or null. */
  update(dt, car) {
    if (this.state === 'done') return null;
    const v = Math.abs(car.speed);
    this.time += dt;
    this.dist += v * dt;
    this.top = Math.max(this.top, v);
    if (this.held) {
      if ((this.still += dt) < DOOR) return null;
      this.still = 0;
      if (this.state === 'in') {
        this.state = 'driving';
        this.took = this.bumps = this.lost = this.calm = 0;
        return null;
      }
      if (++this.n < this.rides.length) {
        this.state = 'waiting';
        return null;
      }
      this.n--;
      this.state = 'done';
      return 'finished';
    }
    if (this.state === 'driving') {
      this.took += dt;
      this.calm -= dt;
      if (car.hitForce > BUMP && this.calm <= 0) {
        this.bumps++;
        this.calm = 1;
      }
    }
    const { x, z } = this.stop,
      here = Math.hypot(car.x - x, car.z - z) < NEAR,
      came = here && !this.here;
    this.here = here;
    this.still = here && v < 0.5 ? this.still + dt : 0;
    if (this.still < STAND) return came && v > 2 ? 'near' : null;
    this.still = 0;
    this.here = false;
    if (this.state === 'waiting') {
      this.state = 'in';
      return 'picked';
    }
    this.paid = { fare: this.fare, tip: this.tip };
    this.fares += this.paid.fare;
    this.tips += this.paid.tip;
    this.state = 'out';
    return 'paid';
  }
  /** The bill after the last ride; the best shift is remembered. */
  bill() {
    const { fares, tips, dist, best: before } = this,
      sum = fares + tips,
      isNew = before === null || sum > before;
    if (isNew) {
      this.best = sum;
      try {
        this.store.setItem('taxi', JSON.stringify({ v: 1, best: sum }));
      } catch {
        // then it only counts for this visit
      }
    }
    return { fares, tips, sum, dist, before, best: this.best, isNew };
  }
  /** Everything needed to go on later; see resume(). */
  pack() {
    const { n, state, took, bumps, lost, fares, tips, rides } = this;
    return {
      n,
      state,
      took: +took.toFixed(2),
      bumps,
      lost,
      fares,
      tips,
      rides: rides.map((r) => [r.guest.id, r.from.x, r.from.z, Math.round(r.way)]),
    };
  }
  /** s: from pack() and checked with sound(). */
  resume(s, { time, dist, top }) {
    this.start(
      s.rides.map(([id, x, z, way]) => ({
        guest: GUESTS.find((g) => g.id === id),
        from: { x, z },
        to: place(id).bay,
        way,
      })),
    );
    const { n, took, bumps, lost, fares, tips } = s;
    Object.assign(this, { n, took, bumps, lost, fares, tips, time, dist, top });
    // whoever was getting in sits by now, and whoever was getting out is gone
    this.state = s.state === 'in' || s.state === 'driving' ? 'driving' : 'waiting';
    if (s.state === 'out') this.n++;
  }
}
/** Is this a shift that can go on? */
export function sound(s) {
  const count = (v, most) => Number.isInteger(v) && v >= 0 && v <= most;
  return (
    !!s &&
    count(s.n, RIDES - 1) &&
    (['waiting', 'in', 'driving'].includes(s.state) || (s.state === 'out' && s.n < RIDES - 1)) &&
    Number.isFinite(s.took) &&
    s.took >= 0 &&
    count(s.bumps, 1e4) &&
    count(s.lost, 1e4) &&
    count(s.fares, 1e6) &&
    count(s.tips, 1e6) &&
    Array.isArray(s.rides) &&
    s.rides.length === RIDES &&
    s.rides.every(
      (r) => Array.isArray(r) && GUESTS.some((g) => g.id === r[0]) && r.slice(1, 4).every(Number.isFinite) && r[3] > 0 && r[3] <= 1e4, // prettier-ignore
    )
  );
}
