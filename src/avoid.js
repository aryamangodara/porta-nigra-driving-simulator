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
/** Nearest free place, for somebody who has jumped onto the road and needs to get back to the pavement; or null. */
export function refuge(x, z, free, far = 12) {
  for (let d = 0.8; d <= far; d += 0.6)
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a);
      // half a metre further in, so that nobody stops right on the kerb
      if (free(x + c * d, z + s * d) && free(x + c * (d + 0.5), z + s * (d + 0.5)))
        return [x + c * (d + 0.5), z + s * (d + 0.5)];
    }
  return null;
}
