// Trier Cathedral and the Liebfrauenkirche, hand-modelled on the surveyed towers, apses and heights in OpenStreetMap.
// Local frame: origin in the middle of the west front, +x south along the front, +z west towards the Domfreihof.
import * as THREE from 'three';
import { handAngles, trierTime } from './trier-time.js';
import { Parts } from './parts.js';
import { LOW } from './quality.js';
import { uniforms } from './city.js';
import { snowCap } from './weather.js';

const O = [-69, 371.95],
  D = [-0.311, 0.9504],
  PI = Math.PI,
  SEG = LOW ? 28 : 64;
const STONE = '#cbbfab',
  WARM = '#d3c5ae',
  RED = '#a8644c',
  CREAM = '#e3d3b2',
  DARK = '#ada08c',
  PLASTER = '#d6a98a',
  GOTH = '#dccbab',
  GOTHD = '#c6b390',
  GOLD = '#e0ae3c';
const v2 = (x, y) => new THREE.Vector2(x, y);

function outline(q, w, h, pointed, g = 0) {
  // window shape, foot centre at 0,0, grown by g
  const a = w / 2 + g,
    b = -g;
  q.moveTo(-a, b);
  q.lineTo(a, b);
  if (pointed) {
    const s = h - w * 0.92;
    q.lineTo(a, s);
    q.quadraticCurveTo(a * 0.98, s + w * 0.62, 0, h + g * 1.5);
    q.quadraticCurveTo(-a * 0.98, s + w * 0.62, -a, s);
  } else {
    q.lineTo(a, h - w / 2);
    q.absarc(0, h - w / 2, a, 0, PI, false);
  }
  q.closePath();
  return q;
}
const shift = (path, x, y) => {
  const p = new THREE.Path(path.getPoints(LOW ? 6 : 10).map((k) => v2(k.x + x, k.y + y)));
  p.closePath();
  return p;
};

