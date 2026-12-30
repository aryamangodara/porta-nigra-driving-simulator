// Procedural car bodies: lofted shell with real wheel arches, greenhouse, lights, wheels.
// Local frame: +x forward, +y up, +z right. Ground at y = 0.
import { emblem, lettering } from './brand.js';
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp, clamp } from './util.js';
import { LOW } from './quality.js';
import { stand } from './stand.js';
import { height, rigid } from './terrain.js';
import { AROUND } from './reflections.js';

/**
 * Metres. cowl: foot of the windscreen, front/back: ends of the roof, tail: foot of the rear screen,
 * doors: rear edge of the front and of the back door glass, pane/lean: rear end of the side glass and its slope.
 * Optional: hips: how far the body swells over the wheels, nose/stern: share of the width lost towards the ends,
 * plate: height of the number plate behind, tuck: how much higher the rear bumper ends, so that the tyres show below it,
 * waist/top: width of the cabin at its foot and at the roof, curve: how round the cabin is (0.3 is square).
 */
export const SPECS = {
  /** The player's car: a low fastback. Length, width and axles are those of the hatch, so it drives and parks alike. */
  fastback: {
    L: 4.58,
    W: 1.8,
    wb: 2.69,
    off: 0.08,
    H: 1.33,
    R: 0.35,
    cowl: 0.98,
    front: -0.02,
    back: -0.72,
    tail: -2.02,
    hood: 0.71,
    belt: 0.88,
    boot: 0.93,
    doors: [-0.36, -1.1],
    pane: -1.62,
    lean: 1.5,
    hips: 0.055,
    plate: 0.62,
    tuck: 0.13,
    nose: 0.31,
    stern: 0.17,
    waist: 0.89,
    top: 0.64,
    curve: 0.42,
  },
  hatch: {
    L: 4.58,
    W: 1.8,
    wb: 2.69,
    off: 0.08,
    H: 1.45,
    R: 0.335,
    cowl: 1.02,
    front: 0.12,
    back: -1.74,
    tail: -2.13,
    hood: 0.77,
    belt: 0.95,
    boot: 1.0,
    doors: [-0.3, -1.08],
    pane: -1.84,
    lean: 1.25,
  },
  sedan: {
    L: 4.75,
    W: 1.84,
    wb: 2.85,
    H: 1.43,
    R: 0.335,
    cowl: 0.98,
    front: 0.1,
    back: -1.02,
    tail: -1.72,
    hood: 0.76,
    belt: 0.95,
    boot: 1.02,
    doors: [-0.42, -1.12],
    pane: -1.42,
    lean: 1.1,
  },
  estate: {
    L: 4.75,
    W: 1.83,
    wb: 2.82,
    H: 1.48,
    R: 0.335,
    cowl: 1.0,
    front: 0.15,
    back: -1.86,
    tail: -2.23,
    hood: 0.77,
    belt: 0.96,
    boot: 1.0,
    doors: [-0.36, -1.16],
    pane: -1.98,
    lean: 1.0,
  },
  suv: {
    L: 4.5,
    W: 1.88,
    wb: 2.68,
    H: 1.67,
    R: 0.36,
    cowl: 0.96,
    front: 0.2,
    back: -1.6,
    tail: -2.08,
    hood: 0.92,
    belt: 1.09,
    boot: 1.13,
    doors: [-0.36, -1.12],
    pane: -1.76,
    lean: 0.8,
  },
};
/** How a car of this kind stands on the ground at a place: see stand.js. */
export const stance = (s, x, z, psi) => stand(height, x, z, psi, ...axles(s), s.W / 2 - 0.125);
const holder = new THREE.Object3D();
/** The matrix of a car that stands there. lift: above the ground; dive, lean: what its springs add to the tilt. */
export function placed(s, x, z, psi, lift = 0, dive = 0, lean = 0) {
  const g = stance(s, x, z, psi);
  holder.position.set(x, g.y + lift, z);
  holder.rotation.set(g.roll + lean, -psi, g.pitch - dive, 'YZX');
  holder.updateMatrix();
  return holder.matrix;
}
const axles = (s) => [s.wb / 2 + (s.off ?? 0.03), -s.wb / 2 + (s.off ?? 0.03)];
/** Value at t on a line through [t, value] points. */
const along = (pts, t) => {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++)
    if (t <= pts[i][0]) {
      const [a, b] = [pts[i - 1], pts[i]];
      return lerp(a[1], b[1], ss(a[0], b[0], t));
    }
  return pts.at(-1)[1];
};
const ss = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function grid(rows, close = false) {
  // rows of [x,y,z], smooth normals
  const n = rows[0].length,
    pos = rows.flat(2),
    idx = [];
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j;
      idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const mirror = (g) => {
  const m = g.clone().scale(1, 1, -1);
  const i = m.index.array;
  for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]];
  m.computeVertexNormals();
  return m;
};
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const strip = (g) => {
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  return g.index ? g.toNonIndexed() : g;
};
const merge = (a) => mergeGeometries(a.map(strip));

