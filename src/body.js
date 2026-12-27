// The shape of a person: one skin over the skeleton, bending softly at shoulders, elbows, hips and knees.
// Modelled standing, facing +x, y up, metres; people.js moves it on the graphics chip.
import * as THREE from 'three';
import { clamp, lerp } from './util.js';

/** What a vertex belongs to; people.js turns this into a colour. SHORT, BUN and LONG are hairstyles: one of them shows. */
export const PART = {
  skin: 0,
  top: 1,
  sleeve: 1.25,
  leg: 2,
  hair: 3,
  bun: 3.25,
  long: 3.5,
  dark: 4,
  lips: 5,
  eye: 6,
  shoe: 7,
  bag: 8,
};
// joints in the modelled pose, arms hanging 22 degrees away from the body
const DOWN = 1.18,
  SHOULDER = [-0.02, 1.443, 0.176],
  JOINT = {
    hips: [0, 0.93, 0],
    'spine.002': [0.05, 1.187, 0],
    'spine.003': [0.045, 1.328, 0],
    head: [0.04, 1.583, 0],
    thigh: [0.051, 0.945, 0.089],
    shin: [0.049, 0.545, 0.089],
    foot: [0.014, 0.117, 0.089],
  };
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Values of a table [[key, a, b, ...], ...] at key k. */
const at = (rows, k) => {
  if (k <= rows[0][0]) return rows[0].slice(1);
  for (let i = 1; i < rows.length; i++)
    if (k <= rows[i][0]) {
      const [p, q] = [rows[i - 1], rows[i]],
        t = (k - p[0]) / (q[0] - p[0]);
      return p.slice(1).map((v, j) => lerp(v, q[j + 1], t));
    }
  return rows.at(-1).slice(1);
};
const bow = (v, e) => Math.sign(v) * Math.abs(v) ** (2 / e);

// [height above the chin, front, back, half width] of the head
const HEAD = [
  [0, 0.112, 0.045, 0.02],
  [0.012, 0.13, 0.03, 0.035],
  [0.034, 0.1355, 0.006, 0.049],
  [0.058, 0.136, -0.018, 0.057],
  [0.085, 0.132, -0.038, 0.0645],
  [0.11, 0.132, -0.048, 0.07],
  [0.133, 0.126, -0.053, 0.0725],
  [0.153, 0.135, -0.055, 0.0745],
  [0.18, 0.132, -0.053, 0.0745],
  [0.204, 0.117, -0.042, 0.068],
  [0.224, 0.088, -0.018, 0.051],
  [0.236, 0.05, 0.018, 0.018],
];
const CHIN = 1.583;
/** Point on the head, a: angle from the face, off: distance above the skin. */
const onHead = (y, a, off = 0) => {
  const [f, b, w] = at(HEAD, clamp(y, 0, 0.236)),
    c = bow(Math.cos(a), 2.25),
    s = bow(Math.sin(a), 2.25);
  return [(f + b) / 2 + ((f - b) / 2 + off) * c, CHIN + y + off * smooth(0.16, 0.236, y), (w + off) * s];
};

