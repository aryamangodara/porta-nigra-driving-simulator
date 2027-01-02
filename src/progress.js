// How far a visit gets, for the counter in visits.js: names only, never a place or a time. No Three.js in here, so that it
// can be tested on its own.
const MINUTES = [1, 3, 10],
  STAMPS = [1, 3];

export class Progress {
  constructor() {
    this.drives = 0;
    this.time = 0; // seconds driven in the first drive
    this.stamps = 0; // collected during this visit
    this.told = new Set();
  }
  /** A drive begins; the minutes belong to the first one only. */
  begin() {
    this.drives++;
  }
  /**
   * Call it only while the car is being driven. near: the parking sign is on the map, stamp: a sight has just been
   * collected, all: that was the last one. Returns the names that are due, each of them once.
   */
  update(dt, { near = false, stamp = false, all = false } = {}) {
    if (this.drives === 1) this.time += dt;
    if (stamp) this.stamps++;
    return [
      ...MINUTES.filter((m) => this.time >= m * 60).map((m) => `drove-${m}`),
      ...STAMPS.filter((n) => this.stamps >= n).map((n) => `sight-${n}`),
      ...(stamp && all ? ['sight-all'] : []),
      ...(near ? ['near'] : []),
    ].filter((name) => !this.told.has(name) && this.told.add(name));
  }
}
