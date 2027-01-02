// Ways through the streets: how far it is from everywhere to one place. No Three.js in here, so that it can be tested on
// its own.
import { Area } from './area.js';

/**
 * All ways a car fits through, pedestrian squares included, as edges { a, b, na, nb, L, one }; one: only from a to b. Streets that meet share a point
 * in the map data. blocked(x, z): a wall or a post stands there.
 */
export function openWays(map, blocked = () => false) {
  const area = new Area(map.bounds),
    edges = [],
    id = (p) => `${Math.round(p[0] * 10)} ${Math.round(p[1] * 10)}`;
  for (const r of map.roads)
    for (let i = 1; i < r.p.length; i++) {
      const [a, b] = [r.p[i - 1], r.p[i]],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]),
        n = Math.ceil(L / 3);
      if (L < 0.05) continue;
      let open = true;
      for (let k = 0; open && k <= n; k++) {
        const [x, z] = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
        open = area.has(x, z, 9) && !blocked(x, z);
      }
      if (!open) continue;
      // long ones in parts, so that there is always a node close by
      const parts = Math.ceil(L / 30);
      let p = a;
      for (let k = 1; k <= parts; k++) {
        const q = k === parts ? b : [a[0] + ((b[0] - a[0]) * k) / parts, a[1] + ((b[1] - a[1]) * k) / parts];
        edges.push({ a: p, b: q, na: id(p), nb: id(q), L: L / parts, one: !!r.o });
        p = q;
      }
    }
  return edges;
}

export class Routes {
  /**
   * edges: see openWays(). Every street counts in both directions, because players ignore one-way signs; signs: for those
   * who do not.
   */
  constructor(edges, signs = false) {
    const ids = new Map();
    this.at = []; // [x, z] of every node
    this.next = []; // [node, metres] pairs: from where one can get here
    const node = (id, p) => {
      if (!ids.has(id)) {
        ids.set(id, this.at.length);
        this.at.push(p);
        this.next.push([]);
      }
      return ids.get(id);
    };
    for (const e of edges) {
      const [i, j] = [node(e.na, e.a), node(e.nb, e.b)];
      if (!signs || !e.one) this.next[i].push([j, e.L]);
      this.next[j].push([i, e.L]);
    }
  }
  /** Joins nodes that are close to each other without a street between them, such as around a square. */
  bridge(gap, blocked = () => false) {
    const cells = new Map(),
      cell = (x, z) => Math.floor(x / gap) * 8192 + Math.floor(z / gap);
    this.at.forEach(([x, z], i) => {
      const c = cell(x, z);
      (cells.get(c) ?? cells.set(c, []).get(c)).push(i);
    });
    this.at.forEach(([x, z], i) => {
      for (const u of [-gap, 0, gap])
        for (const v of [-gap, 0, gap])
          for (const j of cells.get(cell(x + u, z + v)) ?? []) {
            if (j <= i) continue;
            const [p, q] = this.at[j],
              d = Math.hypot(p - x, q - z);
            if (d > gap || this.next[i].some(([k]) => k === j)) continue;
            if ([0.25, 0.5, 0.75].some((t) => blocked(x + (p - x) * t, z + (q - z) * t))) continue;
            this.next[i].push([j, d * 1.2]);
            this.next[j].push([i, d * 1.2]);
          }
    });
    return this;
  }
  /** The node next to a place. ok(i): only these. */
  nearest(x, z, ok = () => true) {
    let best = Infinity,
      at = -1;
    for (let i = 0; i < this.at.length; i++) {
      const d = (this.at[i][0] - x) ** 2 + (this.at[i][1] - z) ** 2;
      if (d < best && ok(i)) {
        best = d;
        at = i;
      }
    }
    return at;
  }
  /** Dijkstra with a heap: metres from every node to the place, Infinity where no street leads there. */
  to(x, z) {
    const far = new Float64Array(this.at.length).fill(Infinity),
      start = this.nearest(x, z);
    if (start < 0) return far;
    const heap = [[(far[start] = Math.hypot(this.at[start][0] - x, this.at[start][1] - z)), start]];
    while (heap.length) {
      const [d, i] = heap[0],
        last = heap.pop();
      if (heap.length) {
        // the last one sinks from the top
        let k = 0;
        for (;;) {
          let c = 2 * k + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[c][0] >= last[0]) break;
          heap[k] = heap[c];
          k = c;
        }
        heap[k] = last;
      }
      if (d > far[i]) continue;
      for (const [j, L] of this.next[i]) {
        if (d + L >= far[j]) continue;
        far[j] = d + L;
        let k = heap.length;
        heap.push(null);
        while (k && heap[(k - 1) >> 1][0] > far[j]) {
          heap[k] = heap[(k - 1) >> 1];
          k = (k - 1) >> 1;
        }
        heap[k] = [far[j], j];
      }
    }
    return far;
  }
  /** Metres from a place along the streets, given the result of to(); null where no way is known. */
  distance(far, x, z) {
    const i = this.nearest(x, z, (k) => far[k] < Infinity);
    return i < 0 ? null : far[i] + Math.hypot(this.at[i][0] - x, this.at[i][1] - z);
  }
}
