// The shape of the player's car, a long fastback saloon. Pure numbers: no three.js, so that tests can read it.
// Local frame as in cars.js: +x forward, +y up, +z right, ground at y = 0. Metres.

const table = (pts) => {
  // smooth curve through [x, value] points that never overshoots them (monotone cubic)
  const n = pts.length,
    d = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (p[0] - pts[i][0])),
    m = pts.map((_, i) => {
      if (!i) return d[0];
      if (i === n - 1) return d[n - 2];
      if (d[i - 1] * d[i] <= 0) return 0;
      const [a, b] = [pts[i][0] - pts[i - 1][0], pts[i + 1][0] - pts[i][0]];
      return (3 * (a + b)) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i]);
    });
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0;
    while (x > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0],
      t = (x - pts[i][0]) / h;
    return (
      pts[i][1] * (1 + 2 * t) * (1 - t) ** 2 +
      h * m[i] * t * (1 - t) ** 2 +
      pts[i + 1][1] * t * t * (3 - 2 * t) +
      h * m[i + 1] * t * t * (t - 1)
    );
  };
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const FRONT = 2.235,
  REAR = -2.235,
  /** Middle of the wheels, their radius, and the radius of the arches. */
  AXLES = [1.48, -1.37],
  WHEEL = 0.348,
  ARCH = WHEEL + 0.034;

/** The outline seen from the side, along the middle of the car. */
export const top = table([
  [-2.235, 0.968],
  [-2.13, 0.985],
  [-1.98, 1.012],
  [-1.9, 1.04],
  [-1.65, 1.13],
  [-1.395, 1.211],
  [-1.14, 1.28],
  [-0.89, 1.332],
  [-0.634, 1.364],
  [-0.38, 1.377],
  [-0.127, 1.37],
  [0.127, 1.345],
  [0.296, 1.308],
  [0.55, 1.208],
  [0.8, 1.076],
  [0.99, 0.972],
  [1.1, 0.95],
  [1.31, 0.94],
  [1.56, 0.915],
  [1.82, 0.87],
  [2.03, 0.808],
  [2.15, 0.755],
  [2.235, 0.7],
]);
/** Half width at the shoulder, without the wheel arches. */
const wide = table([
  [-2.235, 0.83],
  [-2.0, 0.868],
  [-1.6, 0.885],
  [0, 0.888],
  [1.4, 0.89],
  [1.85, 0.885],
  [2.235, 0.86],
]);
/** Height of the lower edge. */
export const low = table([
  [-2.235, 0.33],
  [-1.9, 0.25],
  [-1.7, 0.22],
  [-1, 0.205],
  [1, 0.2],
  [1.9, 0.19],
  [2.235, 0.19],
]);
/** Height of the shoulder, the widest place. */
const shoulder = table([
  [-2.235, 0.8],
  [-1.37, 0.8],
  [-0.3, 0.775],
  [1.0, 0.765],
  [1.5, 0.745],
  [1.9, 0.68],
  [2.235, 0.56],
]);
/** Lower edge of the side windows; in front of them the crown of the wing. */
const beltZ = table([
  [-2.235, 0.735],
  [-2.0, 0.765],
  [-1.7, 0.768],
  [-1.4, 0.775],
  [-1, 0.8],
  [-0.3, 0.815],
  [0.4, 0.805],
  [0.9, 0.785],
  [1.1, 0.775],
  [1.5, 0.77],
  [1.9, 0.75],
  [2.235, 0.7],
]);
const beltY = table([
  [-2.235, 0.932],
  [-2.0, 0.95],
  [-1.7, 0.968],
  [-1.47, 0.985],
  [-1.16, 0.975],
  [-0.25, 0.937],
  [0.8, 0.91],
  [1.1, 0.918],
  [1.5, 0.9],
  [1.82, 0.848],
  [2.03, 0.785],
  [2.235, 0.675],
]);
/** Where the side turns over into the roof; in front the edge of the bonnet. */
const railZ = table([
  [-2.235, 0.56],
  [-2.0, 0.6],
  [-1.7, 0.6],
  [-1.4, 0.59],
  [-1, 0.575],
  [-0.4, 0.57],
  [0.1, 0.575],
  [0.5, 0.605],
  [0.8, 0.65],
  [1.0, 0.68],
  [1.5, 0.62],
  [2.235, 0.5],
]);
const railY = table([
  [-2.235, 0.958],
  [-2.0, 0.995],
  [-1.7, 1.075],
  [-1.4, 1.163],
  [-1.14, 1.23],
  [-0.89, 1.283],
  [-0.4, 1.335],
  [-0.1, 1.327],
  [0.2, 1.278],
  [0.465, 1.166],
  [0.68, 1.05],
  [0.85, 0.968],
  [1.0, 0.938],
  [1.1, 0.932],
  [1.5, 0.908],
  [1.82, 0.861],
  [2.03, 0.8],
  [2.235, 0.692],
]);
const swell = (x) =>
  0.036 * Math.exp(-(((x - AXLES[1]) / 0.55) ** 2)) + 0.03 * Math.exp(-(((x - AXLES[0]) / 0.5) ** 2));
