// Which wall carries the sign of which shop. Pure geometry, so that a test can check every name in the map.
import { area, inside } from './util.js';

const WALK = new Set([1, 2, 3, 5]);

/** [distance, metres along the wall, length of the wall] of the point on wall a-b closest to x, z. */
export const seg = (x, z, a, b) => {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    L2 = dx * dx + dz * dz || 1,
    t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
  return [Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z), t * Math.sqrt(L2), Math.sqrt(L2)];
};

/** The name as it stands above the door: without the branch, "Sparkasse Trier - Filiale Viehmarkt" is "Sparkasse Trier". */
export const short = (n) => (n.length < 32 ? n : n.split(/ [-–] | \(/)[0]);

/**
 * pois: [{ p, n }], width(n): metres a sign needs, surf(x, z): what lies there.
 * A shop inside a building gets its sign on a street front of that very building, any other on the nearest front.
 * Where a front is full, a second row goes above the first.
 * -> { signs: [{ n, i, b, a, c, s, w, L, nx, nz, row }], missing: [names] }
 */
export function placeSigns(buildings, pois, surf, width) {
  const houses = buildings
      .filter((b) => !b.mn && !b.own)
      .map((b) => {
        const p = area(b.p) < 0 ? [...b.p].reverse() : b.p,
          x = p.map((q) => q[0]),
          z = p.map((q) => q[1]);
        return { b, p, box: [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)], used: new Map() };
      }),
    signs = [],
    missing = [],
    seen = new Map();
  for (const { p, n: name } of pois) {
    const n = short(name),
      twins = seen.get(n) ?? seen.set(n, []).get(n);
    // mapped twice, as a point and as a building
    if (twins.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 40)) continue;
    twins.push(p);
    const near = houses.filter(
        ({ box: [x0, z0, x1, z1] }) => p[0] > x0 - 13 && p[0] < x1 + 13 && p[1] > z0 - 13 && p[1] < z1 + 13,
      ),
      home = near.filter((h) => inside(h.p, ...p)),
      fronts = (list, reach) =>
        list
          .flatMap((h) =>
            h.p.map((a, i) => {
              const c = h.p[(i + 1) % h.p.length],
                [d, s, L] = seg(...p, a, c),
                nx = (c[1] - a[1]) / L,
                nz = -(c[0] - a[0]) / L,
                x = a[0] + ((c[0] - a[0]) * s) / L,
                z = a[1] + ((c[1] - a[1]) * s) / L;
              if (L < 2.2 || d > reach || !WALK.has(surf(x + nx * 1.5, z + nz * 1.5))) return null;
              // people walk past streets and squares rather than yards
              return { h, i, a, c, s, L, nx, nz, d: d + (surf(x + nx * 1.5, z + nz * 1.5) === 5 ? 9 : 0) };
            }),
          )
          .filter(Boolean)
          .sort((q, o) => q.d - o.d),
      put = ({ h, i, a, c, s: s0, L, nx, nz }) => {
        const w = Math.min(L - 0.3, width(n)),
          list = h.used.get(i) ?? h.used.set(i, []).get(i),
          at = Math.min(L - w / 2 - 0.1, Math.max(w / 2 + 0.1, s0));
        for (const row of [0, 1])
          for (const o of [0, 1.5, -1.5, 3, -3, 4.5, -4.5, 6, -6, 9, -9]) {
            const s = at + o;
            if (s - w / 2 < 0.05 || s + w / 2 > L - 0.05) continue;
            if (list.some((q) => q.row === row && Math.abs(q.s - s) < (q.w + w) / 2 + 0.25)) continue;
            list.push({ s, w, row });
            signs.push({ n, p, i, b: h.b, a, c, s, w, L, nx, nz, row });
            return true;
          }
        return false;
      };
    if (
      !fronts(home, 70).some(put) &&
      !fronts(home.length ? near.filter((h) => !home.includes(h)) : near, 13).some(put)
    )
      missing.push(name);
  }
  return { signs, missing };
}
