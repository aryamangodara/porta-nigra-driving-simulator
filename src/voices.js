// The raw material of the sounds, computed once while the game loads: engine loops, rain, water and soft noise.
// Every loop joins its own beginning without a click.
import { rng } from './util.js';

export const RATE = 32000;
/** Engine speeds with a loop of their own; between them the two neighbours are blended. */
export const REVS = [850, 1500, 2500, 3900, 5800];
/** Six cylinders on four strokes: three ignitions per turn of the crankshaft. */
export const FIRES = 3;

const level = (a, peak) => {
  let m = 0,
    dc = 0;
  for (const v of a) dc += v / a.length;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs((a[i] -= dc)));
  for (let i = 0; i < a.length; i++) a[i] *= peak / m;
  return a;
};

/**
 * The exhaust of a straight six: each ignition sends one pressure wave down the pipe, which rings in a few low notes.
 * Those notes stay where they are while the revs climb, and that is what tells an engine from an organ.
 */
export function engineLoop(rpm, seed = 5) {
  const r = rng(seed),
    gap = (RATE * 60) / (rpm * FIRES), // samples between two ignitions
    cycles = Math.max(4, Math.round((1.1 * RATE) / (gap * 6))),
    len = Math.round(cycles * 6 * gap),
    out = new Float32Array(len),
    // note, strength, seconds until it has faded
    ring = [
      [72, 0.7, 0.03],
      [128, 1, 0.021],
      [214, 0.8, 0.014],
      [352, 0.5, 0.009],
      [590, 0.26, 0.006],
      [930, 0.1, 0.004],
    ],
    // no two cylinders are quite alike, and every other one is a little stronger: that is the growl
    six = Array.from({ length: 6 }, (_, k) => 0.9 + r() * 0.14 + (k % 2) * 0.24),
    n = Math.round(RATE * 0.14),
    wave = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    for (const [f, a, d] of ring) wave[i] += a * Math.exp(-t / d) * Math.sin(6.28318 * f * t);
    wave[i] *= 1 - Math.exp(-t / 0.0016);
  }
  for (let k = 0; k < cycles * 6; k++) {
    const at = k * gap + (r() - 0.5) * gap * 0.018,
      a = six[k % 6] * (0.97 + r() * 0.06),
      i0 = Math.floor(at),
      f = at - i0;
    let hush = 0;
    for (let i = 0; i < n; i++) {
      hush += (r() * 2 - 1 - hush) * 0.12; // the breath of the pipe
      const v = (wave[i] * (1 - f) + (i ? wave[i - 1] : 0) * f + hush * 0.12 * Math.exp(-i / (RATE * 0.007))) * a;
      out[(i0 + i + len) % len] += v;
    }
  }
  return level(out, 0.8);
}

/** Pink noise, as wind, surf and tyres have it; white noise is what hisses. */
export function pinkLoop(seconds, seed = 9) {
  const r = rng(seed),
    len = Math.round(seconds * RATE),
    over = Math.round(0.25 * RATE),
    raw = new Float32Array(len + over);
  let a = 0,
    b = 0,
    c = 0;
  for (let i = -4000; i < raw.length; i++) {
    const w = r() * 2 - 1;
    a = 0.99765 * a + w * 0.099046;
    b = 0.963 * b + w * 0.2965164;
    c = 0.57 * c + w * 1.0526913;
    if (i >= 0) raw[i] = a + b + c + w * 0.1848;
  }
  const out = raw.slice(0, len);
  for (let i = 0; i < over; i++) {
    const k = (i / over) * 1.5708; // the end flows into the beginning
    out[i] = raw[i] * Math.sin(k) + raw[len + i] * Math.cos(k);
  }
  return level(out, 0.8);
}

/** Single drops: near ones on the roof of the car, dull and low, and many small ones on the street around it. */
export function dropsLoop(seconds, perSecond, seed = 3) {
  const r = rng(seed),
    len = Math.round(seconds * RATE),
    out = new Float32Array(len);
  for (let k = 0; k < seconds * perSecond; k++) {
    const roof = r() < 0.3,
      f = roof ? 170 + r() ** 2 * 420 : 620 + r() ** 2 * 1500,
      d = roof ? 0.009 + r() * 0.012 : 0.0025 + r() * 0.005,
      a = (roof ? 0.9 : 0.42) * (0.12 + r() ** 4),
      n = Math.round(d * 7 * RATE),
      at = Math.floor(r() * len);
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      out[(at + i) % len] +=
        a * (1 - Math.exp(-t / 0.0007)) * Math.exp(-t / d) * Math.sin(6.28318 * f * t * (1 - (t / d) * 0.02));
    }
  }
  return level(out, 0.8);
}

/** Wings of a flock that takes off: a dozen soft beats a second from each of a few birds. */
export function wingsLoop(seconds = 1, seed = 7) {
  const r = rng(seed),
    len = Math.round(seconds * RATE),
    out = new Float32Array(len);
  for (let bird = 0; bird < 4; bird++) {
    const beats = Math.round(seconds * (11 + bird * 0.7)),
      a = 0.6 + r() * 0.4,
      late = r();
    for (let k = 0; k < beats; k++) {
      const at = Math.floor(((k + late + (r() - 0.5) * 0.12) / beats) * len),
        n = Math.round(0.03 * RATE);
      let soft = 0;
      for (let i = 0; i < n; i++) {
        soft += (r() * 2 - 1 - soft) * 0.28;
        out[(at + i + len) % len] += soft * a * Math.sin((i / n) * Math.PI) ** 2;
      }
    }
  }
  return level(out, 0.8);
}
/** One stroke of a large bell: the partials of a church bell, the deep ones ring longest. Ends in silence. */
export function bellTone(f = 130, seconds = 4) {
  const len = Math.round(seconds * RATE),
    out = new Float32Array(len);
  for (const [k, a, d] of [
    [0.5, 0.5, 1.9], // hum
    [1, 0.6, 1.3], // prime
    [1.19, 0.5, 1], // the minor third that makes it a bell
    [1.5, 0.26, 0.7],
    [2, 0.6, 0.8], // the note one hears
    [2.52, 0.2, 0.4],
    [3.01, 0.16, 0.3],
    [4.02, 0.1, 0.2],
  ])
    for (let i = 0; i < len; i++) {
      const t = i / RATE;
      out[i] += a * Math.exp(-t / d) * Math.sin(6.28318 * f * k * t);
    }
  for (let i = 0; i < len; i++) out[i] *= (1 - Math.exp(-i / RATE / 0.003)) * Math.min(1, (len - 1 - i) / (0.5 * RATE));
  return level(out, 0.8);
}

/** How much of each engine loop is heard at these revs; the loudness of the sum stays the same. */
export function blend(rpm) {
  const g = REVS.map(() => 0);
  let i = 0;
  while (i < REVS.length - 2 && rpm > REVS[i + 1]) i++;
  const k = Math.min(1, Math.max(0, Math.log(rpm / REVS[i]) / Math.log(REVS[i + 1] / REVS[i])));
  g[i] = Math.cos(k * 1.5708);
  g[i + 1] = Math.sin(k * 1.5708);
  return g;
}
