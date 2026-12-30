// The University of Trier on the Tarforster Höhe, built after photographs: the white and blue buildings of the 1970s,
// the library with its folded copper roof, Audimax and Mensa in brick, the Forum between them, ponds and car parks.
import * as THREE from 'three';
import { Area } from './area.js';
import { SIGN } from './campus-plan.js';
import { Faces, plain, raise, tint, windowPicture } from './campus-walls.js';
import { KERB } from './city.js';
import { Parts } from './parts.js';
import { buildMensa } from './mensa.js';
import { onCampus } from './places.js';
import { LOW } from './quality.js';
import { height, rigid } from './terrain.js';
import { area, inside, rng } from './util.js';

const WHITE = '#dcdedb',
  BLUE = '#1f4f94',
  PATINA = '#8aa99c',
  GREEN = '#1f6a4e',
  STYLES = {
    // white metal panels, ribbon windows, blue sunshades: buildings D and E
    white: { wall: WHITE, window: 'ribbon', sill: 0.95, head: 0.6, recess: 0.24, bay: 3.3, rail: BLUE },
    // blue panels between light bands, blue cornice, concrete columns: buildings A and B
    blue: {
      wall: '#2c5fa5',
      window: 'ribbon',
      sill: 0.9,
      head: 0.55,
      recess: 0.3,
      bay: 3.3,
      band: '#c9ccca',
      lip: '#b9bcba',
      post: '#2c5fa5',
      postFrom: 'sill',
      out: 0.02,
      columns: '#a9a7a0',
      top: '#24528f',
      railing: '#c9ccca',
    },
    // light grey panels on columns: building C
    grey: {
      wall: '#c4c7c6',
      window: 'ribbon',
      sill: 1,
      head: 0.65,
      recess: 0.3,
      bay: 4.95,
      post: '#d3d5d3',
      out: 0.18,
      columns: '#b3b1aa',
      top: '#9fa5a6',
      railing: BLUE,
    },
    // glass in green frames, blue columns, yellow railings: the library
    library: {
      wall: '#a9b8b0',
      window: 'green',
      sill: 0.25,
      head: 0.45,
      recess: 0.22,
      bay: 1.65,
      band: '#2b7a5b',
      lip: '#38906d',
      post: GREEN,
      out: 0.1,
      columns: '#2f62a8',
      top: PATINA,
      railing: '#e2b723',
    },
    brick: {
      brick: true,
      wall: '#94584a',
      window: 'dark',
      sill: 0.85,
      head: 0.65,
      recess: 0.32,
      bay: 2.9,
      wide: 1.65,
      columns: '#8f8c86',
      top: '#5a3a30',
      railing: '#e2b723',
    },
    halls: {
      brick: true,
      wall: '#985c4c',
      window: 'dark',
      sill: 1.5,
      head: 0.9,
      recess: 0.4,
      bay: 4.2,
      wide: 2.6,
      top: '#6f473a',
      parapet: 1.1,
      railing: '#e2b723',
    },
    mensa: {
      brick: true,
      wall: '#8f4f41',
      window: 'dark',
      sill: 0.75,
      head: 1.2,
      recess: 0.38,
      bay: 4.4,
      wide: 2.35,
      top: '#4b352f',
      parapet: 0.1, // the wide roof of mensa.js covers it
      railing: '#e2b723',
    },
    plaster: {
      wall: '#d9d3c5',
      window: 'dark',
      sill: 0.9,
      head: 0.6,
      recess: 0.25,
      bay: 3.3,
      post: '#d9d3c5',
      out: 0.02,
      top: '#8a8d8c',
    },
  };