class Mason {
  constructor() {
    this.stone = new Parts(true);
    this.roof = new Parts(true);
    this.glass = new Parts();
    this.gold = new Parts();
    this.M = new THREE.Matrix4();
  }
  at(x, y, z, ry = 0) {
    this.M.makeRotationY(ry).setPosition(x, y, z);
    return this;
  } // +z of the wall faces direction ry
  put(g, c, to = this.stone) {
    to.add(g, c, this.M.clone());
    return this;
  }
  box(w, h, d, x, y, z, c, ry = 0, rz = 0) {
    return this.put(new THREE.BoxGeometry(w, h, d).rotateZ(rz).rotateY(ry).translate(x, y, z), c);
  }
  pane(w, h, x, y, z, pointed, bend) {
    const g = new THREE.ShapeGeometry(outline(new THREE.Shape(), w, h, pointed), 8).translate(x, y, z);
    if (bend) this.bend(g, bend);
    return this.put(g, '#59636c', this.glass);
  }
  /** Wrap a flat panel round a cylinder whose surface is at z = 0. */
  bend(g, R) {
    const p = g.attributes.position,
      n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) / R,
        r = R + p.getZ(i),
        nx = n.getX(i),
        nz = n.getZ(i),
        flat = Math.abs(nz) > 0.9;
      p.setXYZ(i, Math.sin(a) * r, p.getY(i), Math.cos(a) * r - R);
      n.setXYZ(
        i,
        flat ? Math.sin(a) * nz : nx * Math.cos(a) + nz * Math.sin(a),
        n.getY(i),
        flat ? Math.cos(a) * nz : nz * Math.cos(a) - nx * Math.sin(a),
      );
    }
    return g;
  }
  /** Wall w x h, foot centre at x, y, with real openings [{x, y, w, h, p}] cut through depth d. */
  wall(w, h, x, y, holes, c, d = 0.9, R = 0) {
    const s = new THREE.Shape([v2(-w / 2, 0), v2(w / 2, 0), v2(w / 2, h), v2(-w / 2, h)]);
    for (const o of holes) s.holes.push(shift(outline(new THREE.Path(), o.w, o.h, o.p), o.x, o.y));
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(x, y, -d),
      U = g.attributes.position,
      uv = g.attributes.uv;
    for (let i = 0; i < U.count; i++)
      uv.setXY(i, U.getX(i) + (Math.abs(g.attributes.normal.getX(i)) > 0.5 ? U.getZ(i) : 0), U.getY(i));
    g.userData.uv = true;
    this.put(R ? this.bend(g, R) : g, c);
    for (const o of holes) if (!o.open) this.pane(o.w, o.h, x + o.x, y + o.y, -d * 0.8, o.p, R);
    return this;
  }
  /** Wedge stones round an arch, alternating red and cream like the Roman and Romanesque work here. */
  stripes(x, y, w, h, t, z, n, R = 0, a = RED, b = CREAM) {
    const r = w / 2 + t / 2,
      cy = y + h - w / 2;
    for (let i = 0; i < n; i++) {
      const k = ((i + 0.5) / n) * PI,
        g = new THREE.BoxGeometry(t, (PI * r) / n + 0.03, 0.14)
          .rotateZ(k)
          .translate(x + Math.cos(k) * r, cy + Math.sin(k) * r, z);
      this.put(R ? this.bend(g, R) : g, i % 2 ? a : b);
    }
    return this;
  }
  /** Little blind arches under a cornice. */
  frieze(x0, x1, y, R = 0, c = CREAM, rise = 0) {
    const n = Math.max(1, Math.round((x1 - x0) / 0.95)),
      s = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * s,
        g = new THREE.TorusGeometry(s * 0.36, 0.085, 5, LOW ? 6 : 10, PI).translate(
          x,
          y + rise * (1 - Math.abs((2 * x) / (x1 - x0))),
          0.06,
        ),
        f = new THREE.BoxGeometry(0.16, 0.2, 0.2).translate(
          x - s / 2,
          y - 0.08 + rise * (1 - Math.abs((2 * (x - s / 2)) / (x1 - x0))),
          0.08,
        );
      this.put(R ? this.bend(g, R) : g, c);
      this.put(R ? this.bend(f, R) : f, c);
    }
    return this;
  }
  cornice(w, x, y, c = DARK, d = 0.32) {
    this.box(w + d, 0.22, d * 2, x, y, 0, c);
    return this.box(w + d * 1.8, 0.16, d * 2.8, x, y + 0.19, 0, c);
  }
  drum(r, y0, y1, c, a0 = 0, a = PI * 2, r1 = r) {
    const g = new THREE.CylinderGeometry(
        r1,
        r,
        y1 - y0,
        Math.max(6, Math.round((SEG * a) / 6.28)),
        1,
        true,
        a0,
        a,
      ).translate(0, (y0 + y1) / 2, 0),
      p = g.attributes.position,
      uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, uv.getX(i) * a * r, p.getY(i));
    g.userData.uv = true;
    return this.put(g, c);
  }
  hoop(r, y, c = DARK, t = 0.16) {
    return this.put(new THREE.TorusGeometry(r, t, 8, SEG).rotateX(PI / 2).translate(0, y, 0), c);
  }
  cone(r, y0, y1, n = SEG, r1 = 0.02, ry = 0) {
    return this.put(
      new THREE.CylinderGeometry(r1, r, y1 - y0, n).rotateY(ry).translate(0, (y0 + y1) / 2, 0),
      '#fff',
      this.roof,
    );
  }
  finial(y, k = 1) {
    this.put(new THREE.SphereGeometry(0.24 * k, 14, 10).translate(0, y, 0), GOLD, this.gold);
    this.put(new THREE.CylinderGeometry(0.035 * k, 0.05 * k, 2.2 * k, 8).translate(0, y + 1.1 * k, 0), GOLD, this.gold);
    return this.put(new THREE.BoxGeometry(0.9 * k, 0.09 * k, 0.09 * k).translate(0, y + 1.5 * k, 0), GOLD, this.gold);
  }
  /** Ridge roof along local z (or x), gables left to the walls. */
  ridge(w, l, y0, y1, along = 'z', over = 0.5) {
    const a = w / 2 + over,
      b = l / 2 + 0.15,
      h = y1 - y0,
      S = new THREE.Shape([v2(-a, -over * (h / (w / 2))), v2(0, h), v2(a, -over * (h / (w / 2)))]),
      g = new THREE.ExtrudeGeometry(S, { depth: b * 2, bevelEnabled: false }).translate(0, y0, -b);
    if (along === 'x') g.rotateY(PI / 2);
    return this.put(g, '#fff', this.roof);
  }
  /** Pointed window with stone surround, mullions and a traceried head. */
  gothic(x, y, w, h, c = '#e8d3a2', R = 0) {
    const o = outline(new THREE.Shape(), w, h, true, w * 0.13);
    o.holes.push(shift(outline(new THREE.Path(), w, h, true), 0, 0));
    const all = [new THREE.ExtrudeGeometry(o, { depth: 0.34, bevelEnabled: false, curveSegments: LOW ? 6 : 10 })],
      n = w > 2.2 ? 3 : 2,
      head = h - w * 0.95;
    for (let i = 1; i < n; i++)
      all.push(new THREE.BoxGeometry(0.1, head + 0.25, 0.16).translate(-w / 2 + (w * i) / n, head / 2 + 0.1, 0.1));
    for (let i = 0; i < n; i++)
      all.push(
        new THREE.TorusGeometry(w / n / 2 - 0.02, 0.05, 5, 10, PI).translate(-w / 2 + (w * (i + 0.5)) / n, head, 0.1),
      );
    all.push(new THREE.TorusGeometry(w * 0.2, 0.06, 6, LOW ? 12 : 22).translate(0, head + w * 0.42, 0.1));
    for (let i = 0; i < 4; i++)
      all.push(
        new THREE.TorusGeometry(w * 0.085, 0.03, 5, 10).translate(
          Math.cos(i * 1.571) * w * 0.095,
          head + w * 0.42 + Math.sin(i * 1.571) * w * 0.095,
          0.1,
        ),
      );
    for (const g of all) this.put(g.translate(x, y, 0), c);
    return this.pane(w, h, x, y, 0.04, true);
  }
}

