// Street-level detail from OpenStreetMap: shop signs, walls, fences, hedges, benches, shelters, lane arrows.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Soup, rng, inside } from './util.js';
import { placeSigns, seg } from './signs.js';
import { KERB } from './city.js';
import { rigid, height } from './terrain.js';

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z),
  std = (o) => new THREE.MeshStandardMaterial(o);

/** A yellow German post box: rounded edges, sloping lid with an overhang above the slot. */
function postBox() {
  const w = 0.31,
    d = 0.21,
    c = 0.045,
    q = new THREE.Shape();
  q.moveTo(-w + c, -d)
    .lineTo(w - c, -d)
    .quadraticCurveTo(w, -d, w, -d + c)
    .lineTo(w, d - c);
  q.quadraticCurveTo(w, d, w - c, d)
    .lineTo(-w + c, d)
    .quadraticCurveTo(-w, d, -w, d - c);
  q.lineTo(-w, -d + c).quadraticCurveTo(-w, -d, -w + c, -d);
  const slab = (h, y, bevel, k) =>
    new THREE.ExtrudeGeometry(q, {
      depth: h,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 3,
      curveSegments: 5,
    })
      .rotateX(-Math.PI / 2)
      .scale(k, 1, k)
      .translate(0, y, 0);
  const lid = slab(0.07, 1.46, 0.02, 1),
    p = lid.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.5) p.setY(i, p.getY(i) - Math.abs(p.getZ(i)) * 0.22);
  lid.computeVertexNormals();
  return mergeGeometries([slab(0.6, 0.79, 0.008, 0.98), lid]);
}