/** Tyre, bright parts (machined faces, brake disc) and dark parts (sides of the spokes, rim bed). */
export function wheelGeometry(R, hi) {
  const w = 0.215,
    s = hi ? (LOW ? 40 : 72) : LOW ? 14 : 26,
    pt = (r, z) => new THREE.Vector2(r, z),
    rr = R * 0.735,
    face = w / 2 - 0.018,
    lathe = (p, n = s) => new THREE.LatheGeometry(p, n).rotateX(Math.PI / 2);
  const tyre = lathe([
    pt(rr * 0.98, -w / 2),
    pt(R * 0.92, -w / 2 - 0.008),
    pt(R * 0.985, -w / 2 + 0.025),
    pt(R, -w / 4),
    pt(R, w / 4),
    pt(R * 0.985, w / 2 - 0.025),
    pt(R * 0.92, w / 2 + 0.008),
    pt(R * 0.8, w / 2 + 0.006),
    pt(rr * 0.98, w / 2 - 0.004),
  ]);
  const rim = [lathe([pt(rr * 0.935, face - 0.004), pt(rr * 0.965, face + 0.012), pt(rr * 1.0, face + 0.008)])],
    dark = [
      lathe([pt(rr * 0.9, -w / 2 + 0.01), pt(rr * 0.92, face - 0.05), pt(rr * 0.94, face - 0.003)]),
      new THREE.CircleGeometry(rr * 0.92, s).translate(0, 0, -0.045),
    ];
  /** Tapered spoke from radius a to b, width wa to wb, front at z. */
  const spoke = (a, b, wa, wb, z, d, turn, skew) => {
    const g = new THREE.BoxGeometry(1, 1, d).translate(0.5, 0, z - d / 2),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = p.getX(i);
      p.setXYZ(i, lerp(a, b, t), p.getY(i) * lerp(wa, wb, t) + skew * t, p.getZ(i) - 0.012 * (1 - t));
    }
    g.computeVertexNormals();
    return g.rotateZ(turn);
  };
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.31;
    for (const o of [-1, 1]) {
      const k = o * rr * 0.23;
      rim.push(spoke(0.05, rr * 0.95, hi ? 0.032 : 0.022, hi ? 0.04 : 0.026, face + 0.004, 0.006, a + o * 0.05, k));
      if (hi) dark.push(spoke(0.05, rr * 0.95, 0.038, 0.046, face, 0.05, a + o * 0.05, k));
    }
    if (hi) dark.push(spoke(rr * 0.35, rr * 0.95, 0.012, 0.03, face - 0.02, 0.03, a + Math.PI / 5, 0));
  }
  dark.push(
    new THREE.CylinderGeometry(0.066, 0.072, 0.045, hi ? 28 : 10).rotateX(Math.PI / 2).translate(0, 0, face - 0.02),
  );
  rim.push(
    new THREE.CylinderGeometry(0.03, 0.03, 0.05, hi ? 20 : 8).rotateX(Math.PI / 2).translate(0, 0, face - 0.018),
  );
  if (hi)
    rim.push(
      new THREE.CylinderGeometry(rr * 0.7, rr * 0.7, 0.014, 48).rotateX(Math.PI / 2).translate(0, 0, 0.012), // brake disc
    );
  return { tyre: merge([tyre, ...dark]), rim: merge(rim) };
}

/** Flip a grid if its normals point into the car. */
function outward(g) {
  const p = g.attributes.position,
    n = g.attributes.normal;
  let d = 0;
  for (let i = 0; i < p.count; i++)
    d += p.getX(i) * n.getX(i) * 0.3 + (p.getY(i) - 0.6) * n.getY(i) + p.getZ(i) * n.getZ(i);
  if (d < 0) {
    const i = g.index.array;
    for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]];
    g.computeVertexNormals();
  }
  return g;
}
const smin = (a, b, k) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return lerp(b, a, h) - k * h * (1 - h);
};