/** What each building looks like. base: height of its lowest floor above the zero of the map. */
const HOUSES = [
  { id: 88343458, name: 'A', style: 'blue', base: 76.4, storeys: 6, steps: [{ at: 5, by: 2.8 }] },
  { id: 88343460, name: 'B', style: 'blue', base: 75.6, storeys: 7, steps: [{ at: 6, by: 2.4 }] },
  { id: 88403431, name: 'C', style: 'grey', base: 75.6, storeys: 6, steps: [{ at: 5, by: 2.4 }] },
  {
    id: 88403440,
    name: 'D',
    style: 'white',
    base: 76,
    storeys: 5,
    steps: [
      { at: 3, by: 2.4 },
      { at: 4, by: 2.2 },
    ],
  },
  {
    id: 77112877,
    name: 'E',
    style: 'white',
    base: 76.6,
    storeys: 5,
    steps: [
      { at: 3, by: 2.2 },
      { at: 4, by: 2.2 },
    ],
  },
  { id: 77113647, name: 'library', style: 'library', base: 75.6, storeys: 5, steps: [{ at: 4, by: 3.2 }] },
  { id: 51916370, name: 'Audimax', style: 'mensa', base: 72.6, storeys: 2, fh: 4.6, bare: true },
  { id: 88407223, name: 'N', style: 'white', base: 78, storeys: 4, steps: [{ at: 3, by: 2.2 }] },
  { id: 51916425, name: 'H', style: 'plaster', base: 78.4, storeys: 2 },
  { id: 101741553, name: 'P', style: 'plaster', base: 81, storeys: 1, fh: 4 },
  { id: 105705597, name: 'V', style: 'brick', base: 72.6, storeys: 4 },
  { id: 157865639, name: 'V', style: 'halls', base: 72.8, storeys: 1, fh: 5 },
  { id: 107321281, name: 'V', style: 'halls', base: 72.6, storeys: 1, fh: 5 },
  { id: 107321285, name: 'V', style: 'halls', base: 72.8, storeys: 2, fh: 3.6 },
  { id: 44842747, name: 'Studihaus', style: 'plaster', base: 76, storeys: 2 },
  { id: 130697325, name: 'C', style: 'grey', base: 75.8, storeys: 2, fh: 4 },
  { id: 130697330, name: 'C', style: 'grey', base: 75.8, storeys: 2, fh: 4 },
  { id: 1564206689, name: 'C', style: 'grey', base: 76.8, storeys: 2, fh: 4 },
];
/** Signs in front of the entrances: what they say, and where (x, z, direction in which they are read). */
const DOORS = [
  ['A', 'Gebäude A', 1838, 1262, 1.1],
  ['B', 'Gebäude B', 1737, 1294, 2.2],
  ['C', 'Gebäude C', 1746, 1331, -0.5],
  ['D', 'Gebäude D', 1698, 1117, 2],
  ['E', 'Gebäude E', 1774, 1132, 1.6],
  ['N', 'Gebäude N', 1829, 1137, -0.5],
  ['P', 'Gebäude P', 1884, 1206, 2.6],
  ['V', 'Gebäude V', 1680, 1299, -0.5],
  ['', 'Universitätsbibliothek', 1692, 1228, 3.1],
];

