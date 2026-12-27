// The monument on the fifth pier of the Römerbrücke: two pillars, between them a crucifix above a
// balustrade, facing the river, and below it, in a niche towards the river, Saint Nicholas, patron of the boatmen.
// Modelled after photographs. x runs along the bridge, -z points up the river.
import * as THREE from 'three';
import { Parts } from './parts.js';
import { LOW } from './quality.js';
import { rng } from './util.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z),
  N = LOW ? 10 : 18,
  JOINT = '#7f7261',
  DARK = ['#3a312b', '#423831', '#4b4037', '#362e28', '#53473d', '#3d342e'],
  RED = ['#7a463b', '#855247', '#8d5e52', '#6f3f36', '#936a5e'],
  CREAM = '#d6ccb2';

/** Skin over oval rings [height, x, z, half width, half depth, depth of the folds], smooth from ring to ring. */
export function loft(rings, folds = 9, from = 0, to = Math.PI * 2, seg = LOW ? 22 : 44) {
  const pos = [],
    idx = [],
    steps = (rings.length - 1) * (LOW ? 2 : 4),
    at = (t, k) => {
      // Catmull-Rom through the rings
      const u = t * (rings.length - 1),
        i = Math.min(rings.length - 2, Math.floor(u)),
        f = u - i,
        [a, b, c, d] = [i - 1, i, i + 1, i + 2].map((q) => rings[Math.max(0, Math.min(rings.length - 1, q))][k] ?? 0);
      return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f);
    };
  for (let j = 0; j <= steps; j++) {
    const [y, x, z, w, d, amp] = [0, 1, 2, 3, 4, 5].map((k) => at(j / steps, k));
    for (let i = 0; i <= seg; i++) {
      const a = from + ((to - from) * i) / seg,
        r = 1 + amp * (Math.sin(a * folds + y * 2.1) * 0.7 + Math.sin(a * (folds * 2 - 1) - y * 3.7) * 0.4);
      pos.push(x + Math.cos(a) * w * r, y, z + Math.sin(a) * d * r);
      if (i < seg && j < steps) {
        const o = j * (seg + 1) + i;
        idx.push(o, o + seg + 1, o + 1, o + 1, o + seg + 1, o + seg + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const limb = (P, pts, r, c) => {
  for (let i = 1; i < pts.length; i++) {
    P.rod(pts[i - 1], pts[i], r[i - 1], c, r[i], N);
    P.ball(r[i], ...pts[i], c, N);
  }
};
const tube = (P, pts, r, c, n = N * 2) =>
  P.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V3(...p))), n, r, 8), c);

