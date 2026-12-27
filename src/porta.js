// Hand-modelled Porta Nigra. Local frame: +u along the gate (east tower), +v towards the city.
// Footprint follows the surveyed outline: 3 storeys to 23.1 m, west tower 4 storeys to 29.3 m, polygonal
// Romanesque choir (1150) of 19.4 m with six buttresses and a dwarf gallery. All windows are real holes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Soup, rng } from './util.js';
import { uniforms } from './city.js';
import { LOW } from './quality.js';

export const THETA = (33.1 * Math.PI) / 180;
const Y = [0, 9.2, 16.2, 23.1, 29.3],
  TILE = 5.2;
const cs = Math.cos(THETA),
  sn = Math.sin(THETA);
export const toWorld = (u, v) => [u * cs - v * sn, u * sn + v * cs];

const line = (a, b, bays) => {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
    dx = (b[0] - a[0]) / L,
    dz = (b[1] - a[1]) / L;
  return { L, bays, line: true, at: (s, d) => [a[0] + dx * s + dz * d, a[1] + dz * s - dx * d], n: () => [dz, 0, -dx] };
};
const arc = (c, r, a0, a1, bays) => ({
  L: r * (a1 - a0),
  bays,
  at: (s, d) => {
    const a = a0 + s / r;
    return [c[0] + Math.cos(a) * (r + d), c[1] + Math.sin(a) * (r + d)];
  },
  n: (s) => {
    const a = a0 + s / r;
    return [Math.cos(a), 0, Math.sin(a)];
  },
});

