// The Georgsbrunnen on the Kornmarkt (Johannes Seiz, 1750): a rococo obelisk with Saint George on top and the four
// seasons around its foot. Modelled after photographs.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { KERB } from './city.js';
import { Parts } from './parts.js';
import { FOUNTAIN_G } from './places.js';
import { LOW } from './quality.js';
import { basinWater } from './spouts.js';

const CREAM = '#ecdcb6',
  STONE = '#f3e9d0',
  GREY = '#b8b0a4',
  BLUE = '#a9adab',
  DARK = '#746a5e',
  GOLD = '#d3a033',
  N = LOW ? 12 : 22,
  V3 = (x, y, z) => new THREE.Vector3(x, y, z),
  V2 = (x, y) => new THREE.Vector2(x, y);

/** Outline of the basin, clockwise seen from above: straight walls with bays that swell out at the corners. */
function plan() {
  const quarter = new THREE.CatmullRomCurve3(
      [
        [0, 3.05],
        [1.5, 3.05],
        [2.55, 3.12],
        [3.2, 3.42],
        [4.05, 3.5],
        [4.8, 3.02],
        [5.05, 2.25],
        [4.72, 1.6],
        [4.5, 1.05],
        [4.48, 0.5],
        [4.48, 0],
      ].map(([x, z]) => V3(x, 0, z)),
      false,
      'centripetal',
    ),
    q = quarter.getSpacedPoints(LOW ? 14 : 26).map((p) => [p.x, p.z]),
    back = [...q].reverse();
  const all = [
    ...q,
    ...back.slice(1).map(([x, z]) => [x, -z]),
    ...q.slice(1).map(([x, z]) => [-x, -z]),
    ...back.slice(1, -1).map(([x, z]) => [-x, z]),
  ];
  return all.map((p, i) => {
    const a = all[(i + all.length - 1) % all.length],
      b = all[(i + 1) % all.length],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      // the walls sweep up towards the corner bays
      t = Math.min(1, Math.max(0, (Math.hypot(p[0] / 4.5, p[1] / 3.05) - 1.02) / 0.32));
    return { x: p[0], z: p[1], nx: -(b[1] - a[1]) / l, nz: (b[0] - a[0]) / l, up: t * t * (3 - 2 * t) * 0.34 };
  });
}
/** Drags a profile [[outwards, height, share of the sweep upwards], ...] around the plan. */
function sweep(P, ring, prof, color) {
  const pos = [],
    idx = [],
    m = prof.length,
    n = ring.length;
  for (const q of ring) for (const [o, y, k] of prof) pos.push(q.x + q.nx * o, y + q.up * (k ?? 0), q.z + q.nz * o);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m - 1; j++) {
      const a = i * m + j,
        b = ((i + 1) % n) * m + j;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  P.add(toCreasedNormals(g, 0.7), color);
}
const curl = (P, r, w, m, color, arc = 4.6) => P.add(new THREE.TorusGeometry(r, w, 8, LOW ? 14 : 26, arc), color, m);

/** Shell-work around a shield: the gilded ornament of the rococo, about 1 m high, facing +z. */
function cartouche(P, y, z, s, shield = STONE) {
  const at = (x, dy, a = 0, k = 1, dz = 0) =>
    new THREE.Matrix4()
      .makeRotationZ(a)
      .scale(V3(k * s, k * s, s))
      .setPosition(x * s, y + dy * s, z + dz * s);
  P.add(new THREE.SphereGeometry(0.34, N, N).scale(0.86, 1.15, 0.34), shield, at(0, 0));
  // the arms of the elector: quartered, with a cross
  P.add(new THREE.BoxGeometry(0.05, 0.42, 0.03), GOLD, at(0, 0, 0, 1, 0.115)).add(
    new THREE.BoxGeometry(0.32, 0.05, 0.03),
    GOLD,
    at(0, 0.04, 0, 1, 0.115),
  );
  P.add(new THREE.TorusGeometry(0.36, 0.06, 8, N * 2).scale(0.88, 1.16, 1), STONE, at(0, 0, 0, 1, 0.02));
  P.add(new THREE.TorusGeometry(0.315, 0.018, 6, N * 2).scale(0.88, 1.16, 1), GOLD, at(0, 0, 0, 1, 0.075));
  for (const k of [-1, 1]) {
    curl(P, 0.17, 0.05, at(k * 0.42, 0.42, k > 0 ? -1.2 : 2.6), STONE);
    curl(P, 0.13, 0.034, at(k * 0.42, 0.42, k > 0 ? -1.2 : 2.6, 1, 0.04), GOLD);
    curl(P, 0.2, 0.055, at(k * 0.44, -0.36, k > 0 ? -0.2 : 1.4), STONE);
    curl(P, 0.12, 0.03, at(k * 0.44, -0.36, k > 0 ? -0.2 : 1.4, 1, 0.05), GOLD);
    for (let i = 0; i < 5; i++)
      P.add(
        new THREE.SphereGeometry(0.07, 8, 6).scale(0.55, 1.6, 0.5),
        i % 2 ? GOLD : STONE,
        at(k * (0.1 + i * 0.07), 0.62 - i * i * 0.012, -k * (0.12 + i * 0.22)),
      );
  }
  P.add(new THREE.SphereGeometry(0.1, 10, 8), GOLD, at(0, 0.62, 0, 1, 0.05));
}