/** Christ on the cross, feet at the origin, facing +z; the arms reach out to 0.62 m on both sides. */
function corpus() {
  const P = new Parts(true),
    C = '#4b4038',
    PALE = '#85786a';
  P.add(
    loft(
      [
        [0.6, 0.02, 0.1, 0.135, 0.1],
        [0.72, 0.02, 0.1, 0.15, 0.105],
        [0.86, 0, 0.1, 0.118, 0.082],
        [1.0, -0.01, 0.115, 0.15, 0.108],
        [1.13, 0, 0.115, 0.172, 0.11],
        [1.23, 0, 0.1, 0.165, 0.08],
        [1.29, 0, 0.1, 0.07, 0.06],
        [1.34, -0.01, 0.115, 0.05, 0.05],
      ],
      5,
    ),
    C,
  );
  // ribs
  for (let i = 0; i < 4; i++)
    for (const k of [-1, 1])
      tube(
        P,
        [
          [k * 0.02, 0.97 + i * 0.05, 0.222],
          [k * 0.09, 0.955 + i * 0.052, 0.2],
          [k * 0.142, 0.985 + i * 0.05, 0.13],
        ],
        0.009,
        C,
        6,
      );
  P.add(new THREE.SphereGeometry(0.1, N, N).scale(1, 0.75, 0.55).translate(0, 0.87, 0.14), C);
  // loincloth with its knot
  P.add(
    loft(
      [
        [0.5, 0.03, 0.115, 0.165, 0.125, 0.12],
        [0.6, 0.02, 0.105, 0.172, 0.13, 0.08],
        [0.73, 0.02, 0.1, 0.165, 0.12, 0.05],
        [0.77, 0.02, 0.1, 0.13, 0.09, 0],
      ],
      8,
    ),
    '#7a6d5f',
  );
  P.ball(0.06, -0.16, 0.7, 0.15, '#7a6d5f', N);
  tube(
    P,
    [
      [-0.16, 0.7, 0.15],
      [-0.24, 0.6, 0.17],
      [-0.2, 0.44, 0.14],
    ],
    0.035,
    '#7a6d5f',
  );
  // legs side by side, knees bent
  for (const k of [-1, 1])
    limb(
      P,
      [
        [k * 0.075 + 0.02, 0.62, 0.1],
        [k * 0.06 + 0.05, 0.34, 0.2],
        [k * 0.028 + 0.01, 0.07, 0.1],
        [k * 0.03, -0.03, 0.17],
      ],
      [0.082, 0.062, 0.04, 0.03],
      k > 0 ? C : '#54483d',
    );
  // arms, hands
  for (const k of [-1, 1]) {
    const c = k < 0 ? PALE : C;
    limb(
      P,
      [
        [k * 0.15, 1.2, 0.09],
        [k * 0.36, 1.27, 0.09],
        [k * 0.6, 1.36, 0.05],
      ],
      [0.055, 0.042, 0.032],
      c,
    );
    P.add(new THREE.SphereGeometry(0.045, 10, 8).scale(1.3, 1, 0.6).translate(k * 0.65, 1.375, 0.05), c);
  }
  // the head has sunk to the right shoulder
  P.add(new THREE.SphereGeometry(0.088, N, N).scale(0.88, 1.18, 0.98).rotateZ(0.32).translate(-0.045, 1.43, 0.16), C);
  P.add(
    new THREE.SphereGeometry(0.1, N, N).scale(0.95, 1.15, 0.9).rotateZ(0.32).translate(-0.04, 1.455, 0.125),
    '#3c332c',
  );
  P.add(new THREE.ConeGeometry(0.05, 0.13, N).rotateX(Math.PI).rotateZ(0.3).translate(-0.02, 1.34, 0.2), '#3c332c');
  P.add(new THREE.ConeGeometry(0.014, 0.05, 6).translate(-0.047, 1.425, 0.25), C);
  P.add(
    new THREE.TorusGeometry(0.093, 0.02, 7, N * 2).rotateX(1.45).rotateZ(0.32).translate(-0.055, 1.49, 0.14),
    '#5e5042',
  );
  return P;
}