export function buildDetails(scene, map, T, surf) {
  const colliders = [],
    poles = [],
    night = [],
    r = rng(71);
  const add = (geo, mat, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // ------------------------------------------------------------ real shop names on their own street fronts
  const CH = 64,
    LONG = 512, // longest sign in the atlas; longer names are set narrower
    M = 86, // pixels per metre
    signs = new Soup(),
    back = new Soup(),
    ruler = document.createElement('canvas').getContext('2d');
  const STYLE = [
      ['#8d1f22', '#fff6e6'],
      ['#1c3a5e', '#fff'],
      ['#23462f', '#f4eeda'],
      ['#ece7dc', '#25211d'],
      ['#24262a', '#f3f3f0'],
      ['#b98a2a', '#21190a'],
      ['#5b2a4a', '#fff'],
      ['#d8d3c6', '#7a1c1c'],
      ['#0f5b66', '#fff'],
    ],
    FONT = [
      '600 38px Georgia, serif',
      '700 38px Arial',
      '600 38px "Avenir Next", Arial',
      '700 36px "Trebuchet MS", Arial',
    ];
  const font = new Map(),
    size = (n) => {
      if (!font.has(n)) font.set(n, FONT[Math.floor(r() * 4)]);
      ruler.font = font.get(n);
      return Math.min(LONG - 24, ruler.measureText(n).width);
    },
    shops = placeSigns(map.buildings, map.pois, surf, (n) => (size(n) + 34) / M);
  // the signs lie in rows on one picture, each only as wide as its name
  let px = 0,
    py = 0;
  for (const q of shops.signs) {
    q.pw = Math.ceil(q.w * M);
    if (px + q.pw + 4 > 4096) {
      px = 0;
      py += CH;
    }
    [q.cx, q.cy] = [px, py];
    px += q.pw + 4;
  }
  const cv = Object.assign(document.createElement('canvas'), { width: 4096, height: Math.max(CH, py + CH) }),
    x = cv.getContext('2d');
  for (const { n, b, a, c, s, w, L, nx, nz, row, cx, cy, pw } of shops.signs) {
    const dx = (c[0] - a[0]) / L,
      dz = (c[1] - a[1]) / L;
    size(n);
    x.font = font.get(n);
    const [bg, fg] = STYLE[Math.floor(r() * STYLE.length)];
    x.fillStyle = bg;
    x.fillRect(cx, cy, pw + 4, CH);
    x.fillStyle = fg;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(n, cx + pw / 2, cy + CH / 2 + 2, pw - 14);
    const y = (b.gy ?? 0) + (b.s ? 3.46 : 2.95) + row * 0.66,
      h = 0.29,
      D = 0.17,
      P = (k, yy, d) => [a[0] + dx * (s + k) + nx * d, yy, a[1] + dz * (s + k) + nz * d],
      N = [nx, 0, nz],
      u0 = (cx + 1) / cv.width,
      u1 = (cx + pw - 1) / cv.width,
      v0 = 1 - (cy + CH - 5) / cv.height,
      v1 = 1 - (cy + 5) / cv.height,
      q = [
        [0, 0],
        [0, 0],
        [0, 0],
        [0, 0],
      ],
      k = [0.12, 0.12, 0.12];
    signs.quad(
      P(w / 2, y - h, D),
      P(-w / 2, y - h, D),
      P(-w / 2, y + h, D),
      P(w / 2, y + h, D),
      [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1],
      ],
      [1, 1, 1],
      [0, 0],
      N,
    );
    back.quad(
      P(w / 2, y + h, D),
      P(-w / 2, y + h, D),
      P(-w / 2, y + h, 0),
      P(w / 2, y + h, 0),
      q,
      k,
      [0, 0],
      [0, 1, 0],
    );
    back.quad(
      P(w / 2, y - h, 0),
      P(-w / 2, y - h, 0),
      P(-w / 2, y - h, D),
      P(w / 2, y - h, D),
      q,
      k,
      [0, 0],
      [0, -1, 0],
    );
    for (const g of [w / 2, -w / 2])
      back.quad(
        P(g, y - h, 0),
        P(g, y - h, D),
        P(g, y + h, D),
        P(g, y + h, 0),
        q,
        k,
        [0, 0],
        [dx * Math.sign(g), 0, dz * Math.sign(g)],
      );
  }
  const st = new THREE.CanvasTexture(cv);
  st.colorSpace = THREE.SRGBColorSpace;
  st.anisotropy = 8;
  const sm = std({
    map: st,
    emissiveMap: st,
    emissive: 0xffffff,
    emissiveIntensity: 0,
    roughness: 0.45,
    side: THREE.DoubleSide,
  });
  night.push((n) => (sm.emissiveIntensity = n * 1.25));
  rigid(add(signs.build(THREE), sm));
  rigid(add(back.build(THREE), std({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide })));

  // ------------------------------------------------------------ garden walls, fences, hedges (gaps are left where a road passes)
  const fc = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }),
    f = fc.getContext('2d');
  f.fillStyle = '#4a5250';
  for (let i = 0; i < 8; i++) f.fillRect(i * 16 + 5, 6, 5, 122);
  f.fillRect(0, 14, 128, 7);
  f.fillRect(0, 104, 128, 7);
  const ft = new THREE.CanvasTexture(fc);
  ft.colorSpace = THREE.SRGBColorSpace;
  ft.wrapS = THREE.RepeatWrapping;
  ft.anisotropy = 8;
  const soup = { wall: new Soup(), fence: new Soup(), hedge: new Soup() },
    W = { wall: 0.13, fence: 0, hedge: 0.33 },
    UV = { wall: 3, fence: 1, hedge: 1.6 };
  const run = (kind, a, b, h) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
      dx = (b[0] - a[0]) / L,
      dz = (b[1] - a[1]) / L,
      w = W[kind],
      s = soup[kind],
      k = UV[kind],
      c = kind === 'wall' ? [0.8, 0.77, 0.7] : [1, 1, 1],
      P = (q, y, o) => [q[0] - dz * o, y, q[1] + dx * o],
      t = [
        [0, 0],
        [L / k, 0],
        [L / k, h / k],
        [0, h / k],
      ];
    if (kind === 'fence') t[2][1] = t[3][1] = 1;
    s.quad(P(a, 0, w), P(b, 0, w), P(b, h, w), P(a, h, w), t, c, [0, 0], [-dz, 0, dx]);
    if (w) {
      s.quad(P(b, 0, -w), P(a, 0, -w), P(a, h, -w), P(b, h, -w), t, c, [0, 0], [dz, 0, -dx]);
      const v = [
        [0, 0],
        [L / k, 0],
        [L / k, (2 * w) / k],
        [0, (2 * w) / k],
      ];
      s.quad(P(a, h, w), P(b, h, w), P(b, h, -w), P(a, h, -w), v, c, [0, 0], [0, 1, 0]);
      for (const [q, e] of [
        [a, -1],
        [b, 1],
      ])
        s.quad(P(q, 0, w), P(q, 0, -w), P(q, h, -w), P(q, h, w), v, c, [0, 0], [dx * e, 0, dz * e]);
    }
    colliders.push([a[0], a[1], b[0], b[1]]);
  };
  const open = (px, pz) => {
    for (const [i, j] of [
      [0, 0],
      [1.4, 0],
      [-1.4, 0],
      [0, 1.4],
      [0, -1.4],
    ]) {
      const q = surf(px + i, pz + j);
      if (q === 1 || q === 2) return true;
    }
    return surf(px, pz) === 5 || Math.hypot(px, pz) < 34;
  };
  for (const b of map.barriers)
    for (let i = 1; i < b.p.length; i++) {
      const A = b.p[i - 1],
        B = b.p[i],
        L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (L < 0.4) continue;
      const n = Math.max(1, Math.round(L / 1.5)),
        at = (k) => [A[0] + ((B[0] - A[0]) * k) / n, A[1] + ((B[1] - A[1]) * k) / n],
        h = Math.min(3, b.h ?? { wall: 1.45, fence: 1.25, hedge: 1.3 }[b.k]);
      let from = -1;
      for (let k = 0; k <= n; k++) {
        const m = k < n ? at(k + 0.5) : null,
          free = m && !open(...m);
        if (free && from < 0) from = k;
        else if (!free && from >= 0) {
          run(b.k, at(from), at(k), h);
          from = -1;
        }
      }
    }
  // railway fence; the station building closes the gap itself. It never crosses a track, and lets people through to
  // the stairs and lifts of Trier West
  const track = (x, z) => map.rails.some((p) => p.some((q, i) => i && seg(x, z, p[i - 1], q)[0] < 1.9)),
    entrance = (x, z) => x < -1440 && z > 857 && z < 884;
  for (const ring of map.railFence)
    for (let i = 0; i < ring.length; i += 2) {
      const a = [ring[i], ring[i + 1]],
        j = (i + 2) % ring.length,
        b = [ring[j], ring[j + 1]];
      if (
        Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.3 &&
        ![0.1, 0.3, 0.5, 0.7, 0.9].some((t) => track(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) &&
        !entrance((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) &&
        Math.min(
          ...map.station.map(
            (p, k) => seg((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, p, map.station[(k + 1) % map.station.length])[0],
          ),
        ) > 1.2
      )
        run('fence', a, b, 1.5);
    }
  add(soup.wall.build(THREE), std({ ...T.slab, vertexColors: true, roughness: 0.95 }));
  add(
    soup.fence.build(THREE),
    std({ map: ft, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.4 }),
  );
  add(
    soup.hedge.build(THREE),
    std({
      map: T.grass.map,
      normalMap: T.grass.normalMap,
      normalScale: new THREE.Vector2(2.5, 2.5),
      color: 0x8fa070,
      roughness: 1,
    }),
  );

  // ------------------------------------------------------------ street furniture
  const o = new THREE.Object3D(),
    put = (parts, list) => {
      if (list.length)
        for (const [geo, mat] of parts) {
          const m = new THREE.InstancedMesh(geo, mat, list.length);
          list.forEach(([px, pz, a, y], i) => {
            o.position.set(px, y, pz);
            o.rotation.set(0, a, 0);
            o.updateMatrix();
            m.setMatrixAt(i, o.matrix);
          });
          m.castShadow = m.receiveShadow = true;
          m.computeBoundingSphere();
          scene.add(m);
        }
    };
  const roads = map.roads.filter((q) => q.k !== 'service'),
    kind = {};
  const face = (px, pz) => {
    let best = [40, 0];
    for (const q of roads)
      for (let i = 1; i < q.p.length; i++) {
        const d = seg(px, pz, q.p[i - 1], q.p[i])[0];
        if (d < best[0]) best = [d, -Math.atan2(q.p[i][1] - q.p[i - 1][1], q.p[i][0] - q.p[i - 1][0])];
      }
    return best[1];
  };
  for (const { p, k, a, n } of map.furniture) {
    const s = surf(...p),
      plat = map.platforms.find((q) => inside(q.p, ...p));
    if (!plat && (s === 1 || s === 5 || !s || Math.hypot(...p) < 26)) continue;
    (kind[k] ??= []).push([p[0], p[1], a != null ? (-(a - 90) * Math.PI) / 180 : face(...p), plat ? 0.87 : KERB, n]);
    if (!plat && k !== 'taxi' && k !== 'bollard') {
      if (k === 'shelter') {
        const c = Math.cos(kind[k].at(-1)[2]),
          q = -Math.sin(kind[k].at(-1)[2]);
        colliders.push([p[0] - c * 1.9, p[1] - q * 1.9, p[0] + c * 1.9, p[1] + q * 1.9]);
      } else poles.push([p[0], p[1], { bench: 0.45, bike: 0.4, post: 0.3, bin: 0.22 }[k] ?? 0.08]);
    }
  }
  const steel = std({ color: 0x42484b, roughness: 0.45, metalness: 0.6 }),
    wood = std({ color: 0x8a6238, roughness: 0.75 }),
    yellow = std({ color: 0xf2b705, roughness: 0.4 }),
    cyl = (r0, r1, h, px, y, pz) => new THREE.CylinderGeometry(r0, r1, h, 20).translate(px, y, pz);
  put(
    [
      [
        mergeGeometries(
          [0, 0.14, 0.28]
            .map((q) => box(1.7, 0.04, 0.11, 0, 0.45, q - 0.14))
            .concat([0.62, 0.78].map((q) => box(1.7, 0.1, 0.035, 0, q, 0.2))),
        ),
        wood,
      ],
      [
        mergeGeometries(
          [-0.65, 0.65].flatMap((q) => [box(0.06, 0.44, 0.42, q, 0.22, 0), box(0.05, 0.5, 0.05, q, 0.62, 0.23)]),
        ),
        steel,
      ],
    ],
    kind.bench ?? [],
  );
  put(
    [
      [
        mergeGeometries([
          cyl(0.2, 0.17, 0.62, 0, 0.62, 0),
          cyl(0.22, 0.22, 0.05, 0, 0.95, 0),
          cyl(0.04, 0.04, 0.4, 0, 0.2, 0),
        ]),
        steel,
      ],
    ],
    kind.bin ?? [],
  );
  put(
    [
      [postBox(), yellow],
      [
        mergeGeometries(
          [
            box(0.1, 0.8, 0.1, 0, 0.4, 0),
            box(0.46, 0.035, 0.45, 0, 1.4, 0),
            box(0.6, 0.012, 0.432, 0, 0.93, 0),
            ...[1, -1].flatMap((s) => [
              // the post horn, and the plate with the collection times
              new THREE.TorusGeometry(0.062, 0.013, 6, 20).translate(-0.02, 1.2, s * 0.216),
              box(0.17, 0.02, 0.012, 0.05, 1.147, s * 0.218),
              new THREE.CylinderGeometry(0.03, 0.01, 0.06, 10).rotateZ(-Math.PI / 2).translate(0.15, 1.147, s * 0.214),
              box(0.2, 0.09, 0.008, 0, 1.03, s * 0.216),
            ]),
          ].map((g) => g.toNonIndexed()),
        ),
        steel,
      ],
    ],
    kind.post ?? [],
  );
  put(
    [
      [
        mergeGeometries(
          [-0.9, 0, 0.9]
            .map((q) =>
              new THREE.TorusGeometry(0.36, 0.025, 10, 24, Math.PI)
                .rotateY(Math.PI / 2)
                .scale(1, 1.25, 1)
                .translate(q, 0.35, 0),
            )
            .concat(
              [-0.9, 0, 0.9].flatMap((q) =>
                [-0.36, 0.36].map((e) => new THREE.CylinderGeometry(0.025, 0.025, 0.36, 10).translate(q, 0.18, e)),
              ),
            )
            .map((q) => q.toNonIndexed()),
        ),
        steel,
      ],
    ],
    kind.bike ?? [],
  );
  put(
    [
      [
        mergeGeometries([
          box(4, 0.1, 1.7, 0, 2.45, 0),
          ...[-1.9, 1.9].flatMap((q) => [-0.7, 0.7].map((e) => box(0.07, 2.4, 0.07, q, 1.2, e))),
          box(2.6, 0.05, 0.36, 0, 0.5, 0.45),
        ]),
        steel,
      ],
      [
        mergeGeometries([box(3.8, 1.9, 0.02, 0, 1.3, 0.72), box(0.02, 1.9, 1.3, -1.9, 1.3, 0)]),
        std({ color: 0x9fb4b8, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.28 }),
      ],
    ],
    kind.shelter ?? [],
  );
  const hc = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }),
    hx = hc.getContext('2d');
  hx.fillStyle = '#0b7a3b';
  hx.beginPath();
  hx.arc(64, 64, 64, 0, 7);
  hx.fill();
  hx.fillStyle = '#f7d417';
  hx.beginPath();
  hx.arc(64, 64, 55, 0, 7);
  hx.fill();
  hx.fillStyle = '#0b7a3b';
  hx.font = '800 82px Arial';
  hx.textAlign = 'center';
  hx.textBaseline = 'middle';
  hx.fillText('H', 64, 69);
  const ht = new THREE.CanvasTexture(hc);
  ht.colorSpace = THREE.SRGBColorSpace;
  // name plates of the stops: every name once in the picture, in one or two lines
  const stops = kind.stop ?? [],
    title = (n) => (n ?? '').replace(/^Trier[ ,-]+(?!Hbf)/, '') || 'Trier',
    names = [...new Set(stops.map((q) => title(q[4])))],
    PW = 384,
    PH = 128,
    pc = Object.assign(document.createElement('canvas'), { width: PW, height: PH * Math.max(1, names.length) }),
    c2 = pc.getContext('2d'),
    plates = new Soup();
  names.forEach((n, i) => {
    c2.fillStyle = '#f4f3ee';
    c2.fillRect(0, i * PH, PW, PH);
    c2.fillStyle = '#0b7a3b';
    c2.fillRect(0, i * PH, PW, 10);
    c2.fillStyle = '#1b1d1c';
    c2.textAlign = 'center';
    c2.textBaseline = 'middle';
    c2.font = '700 44px Arial, sans-serif';
    let lines = [n];
    if (c2.measureText(n).width > PW - 24) {
      // break where both lines come out most alike
      const cuts = [...n.matchAll(/[/ -]+/g)].map((m) => m.index + m[0].length);
      if (cuts.length) {
        const k = cuts.sort((p, q) => Math.abs(p - n.length / 2) - Math.abs(q - n.length / 2))[0];
        lines = [n.slice(0, k).trim(), n.slice(k).trim()];
      }
    }
    lines.forEach((t, j) => c2.fillText(t, PW / 2, i * PH + 71 + (j - (lines.length - 1) / 2) * 48, PW - 20));
  });
  const nt = new THREE.CanvasTexture(pc);
  nt.colorSpace = THREE.SRGBColorSpace;
  nt.anisotropy = 8;
  for (const [sx, sz, a, y, n] of stops) {
    const i = names.indexOf(title(n)),
      [dx, dz] = [Math.sin(a), Math.cos(a)], // across the street, as the round sign
      v0 = 1 - (i + 1) / names.length,
      v1 = 1 - i / names.length;
    for (const k of [1, -1]) {
      const P = (q, h) => [sx + dx * q * k + dz * 0.045 * k, y + h, sz + dz * q * k - dx * 0.045 * k];
      plates.quad(
        P(0.42, 2.1),
        P(-0.42, 2.1),
        P(-0.42, 2.38),
        P(0.42, 2.38),
        [
          [0, v0],
          [1, v0],
          [1, v1],
          [0, v1],
        ],
        [1, 1, 1],
        [0, 0],
        [dz * k, 0, -dx * k],
      );
    }
  }
  const pm = std({ map: nt, emissiveMap: nt, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.5 });
  night.push((n) => (pm.emissiveIntensity = n * 0.22));
  add(plates.build(THREE), pm, false);
  put(
    [
      [cyl(0.035, 0.035, 2.9, 0, 1.45, 0), steel],
      [
        mergeGeometries([
          new THREE.CircleGeometry(0.29, 28).rotateY(Math.PI / 2).translate(0.045, 2.75, 0),
          new THREE.CircleGeometry(0.29, 28).rotateY(-Math.PI / 2).translate(-0.045, 2.75, 0),
        ]),
        std({ map: ht, roughness: 0.4 }),
      ],
      [
        mergeGeometries([box(0.04, 0.5, 0.36, 0, 1.6, 0.2), box(0.05, 0.3, 0.86, 0, 2.24, 0)]),
        std({ color: 0xe8e8e4, roughness: 0.5 }),
      ],
    ],
    kind.stop ?? [],
  );

  // ------------------------------------------------------------ turn arrows from the mapped lane directions
  const arr = new Soup(),
    Y = 0.013,
    white = [0.82, 0.82, 0.8],
    RECT = (a, b, c, d) => [
      [a, c],
      [b, c],
      [b, d],
      [a, d],
    ];
  const ARROW = {
    through: [
      RECT(-2.2, 0.7, -0.08, 0.08),
      [
        [0.6, -0.36],
        [2.2, 0],
        [0.6, 0.36],
      ],
    ],
    left: [
      RECT(-2.2, 0.4, -0.08, 0.08),
      RECT(0.24, 0.4, -0.62, -0.08),
      [
        [-0.2, -0.6],
        [0.84, -0.6],
        [0.32, -1.35],
      ],
    ],
  };
  ARROW.right = ARROW.left.map((p) => p.map(([a, b]) => [a, -b]));
  ARROW.slight_left = ARROW.left;
  ARROW.slight_right = ARROW.right;
  for (const q of map.roads)
    if (q.tl && q.o) {
      const lanes = q.tl.split('|'),
        total = q.p.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - q.p[i - 1][0], p[1] - q.p[i - 1][1]) : 0), 0);
      for (const back2 of [9, 30]) {
        if (total < back2 + 4) continue;
        let left = back2,
          i = q.p.length - 1,
          L;
        while ((L = Math.hypot(q.p[i][0] - q.p[i - 1][0], q.p[i][1] - q.p[i - 1][1])) < left) {
          left -= L;
          i--;
        }
        const a = q.p[i - 1],
          b = q.p[i],
          dx = (b[0] - a[0]) / L,
          dz = (b[1] - a[1]) / L,
          cx = b[0] - dx * left,
          cz = b[1] - dz * left,
          lw = (q.w - 0.6) / lanes.length;
        lanes.forEach((t, k) => {
          const off = -q.w / 2 + 0.3 + (k + 0.5) * lw;
          for (const d of t.split(';'))
            for (const poly of ARROW[d] ?? []) {
              const P = poly.map(([u, v]) => [cx + dx * u - dz * (v + off), Y, cz + dz * u + dx * (v + off)]);
              for (let j = 2; j < P.length; j++)
                arr.tri(P[0], P[j - 1], P[j], [0, 1, 0], [0, 0], [0, 0], [0, 0], white);
            }
        });
      }
    }
  add(
    arr.build(THREE),
    std({
      vertexColors: true,
      roughness: 0.7,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
      side: THREE.DoubleSide,
    }),
    false,
  );
  return { colliders, poles, bollards: kind.bollard ?? [], signs: shops, setNight: (n) => night.forEach((g) => g(n)) };
}
