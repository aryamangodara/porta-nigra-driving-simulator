// Runs inside the game: drives the player's car from the Hauptmarkt to the Hauptbahnhof through the real streets.
// Returns { length, left(), done() }; the car keeps going by itself through the driving assist.
export async function route() {
  const g = window.__game,
    [from, to] = [g.SPOTS.MARKET_SPAWN, g.SPOTS.STATION_SPAWN],
    CELL = 2,
    PRICE = { 1: 1, 2: 1.1, 3: 3 }, // road, cobbles, pavement; everything else is closed
    key = (i, j) => (i + 2000) * 4000 + j + 2000,
    cell = (p) => [Math.round(p[0] / CELL), Math.round(p[1] / CELL)],
    posts = g.bollards.poles,
    touches = (x, z, r) => {
      let hit = false;
      g.colliders.query(x, z, r, () => (hit = true));
      return hit && !posts.some((q) => Math.hypot(q[0] - x, q[1] - z) < 4);
    },
    known = new Map(),
    price = (i, j) => {
      const k = key(i, j);
      let v = known.get(k);
      if (v === undefined) {
        const x = i * CELL,
          z = j * CELL;
        v = g.border.closed(x, z) ? 0 : (PRICE[g.surf(x, z)] ?? 0);
        if (v && touches(x, z, 1.3)) v = 0;
        if (v && touches(x, z, 2.6)) v += 2.5;
        known.set(k, v);
      }
      return v;
    },
    [gi, gj] = cell(to),
    first = cell(from),
    cost = new Map([[key(...first), 0]]),
    back = new Map(),
    heap = [[0, 0, ...first]],
    push = (e) => {
      let n = heap.push(e) - 1;
      for (let up; n && heap[(up = (n - 1) >> 1)][0] > e[0]; n = up) heap[n] = heap[up];
      heap[n] = e;
    },
    pop = () => {
      const top = heap[0],
        e = heap.pop();
      if (!heap.length) return top;
      let n = 0;
      for (;;) {
        let k = 2 * n + 1;
        if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++;
        if (k >= heap.length || heap[k][0] >= e[0]) break;
        heap[n] = heap[k];
        n = k;
      }
      heap[n] = e;
      return top;
    };
  let end = null;
  while (heap.length) {
    const [, d, i, j] = pop();
    if (Math.hypot(i - gi, j - gj) < 4) {
      end = [i, j];
      break;
    }
    if (d > cost.get(key(i, j))) continue;
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      const p = price(i + a, j + b),
        k = key(i + a, j + b),
        n = d + p * Math.hypot(a, b);
      if (!p || n >= (cost.get(k) ?? Infinity)) continue;
      cost.set(k, n);
      back.set(k, [i, j]);
      push([n + Math.hypot(i + a - gi, j + b - gj), n, i + a, j + b]);
    }
  }
  if (!end) throw new Error('No way from the Hauptmarkt to the Hauptbahnhof');
  const raw = [];
  for (let q = end; q; q = back.get(key(...q))) raw.unshift([q[0] * CELL, q[1] * CELL]);
  // without the corners of the grid
  const line = raw.map((_, i) => {
    const part = raw.slice(Math.max(0, i - 2), i + 3);
    return [0, 1].map((k) => part.reduce((s, p) => s + p[k], 0) / part.length);
  });
  const sum = [0]; // metres driven up to each point
  for (let k = 1; k < line.length; k++)
    sum.push(sum[k - 1] + Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]));
  const c = g.car,
    turn = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
    aim = (i) =>
      Math.atan2(
        line[Math.min(i + 2, line.length - 1)][1] - line[i][1],
        line[Math.min(i + 2, line.length - 1)][0] - line[i][0],
      );
  let i = 0,
    still = 0,
    lifted = 0;
  g.go([...line[0], aim(0)]);
  const own = g.assist.update;
  g.assist.update = (dt) => {
    for (let k = i; k < Math.min(i + 14, line.length); k++)
      if (Math.hypot(line[k][0] - c.x, line[k][1] - c.z) < Math.hypot(line[i][0] - c.x, line[i][1] - c.z)) i = k;
    const v = c.speed,
      far = line[Math.min(line.length - 1, i + 3 + Math.round(Math.abs(v) * 0.3))],
      bend = Math.abs(turn(aim(Math.min(line.length - 1, i + 10)) - c.psi)),
      off = turn(Math.atan2(far[1] - c.z, far[0] - c.x) - c.psi),
      want = Math.max(4, 15 - bend * 9);
    still = v < 0.8 ? still + dt : 0;
    if (still > 2.5) {
      // somebody parked there: set the car down a little further on
      still = 0;
      lifted++;
      i = Math.min(line.length - 1, i + 6);
      Object.assign(c, { x: line[i][0], z: line[i][1], psi: aim(i), vx: 0, vz: 0 });
    }
    return {
      throttle: v < want ? Math.min(1, (want - v) * 0.4 + 0.15) : 0,
      brake: v > want + 1.5 ? Math.min(1, (v - want) * 0.25) : 0,
      steer: Math.max(-1, Math.min(1, off * 2.4)),
      handbrake: 0,
      boost: 0,
      analog: true,
    };
  };
  Object.assign(g.touch, { on: true, easy: true });
  return {
    length: Math.round(sum.at(-1)),
    left: () => Math.round(sum.at(-1) - sum[i]),
    lifted: () => lifted,
    done: () => (g.assist.update = own),
  };
}