function cathedral(m) {
  // ---- the two portal bays: striped arch, two dwarf galleries, arcaded cornice
  for (const s of [-1, 1]) {
    m.at(s * 14.3, 0, 0);
    const gal = (n, y, w, h, sp) =>
        Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * sp, y, w, h, open: true })),
      g1 = gal(4, 13.3, 1.35, 3.1, 1.75),
      g2 = gal(3, 18.2, 1.35, 2.8, 1.75);
    m.wall(10.6, 25, 0, 0, [{ x: 0, y: 0, w: 7, h: 10.4, open: true }, ...g1, ...g2], STONE, 1.5);
    m.wall(10.6, 25, 0, 0, [], DARK, 0.4);
    m.stone.list.at(-1).applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0, -2.4)); // back wall
    m.stripes(0, 0, 7, 10.4, 1.15, 0.05, 25);
    for (const o of [...g1, ...g2]) m.stripes(o.x, o.y, o.w, o.h, 0.34, 0.04, 9);
    for (const [g, k] of [
      [g1, 1.45],
      [g2, 1.2],
    ])
      for (let i = 0; i < g.length - 1; i++) {
        const x = g[i].x + 0.875;
        m.put(new THREE.CylinderGeometry(0.13, 0.15, 2.2, 14).translate(x, g[i].y + 1.05, 0.08), CREAM);
        m.box(0.44, 0.26, 0.44, x, g[i].y + 2.2, 0.08, k > 1.3 ? RED : CREAM).box(
          0.42,
          0.14,
          0.42,
          x,
          g[i].y + 0.05,
          0.08,
          CREAM,
        );
      }
    for (const q of [g1, g2]) m.box(q.length * 1.75 + 0.6, 0.2, 0.36, 0, q[0].y - 0.1, 0.1, DARK);
    m.cornice(10, 0, 12.2, DARK, 0.16).frieze(-4.9, 4.9, 23.8).cornice(10.4, 0, 24.7);
    m.at(s * 14.3, 0, -1.9)
      .stripes(0, 0, 3, 6, 0.5, 0.1, 13)
      .box(2.7, 4.1, 0.16, 0, 2.05, 0.1, '#4b3222')
      .box(0.06, 4.1, 0.2, 0, 2.05, 0.12, '#2c1d13');
    for (const x of [-0.7, 0.7]) for (const y of [0.9, 2, 3.1]) m.box(0.9, 0.8, 0.06, x, y, 0.2, '#5d4030');
    m.box(3, 0.3, 0.3, 0, 4.25, 0.12, CREAM);
    m.put(new THREE.CircleGeometry(1.45, 24, 0, PI).translate(0, 4.4, 0.1), GOLD, m.gold);
    m.at(s * 14.3, 0, 0);
    {
      const g = new THREE.BoxGeometry(11, 0.2, 3.4).rotateX(0.42).translate(0, 25.6, -1.05);
      m.put(g, '#fff', m.roof);
    }
    // ---- round stair turret
    m.at(s * 22.3, 0, 1.05);
    m.drum(3.42, 0, 1.3, DARK)
      .drum(3.28, 1.3, 14, STONE)
      .drum(3.2, 14, 24.6, WARM)
      .drum(3.12, 24.6, 32.2, STONE)
      .hoop(3.4, 1.35)
      .hoop(3.38, 14, DARK, 0.2)
      .hoop(3.3, 24.6)
      .hoop(3.28, 32, DARK, 0.24)
      .cone(3.75, 32.1, 40.2)
      .finial(40.2);
    for (const [R, y] of [
      [3.28, 13.2],
      [3.2, 23.8],
      [3.12, 31.2],
    ]) {
      m.at(s * 22.3, 0, 1.05 + 0);
      m.M.multiply(new THREE.Matrix4().makeTranslation(0, 0, R));
      m.frieze(-PI * R, PI * R, y, R);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2;
      m.at(s * 22.3 + Math.sin(a) * 3.26, 0, 1.05 + Math.cos(a) * 3.26, a)
        .box(0.5, 11.9, 0.18, 0, 7.3, 0.02, WARM)
        .box(0.45, 8.9, 0.18, 0, 19, -0.05, STONE);
      if (i % 2 === 0) {
        m.at(s * 22.3 + Math.sin(a) * 3.12, 0, 1.05 + Math.cos(a) * 3.12, a);
        for (const x of [-0.52, 0.52]) {
          m.pane(0.8, 2.1, x, 27.6, 0.06).stripes(x, 27.6, 0.8, 2.1, 0.2, 0.09, 7, 0, CREAM, STONE);
        }
        m.put(new THREE.CylinderGeometry(0.09, 0.1, 1.6, 10).translate(0, 28.4, 0.12), CREAM);
      }
    }
    for (const y of [5, 9.5, 17.5, 21]) m.at(s * 22.3 + s * 0.6, 0, 1.05 + 3.2).pane(0.3, 0.9, 0, y, 0.06);
  }
  // ---- west apse
  const R = 9.3;
  m.at(0, 0, 0);
  m.drum(R + 0.25, 0, 1.6, DARK, -PI / 2, PI).drum(R, 1.6, 8.4, STONE, -PI / 2, PI);
  const big = [-0.95, 0, 0.95],
    small = [-1.24, -0.62, 0, 0.62, 1.24];
  const band = (list, w, h, y0, y1, sill, c) => {
    const half = (w + 1.4) / 2 / R;
    let a = -PI / 2;
    for (const k of [...list, null]) {
      const e = k == null ? PI / 2 : k - half;
      if (e > a) m.at(0, 0, 0).drum(R, y0, y1, c, a, e - a);
      if (k == null) break;
      m.at(Math.sin(k) * R, 0, Math.cos(k) * R, k)
        .wall(w + 1.4, y1 - y0, 0, y0, [{ x: 0, y: sill - y0, w, h }], c, 1, R)
        .stripes(0, sill, w, h, w > 2 ? 0.55 : 0.34, 0.05, w > 2 ? 17 : 11, R);
      a = k + half;
    }
  };
  band(big, 2.5, 5.6, 8.4, 16.4, 9.2, STONE);
  band(small, 1.55, 3.1, 16.4, 24, 18.6, WARM);
  m.at(0, 0, 0)
    .hoop(R + 0.1, 8.4, DARK, 0.2)
    .hoop(R + 0.1, 16.5, DARK, 0.2)
    .hoop(R + 0.2, 24, DARK, 0.3)
    .hoop(R + 0.15, 1.6)
    .cone(R + 0.75, 24.1, 30.4, SEG, 0.3);
  m.at(0, 0, R);
  for (const y of [15.6, 23]) m.frieze((-PI / 2) * R, (PI / 2) * R, y, R);
  for (const a of [-1.42, -0.475, 0.475, 1.42])
    m.at(Math.sin(a) * R, 0, Math.cos(a) * R, a).box(0.7, 14, 0.22, 0, 8.4, 0.02, WARM);
  for (let i = 0; i < 12; i++) {
    const a = -PI / 2 + ((i + 0.5) / 12) * PI;
    m.at(0, 0, 0).put(
      new THREE.CylinderGeometry(0.035, 0.035, 11.2, 5).rotateX(-1.0).translate(0, 27.3, 5.2).rotateY(a),
      '#fff',
      m.roof,
    );
  }
  // ---- west gable between the towers
  m.at(-0.2, 0, -3);
  {
    const g = new THREE.Shape([v2(-10, 24), v2(10, 24), v2(10, 28.6), v2(0, 34), v2(-10, 28.6)]);
    m.put(new THREE.ExtrudeGeometry(g, { depth: 0.8, bevelEnabled: false }).translate(0, 0, -0.8), WARM);
  }
  for (const s of [-1, 1]) m.box(11.6, 0.45, 0.9, s * 5, 31.5, 0, DARK, 0, -s * 0.495);
  m.frieze(-8.6, 8.6, 28.2, 0, CREAM, 4.4);
  m.at(-0.2, 0, -8).ridge(20, 11, 28.6, 34, 'z', 0.2);
  // ---- main towers, real openings on all four sides
  const tower = (cx, cz, w, d, tiers, c) => {
    for (const [ry, W, off] of [
      [0, w, d / 2],
      [PI, w, d / 2],
      [PI / 2, d, w / 2],
      [-PI / 2, d, w / 2],
    ]) {
      m.at(cx + Math.sin(ry) * off, 0, cz + Math.cos(ry) * off, ry);
      for (const [y0, y1, holes] of tiers) {
        m.wall(
          W,
          y1 - y0,
          0,
          y0,
          holes.map((h) => ({ ...h, y: h.y - y0, open: h.open })),
          c,
          0.9,
        );
        for (const h of holes) if (!h.p) m.stripes(h.x, h.y, h.w, h.h, 0.3, 0.03, 9, 0, CREAM, DARK);
        m.cornice(W, 0, y1 - 0.2, DARK, 0.2);
      }
      for (const s of [-1, 1])
        for (let y = 1; y < tiers.at(-1)[1] - 1; y += 1.15)
          m.box(
            Math.round(y / 1.15) % 2 ? 1.25 : 0.8,
            0.56,
            0.08,
            s * (W / 2 - (Math.round(y / 1.15) % 2 ? 0.62 : 0.4)),
            y,
            0.03,
            CREAM,
          );
    }
  };
  const twin = (x, y, w = 1, h = 2.4) => [
      { x: x - w * 0.62, y, w, h },
      { x: x + w * 0.62, y, w, h },
    ],
    pillars = (cx, cz, w, d, list) => {
      for (const [ry, off] of [
        [0, d / 2],
        [PI, d / 2],
        [PI / 2, w / 2],
        [-PI / 2, w / 2],
      ])
        for (const [x, y, h] of list)
          m.at(cx + Math.sin(ry) * off, 0, cz + Math.cos(ry) * off, ry).put(
            new THREE.CylinderGeometry(0.11, 0.12, h, 12).translate(x, y + h / 2, -0.1),
            CREAM,
          );
    };
  tower(
    -15,
    -8.1,
    11.4,
    11.6,
    [
      [0, 26, []],
      [
        26,
        33,
        [
          { x: -2.3, y: 27.6, w: 1.5, h: 3.7 },
          { x: 2.3, y: 27.6, w: 1.5, h: 3.7 },
        ],
      ],
      [33, 38.6, [...twin(-2.4, 34.2, 1.15, 2.7), ...twin(2.4, 34.2, 1.15, 2.7)]],
    ],
    STONE,
  );
  pillars(-15, -8.1, 11.4, 11.6, [
    [-2.4, 34.2, 1.9],
    [2.4, 34.2, 1.9],
  ]);
  m.at(-15, 0, -8.1)
    .cone(8.75, 38.5, 50.5, 4, 0.05, PI / 4)
    .finial(50.5);
  for (let i = 0; i < 4; i++)
    m.at(-15 + Math.sin(i * 1.571) * 4.3, 41.4, -8.1 + Math.cos(i * 1.571) * 4.3, i * 1.571)
      .box(0.9, 1.3, 1.3, 0, 0, -0.1, '#5b5c60')
      .pane(0.6, 0.9, 0, -0.4, 0.58)
      .put(new THREE.CylinderGeometry(0.02, 0.85, 0.7, 4).rotateY(PI / 4).translate(0, 1, 0), '#fff', m.roof);
  tower(
    15,
    -9,
    11.2,
    12.2,
    [
      [0, 26, []],
      [26, 32.6, []],
      [32.6, 37.4, [...twin(-2.4, 33.5, 1.05, 2.5), ...twin(2.4, 33.5, 1.05, 2.5)]],
      [
        37.4,
        45,
        [
          { x: -2.3, y: 38.6, w: 1.7, h: 4.7, p: 1, open: true },
          { x: 2.3, y: 38.6, w: 1.7, h: 4.7, p: 1, open: true },
        ],
      ],
    ],
    WARM,
  );
  pillars(15, -9, 11.2, 12.2, [
    [-2.4, 33.5, 1.8],
    [2.4, 33.5, 1.8],
  ]);
  for (const [ry, off, W] of [
    [0, 6.1, 11.2],
    [PI, 6.1, 11.2],
    [PI / 2, 5.6, 12.2],
    [-PI / 2, 5.6, 12.2],
  ]) {
    m.at(15 + Math.sin(ry) * off, 0, -9 + Math.cos(ry) * off, ry);
    for (const x of [-2.3, 2.3]) m.gothic(x, 38.6, 1.7, 4.7, CREAM);
    m.box(W + 1, 0.2, 0.3, 0, 45.2, 0.35, DARK).box(W + 1, 0.16, 0.24, 0, 46.3, 0.35, CREAM);
    for (let i = 0; i < 15; i++) m.box(0.16, 1, 0.16, -W / 2 - 0.2 + (i / 14) * (W + 0.4), 45.7, 0.35, CREAM);
  }
  m.at(15, 0, -9)
    .cone(7.6, 45.1, 48, 4, 3.1, PI / 4)
    .cone(3.3, 47.6, 60.5, 8, 0.04, PI / 8)
    .finial(60.5, 1.4);
  // golden clock with the motto band above it
  m.at(...CLOCK);
  m.put(new THREE.TorusGeometry(1.55, 0.09, 8, 48), GOLD, m.gold).put(
    new THREE.TorusGeometry(1.05, 0.05, 8, 40),
    GOLD,
    m.gold,
  );
  for (let i = 0; i < 12; i++)
    m.put(
      new THREE.BoxGeometry(i % 3 ? 0.1 : 0.2, 0.42, 0.07).translate(0, 1.3, 0.03).rotateZ((i * PI) / 6),
      GOLD,
      m.gold,
    );
  for (let i = 0; i < 24; i++)
    if (i % 6 !== 5) m.put(new THREE.BoxGeometry(0.16, 0.34, 0.05).translate(-3.45 + i * 0.3, 2.5, 0.03), GOLD, m.gold);
  // ---- aisles, nave, transept
  for (const s of [-1, 1]) {
    m.at(s * 20.4, 0, -42, (s * PI) / 2);
    const n = 9,
      st = 6;
    m.wall(
      55,
      16.8,
      0,
      0,
      Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * st, y: 8.2, w: 1.9, h: 5.2 })),
      s < 0 ? STONE : PLASTER,
      0.9,
    ).cornice(55, 0, 16.7);
    for (let i = 0; i <= n; i++) m.box(0.9, 15.5, 0.7, (i - n / 2) * st, 7.7, 0.2, WARM);
    m.box(55, 1.4, 0.5, 0, 0.7, 0.1, DARK);
    m.at(s * 15.2, 18.4, -42).put(new THREE.BoxGeometry(11.6, 0.25, 55.4).rotateZ(-s * 0.3), '#fff', m.roof);
  }
  for (const s of [-1, 1]) {
    m.at(s * 10, 0, -45.7, (s * PI) / 2)
      .wall(
        66,
        12.4,
        0,
        17,
        Array.from({ length: 10 }, (_, i) => ({ x: (i - 4.5) * 6.2, y: 3.6, w: 2, h: 4.8 })),
        PLASTER,
        0.7,
      )
      .cornice(66, 0, 29.1);
  }
  m.at(0.4, 0, -46).ridge(20.4, 67, 29.3, 36.2);
  for (const s of [-1, 1]) {
    m.at(s * 20.8, 0, -52.4, (s * PI) / 2);
    m.wall(
      20.2,
      29.2,
      0,
      0,
      [
        ...[-5, 0, 5].map((x) => ({ x, y: 7.5, w: 2.1, h: 5.4 })),
        ...[-5, 0, 5].map((x) => ({ x, y: 17, w: 2.1, h: 7.4 })),
      ],
      PLASTER,
      1,
    )
      .cornice(20.2, 0, 14.8)
      .cornice(20.2, 0, 29);
    m.put(
      new THREE.ExtrudeGeometry(new THREE.Shape([v2(-10.2, 29.2), v2(10.2, 29.2), v2(0, 36.2)]), {
        depth: 0.8,
        bevelEnabled: false,
      }).translate(0, 0, -0.8),
      PLASTER,
    );
    for (const k of [-1, 1])
      m.box(12.6, 0.42, 1, k * 5.2, 32.9, 0, CREAM, 0, -k * 0.602).box(1.5, 29, 0.5, k * 9.5, 14.5, 0.1, CREAM);
    for (const f of [-1, 1])
      m.at(s * 15.4, 0, -52.4 + f * 10.1, f > 0 ? 0 : PI).wall(
        10.8,
        29.2,
        0,
        0,
        [{ x: 0, y: 18, w: 2, h: 5.4 }],
        PLASTER,
        0.8,
      );
  }
  m.at(0, 0, -52.4).ridge(20.2, 41.6, 29.3, 36.2, 'x');
  // ---- slim east towers, east choir and the domed relic chapel
  for (const x of [-11.5, 10.6]) {
    tower(
      x,
      -76.4,
      5.7,
      5.7,
      [
        [0, 32, []],
        [32, 41, [{ x: 0, y: 34, w: 1.1, h: 3.4 }]],
        [41, 50, twin(0, 43.6, 0.9, 3.2)],
      ],
      RED,
    );
    m.at(x, 0, -76.4)
      .cone(4.3, 50, 53, 4, 2.3, PI / 4)
      .cone(2.4, 52.6, 65, 8, 0.03, PI / 8)
      .finial(65);
  }
  m.at(0, 0, -80);
  m.drum(9.6, 0, 24.2, GOTH, PI / 2, PI)
    .hoop(9.7, 13, CREAM, 0.2)
    .hoop(9.8, 24, CREAM, 0.3)
    .cone(10.3, 24.1, 30.5, 16, 0.4);
  for (const a of [-1.25, -0.62, 0, 0.62, 1.25]) {
    m.at(Math.sin(PI + a) * 9.62, 0, -80 + Math.cos(PI + a) * 9.62, PI + a)
      .pane(2, 5.4, 0, 15.6, 0.08)
      .stripes(0, 15.6, 2, 5.4, 0.4, 0.1, 11, 0, CREAM, GOTH);
  }
  m.at(0, 0, -95.8);
  m.drum(5.4, 0, 19.4, GOTH).hoop(5.5, 10, CREAM, 0.22).hoop(5.6, 19.4, CREAM, 0.32);
  m.put(
    new THREE.LatheGeometry(
      [
        [5.7, 19.5],
        [5.9, 21],
        [5.2, 23],
        [3.4, 24.8],
        [1.7, 25.7],
        [1.5, 26.1],
        [1.5, 27.8],
        [2, 28],
        [1.8, 29],
        [0.7, 30],
        [0.1, 32],
      ].map((p) => v2(...p)),
      SEG,
    ),
    '#fff',
    m.roof,
  ).finial(32);
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4;
    m.at(Math.sin(a) * 5.4, 0, -95.8 + Math.cos(a) * 5.4, a)
      .pane(1.7, 4.6, 0, 12.2, 0.1)
      .stripes(0, 12.2, 1.7, 4.6, 0.35, 0.12, 9, 0, CREAM, GOTHD);
  }
}