/** A seated, draped figure, seat at the origin, facing +z; each season carries its own sign. */
function season(kind) {
  const P = new Parts(),
    M = STONE,
    tube = (pts, r, c = M) =>
      P.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V3(...p))), N, r, 10), c);
  // the lap and both shins under one heavy cloth: rings from the hips over the knees down to the hem
  const rings = [
      [0.1, -0.14, 0.27, 0.2],
      [0.13, 0.1, 0.31, 0.2],
      [0.13, 0.34, 0.33, 0.19],
      [0.08, 0.52, 0.33, 0.2],
      [-0.08, 0.6, 0.31, 0.17],
      [-0.36, 0.58, 0.29, 0.17],
      [-0.66, 0.56, 0.32, 0.2],
      [-0.92, 0.58, 0.38, 0.25],
    ],
    spine = new THREE.CatmullRomCurve3(rings.map(([y, z]) => V3(0, y, z))),
    U = N * 3,
    W = N * 2,
    cp = [],
    ci = [];
  for (let j = 0; j <= W; j++) {
    const t = j / W,
      c = spine.getPoint(t),
      d = spine.getTangent(t),
      up = V3(0, d.z, -d.y).normalize(),
      k = t * (rings.length - 1),
      i0 = Math.min(rings.length - 2, Math.floor(k)),
      f = k - i0,
      [wx, wy] = [2, 3].map((q) => rings[i0][q] * (1 - f) + rings[i0 + 1][q] * f);
    for (let i = 0; i <= U; i++) {
      const a = (i / U) * 6.2832,
        // two legs show through, folds run down between and around them
        legs = 1 - 0.22 * Math.exp(-((Math.cos(a) / 0.22) ** 2)) * (Math.sin(a) > 0 ? 1 : 0.3),
        fold = 1 + (Math.sin(a * 9 + t * 7) * 0.05 + Math.sin(a * 17 - t * 11) * 0.028) * (0.4 + t * 1.3),
        x = Math.cos(a) * wx * fold,
        y = Math.sin(a) * wy * fold * legs;
      cp.push(c.x + x, c.y + up.y * y, c.z + up.z * y);
      if (i < U && j < W) {
        const o = j * (U + 1) + i;
        ci.push(o, o + 1, o + U + 1, o + 1, o + U + 2, o + U + 1);
      }
    }
  }
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
  cloth.setIndex(ci);
  cloth.computeVertexNormals();
  P.add(cloth, M);
  for (const k of [-1, 1])
    P.add(new THREE.SphereGeometry(0.075, 10, 8).scale(0.8, 0.55, 1.8).translate(k * 0.13, -0.97, 0.74), M);
  // a sash across the hips
  tube(
    [
      [-0.26, 0.2, 0],
      [-0.1, 0.26, 0.2],
      [0.14, 0.24, 0.2],
      [0.28, 0.16, 0],
      [0.34, -0.1, -0.06],
      [0.36, -0.5, 0],
    ],
    0.055,
  );
  // body, shoulders, head with thick hair
  P.add(
    new THREE.LatheGeometry(
      [
        [0.2, 0],
        [0.19, 0.18],
        [0.17, 0.34],
        [0.215, 0.56],
        [0.225, 0.68],
        [0.15, 0.78],
        [0.06, 0.83],
        [0.055, 0.92],
        [0, 0.93],
      ].map((q) => V2(...q)),
      N * 2,
    ).scale(1.08, 1, 0.78),
    M,
  );
  P.add(new THREE.SphereGeometry(0.11, N, N).scale(0.88, 1.2, 1).translate(0, 1.0, 0.02), M);
  P.add(new THREE.ConeGeometry(0.02, 0.07, 6).rotateX(-0.35).translate(0, 1.0, 0.132), M);
  P.add(new THREE.SphereGeometry(0.016, 6, 5).scale(1.7, 0.6, 1).translate(0, 0.945, 0.12), '#d8c7a6');
  for (const k of [-1, 1])
    P.add(new THREE.SphereGeometry(0.018, 6, 5).scale(1.4, 0.6, 0.6).translate(k * 0.042, 1.03, 0.114), '#cdbd9c');
  for (let i = 0; i < 40; i++) {
    // curls
    const a = 1.25 + ((i * 0.618) % 1) * 3.78,
      y = i / 40;
    P.add(
      new THREE.SphereGeometry(0.045, 7, 5)
        .scale(0.8, 1.3, 0.8)
        .translate(Math.sin(a) * (0.105 + y * 0.05), 1.13 - y * 0.32, Math.cos(a) * (0.1 + y * 0.03) - 0.02),
      i % 3 ? '#e6d9b8' : M,
    );
  }
  P.add(new THREE.SphereGeometry(0.115, N, N).translate(0, 1.055, -0.012), '#e6d9b8');
  const arm = (k, hand) => {
    tube([[k * 0.23, 0.68, 0], [k * 0.36, 0.42, 0.06], hand], 0.062);
    P.add(new THREE.SphereGeometry(0.06, 10, 8).translate(...hand), M);
  };
  if (kind === 'spring') {
    arm(-1, [-0.24, 0.32, 0.42]);
    arm(1, [0.36, 0.72, 0.36]);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      P.add(
        new THREE.SphereGeometry(0.055, 8, 6).translate(
          -0.12 + Math.cos(a) * 0.17,
          0.34 + (i % 3) * 0.05,
          0.42 + Math.sin(a) * 0.12,
        ),
        i % 2 ? GOLD : M,
      );
    }
    P.add(new THREE.TorusGeometry(0.12, 0.025, 6, 20).rotateX(1.4).translate(0, 1.14, 0), GOLD);
  } else if (kind === 'summer') {
    arm(-1, [-0.3, 0.5, 0.4]);
    arm(1, [0.32, 0.3, 0.4]);
    for (let i = 0; i < 9; i++)
      P.rod([-0.3, 0.2, 0.4], [-0.3 + (i - 4) * 0.045, 0.98, 0.42 + (i % 2) * 0.05], 0.012, GOLD);
    P.add(new THREE.TorusGeometry(0.2, 0.018, 6, 20, 4).translate(0.42, 0.42, 0.44), GOLD);
  } else if (kind === 'autumn') {
    arm(-1, [-0.44, 0.62, 0.34]);
    arm(1, [0.42, 0.5, 0.38]);
    P.cyl(0.085, 0.05, 0.2, -0.44, 0.74, 0.36, GOLD, N);
    for (let i = 0; i < 34; i++) {
      const y = i / 34,
        a = i * 2.4,
        q = 0.1 * Math.sin(Math.PI * Math.min(1, 0.25 + y * 0.8));
      P.add(
        new THREE.SphereGeometry(0.036, 7, 5).translate(
          0.42 + Math.cos(a) * q,
          0.62 - y * 0.52,
          0.42 + Math.sin(a) * q,
        ),
        GOLD,
      );
    }
  } else {
    arm(-1, [-0.14, 0.42, 0.34]);
    arm(1, [0.15, 0.5, 0.32]);
    const hood = new THREE.CylinderGeometry(0.2, 0.44, 1.05, N * 2, 4, true, 1.05, 4.2);
    P.add(hood.translate(0, 0.44, -0.02), '#ddd3be');
    P.add(new THREE.ConeGeometry(0.13, 0.34, 12).translate(-0.02, 0.24, 0.5), GOLD);
    for (let i = 0; i < 5; i++) P.rod([-0.12, 0.16, 0.5], [0.16, 0.2, 0.5 + (i - 2) * 0.03], 0.016, '#8a6a42');
  }
  return P;
}
/** Water-spitting lion at the foot of each scroll: mane, long muzzle, paws on the edge and a shell behind it. */
function beast() {
  const P = new Parts(),
    M = STONE;
  P.add(new THREE.SphereGeometry(0.3, N, N).scale(0.95, 1.1, 1).translate(0, 0, -0.05), M);
  for (let i = 0; i < 48; i++) {
    // locks of the mane in four rows
    const row = Math.floor(i / 12),
      a = (i % 12) * 0.5236 + row * 0.26,
      q = 0.15 + row * 0.045;
    P.add(
      new THREE.ConeGeometry(0.06, 0.15, 6)
        .translate(0, 0.05, 0)
        .rotateX(-0.5)
        .rotateZ(-a)
        .translate(Math.sin(a) * q, 0.38 + Math.cos(a) * q, 0.12 - row * 0.075),
      i % 5 === 0 ? '#e2c98d' : M,
    );
  }
  P.add(new THREE.SphereGeometry(0.17, N, N).scale(0.95, 1, 0.95).translate(0, 0.38, 0.14), M);
  P.add(new THREE.SphereGeometry(0.1, N, N).scale(1, 0.72, 1.25).translate(0, 0.35, 0.29), M);
  P.add(new THREE.SphereGeometry(0.075, N, N).scale(1, 0.5, 1.2).translate(0, 0.25, 0.27), M);
  P.add(new THREE.SphereGeometry(0.034, 8, 6).scale(1.3, 0.8, 0.8).translate(0, 0.4, 0.41), '#d9c69c');
  P.add(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 10).rotateX(Math.PI / 2).translate(0, 0.295, 0.37), DARK);
  for (const k of [-1, 1]) {
    P.add(new THREE.SphereGeometry(0.045, 8, 6).scale(1.2, 0.6, 0.6).translate(k * 0.075, 0.46, 0.265), M);
    P.add(new THREE.ConeGeometry(0.05, 0.1, 8).rotateZ(-k * 0.5).translate(k * 0.14, 0.54, 0.1), M);
    P.add(new THREE.CapsuleGeometry(0.085, 0.3, 4, 10).rotateX(-0.35).translate(k * 0.19, -0.2, 0.2), M);
    P.add(new THREE.SphereGeometry(0.105, 10, 8).scale(0.95, 0.6, 1.4).translate(k * 0.2, -0.4, 0.32), M);
    for (let i = 0; i < 6; i++)
      P.add(
        new THREE.CapsuleGeometry(0.045, 0.3, 3, 8)
          .translate(0, 0.24, 0)
          .rotateZ(-k * (0.5 + i * 0.27))
          .translate(k * 0.2, 0.1, -0.2),
        i % 2 ? GOLD : M,
      );
  }
  return P;
}
/** Saint George in Roman armour with cloak, plumed helmet, lance and shield, feet at the origin, facing +z. */
function george() {
  const P = new Parts(),
    M = STONE,
    limb = (pts, r) => P.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V3(...p))), N, r, 10), M);
  limb(
    [
      [-0.13, 0, 0.12],
      [-0.14, 0.45, 0.1],
      [-0.11, 0.85, 0],
    ],
    0.09,
  );
  limb(
    [
      [0.2, 0.08, 0.02],
      [0.2, 0.5, 0.16],
      [0.11, 0.85, 0],
    ],
    0.09,
  );
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 6.283;
    P.add(new THREE.BoxGeometry(0.1, 0.36, 0.035).translate(0, 0.78, 0.225).rotateY(a), i % 2 ? GOLD : M);
  }
  P.add(
    new THREE.LatheGeometry(
      [
        [0.2, 0.88],
        [0.19, 1.02],
        [0.245, 1.28],
        [0.23, 1.42],
        [0.12, 1.52],
        [0.06, 1.54],
      ].map((q) => V2(...q)),
      N * 2,
    ).scale(1.05, 1, 0.8),
    M,
  );
  P.add(
    new THREE.TorusGeometry(0.2, 0.025, 6, N)
      .rotateX(Math.PI / 2)
      .scale(1.05, 1, 0.82)
      .translate(0, 0.94, 0),
    GOLD,
  );
  P.ball(0.115, 0, 1.65, 0.02, M, N).add(
    new THREE.SphereGeometry(0.135, N, N, 0, 6.3, 0, 1.75).translate(0, 1.67, -0.005),
    GOLD,
  );
  P.add(
    new THREE.TorusGeometry(0.15, 0.05, 8, N, 2.7)
      .rotateY(Math.PI / 2)
      .rotateX(-0.2)
      .translate(0, 1.72, -0.03),
    GOLD,
  );
  limb(
    [
      [-0.24, 1.36, 0],
      [-0.42, 1.3, 0.12],
      [-0.4, 1.56, 0.26],
    ],
    0.062,
  );
  limb(
    [
      [0.24, 1.36, 0],
      [0.38, 1.1, 0.04],
      [0.32, 0.92, 0.2],
    ],
    0.062,
  );
  P.rod([-0.66, 2.35, 0.1], [0.2, 0.05, 0.62], 0.018, GOLD).add(
    new THREE.ConeGeometry(0.05, 0.2, 8).rotateZ(0.36).translate(-0.7, 2.45, 0.08),
    GOLD,
  );
  P.add(new THREE.SphereGeometry(0.26, N, N).scale(0.8, 1.2, 0.22).translate(0.38, 0.86, 0.24), GOLD);
  P.add(
    new THREE.CylinderGeometry(0.24, 0.44, 1.3, N * 2, 6, true, Math.PI * 0.66, Math.PI * 0.72).translate(
      0,
      0.8,
      -0.03,
    ),
    M,
  );
  // the dragon under his feet
  P.add(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(
        [
          [-0.42, 0.1, -0.1],
          [-0.2, 0.12, 0.28],
          [0.12, 0.08, 0.34],
          [0.36, 0.16, 0.12],
          [0.3, 0.1, -0.24],
        ].map((p) => V3(...p)),
      ),
      N * 2,
      0.095,
      10,
    ),
    '#cfc6b2',
  );
  P.add(new THREE.SphereGeometry(0.12, 10, 8).scale(1, 0.8, 1.4).translate(-0.45, 0.17, -0.06), '#cfc6b2');
  return P;
}

