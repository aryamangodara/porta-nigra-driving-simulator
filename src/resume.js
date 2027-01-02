// Keeps an unfinished drive in the browser, so that it can go on after the tab was closed. No Three.js in here, so that it
// can be tested on its own.
import { STARTS } from './arrival.js';
import { playable } from './goals.js';
import { SKIES, SKY_WEATHERS } from './settings.js';
import { browserStore } from './store.js';
import { sound } from './taxi.js';

const KEY = 'drive',
  VERSION = 1,
  WEEK = 7 * 864e5, // milliseconds
  LEAST = 10; // seconds: less is not worth going on with

const start = (v) => v === null || (typeof v === 'string' && Object.hasOwn(STARTS, v)),
  number = (v, most = 1e6) => Number.isFinite(v) && Math.abs(v) <= most,
  round = (v, digits = 2) => +v.toFixed(digits);

/**
 * begun: where the drive began, from: the same for a timed run, null for a free one; time, dist, top: see Arrival;
 * x, z, psi: the car; sky, weather: names; street: the last one; beat: { time, from } of a challenge, or null;
 * shown: the way has been shown; day: the date of a drive of the day, or null; taxi: a taxi shift
 * (see pack() there), or null.
 */
export const pack = (
  { begun, from, time, dist, top, x, z, psi, sky, weather, street, beat, shown, day = null, taxi = null },
  now = Date.now(),
) =>
  JSON.stringify({
    v: VERSION,
    at: now,
    begun,
    from,
    time: round(time, 3),
    dist: round(dist),
    top: round(top),
    x: round(x),
    z: round(z),
    psi: round(Math.atan2(Math.sin(psi), Math.cos(psi)), 4),
    sky,
    weather,
    street: String(street ?? '').slice(0, 60),
    beat: beat ? { time: beat.time, from: beat.from } : null,
    shown: !!shown,
    day,
    taxi,
  });
/** The drive in this text, or null if it is broken, too old or too short. */
export function unpack(text, now = Date.now()) {
  let d;
  try {
    d = JSON.parse(text);
  } catch {
    return null;
  }
  const ok =
    d?.v === VERSION &&
    number(d.at, 1e15) &&
    now - d.at < WEEK &&
    d.at - now < 36e5 && // a clock may be a little wrong
    d.begun !== null &&
    start(d.begun) &&
    start(d.from) &&
    number(d.time) &&
    d.time >= LEAST &&
    [d.dist, d.top, d.x, d.z, d.psi].every((v) => number(v)) &&
    SKIES.includes(d.sky) &&
    SKY_WEATHERS.includes(d.weather) &&
    typeof d.street === 'string' &&
    (d.day == null || playable(d.day, new Date(now))) &&
    (d.taxi == null || sound(d.taxi)) &&
    (d.beat === null || (number(d.beat?.time) && d.beat.time > 0 && d.beat.from !== null && start(d.beat.from)));
  return ok ? d : null;
}

/** The drive in the browser's storage; without storage there is none, and no error. */
export class SavedDrive {
  constructor(store = browserStore()) {
    this.store = store;
  }
  save(state) {
    if (!(state.time >= LEAST)) return;
    try {
      this.store.setItem(KEY, pack(state));
    } catch {
      // storage is switched off or full
    }
  }
  load() {
    try {
      return unpack(this.store.getItem(KEY));
    } catch {
      return null;
    }
  }
  forget() {
    try {
      this.store.removeItem(KEY);
    } catch {
      // nothing was saved then
    }
  }
}