/** Half width at the shoulder with the wheel arches. */
export const width = (x) => wide(x) + swell(x);

/** How far the corners are swept back, seen from above. */
export function sweep(x, z) {
  const a = Math.abs(z) / 0.9;
  const f = clamp((x - AXLES[0] - ARCH) / (FRONT - AXLES[0] - ARCH), 0, 1.2),
    r = clamp((AXLES[1] - ARCH - x) / (AXLES[1] - ARCH - REAR), 0, 1.2);
  return x - 0.36 * f * a ** 2.7 + 0.3 * r * a ** 3;
}
/** The face of the car in front and behind: how far it stands out at a height. */
const NOSE = table([
  [0.19, -0.02],
  [0.23, 0.03],
  [0.3, 0.046],
  [0.45, 0.05],
  [0.6, 0.042],
  [0.67, 0.022],
  [0.7, 0],
]);
const STERN = table([
  [0.33, -0.05],
  [0.37, 0.015],
  [0.42, 0.042],
  [0.55, 0.046],
  [0.68, 0.03],
  [0.8, 0.004],
  [0.88, -0.022],
  [0.93, -0.024],
  [0.95, -0.004],
  [0.968, 0],
]);
/** Distance of the front (side 1) or rear (side -1) face from the middle of the car. f: 0 in the middle, 1 at the edge. */
export function face(side, y, z, f = Math.abs(z) / 0.86) {
  const bulge = (side > 0 ? NOSE(y) : STERN(y)) * (1 - clamp(f, 0, 1) ** 6);
  return sweep(side > 0 ? FRONT : REAR, z) + side * bulge;
}

/** Section through the car: [z, y] from the sill to the middle of the roof, with the place along it, 0 to 9. */
export function section(x, fine) {
  const w = width(x),
    [lo, ys, zb, yb, zr, yr, t] = [low, shoulder, beltZ, beltY, railZ, railY, top].map((f) => f(x)),
    // hollow doors under a crisp shoulder; towards the ends the hollow fades
    hollow = 0.022 * Math.exp(-((x / 1.0) ** 4)) + 0.004,
    // two raised lines along the bonnet
    crease = 0.017 * clamp((x - 1.02) / 0.2, 0, 1) * clamp((2.2 - x) / 0.5, 0, 1),
    P = [
      [w * 0.93, lo],
      [w * 0.985, lo + 0.05],
      [w - 0.006, lo + (ys - lo) * 0.3],
      [w - hollow, lo + (ys - lo) * 0.58],
      [w - hollow * 0.35, lo + (ys - lo) * 0.84],
      [w, ys],
      [zb, yb],
      [zr, yr],
      [zr * 0.52, yr + (t - yr) * 0.76 + crease],
      [0, t],
    ],
    out = [];
  const at = (i) =>
    i < 0
      ? [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]]
      : i > 9
        ? [-P[8][0], P[8][1]] // the other half
        : P[i];
  for (let i = 0; i < 9; i++) {
    // centripetal Catmull-Rom: passes through all points without loops, whatever their distances
    const q = [-1, 0, 1, 2].map((o) => at(i + o)),
      k = [0];
    for (let j = 1; j < 4; j++)
      k.push(k[j - 1] + Math.max(1e-4, Math.hypot(q[j][0] - q[j - 1][0], q[j][1] - q[j - 1][1])) ** 0.5);
    for (let j = 0; j < fine; j++) {
      const s = k[1] + ((k[2] - k[1]) * j) / fine,
        mix = (a, b, u, v) => a.map((c, n) => (c * (v - s) + b[n] * (s - u)) / (v - u)),
        A = [0, 1, 2].map((n) => mix(q[n], q[n + 1], k[n], k[n + 1])),
        B = [0, 1].map((n) => mix(A[n], A[n + 1], k[n], k[n + 2])),
        [z, y] = mix(B[0], B[1], k[1], k[2]);
      out.push([z, y, i + j / fine]);
    }
  }
  out.push([0, t, 9]);
  return out;
}
/** Lower edge of the painted body: the sill, and the wheel arches cut into it. */
export function cut(x) {
  let y = low(x);
  for (const a of AXLES) {
    const d = Math.abs(x - a);
    if (d < ARCH) y = Math.max(y, WHEEL + Math.sqrt(ARCH * ARCH - d * d));
  }
  return y;
}
