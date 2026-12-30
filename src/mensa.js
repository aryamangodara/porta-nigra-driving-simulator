// Mensa and Audimax at the Forum of the university, after photographs: a low brick building under a wide, dark roof
// with ribs, the dark tower over the stage of the Audimax, tables in front, a round seat of brick and granite blocks.
import * as THREE from 'three';
import { Faces, plain, tint } from './campus-walls.js';
import { KERB } from './city.js';
import { Parts } from './parts.js';
import { LOW } from './quality.js';
import { height } from './terrain.js';
import { area } from './util.js';

const DARK = '#4b352f', // sheet metal of roof and tower
  RIB = '#5d443c',
  FRAME = '#2f2b29',
  /** Corners of the outline round the recessed entrance; the roof runs straight across it. */
  NICHE = [37, 44],
  TOWER = [1631, 1212],
  /** Round seats of brick: centre, first and last angle, inner radius. */
  SEATS = [
    [1697.5, 1166, 2.05, 4.55, 4.4],
    [1675, 1230, 2.25, 4.15, 4],
  ],
  BLOCKS = [
    [1670.2, 1238.6, 0.5],
    [1672.5, 1240, 0.62],
    [1674.9, 1241.1, 0.3],
    [1671.6, 1220.6, -0.7],
    [1673.9, 1219.2, -0.4],
  ],
  TABLES = [
    [1662.6, 1259, 0.17],
    [1662, 1264.5, 0.2],
    [1665.8, 1267.4, 0.9],
    [1667.4, 1256, 0.1],
    [1667.2, 1261.6, 0.25],
    [1670.6, 1265.6, 0.7],
    [1671.6, 1259, 0.05],
    [1661.6, 1231.2, -0.3],
    [1665.2, 1234.4, 0.2],
  ];

/** The outline moved outwards (d > 0) or inwards, corner by corner, so that both have the same corners. */
function moved(p, d) {
  const out = p.map((a, i) => {
    const b = p[(i + 1) % p.length],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
  });
  return p.map((a, i) => {
    const u = out.at(i - 1),
      v = out[i],
      w = Math.max(0.5, 1 + u[0] * v[0] + u[1] * v[1]);
    return [a[0] + ((u[0] + v[0]) * d) / w, a[1] + ((u[1] + v[1]) * d) / w];
  });
}