/** Shell (paint + glass + lamps, split up in the shader) and separate dark / chrome parts. */
export function carGeometry(type, hi = false) {
  const s = SPECS[type],
    h = s.L / 2,
    hw = s.W / 2,
    ax = axles(s),
    ar = s.R + 0.045;
  const G = { shell: [], dark: [], chrome: [] };
  const round = (d) => (d < 0.3 ? 0.11 * (1 - d / 0.3) ** 2.2 : 0);
  // seen from above: the nose is drawn in more than the tail
  const width = (x) => {
    const f = clamp((x - h + 1.05) / 1.05, 0, 1),
      b = clamp((-h + 0.75 - x) / 0.75, 0, 1);
    return hw * (1 - (s.nose ?? 0.27) * f ** 2.5 - (s.stern ?? 0.13) * b ** 2.4) * (1 - round(h - x) - round(h + x));
  };
  /** How far the body swells over the wheels, more behind than in front. */
  const hip = (x) =>
    (s.hips ?? 0) * (Math.exp(-(((x - ax[1]) / 0.62) ** 2)) + 0.6 * Math.exp(-(((x - ax[0]) / 0.62) ** 2)));
  const topY = (x) => {
    const t = clamp((x - s.cowl + 0.15) / (h - s.cowl + 0.15), 0, 1);
    let y = lerp(s.belt, s.hood, 0.45 * t + 0.55 * t * t);
    y = lerp(y, s.boot, ss(0.2, s.tail, x));
    return y - 0.6 * round(h - x) - 0.35 * round(h + x);
  };
  const sill = (x) =>
    0.19 +
    (s.R - 0.33) +
    0.05 * ss(h - 0.5, h, x) +
    (0.1 + (s.tuck ?? 0)) * ss(-h + 0.6, -h, x) +
    0.3 * round(h - x) +
    0.3 * round(h + x);
  const arch = (x) => {
    let y = sill(x);
    for (const a of ax) {
      const d = Math.abs(x - a);
      if (d < ar) y = Math.max(y, s.R + Math.sqrt(ar * ar - d * d));
    }
    return y;
  };
  const xs = new Set(),
    N = hi ? (LOW ? 60 : 110) : LOW ? 18 : 34;
  for (let i = 0; i <= N; i++) xs.add(-h + (s.L * i) / N);
  for (const d of hi ? [0.01, 0.025, 0.045, 0.07, 0.1, 0.14, 0.19] : [0.03, 0.1]) {
    xs.add(h - d);
    xs.add(-h + d);
  }
  const an = hi ? (LOW ? 24 : 40) : LOW ? 8 : 16;
  for (const a of ax) for (let i = 0; i <= an; i++) xs.add(a - Math.cos((i / an) * Math.PI) * ar);
  const st = [...xs].sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > 0.004);
  // half section [share of the width, share of the height]: hollow doors under a crisp shoulder
  const SEC = [
    [0.9, 0],
    [0.955, 0.06],
    [0.985, 0.16],
    [0.988, 0.3],
    [0.979, 0.45],
    [0.972, 0.57],
    [0.976, 0.67],
    [0.996, 0.75],
    [1.0, 0.795],
    [0.984, 0.86],
    [0.952, 0.93],
    [0.9, 0.975],
    [0.83, 1.0],
    [0.68, 1.014],
    [0.45, 1.028],
    [0.2, 1.037],
    [0, 1.04],
  ];
  let sec = SEC; // Catmull-Rom refinement keeps reflections smooth
  if (hi) {
    sec = [];
    for (let i = 0; i < SEC.length - 1; i++)
      for (let k = 0; k < 4; k++) {
        const t = k / 4,
          P = [-1, 0, 1, 2].map((o) => SEC[clamp(i + o, 0, SEC.length - 1)]);
        sec.push(
          [0, 1].map((c) => {
            const [a, b, d, e] = P.map((q) => q[c]);
            return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t ** 3);
          }),
        );
      }
    sec.push(SEC.at(-1));
  }
  const rows = st.map((x) => {
    const w = width(x),
      t = topY(x),
      b = arch(x),
      lo = sill(x);
    return sec.map(([k, f]) => {
      let y = lerp(lo, t, f),
        z = k * w;
      if (f > 1 && x > s.cowl - 0.1)
        y += 0.013 * ss(0.66, 0.54, z) * ss(s.cowl - 0.1, s.cowl + 0.3, x) * ss(h, h - 0.35, x); // raised middle of the bonnet
      y = Math.max(y, b);
      z += hip(x) * ss(0.2, 0.72, f) * (1 - ss(0.8, 1, f));
      for (const a of ax) {
        const d = (Math.hypot(x - a, y - s.R) - ar) / 0.12;
        if (d > -0.05 && d < 1) z += 0.017 * (1 - Math.max(0, d)) ** 2; // lip round the wheel arches
      }
      return [x, y, z];
    });
  });
  const half = [outward(grid(rows))];
  // front and rear end, as seen from the side: [height, metres outwards]
  const NOSE = [
      [0, 0],
      [0.1, 0.055],
      [0.3, 0.1],
      [0.55, 0.095],
      [0.72, 0.075],
      [0.9, 0.04],
      [1, 0],
    ],
    STERN = s.tuck
      ? [
          [0, 0],
          [0.08, 0.05],
          [0.16, 0.06],
          [0.24, 0.035],
          [0.74, 0.035],
          [0.88, 0.05],
          [1, 0],
        ]
      : [
          [0, 0],
          [0.14, 0.03],
          [0.27, 0.085],
          [0.43, 0.09],
          [0.5, 0.045],
          [0.74, 0.035],
          [0.88, 0.045],
          [1, 0],
        ];
  for (const [r, d, k] of [
    [rows.at(-1), 1, NOSE],
    [rows[0], -1, STERN],
  ]) {
    const y0 = r[0][1],
      y1 = r[sec.findIndex((q) => q[1] >= 1)][1],
      c = [];
    for (let i = 0; i <= 10; i++) {
      const f = i / 10;
      c.push(
        r.map((p) => {
          const q = along(k, (p[1] - y0) / (y1 - y0));
          return [p[0] + d * (q * (1 - f ** 4) + 0.05 * (1 - f * f) * Math.min(1, q * 20)), p[1], p[2] * f];
        }),
      );
    }
    half.push(outward(grid(c)));
  }
  const weld = (list) => {
    const g = mergeVertices(
      mergeGeometries(
        list.map((g) => {
          g = g.clone();
          g.deleteAttribute('normal');
          return g;
        }),
      ),
      2e-4,
    );
    g.computeVertexNormals();
    return g;
  };
  const body = weld([...half, ...half.map(mirror)]);
  body.setAttribute(
    'extra',
    new THREE.Float32BufferAttribute(Array.from({ length: body.attributes.position.count }, () => [0, -1]).flat(), 2),
  );

  // greenhouse: one loft, glazing is masked in the shader from (roofline y, section parameter)
  const y0 = s.belt - 0.03,
    bw = hw * (s.waist ?? 0.92),
    rw = hw * (s.top ?? 0.715),
    xf = s.cowl + 0.02,
    xb = s.tail - 0.02;
  const line = (x, ax_, ay, bx, by) => ay + ((x - ax_) * (by - ay)) / (bx - ax_);
  const roof = (x) => {
    const mid = (s.front + s.back) / 2 + 0.15,
      cr = s.H - 0.045 * ((x - mid) / 1.1) ** 2;
    return Math.max(
      y0,
      smin(smin(line(x, xf, y0, s.front, s.H + 0.02), cr, 0.09), line(x, xb, s.boot - 0.05, s.back, s.H + 0.01), 0.08),
    );
  };
  const gx = [],
    gn = hi ? (LOW ? 70 : 130) : LOW ? 22 : 44;
  for (let i = 0; i <= gn; i++)
    gx.push(lerp(xb, xf, 0.5 - 0.5 * Math.cos((i / gn) * Math.PI) * 0.35 - 0.325 * (1 - (2 * i) / gn)));
  const ex = [],
    gr = gx.map((x) => {
      const Y = roof(x),
        row = [],
        n = hi ? (LOW ? 22 : 36) : LOW ? 10 : 18,
        plan = 1 - 0.1 * ss(0.1, xf + 0.1, x) - 0.12 * ss(-0.9, xb, x);
      for (let j = 0; j <= n; j++) {
        const a = ((j / n) * Math.PI) / 2,
          c = Math.cos(a) ** (s.curve ?? 0.3),
          sy = Math.sin(a) ** 0.42,
          y = y0 + (Y - y0) * sy,
          w = lerp(bw, rw, clamp((y - y0) / (s.H - y0), 0, 1)) * plan;
        row.push([x, y, w * (j === n ? 0 : c)]);
        ex.push(Y, j / n);
      }
      return row;
    });
  const cab = outward(grid(gr));
  cab.setAttribute('extra', new THREE.Float32BufferAttribute(ex, 2));
  const cabM = mirror(cab);
  const shell = [body, cab, cabM].map((g) => (g.index ? g.toNonIndexed() : g));
  G.shell = mergeGeometries(shell);

  if (s.tuck)
    // the floor ends at the rear axle and rises behind it, which leaves the tyres in view from behind
    G.dark.push(
      box(h - 0.25 - ax[1], 0.1, s.W - 0.42, (h - 0.25 + ax[1]) / 2, 0.27, 0),
      box(s.L - 0.75, 0.3, s.W - 0.64, 0, 0.4 + s.tuck + 0.07, 0),
      box(0.5, 0.26, s.W - 0.34, ax[1] - 0.7, 0.33 + s.tuck + 0.13, 0), // closes the bumper from below
      box(0.62, 0.04, s.W - 0.72, 0, 0, 0)
        .rotateZ(-0.24)
        .translate(ax[1] - 0.3, 0.345, 0),
    );
  else G.dark.push(box(s.L - 0.5, 0.1, s.W - 0.42, 0, 0.27, 0), box(s.L - 0.75, 0.42, s.W - 0.64, 0, 0.5, 0));
  const paint = (g, tag = [0, -1]) => {
      g = strip(g);
      g.setAttribute(
        'extra',
        new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => tag).flat(), 2),
      );
      G.shell = mergeGeometries([G.shell, g]);
    },
    warp = (g, f) => {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(p.getX(i), p.getY(i), p.getZ(i)));
      g.computeVertexNormals();
      return g;
    };
  if (type !== 'sedan' && type !== 'fastback')
    // roof spoiler over the rear screen; the shader makes its trailing half gloss black
    paint(
      warp(new THREE.BoxGeometry(0.34, 0.032, rw * 1.86, 4, 1, 14), (x, y, z) => [
        x * (1 - 0.35 * (z / rw) ** 2) + s.back - 0.1,
        y * (x < -0.1 ? 0.7 : 1) + s.H - 0.052 - 0.05 * (z / rw) ** 2 + 0.03 * x,
        z,
      ]),
      [9, 0.9],
    );
  if (hi)
    G.dark.push(
      warp(new THREE.BoxGeometry(0.15, 0.06, 0.036, 6, 3, 2), (x, y, z) => {
        const t = (y + 0.03) / 0.06;
        return [x * (1 - 0.72 * t) - 0.04 * t + s.back + 0.24, y + s.H - 0.005, z * (1 - 0.6 * t)];
      }),
    ); // shark fin aerial
  for (const z of [1, -1]) {
    // wing mirror: rounded in front, flat glass behind
    const mx = s.cowl - 0.36,
      my = s.belt + 0.1;
    G.dark.push(
      warp(new THREE.SphereGeometry(1, hi ? 28 : 12, hi ? 18 : 8), (a, b, c) => [
        mx + Math.max(a, -0.12) * 0.115,
        my + Math.sign(b) * Math.abs(b) ** 0.8 * (0.066 - 0.012 * Math.max(0, a)) - 0.022 * Math.max(0, -c * z),
        z * (hw + 0.09) + Math.sign(c) * Math.abs(c) ** 0.75 * 0.118,
      ]),
      box(0.05, 0.03, 0.2, mx + 0.02, s.belt + 0.03, z * (hw - 0.03)),
    );
    G.dark.push(box(s.wb - 2 * ar - 0.02, 0.07, 0.05, ax[0] - s.wb / 2, sill(0) + 0.015, z * hw * 0.935));
    if (hi) {
      G.chrome.push(box(0.006, 0.1, 0.17, mx - 0.018, my, z * (hw + 0.09)));
      for (const x of [s.doors[0] + 0.2, s.doors[1] + 0.08])
        paint(
          new THREE.CapsuleGeometry(0.0165, 0.17, 6, 12)
            .rotateZ(Math.PI / 2)
            .scale(1, 1, 0.8)
            .translate(x, s.belt - 0.155, z * (width(x) + hip(x) + 0.008)),
        );
      G.chrome.push(
        new THREE.CylinderGeometry(0.04, 0.043, 0.09, 24, 1, true)
          .rotateZ(Math.PI / 2)
          .scale(1, 0.8, 1.5)
          .translate(-h + 0.022, 0.33 + (s.tuck ?? 0), z * 0.5),
      );
    }
  }
  const badge = (x, y, r = hi ? 0.053 : 0.043) =>
    new THREE.CylinderGeometry(r, r, 0.014, 28).rotateZ(Math.PI / 2).translate(x, y, 0);
  G.chrome.push(badge(h + 0.094, s.hood - 0.115), badge(-h - 0.094, s.boot - 0.155));
  const out = { shell: G.shell, dark: merge(G.dark), chrome: merge(G.chrome) };
  if (!hi) {
    const w = wheelGeometry(s.R, false),
      t = [],
      r = [];
    for (const x of ax)
      for (const z of [1, -1]) {
        const f = (g) => {
          g = g.clone();
          if (z < 0) g.rotateY(Math.PI);
          return g.translate(x, s.R, z * (hw - 0.13));
        };
        t.push(f(w.tyre));
        r.push(f(w.rim));
      }
    out.dark = merge([out.dark, ...t]);
    out.chrome = merge([out.chrome, ...r]);
  }
  return out;
}