function liebfrauen(m) {
  const L = (p) => [(p[0] - O[0]) * D[0] + (p[1] - O[1]) * D[1], -(p[0] - O[0]) * D[1] + (p[1] - O[1]) * D[0]],
    [cx, cz] = [51.7, -21.6],
    butt = (x, z, a, h) => {
      m.at(x, 0, z, a)
        .box(0.95, h * 0.45, 2, 0, h * 0.225, 0.4, GOTHD)
        .box(0.9, h * 0.4, 1.45, 0, h * 0.62, 0.15, GOTH)
        .box(0.8, h * 0.2, 0.95, 0, h * 0.9, 0, GOTH);
      m.put(new THREE.ConeGeometry(0.62, 2, 4).rotateY(PI / 4).translate(0, h + 1, 0), CREAM);
      for (const y of [h * 0.45, h * 0.82])
        m.box(1.1, 0.16, y < h / 2 ? 2.2 : 1.6, 0, y, y < h / 2 ? 0.4 : 0.15, CREAM);
    };
  // ring of low chapels between the arms
  for (const p of [
    [-58.6, 437.9],
    [-53, 423.5],
    [-79.6, 431.1],
    [-75.3, 416.9],
    [-63.2, 442.1],
    [-77.2, 436.7],
    [-54.8, 417.7],
    [-69.4, 412.9],
  ]) {
    const [x, z] = L(p),
      n = 10,
      r = 5.85,
      W = 2 * r * Math.tan(PI / n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2,
        q = r * Math.cos(PI / n) ** 0;
      const wx = x + Math.sin(a) * q,
        wz = z + Math.cos(a) * q;
      if (
        Math.abs(wx - cx) < 6 ||
        Math.abs(wz - cz) < 6 ||
        Math.hypot(wx - cx, wz - cz) < Math.hypot(x - cx, z - cz) - 1
      )
        continue;
      m.at(wx, 0, wz, a)
        .wall(W, 15.2, 0, 0, [], GOTH, 0.5)
        .gothic(0, 3.6, W * 0.52, 9.8)
        .box(W, 1.6, 0.36, 0, 0.8, 0, GOTHD)
        .box(W + 0.2, 0.28, 0.5, 0, 15.1, 0, CREAM)
        .box(W, 0.2, 0.3, 0, 3.2, 0, CREAM);
      const b = a + PI / n;
      butt(x + (Math.sin(b) * r) / Math.cos(PI / n), z + (Math.cos(b) * r) / Math.cos(PI / n), b, 15);
    }
    m.at(x, 0, z).cone(6.6, 15.2, 21.4, n, 0.1, PI / n);
  }
  // four tall arms
  const arm = (ry, len, w, west) => {
    const X = Math.sin(ry),
      Z = Math.cos(ry),
      ex = cx + X * len,
      ez = cz + Z * len;
    m.at(ex, 0, ez, ry).wall(w, 26, 0, 0, [], GOTH, 0.8).box(w, 1.8, 0.4, 0, 0.9, 0, GOTHD);
    m.put(
      new THREE.ExtrudeGeometry(new THREE.Shape([v2(-w / 2 - 0.2, 26), v2(w / 2 + 0.2, 26), v2(0, 33)]), {
        depth: 0.8,
        bevelEnabled: false,
      }).translate(0, 0, -0.8),
      GOTH,
    );
    for (const s of [-1, 1]) m.box(9.6, 0.4, 1.1, s * (w / 4 + 0.1), 29.6, -0.1, CREAM, 0, -s * Math.atan2(7, w / 2));
    m.cornice(w, 0, 15.6, CREAM, 0.2).cornice(w, 0, 25.9, CREAM, 0.2);
    if (west) {
      for (let i = 0; i < 5; i++) {
        const g = outline(new THREE.Shape(), 2.9 + i * 0.62, 6 + i * 0.5, true, 0.2);
        g.holes.push(shift(outline(new THREE.Path(), 2.9 + i * 0.62, 6 + i * 0.5, true), 0, 0));
        m.put(
          new THREE.ExtrudeGeometry(g, { depth: 0.3, bevelEnabled: false }).translate(0, 0, 0.05 + i * 0.26),
          i % 2 ? CREAM : GOTH,
        );
      }
      m.box(2.8, 4, 0.12, 0, 2, 0.1, '#4b3222')
        .box(2.9, 0.25, 0.3, 0, 4.1, 0.15, CREAM)
        .pane(2.7, 5.8, 0, 0, 0.04, true);
      for (const s of [-1, 1])
        for (let i = 0; i < 3; i++)
          m.put(
            new THREE.CylinderGeometry(0.13, 0.17, 1.7, 10).translate(s * (2 + i * 0.33), 2.4, 0.5 + i * 0.26),
            CREAM,
          ).put(new THREE.SphereGeometry(0.14, 10, 8).translate(s * (2 + i * 0.33), 3.4, 0.5 + i * 0.26), CREAM);
      m.gothic(0, 8.2, 3.4, 7).gothic(0, 16.6, 3.2, 8.4);
      for (const s of [-1, 1]) m.gothic(s * 4, 17.5, 1.1, 5.6);
    } else m.gothic(0, 16.6, 3.2, 8.4).gothic(0, 5, 3, 9);
    m.put(new THREE.TorusGeometry(0.75, 0.14, 8, 24).translate(0, 28.6, 0.1), CREAM);
    for (const s of [-1, 1]) butt(ex + Z * s * (w / 2), ez - X * s * (w / 2), ry + s * 0.5, 25.5);
    for (const s of [-1, 1]) {
      const mid = (len + 6.4) / 2,
        l = len - 6.2;
      m.at(cx + X * mid + Z * s * (w / 2), 0, cz + Z * mid - X * s * (w / 2), ry + (s * PI) / 2)
        .wall(l, 26, 0, 0, [], GOTH, 0.6)
        .gothic(0, 20.4, 2.5, 4.4)
        .cornice(l, 0, 25.9, CREAM, 0.2);
    }
    m.at(cx + X * (len / 2 + 2), 0, cz + Z * (len / 2 + 2), ry).ridge(w, len - 3.6, 26.1, 33);
    m.at(ex, 0, ez).finial(33.2, 0.8);
  };
  arm(0, 20.8, 11.8, true);
  arm(PI / 2, 17.7, 12.4);
  arm(-PI / 2, 17.7, 12.4);
  // tall polygonal choir to the east, crossing tower over the middle
  {
    const x = cx,
      z = -43.8,
      n = 10,
      r = 6.4,
      W = 2 * r * Math.tan(PI / n);
    for (let i = 0; i < n; i++) {
      const a = PI + ((i - 4.5) / n) * PI * 2;
      if (Math.cos(a) > 0.35) continue;
      m.at(x + Math.sin(a) * r, 0, z + Math.cos(a) * r, a)
        .wall(W, 26, 0, 0, [], GOTH, 0.5)
        .gothic(0, 4, W * 0.55, 9.6)
        .gothic(0, 15, W * 0.55, 9.8)
        .box(W + 0.2, 0.3, 0.5, 0, 25.9, 0, CREAM)
        .box(W, 0.24, 0.4, 0, 14.4, 0, CREAM);
      const b = a + PI / n;
      butt(x + (Math.sin(b) * r) / Math.cos(PI / n), z + (Math.cos(b) * r) / Math.cos(PI / n), b, 25.5);
    }
    m.at(x, 0, z).cone(7.2, 26, 33, n, 0.1, PI / n);
    for (const s of [-1, 1])
      m.at(cx + s * 5.9, 0, -33, (s * PI) / 2)
        .wall(13, 26, 0, 0, [], GOTH, 0.6)
        .gothic(0, 18.5, 2.4, 6)
        .cornice(13, 0, 25.9, CREAM, 0.2);
    m.at(cx, 0, -34).ridge(11.8, 20, 26.1, 33);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2;
    m.at(cx + Math.sin(a) * 6.5, 0, cz + Math.cos(a) * 6.5, a)
      .wall(
        13,
        17,
        0,
        25,
        [-4, -1.33, 1.33, 4].map((x) => ({ x, y: 10.2, w: 1.35, h: 4.2, p: 1 })),
        GOTH,
        0.8,
      )
      .cornice(13, 0, 34, CREAM, 0.22)
      .cornice(13, 0, 41.8, CREAM, 0.3);
    m.put(new THREE.TorusGeometry(1.15, 0.16, 8, 28).translate(0, 31.2, 0.1), CREAM);
    for (const s of [-1, 1]) m.box(0.9, 16.6, 0.4, s * 6.1, 33.3, 0.1, GOTHD);
  }
  m.at(cx, 0, cz)
    .cone(9.9, 42, 49.4, 4, 1.4, PI / 4)
    .finial(49.4);
  for (const p of [
    [-75.3, 409.4],
    [-84.1, 436.5],
  ]) {
    const [x, z] = L(p);
    m.at(x, 0, z)
      .drum(1.4, 0, 19, GOTH)
      .hoop(1.45, 9.5, CREAM, 0.12)
      .hoop(1.5, 18.9, CREAM, 0.16)
      .cone(1.8, 19, 22.4, 12)
      .finial(22.4, 0.5);
  }
}