/** p: outline from the map, top: height of the roof; the rest are the lists of campus.js. */
export function buildMensa({ p, top, out, text, many, colored, poles, colliders }) {
  const boards = [],
    up = [0, 1, 0],
    metal = out.metal;

  // ---- the roof
  let ring = plain(
    p.filter((_, i) => i <= NICHE[0] || i >= NICHE[1]),
    1.2,
  );
  if (area(ring) < 0) ring.reverse();
  ring = ring.filter((a, i) => {
    const b = ring[(i + 1) % ring.length];
    return Math.hypot(b[0] - a[0], b[1] - a[1]) > 1.6;
  });
  const [edge, brow, inner] = [moved(ring, 1.9), moved(ring, 0.4), moved(ring, -0.6)],
    [low, lip, high] = [top - 1.05, top - 0.72, top + 0.55],
    at = (q, y) => [q[0], y, q[1]],
    mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  ring.forEach((a, i) => {
    const j = (i + 1) % ring.length,
      L = Math.hypot(edge[j][0] - edge[i][0], edge[j][1] - edge[i][1]),
      l = Math.hypot(ring[j][0] - a[0], ring[j][1] - a[1]),
      n = [(ring[j][1] - a[1]) / l, -(ring[j][0] - a[0]) / l],
      lean = [n[0], 1.1, n[1]];
    metal.quad(
      [at(edge[i], low), at(edge[j], low), at(edge[j], lip), at(edge[i], lip)],
      [n[0], 0, n[1]],
      tint('#3a2925'),
    );
    metal.quad([at(edge[i], lip), at(edge[j], lip), at(brow[j], high), at(brow[i], high)], lean, tint(DARK));
    metal.quad([at(brow[i], high), at(brow[j], high), at(inner[j], high), at(inner[i], high)], up, tint(RIB));
    metal.quad(
      [at(inner[i], high), at(inner[j], high), at(inner[j], top), at(inner[i], top)],
      [-n[0], 0, -n[1]],
      tint(DARK),
    );
    // standing seams of the metal sheets
    const m = Math.round(L / (LOW ? 1.3 : 0.65));
    for (let k = 1; k < m; k++) {
      const [t0, t1] = [(k - 0.045) / m, (k + 0.045) / m],
        rise = (q, y) => [q[0] + n[0] * 0.06, y + 0.06, q[1] + n[1] * 0.06],
        [e0, e1, b0, b1] = [
          mix(edge[i], edge[j], t0),
          mix(edge[i], edge[j], t1),
          mix(brow[i], brow[j], t0),
          mix(brow[i], brow[j], t1),
        ];
      metal.quad([rise(e0, lip), rise(e1, lip), rise(b1, high), rise(b0, high)], lean, tint(RIB));
      if (LOW) continue;
      metal.quad([at(e0, lip), rise(e0, lip), rise(b0, high), at(b0, high)], [-n[1], 0, n[0]], tint(DARK));
      metal.quad([at(e1, lip), rise(e1, lip), rise(b1, high), at(b1, high)], [n[1], 0, -n[0]], tint(DARK));
    }
  });
  const cover = (q, y, face, faces, color) => {
    for (const t of THREE.ShapeUtils.triangulateShape(
      q.map((k) => new THREE.Vector2(...k)),
      [],
    )) {
      const f = t.map((k) => at(q[k], y));
      faces.quad(
        [f[0], f[1], f[2], f[2]],
        face,
        color,
        [...f, f[2]].map((k) => [k[0] / 3, k[2] / 3]),
      );
    }
  };
  cover(edge, low, [0, -1, 0], metal, tint('#8b7763')); // boards under the eaves
  cover(inner, top + 0.12, up, out.roof, tint('#a9b0b6'));

  // ---- the tower: ten sides, upright ribs, a flat top
  {
    const [x, z] = TOWER,
      N = 10,
      R = 7.3,
      H = 7.4,
      P = (k, r, y) => [
        x + Math.sin(((k + 0.2) / N) * 2 * Math.PI) * r,
        y,
        z + Math.cos(((k + 0.2) / N) * 2 * Math.PI) * r,
      ],
      crown = [];
    for (let k = 0; k < N; k++) {
      const [a, b] = [P(k, R, top), P(k + 1, R, top)],
        n = [(a[0] + b[0]) / 2 - x, 0, (a[2] + b[2]) / 2 - z],
        l = Math.hypot(...n),
        o = [n[0] / l, n[2] / l],
        m = LOW ? 5 : 9;
      metal.quad([a, b, [b[0], top + H, b[2]], [a[0], top + H, a[2]]], n, tint(k % 2 ? DARK : '#50392f'));
      for (let q = 0; q <= m; q++) {
        const c = mix([a[0], a[2]], [b[0], b[2]], q / m),
          s = [(b[0] - a[0]) / (m * 9), (b[2] - a[2]) / (m * 9)];
        metal.bar(
          [c[0] - s[0], c[1] - s[1]],
          [c[0] + s[0], c[1] + s[1]],
          top,
          top + H,
          o,
          0,
          q % m ? 0.14 : 0.24,
          tint(RIB),
        );
      }
      metal.bar([a[0], a[2]], [b[0], b[2]], top + H, top + H + 0.3, o, -0.4, 0.3, tint('#3a2925'));
      crown.push([a[0], a[2]]);
    }
    cover(crown, top + H + 0.12, up, out.roof, tint('#8c8a86'));
  }
  // slanting brick rooms on the roof, seen from the woods in the west
  for (const [x, z, a, w, d] of [
    [1622, 1261, 1.9, 9, 7],
    [1632, 1267, 1.3, 8, 6],
    [1621.5, 1246, 1.75, 7, 6],
  ]) {
    const [c, s] = [Math.cos(a), Math.sin(a)],
      q = (u, y, v) => [x + u * c - v * s, top + y, z + u * s + v * c],
      face = (f, n, l) =>
        out.brick.quad(f, n, tint('#94584a'), [
          [0, 0],
          [l, 0],
          [l, f[2][1] - f[0][1]],
          [0, f[3][1] - f[0][1]],
        ]),
      [h0, h1] = [0.5, 3.3];
    face([q(-w / 2, 0, d / 2), q(w / 2, 0, d / 2), q(w / 2, h1, d / 2), q(-w / 2, h1, d / 2)], [-s, 0, c], w);
    face([q(-w / 2, 0, -d / 2), q(w / 2, 0, -d / 2), q(w / 2, h0, -d / 2), q(-w / 2, h0, -d / 2)], [s, 0, -c], w);
    for (const e of [-1, 1])
      face(
        [q((e * w) / 2, 0, -d / 2), q((e * w) / 2, 0, d / 2), q((e * w) / 2, h1, d / 2), q((e * w) / 2, h0, -d / 2)],
        [e * c, 0, e * s],
        d,
      );
    metal.quad(
      [
        q(-w / 2 - 0.2, h0, -d / 2 - 0.2),
        q(w / 2 + 0.2, h0, -d / 2 - 0.2),
        q(w / 2 + 0.2, h1 + 0.1, d / 2 + 0.2),
        q(-w / 2 - 0.2, h1 + 0.1, d / 2 + 0.2),
      ],
      up,
      tint(DARK),
    );
  }

  // ---- glass fronts with doors, in front of the masonry
  const front = (a, b, toward, y0, y1, door) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
      e = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    let n = [e[1], -e[0]];
    if (n[0] * (toward[0] - a[0]) + n[1] * (toward[1] - a[1]) < 0) n = n.map((v) => -v);
    const q = (u, y, d) => [a[0] + e[0] * u + n[0] * d, y, a[1] + e[1] * u + n[1] * d],
      on = (u) => [a[0] + e[0] * u, a[1] + e[1] * u],
      m = Math.max(1, Math.round(L / 1.25)),
      s = ((Math.abs(a[0] * 7) | 0) % 8) / 8,
      bar = (u0, u1, v0, v1, d, c = FRAME) => metal.bar(on(u0), on(u1), v0, v1, n, 0.1, d, tint(c));
    out.dark.quad(
      [q(0, y0, 0.14), q(L, y0, 0.14), q(L, y1, 0.14), q(0, y1, 0.14)],
      [n[0], 0, n[1]],
      [1, 1, 1],
      [
        [s, 0],
        [s + L / 13.2, 0],
        [s + L / 13.2, 1],
        [s, 1],
      ],
    );
    for (let k = 0; k <= m; k++) {
      const u = Math.min(L - 0.04, Math.max(0.04, (k * L) / m));
      bar(u - 0.04, u + 0.04, y0, y1, 0.24);
      if (door && k < m)
        for (const g of [0.44, 0.56]) {
          const h = ((k + g) * L) / m;
          bar(h - 0.02, h + 0.02, y0 + 0.75, y0 + 1.55, 0.3, '#c9ccca');
        }
    }
    bar(0, L, y0, y0 + 0.14, 0.26);
    bar(0, L, y0 + 2.3, y0 + 2.4, 0.26);
    bar(0, L, y1 - 0.12, y1, 0.26);
    return { n, q };
  };
  const floor = top - 4.6;
  for (let i = NICHE[0]; i < NICHE[1]; i++) front(p[i], p[i + 1], [1657, 1245.5], floor - 0.1, floor + 3.1, i > 39);
  for (const [x, z] of [
    [1657.4, 1240.6],
    [1659.6, 1251],
  ]) {
    const y = height(x, z);
    metal.add(
      new THREE.CylinderGeometry(0.13, 0.13, low - y + 0.3, 14).translate(x, (low + y - 0.3) / 2, z),
      tint('#e2b723'),
    );
    poles.push([x, z, 0.16]);
  }
  // the Audimax opens towards the path from the library
  front(p[34], p[35], [1652, 1215], floor - 0.1, floor + 3.1, true);

  // ---- names on the edge of the roof
  const name = (word, a, b, w, y, side = 0) => {
    const m = mix(a, b, 0.5),
      L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];
    if (n[side] * (side ? -1 : 1) < 0) n = n.map((v) => -v);
    const h = w / 5,
      plate = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        text(1024, 205, (c) => {
          c.fillStyle = '#2b211e';
          c.fillRect(0, 0, 1024, 205);
          c.fillStyle = '#f3efe4';
          c.font = '700 132px "Helvetica Neue", Arial';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(word, 512, 110, 960);
        }),
      ),
      d = 2.12;
    plate.position.set(m[0] + n[0] * d, y, m[1] + n[1] * d);
    plate.rotation.y = Math.atan2(n[0], n[1]);
    boards.push(plate);
    const s = [((b[0] - a[0]) / L) * (w / 2 + 0.06), ((b[1] - a[1]) / L) * (w / 2 + 0.06)];
    metal.bar(
      [m[0] - s[0], m[1] - s[1]],
      [m[0] + s[0], m[1] + s[1]],
      y - h / 2 - 0.06,
      y + h / 2 + 0.06,
      n,
      d - 0.25,
      d - 0.02,
      tint(FRAME),
    );
  };
  name('MENSA', p[NICHE[0]], p[NICHE[1]], 5.6, top - 0.35);
  name('AUDIMAX', p[34], p[35], 4.4, top - 0.35, 1);

  // ---- what there is to eat today
  {
    const [x, z] = [1661.6, 1252.8],
      y = height(x, z) + KERB,
      a = 0.25,
      n = [Math.cos(a), Math.sin(a)],
      e = [-n[1], n[0]],
      menu = text(512, 768, (c) => {
        c.fillStyle = '#22302a';
        c.fillRect(0, 0, 512, 768);
        c.strokeStyle = '#a8793f';
        c.lineWidth = 26;
        c.strokeRect(0, 0, 512, 768);
        c.fillStyle = '#f2ecd8';
        c.textAlign = 'center';
        c.font = '700 66px "Chalkboard", "Comic Sans MS", Arial';
        c.fillText('Heute', 256, 110);
        c.font = '400 40px "Chalkboard", "Comic Sans MS", Arial';
        ['Linsencurry (vegan)', 'Currywurst mit Pommes', 'Flammkuchen', 'Salatbar'].forEach((w, i) =>
          c.fillText(w, 256, 230 + i * 104, 430),
        );
        c.fillStyle = '#e8c766';
        c.fillText('Guten Appetit!', 256, 690, 430);
      });
    metal.bar(
      [x - e[0] * 0.4, z - e[1] * 0.4],
      [x + e[0] * 0.4, z + e[1] * 0.4],
      y,
      y + 1.2,
      n,
      -0.05,
      0.05,
      tint('#a8793f'),
    );
    for (const s of [1, -1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 1.17), menu);
      m.position.set(x + n[0] * 0.056 * s, y + 0.6, z + n[1] * 0.056 * s);
      m.rotation.y = Math.atan2(n[0] * s, n[1] * s);
      boards.push(m);
    }
    poles.push([x, z, 0.4]);
  }

  // ---- tables with benches, some under a parasol
  const table = new Parts(),
    wood = ['#8a6a48', '#7d5f40', '#94734f'];
  for (let k = 0; k < 5; k++) table.box(2, 0.05, 0.145, 0, 0.75, (k - 2) * 0.16, wood[k % 3]);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 2; k++) table.box(2, 0.05, 0.14, 0, 0.45, s * (0.68 + k * 0.155), wood[k]);
    for (const x of [-0.7, 0.7]) {
      table.rod([x, 0, s * 0.72], [x, 0.74, s * 0.24], 0.035, '#3c4144', 0.035, 6);
      table.box(0.05, 0.05, 0.8, x, 0.41, s * 0.42, '#3c4144');
    }
  }
  many(
    table.geometry(),
    colored({ roughness: 0.85 }),
    TABLES.map(([x, z, a]) => [x, height(x, z) + KERB, z, a + Math.PI / 2]),
  );
  const shade = new Parts();
  shade.cyl(0.03, 0.03, 2.6, 0, 1.3, 0, '#d9d6cc', 8).cyl(0.3, 0.34, 0.08, 0, 0.04, 0, '#7b7d7c', 16);
  for (let k = 0; k < 8; k++)
    shade.add(
      new THREE.ConeGeometry(1.75, 0.55, 1, 1, true, (k * Math.PI) / 4, Math.PI / 4).translate(0, 2.55, 0),
      k % 2 ? '#f1ead9' : '#a8352c',
    );
  many(
    shade.geometry(),
    colored({ roughness: 0.9, side: THREE.DoubleSide }),
    TABLES.filter((_, i) => i % 2 === 0).map(([x, z, a]) => [x, height(x, z) + KERB, z, a]),
  );
  for (const [x, z] of TABLES) poles.push([x, z, 0.95]);

  // ---- round seats of brick in four steps
  for (const [x, z, from, to, r0] of SEATS) {
    const y = height(x, z);
    for (let k = 0; k < 4; k++) {
      const R = r0 + k * 1.05,
        n = 26,
        c = tint('#8f4a3a', 0.9 + (k % 2) * 0.14),
        y1 = y + KERB + 0.4 * (k + 1);
      for (let i = 0; i < n; i++) {
        const [a, b] = [i, i + 1].map((q) => from + (q / n) * (to - from)),
          P = (t, d, h) => [x + Math.cos(t) * d, h, z + Math.sin(t) * d],
          m = [-Math.cos((a + b) / 2), 0, -Math.sin((a + b) / 2)],
          uv = (v0, v1) => [
            [a * R, v0],
            [b * R, v0],
            [b * R, v1],
            [a * R, v1],
          ];
        out.brick.quad([P(a, R, y - 0.6), P(b, R, y - 0.6), P(b, R, y1), P(a, R, y1)], m, c, uv(0, y1 - y));
        metal.quad(
          [P(a, R, y1), P(b, R, y1), P(b, R + 1.06, y1), P(a, R + 1.06, y1)],
          up,
          tint('#b1a898', 0.95 + (i % 2) * 0.05),
        );
        if (k === 3) {
          const q = R + 1.06;
          out.brick.quad(
            [P(a, q, y - 1.4), P(b, q, y - 1.4), P(b, q, y1), P(a, q, y1)],
            m.map((v) => -v),
            c,
            uv(0, 3),
          );
          colliders.push([P(a, q, 0)[0], P(a, q, 0)[2], P(b, q, 0)[0], P(b, q, 0)[2]]);
        }
        if (!k) colliders.push([P(a, R, 0)[0], P(a, R, 0)[2], P(b, R, 0)[0], P(b, R, 0)[2]]);
      }
    }
    // the cheeks at both ends of the steps
    for (const [t, s] of [
      [from, 1],
      [to, -1],
    ])
      for (let k = 0; k < 4; k++) {
        const [a, b] = [r0 + k * 1.05, r0 + (k + 1) * 1.05 + 0.01],
          P = (d, h) => [x + Math.cos(t) * d, h, z + Math.sin(t) * d],
          y1 = y + KERB + 0.4 * (k + 1);
        out.brick.quad(
          [P(a, y - 1), P(b, y - 1), P(b, y1), P(a, y1)],
          [Math.sin(t) * s, 0, -Math.cos(t) * s],
          tint('#8f4a3a'),
          [
            [0, 0],
            [1, 0],
            [1, 2.5],
            [0, 2.5],
          ],
        );
        if (!k) colliders.push([P(r0, 0)[0], P(r0, 0)[2], P(r0 + 4.2, 0)[0], P(r0 + 4.2, 0)[2]]);
      }
  }

  // ---- rough blocks of granite in rows
  const block = new THREE.BoxGeometry(2.5, 0.75, 1.35, 3, 1, 2).toNonIndexed(),
    v = block.attributes.position;
  for (let i = 0; i < v.count; i++) {
    const [x, y, z] = [v.getX(i), v.getY(i), v.getZ(i)],
      w = Math.sin(x * 5.1 + z * 3.7) * 0.09;
    v.setXYZ(
      i,
      x * (y > 0 ? 0.86 : 1) + w,
      y > 0 ? 0.42 + 0.16 * Math.sin(x * 1.9 + 1) + w : -0.35,
      z * (y > 0 ? 0.8 : 1) - w,
    );
  }
  block.computeVertexNormals();
  many(
    block,
    new THREE.MeshStandardMaterial({ color: 0xa3a097, roughness: 0.95 }),
    BLOCKS.map(([x, z, a], i) => [x, height(x, z) + KERB + 0.2, z, -a + (i % 2) * Math.PI, 0.9 + (i % 3) * 0.08]),
  );
  for (const [x, z, a] of BLOCKS)
    for (const s of [-0.62, 0.62]) poles.push([x + Math.cos(a) * s, z + Math.sin(a) * s, 0.62]);

  /** Places that are taken, as [x, z, radius]: lamps and seats keep away from them. */
  const taken = [
    ...TABLES.map(([x, z]) => [x, z, 2.6]),
    ...BLOCKS.map(([x, z]) => [x, z, 2.4]),
    ...SEATS.map(([x, z]) => [x, z, 9.6]),
    [1657, 1246, 7],
  ];
  return { boards, taken: (x, z) => taken.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2]) };
}