export const MATS = {
  dark: new THREE.MeshStandardMaterial({ color: 0x101011, roughness: 0.7 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xb4b8bc, metalness: 0.45, roughness: 0.3 }),
};
/** Clear-coated paint; glass, lamps, grille and shut lines are carved out by position. */
export function shellMaterial(type, color = 0xffffff) {
  const s = SPECS[type],
    u = { uHead: { value: 0 }, uTail: { value: 0 } },
    f = (v) => v.toFixed(4),
    m = new THREE.MeshPhysicalMaterial({
      color,
      metalness: 0.4,
      roughness: 0.4,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      side: THREE.DoubleSide,
    });
  m.defines = { ...m.defines, ...(LOW ? {} : { AROUND: '' }), RIGID: '' };
  m.onBeforeCompile = (q) => {
    Object.assign(q.uniforms, u, AROUND);
    q.vertexShader =
      'attribute vec2 extra, aSig; varying vec2 vEx, vSig; varying vec3 vL;\n' +
      q.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvEx = extra; vL = position; vSig = aSig;',
      );
    q.fragmentShader =
      `varying vec2 vEx, vSig; varying vec3 vL; uniform float uHead, uTail;
      #ifdef AROUND
      uniform samplerCube uAround; uniform float uAroundOn;
      #endif
      vec3 carGlow = vec3(0.); float carRough = -1.;
      float gt(float a, float b){ float w = fwidth(a) * .7 + 1e-5; return smoothstep(b - w, b + w, a); }
      float seam(float a, float b){ float w = max(fwidth(a), .0035); return (1. - smoothstep(w * .5, w * 1.2, abs(a - b))) * min(1., .0035 / w); }\n` +
      q.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
      { vec3 col = diffuseColor.rgb; float az = abs(vL.z), x = vL.x, y = vL.y, h = ${f(s.L / 2)}, hood = ${f(s.hood)}, boot = ${f(s.boot)}, belt = ${f(s.belt)};
        if (vEx.y >= 0.) { // greenhouse
          float side = 1. - gt(vEx.y, .56), over = vEx.x - y, sillY = belt + .02 + (.6 - x) * .012;
          float edge = ${f(s.pane)} + (y - belt) * ${f(s.lean)};
          float sg = side * gt(y, sillY) * gt(over, .05 + .085 * smoothstep(${f(s.front - 0.15)}, ${f(s.front + 0.35)}, x)) * gt(x, edge);
          float post = max(1. - gt(abs(x - ${f(s.doors[0])} + (y - belt) * .05), .042), 1. - gt(abs(x - ${f(s.doors[1])} - (y - belt) * .3), .03));
          float back = 1. - gt(x, ${f(s.back - 0.05)});
          float fr = max(gt(x, ${f(s.front + 0.04)}) * gt(y, belt + .012) * gt(vEx.y, .63), back * gt(y, boot + .035) * gt(vEx.y, .585));
          float g = clamp(sg + fr, 0., 1.); col = mix(col, vec3(.010,.012,.013), g); if (g > .5) carRough = post * side > .5 ? .22 : .03;
          float rim = side * gt(y, sillY - .02) * gt(over, .036 + .085 * smoothstep(${f(s.front - 0.15)}, ${f(s.front + 0.35)}, x)) * gt(x, edge - .03) * (1. - sg); col = mix(col, vec3(.012), rim); if (rim > .5) carRough = .25;
          float third = back * step(vEx.x, 5.) * gt(y, ${f(s.H - 0.115)}) * (1. - gt(y, ${f(s.H - 0.095)})) * (1. - gt(az, .15)); col = mix(col, vec3(.2, .01, .01), third); carGlow += third * vec3(1., .03, .02) * vSig.x * 5. + third * vec3(1., .03, .02) * step(1.5, uTail) * uTail;
          float wipe = back * step(vEx.x, 5.) * (1. - gt(abs(y - boot - .075 - az * .05), .006)) * step(0., vL.z + .02) * (1. - gt(vL.z, .36)); col = mix(col, vec3(.03), wipe); if (wipe > .5) carRough = .7;
        } else {
          float dk = 0., front = h - x, rear = h + x;
          // shut lines
          float sd = gt(az, .62) * gt(y, ${f(0.29 + s.R - 0.33)}), ra = ${f(axles(s)[1])}, rq = ${f(s.R + 0.1)};
          float rs = y > ${f(s.R + 0.42)} ? ${f(s.doors[1] - 0.17)} + (belt - y) * .2 : ra + sqrt(max(0., rq * rq - (y - ${f(s.R)}) * (y - ${f(s.R)})));
          dk = max(dk, sd * max(seam(x, ${f(s.cowl - 0.12)} + max(0., .6 - y) * .1), max(seam(x, ${f(s.doors[0])}), seam(x, rs))) * .85);
          dk = max(dk, sd * step(0., vL.z) * step(rear, 1.) * seam(length(max(abs(vec2(rear - .62, y - belt + .13)) - .045, 0.)), .028) * .7); // fuel flap
          dk = max(dk, seam(az, ${f(s.W / 2)} * .83 - max(0., x - ${f(s.cowl)}) * .13) * gt(x, ${f(s.cowl)}) * gt(y, hood - .04) * .85);
          float bk = 1. - gt(x, -h + .22);
          dk = max(dk, bk * gt(y, ${f((s.plate ?? 0.7) - 0.08)}) * seam(az, .66) * .85);
          dk = max(dk, bk * (1. - gt(az, .66)) * seam(y, ${f((s.plate ?? 0.7) - 0.075)}) * .9);
          col = mix(col, vec3(.01), dk); if (dk > .4) carRough = .8;
          float grip = sd * max(1. - gt(length(vec2((x - ${f(s.doors[0] + 0.2)}) * .55, y - belt + .165)), .045), 1. - gt(length(vec2((x - ${f(s.doors[1] + 0.08)}) * .55, y - belt + .165)), .045)); col *= 1. - grip * .55;
          float cowl = gt(x, ${f(s.cowl - 0.06)}) * (1. - gt(x, ${f(s.cowl + 0.07)})) * gt(y, belt - .06) * (1. - gt(az, ${f(s.W * 0.42)})); col = mix(col, vec3(.012), cowl); if (cowl > .5) carRough = .8;
          // nose: six-sided grille, lower intake, side intakes
          float nose = gt(x, h - .2), gy = y - hood + .16;
          float gr = nose * (1. - gt(az, .43 - abs(gy + .015) * 1.1)) * gt(gy, -.115) * (1. - gt(gy, .085));
          float frame = nose * (1. - gt(az, .45 - abs(gy + .015) * 1.1)) * gt(gy, -.13) * (1. - gt(gy, .1)) * (1. - gr);
          float low = gt(x, h - .3) * gt(y, .27) * (1. - gt(y, .4)) * (1. - gt(az, .5 - (y - .27) * .5));
          float fog = gt(x, h - .45) * gt(az, .57 + (y - .3) * .2) * gt(y, .3) * (1. - gt(y, .47 - (az - .57) * .35)) * (1. - gt(az, .8));
          float bars = smoothstep(.25, .5, abs(fract(y * 30. + az * .0) - .5)) * smoothstep(.1, .3, abs(fract(az * 26.) - .5)); float hole = max(max(gr, low), fog);
          col = mix(col, mix(vec3(.006), vec3(.05), bars), hole); if (hole > .5) carRough = .4; col = mix(col, vec3(.3), frame); if (frame > .5) carRough = .16;
          // headlamps: wedge that sweeps back along the wing, light line along its lower edge
          float yl = hood - .035 + front * .2, lb = hood - .165 + max(0., front - .1) * .6, hl = step(front, .62) * gt(az, .4) * gt(y, lb) * (1. - gt(y, yl));
          if (hl > .01) { float up = y - lb, dn = yl - y; vec3 L = vec3(.035,.038,.042); float cells = 0.;
            for (int i = 0; i < 3; i++) { vec2 c = vec2(az - .5 - float(i) * .085, y - hood + .083 - float(i) * .008); cells = max(cells, (1. - smoothstep(.026, .031, max(abs(c.x), abs(c.y) * 1.3)))); }
            float drl = max(1. - smoothstep(.009, .015, abs(up - .018)), (1. - smoothstep(.009, .014, abs(az - .425 - up * .25))) * step(.012, up));
            float rib = smoothstep(.2, .45, abs(fract(dn * 38.) - .5)) * .06; col = mix(col, L + rib + cells * .5 + drl * .65, hl); carRough = .04;
            carGlow += hl * vec3(1., .96, .9) * (drl * (.75 + uHead * 3.4) + cells * uHead * 16.); }
          // tail lamps, joined by a light bar
          float tb = boot - .1, ta = boot - .235 + max(0., rear - .1) * .28, tl = step(rear, .5) * gt(az, .36) * gt(y, ta) * (1. - gt(y, tb));
          float bar = (1. - gt(x, -h + .12)) * (1. - gt(az, .38)) * gt(y, boot - .172) * (1. - gt(y, boot - .152));
          float seat = (1. - gt(x, -h + .12)) * (1. - gt(az, .38)) * gt(y, boot - .19) * (1. - gt(y, boot - .135)) * (1. - bar); col = mix(col, vec3(.02,.004,.005), seat); if (seat > .5) carRough = .4;
          if (tl + bar > .01) { float e = max(1. - smoothstep(.007, .013, abs(y - ta - .024)), 1. - smoothstep(.007, .013, abs(tb - y - .024))); float fill = smoothstep(ta, tb, y);
            float k = max(tl, bar); col = mix(col, mix(vec3(.09,.004,.006) + fill * vec3(.16,.004,.006), vec3(.5,.012,.014), max(e * .8, bar)), k); carRough = bar > .5 ? .4 : .06; carGlow += k * vec3(1., .03, .02) * ((uTail + vSig.x * 4.) * (.3 + fill * .35 + e * 1.8 + bar) + .02 + e * .1); }
          float ind = abs(vSig.y) * step(0., vL.z * vSig.y) * gt(az, .6) * (step(front, .5) * gt(y, lb) * (1. - gt(y, lb + .04)) + step(rear, .45) * gt(y, ta) * (1. - gt(y, ta + .045))); carGlow += ind * vec3(9., 3.4, .15); // indicators
          // plate recess, black diffuser with fins, reflectors, sill
          float rec = bk * (1. - gt(az, .3)) * gt(y, ${f((s.plate ?? 0.7) - 0.068)}) * (1. - gt(y, ${f((s.plate ?? 0.7) + 0.068)})); col *= 1. - rec * .6;
          float dif = (1. - gt(x, -h + .35)) * (1. - gt(y, ${f(0.385 + (s.tuck ?? 0) * 0.9)} - gt(az, .62) * ${f(s.tuck ? 0.03 : 0.1)})); float sk = 1. - gt(y, ${f(0.235 + s.R - 0.33)}); float b2 = max(dif, sk);
          col = mix(col, vec3(.014) + dif * .02 * smoothstep(.4, .5, abs(fract(az * 7.) - .5)), b2); if (b2 > .5) carRough = .6;
          float refl = bk * gt(az, .5) * (1. - gt(az, .68)) * gt(y, ${f(0.44 + (s.tuck ?? 0) * 0.8)}) * (1. - gt(y, ${f(0.465 + (s.tuck ?? 0) * 0.8)})); col = mix(col, vec3(.4, .01, .01), refl); if (refl > .5) carRough = .15;
        }
        if (!gl_FrontFacing) { col = vec3(.008); carRough = .95; carGlow = vec3(0.); } // inside of the panels, seen through the wheel arches
        diffuseColor.rgb = col; }`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nif (carRough >= 0.) roughnessFactor = carRough;',
        )
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\nif (carRough >= 0.) metalnessFactor = 0.;',
        )
        .replace(
          '#include <lights_physical_fragment>',
          '#include <lights_physical_fragment>\nif (carRough >= 0.) material.clearcoat = 0.;',
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance += carGlow;',
        )
        .replace(
          '#include <lights_fragment_maps>',
          `#include <lights_fragment_maps>
      #ifdef AROUND
      if (uAroundOn > 0.) { // the houses around, drawn from where the player is (reflections.js)
        vec3 rw = inverseTransformDirection(reflect(-geometryViewDir, geometryClearcoatNormal), viewMatrix);
        float up = saturate(1. - dot(geometryViewDir, geometryClearcoatNormal)); vec3 seen = textureLod(uAround, rw, carRough > .1 ? 3. : 0.).rgb * uAroundOn;
        seen *= mix(1., mix(.06, .7, smoothstep(.35, 1., vL.y)), smoothstep(.12, -.1, rw.y)); // the car shades the ground it mirrors
        if (carRough < 0.) clearcoatRadiance = seen * .8; else if (carRough < .3) radiance = seen * (1.1 + up * .4); }
      #endif`,
        );
  };
  m.customProgramCacheKey = () => 'shell' + type;
  m.userData.lights = u;
  return m;
}
export const SHELLS = Object.fromEntries(Object.keys(SPECS).map((t) => [t, shellMaterial(t)]));
export const COLORS = [
  '#e9eaec',
  '#17181a',
  '#8d9296',
  '#5b6066',
  '#1d3557',
  '#7d1519',
  '#c9ccce',
  '#2c3d34',
  '#0f2038',
  '#9c8f7a',
  '#34373b',
  '#b5492b',
];

