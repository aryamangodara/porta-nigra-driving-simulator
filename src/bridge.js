// The Römerbrücke, Germany's oldest bridge (piers from the 2nd century, arches from 1717, walkways from 1931), and the
// road bridge over the railway at the Westbahnhof. The height map holds the road on top; everything below is built here.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundMat, KERB } from './city.js';
import { buildLookout } from './lookout.js';
import { buildMonument } from './monument.js';
import { BALCONY, DECKS, LEVEL, PIERS, SHRINE, UNDER, deckFrame } from './places.js';
import { LOW } from './quality.js';
import { height, heightUnder, rigid } from './terrain.js';
import { Soup, rng } from './util.js';

const std = (o) => new THREE.MeshStandardMaterial(o),
  box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z),
  WHITE = [1, 1, 1];

/** A group whose x runs along the bridge and whose z points to its north side; heights stay true heights. */
function frameOf(scene, d) {
  const f = deckFrame(d),
    g = new THREE.Group();
  g.position.set(d.a[0], 0, d.a[1]);
  g.rotation.y = -Math.atan2(d.b[1] - d.a[1], d.b[0] - d.a[0]);
  scene.add(g);
  return { f, g, top: (s) => height(...f.to(Math.min(f.len, Math.max(0, s)), 0)) };
}
/** The ground beside and below a bridge, as far as it is dry. */
function groundBelow(k, d, f, mat, from, to) {
  const s = new Soup(),
    H = d.w / 2 + UNDER,
    n = Math.ceil((2 * H) / 1.9),
    m = Math.ceil((to - from) / 1.9),
    P = [];
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      const a = from + ((to - from) * j) / m,
        t = -H + (2 * H * i) / n;
      P.push([a, heightUnder(k, ...f.to(a, t)) + KERB, -t]);
    }
  for (let j = 0; j < m; j++)
    for (let i = 0; i < n; i++) {
      const o = j * (n + 1) + i,
        [a, b, c, e] = [P[o], P[o + 1], P[o + n + 2], P[o + n + 1]];
      if (Math.max(a[1], b[1], c[1], e[1]) < LEVEL - 0.4) continue;
      s.quad(
        e,
        c,
        b,
        a,
        [e, c, b, a].map((q) => [q[0], q[2]]),
        WHITE,
      );
    }
  // an apron along both sides: on a steep bank the ground around it does not meet the edge exactly
  for (let j = 0; j < m; j++)
    for (const i of [0, n]) {
      const [a, b] = [P[j * (n + 1) + i], P[(j + 1) * (n + 1) + i]];
      if (Math.max(a[1], b[1]) < LEVEL) continue;
      const q = [a, b, [b[0], b[1] - 1.2, b[2]], [a[0], a[1] - 1.2, a[2]]],
        uv = q.map((p) => [p[0], p[1]]);
      s.quad(...q, uv, WHITE);
      s.quad(...q.toReversed(), uv.toReversed(), WHITE);
    }
  // where the bridge begins and ends the street lies higher than this ground: a face closes the step between them
  for (const [j, out] of [
    [0, from === 0 && -0.4],
    [m, to === f.len && 0.4],
  ])
    for (let i = 0; out && i < n; i++) {
      const low = [P[j * (n + 1) + i], P[j * (n + 1) + i + 1]],
        top = low.map((p) => [p[0], Math.max(p[1], height(...f.to(p[0] + out, -p[2])) + KERB), p[2]]);
      if (top.every((p, k) => p[1] - low[k][1] < 0.05)) continue;
      const q = [low[0], low[1], top[1], top[0]],
        uv = q.map((p) => [p[2], p[1]]);
      s.quad(...q, uv, WHITE);
      s.quad(...q.toReversed(), uv.toReversed(), WHITE);
    }
  const me = new THREE.Mesh(s.build(THREE), mat);
  me.receiveShadow = true;
  return me;
}
/** Steel railing along a path [[x, z], ...]: round handrail, a second rail below it, posts and thin uprights. */
function railing(s, path, top, gap) {
  const q0 = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    run = [0];
  for (let i = 1; i < path.length; i++)
    run.push(run[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const len = run.at(-1),
    at = (d) => {
      let i = 1;
      while (i < run.length - 1 && run[i] < d) i++;
      const t = (d - run[i - 1]) / (run[i] - run[i - 1]);
      return [0, 1].map((k) => path[i - 1][k] + (path[i][k] - path[i - 1][k]) * t);
    },
    y = (x) => top(x) + KERB,
    // n-sided bar between two points of the path, w and h: half its width and height
    bar = (a, b, up, w, h, n) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        nx = -(b[1] - a[1]) / l,
        nz = (b[0] - a[0]) / l;
      for (let k = 0; k < n; k++) {
        const [e, f] = [k, k + 1].map((i) => {
            const c = ((i + (n === 4 ? 0.5 : 0)) / n) * Math.PI * 2,
              r = n === 4 ? Math.SQRT2 : 1;
            return [Math.cos(c) * w * r, Math.sin(c) * h * r];
          }),
          p = (o, [i, j]) => [o[0] + nx * i, y(o[0]) + up + j, o[1] + nz * i];
        s.quad(p(a, e), p(b, e), p(b, f), p(a, f), q0, WHITE);
      }
    },
    post = (d, y0, y1, w) => {
      const [a, z] = at(d),
        c = [
          [a - w, z - w],
          [a + w, z - w],
          [a + w, z + w],
          [a - w, z + w],
        ];
      for (let i = 0; i < 4; i++) {
        const [p, q] = [c[i], c[(i + 1) % 4]];
        s.quad(
          [q[0], y(a) + y0, q[1]],
          [p[0], y(a) + y0, p[1]],
          [p[0], y(a) + y1, p[1]],
          [q[0], y(a) + y1, q[1]],
          q0,
          WHITE,
        );
      }
    };
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    bar(a, b, 1.09, 0.04, 0.04, LOW ? 5 : 8);
    bar(a, b, 0.945, 0.022, 0.013, 4);
    bar(a, b, 0.13, 0.022, 0.016, 4);
  }
  const posts = Math.max(1, Math.round(len / 1.9)),
    bars = Math.round(len / gap);
  for (let i = 0; i <= posts; i++) post((len * i) / posts, -0.05, 1.07, 0.03);
  for (let i = 0; i < bars; i++) post((len * (i + 0.5)) / bars, 0.13, 0.94, 0.0105);
}
/** Points on a straight line along the bridge, close enough together to follow its slope. */
const straight = (from, to, z) => {
  const n = Math.ceil((to - from) / 4);
  return Array.from({ length: n + 1 }, (_, i) => [from + ((to - from) * i) / n, z]);
};
/** Solid prism: outline [[x, z], ...] seen from above, between two heights; walls and a flat top. */
function prism(s, p, y0, y1, scale, flare = 0) {
  p = [...p].reverse(); // clockwise seen from above
  let run = 0;
  const cx = p.reduce((a, q) => a + q[0], 0) / p.length,
    cz = p.reduce((a, q) => a + q[1], 0) / p.length,
    out = (q) => [q[0] + Math.sign(q[0] - cx) * flare, q[1] + Math.sign(q[1] - cz) * flare];
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      [A, B] = [out(a), out(b)],
      n = [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l];
    s.quad(
      [B[0], y0, B[1]],
      [A[0], y0, A[1]],
      [a[0], y1, a[1]],
      [b[0], y1, b[1]],
      [
        [(run + l) / scale, y0 / scale],
        [run / scale, y0 / scale],
        [run / scale, y1 / scale],
        [(run + l) / scale, y1 / scale],
      ],
      WHITE,
      [0, 0],
      n,
    );
    run += l;
  }
  for (let i = 1; i < p.length - 1; i++) {
    const t = [p[0], p[i + 1], p[i]];
    s.tri(...t.map((q) => [q[0], y1, q[1]]), [0, 1, 0], ...t.map((q) => [q[0] / scale, q[1] / scale]), WHITE);
  }
}