/** Saint Nicholas as a bishop, 2.45 m from the feet to the tip of the mitre, facing +z. */
function nicholas() {
  const P = new Parts(true),
    S = CREAM,
    T = '#c9bea2',
    G = '#b3a88f';
  // the long alb, over it the tunic down to the knees, over both the open cope
  P.add(
    loft(
      [
        [0, 0, 0.02, 0.42, 0.34, 0.09],
        [0.16, 0, 0.02, 0.375, 0.31, 0.1],
        [0.5, 0.01, 0.02, 0.345, 0.28, 0.09],
        [0.8, 0.01, 0.02, 0.31, 0.25, 0.05],
      ],
      11,
    ),
    S,
  );
  P.add(
    loft(
      [
        [0.6, 0.01, 0.03, 0.4, 0.335, 0.07],
        [0.66, 0.01, 0.03, 0.392, 0.33, 0.065],
        [0.95, 0.02, 0.05, 0.352, 0.305, 0.05],
        [1.2, 0.02, 0.05, 0.33, 0.29, 0.035],
        [1.45, 0, 0.03, 0.335, 0.265, 0.025],
        [1.63, 0, 0.01, 0.31, 0.215, 0.015],
        [1.75, 0, 0.01, 0.2, 0.155, 0],
        [1.84, 0, 0.02, 0.105, 0.1, 0],
      ],
      8,
    ),
    S,
  );
  P.add(
    new THREE.TorusGeometry(0.366, 0.018, 6, N * 2)
      .rotateX(Math.PI / 2)
      .scale(1.07, 1, 0.9)
      .translate(0.01, 0.63, 0.03),
    T,
  );
  const cope = [
    [0.3, -0.02, -0.03, 0.47, 0.37, 0.07],
    [0.7, -0.01, -0.02, 0.45, 0.36, 0.06],
    [1.15, 0, 0, 0.42, 0.33, 0.045],
    [1.5, 0, 0, 0.4, 0.29, 0.03],
    [1.68, 0, 0, 0.31, 0.225, 0.01],
    [1.8, 0, 0.01, 0.16, 0.14, 0],
  ];
  P.add(loft(cope, 10, Math.PI / 2 + 0.62, Math.PI * 2.5 - 0.62), S);
  // its broad embroidered edges fall over the chest and meet under the beard
  for (const k of [-1, 1])
    tube(
      P,
      [
        [k * 0.1, 1.72, 0.17],
        [k * 0.19, 1.45, 0.265],
        [k * 0.25, 1.15, 0.29],
        [k * 0.27, 0.7, 0.3],
        [k * 0.28, 0.32, 0.31],
      ],
      0.036,
      T,
    );
  P.add(new THREE.SphereGeometry(0.05, N, N).scale(1, 1.2, 0.5).translate(0, 1.6, 0.235), T);
  // deep folds drawn up from the right hip to the left arm
  for (let i = 0; i < 4; i++)
    tube(
      P,
      [
        [-0.3, 1.05 - i * 0.05, 0.16],
        [-0.12, 0.9 - i * 0.075, 0.335],
        [0.14, 0.94 - i * 0.075, 0.35],
        [0.34, 1.22 - i * 0.07, 0.2],
      ],
      0.03,
      i % 2 ? T : S,
    );
  // right arm raised in blessing, wide sleeve
  limb(
    P,
    [
      [-0.29, 1.58, 0.02],
      [-0.43, 1.2, 0.12],
    ],
    [0.1, 0.105],
    S,
  );
  P.add(
    new THREE.CylinderGeometry(0.075, 0.165, 0.34, N, 2).rotateX(0.95).rotateY(0.5).translate(-0.335, 1.24, 0.27),
    S,
  );
  limb(
    P,
    [
      [-0.35, 1.25, 0.26],
      [-0.2, 1.4, 0.39],
    ],
    [0.06, 0.046],
    S,
  );
  for (let i = 0; i < 4; i++)
    P.rod([-0.2 + i * 0.022, 1.42, 0.4], [-0.19 + i * 0.026, i < 2 ? 1.56 : 1.46, i < 2 ? 0.41 : 0.45], 0.014, S);
  // left arm stretched out to the crozier
  limb(
    P,
    [
      [0.29, 1.58, 0.02],
      [0.46, 1.3, 0.14],
    ],
    [0.1, 0.1],
    S,
  );
  P.add(new THREE.CylinderGeometry(0.08, 0.17, 0.32, N, 2).rotateZ(0.5).rotateX(0.75).translate(0.485, 1.27, 0.28), S);
  limb(
    P,
    [
      [0.47, 1.31, 0.24],
      [0.56, 1.4, 0.42],
    ],
    [0.06, 0.05],
    S,
  );
  P.ball(0.062, 0.57, 1.41, 0.43, S, N);
  for (const k of [-1, 1])
    P.add(new THREE.SphereGeometry(0.09, N, 8).scale(0.8, 0.5, 1.6).translate(k * 0.15, 0.04, 0.34), G);
  // head: long beard, hair at the temples, mitre with its two points
  P.add(new THREE.SphereGeometry(0.128, N, N).scale(0.88, 1.15, 1).translate(0, 1.97, 0.05), S);
  P.add(
    loft(
      [
        [1.6, 0, 0.15, 0.02, 0.02, 0.1],
        [1.7, 0, 0.15, 0.075, 0.06, 0.12],
        [1.82, 0, 0.13, 0.108, 0.085, 0.09],
        [1.93, 0, 0.1, 0.112, 0.08, 0.05],
      ],
      7,
    ),
    S,
  );
  for (const k of [-1, 1]) {
    P.add(new THREE.SphereGeometry(0.06, N, N).scale(0.7, 1.9, 1.2).translate(k * 0.115, 1.94, 0.0), T);
    P.add(new THREE.SphereGeometry(0.02, 8, 6).scale(1.5, 0.6, 0.7).translate(k * 0.045, 1.995, 0.162), G);
    P.add(new THREE.SphereGeometry(0.03, 8, 6).scale(1.6, 0.42, 0.7).translate(k * 0.047, 2.022, 0.163), S);
  }
  P.add(new THREE.ConeGeometry(0.024, 0.085, 7).translate(0, 1.972, 0.185), S);
  P.add(
    loft(
      [
        [2.04, 0, 0.04, 0.135, 0.145],
        [2.12, 0, 0.035, 0.148, 0.142],
        [2.24, 0, 0.03, 0.15, 0.115],
        [2.36, 0, 0.03, 0.095, 0.08],
        [2.45, 0, 0.03, 0.012, 0.045],
      ],
      6,
    ),
    S,
  );
  P.add(
    new THREE.TorusGeometry(0.143, 0.017, 6, N * 2)
      .rotateX(Math.PI / 2)
      .scale(1, 1, 1.03)
      .translate(0, 2.06, 0.04),
    T,
  );
  P.box(0.035, 0.3, 0.02, 0, 2.21, 0.158, T);
  // crozier of white metal
  const W = '#eceeea',
    top = V3(0.66, 1.93, 0.4);
  P.rod([0.24, 0.02, 0.44], [top.x, top.y, top.z], 0.021, W);
  tube(
    P,
    Array.from({ length: 15 }, (_, i) => {
      const a = Math.PI - (i / 14) * 5.6,
        r = 0.135 - i * 0.0058;
      return [top.x + 0.135 + Math.cos(a) * r, top.y + 0.02 + Math.sin(a) * r, top.z];
    }),
    0.019,
    W,
    40,
  );
  P.ball(0.034, top.x, top.y - 0.02, top.z, W, 10);
  return P;
}