/** Instanced fleet; returns setter(i, matrix, color). */
export class Fleet {
  constructor(type, n, scene) {
    const g = carGeometry(type);
    this.parts = Object.keys(g).map((k) => {
      const m = new THREE.InstancedMesh(g[k], k === 'shell' ? SHELLS[type] : MATS[k], n);
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.moves = true;
      m.frustumCulled = false;
      rigid(m);
      scene.add(m);
      return [k, m];
    });
    this.sig = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
    g.shell.setAttribute('aSig', this.sig);
  }
  signal(i, brake, side) {
    this.sig.setXY(i, brake, side);
    this.sig.needsUpdate = true;
  }
  set(i, mat, color) {
    for (const [k, m] of this.parts) {
      m.setMatrixAt(i, mat);
      m.instanceMatrix.needsUpdate = true;
      if (color && k === 'shell') m.setColorAt(i, color);
    }
  }
}

function plate(text) {
  const c = Object.assign(document.createElement('canvas'), { width: 520, height: 110 }),
    x = c.getContext('2d');
  x.fillStyle = '#f7f7f5';
  x.fillRect(0, 0, 520, 110);
  x.strokeStyle = '#111';
  x.lineWidth = 6;
  x.strokeRect(3, 3, 514, 104);
  x.fillStyle = '#123f9e';
  x.fillRect(6, 6, 42, 98);
  x.fillStyle = '#fff';
  x.font = '700 26px Arial';
  x.fillText('D', 17, 92);
  x.fillStyle = '#111';
  x.font = '700 84px "Arial Narrow", Arial';
  x.textBaseline = 'middle';
  x.fillText(text, 66, 60, 430);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 });
}
export function playerCar(color = '#7c0a11') {
  const type = 'fastback',
    s = SPECS[type],
    g = carGeometry(type, true),
    root = new THREE.Group(),
    body = new THREE.Group();
  root.add(body);
  root.userData.moves = true;
  const shell = shellMaterial(type, color),
    mats = { ...MATS, shell },
    lights = shell.userData.lights;
  for (const k in g) {
    const m = new THREE.Mesh(g[k], mats[k]);
    m.castShadow = m.receiveShadow = true;
    body.add(m);
  }
  const pm = plate('TR AG 007');
  for (const [x, y, r] of [
    [s.L / 2 + 0.158, 0.44, Math.PI / 2],
    [-s.L / 2 - 0.092, s.plate, -Math.PI / 2],
  ]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.11), pm);
    p.position.set(x, y, 0);
    p.rotation.y = r;
    body.add(p);
  }
  // the make of the car: emblems in front, behind and on the wheels, its name on the tailgate
  const make = emblem(),
    h = s.L / 2,
    sign = (w, mat, x, y, r, geo = new THREE.CircleGeometry(w / 2, 40)) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, 0);
      m.rotation.y = r;
      body.add(m);
    };
  sign(0.1, make, h + 0.1035, s.hood - 0.115, Math.PI / 2);
  sign(0.1, make, -h - 0.1035, s.boot - 0.155, -Math.PI / 2);
  sign(0, lettering(), -h - 0.0935, s.boot - 0.2235, -Math.PI / 2, new THREE.PlaneGeometry(0.36, 0.034));
  const cap = new THREE.CircleGeometry(0.036, 28).translate(0, 0, 0.0995);
  const wg = wheelGeometry(s.R, true),
    wheels = [];
  for (const x of axles(s))
    for (const z of [1, -1]) {
      const pivot = new THREE.Group(),
        spin = new THREE.Group();
      pivot.position.set(x, s.R, z * (s.W / 2 - 0.1)); // flush with the arches
      for (const [q, m] of [
        [wg.tyre, MATS.dark],
        [wg.rim, MATS.chrome],
      ]) {
        const k = new THREE.Mesh(q, m);
        if (z < 0) k.rotation.y = Math.PI;
        k.castShadow = true;
        spin.add(k);
      }
      const c = new THREE.Mesh(cap, make);
      if (z < 0) c.rotation.y = Math.PI;
      spin.add(c);
      pivot.add(spin);
      root.add(pivot);
      wheels.push({ pivot, spin, front: x > 0 });
    }
  rigid(root);
  return { root, body, wheels, lights, spec: s };
}