function buildRoman(scene, T, colliders) {
  const d = DECKS.roman,
    { f, g, top } = frameOf(scene, d),
    L = f.len,
    MW = 4.95, // half the width of the old masonry; the walkways hang over it on both sides
    HW = 3.25, // half the width of a pier
    PT = LEVEL + 6.4, // flat top of the piers
    red = new Soup(),
    ring = new Soup(),
    pier = new Soup(),
    slab = new Soup(),
    SC = 4,
    add = (geo, mat, cast = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      g.add(m);
      return m;
    };
  // ---- arches: circle segments between the piers
  const spans = [2.2, ...PIERS.flatMap((p) => [p - HW, p + HW]), L - 3.4],
    arches = [];
  for (let i = 0; i < spans.length; i += 2) {
    const [a, b] = [spans[i], spans[i + 1]],
      m = (a + b) / 2,
      half = (b - a) / 2,
      foot = LEVEL + 4,
      crown = Math.min(top(m) - 1.75, foot + half * 0.98),
      rise = crown - foot,
      R = (half * half + rise * rise) / (2 * rise);
    arches.push({ a, b, m, half, foot, R, y: (s) => crown - R + Math.sqrt(Math.max(0, R * R - (s - m) ** 2)) });
  }
  const under = (s) => arches.find((q) => s > q.a && s < q.b);
  // spandrel walls, in narrow strips between the arch and the walkway
  const cuts = new Set();
  for (let s = -1; s < L + 1; s += 0.8) cuts.add(+s.toFixed(3));
  for (const s of spans) cuts.add(+s.toFixed(3));
  const S = [...cuts].sort((a, b) => a - b);
  for (let i = 1; i < S.length; i++) {
    const [a, b] = [S[i - 1], S[i]];
    if (b - a < 1e-3) continue;
    const q = under((a + b) / 2),
      [ya, yb] = q ? [q.y(a), q.y(b)] : [LEVEL - 1.5, LEVEL - 1.5],
      [ta, tb] = [top(a) - 0.28, top(b) - 0.28];
    for (const z of [MW, -MW]) {
      const P = [
          [a, ya, z],
          [b, yb, z],
          [b, tb, z],
          [a, ta, z],
        ],
        o = z > 0 ? P : [P[1], P[0], P[3], P[2]];
      red.quad(
        ...o,
        o.map((p) => [p[0] / SC, p[1] / SC]),
        WHITE,
        [0, 0],
        [0, 0, Math.sign(z)],
      );
    }
  }
  // the vaults seen from below, and their edges of wedge-shaped stones
  for (const q of arches) {
    const phi = Math.asin(q.half / q.R),
      n = Math.max(12, Math.round((phi * 2 * q.R) / 0.62)),
      cy = q.y(q.m) - q.R,
      at = (k, r) => {
        const w = -phi + (2 * phi * k) / n;
        return [q.m + Math.sin(w) * r, cy + Math.cos(w) * r];
      };
    for (let k = 0; k < n; k++) {
      const [x0, y0] = at(k, q.R),
        [x1, y1] = at(k + 1, q.R),
        w = -phi + (2 * phi * (k + 0.5)) / n,
        u0 = (k * 0.62) / SC,
        u1 = ((k + 1) * 0.62) / SC;
      red.quad(
        [x0, y0, -MW],
        [x1, y1, -MW],
        [x1, y1, MW],
        [x0, y0, MW],
        [
          [0, u0],
          [0, u1],
          [(2 * MW) / SC, u1],
          [(2 * MW) / SC, u0],
        ],
        [0.78, 0.7, 0.62],
        [0, 0],
        [-Math.sin(w), -Math.cos(w), 0],
      );
      for (const z of [1, -1]) {
        const w0 = -phi + (2 * phi * k) / n,
          w1 = -phi + (2 * phi * (k + 1)) / n,
          B = [
            [w0, q.R - 0.012],
            [w1, q.R - 0.012],
            [w1, q.R + 0.87],
            [w0, q.R + 0.87],
          ].map(([a, r]) => [q.m + Math.sin(a) * r, cy + Math.cos(a) * r, z * (MW + 0.05)]);
        ring.quad(
          ...(z > 0 ? B : [B[1], B[0], B[3], B[2]]),
          Array(4).fill([0.05, 0.36]),
          [0.34, 0.3, 0.27],
          [0, 0],
          [0, 0, z],
        );
        const E = 0.07,
          G = 0.028 / q.R, // open joints between the stones
          a0 = -phi + (2 * phi * k) / n + G,
          a1 = -phi + (2 * phi * (k + 1)) / n - G,
          c = (a, r) => [q.m + Math.sin(a) * r, cy + Math.cos(a) * r, z * (MW + E)],
          P = [c(a0, q.R - 0.015), c(a1, q.R - 0.015), c(a1, q.R + 0.86), c(a0, q.R + 0.86)],
          o = z > 0 ? P : [P[1], P[0], P[3], P[2]],
          tint = 0.8 + ((k * 7919) % 13) / 34;
        ring.quad(
          ...o,
          [
            [0.02, 0.32],
            [0.09, 0.32],
            [0.09, 0.4],
            [0.02, 0.4],
          ].map(([u, v]) => [u + ((k * 37) % 5) * 0.2, v + ((k * 13) % 9) * 0.1]),
          [tint, tint * 0.95, tint * 0.92],
          [0, 0],
          [0, 0, z],
        );
      }
    }
    // straight feet below the springing
    for (const [x, n0] of [
      [q.a, 1],
      [q.b, -1],
    ])
      red.quad(
        [x, LEVEL - 1.5, n0 * MW],
        [x, LEVEL - 1.5, -n0 * MW],
        [x, q.foot, -n0 * MW],
        [x, q.foot, n0 * MW],
        [
          [0, 0],
          [2.5, 0],
          [2.5, 1.2],
          [0, 1.2],
        ],
        WHITE,
        [0, 0],
        [n0, 0, 0],
      );
  }
  // ---- piers: pointed against the current in the south, blunt in the north
  for (const [i, p] of PIERS.entries()) {
    const n = 7,
      nose = [
        [p + HW + 0.25, -MW - 1.6],
        [p + 0.12, -MW - 6.4],
        [p - 0.12, -MW - 6.4],
        [p - HW - 0.25, -MW - 1.6],
      ],
      round = Array.from({ length: n }, (_, k) => {
        const a = (k / (n - 1)) * Math.PI;
        return [p - Math.cos(a) * (HW + 0.25), MW + 1.1 + Math.sin(a) ** 0.7 * 3.1];
      });
    prism(pier, [...nose, ...round], LEVEL - 2, PT, SC, 0.22);
    // coping slabs, a little overgrown
    prism(
      slab,
      [...nose, ...round].map(([x, z]) => [p + (x - p) * 1.045, z * 1.012]),
      PT,
      PT + 0.24,
      3,
    );
    if (i !== SHRINE) continue;
    // the red buttress that carries the balcony
    prism(
      red,
      [
        [p + 2.2, MW - 0.2],
        [p + 2.2, MW + 1.9],
        [p + 1.5, MW + 2.5],
        [p - 1.5, MW + 2.5],
        [p - 2.2, MW + 1.9],
        [p - 2.2, MW - 0.2],
      ].reverse(),
      PT,
      top(p) - 0.25,
      SC,
    );
  }
  const redMat = std({ ...T.redstone, vertexColors: true, roughness: 1 }),
    darkMat = std({ ...T.basalt, vertexColors: true, roughness: 1 }),
    // both sides cast shadows: seen from a low sun the slab alone is thinner than a pixel of the shadow map
    concrete = std({
      normalMap: T.asphalt.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      vertexColors: true,
      color: 0x8f8a7f,
      roughness: 0.95,
      shadowSide: THREE.DoubleSide,
    });
  add(red.build(THREE), redMat);
  add(ring.build(THREE), std({ ...T.redstone, vertexColors: true, color: 0xf2d9cd, roughness: 1 }), false);
  add(pier.build(THREE), darkMat);
  // ---- walkways of 1931, cantilevered over the old walls
  const edge = new Soup(),
    rests = [BALCONY.half, 2.83].flatMap((k) => [PIERS[SHRINE] - k, PIERS[SHRINE] + k]),
    joints = [...Array.from({ length: Math.ceil(L / 2) + 1 }, (_, i) => i * 2 - 1), ...rests, L + 1].sort(
      (a, b) => a - b,
    );
  for (let i = 1; i < joints.length; i++) {
    const [s, e] = [joints[i - 1], joints[i]],
      off = Math.abs((s + e) / 2 - PIERS[SHRINE]),
      [ya, yb] = [top(s) + KERB, top(e) + KERB],
      w = d.w / 2;
    for (const z of [1, -1]) {
      if (off < (z > 0 ? BALCONY.half : 2.83)) continue; // balcony and monument
      const strip = (za, ha, zb, hb, n) => {
        const P = [
            [s, ya + ha, z * za],
            [e, yb + ha, z * za],
            [e, yb + hb, z * zb],
            [s, ya + hb, z * zb],
          ],
          o = z > 0 ? P : [P[1], P[0], P[3], P[2]];
        edge.quad(
          ...o,
          o.map((p) => [p[0] / 3.4, (p[1] + p[2]) / 3.4]),
          WHITE,
          [0, 0],
          [0, n[0], n[1] * z],
        );
      };
      strip(w + 0.04, -0.42, w + 0.04, 0.03, [0, 1]);
      strip(MW, -0.72, w + 0.04, -0.42, [-0.95, 0.3]);
      strip(w + 0.04, 0.03, w - 0.22, 0.03, [1, 0]);
    }
  }
  add(edge.build(THREE), concrete);
  add(slab.build(THREE), std({ ...T.slab, color: 0x7f8662, roughness: 1 })); // overgrown with moss
  const steel = std({ color: 0x8f9896, roughness: 0.5, metalness: 0.45, side: THREE.DoubleSide }),
    rails = new Soup(),
    mid = PIERS[SHRINE],
    edgeZ = d.w / 2,
    gap = LOW ? 0.4 : 0.135,
    y = top(mid) + KERB,
    inset = 0.14, // the railings stand a little inside the edge
    monument = buildMonument(T, { p: mid, y, foot: PT, edge: edgeZ, wall: MW }),
    lookout = buildLookout({ inset, p: mid, y, top, edge: edgeZ, concrete: std({ color: 0x8f8a7f, roughness: 0.95 }) }),
    round = lookout.rail;
  railing(rails, straight(0, monument.from, -edgeZ + inset), top, gap);
  railing(rails, straight(monument.to, L, -edgeZ + inset), top, gap);
  railing(
    rails,
    [
      ...straight(0, mid - BALCONY.half - 0.1, edgeZ - inset),
      ...round,
      ...straight(mid + BALCONY.half + 0.1, L, edgeZ - inset),
    ],
    top,
    gap,
  );
  add(rails.build(THREE), steel);
  g.add(...monument.meshes, ...lookout.meshes);
  // ---- signs for the boats at the arches they use
  {
    const boards = new Soup(),
      YEL = [0.95, 0.68, 0.03],
      RED = [0.72, 0.05, 0.05],
      WHT = [0.9, 0.9, 0.88],
      dia = (x, y, z, c, c2) => {
        const r = 0.62,
          n = [0, 0, Math.sign(z)],
          P = [
            [x, y - r, z],
            [x + r * Math.sign(z), y, z],
            [x, y + r, z],
            [x - r * Math.sign(z), y, z],
          ],
          t = [0, 0];
        boards.tri(P[0], P[1], P[3], n, t, t, t, c);
        boards.tri(P[1], P[2], P[3], n, t, t, t, c2);
      };
    for (const [i, q] of arches.entries())
      if (i > 1 && i < 7)
        for (const z of [d.w / 2 + 0.12, -d.w / 2 - 0.12]) {
          const y = top(q.m) - 0.5;
          if (i === 4) {
            dia(q.m - 0.8, y, z, YEL, YEL);
            dia(q.m + 0.8, y, z, YEL, YEL);
          } else dia(q.m, y, z, i % 2 ? WHT : RED, RED);
        }
    add(boards.build(THREE), std({ vertexColors: true, roughness: 0.4, side: THREE.DoubleSide }), false);
  }
  // ---- river bank below the first and the last arch
  const meadow = groundMat(T.grass, 5, { vertexColors: true });
  g.add(groundBelow(0, d, f, meadow, 0, 40), groundBelow(0, d, f, meadow, L - 32, L));
  rigid(g);
  // outlines for the cars; on the bridge's own axes north is +z, in the frame of the map it is the negative side
  const wall = (path) => {
    for (let i = 1; i < path.length; i++)
      colliders.push([...f.to(path[i - 1][0], -path[i - 1][1]), ...f.to(path[i][0], -path[i][1])]);
  };
  wall([[-1.5, -edgeZ + 0.1], ...monument.outline, [L + 1.5, -edgeZ + 0.1]]);
  wall([[-1.5, edgeZ - 0.1], ...round, [L + 1.5, edgeZ - 0.1]]);
  wall(lookout.block);
  return g;
}

