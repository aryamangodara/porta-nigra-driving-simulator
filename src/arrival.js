// Has the car been parked? No Three.js in here, so that it can be tested on its own.
import { DECKS, deckFrame } from './places.js';
import { browserStore } from './store.js';

/** The parking space at the end of the drive: middle, direction, length and width. */
export const BAY = { x: -1389.3, z: 829.35, psi: 0, L: 5.6, W: 2.8 };
const bridge = deckFrame(DECKS.roman);
/** Only reveal the parking space on the map once the player reaches the Römerbrücke or Trier-West. */
export function bayOnMap(x, z) {
  const [s, t] = bridge.from(x, z);
  return (s >= 0 && Math.abs(t) < 20) || (s >= 175 && z > 600);
}
const HALF = [2.29, 0.9]; // the car
const SLACK = 0.4; // so far may a wheel stand over the line
const HOLD = 0.9; // seconds the car has to stand still

/** How far the outermost corner of the car lies outside the space; negative or zero when it is in. */
export function overhang(car, bay) {
  const [c, s] = [Math.cos(bay.psi), Math.sin(bay.psi)],
    [a, b] = [Math.cos(car.psi), Math.sin(car.psi)];
  let worst = -Infinity;
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const x = car.x + a * i * HALF[0] - b * j * HALF[1] - bay.x,
        z = car.z + b * i * HALF[0] + a * j * HALF[1] - bay.z;
      worst = Math.max(worst, Math.abs(x * c + z * s) - bay.L / 2, Math.abs(-x * s + z * c) - bay.W / 2);
    }
  return worst;
}
export const inBay = (car, bay) => overhang(car, bay) <= SLACK;

/**
 * Parking help for easy driving. Once the car has been turned towards the space from its open side it is led in;
 * null as long as it is elsewhere, passes by, or has missed the space.
 */
export function guide(car, bay) {
  const [c, s] = [Math.cos(bay.psi), Math.sin(bay.psi)],
    dx = car.x - bay.x,
    dz = car.z - bay.z,
    along = dx * c + dz * s,
    aside = -dx * s + dz * c,
    turned = Math.atan2(Math.sin(car.psi - bay.psi), Math.cos(car.psi - bay.psi));
  if (inBay(car, bay) && along > -0.45) return { throttle: 0, brake: car.speed > 0.3 ? 1 : 0, steer: 0, handbrake: 1 };
  if (along > -0.45 || along < -13 || Math.abs(aside) > 6 || Math.abs(turned) > 1.05) return null;
  // head for a point on the middle line a few metres ahead
  const far = Math.max(2.6, Math.min(4.2, -along * 0.5)),
    to = Math.atan2(-aside, far) - turned;
  if (Math.abs(to) > 1.3) return null;
  const k = (2 * Math.sin(to)) / Math.hypot(aside, far),
    want = Math.min(3.4, 0.9 + Math.max(0, -along - 0.4) * 0.7);
  return {
    throttle: car.speed < want ? Math.min(0.5, (want - car.speed) * 0.5 + 0.1) : 0,
    brake: car.speed > want + 0.4 ? Math.min(1, (car.speed - want) * 0.35) : 0,
    steer: Math.max(-1, Math.min(1, Math.atan(k * 2.69) / 0.5)),
    handbrake: 0,
  };
}

/** The starting places of a timed run. */
export const STARTS = {
  porta: 'the Porta Nigra',
  station: 'the Hauptbahnhof',
  uni: 'the university',
  dom: 'the Cathedral', // no longer on the start screen, only in links that were shared before
};
/** The challenge in a link such as ?beat=3:42&start=uni: { time, from }, or null. */
export function challenge(search) {
  const q = new URLSearchParams(search),
    m = /^(\d{1,3}):([0-5]\d)$/.exec(q.get('beat') ?? ''),
    time = m ? m[1] * 60 + +m[2] : 0,
    from = q.get('start');
  return time && !q.has('day') ? { time, from: Object.hasOwn(STARTS, from) ? from : 'porta' } : null;
}
/** Address of the game for sharing: with the time to beat after a timed run, and with the place where it is shared. */
export function shareUrl(game, { time, from }, where) {
  const q = [];
  if (from && time >= 1) q.push(`beat=${clock(time)}`, `start=${from}`);
  if (where) q.push(`from=${where}`);
  return q.length ? `${game}?${q.join('&')}` : game;
}
/**
 * Keeps the best time for each starting place in the browser.
 * Returns { best, before, isNew }: the best time now, the one before this run, and whether this run is the best.
 */
export function record(from, time, store = browserStore()) {
  let all = {};
  try {
    all = JSON.parse(store.getItem('best-times')) ?? {};
  } catch {
    // nothing saved, or storage is switched off
  }
  const before = all[from] > 0 ? all[from] : null,
    isNew = before === null || time < before;
  if (isNew)
    try {
      store.setItem('best-times', JSON.stringify({ ...all, [from]: time }));
    } catch {
      // then it only counts for this once
    }
  return { best: isNew ? time : before, before, isNew };
}

/** Measures the drive and says once when it has ended in the parking space. */
export class Arrival {
  constructor(bay = BAY) {
    this.bay = bay;
    this.start();
  }
  /** from: one of STARTS for a timed run, nothing for a free drive; bay: the space to end in */
  start(from = null, bay = this.bay) {
    this.bay = bay;
    this.from = from;
    this.time = this.dist = this.top = this.still = 0;
    this.done = false;
  }
  /** Goes on with a drive that was saved: { from, time, dist, top }. */
  resume({ from, time, dist, top }, bay = this.bay) {
    this.start(from, bay);
    Object.assign(this, { time, dist, top });
  }
  /** Whoever jumps to a sight drives freely from then on: that time could not be compared. */
  free() {
    if (!this.done) this.from = null;
  }
  /** Returns true in the one step in which the car counts as parked. */
  update(dt, car) {
    const v = Math.abs(car.speed);
    if (this.done) {
      if (Math.hypot(car.x - this.bay.x, car.z - this.bay.z) > 25) this.start(); // driven on: it can be done again, freely
      return false;
    }
    this.time += dt;
    this.dist += v * dt;
    this.top = Math.max(this.top, v);
    this.still = v < 0.25 && inBay(car, this.bay) ? this.still + dt : 0;
    return this.still >= HOLD ? (this.done = true) : false;
  }
}
/** 754 seconds: "12:34" */
export const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
