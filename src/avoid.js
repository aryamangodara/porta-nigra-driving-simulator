// How people get round a standing car. No Three.js in here, so that it can be tested on its own.
const LONG = 2.75, // half the car's length and width, plus room for a person
  WIDE = 1.45;
const local = (car, x, z) => {
  const [c, s] = car.fwd,
    dx = x - car.x,
    dz = z - car.z;
  return [dx * c + dz * s, -dx * s + dz * c];
};
export const inCar = (car, x, z, grow = 0) => {
  const [a, b] = local(car, x, z);
  return Math.abs(a) < LONG + grow && Math.abs(b) < WIDE + grow;
};
/** Does the way from one point to the other lead through the car? */
export function crosses(car, x0, z0, x1, z1) {
  const [ax, az] = local(car, x0, z0),
    [bx, bz] = local(car, x1, z1);
  let lo = 0,
    hi = 1;
  for (const [p, q, h] of [
    [ax, bx - ax, LONG],
    [az, bz - az, WIDE],
  ]) {
    if (Math.abs(q) < 1e-9) {
      if (Math.abs(p) >= h) return false;
      continue;
    }
    const a = (-h - p) / q,
      b = (h - p) / q;
    lo = Math.max(lo, Math.min(a, b));
    hi = Math.min(hi, Math.max(a, b));
  }
  return lo < hi - 1e-9;
}
/** The best corner to walk to first, or null when every side is blocked. */
export function detour(car, x, z, tx, tz, free = () => true) {
  const [c, s] = car.fwd;
  let best = null,
    least = Infinity;
  for (const a of [LONG + 0.35, -LONG - 0.35])
    for (const b of [WIDE + 0.35, -WIDE - 0.35]) {
      const cx = car.x + a * c - b * s,
        cz = car.z + a * s + b * c,
        d = Math.hypot(cx - x, cz - z) + Math.hypot(tx - cx, tz - cz) + (crosses(car, cx, cz, tx, tz) ? 3 : 0);
      if (d < least && Math.hypot(cx - x, cz - z) > 0.45 && !crosses(car, x, z, cx, cz) && free(cx, cz)) {
        least = d;
        best = [cx, cz];
      }
    }
  return best;
}
/** Nearest place outside the car for somebody it has rolled into. */
export function pushOut(car, x, z) {
  let [a, b] = local(car, x, z);
  if (Math.abs(a) >= LONG || Math.abs(b) >= WIDE) return null;
  if (LONG - Math.abs(a) < WIDE - Math.abs(b)) a = a >= 0 ? LONG : -LONG;
  else b = b >= 0 ? WIDE : -WIDE;
  const [c, s] = car.fwd;
  return [car.x + a * c - b * s, car.z + a * s + b * c];
}