/** A: animation header with bones and their rest turn. cap: policeman's cap instead of hair. n: corners round a limb. */
export function person(A, { cap = false, n = 14, soft = true, face = true } = {}) {
  const out = { position: [], normal: [], aBone: [], aPos2: [], aNor2: [] },
    index = [],
    bone = {};
  A.bones.forEach((name, i) => {
    const side = name.endsWith('.L') ? -1 : 1,
      base = name.replace(/\.[LR]$/, ''),
      q = new THREE.Quaternion(...A.rest[i]).normalize();
    let p = JOINT[base];
    if (p) p = [p[0], p[1], p[2] * side];
    else {
      const t = { upper_arm: 0, forearm: A.size.upperArm, hand: A.size.upperArm + A.size.forearm }[base];
      p = arm(side, t);
      q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), side * DOWN));
    }
    bone[name] = { i, p: new THREE.Vector3(...p), q: q.invert() };
  });
  function arm(side, t, x = 0, o = 0) {
    // t along the arm, x forwards, o away from the body
    return [
      SHOULDER[0] + x,
      SHOULDER[1] - Math.sin(DOWN) * t + Math.cos(DOWN) * o,
      side * (SHOULDER[2] + Math.cos(DOWN) * t + Math.sin(DOWN) * o),
    ];
  }
  const V = new THREE.Vector3();
  /** points and triangles in the modelled pose; hold(point, i) -> [bone, other bone, its share]; col: number or (i) => number */
  const add = (pts, tris, hold, col) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
    g.setIndex(tris);
    g.computeVertexNormals();
    // outside is away from the middle
    const N = g.attributes.normal,
      mid = [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);
    let d = 0;
    for (let i = 0; i < pts.length; i++)
      d += (pts[i][0] - mid[0]) * N.getX(i) + (pts[i][1] - mid[1]) * N.getY(i) * 0.2 + (pts[i][2] - mid[2]) * N.getZ(i);
    const s = d < 0 ? -1 : 1,
      from = out.position.length / 3;
    pts.forEach((p, i) => {
      let [a, b = a, w = 0] = hold(p, i);
      if (!soft) {
        if (w > 0.5) a = b;
        w = 0;
      }
      for (const [k, P, M] of [
        [a, out.position, out.normal],
        [b, out.aPos2, out.aNor2],
      ]) {
        const B = bone[k];
        P.push(
          ...V.set(...p)
            .sub(B.p)
            .applyQuaternion(B.q),
        );
        M.push(...V.fromBufferAttribute(N, i).multiplyScalar(s).applyQuaternion(B.q));
      }
      out.aBone.push(bone[a].i, bone[b].i, w, typeof col === 'function' ? col(i) : col);
    });
    for (let i = 0; i < tris.length; i += 3)
      index.push(from + tris[i], from + tris[i + (s > 0 ? 1 : 2)], from + tris[i + (s > 0 ? 2 : 1)]);
  };
  /** The light body makes do with every other ring. */
  const thin = (rows) => (face || rows.length < 5 ? rows : rows.filter((_, i) => i % 2 === 0 || i === rows.length - 1));
  /** Skin over rings of equal length; the ends are closed. */
  const loft = (all, hold, col) => {
    const rings = thin(all),
      m = rings[0].length,
      pts = rings.flat(),
      tris = [];
    for (let i = 0; i < rings.length - 1; i++)
      for (let j = 0; j < m; j++) {
        const a = i * m + j,
          b = i * m + ((j + 1) % m);
        tris.push(a, b, a + m, b, b + m, a + m);
      }
    for (const [r, k] of [
      [0, 0],
      [rings.length - 1, 1],
    ]) {
      const c = pts.length,
        ring = rings[r];
      pts.push([0, 1, 2].map((q) => ring.reduce((s, p) => s + p[q], 0) / m));
      for (let j = 0; j < m; j++) {
        const a = r * m + j,
          b = r * m + ((j + 1) % m);
        tris.push(...(k ? [a, b, c] : [b, a, c]));
      }
    }
    const row =
      typeof col === 'function'
        ? (i) => col(i >= rings.length * m ? +(i > rings.length * m) * (rings.length - 1) : Math.floor(i / m))
        : col;
    add(pts, tris, hold, row);
  };
  const round = (m, f) => Array.from({ length: m }, (_, j) => f((j / m) * Math.PI * 2, j));
  const flat = (y, cx, rx, cz, rz, e = 2, m = n, fold = 0) =>
    round(m, (a) => {
      const k = 1 + fold * (Math.sin(a * 3 + y * 47) + 0.7 * Math.sin(a * 5 - y * 83));
      return [cx + rx * k * bow(Math.cos(a), e), y, cz + rz * k * bow(Math.sin(a), e)];
    });
  const ball = (c, r, m = 8) =>
    Array.from({ length: Math.max(3, Math.ceil(m * 0.6)) + 1 }, (_, i, L = Math.max(3, Math.ceil(m * 0.6))) => {
      const t = 0.12 + ((Math.PI - 0.24) * i) / L;
      return round(m, (a) => [
        c[0] + r[0] * Math.sin(t) * Math.cos(a),
        c[1] + r[1] * Math.cos(t),
        c[2] + r[2] * Math.sin(t) * Math.sin(a),
      ]);
    });
  const only = (b) => () => [b];
  const spine = ([, y]) =>
    y < 1.22
      ? ['hips', 'spine.002', smooth(1.0, 1.2, y)]
      : y < 1.44
        ? ['spine.002', 'spine.003', smooth(1.24, 1.37, y)]
        : ['spine.003', 'head', smooth(1.5, 1.59, y)];

  // ---- jumper, trousers
  const M = Math.round(n * 1.25);
  loft(
    [
      [0.895, 0.026, 0.108, 0.158],
      [0.9, 0.026, 0.121, 0.172],
      [0.93, 0.026, 0.126, 0.178],
      [0.99, 0.03, 0.124, 0.172],
      [1.06, 0.034, 0.117, 0.163],
      [1.12, 0.038, 0.113, 0.16],
      [1.19, 0.041, 0.115, 0.165],
      [1.26, 0.043, 0.121, 0.175],
      [1.33, 0.041, 0.125, 0.184],
      [1.39, 0.034, 0.122, 0.186],
      [1.435, 0.024, 0.112, 0.18],
      [1.472, 0.018, 0.097, 0.158],
      [1.498, 0.017, 0.082, 0.118],
      [1.512, 0.019, 0.07, 0.083],
      [1.532, 0.022, 0.063, 0.067],
      [1.54, 0.023, 0.06, 0.063],
      [1.53, 0.024, 0.053, 0.055],
    ].map(([y, cx, rx, rz], i) => flat(y, cx, rx, 0, rz, 2.3, M, i > 1 && i < 10 ? 0.011 : 0)),
    spine,
    PART.top,
  );
  loft(
    [
      [0.985, 0.028, 0.108, 0.155],
      [0.92, 0.014, 0.118, 0.166],
      [0.86, 0.008, 0.116, 0.164],
      [0.81, 0.014, 0.09, 0.125],
      [0.785, 0.02, 0.045, 0.06],
    ].map(([y, cx, rx, rz]) => flat(y, cx, rx, 0, rz, 2.2)),
    only('hips'),
    PART.leg,
  );
  for (const [s, side] of [
    [-1, 'L'],
    [1, 'R'],
  ]) {
    loft(
      [
        [0.94, 0.024, 0.08, 0.07, 0.082],
        [0.87, 0.026, 0.094, 0.083, 0.086],
        [0.79, 0.036, 0.09, 0.081, 0.089],
        [0.7, 0.046, 0.08, 0.074, 0.089],
        [0.62, 0.051, 0.071, 0.067, 0.089],
        [0.57, 0.053, 0.066, 0.063, 0.089],
        [0.53, 0.051, 0.064, 0.061, 0.089],
        [0.48, 0.045, 0.063, 0.06, 0.089],
        [0.4, 0.034, 0.064, 0.059, 0.089],
        [0.3, 0.025, 0.059, 0.055, 0.089],
        [0.2, 0.018, 0.053, 0.051, 0.089],
        [0.13, 0.016, 0.053, 0.051, 0.089],
        [0.092, 0.018, 0.057, 0.053, 0.089],
        [0.1, 0.018, 0.042, 0.04, 0.089],
      ].map(([y, cx, rx, rz, cz], i) => flat(y, cx, rx, s * cz, rz, 2, n, i > 1 && i < 12 ? 0.014 : 0)),
      ([, y]) =>
        y > 0.72
          ? [`thigh.${side}`, 'hips', smooth(0.82, 0.98, y)]
          : [`thigh.${side}`, `shin.${side}`, 1 - smooth(0.49, 0.6, y)],
      PART.leg,
    );
    // ---- shoes: rings from heel to toe
    const m = Math.max(6, Math.round(n * 0.8));
    loft(
      [
        [-0.076, 0.018, 0.02, 0.06],
        [-0.062, 0.033, 0.0, 0.085],
        [-0.02, 0.038, 0.0, 0.112],
        [0.04, 0.039, 0.0, 0.1],
        [0.085, 0.045, 0.0, 0.078],
        [0.135, 0.047, 0.0, 0.062],
        [0.178, 0.038, 0.006, 0.05],
        [0.2, 0.018, 0.014, 0.036],
      ].map(([x, w, lo, hi]) =>
        round(m, (a) => [
          x,
          (lo + hi) / 2 + ((hi - lo) / 2) * bow(Math.sin(a), Math.sin(a) < 0 ? 4 : 2.2),
          s * (0.09 + x * 0.06) + w * bow(Math.cos(a), 2.6),
        ]),
      ),
      only(`foot.${side}`),
      PART.shoe,
    );
    // ---- sleeves and hands
    const elbow = A.size.upperArm,
      wrist = elbow + A.size.forearm;
    const ring = (t, rx, ro, x = 0, o = 0, e = 2, m = n, fold = 0) =>
      round(m, (a) => {
        const k = 1 + fold * (Math.sin(a * 3 + t * 90) + 0.6 * Math.sin(a * 2 - t * 140));
        return arm(s, t, x + rx * k * bow(Math.cos(a), e), o + ro * k * bow(Math.sin(a), e));
      });
    const T = [
      [-0.05, 0.026, 0.02],
      [-0.036, 0.044, 0.034],
      [0, 0.058, 0.046],
      [0.05, 0.058, 0.049],
      [0.11, 0.053, 0.048],
      [0.17, 0.052, 0.048],
      [0.18, 0.05, 0.046],
      [elbow - 0.04, 0.047, 0.044],
      [elbow, 0.046, 0.044],
      [elbow + 0.04, 0.047, 0.043],
      [elbow + 0.1, 0.044, 0.04],
      [elbow + 0.17, 0.038, 0.035],
      [wrist - 0.035, 0.034, 0.031],
      [wrist - 0.012, 0.036, 0.033],
      [wrist - 0.018, 0.027, 0.023],
    ];
    const along = (p) => (SHOULDER[1] - p[1]) / Math.sin(DOWN);
    loft(
      T.map(([t, a, b], i) => ring(t, a, b, 0, -0.012 * smooth(0.1, -0.02, t), 2, n, i > 1 && i < 13 ? 0.018 : 0)),
      (p) => {
        const t = along(p);
        return t < 0.14
          ? [`upper_arm.${side}`, 'spine.003', 1 - smooth(-0.06, 0.06, t)]
          : [`upper_arm.${side}`, `forearm.${side}`, smooth(elbow - 0.05, elbow + 0.05, t)];
      },
      (i) => (thin(T)[i][0] > 0.175 ? PART.sleeve : PART.top),
    );
    const h = Math.max(6, Math.round(n * 0.7)),
      wrists = (p) => [`forearm.${side}`, `hand.${side}`, smooth(wrist - 0.02, wrist + 0.03, along(p))];
    loft(
      [
        [-0.03, 0.023, 0.018, 0, 0],
        [0.005, 0.024, 0.018, 0, 0],
        [0.035, 0.034, 0.018, 0.002, 0],
        [0.075, 0.041, 0.017, 0.002, -0.002],
        [0.105, 0.039, 0.0145, 0, -0.007],
        [0.14, 0.034, 0.012, -0.002, -0.016],
        [0.168, 0.025, 0.01, -0.004, -0.027],
        [0.18, 0.011, 0.006, -0.005, -0.031],
      ].map(([t, a, b, x, o]) => ring(wrist + t, a, b, x, o, 2.6, h)),
      wrists,
      PART.skin,
    );
    if (face)
      loft(
        [
          [0.03, 0.009, 0.026],
          [0.06, 0.0125, 0.043],
          [0.088, 0.011, 0.053],
          [0.112, 0.006, 0.055],
        ].map(([t, r, x]) => ring(wrist + t, r, r, x, -0.006, 2, 6)),
        wrists,
        PART.skin,
      );
  }

  // ---- neck and head
  loft(
    [
      [1.47, 0.018, 0.05, 0.056],
      [1.53, 0.026, 0.047, 0.05],
      [1.58, 0.036, 0.049, 0.05],
      [1.64, 0.036, 0.05, 0.05],
    ].map(([y, cx, rx, rz]) => flat(y, cx, rx, 0, rz)),
    spine,
    PART.skin,
  );
  const skull = only('head'),
    H = face ? HEAD.map((r) => r[0]) : [0, 0.034, 0.085, 0.153, 0.204, 0.236],
    put = (c, r, col, m = 8) => loft(ball([c[0], CHIN + c[1], c[2]], r, m), skull, col);
  loft(
    H.map((y) => round(M, (a) => onHead(y, a))),
    skull,
    PART.skin,
  );
  if (face) {
    // nose: bridge, tip and two wings
    const Y = CHIN;
    add(
      [
        [0.128, Y + 0.146, 0],
        [0.13, Y + 0.138, -0.009],
        [0.13, Y + 0.138, 0.009],
        [0.158, Y + 0.101, 0],
        [0.128, Y + 0.094, -0.0165],
        [0.128, Y + 0.094, 0.0165],
        [0.132, Y + 0.088, 0],
        [0.146, Y + 0.12, 0],
      ],
      [0, 1, 7, 0, 7, 2, 1, 4, 7, 4, 3, 7, 7, 3, 5, 7, 5, 2, 3, 4, 6, 3, 6, 5],
      skull,
      PART.skin,
    );
    put([0.1335, 0.0585, 0], [0.0062, 0.0036, 0.022], PART.lips, 10);
    put([0.133, 0.0515, 0], [0.0066, 0.0045, 0.018], PART.lips, 10);
    for (const s of [-1, 1]) {
      put([0.035, 0.115, s * 0.074], [0.019, 0.03, 0.009], PART.skin);
      put([0.1175, 0.1325, s * 0.0315], [0.0095, 0.0068, 0.0125], PART.eye);
      put([0.1245, 0.1325, s * 0.031], [0.0042, 0.0058, 0.0058], PART.dark);
      put([0.1235, 0.1405, s * 0.032], [0.0062, 0.0026, 0.0155], PART.skin); // lid
      put([0.128, 0.1545, s * 0.034], [0.0055, 0.0032, 0.0175], PART.hair);
    }
  }
  if (cap) {
    const X = 0.052;
    loft([flat(CHIN + 0.19, X, 0.103, 0, 0.083, 2, M), flat(CHIN + 0.235, X, 0.107, 0, 0.09, 2, M)], skull, PART.leg);
    loft(
      [
        flat(CHIN + 0.232, X, 0.106, 0, 0.09, 2, M),
        flat(CHIN + 0.268, X, 0.138, 0, 0.12, 2, M),
        flat(CHIN + 0.285, X - 0.004, 0.128, 0, 0.11, 2, M),
        flat(CHIN + 0.29, X - 0.006, 0.07, 0, 0.06, 2, M),
      ],
      skull,
      PART.hair,
    );
    loft(
      [flat(CHIN + 0.192, X + 0.06, 0.075, 0, 0.078, 2, M), flat(CHIN + 0.184, X + 0.07, 0.092, 0, 0.074, 2, M)],
      skull,
      PART.dark,
    );
  }
  // ---- hair: a cap whose lower edge follows the hairline
  {
    const line = (a) => {
        const d = Math.abs(((a + Math.PI) % (2 * Math.PI)) - Math.PI); // 0 at the face, pi behind
        return d < 0.75
          ? lerp(0.19, 0.176, d / 0.75)
          : d < 1.25
            ? lerp(0.176, 0.1, smooth(0.75, 1.25, d))
            : d < 1.75
              ? lerp(0.1, 0.105, (d - 1.25) / 0.5)
              : lerp(0.105, 0.022, smooth(1.75, 2.6, d));
      },
      K = face ? 7 : 3,
      thick = (y, a) => 0.0045 + 0.0125 * smooth(0.06, 0.2, y) + (face ? 0.0022 * Math.sin(a * 9 + y * 70) : 0),
      cover = (from, col, extra = 0, top = 0.236) =>
        loft(
          Array.from({ length: K + 1 }, (_, k) =>
            round(M, (a) => {
              const y = lerp(from(a), top, (k / K) ** 0.85);
              return onHead(y, a, k ? thick(y, a) + extra : 0.0005);
            }),
          ),
          skull,
          col,
        );
    if (!cap) cover(line, PART.hair);
    else cover((a) => Math.min(line(a), 0.17), PART.dark, -0.004, 0.2);
    if (!cap && face) {
      put([-0.082, 0.15, 0], [0.042, 0.04, 0.043], PART.bun, 12);
      // shoulder-length hair: a curtain round the back of the head
      const S = Math.round(M * 0.8),
        rows = [0.215, 0.18, 0.13, 0.08, 0.03, -0.02, -0.06, -0.075],
        pts = [],
        tris = [];
      for (const inner of [0, 1])
        for (const y of rows)
          for (let j = 0; j <= S; j++) {
            const a = 1.2 + ((2 * Math.PI - 2.4) * j) / S,
              low = smooth(0.1, -0.075, y),
              q = onHead(Math.max(y, 0.1), a, 0.02 + low * 0.006 - inner * 0.013 + 0.0025 * Math.sin(j * 2.1));
            pts.push([q[0] - low * 0.012, CHIN + y + (y > 0.2 ? 0.008 : 0), q[2]]);
          }
      const W = S + 1,
        R = rows.length;
      for (const o of [0, R * W])
        for (let i = 0; i < R - 1; i++)
          for (let j = 0; j < S; j++) {
            const a = o + i * W + j;
            tris.push(...(o ? [a, a + W, a + 1, a + 1, a + W, a + W + 1] : [a, a + 1, a + W, a + 1, a + W + 1, a + W]));
          }
      for (let j = 0; j < S; j++) {
        const a = (R - 1) * W + j,
          b = a + R * W;
        tris.push(a, a + 1, b, a + 1, b + 1, b);
      }
      add(pts, tris, ([, y]) => ['head', 'spine.003', 1 - smooth(CHIN - 0.08, CHIN + 0.06, y)].slice(0, 3), PART.long);
    }
  }
  // ---- rucksack
  if (!cap && face) {
    loft(
      [
        [1.05, 0.05, 0.11],
        [1.075, 0.078, 0.135],
        [1.2, 0.082, 0.14],
        [1.36, 0.07, 0.13],
        [1.42, 0.045, 0.1],
      ].map(([y, rx, rz]) => flat(y, -0.145, rx, 0, rz, 3.2, 12)),
      spine,
      PART.bag,
    );
    for (const s of [-1, 1])
      loft(
        [
          [-0.1, 1.46],
          [-0.03, 1.492],
          [0.06, 1.476],
          [0.133, 1.41],
          [0.163, 1.3],
          [0.15, 1.2],
          [0.08, 1.12],
        ].map(([x, y]) =>
          round(4, (a) => [x + 0.008 * Math.cos(a), y + 0.008 * Math.cos(a), s * 0.108 + 0.021 * Math.sin(a)]),
        ),
        spine,
        PART.bag,
      );
  }

  const g = new THREE.BufferGeometry();
  for (const [k, size] of [
    ['position', 3],
    ['normal', 3],
    ['aBone', 4],
    ...(soft
      ? [
          ['aPos2', 3],
          ['aNor2', 3],
        ]
      : []),
  ])
    g.setAttribute(k, new THREE.Float32BufferAttribute(out[k], size));
  g.setIndex(index);
  return g;
}