export function buildKornmarkt(scene) {
  const night = [],
    colliders = [],
    root = new THREE.Group(),
    turn = -Math.atan2(0.5, 0.86); // the long side lies parallel to the rows of trees
  root.position.set(FOUNTAIN_G[0], KERB, FOUNTAIN_G[1]);
  root.rotation.y = turn;
  scene.add(root);
  const P = new Parts(),
    ring = plan();
  // ---- steps and basin
  sweep(
    P,
    ring,
    [
      [-0.4, 0.3],
      [0.62, 0.3],
      [0.62, 0.17],
      [0.66, 0.15],
      [0.92, 0.15],
      [0.92, -0.25],
    ].reverse(),
    DARK,
  );
  sweep(
    P,
    ring,
    [
      [0.34, 0.28],
      [0.36, 0.42],
      [0.24, 0.5],
    ],
    GREY,
  );
  sweep(
    P,
    ring,
    [
      [0.22, 0.5],
      [0.15, 0.58, 0.1],
      [0.19, 0.78, 0.4],
      [0.2, 0.92, 0.7],
      [0.1, 1.06, 1],
    ],
    CREAM,
  );
  sweep(
    P,
    ring,
    [
      [0.1, 1.06, 1],
      [0.21, 1.12, 1],
      [0.24, 1.2, 1],
      [0.18, 1.26, 1],
      [-0.16, 1.26, 1],
      [-0.2, 1.2, 1],
      [-0.2, 0.6, 0],
    ],
    '#d2c6b0',
  );
  // grey pilaster strips between the cream panels
  for (const at of [0.115, 0.2, 0.29, 0.385, 0.47])
    for (const [sx, sz] of [
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ]) {
      const q = ring[Math.round((at / 2) * (ring.length / 2))],
        a = Math.atan2(q.nx * sx, q.nz * sz);
      P.add(
        new THREE.BoxGeometry(0.2, 0.62 + q.up, 0.08).rotateY(a),
        GREY,
        new THREE.Matrix4().setPosition((q.x + q.nx * 0.18) * sx, 0.79 + q.up / 2, (q.z + q.nz * 0.18) * sz),
      );
    }
  // ---- block in the middle, dressed with panels
  const four = (f) => {
      for (let i = 0; i < 4; i++) f((i * Math.PI) / 2, i);
    },
    body = (pts, color, tilt = Math.PI / 4) => {
      const g = new THREE.LatheGeometry(
        pts.map((p) => V2(p[0] * Math.SQRT2, p[1])),
        4,
      )
        .toNonIndexed()
        .rotateY(tilt);
      g.computeVertexNormals();
      P.add(g, color);
    };
  body(
    [
      [2.15, 0.3],
      [2.15, 1.36],
      [2.24, 1.42],
      [2.24, 1.54],
      [2.02, 1.6],
      [0, 1.6],
    ],
    CREAM,
  );
  body(
    [
      [1.42, 1.6],
      [1.42, 1.78],
      [1.26, 1.9],
      [1.08, 2.5],
      [0.93, 3.1],
      [0.86, 3.62],
      [0.96, 3.74],
      [1.02, 3.86],
      [0.96, 3.98],
      [0.7, 4.06],
      [0.64, 4.24],
      [0, 4.24],
    ],
    CREAM,
  );
  // obelisk in two tapering stages
  body(
    [
      [0.56, 4.24],
      [0.56, 4.4],
      [0.47, 4.5],
      [0.405, 6.5],
      [0.46, 6.58],
      [0.46, 6.7],
      [0.39, 6.76],
      [0.31, 9.0],
      [0.37, 9.08],
      [0.44, 9.16],
      [0.5, 9.28],
      [0.5, 9.4],
      [0.34, 9.46],
      [0.34, 9.62],
      [0, 9.62],
    ],
    CREAM,
  );
  for (const [y, r] of [
    [1.48, 2.26],
    [3.86, 1.035],
    [4.45, 0.54],
    [6.64, 0.475],
    [9.2, 0.475],
  ])
    four((a) =>
      P.add(
        new THREE.CylinderGeometry(0.028, 0.028, r * 2, 8)
          .rotateZ(Math.PI / 2)
          .translate(0, y, r)
          .rotateY(a),
        GOLD,
      ),
    );
  four((a, i) => {
    // sunk panels in blue-grey marble with gilt frames, leaning with the wall
    const face = (y0, y1, r0, r1, w0, w1, c, d) => {
        const h = y1 - y0,
          s = new THREE.Shape([V2(-w0, 0), V2(w0, 0), V2(w1, h), V2(-w1, h)]);
        return P.add(
          new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false })
            .rotateX(-Math.atan2(r0 - r1, h))
            .translate(0, y0, r0 + d)
            .rotateY(a),
          c,
        );
      },
      piece = (Q) => Q.at(P, 0, 0, 0, a);
    face(4.75, 6.3, 0.462, 0.412, 0.25, 0.21, BLUE, -0.012);
    face(7.0, 8.75, 0.382, 0.318, 0.2, 0.15, BLUE, -0.012);
    face(2.0, 3.5, 1.235, 0.88, 0.75, 0.5, BLUE, -0.02);
    const big = new Parts();
    cartouche(big, 2.42, 1.36, 1.08);
    cartouche(big, 5.05, 0.47, 0.5);
    cartouche(big, 6.0, 0.44, 0.36);
    cartouche(big, 7.3, 0.4, 0.42);
    cartouche(big, 8.5, 0.35, 0.32);
    cartouche(big, 3.98, 0.95, 0.52);
    // lions that hold the shield
    for (const k of [-1, 1]) {
      const L = new Parts();
      L.add(new THREE.SphereGeometry(0.2, N, N).scale(0.8, 1.5, 0.85).rotateZ(k * 0.25), STONE);
      for (let q = 0; q < 11; q++)
        L.add(
          new THREE.ConeGeometry(0.045, 0.16, 6)
            .translate(0, 0.17, 0)
            .rotateZ(q * 0.571)
            .translate(-k * 0.06, 0.36, 0.05),
          q % 3 ? STONE : GOLD,
        );
      L.add(new THREE.SphereGeometry(0.12, N, N).scale(1, 1, 1.25).translate(-k * 0.07, 0.36, 0.13), STONE);
      L.rod([-k * 0.05, 0.12, 0.08], [-k * 0.34, 0.22, 0.12], 0.055, STONE).rod(
        [0, -0.2, 0.1],
        [k * 0.02, -0.5, 0.2],
        0.07,
        STONE,
      );
      L.add(new THREE.TorusGeometry(0.16, 0.025, 6, 16, 3.6).translate(k * 0.24, -0.1, -0.02), GOLD);
      L.at(big, k * 0.78, 2.32, 1.24, 0);
    }
    piece(big);
    for (const k of [-0.36, 0.36])
      P.add(
        new THREE.SphereGeometry(0.13, 12, 10).scale(1, 0.75, 1).translate(k, 9.33, 0.42).rotateY(a),
        i % 2 ? GOLD : STONE,
      );
  });
  // ---- four great scrolls on the diagonals, each with a season on top and a beast at its foot
  const S = new THREE.Shape();
  S.moveTo(0.7, 1.6);
  S.lineTo(2.62, 1.6);
  S.bezierCurveTo(3.12, 1.62, 3.12, 2.24, 2.68, 2.24);
  S.bezierCurveTo(2.38, 2.22, 2.42, 1.98, 2.6, 1.98);
  S.bezierCurveTo(2.2, 1.9, 2.1, 2.35, 2.22, 2.7);
  S.bezierCurveTo(2.3, 3.1, 2.1, 3.34, 1.72, 3.34);
  S.bezierCurveTo(1.36, 3.34, 1.3, 3.5, 1.02, 3.62);
  S.lineTo(0.7, 3.62);
  const hole = new THREE.Path();
  hole.moveTo(1.2, 1.78);
  hole.bezierCurveTo(1.75, 1.72, 1.95, 2.0, 1.85, 2.3);
  hole.bezierCurveTo(1.75, 2.72, 1.4, 2.78, 1.24, 2.5);
  S.holes.push(hole);
  const scroll = new THREE.ExtrudeGeometry(S, {
      depth: 0.5,
      bevelSize: 0.045,
      bevelThickness: 0.045,
      bevelSegments: 2,
      curveSegments: LOW ? 6 : 14,
    })
      .translate(0, 0, -0.25)
      .rotateY(-Math.PI / 2),
    pic = ['spring', 'summer', 'autumn', 'winter'].map(season),
    foot = beast(),
    jets = [];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2,
      [c, s] = [Math.cos(a), Math.sin(a)];
    P.add(scroll.clone().rotateY(a), STONE);
    pic[i].at(P, s * 1.72, 3.42, c * 1.72, a, 1.12);
    foot.at(P, s * 2.62, 2.02, c * 2.62, a, 0.86);
    for (const k of [-0.31, 0.31])
      for (const [r, y, q] of [
        [2.72, 1.95, 0.2],
        [1.78, 3.08, 0.17],
      ])
        P.add(
          new THREE.TorusGeometry(q, 0.026, 6, 20, 5)
            .rotateY(Math.PI / 2)
            .translate(k, y, r)
            .rotateY(a),
          GOLD,
        );
    jets.push({ from: [s * 2.98, 2.27, c * 2.98], to: [s * 3.95, c * 3.95 * 0.72] });
  }
  george().at(P, 0, 9.6, 0, 0, 0.92);
  // lion masks outside on the long walls spit into little bowls
  for (const k of [1, -1]) {
    const Q = new Parts();
    cartouche(Q, 0.98, 3.24, 0.62, CREAM);
    Q.ball(0.13, 0, 0.98, 3.42, STONE, N);
    Q.at(P, 0, 0, 0, k > 0 ? 0 : Math.PI);
    P.add(new THREE.CylinderGeometry(0.62, 0.5, 0.2, N * 2).translate(0, 0.22, k * 3.95), DARK);
  }
  const stone = P.mesh({ roughness: 0.66, emissive: 0xffc58a, emissiveIntensity: 0, side: THREE.DoubleSide });
  stone.material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      'totalEmissiveRadiance *= diffuseColor.rgb;',
    );
  };
  night.push((n) => (stone.material.emissiveIntensity = n * 0.42));
  root.add(stone);
  // ---- water
  const basin = new THREE.ShapeGeometry(new THREE.Shape(ring.map((q) => V2(q.x, -q.z)))).rotateX(-Math.PI / 2),
    time = basinWater(root, night, { surface: basin, level: 0.98, jets });
  const cos = Math.cos(turn),
    sin = Math.sin(turn),
    out = ring
      .filter((_, i) => i % (LOW ? 7 : 13) === 0)
      .map((q) => {
        const x = q.x + q.nx * 0.66,
          z = q.z + q.nz * 0.66;
        return [FOUNTAIN_G[0] + x * cos + z * sin, FOUNTAIN_G[1] - x * sin + z * cos];
      });
  out.forEach((p, i) => colliders.push([...p, ...out[(i + 1) % out.length]]));
  return {
    root,
    colliders,
    setNight: (n) => night.forEach((f) => f(n)),
    update: (dt) => {
      time.value = (time.value + dt) % 600;
    },
  };
}