export const DOM_SPAWN = [-111, 371, 0.47];
const CLOCK = [15, 29.3, -2.9]; // on the south-west tower
export function buildDom(scene, T) {
  const root = new THREE.Group(),
    night = [];
  root.position.set(O[0], 0, O[1]);
  root.rotation.y = Math.atan2(-D[1], D[0]);
  scene.add(root); // local +x -> (D[0], D[1])
  const own = (t, k) => {
    const q = t.clone();
    q.wrapS = q.wrapT = THREE.RepeatWrapping;
    q.repeat.set(1 / k, 1 / k);
    q.needsUpdate = true;
    return q;
  };
  const S = T.sandstone,
    stone = new THREE.MeshStandardMaterial({
      map: own(S.map, 5.2),
      normalMap: own(S.normalMap, 5.2),
      roughness: 0.95,
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
    roof = snowCap(
      new THREE.MeshStandardMaterial({
        map: own(T.roof.map, 4),
        normalMap: own(T.roof.normalMap, 4),
        color: 0x5d6167,
        roughness: 0.7,
        vertexColors: true,
        side: THREE.DoubleSide,
      }),
      uniforms.uSnow,
    ),
    glass = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.12,
      metalness: 0.4,
      emissive: 0xffb765,
      emissiveIntensity: 0,
      side: THREE.DoubleSide,
    }),
    gold = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.3,
      metalness: 0.75,
      side: THREE.DoubleSide,
      emissive: 0xc98a20,
      emissiveIntensity: 0,
    });
  const handMat = gold.clone();
  handMat.vertexColors = false;
  handMat.color.set(GOLD);
  stone.onBeforeCompile = (s) => {
    s.uniforms.uNight = uniforms.uNight;
    s.vertexShader =
      'varying float vY;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvY = position.y;');
    s.fragmentShader =
      'varying float vY; uniform float uNight;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\ndiffuseColor.rgb *= mix(.72, 1., smoothstep(-.5, 5., vY));',
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1., .66, .34) * uNight * mix(.42, .1, smoothstep(2., 48., vY));',
        );
  };
  night.push((n) => {
    glass.emissiveIntensity = n * 0.55;
    gold.emissiveIntensity = handMat.emissiveIntensity = n * 0.4;
  });
  // hands of the tower clock, set to the time in Trier
  const hands = [
    [0.19, 0.98],
    [0.13, 1.42],
  ].map(([w, l]) => {
    const h = new THREE.Mesh(new THREE.BoxGeometry(w, l, 0.06).translate(0, l / 2 - 0.14, 0.1), handMat);
    h.position.set(...CLOCK);
    root.add(h);
    return h;
  });
  const setClock = () => handAngles(trierTime()).forEach((a, i) => (hands[i].rotation.z = -a));
  setClock();
  setInterval(setClock, 10000);
  let tris = 0;
  for (const f of [cathedral, liebfrauen]) {
    const m = new Mason();
    f(m);
    for (const [p, mat] of [
      [m.stone, stone],
      [m.roof, roof],
      [m.glass, glass],
      [m.gold, gold],
    ]) {
      const k = new THREE.Mesh(p.geometry(), mat);
      tris += k.geometry.attributes.position.count / 3;
      k.castShadow = mat !== glass;
      k.receiveShadow = true;
      root.add(k);
    }
  }
  return { root, tris, setNight: (n) => night.forEach((q) => q(n)) };
}