function buildFlyover(scene, T, colliders) {
  const d = DECKS.flyover,
    { f, g, top } = frameOf(scene, d),
    L = f.len,
    W = d.w / 2,
    beams = [],
    add = (geo, mat) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    };
  const s = new Soup(),
    q = [
      [0, 0],
      [3, 0],
      [3, 0.4],
      [0, 0.4],
    ];
  for (let a = -0.5; a < L; a += 2) {
    const b = Math.min(L + 0.5, a + 2),
      [ya, yb] = [top(a) + KERB, top(b) + KERB];
    for (const z of [1, -1]) {
      const P = [
        [a, ya - 1.5, z * (W + 0.05)],
        [b, yb - 1.5, z * (W + 0.05)],
        [b, yb + 0.06, z * (W + 0.05)],
        [a, ya + 0.06, z * (W + 0.05)],
      ];
      s.quad(...(z > 0 ? P : [P[1], P[0], P[3], P[2]]), q, WHITE);
    }
    s.quad([a, ya - 0.6, W], [a, ya - 0.6, -W], [b, yb - 0.6, -W], [b, yb - 0.6, W], q, [0.6, 0.6, 0.6]);
  }
  const concrete = std({ ...T.slab, vertexColors: true, color: 0xb9b4a9, roughness: 1, side: THREE.DoubleSide });
  add(s.build(THREE), concrete);
  for (let z = -W + 1; z < W; z += 1.9) beams.push(box(L, 0.95, 0.5, L / 2, (top(0) + top(L)) / 2 - 0.95, z));
  // walls at both ends, and pillars between the tracks and the street
  const low = Math.min(heightUnder(1, ...f.to(4, 0)), heightUnder(1, ...f.to(L - 4, 0))) - 1;
  for (const a of [0.2, L - 0.2])
    beams.push(box(1, top(a) - low - 0.5, 2 * W + 2 * UNDER - 1, a, (top(a) + low - 0.5) / 2, 0));
  for (const z of [-5.6, 0, 5.6])
    beams.push(new THREE.CylinderGeometry(0.45, 0.45, 6, 18).translate(L * 0.52, low + 2.6, z));
  add(mergeGeometries(beams), std({ color: 0xa09b90, roughness: 0.95 }));
  const rails = new Soup();
  for (const z of [W - 0.12, 0.12 - W]) railing(rails, straight(0, L, z), top, LOW ? 0.4 : 0.16);
  add(rails.build(THREE), std({ color: 0x6f8590, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide }));
  g.add(groundBelow(1, d, f, groundMat(T.yard, 1.7, { color: 0x8d7f72, vertexColors: true }), 0, L));
  rigid(g);
  for (const t of [W - 0.1, -W + 0.1]) colliders.push([...f.to(-1.5, t), ...f.to(L + 1.5, t)]);
  return g;
}