const canvas = (w, h, f, data = false) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  f(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  if (!data) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
/** Metal sheets, 1.65 m wide and 1.2 m high, with their joints and a little rain dirt. */
function panels() {
  const r = rng(4),
    paint = (bg, line, dirt) => (x) => {
      x.fillStyle = bg;
      x.fillRect(0, 0, 512, 512);
      if (dirt)
        for (let i = 0; i < 260; i++) {
          x.fillStyle = `rgba(70,64,52,${r() * 0.05})`;
          x.fillRect(r() * 512, r() * 512, 1 + r() * 5, 30 + r() * 200);
        }
      x.fillStyle = line;
      for (let i = 0; i < 2; i++) {
        x.fillRect(i * 256, 0, 3, 512);
        x.fillRect(0, i * 256, 512, 3);
      }
    };
  const map = canvas(512, 512, paint('#fff', '#8d9090', true)),
    bumpMap = canvas(512, 512, paint('#fff', '#000', false), true);
  for (const t of [map, bumpMap]) t.repeat.set(1 / 3.3, 1 / 2.4);
  return { map, bumpMap, bumpScale: 1.2 };
}
/** Brickwork in running bond, 12 courses to the metre. */
function bricks() {
  const r = rng(9),
    S = 512,
    rows = 16,
    cols = 8,
    draw = (grey) => (x) => {
      x.fillStyle = grey ? '#000' : '#cfc6b8';
      x.fillRect(0, 0, S, S);
      for (let j = 0; j < rows; j++)
        for (let i = -1; i < cols; i++) {
          const k = 0.72 + r() * 0.42,
            v = Math.min(255, Math.round(255 * k));
          x.fillStyle = grey ? '#fff' : `rgb(${v},${Math.round(v * (0.93 + r() * 0.07))},${Math.round(v * 0.94)})`;
          x.fillRect((i + (j % 2) / 2) * (S / cols) + 2, (j * S) / rows + 2, S / cols - 4, S / rows - 4);
        }
    };
  const map = canvas(S, S, draw(false)),
    bumpMap = canvas(S, S, draw(true), true);
  for (const t of [map, bumpMap]) t.repeat.set(1 / 2, 1 / 1.33);
  return { map, bumpMap, bumpScale: 1.5 };
}

export function buildCampus(scene, map, T, surf, plan) {
  const root = new THREE.Group(), // everything at its true height
    ground = new THREE.Group(), // lies on the ground and is lifted with it
    out = { panel: new Faces(), brick: new Faces(), metal: new Faces(), roof: new Faces() },
    colliders = [],
    poles = [],
    heads = [],
    glow = [],
    r = rng(21),
    up = [0, 1, 0];
  for (const k of ['ribbon', 'green', 'dark']) out[k] = new Faces();
  const byId = new Map(map.buildings.filter((b) => b.own === 2).map((b) => [b.id, b]));

  // ---- the buildings
  const built = {};
  for (const [i, h] of HOUSES.entries()) {
    const b = byId.get(h.id);
    if (!b) continue;
    const fh = h.fh ?? 3.65,
      made = raise(
        { p: b.p, base: h.base, storeys: h.storeys, fh, style: STYLES[h.style], steps: h.steps, seed: i * 7 + 3 },
        out,
      );
    b.gy = h.base;
    b.top = made.y - h.base;
    (built[h.name] ??= []).push(made);
    // plant rooms and rows of slanted skylights
    const inner = new Area(made.ring);
    if (h.bare || Math.abs(area(made.ring)) < 350) continue;
    const xs = made.ring.map((q) => q[0]),
      zs = made.ring.map((q) => q[1]),
      turn = -0.53;
    for (let n = 0, tries = 0; n < 7 && tries < 90; tries++) {
      const x = Math.min(...xs) + r() * (Math.max(...xs) - Math.min(...xs)),
        z = Math.min(...zs) + r() * (Math.max(...zs) - Math.min(...zs));
      if (inner.dist(x, z) < 5.5) continue;
      n++;
      const put = (g) => g.rotateY(-turn).translate(x, made.y, z);
      if (n % 3) {
        const [w, t, d] = [2.5 + r() * 3.5, 1.3 + r() * 1.5, 2.5 + r() * 2.5];
        out.metal.add(
          put(new THREE.BoxGeometry(w, t, d).translate(0, t / 2, 0)),
          tint(['#b9bdbd', '#8f9698', '#cfd1ce'][n % 3]),
        );
        for (let k = 0; k < 2; k++)
          out.metal.add(
            put(new THREE.CylinderGeometry(0.35, 0.35, 0.5, 12).translate(k * 1.2 - 0.6, t + 0.25, 0)),
            tint('#6d7577'),
          );
      } else
        for (let k = -1; k < 2; k++) {
          const c = Math.cos(turn),
            s = Math.sin(turn),
            q = (a, y, b2) => [x + a * c - b2 * s, made.y + y, z + a * s + b2 * c];
          out.ribbon.quad(
            [
              q(-3.3, 0.1, k * 2.6 + 1),
              q(3.3, 0.1, k * 2.6 + 1),
              q(3.3, 1.7, k * 2.6 - 0.6),
              q(-3.3, 1.7, k * 2.6 - 0.6),
            ],
            [-s, 0.7, c],
            [1, 1, 1],
            [
              [0, 0],
              [0.5, 0],
              [0.5, 1],
              [0, 1],
            ],
          );
          out.metal.quad(
            [
              q(-3.3, 0, k * 2.6 - 0.65),
              q(3.3, 0, k * 2.6 - 0.65),
              q(3.3, 1.72, k * 2.6 - 0.65),
              q(-3.3, 1.72, k * 2.6 - 0.65),
            ],
            [s, 0, -c],
            tint('#b9bdbd'),
          );
        }
    }
  }

  // ---- the folded roof of the library: copper sheets that jut out and back in again, green with age
  const fold = (ring, y0, y1, lean, period) => {
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.4) return;
      const e = [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
        n = [e[1], -e[0]],
        m = Math.max(1, Math.round(L / period)),
        w = L / m,
        at = (u, y, d) => [a[0] + e[0] * u + n[0] * d, y, a[1] + e[1] * u + n[1] * d];
      for (let k = 0; k < m; k++) {
        // in, slanting out, out, slanting in
        const U = [0, 0.2, 0.5, 0.7, 1].map((v) => (k + v) * w),
          D = [0.15, 0.95, 0.95, 0.15, 0.15];
        for (let j = 0; j < 4; j++) {
          const c = tint(['#7b998c', '#9bb7aa', '#6b8a7d', '#8aa99c'][j], 0.9 + r() * 0.2);
          out.metal.quad(
            [
              at(U[j], y0, D[j] + lean),
              at(U[j + 1], y0, D[j + 1] + lean),
              at(U[j + 1], y1, D[j + 1]),
              at(U[j], y1, D[j]),
            ],
            [n[0], 0.1, n[1]],
            c,
          );
          out.metal.quad(
            [at(U[j], y1, D[j]), at(U[j + 1], y1, D[j + 1]), at(U[j + 1], y1, -0.4), at(U[j], y1, -0.4)],
            up,
            tint('#8aa99c'),
          );
          out.metal.quad(
            [at(U[j], y0, D[j] + lean), at(U[j + 1], y0, D[j + 1] + lean), at(U[j + 1], y0, -0.2), at(U[j], y0, -0.2)],
            [0, -1, 0],
            tint('#47655a'),
          );
        }
      }
    });
  };
  for (const lib of built.library ?? []) {
    fold(lib.ring, lib.y - 0.5, lib.y + 2, 0.75, 2.6);
    const [low, y] = lib.rings[0];
    fold(plain(low, 0.8), y - 0.55, y + 1, 0.35, 2.6);
  }

  // ---- spiral stairs outside the buildings: treads round a pole, wrapped in coloured sheets
  const spiral = (x, z, top, color, pole) => {
    const y0 = height(x, z),
      H = top - y0,
      R = 1.75,
      n = Math.round(H / 0.18),
      turns = H / 3.65,
      P = (k, d, y) => {
        const t = (k / n) * turns * 2 * Math.PI;
        return [x + Math.cos(t) * d, y0 + (k / n) * H + y, z + Math.sin(t) * d];
      };
    out.metal.add(new THREE.CylinderGeometry(0.16, 0.16, H + 1.6, 12).translate(x, y0 + H / 2 + 0.8, z), tint(pole));
    for (let k = 0; k < n; k++) {
      const t = ((k + 0.5) / n) * turns * 2 * Math.PI;
      out.metal.add(
        new THREE.BoxGeometry(R - 0.1, 0.05, 0.62)
          .translate(R / 2 + 0.05, 0, 0)
          .rotateY(-t)
          .translate(x, y0 + (k / n) * H + 0.12, z),
        tint('#7d8283'),
      );
      const m = [Math.cos(t), 0, Math.sin(t)],
        c = tint(color, k % 8 ? 1 : 0.8);
      for (const s of [1, -1])
        out.metal.quad(
          [P(k, R + s * 0.02, 0), P(k + 1, R + s * 0.02, 0), P(k + 1, R + s * 0.02, 1.15), P(k, R + s * 0.02, 1.15)],
          m.map((v) => v * s),
          c,
        );
    }
    poles.push([x, z, R + 0.1]);
  };
  if (built.C) spiral(1690.6, 1322.5, built.C[0].y - 3.65, '#2d64ad', '#e2b723');
  if (built.A) spiral(1828.4, 1255.2, built.A[0].y - 3.65, '#e0701f', '#c9ccca');
  if (built.E) spiral(1787, 1095.2, built.E[0].y - 7.3, '#2d64ad', '#c9ccca');

  // ---- the long sign at the entrance: a concrete beam on dark posts
  const boards = [],
    text = (w, h, f) => {
      const m = new THREE.MeshStandardMaterial({ map: canvas(w, h, f), roughness: 0.5 });
      m.emissiveMap = m.map;
      m.emissive.set(0xffffff);
      m.emissiveIntensity = 0;
      glow.push([m, 0.55]);
      return m;
    };
  {
    const [x, z, a] = SIGN,
      n = [Math.cos(a), Math.sin(a)],
      e = [-n[1], n[0]],
      y = height(x, z) + 1.15,
      p = (u) => [x + e[0] * u, z + e[1] * u];
    out.metal.bar(p(-5.4), p(5.4), y, y + 1.25, n, -0.22, 0.22, tint('#bdbab1'));
    for (const u of [-4.2, 0, 4.2]) {
      out.metal.bar(p(u - 0.2), p(u + 0.2), y - 1.9, y, n, -0.18, 0.18, tint('#2c3033'));
      poles.push([...p(u), 0.35]);
    }
    colliders.push([...p(-5.4), ...p(5.4)]);
    const face = text(2048, 236, (c) => {
      c.fillStyle = '#c9c6bd';
      c.fillRect(0, 0, 2048, 236);
      c.fillStyle = 'rgba(80,76,66,.08)';
      for (let i = 0; i < 220; i++) c.fillRect(r() * 2048, r() * 236, 2 + r() * 30, 1 + r() * 3);
      c.fillStyle = '#123f86';
      c.font = '700 150px "Helvetica Neue", Arial';
      c.textBaseline = 'middle';
      c.textAlign = 'left';
      c.fillText('UNIVERSITÄT TRIER', 330, 124, 1560);
      // a plain round emblem: gate, book and river
      c.lineWidth = 9;
      c.strokeStyle = '#123f86';
      c.beginPath();
      c.arc(180, 118, 88, 0, 7);
      c.stroke();
      c.fillRect(135, 78, 26, 62);
      c.fillRect(199, 78, 26, 62);
      c.fillRect(130, 66, 100, 16);
      c.fillRect(167, 96, 26, 10);
      c.beginPath();
      for (let i = 0; i <= 40; i++) c[i ? 'lineTo' : 'moveTo'](122 + i * 2.9, 164 + Math.sin(i * 0.63) * 6);
      c.stroke();
    });
    for (const s of [1, -1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 1.245), face);
      m.position.set(x + n[0] * 0.226 * s, y + 0.625, z + n[1] * 0.226 * s);
      m.rotation.y = Math.atan2(n[0] * s, n[1] * s);
      boards.push(m);
    }
  }
  // ---- blue boards with the letters of the buildings
  for (const [letter, name, x, z, a] of DOORS) {
    const y = height(x, z),
      m = text(256, 512, (c) => {
        c.fillStyle = '#123f86';
        c.fillRect(0, 0, 256, 512);
        c.fillStyle = '#fff';
        c.fillRect(0, 392, 256, 5);
        c.textAlign = 'center';
        c.font = `700 ${letter ? 250 : 60}px "Helvetica Neue", Arial`;
        c.fillText(letter || '→', 128, letter ? 270 : 240);
        c.font = '600 36px "Helvetica Neue", Arial';
        c.fillText(name, 128, 446, 236);
        c.font = '400 22px "Helvetica Neue", Arial';
        c.fillText('Universität Trier', 128, 482, 236);
      }),
      n = [Math.cos(a), Math.sin(a)],
      e = [-n[1], n[0]],
      p = (u) => [x + e[0] * u, z + e[1] * u];
    out.metal.bar(p(-0.46), p(0.46), y - 0.3, y + 2.2, n, -0.05, 0.05, tint('#c2c6c7'));
    for (const s of [1, -1]) {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.72), m);
      q.position.set(x + n[0] * 0.056 * s, y + 1.3, z + n[1] * 0.056 * s);
      q.rotation.y = Math.atan2(n[0] * s, n[1] * s);
      boards.push(q);
    }
    poles.push([x, z, 0.4]);
  }
  const o = new THREE.Object3D(),
    many = (geo, mat, list, group = root, cast = true) => {
      const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
      m.count = list.length;
      list.forEach(([x, y, z, a = 0, s = 1], i) => {
        o.position.set(x, y, z);
        o.rotation.set(0, a, 0);
        o.scale.setScalar(s);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      m.castShadow = cast;
      m.receiveShadow = true;
      m.computeBoundingSphere();
      group.add(m);
      return m;
    };
  const colored = (q = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, ...q });
  const mensa = buildMensa({
    p: byId.get(51916370).p,
    top: built.Audimax[0].y,
    out,
    text,
    many,
    colored,
    poles,
    colliders,
  });
  for (const b of [...boards, ...mensa.boards]) root.add(b);

  // ---- the Forum: light bands in the dark paving
  const bands = [],
    strip = (x, z, a, l, w) =>
      bands.push(
        new THREE.PlaneGeometry(l, w, Math.ceil(l / 1.5), Math.ceil(w / 0.6))
          .rotateX(-Math.PI / 2)
          .rotateY(-a)
          .translate(x, KERB + 0.012, z),
      );
  {
    const a = 0.72, // they run from the library towards the buildings A and B
      [c, s] = [Math.cos(a), Math.sin(a)];
    for (let v = -165; v < 165; v += 5.5)
      for (let u = -165; u < 165; u += 1.5) {
        const x = 1700 + u * c - v * s,
          z = 1250 + u * s + v * c;
        if (
          [-0.8, 0.8].every((d) => surf(x + c * d, z + s * d) === 2) &&
          [-0.6, 0.6].every((d) => surf(x - s * d, z + c * d) === 2)
        )
          strip(x, z, a, 1.52, 1.05);
      }
  }
  // the painted bays of the car parks
  const lines = [],
    done = new Set();
  for (const b of plan.stand)
    for (const s of [-1, 1]) {
      const x = b.x - Math.sin(b.a) * 1.25 * s,
        z = b.z + Math.cos(b.a) * 1.25 * s,
        k = `${Math.round(x)}:${Math.round(z)}`;
      if (done.has(k)) continue;
      done.add(k);
      lines.push(
        new THREE.PlaneGeometry(4.8, 0.11, 2, 1)
          .rotateX(-Math.PI / 2)
          .rotateY(-b.a)
          .translate(x, 0.012, z),
      );
    }
  const paint = (list, color) => {
    if (!list.length) return;
    const F = new Faces();
    for (const g of list) F.add(g, tint(color));
    const m = new THREE.Mesh(
      F.geometry(),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -6,
      }),
    );
    m.receiveShadow = true;
    ground.add(m);
  };
  paint(bands, '#857e73');
  paint(lines, '#d9d8d2');

  // ---- globe lamps on green posts along the squares and in the car parks
  const globes = [],
    lampAt = (x, z) => {
      if (nearWay(x, z) < 4 || mensa.taken(x, z) || globes.some((g) => Math.hypot(g[0] - x, g[1] - z) < 13)) return;
      globes.push([x, z]);
    };
  for (const [ring] of map.ground.ped) {
    const p = [];
    for (let i = 0; i < ring.length; i += 2) p.push([ring[i], ring[i + 1]]);
    if (!onCampus(...p[0]) || Math.abs(area(p)) < 250) continue;
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let u = 2; u < L; u += 5) {
        const x = a[0] + ((b[0] - a[0]) * u) / L,
          z = a[1] + ((b[1] - a[1]) * u) / L;
        for (const s of [1, -1]) {
          const q = [x + ((b[1] - a[1]) / L) * s, z - ((b[0] - a[0]) / L) * s];
          if (
            [3, 4].includes(surf(...q)) &&
            [-1, 1].every((d) => surf(q[0] + d, q[1]) !== 5 && surf(q[0], q[1] + d) !== 5)
          )
            lampAt(...q);
        }
      }
    });
  }
  const post = new Parts();
  post
    .cyl(0.05, 0.07, 3.3, 0, 1.65, 0, GREEN)
    .cyl(0.13, 0.15, 0.3, 0, 0.15, 0, '#174f3a')
    .cyl(0.12, 0.08, 0.1, 0, 3.32, 0, '#174f3a');
  const bulb = new THREE.MeshStandardMaterial({
    color: 0xf6f4ec,
    emissive: 0xffe2b4,
    emissiveIntensity: 0,
    roughness: 0.35,
  });
  const high = (x, z, y = 0) => [x, height(x, z) + y, z];
  many(
    post.geometry(),
    colored(),
    globes.map(([x, z]) => high(x, z)),
  );
  // on the Forum three globes to a lamp
  const trio = globes.filter(([x, z]) => Math.hypot(x - 1676, z - 1250) < 62),
    arms = new Parts();
  for (const s of [-1, 1])
    arms.rod([0, 2.7, 0], [s * 0.5, 3.02, 0], 0.03, GREEN).cyl(0.1, 0.07, 0.08, s * 0.5, 3.04, 0, '#174f3a');
  many(
    arms.geometry(),
    colored(),
    trio.map(([x, z]) => high(x, z)),
  );
  many(
    new THREE.SphereGeometry(0.25, LOW ? 12 : 20, LOW ? 8 : 14),
    bulb,
    [
      ...globes.map(([x, z]) => high(x, z, 3.58)),
      ...trio.flatMap(([x, z]) => [-0.5, 0.5].map((d) => [x + d, height(x, z) + 3.28, z])),
    ],
    root,
    false,
  );
  for (const g of globes) {
    poles.push([...g, 0.12]);
    heads.push(g);
  }

  // ---- granite blocks and round concrete seats in the colours of the departments
  const seats = [],
    rocks = [];
  for (let k = 0; k < 400 && seats.length < 16; k++) {
    const x = 1620 + r() * 230,
      z = 1140 + r() * 180;
    if ([0, 1, 2, 3, 4, 5, 6, 7].some((i) => surf(x + Math.cos(i * 0.785) * 2.4, z + Math.sin(i * 0.785) * 2.4) !== 2))
      continue;
    if ([...seats, ...rocks].some((q) => Math.hypot(q[0] - x, q[1] - z) < 7)) continue;
    // the way across the Forum stays open for cars
    if (nearWay(x, z) < 5 || mensa.taken(x, z)) continue;
    (k % 3 ? seats : rocks).push([x, z]);
  }
  const drum = new Parts();
  drum.cyl(0.52, 0.46, 0.42, 0, 0.21, 0, '#ffffff', 28).cyl(0.56, 0.56, 0.08, 0, 0.46, 0, '#f0f0f0', 28);
  const S = many(
    drum.geometry(),
    colored(),
    seats.map(([x, z]) => high(x, z, KERB)),
  );
  seats.forEach((_, i) =>
    S.setColorAt(i, new THREE.Color(['#d8542b', '#2d64ad', '#e2b723', '#3b8a5c', '#b23a55'][i % 5])),
  );
  const rock = new THREE.IcosahedronGeometry(0.75, 1).toNonIndexed(),
    v = rock.attributes.position;
  for (let i = 0; i < v.count; i++) {
    const k = 0.85 + 0.2 * Math.sin(v.getX(i) * 9 + v.getZ(i) * 7) * Math.cos(v.getY(i) * 8);
    v.setXYZ(i, v.getX(i) * k * 1.3, Math.max(-0.4, v.getY(i) * k * 0.8), v.getZ(i) * k);
  }
  rock.computeVertexNormals();
  many(
    rock,
    new THREE.MeshStandardMaterial({ color: 0x8b8780, roughness: 0.9 }),
    rocks.map(([x, z], i) => high(x, z, 0.42).concat(i * 1.7)),
  );
  for (const q of [...seats, ...rocks]) poles.push([...q, 0.75]);

  // ---- a sculpture of bent steel ribbons on the lawn near building D
  {
    const [x, z] = [1692, 1131],
      y = height(x, z);
    for (let k = 0; k < 3; k++) {
      const c = new THREE.CatmullRomCurve3(
        [0, 1, 2, 3, 4, 5, 6].map(
          (i) =>
            new THREE.Vector3(
              x + Math.cos(i * 1.1 + k * 2.1) * (1.7 - i * 0.12),
              y - 0.2 + i * 0.75,
              z + Math.sin(i * 1.1 + k * 2.1) * (1.7 - i * 0.12),
            ),
        ),
      );
      out.metal.add(
        new THREE.TubeGeometry(c, LOW ? 24 : 60, 0.13, LOW ? 6 : 12),
        tint(['#c0392b', '#d8d9d6', '#2d64ad'][k]),
      );
    }
    poles.push([x, z, 1.9]);
  }

  // ---- ponds with stones and reeds round them
  const water = new Faces(),
    reeds = [],
    stones = [];
  for (const p of map.ponds) {
    const y = height(...[0, 1].map((k) => p.reduce((a, q) => a + q[k], 0) / p.length)) + 0.55, // see build-terrain.mjs
      flat = p.map((q) => new THREE.Vector2(...q));
    for (const t of THREE.ShapeUtils.triangulateShape(flat, [])) {
      const f = t.map((k) => [p[k][0], y, p[k][1]]);
      water.quad([f[0], f[1], f[2], f[2]], up, [1, 1, 1]);
    }
    const near = p.some((q) => surf(...q) !== 0);
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (near) colliders.push([...a, ...b]);
      for (let u = 0; u < L; u += 0.9) {
        const x = a[0] + ((b[0] - a[0]) * u) / L + (r() - 0.5) * 0.4,
          z = a[1] + ((b[1] - a[1]) * u) / L + (r() - 0.5) * 0.4;
        stones.push([x, Math.max(y, height(x, z)) + 0.02, z, r() * 6, 0.25 + r() * 0.35]);
        if (r() < 0.55)
          reeds.push([x + (r() - 0.5), Math.max(y, height(x, z)) - 0.05, z + (r() - 0.5), r() * 6, 0.7 + r() * 0.7]);
      }
    });
  }
  const pond = new THREE.Mesh(
    water.geometry(),
    new THREE.MeshStandardMaterial({ color: 0x23352e, roughness: 0.06, metalness: 0.35 }),
  );
  pond.receiveShadow = true;
  root.add(pond);
  many(rock, new THREE.MeshStandardMaterial({ color: 0x7d7a70, roughness: 0.95 }), stones);
  const reed = new Parts();
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7,
      d = 0.05 + (i % 3) * 0.1;
    reed.rod(
      [Math.cos(a) * d, 0, Math.sin(a) * d],
      [Math.cos(a) * d * 3, 1.1 + (i % 4) * 0.14, Math.sin(a) * d * 3],
      0.018,
      i % 2 ? '#6f8a3c' : '#8a9a4c',
      0.004,
      4,
    );
    if (i % 4 === 0) reed.cyl(0.03, 0.03, 0.2, Math.cos(a) * d * 3, 1.2, Math.sin(a) * d * 3, '#5a3a22', 6);
  }
  many(reed.geometry(), colored({ roughness: 0.9 }), reeds);

  // ---- all faces of one material become one mesh
  const glass = {
      ribbon: windowPicture({ frame: '#9aa2a5', seed: 12 }),
      green: windowPicture({ frame: '#1f6a4e', seed: 33, tall: true, tone: '#1c2f2b' }),
      dark: windowPicture({ frame: '#3a3431', seed: 51, tall: true }),
    },
    mats = {
      panel: colored({ ...panels(), roughness: 0.5, metalness: 0.1 }),
      brick: colored({ ...bricks(), roughness: 0.92 }),
      metal: colored({ roughness: 0.5, metalness: 0.15 }),
      roof: colored({ ...T.slab, roughness: 1 }),
      ...glass,
    };
  for (const k in out) {
    if (!out[k].p.length) continue;
    const m = new THREE.Mesh(out[k].geometry(), mats[k]);
    m.castShadow = !(k in glass);
    m.receiveShadow = true;
    root.add(m);
    out[k] = null; // the lists behind the mesh are large
  }
  rigid(root);
  scene.add(root, ground);

  function nearWay(x, z) {
    // from the end of the northern road over the Forum to the southern one
    const way = [
      [1690, 1204],
      [1688, 1222],
      [1692, 1240],
      [1709, 1240],
    ];
    let d = Infinity;
    for (let i = 1; i < way.length; i++) {
      const [a, b] = [way[i - 1], way[i]],
        [dx, dz] = [b[0] - a[0], b[1] - a[1]],
        t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
      d = Math.min(d, Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z));
    }
    return d;
  }
  return {
    root,
    colliders,
    poles,
    heads,
    setNight(n) {
      for (const k in glass) glass[k].emissiveIntensity = n * 1.1;
      for (const [m, k] of glow) m.emissiveIntensity = n * k;
      bulb.emissiveIntensity = 0.05 + n * 5;
    },
    inside: (x, z) => map.buildings.some((b) => b.own === 2 && inside(b.p, x, z)),
  };
}
