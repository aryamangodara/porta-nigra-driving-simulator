// The Römerbrücke, Germany's oldest bridge (piers from the 2nd century, arches from 1717, walkways from 1931), and the
// road bridge over the railway at the Westbahnhof. The height map holds the road on top; everything below is built here.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundMat, KERB } from './city.js';
import { DECKS, LEVEL, PIERS, SHRINE, UNDER, deckFrame } from './places.js';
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
  const me = new THREE.Mesh(s.build(THREE), mat);
  me.receiveShadow = true;
  return me;
}
/** Handrails and thin uprights along both edges. */
function railings(d, len, top, z0, gap) {
  const s = new Soup(),
    q0 = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    beam = (a, b, z, y0, y1, w) => {
      const [ya, yb] = [top(a) + KERB, top(b) + KERB];
      for (const e of [w, -w])
        s.quad(
          [a, ya + y0, z + e],
          [b, yb + y0, z + e],
          [b, yb + y1, z + e],
          [a, ya + y1, z + e],
          q0,
          WHITE,
          [0, 0],
          [0, 0, Math.sign(e)],
        );
      s.quad([a, ya + y1, z + w], [b, yb + y1, z + w], [b, yb + y1, z - w], [a, ya + y1, z - w], q0, WHITE);
    },
    post = (a, z, y0, y1, w) => {
      const y = top(a) + KERB,
        c = [
          [a - w, z - w],
          [a + w, z - w],
          [a + w, z + w],
          [a - w, z + w],
        ];
      for (let i = 0; i < 4; i++) {
        const [p, q] = [c[i], c[(i + 1) % 4]];
        s.quad([q[0], y + y0, q[1]], [p[0], y + y0, p[1]], [p[0], y + y1, p[1]], [q[0], y + y1, q[1]], q0, WHITE);
      }
    };
  for (const z of [-z0, z0]) {
    for (let a = 0; a < len; a += 4) {
      const b = Math.min(len, a + 4);
      beam(a, b, z, 1.06, 1.12, 0.035);
      beam(a, b, z, 0.12, 0.16, 0.02);
      beam(a, b, z, 0.94, 0.97, 0.016);
    }
    for (let a = 0.1; a < len; a += 2) post(a, z, -0.05, 1.06, 0.032);
    for (let a = 0.1; a < len; a += gap) post(a, z, 0.16, 0.94, 0.009);
  }
  return s.build(THREE);
}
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
    PT = LEVEL + 4.5, // flat top of the piers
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
      foot = LEVEL + 3.4,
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
        [p + HW + 0.25, -MW - 1.2],
        [p + 0.7, -MW - 6.6],
        [p - 0.7, -MW - 6.6],
        [p - HW - 0.25, -MW - 1.2],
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
    // the tall pillar with the niche of the bridge saint
    prism(
      pier,
      [
        [p + 1.25, -MW - 3.4],
        [p - 1.25, -MW - 3.4],
        [p - 1.25, -MW - 1.55],
        [p + 1.25, -MW - 1.55],
      ],
      PT,
      top(p) + 0.9,
      SC,
    );
  }
  const redMat = std({ ...T.redstone, vertexColors: true, roughness: 1 }),
    darkMat = std({ ...T.basalt, vertexColors: true, roughness: 1 }),
    concrete = std({ ...T.slab, vertexColors: true, color: 0xc9c3b6, roughness: 1 });
  add(red.build(THREE), redMat);
  add(ring.build(THREE), std({ ...T.redstone, vertexColors: true, color: 0xf2d9cd, roughness: 1 }), false);
  add(pier.build(THREE), darkMat);
  // ---- walkways of 1931 on brackets
  const edge = new Soup();
  for (let s = -1; s < L + 1; s += 2) {
    const e = Math.min(L + 1, s + 2),
      [ya, yb] = [top(s) + KERB, top(e) + KERB],
      w = d.w / 2;
    for (const z of [1, -1]) {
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
  add(slab.build(THREE), std({ ...T.slab, color: 0x8b8a72, roughness: 1 }));
  const brackets = [];
  for (let s = 1; s < L; s += 2.4)
    for (const z of [1, -1]) brackets.push(box(0.3, 0.42, 1.1, s, top(s) - 0.72, z * (MW + 0.5)));
  add(mergeGeometries(brackets), concrete);
  const steel = std({ color: 0x9aa3a6, roughness: 0.45, metalness: 0.55, side: THREE.DoubleSide });
  add(railings(d, L, top, d.w / 2 - 0.14, LOW ? 0.4 : 0.15), steel);

  // ---- the shrine: a gabled niche with Saint Nicholas, patron of boatmen, looking at the road
  {
    const p = PIERS[SHRINE],
      y = top(p) + 0.9,
      z = -MW - 2.45,
      stone = [
        box(2.7, 0.24, 2.1, p, y + 0.12, z),
        box(0.42, 2.5, 1.5, p - 0.86, y + 1.49, z),
        box(0.42, 2.5, 1.5, p + 0.86, y + 1.49, z),
        box(1.4, 2.5, 0.35, p, y + 1.49, z - 0.58),
        box(2.5, 0.26, 1.9, p, y + 2.87, z),
      ];
    const gable = new THREE.Shape([
      new THREE.Vector2(-1.2, 0),
      new THREE.Vector2(1.2, 0),
      new THREE.Vector2(0.5, 0.75),
      new THREE.Vector2(0.28, 1.5),
      new THREE.Vector2(0, 1.75),
      new THREE.Vector2(-0.28, 1.5),
      new THREE.Vector2(-0.5, 0.75),
    ]);
    stone.push(new THREE.ExtrudeGeometry(gable, { depth: 1.3, bevelEnabled: false }).translate(p, y + 3, z - 0.65));
    stone.push(box(0.12, 0.7, 0.12, p, y + 5.05, z), box(0.42, 0.11, 0.11, p, y + 5.15, z));
    const flat = stone.map((q) => (q.index ? q.toNonIndexed() : q));
    add(mergeGeometries(flat), std({ color: 0x6b5a4e, roughness: 0.95 }));
    const saint = [
      new THREE.CylinderGeometry(0.17, 0.33, 1.2, 12).translate(p, y + 0.95, z + 0.05),
      new THREE.SphereGeometry(0.15, 12, 10).translate(p, y + 1.72, z + 0.05),
      new THREE.ConeGeometry(0.15, 0.42, 10).translate(p, y + 2.02, z + 0.05),
      new THREE.CylinderGeometry(0.02, 0.02, 1.75, 6).translate(p + 0.34, y + 1.15, z + 0.2),
      new THREE.TorusGeometry(0.1, 0.02, 6, 12).translate(p + 0.34, y + 2.05, z + 0.2),
      box(0.5, 0.14, 0.2, p + 0.12, y + 1.4, z + 0.14),
    ].map((q) => q.toNonIndexed());
    add(mergeGeometries(saint), std({ color: 0xbfb4a2, roughness: 0.85 }));
  }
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
        for (const z of [MW + 1.6, -MW - 1.6]) {
          const y = top(q.m) - 0.05;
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
  for (const t of [d.w / 2 - 0.1, -d.w / 2 + 0.1]) colliders.push([...f.to(-1.5, t), ...f.to(L + 1.5, t)]);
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
  add(
    railings(d, L, top, W - 0.12, LOW ? 0.4 : 0.16),
    std({ color: 0x6f8590, roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide }),
  );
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