export function buildPorta(T) {
  const S = new Soup(),
    D = new Soup(),
    geos = [],
    W = [1, 1, 1];
  const P = (seg, s, y, d) => {
    const q = seg.at(s, d);
    return [q[0], y, q[1]];
  };

  /** One bay of wall with an optional real, recessed arched opening. */
  const bay = (seg, s0, s1, y0, y1, win) => {
    const mid = (s0 + s1) / 2,
      w = win ? win.w / 2 : 0,
      xs = new Set([s0, s1]);
    const N = 28;
    for (let i = 0; i <= N; i++) {
      xs.add(s0 + ((s1 - s0) * i) / N);
      if (win) xs.add(mid - w + (2 * w * i) / N);
    }
    const x = [...xs].sort((a, b) => a - b),
      top = (s) => win.spring + Math.sqrt(Math.max(0, w * w - (s - mid) ** 2));
    const q = (a, b, ya, yb, ya2 = ya, yb2 = yb) => {
      // front facing strip a..b
      if (Math.max(yb - ya, yb2 - ya2) < 1e-3) return;
      const na = seg.n(a),
        nb = seg.n(b),
        A = P(seg, a, ya, 0),
        B = P(seg, b, ya2, 0),
        A2 = P(seg, a, yb, 0),
        B2 = P(seg, b, yb2, 0);
      const t = (s, y) => [s / TILE, y / TILE];
      S.v(B, nb, t(b, ya2), W);
      S.v(A, na, t(a, ya), W);
      S.v(A2, na, t(a, yb), W);
      S.v(B, nb, t(b, ya2), W);
      S.v(A2, na, t(a, yb), W);
      S.v(B2, nb, t(b, yb2), W);
    };
    const depth = win?.depth ?? 0.95;
    for (let i = 1; i < x.length; i++) {
      const a = x[i - 1],
        b = x[i];
      if (b - a < 1e-4) continue;
      const m = (a + b) / 2;
      if (!win || Math.abs(m - mid) > w) {
        q(a, b, y0, y1);
        continue;
      }
      q(a, b, y0, win.sill);
      q(a, b, top(a), y1, top(b), y1);
      const t = [
          [a / TILE, 0],
          [b / TILE, 0],
          [b / TILE, depth / TILE],
          [a / TILE, depth / TILE],
        ],
        g = [0.72, 0.72, 0.72];
      S.quad(
        P(seg, a, win.sill, 0),
        P(seg, a, win.sill, -depth),
        P(seg, b, win.sill, -depth),
        P(seg, b, win.sill, 0),
        [t[0], t[3], t[2], t[1]],
        g,
        [0, 0],
        [0, 1, 0],
      );
      S.quad(
        P(seg, a, top(a), -depth),
        P(seg, a, top(a), 0),
        P(seg, b, top(b), 0),
        P(seg, b, top(b), -depth),
        [t[3], t[0], t[1], t[2]],
        g,
      );
      if (!win.open)
        D.quad(
          P(seg, b, win.sill, -depth),
          P(seg, a, win.sill, -depth),
          P(seg, a, top(a), -depth),
          P(seg, b, top(b), -depth),
          t,
          W,
        );
    }
    if (win?.open)
      for (let i = 1; i < x.length; i++) {
        // the wall seen from inside
        const a = x[i - 1],
          b = x[i];
        if (b - a < 1e-4) continue;
        const g = [0.5, 0.5, 0.5],
          f = (y1a, y1b, y2a, y2b) => {
            const n = seg.n((a + b) / 2).map((v) => -v);
            S.quad(
              P(seg, a, y1a, -depth),
              P(seg, b, y1b, -depth),
              P(seg, b, y2b, -depth),
              P(seg, a, y2a, -depth),
              [
                [a / TILE, y1a / TILE],
                [b / TILE, y1b / TILE],
                [b / TILE, y2b / TILE],
                [a / TILE, y2a / TILE],
              ],
              g,
              [0, 0],
              n,
            );
          };
        if (Math.abs((a + b) / 2 - mid) > w) f(y0, y0, y1, y1);
        else {
          f(y0, y0, win.sill, win.sill);
          f(top(a), top(b), y1, y1);
        }
      }
    if (win)
      for (const [s, k] of [
        [mid - w, 1],
        [mid + w, -1],
      ]) {
        const a = P(seg, s, win.sill, 0),
          b = P(seg, s, win.sill, -depth),
          c = P(seg, s, win.spring, -depth),
          d = P(seg, s, win.spring, 0);
        const t = [
          [0, 0],
          [depth / TILE, 0],
          [depth / TILE, (win.spring - win.sill) / TILE],
          [0, (win.spring - win.sill) / TILE],
        ];
        const n = seg.n(s),
          nn = [-n[2] * k, 0, n[0] * k],
          g = [0.75, 0.75, 0.75]; // along +s
        k > 0 ? S.quad(b, a, d, c, [t[1], t[0], t[3], t[2]], g, [0, 0], nn) : S.quad(a, b, c, d, t, g, [0, 0], nn);
      }
  };
  /** Horizontal moulding following a path. */
  const band = (seg, y0, y1, d, k = 1) => {
    const e = seg.line ? d : 0,
      n = seg.line ? 1 : 64,
      c = [k, k, k];
    for (let i = 0; i < n; i++) {
      const a = -e + ((seg.L + 2 * e) * i) / n,
        b = -e + ((seg.L + 2 * e) * (i + 1)) / n,
        ta = a / TILE,
        tb = b / TILE,
        h = (y1 - y0) / TILE;
      S.quad(
        P(seg, b, y0, d),
        P(seg, a, y0, d),
        P(seg, a, y1, d),
        P(seg, b, y1, d),
        [
          [tb, 0],
          [ta, 0],
          [ta, h],
          [tb, h],
        ],
        c,
      );
      S.quad(
        P(seg, b, y1, d),
        P(seg, a, y1, d),
        P(seg, a, y1, 0),
        P(seg, b, y1, 0),
        [
          [tb, 0],
          [ta, 0],
          [ta, 0.15],
          [tb, 0.15],
        ],
        c,
        [0, 0],
        [0, 1, 0],
      );
      S.quad(
        P(seg, b, y0, 0),
        P(seg, a, y0, 0),
        P(seg, a, y0, d),
        P(seg, b, y0, d),
        [
          [tb, 0],
          [ta, 0],
          [ta, 0.15],
          [tb, 0.15],
        ],
        [k * 0.7, k * 0.7, k * 0.7],
        [0, 0],
        [0, -1, 0],
      );
      if (seg.line)
        for (const [s, o] of [
          [a, -1],
          [b, 1],
        ]) {
          const q = [P(seg, s, y0, 0), P(seg, s, y0, d), P(seg, s, y1, d), P(seg, s, y1, 0)];
          if (o > 0) q.reverse();
          S.quad(
            ...q,
            [
              [0, 0],
              [0.1, 0],
              [0.1, h],
              [0, h],
            ],
            c,
          );
        }
    }
  };
  const push = (g, tint = 1) => {
    g = g.index ? g.toNonIndexed() : g;
    const n = g.attributes.position.count;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(tint), 3));
    g.setAttribute('extra', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    geos.push(g);
  };
  const boxUV = (g) => {
    g = g.index ? g.toNonIndexed() : g;
    const p = g.attributes.position,
      n = g.attributes.normal,
      t = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const [ax, ay, az] = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs);
      if (ay > ax && ay > az) t.setXY(i, p.getX(i) / TILE, p.getZ(i) / TILE);
      else t.setXY(i, (ax > az ? p.getZ(i) : p.getX(i)) / TILE, p.getY(i) / TILE);
    }
    return g;
  };
  const column = (seg, s, y0, y1) => {
    const [u, v] = seg.at(s, 0.08),
      top = y1 - 1.2,
      h = top - y0 - 1.1;
    const c = new THREE.CylinderGeometry(0.4, 0.45, h, 14, 1);
    const t = c.attributes.uv;
    for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * 0.5 + s / 7, (t.getY(i) * h) / TILE);
    push(c.translate(u, y0 + 0.6 + h / 2, v), 1.05);
    const n = seg.n(s),
      ry = Math.atan2(n[0], n[2]);
    for (const [w, hh, y] of [
      [1.12, 0.36, y0 + 0.18],
      [0.98, 0.26, y0 + 0.48],
      [1.0, 0.22, top - 0.36],
      [1.14, 0.28, top - 0.12],
    ])
      push(
        boxUV(new THREE.BoxGeometry(w, hh, w))
          .rotateY(ry)
          .translate(u, y, v),
        1,
      );
  };
  const storey = (seg, f, win, cols = true) => {
    const y0 = Y[f],
      y1 = Y[f + 1],
      w = seg.L / seg.bays;
    for (let i = 0; i < seg.bays; i++) {
      bay(
        seg,
        i * w,
        (i + 1) * w,
        y0,
        y1,
        win && { w: Math.min(1.62, w * 0.56), sill: y0 + 1.15, spring: y1 - 2.75, open: true, depth: 0.95 },
      );
    }
    if (cols) for (let i = 0; i <= seg.bays; i++) column(seg, Math.min(seg.L - 0.12, Math.max(0.12, i * w)), y0, y1);
    band(seg, y1 - 1.2, y1 - 0.75, 0.42);
    band(seg, y1 - 0.75, y1 - 0.35, 0.36, 0.9);
    band(seg, y1 - 0.35, y1 + 0.02, 0.82, 1.08);
    band(seg, y0, y0 + 0.3, 0.5, 0.95);
  };

  const west = [
    line([-19, 10.2], [-19, -6], 6),
    arc([-13.95, -6], 5.05, Math.PI, 2 * Math.PI, 5),
    line([-8.9, -6], [-8.9, 10.2], 6),
    line([-8.9, 10.2], [-19, 10.2], 3),
  ];
  const east = [
    line([7.8, 10.1], [7.8, -6], 6),
    arc([12.3, -6], 4.5, Math.PI, 2 * Math.PI, 5),
    line([16.8, -6], [16.8, 10.1], 6),
    line([16.8, 10.1], [7.8, 10.1], 3),
  ];
  for (const s of west) for (let f = 0; f < 4; f++) storey(s, f, f > 0);
  for (const s of east) for (let f = 0; f < 3; f++) storey(s, f, f > 0);
  const curtains = [
    line([-8.9, -6.54], [7.8, -6.54], 6),
    line([7.8, 8.7], [-8.9, 8.7], 6),
    line([7.8, -2.5], [-8.9, -2.5], 6),
    line([-8.9, 4.45], [7.8, 4.45], 6),
  ];
  curtains.forEach((s) => {
    for (const f of [1, 2]) storey(s, f, true);
    band(s, Y[1] - 1.2, Y[1] - 0.35, 0.4);
    band(s, Y[1] - 0.35, Y[1] + 0.02, 0.82, 1.08);
  });
  // columns flanking the gateways
  for (const s of curtains.slice(0, 2)) for (const k of [0.35, 8.35, 16.35]) column(s, k, 0, Y[1]);

  // the two real gateways, front and back
  for (const v of [-6.54, 4.45]) {
    const sh = new THREE.Shape(
      [
        [-8.9, 0],
        [7.8, 0],
        [7.8, Y[1]],
        [-8.9, Y[1]],
      ].map((p) => new THREE.Vector2(...p)),
    );
    for (const u of [-4.55, 2.65]) {
      const h = new THREE.Path();
      h.moveTo(u - 2, 0.0001);
      h.lineTo(u + 2, 0.0001);
      h.lineTo(u + 2, 4.7);
      h.absarc(u, 4.7, 2, 0, Math.PI, false);
      h.lineTo(u - 2, 0.0001);
      sh.holes.push(h);
    }
    push(
      boxUV(
        new THREE.ExtrudeGeometry(sh, { depth: v < 0 ? 4.04 : 4.25, bevelEnabled: false, curveSegments: 20 }).translate(
          0,
          0,
          v,
        ),
      ),
    );
  }
  // flat tops
  const cap = (pts, y) => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], -p[1]))))
      .rotateX(-Math.PI / 2)
      .translate(0, y, 0);
    push(boxUV(g), 0.9);
  };
  const tower = (t) => [
    ...t.slice(0, 1).map((s) => s.at(0, 0)),
    ...Array.from({ length: 21 }, (_, i) => t[1].at((t[1].L * i) / 20, 0)),
    t[2].at(t[2].L, 0),
  ];
  cap(tower(west), Y[4]);
  cap(tower(east), Y[3]);
  for (const [a, b] of [
    [-6.54, -2.5],
    [4.45, 8.7],
  ])
    cap(
      [
        [-8.9, a],
        [7.8, a],
        [7.8, b],
        [-8.9, b],
      ],
      Y[3],
    );

  // floors of the galleries and towers, seen through the windows
  for (const f of [1, 2]) {
    cap(tower(west), Y[f]);
    cap(tower(east), Y[f]);
    for (const [a, b] of [
      [-6.54, -2.5],
      [4.45, 8.7],
    ])
      cap(
        [
          [-8.9, a],
          [7.8, a],
          [7.8, b],
          [-8.9, b],
        ],
        Y[f],
      );
  }
  cap(tower(west), Y[3]);

  // never-dressed ground storey: rough bosses left standing on the blocks
  const br = rng(12);
  for (const seg of [...west, ...east])
    for (let i = 0; i < (LOW ? 26 : 70); i++) {
      const q = br() * seg.L,
        y = 0.3 + Math.floor(br() * 13) * 0.6,
        [u, v] = seg.at(q, 0.02),
        n = seg.n(q);
      push(
        boxUV(new THREE.BoxGeometry(0.5 + br() * 0.8, 0.5, 0.1 + br() * 0.16))
          .rotateY(Math.atan2(n[0], n[2]))
          .translate(u, y, v),
        0.8 + br() * 0.35,
      );
    }

  // ---- choir: five walls between six buttresses, frieze, arched windows, dwarf gallery under a copper roof
  const AC = [19.2, 1.2],
    AR = 5.5,
    ANG = [-82, -50, -15, 20, 53.5, 78].map((a) => (a * Math.PI) / 180),
    LIGHT = 1.42,
    pt = (a, r) => [AC[0] + Math.cos(a) * r, AC[1] + Math.sin(a) * r],
    ring0 = [[16.7, -4.6], ...ANG.map((a) => pt(a, AR)), [16.7, 7]],
    first = S.c.length;
  const orn = (seg, y, h, d) => {
    band(seg, y, y + h * 0.35, d, 1.3);
    band(seg, y + h * 0.8, y + h, d * 1.5, 1.35);
    const n = Math.max(2, Math.round(seg.L / 0.42));
    for (let i = 0; i < n; i++) {
      const [u, v] = seg.at(((i + 0.5) * seg.L) / n, d * 0.55),
        q = seg.n(0);
      push(
        new THREE.TorusGeometry(0.13, 0.05, 6, 10).rotateY(Math.atan2(q[0], q[2])).translate(u, y + h * 0.58, v),
        1.35,
      );
    }
  };
  for (let i = 1; i < ring0.length; i++) {
    const seg = line(ring0[i - 1], ring0[i], 1),
      end = i === 1 || i === ring0.length - 1;
    if (seg.L < 0.3) continue;
    bay(seg, 0, seg.L, 0, 9.4, i === 1 ? { w: 2.1, sill: 0.35, spring: 5.2, depth: 0.55 } : null);
    bay(seg, 0, seg.L, 9.4, 17, end ? null : { w: 1.3, sill: 10.9, spring: 13, depth: 0.7 });
    band(seg, 0, 0.9, 0.22, 1.2);
    orn(seg, 9.1, 0.75, 0.16);
    orn(seg, 16.4, 0.7, 0.18);
    if (!end) {
      const m = seg.L / 2,
        [u, v] = seg.at(m, 0.02),
        n = seg.n(0),
        ry = Math.atan2(n[0], n[2]);
      push(new THREE.TorusGeometry(0.98, 0.13, 10, 28, Math.PI).rotateY(ry).translate(u, 13, v), 1.35);
      for (const k of [-0.98, 0.98]) {
        const [cu, cv] = seg.at(m + k, 0.02);
        push(new THREE.CylinderGeometry(0.11, 0.11, 1.9, 16).translate(cu, 11.9, cv), 1.4);
        push(
          boxUV(new THREE.BoxGeometry(0.34, 0.26, 0.34))
            .rotateY(ry)
            .translate(cu, 12.95, cv),
          1.4,
        );
      }
    }
    const k = Math.max(1, Math.round(seg.L / 1.15));
    for (let j = 1; j < k; j++) {
      const [u, v] = seg.at((j * seg.L) / k, -0.15);
      push(new THREE.CylinderGeometry(0.11, 0.13, 1.5, 16).translate(u, 17.95, v), 1.3);
      push(boxUV(new THREE.BoxGeometry(0.36, 0.22, 0.36)).translate(u, 18.75, v), 1.4);
    }
    band(seg, 18.85, 19.25, 0.12, 1.25);
  }
  ANG.forEach((a, i) => {
    const edge = i === 0 || i === 5,
      [u, v] = pt(a, AR + 0.12),
      ry = Math.atan2(Math.cos(a), Math.sin(a)),
      w = edge ? 1.35 : 1.7;
    for (const [y0, y1, d, k] of [
      [0, 0.9, 1.95, 1.2],
      [0.9, 9.2, 1.7, 1.15],
      [9.2, 9.95, 1.95, 1.35],
      [9.95, 16.4, 1.55, 1.25],
      [16.4, 17.15, 1.85, 1.4],
      [18.85, 19.3, 1.85, 1.25],
    ])
      push(
        boxUV(new THREE.BoxGeometry(w + (d - 1.6) * 0.5, y1 - y0, d))
          .rotateY(ry)
          .translate(u, (y0 + y1) / 2, v),
        k,
      );
    for (const o of [-0.6, 0, 0.6])
      for (const r of [0.55]) {
        const x = u + Math.cos(a) * r - Math.sin(a) * o,
          z = v + Math.sin(a) * r + Math.cos(a) * o;
        push(new THREE.CylinderGeometry(0.12, 0.14, 1.5, 16).translate(x, 17.9, z), 1.35);
        push(
          boxUV(new THREE.BoxGeometry(0.36, 0.24, 0.36))
            .rotateY(ry)
            .translate(x, 18.72, z),
          1.4,
        );
      }
  });
  cap(ring0, 17);
  for (const q of [
    ring0.map(([u, v]) => {
      const d = Math.hypot(u - AC[0], v - AC[1]);
      return u < 17 ? [u, v] : [AC[0] + ((u - AC[0]) * (d - 1.9)) / d, AC[1] + ((v - AC[1]) * (d - 1.9)) / d];
    }),
  ])
    for (let i = 1; i < q.length; i++)
      bay(line(q[i - 1], q[i], 1), 0, Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]), 17, 18.9, null); // back wall of the gallery
  for (let i = first; i < S.c.length; i++) S.c[i] *= LIGHT;
  // stub of the church between choir and tower, with its little gable
  push(boxUV(new THREE.BoxGeometry(1.7, 17, 1.6)).translate(17.3, 8.5, -5.2), 1.3);
  {
    const g = new THREE.CylinderGeometry(0, 1.5, 1.4, 4).rotateY(Math.PI / 4).translate(17.3, 17.7, -5.2);
    push(boxUV(g), 1.3);
  }

  // ---- copper roofs with a wide overhang
  const copper = new THREE.MeshStandardMaterial({
      color: 0x6f8f7d,
      roughness: 0.65,
      metalness: 0.35,
      vertexColors: true,
    }),
    slabs = [],
    slab = (pts, y, k) => {
      const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]),
        g = new THREE.ExtrudeGeometry(
          new THREE.Shape(
            pts.map(([u, v]) => {
              const d = Math.hypot(u - c[0], v - c[1]);
              return new THREE.Vector2(c[0] + ((u - c[0]) * (d + k)) / d, -(c[1] + ((v - c[1]) * (d + k)) / d));
            }),
          ),
          { depth: 0.16, bevelEnabled: false },
        )
          .rotateX(-Math.PI / 2)
          .translate(0, y, 0),
        n = g.attributes.normal,
        c4 = new Float32Array(n.count * 3);
      for (let i = 0; i < n.count; i++) c4.fill(n.getY(i) < -0.5 ? 0.07 : 1, i * 3, i * 3 + 3);
      g.setAttribute('color', new THREE.BufferAttribute(c4, 3));
      slabs.push(g);
    };
  slab(tower(west), Y[4] + 0.02, 1.0);
  slab(tower(east), Y[3] + 0.02, 0.95);
  slab(ring0, 19.28, 0.5);
  for (const [a, b] of [
    [-7.3, -2.3],
    [4.2, 9.5],
  ])
    slab(
      [
        [-8.6, a],
        [7.5, a],
        [7.5, b],
        [-8.6, b],
      ],
      Y[3] + 0.02,
      0.05,
    );
  const slate = new THREE.Mesh(mergeGeometries(slabs), copper);

  geos.push(S.build(THREE));
  const mat = new THREE.MeshStandardMaterial({ ...T.stone, vertexColors: true, roughness: 0.95 });
  mat.normalScale.set(1.3, 1.3);
  mat.onBeforeCompile = (s) => {
    // rain-washed streaks, soot under cornices, damp base
    Object.assign(s.uniforms, { uNoise: { value: T.noise }, uLift: uniforms.uLift });
    s.vertexShader =
      'varying vec3 vL;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;');
    s.fragmentShader =
      'varying vec3 vL; uniform sampler2D uNoise; uniform float uLift;\n' +
      s.fragmentShader
        .replace(
          '#include <lights_fragment_end>',
          '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= uLift;',
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
      vec2 q = vec2(vL.x + vL.z, vL.y); float st = texture2D(uNoise, q * vec2(.11, .012)).g; float bl = texture2D(uNoise, q * .03).r;
      float roman = 1. - smoothstep(16.9, 17.6, vL.x), edge = min(abs(vL.y - 9.2), min(abs(vL.y - 16.2), min(abs(vL.y - 23.1), abs(vL.y - 29.3))));
      float black = smoothstep(.34, .66, st * .6 + bl * .45 + .16 * (1. - smoothstep(0., 1.8, edge)) - .1) * mix(.35, 1., roman); // the soot that gave the gate its name
      vec3 pale = diffuseColor.rgb * vec3(2.05, 1.72, 1.34), dark = diffuseColor.rgb * vec3(.58, .53, .5);
      diffuseColor.rgb = mix(pale, dark, black) * mix(.72, 1., smoothstep(0., 2.5, vL.y));`,
        );
  };
  const g = new THREE.Group(),
    body = new THREE.Mesh(mergeGeometries(geos), mat),
    dark = new THREE.Mesh(D.build(THREE), new THREE.MeshStandardMaterial({ color: 0x0b0a09, roughness: 1 }));
  for (const m of [body, dark, slate]) {
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  g.rotation.y = -THETA;

  // ---- collision outline (gateways stay open)
  const col = [],
    ring = (pts, closed = true) =>
      pts.forEach((p, i) => {
        if (!closed && i === pts.length - 1) return;
        col.push([...toWorld(...p), ...toWorld(...pts[(i + 1) % pts.length])]);
      });
  ring(tower(west));
  ring(tower(east));
  ring([[16.7, -4.9], ...ANG.map((a) => pt(a, AR + 0.85)), [16.7, 7.2]], false);
  for (const [a, b] of [
    [-6.54, -2.5],
    [4.45, 8.7],
  ])
    for (const [c, d] of [
      [-8.9, -6.55],
      [-2.55, 0.65],
      [4.65, 7.8],
    ])
      ring([
        [c, a],
        [d, a],
        [d, b],
        [c, b],
      ]);
  return { group: g, colliders: col };
}
