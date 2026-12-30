// Where things stand beside the carriageway, so that nobody drives into them.

/** Metres from the centre line of a road that its traffic needs: the lane as in traffic.js, half a car and some air. */
export function lanesReach(q) {
  if (q.k.startsWith('secondary')) return q.o ? q.w / 2 - 0.2 : q.w / 4 + 1.1;
  if (q.k === 'service') return 1.05;
  return q.o || q.w < 5 ? 1.25 : Math.min(q.w / 4, 1.35) + 1.1;
}
/** How far from the centre line the middle of a parked car is: half on the kerb, further out where the lane needs it. */
export const parkedAt = (q, carWidth) => Math.max(q.w / 2 - 0.35, lanesReach(q) + 0.06 + carWidth / 2);

/** Corner points of a street, where a parked car would stand in the way of whoever takes the bend. */
export const bends = (p, sharp = 0.13) =>
  p.filter((b, i) => {
    const [a, c] = [p[i - 1], p[i + 1]];
    if (!a || !c) return false;
    const [ux, uz, vx, vz] = [b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]];
    return Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz)) > sharp;
  });

/** Moves a post off the carriageway, sideways along (nx, nz), to the nearer side; null if there is none within reach. */
export function offRoad(surf, x, z, nx, nz, room = 0.45, reach = 16) {
  const free = (a, b) => {
    for (let k = 0; k < 8; k++) {
      const t = (k * Math.PI) / 4;
      if ([0, 1, 5, 7].includes(surf(a + Math.cos(t) * room, b + Math.sin(t) * room))) return false;
    }
    return ![0, 1, 5, 7].includes(surf(a, b));
  };
  for (let d = 0; d <= reach; d += 0.2)
    for (const s of d ? [d, -d] : [0]) {
      const p = [x + nx * s, z + nz * s];
      if (free(...p)) return p;
    }
  return null;
}

/**
 * The pieces of street on which cars can keep going: without those that run into a wall, because the passage through
 * the house is not modelled, and without the dead ends which that leaves.
 */
export function openStreets(edges, solid) {
  const lane = (e) => e.off[Math.floor(e.off.length / 2)],
    blocked = (e) => {
      for (let u = 0; u <= e.L; u += 0.4)
        for (const o of [lane(e), ...e.off])
          if (solid(e.a[0] + e.d[0] * u - e.d[1] * o, e.a[1] + e.d[1] * u + e.d[0] * o)) return true;
      return false;
    };
  let gone = edges.filter(blocked);
  const open = new Set(edges);
  while (gone.length) {
    gone.forEach((e) => open.delete(e));
    const ends = new Set(gone.map((e) => e.na));
    // what led there and has no other way on
    gone = [...open].filter((k) => ends.has(k.nb) && ![...open].some((o) => o.na === k.nb && o.nb !== k.na));
  }
  return edges.filter((e) => open.has(e));
}