/**
 * p: middle of the pier along the bridge, y: height of the walkway, foot: flat top of the pier, edge: half the width of
 * the bridge, wall: half the width of the old masonry. Returns meshes and the outline cars run into.
 */
export function buildMonument(T, { p, y, foot, edge, wall }) {
  const S = new Parts(true),
    R = new Parts(true),
    r = rng(77),
    pick = (l) => l[Math.floor(r() * l.length)],
    zc = -edge - 0.05, // the pillars stand in the line of the railing
    fine = LOW ? 1 : 3,
    stone = (w, h, d, x, yy, z, c) =>
      S.add(new THREE.BoxGeometry(w, h, d, fine, fine, fine).translate(x, yy, z), c ?? pick(DARK)),
    inner = 1.48; // half the distance between the pillars
  for (const k of [-1, 1]) {
    const x = p + k * (inner + 0.675),
      low = y - 2.3;
    // broad base of coursed ashlar
    const bw = 1.82,
      bx = p + k * (inner + 0.56),
      rows = Math.round((low - foot) / 0.47),
      bh = (low - foot) / rows;
    stone(bw - 0.03, low - foot, 1.62, bx, (low + foot) / 2, zc - 0.05, JOINT);
    for (let i = 0; i < rows; i++) {
      const cut = (0.36 + r() * 0.3) * bw * (i % 2 ? 1 : -1),
        a = (cut > 0 ? cut : bw + cut) - 0.012,
        b = bw - a - 0.024;
      stone(a, bh - 0.024, 1.66, bx - bw / 2 + a / 2, foot + (i + 0.5) * bh, zc - 0.05);
      stone(b, bh - 0.024, 1.66, bx + bw / 2 - b / 2, foot + (i + 0.5) * bh, zc - 0.05);
    }
    stone(1.94, 0.12, 1.76, bx, low + 0.05, zc - 0.05);
    stone(1.5, 0.28, 1.5, x, low + 0.25, zc);
    stone(1.42, 0.08, 1.42, x, low + 0.42, zc);
    // shaft
    const y0 = low + 0.46,
      y1 = y + 2.72,
      n = 9,
      h = (y1 - y0) / n;
    stone(1.325, y1 - y0, 1.325, x, (y0 + y1) / 2, zc, JOINT);
    for (let i = 0; i < n; i++) stone(1.35, h - 0.018, 1.35, x, y0 + (i + 0.5) * h, zc);
    // cornice, sweeping cap, ball and a little flag of green copper
    for (const [w, a, b] of [
      [1.44, 0, 0.06],
      [1.37, 0.06, 0.22],
      [1.46, 0.22, 0.27],
      [1.58, 0.27, 0.32],
      [1.68, 0.32, 0.37],
      [1.36, 0.37, 0.52],
    ])
      stone(w, b - a, w, x, y1 + (a + b) / 2, zc, w === 1.37 ? DARK[1] : DARK[3]);
    const cap = [
      [0.68, 0],
      [0.5, 0.08],
      [0.36, 0.19],
      [0.27, 0.32],
      [0.235, 0.44],
    ];
    for (let i = 1; i < cap.length; i++) {
      const [[a, h0], [b, h1]] = [cap[i - 1], cap[i]];
      S.add(
        new THREE.CylinderGeometry(b * Math.SQRT2, a * Math.SQRT2, h1 - h0, 4, 1, i < cap.length - 1)
          .toNonIndexed()
          .rotateY(Math.PI / 4)
          .translate(x, y1 + 0.52 + (h0 + h1) / 2, zc),
        DARK[3],
      );
    }
    stone(0.54, 0.05, 0.54, x, y1 + 0.98, zc, DARK[3]);
    S.add(new THREE.SphereGeometry(0.215, N * 2, N).scale(1, 1.12, 1).translate(x, y1 + 1.23, zc), '#6b4a3a');
    const copper = '#79b3a0',
      top = y1 + 1.46,
      a = k * 0.35 + 0.5;
    S.rod([x, top - 0.03, zc], [x, top + 0.86, zc], 0.014, copper);
    S.box(0.2, 0.014, 0.014, x, top + 0.72, zc, copper);
    for (const [u, v, w, h2] of [
      [0.17, 0.38, 0.3, 0.05],
      [0.17, 0.62, 0.3, 0.05],
      [0.045, 0.5, 0.05, 0.28],
      [0.3, 0.5, 0.04, 0.28],
      [0.17, 0.5, 0.12, 0.12],
    ])
      S.box(w, h2, 0.012, x + Math.cos(a) * u, top + v, zc - Math.sin(a) * u, copper, a);
  }
  // ---- between the pillars: red wall with the niche, dark parapet, balustrade
  const front = zc - 0.42,
    back = front + 0.98,
    head = y - 0.55, // below the string course
    rad = 1.1,
    spring = head - 0.42 - rad;
  const wallShape = new THREE.Shape(
    [
      [-inner, foot],
      [-rad, foot],
      ...Array.from({ length: N * 2 + 1 }, (_, i) => {
        const a = Math.PI - (i / (N * 2)) * Math.PI;
        return [Math.cos(a) * rad, spring + Math.sin(a) * rad];
      }),
      [rad, foot],
      [inner, foot],
      [inner, head],
      [-inner, head],
    ].map((q) => new THREE.Vector2(...q)),
  );
  R.add(
    new THREE.ExtrudeGeometry(wallShape, { depth: back - front, bevelEnabled: false }).translate(p, 0, front),
    '#ffffff',
  );
  R.box(5.6, y - 0.75 - foot, -wall - back + 0.1, p, (y - 0.75 + foot) / 2, (back - wall + 0.1) / 2, '#ffffff');
  // wedge stones over the niche, a little paler
  const wedges = 11;
  for (let i = 0; i < wedges; i++) {
    const [a0, a1] = [i, i + 1].map((q) => Math.PI - (q / wedges) * Math.PI),
      g = 0.011,
      key = i === (wedges - 1) / 2 ? 0.05 : 0,
      // the stones run out to a square frame
      far = (a) =>
        Math.min(
          (inner - 0.02) / Math.max(1e-3, Math.abs(Math.cos(a))),
          (head - spring - 0.02) / Math.max(1e-3, Math.sin(a)),
          1.72,
        ),
      q = [
        [rad - key, a0 - g],
        [far(a0 - g), a0 - g],
        [far((a0 + a1) / 2), (a0 + a1) / 2],
        [far(a1 + g), a1 + g],
        [rad - key, a1 + g],
        [rad - key, (a0 + a1) / 2],
      ].map(([d, a]) => new THREE.Vector2(Math.cos(a) * d, spring + Math.sin(a) * d));
    S.add(
      new THREE.ExtrudeGeometry(new THREE.Shape(q), { depth: 0.1 + key, bevelEnabled: false }).translate(
        p,
        0,
        front - 0.03 - key,
      ),
      RED[(i * 3) % RED.length],
    );
  }
  for (const k of [-1, 1]) stone(0.4, 0.17, 0.5, p + k * (rad + 0.14), spring - 0.09, front + 0.17, '#7d7264');
  stone(2.98, 0.07, 0.62, p, head + 0.035, zc - 0.17, DARK[3]);
  stone(2.98, 0.08, 0.76, p, head + 0.11, zc - 0.17, DARK[3]);
  const olive = ['#59564a', '#625e50', '#4f4c42', '#6a6555'];
  for (let i = 0; i < 2; i++) {
    stone(2.94, 0.25, 0.48, p, head + 0.15 + 0.125 + i * 0.26, zc - 0.1, JOINT);
    for (let k = 0; k < 4; k++)
      stone(
        0.725,
        0.25,
        0.5,
        p - 1.11 + k * 0.74 + (i ? 0 : 0.002),
        head + 0.15 + 0.125 + i * 0.26,
        zc - 0.1,
        olive[(k + i * 2) % 4],
      );
  }
  stone(2.96, 0.13, 0.4, p, y + 0.19, zc - 0.1, DARK[0]);
  stone(0.62, 0.72, 0.42, p, y + 0.58, zc - 0.1, DARK[1]);
  for (const s of [-1, 1]) stone(0.36, 0.46, 0.02, p, y + 0.58, zc - 0.1 + s * 0.215, DARK[4]);
  stone(2.96, 0.09, 0.4, p, y + 0.985, zc - 0.1, DARK[0]);
  stone(2.96, 0.07, 0.5, p, y + 1.06, zc - 0.1, DARK[3]);
  const vase = [
    [0.1, 0],
    [0.1, 0.06],
    [0.06, 0.1],
    [0.115, 0.24],
    [0.105, 0.32],
    [0.055, 0.46],
    [0.05, 0.56],
    [0.09, 0.6],
    [0.09, 0.69],
  ].map(([a, b]) => new THREE.Vector2(a, b));
  for (const k of [-1, 1])
    for (let i = 0; i < 4; i++)
      S.add(
        new THREE.LatheGeometry(vase, LOW ? 10 : 16).translate(p + k * (0.5 + i * 0.3), y + 0.255, zc - 0.1),
        DARK[i % 4],
      );
  // ---- the cross, held by a green rod between the pillars
  const b = y + 1.1,
    cz = zc - 0.1;
  stone(0.72, 0.09, 0.5, p, b + 0.045, cz, DARK[3]);
  stone(0.46, 0.07, 0.38, p, b + 0.12, cz, DARK[2]);
  stone(0.29, 2.15, 0.2, p, b + 1.2, cz, DARK[0]);
  stone(1.56, 0.25, 0.2, p, b + 1.86, cz, DARK[5]);
  S.rod([p - inner, b + 1.92, cz], [p + inner, b + 1.92, cz], 0.013, '#7fae8c');
  corpus().at(S, p, b + 0.48, cz - 0.1, Math.PI);
  // ---- pedestal and saint
  const pz = front + 0.3,
    base = foot + 0.2;
  S.add(
    new THREE.LatheGeometry(
      [
        [0.62, 0],
        [0.62, 0.13],
        [0.55, 0.15],
        [0.6, 0.23],
        [0.6, 0.31],
        [0.52, 0.39],
        [0.52, 0.42],
        [0.6, 0.45],
        [0.6, 0.52],
        [0.5, 0.53],
        [0.5, 0.6],
        [0, 0.6],
      ].map(([a, c]) => new THREE.Vector2(a, c)),
      N * 2,
    )
      .scale(1, 1, 0.82)
      .translate(p, base, pz),
    '#8b7f6d',
  );
  nicholas().at(S, p, base + 0.6, pz, Math.PI, 1.03);

  // rain and soot: darker below ledges and in streaks, paler where the weather washes the stone
  const g = S.geometry(),
    q = g.attributes.position,
    c = g.attributes.color,
    n3 = (a, d, e) =>
      Math.sin(a * 2.3 + Math.sin(d * 1.7) * 1.4) * Math.sin(d * 1.1 + e * 2.9) * 0.5 +
      Math.sin(a * 7.1 + e * 6.3 + d * 0.8) * 0.3;
  for (let i = 0; i < q.count; i++) {
    const k = 1 + n3(q.getX(i) - p, q.getY(i), q.getZ(i)) * 0.3;
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
  const mesh = (geo, o) => {
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, ...o }));
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const red = R.geometry();
  for (let i = 0, u = red.attributes.uv; i < u.count; i++) u.setXY(i, u.getX(i) / 4, u.getY(i) / 4);
  const x0 = p - inner - 1.35,
    x1 = p + inner + 1.35,
    z0 = -edge + 0.62;
  return {
    meshes: [
      mesh(g, { normalMap: T.asphalt.normalMap, normalScale: new THREE.Vector2(0.7, 0.7) }),
      mesh(red, T.redstone),
    ],
    from: x0,
    to: x1,
    outline: [
      [x0, -edge],
      [x0, z0],
      [x0 + 1.35, z0],
      [x0 + 1.35, -edge + 0.2],
      [x1 - 1.35, -edge + 0.2],
      [x1 - 1.35, z0],
      [x1, z0],
      [x1, -edge],
    ],
  };
}
