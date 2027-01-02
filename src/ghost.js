// The best timed drive from each start, written down and played again as a see-through car. No Three.js in here, so that it
// can be tested on its own.
import { browserStore } from './store.js';
import { angDiff, lerp } from './util.js';

const VERSION = 1,
  RATE = 10, // points per second of driving
  LONGEST = 20 * 60 * RATE, // points: longer drives are not kept
  CM5 = 20, // steps per metre
  TURN = 32767 / Math.PI,
  REACH = 15, // metres: farther from the old drive there is nothing to compare
  AHEAD = 30 * RATE; // points that are searched, at least
const KEY = (from) => `ghost-${from}`;

/** A number that changes with the streets and houses: an old drive could lead through a new house. */
export function mapSign(map) {
  let h = 2166136261;
  const add = (v) => (h = Math.imul(h ^ Math.round(v * 10), 16777619) >>> 0);
  for (const list of [map.roads, map.buildings])
    for (const o of list) {
      add(o.p.length);
      for (const [x, z] of o.p) (add(x), add(z));
    }
  return h.toString(36);
}

const base64 = (bytes) => {
    let s = '';
    for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(s);
  },
  bytesOf = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** Writes down where the car is, ten times per second. */
export class Recorder {
  constructor() {
    this.stop();
  }
  start() {
    this.on = true;
    this.list = []; // x, z, psi of every point, in steps
  }
  /** This drive will not be kept. */
  stop() {
    this.on = false;
    this.list = [];
  }
  /** time: seconds since the start of this drive */
  add(time, { x, z, psi }) {
    if (!this.on) return;
    if (this.list.length / 3 >= LONGEST) return this.stop();
    // a slow computer may miss a point: then the same place stands for both
    while (this.list.length / 3 <= time * RATE)
      this.list.push(Math.round(x * CM5), Math.round(z * CM5), Math.round(angDiff(psi, 0) * TURN));
  }
  /** The whole drive as text for the browser's storage, or null if there is none. */
  text(sign) {
    const n = this.list.length / 3;
    if (!this.on || n < 2) return null;
    const out = new DataView(new ArrayBuffer(n * 6)),
      [x0, z0] = this.list;
    let [x, z] = [x0, z0];
    for (let i = 0; i < n; i++) {
      const [a, b, psi] = this.list.slice(i * 3, i * 3 + 3);
      if (Math.abs(a - x) > 32767 || Math.abs(b - z) > 32767) return null;
      out.setInt16(i * 6, a - x, true);
      out.setInt16(i * 6 + 2, b - z, true);
      out.setInt16(i * 6 + 4, psi, true);
      [x, z] = [a, b];
    }
    return JSON.stringify({ v: VERSION, map: sign, x: x0, z: z0, way: base64(new Uint8Array(out.buffer)) });
  }
}

/** Plays a drive that was written down. */
export class Playback {
  /** points: Float32Array of x, z, psi */
  constructor(points) {
    this.p = points;
    this.n = points.length / 3;
    this.restart();
  }
  restart() {
    this.hit = 0; // the point of the old drive that was passed last
    this.since = 0; // and when
  }
  /** From text(), or null if it is broken, from another version or for another map. */
  static of(text, sign) {
    try {
      const s = JSON.parse(text);
      if (s?.v !== VERSION || s.map !== sign || ![s.x, s.z].every(Number.isInteger) || typeof s.way !== 'string')
        return null;
      const bytes = bytesOf(s.way),
        n = bytes.length / 6;
      if (!Number.isInteger(n) || n < 2 || n > LONGEST + 1) return null;
      const d = new DataView(bytes.buffer),
        p = new Float32Array(n * 3);
      let { x, z } = s;
      for (let i = 0; i < n; i++) {
        x += d.getInt16(i * 6, true);
        z += d.getInt16(i * 6 + 2, true);
        p.set([x / CM5, z / CM5, d.getInt16(i * 6 + 4, true) / TURN], i * 3);
      }
      return new Playback(p);
    } catch {
      return null;
    }
  }
  /** Where the car was after so many seconds; at the end it stays where it is. */
  at(time) {
    const t = Math.min(this.n - 1, Math.max(0, time * RATE)),
      i = Math.min(this.n - 2, Math.floor(t)),
      k = t - i,
      [x, z, a, x1, z1, b] = this.p.subarray(i * 3, i * 3 + 6);
    // put somewhere else between two points: no flight across the town
    if (Math.hypot(x1 - x, z1 - z) > 12) return k < 1 ? { x, z, psi: a } : { x: x1, z: z1, psi: b };
    return { x: lerp(x, x1, k), z: lerp(z, z1, k), psi: a + angDiff(b, a) * k };
  }
  /**
   * Seconds behind the old drive (negative: ahead of it) at this place, or null far from its way. Only forward from the
   * place passed last, or a street that is driven twice would confuse it.
   */
  gap(time, x, z) {
    const most = Math.min(this.n, this.hit + AHEAD + Math.max(0, Math.ceil((time - this.since) * RATE)));
    let best = REACH ** 2,
      at = -1;
    for (let i = this.hit; i < most; i++) {
      const d = (this.p[i * 3] - x) ** 2 + (this.p[i * 3 + 1] - z) ** 2;
      if (d < best) {
        best = d;
        at = i;
      }
    }
    if (at < 0) return null;
    this.hit = at;
    this.since = time;
    return time - at / RATE;
  }
}

/** The best drives in the browser, one for each start. */
export class Ghosts {
  constructor(sign, store = browserStore()) {
    this.sign = sign;
    this.store = store;
  }
  load(from) {
    try {
      return Playback.of(this.store.getItem(KEY(from)), this.sign);
    } catch {
      return null; // storage is switched off
    }
  }
  /** text: null takes the old one away: it is not the best drive any more. */
  save(from, text) {
    try {
      this.store.removeItem(KEY(from));
      if (text) this.store.setItem(KEY(from), text);
    } catch {
      // full or switched off: the time counts without it
    }
  }
}
