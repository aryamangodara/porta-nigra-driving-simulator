// Which streets the player has already driven. They are cut into short pieces; a piece counts once the car has driven along
// it. No Three.js in here, so that it can be tested on its own.
import { Area } from './area.js';
import { browserStore } from './store.js';

const KEY = 'driven',
  PIECE = 25, // metres
  NEAR = 8, // so far beside the middle of the street still counts
  ALONG = 0.75, // cosine of the angle between car and street
  CELL = 40;

/** Cuts the streets that cars can use into pieces { p: [[x, z], ...], L }. blocked(x, z): a wall stands there. */
export function cutStreets(map, blocked = () => false) {
  const area = new Area(map.bounds),
    pieces = [];
  for (const r of map.roads) {
    if (!r.nd || r.minor || (r.k === 'service' && !r.n)) continue; // footpaths, yards and car parks
    let p = [r.p[0]],
      L = 0;
    const done = () => {
      const [a, b] = [p[0], p.at(-1)],
        ok = [a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]].every(([x, z]) => area.has(x, z, 10) && !blocked(x, z));
      if (L > 4 && ok) pieces.push({ p, L });
      p = [b];
      L = 0;
    };
    for (let i = 1; i < r.p.length; i++) {
      let a = r.p[i - 1];
      const b = r.p[i];
      for (;;) {
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (L + d < PIECE) {
          L += d;
          p.push(b);
          break;
        }
        const t = (PIECE - L) / d;
        a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        L = PIECE;
        p.push(a);
        done();
      }
    }
    done();
  }
  return pieces;
}
/** A short number that changes with the streets. */
const mark = (pieces) => {
  let h = 2166136261;
  for (const { p } of pieces)
    for (const v of [...p[0], ...p.at(-1)]) h = Math.imul(h ^ Math.round(v * 2), 16777619) >>> 0;
  return h.toString(36);
};

export class Driven {
  constructor(pieces, store = browserStore()) {
    this.pieces = pieces;
    this.store = store;
    this.mark = mark(pieces);
    this.done = new Uint8Array(Math.ceil(pieces.length / 8));
    this.total = pieces.reduce((a, q) => a + q.L, 0);
    this.saved = true;
    this.cells = new Map();
    pieces.forEach(({ p }, i) => {
      for (let k = 1; k < p.length; k++) {
        const [[x0, z0], [x1, z1]] = [p[k - 1], p[k]],
          dx = x1 - x0,
          dz = z1 - z0,
          l = Math.hypot(dx, dz) || 1,
          s = [x0, z0, dx, dz, l * l, dx / l, dz / l, i];
        for (let u = Math.floor((Math.min(x0, x1) - NEAR) / CELL); u <= (Math.max(x0, x1) + NEAR) / CELL; u++)
          for (let v = Math.floor((Math.min(z0, z1) - NEAR) / CELL); v <= (Math.max(z0, z1) + NEAR) / CELL; v++) {
            const c = u * 4096 + v;
            (this.cells.get(c) ?? this.cells.set(c, []).get(c)).push(s);
          }
      }
    });
    try {
      const saved = JSON.parse(store.getItem(KEY));
      if (saved.v === 1 && saved.streets === this.mark) {
        const bits = atob(saved.done);
        if (bits.length === this.done.length) this.done = Uint8Array.from(bits, (c) => c.charCodeAt(0));
      }
    } catch {
      // nothing or nonsense saved, or storage is switched off: nothing driven yet
    }
  }
  has(i) {
    return !!(this.done[i >> 3] & (1 << (i & 7)));
  }
  /** Part of all streets that has been driven, by length: 0 to 1. */
  get share() {
    return this.total ? this.pieces.reduce((a, q, i) => a + (this.has(i) ? q.L : 0), 0) / this.total : 0;
  }
  /** Marks the piece of street below the car; not while it only crosses the street. */
  update(car) {
    const [c, s] = [Math.cos(car.psi), Math.sin(car.psi)];
    let best = NEAR,
      at = -1;
    for (const q of this.cells.get(Math.floor(car.x / CELL) * 4096 + Math.floor(car.z / CELL)) ?? []) {
      if (Math.abs(q[5] * c + q[6] * s) < ALONG) continue;
      const t = Math.min(1, Math.max(0, ((car.x - q[0]) * q[2] + (car.z - q[1]) * q[3]) / (q[4] || 1))),
        d = Math.hypot(q[0] + q[2] * t - car.x, q[1] + q[3] * t - car.z);
      if (d < best) {
        best = d;
        at = q[7];
      }
    }
    if (at < 0 || this.has(at)) return;
    this.done[at >> 3] |= 1 << (at & 7);
    this.saved = false;
  }
  save() {
    if (this.saved) return;
    this.saved = true;
    try {
      this.store.setItem(
        KEY,
        JSON.stringify({ v: 1, streets: this.mark, done: btoa(String.fromCharCode(...this.done)) }),
      );
    } catch {
      // then it counts for this visit
    }
  }
}
