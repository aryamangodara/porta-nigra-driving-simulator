// Who is heard in the city, how loud and from which side. Only the decisions; the sounds are made in audio.js. No Three.js
// and no browser in here, so that it can be tested on its own.
import { clamp } from './util.js';

export const REACH = 40; // metres to hear a car
const FADE = 0.3, // seconds until a voice that was let go is silent
  LOYAL = 3; // metres by which another car must be closer to take over a voice

/** Where a sound comes from, as seen by the camera: { d: metres, pan: -0.8 left to 0.8 right, gain }. */
export function place({ x, z, rx, rz }, px, pz, size = 9) {
  const dx = px - x,
    dz = pz - z,
    d = Math.hypot(dx, dz);
  return { d, pan: clamp((dx * rx + dz * rz) / 12, -0.8, 0.8), gain: 1 / (1 + (d / size) ** 2) };
}
/** How much higher (above 1) something sounds that comes closer; v: velocity of it, minus that of the listener. */
export function doppler({ x, z }, px, pz, vx, vz) {
  const d = Math.hypot(px - x, pz - z) || 1,
    towards = -(vx * (px - x) + vz * (pz - z)) / d;
  return clamp(1 + towards / 343, 0.92, 1.08);
}

/** A few voices for many cars: each keeps its car while that is among the nearest, and changes it only when silent. */
export class Ears {
  constructor(n) {
    this.voices = Array.from({ length: n }, () => ({ car: null, on: false, off: FADE }));
  }
  update(dt, cars, { x, z }) {
    const near = [];
    for (const car of cars) {
      const held = this.voices.some((v) => v.on && v.car === car),
        d = Math.hypot(car.x - x, car.z - z);
      if (d < REACH) near.push([d - (held ? LOYAL : 0), car]);
    }
    near.sort((a, b) => a[0] - b[0]);
    near.length = Math.min(near.length, this.voices.length);
    const waiting = new Set(near.map((q) => q[1]));
    for (const v of this.voices) {
      v.fresh = false;
      v.on = waiting.delete(v.car);
      v.off = v.on ? 0 : v.off + dt;
    }
    for (const car of waiting) {
      const v = this.voices.find((q) => !q.on && q.off >= FADE);
      if (!v) break;
      Object.assign(v, { car, on: true, off: 0, fresh: true });
    }
    return this.voices;
  }
}

/** What a tower clock strikes: pairs of strokes for the quarters, then the hour. Null between them. */
export function strokes(h, m) {
  if (m % 15) return null;
  return { pairs: m / 15 || 4, hours: m ? 0 : h % 12 || 12 };
}
/** When each stroke comes, in seconds: [second, tone]; tone 0: hour, 1 and 2: the pair of the quarters. */
export function peal({ pairs, hours }) {
  const all = [];
  for (let i = 0; i < pairs; i++) all.push([i * 0.85, 2], [i * 0.85 + 0.36, 1]);
  for (let i = 0; i < hours; i++) all.push([pairs * 0.85 + 0.5 + i * 1.05, 0]);
  return all;
}
/** Says when the bells begin. What was missed during a pause is not made up for. */
export class Bells {
  constructor() {
    this.seen = null;
    this.at = -Infinity;
  }
  /** now: seconds of any clock that also runs during pauses; h, m: the time of day */
  update(now, { h, m }) {
    const fresh = now - this.at < 5 && this.seen !== m;
    this.at = now;
    this.seen = m;
    return fresh ? strokes(h, m) : null;
  }
}