/** Bushes and stones at the feet of the piers. */
export function buildBridges(scene, T, cards) {
  const colliders = [],
    roman = buildRoman(scene, T, colliders),
    flyover = buildFlyover(scene, T, colliders),
    f = deckFrame(DECKS.roman),
    r = rng(12),
    rocks = [],
    green = [];
  for (const p of PIERS)
    for (let i = 0; i < 9; i++) {
      const [x, z] = f.to(p + (r() - 0.5) * 9, 12.3 + r() * 1.6);
      rocks.push([x, LEVEL - 0.12 + r() * 0.1, z, 0.2 + r() * 0.42]);
    }
  for (const [s, n] of [
    [4, 9],
    [192, 12],
  ])
    for (const side of [1, -1])
      for (let i = 0; i < n; i++) {
        const [x, z] = f.to(s + (r() - 0.5) * 16, side * (8.8 + r() * 4));
        const y = heightUnder(0, x, z);
        if (y > LEVEL + 0.3) green.push([x, y - 0.1, z, 0.2 + r() * 0.24]);
      }
  const o = new THREE.Object3D(),
    copies = (geo, mat, list) => {
      const m = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(([x, y, z, k], i) => {
        o.position.set(x, y, z);
        o.rotation.set(0, r() * 6, 0);
        o.scale.set(k, k * (0.6 + r() * 0.5), k);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      m.computeBoundingSphere();
      m.receiveShadow = true;
      scene.add(m);
      return rigid(m);
    };
  const extra = [
    copies(new THREE.IcosahedronGeometry(1, 0), std({ color: 0x4a4640, roughness: 0.95, flatShading: true }), rocks),
    copies(
      cards.geo,
      Object.assign(cards.mat.clone(), {
        onBeforeCompile: cards.mat.onBeforeCompile,
        customProgramCacheKey: () => 'bush',
      }),
      green,
    ),
  ];
  return { colliders, roman, flyover, extra };
}
