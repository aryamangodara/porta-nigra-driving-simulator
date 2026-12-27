// Trier Hauptbahnhof (1953 building), platforms, tracks, a regional train and the bus bays.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Soup, rng } from './util.js';
import { snowCap } from './weather.js';
import { flatMesh, groundMat, uniforms, KERB } from './city.js';

// Local frame: origin at the middle of the hall front, +x north-east along the facade, +z into the building.
const O = [555.34, 308.57],
  A = Math.atan2(0.843, 0.538),
  CA = Math.cos(A),
  SA = Math.sin(A);
export const stationWorld = (x, z) => [O[0] + x * CA + z * SA, O[1] - x * SA + z * CA];
export const STATION_SPAWN = [531, 278.5, 0.88];
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const std = (o) => new THREE.MeshStandardMaterial(o);
const canvasTex = (w, h, draw) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

export function buildStation(scene, map, T) {
  const root = new THREE.Group(),
    colliders = [],
    poles = [],
    night = [];
  scene.add(root);
  const mesh = (geos, mat, parent = root, shadow = true) => {
    const m = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], mat);
    m.castShadow = m.receiveShadow = shadow;
    parent.add(m);
    return m;
  };
  const glowing = (mat, k) => {
    night.push((n) => (mat.emissiveIntensity = k(n)));
    return mat;
  };

  // ------------------------------------------------------------ building
  const g = new THREE.Group();
  g.position.set(O[0], 0, O[1]);
  g.rotation.y = A;
  root.add(g);
  const P = { plaster: [], stone: [], glass: [], lit: [], shop: [], white: [], dark: [], wood: [], roof: [] },
    r = rng(53),
    BACK = 17.4;
  const win = (x, y, w, h, z, s, cross = true) => {
    // s = -1 faces the square, +1 faces the tracks
    const f = 0.34;
    for (const [a, b, c, d] of [
      [w + 2 * f, f, 0, h / 2 + f / 2],
      [w + 2 * f, f, 0, -h / 2 - f / 2],
      [f, h, -w / 2 - f / 2, 0],
      [f, h, w / 2 + f / 2, 0],
    ])
      P.stone.push(box(a, b, 0.24, x + c, y + d, z + s * 0.05));
    (h > 3 ? P.shop : r() < 0.4 ? P.lit : P.glass).push(box(w, h, 0.06, x, y, z + s * 0.02));
    const t = 0.09;
    for (const c of [-w / 2 + t / 2, 0, w / 2 - t / 2]) P.white.push(box(t, h, 0.12, x + c, y, z + s * 0.04));
    for (const d of cross ? [-h / 2 + t / 2, 0, h / 2 - t / 2] : [h / 2 - t / 2, h / 2 - 1.2])
      P.white.push(box(w, t, 0.12, x, y + d, z + s * 0.04));
  };
  const wing = (x0, x1, z0, bays, first, step) => {
    const w = x1 - x0,
      m = (x0 + x1) / 2,
      H = 12.6,
      d = BACK - z0;
    P.plaster.push(box(w, H, d, m, H / 2, z0 + d / 2));
    P.dark.push(box(w + 0.1, 0.75, d + 0.1, m, 0.37, z0 + d / 2));
    P.wood.push(box(w + 1.8, 0.14, d + 2, m, H + 0.05, z0 + d / 2));
    P.roof.push(box(w + 2, 0.32, d + 2.2, m, H + 0.28, z0 + d / 2), box(w - 3, 0.5, d - 5, m, H + 0.65, z0 + d / 2));
    for (let i = 0; i < bays; i++)
      for (const [z, s] of [
        [z0, -1],
        [BACK, 1],
      ]) {
        const x = first + i * step;
        win(x, 2.95, 2, 4.2, z, s, false);
        win(x, 7.35, 1.85, 2, z, s);
        win(x, 10.6, 1.85, 2, z, s);
      }
  };
  wing(10.5, 59.4, 1, 11, 12.9, 3.7);
  wing(-32.7, -10.5, 3.5, 5, -13.2, -3.8);
  // hall: six sandstone piers, tall glazing between them, dark canopy over the doors
  P.plaster.push(box(20.2, 15, BACK - 1.5, 0, 7.5, 1.5 + (BACK - 1.5) / 2));
  P.stone.push(
    box(0.5, 15, 3.4, -10.25, 7.5, 1.7),
    box(0.5, 15, 1.2, 10.25, 7.5, 0.6),
    box(20.4, 0.9, 1.1, 0, 14.6, 0.95),
    box(20.4, 0.5, 0.9, 0, 4.35, 1),
  );
  for (let i = 0; i < 6; i++) P.stone.push(box(0.95, 14.9, 1.1, -10 + i * 4, 7.45, 0.45));
  P.hall = [box(19.4, 9.6, 0.1, 0, 9.4, 1.35)];
  P.doors = [box(19.4, 3.9, 0.1, 0, 2.05, 1.35)];
  for (let i = 0; i < 5; i++) {
    const c = -8 + i * 4;
    for (const x of [-0.76, 0, 0.76]) P.dark.push(box(0.07, 9.6, 0.12, c + x, 9.4, 1.28));
    for (const y of [6.2, 7.8, 9.4, 11, 12.6]) P.dark.push(box(3.05, 0.07, 0.12, c, y, 1.28));
    for (const x of [-1.5, -0.5, 0.5, 1.5]) P.dark.push(box(0.1, 3.9, 0.14, c + x, 2.05, 1.28));
    P.dark.push(box(3.05, 0.14, 0.14, c, 2.75, 1.28));
  }
  P.wood.push(box(22.6, 0.14, BACK + 2.2, 0, 15.05, BACK / 2 - 0.2));
  P.roof.push(box(22.9, 0.36, BACK + 2.5, 0, 15.3, BACK / 2 - 0.2), box(18, 0.6, BACK - 5, 0, 15.7, BACK / 2));
  P.dark.push(box(19, 0.5, 5.6, 0, 3.95, -2.4));
  P.soffit = [box(18.4, 0.05, 5, 0, 3.68, -2.4)];
  for (const x of [-8.6, -3, 3, 8.6]) {
    P.dark.push(box(0.26, 3.7, 0.26, x, 1.85, -4.6));
    poles.push([...stationWorld(x, -4.6), 0.2]);
  }
  P.roof.push(box(92, 0.24, 4.4, 13.3, 4.5, BACK + 2));
  for (let x = -30; x < 59; x += 8) P.dark.push(box(0.2, 3.7, 0.2, x, 2.6, BACK + 3.4)); // platform 11 roof

  const M = {
    plaster: std({ color: 0xdedacf, roughness: 0.94 }),
    stone: std({ normalMap: T.slab.normalMap, roughnessMap: T.slab.roughnessMap, color: 0xa08f72 }),
    white: std({ color: 0xeeeeea, roughness: 0.55 }),
    dark: std({ color: 0x26272a, roughness: 0.55, metalness: 0.3 }),
    wood: std({ color: 0x9c6a38, roughness: 0.7 }),
    roof: snowCap(std({ color: 0x3c4146, roughness: 0.75 }), uniforms.uSnow),
    glass: std({ color: 0x141a1e, roughness: 0.05, metalness: 0.5 }),
    lit: glowing(std({ color: 0x141a1e, roughness: 0.05, metalness: 0.5, emissive: 0xffc27a }), (n) => n * 0.5),
    shop: glowing(
      std({ color: 0x2b2f2f, roughness: 0.06, metalness: 0.4, emissive: 0xffdca8 }),
      (n) => 0.04 + n * 0.42,
    ),
    hall: glowing(std({ color: 0x11181d, roughness: 0.04, metalness: 0.55, emissive: 0xffca86 }), (n) => n * 0.26),
    doors: glowing(
      std({ color: 0x1b1e1f, roughness: 0.06, metalness: 0.3, emissive: 0xffd9a0 }),
      (n) => 0.08 + n * 0.6,
    ),
    soffit: glowing(std({ color: 0x777777, emissive: 0xfff0d0 }), (n) => 0.15 + n * 1.5),
  };
  for (const k in P) mesh(P[k], M[k], g);

  const clock = canvasTex(256, 256, (x) => {
    x.fillStyle = '#f6f6f2';
    x.fillRect(0, 0, 256, 256);
    x.translate(128, 128);
    x.fillStyle = '#141414';
    for (let i = 0; i < 60; i++) {
      x.save();
      x.rotate((i * Math.PI) / 30);
      i % 5 ? x.fillRect(-1.5, -118, 3, 10) : x.fillRect(-4.5, -118, 9, 30);
      x.restore();
    }
  });
  const face = new THREE.Group();
  face.position.set(2, 11.2, -0.35);
  face.rotation.y = Math.PI;
  g.add(face);
  mesh([new THREE.CylinderGeometry(1.32, 1.32, 0.3, 48).rotateX(Math.PI / 2)], M.dark, face);
  mesh(
    [new THREE.CircleGeometry(1.22, 48).translate(0, 0, 0.16)],
    glowing(std({ map: clock, emissiveMap: clock, emissive: 0xffffff, roughness: 0.4 }), (n) => 0.1 + n * 0.75),
    face,
    false,
  );
  const hand = (w, l, z) => {
      const h = mesh([box(w, l, 0.02, 0, l / 2 - 0.15, z)], M.dark, face, false);
      return h;
    },
    hh = hand(0.12, 0.8, 0.19),
    mh = hand(0.08, 1.15, 0.21);
  const setClock = () => {
    const d = new Date(),
      m = d.getMinutes() + d.getSeconds() / 60;
    mh.rotation.z = (-m * Math.PI) / 30;
    hh.rotation.z = (-(d.getHours() % 12) - m / 60) * (Math.PI / 6);
  };
  setClock();
  const sign = (tex, w, h, x, y, z, ry, k = 1.4, parent = g) => {
    const m = mesh(
      [new THREE.PlaneGeometry(w, h)],
      glowing(
        std({ map: tex, emissiveMap: tex, emissive: 0xffffff, roughness: 0.5, side: THREE.DoubleSide }),
        (n) => 0.12 + n * k * 0.55,
      ),
      parent,
      false,
    );
    m.position.set(x, y, z);
    m.rotation.y = ry;
    return m;
  };
  const db = canvasTex(256, 180, (x) => {
    x.fillStyle = '#fff';
    x.fillRect(0, 0, 256, 180);
    x.strokeStyle = x.fillStyle = '#ec0016';
    x.lineWidth = 18;
    x.beginPath();
    x.roundRect(16, 16, 224, 148, 26);
    x.stroke();
    x.font = '800 118px Arial';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('DB', 128, 96);
  });
  mesh([box(2.2, 1.6, 0.4, -4.5, 5, -4.7)], M.dark, g);
  sign(db, 2, 1.42, -4.5, 5, -4.92, Math.PI, 1.6);
  const word = (s, bg, fg, w = 512, font = '700 46px Arial') =>
    canvasTex(w, 72, (x) => {
      x.fillStyle = bg;
      x.fillRect(0, 0, w, 72);
      x.fillStyle = fg;
      x.font = font;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(s, w / 2, 39, w - 24);
    });
  sign(word('PRESSE & BUCH', '#dedacf', '#55585a'), 5.6, 0.62, 31.4, 5.75, 0.83, Math.PI, 0.5);
  sign(word('Abfahrten · Departures', '#1c2f74', '#fff'), 4.2, 0.55, 2, 3.3, -4.75, Math.PI, 1);
  for (const [x0, x1, z0] of [
    [-32.7, -10.5, 3.5],
    [-10.5, 10.5, 0],
    [10.5, 59.4, 1],
  ])
    for (const [a, b] of [
      [
        [x0, z0],
        [x1, z0],
      ],
      [
        [x0, z0],
        [x0, BACK],
      ],
      [
        [x1, z0],
        [x1, BACK],
      ],
      [
        [x0, BACK],
        [x1, BACK],
      ],
    ])
      colliders.push([...stationWorld(...a), ...stationWorld(...b)]);

  // ------------------------------------------------------------ tracks and platforms
  scene.add(flatMesh(map.ground.ballast, KERB, groundMat(T.yard, 1.7, { color: 0x8d7f72, roughness: 1 })));
  const s = new Soup(),
    rust = [0.2, 0.12, 0.08],
    shine = [0.55, 0.55, 0.56],
    sleepers = [],
    wires = [],
    q0 = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
  for (const p of map.rails) {
    let run = 0;
    const nrm = p.map((_, i) => {
      const a = p[Math.max(0, i - 1)],
        b = p[Math.min(p.length - 1, i + 1)],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    });
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1],
        b = p[i],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.05) continue;
      const at = (k, o, y) => [p[k][0] + nrm[k][0] * o, y, p[k][1] + nrm[k][1] * o];
      for (const c of [-0.7525, 0.7525]) {
        const y = KERB + 0.24,
          e = 0.036;
        s.quad(
          at(i - 1, c + e, y),
          at(i, c + e, y),
          at(i, c - e, y),
          at(i - 1, c - e, y),
          q0,
          shine,
          [0, 0],
          [0, 1, 0],
        );
        for (const o of [e, -e])
          s.quad(
            at(i - 1, c + o, KERB),
            at(i, c + o, KERB),
            at(i, c + o, y),
            at(i - 1, c + o, y),
            q0,
            rust,
            [0, 0],
            [nrm[i][0] * Math.sign(o), 0, nrm[i][1] * Math.sign(o)],
          );
      }
      wires.push(...at(i - 1, 0, 5.7), ...at(i, 0, 5.7), ...at(i - 1, 0, 6.8), ...at(i, 0, 6.8));
      for (; run < L; run += 0.75)
        sleepers.push([
          a[0] + ((b[0] - a[0]) * run) / L,
          a[1] + ((b[1] - a[1]) * run) / L,
          -Math.atan2(b[1] - a[1], b[0] - a[0]),
        ]);
      run -= L;
    }
  }
  const rails = new THREE.Mesh(
    s.build(THREE),
    std({ vertexColors: true, roughness: 0.35, metalness: 0.75, side: THREE.DoubleSide }),
  );
  rails.receiveShadow = true;
  root.add(rails);
  root.add(
    new THREE.LineSegments(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)),
      new THREE.LineBasicMaterial({ color: 0x2a2c2e }),
    ),
  );
  const o = new THREE.Object3D(),
    inst = (geo, mat, list, cast = true) => {
      const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
      m.count = list.length;
      list.forEach(([x, z, a, y = 0], i) => {
        o.position.set(x, y, z);
        o.rotation.set(0, a, 0);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      m.castShadow = cast;
      m.receiveShadow = true;
      m.computeBoundingSphere();
      root.add(m);
    };
  inst(box(0.26, 0.12, 2.5, 0, KERB + 0.05, 0), std({ color: 0x77716a, roughness: 0.95 }), sleepers, false);

  const side = new Soup();
  for (const { p } of map.platforms) {
    root.add(flatMesh([[p.flat()]], 0.87, groundMat(T.slab, 3.4)));
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        n = [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l];
      side.quad(
        [b[0], 0, b[1]],
        [a[0], 0, a[1]],
        [a[0], 0.87, a[1]],
        [b[0], 0.87, b[1]],
        q0,
        [0.5, 0.49, 0.47],
        [0, 0],
        n,
      );
    });
  }
  root.add(new THREE.Mesh(side.build(THREE), std({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })));
  // island platform roof and name boards
  const a0 = [538, 412],
    a1 = [640, 254.5],
    pl = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]),
    pd = [(a1[0] - a0[0]) / pl, (a1[1] - a0[1]) / pl],
    pa = -Math.atan2(pd[1], pd[0]),
    isl = new THREE.Group();
  isl.position.set(a0[0], 0.87, a0[1]);
  isl.rotation.y = pa;
  root.add(isl);
  mesh(
    [
      box(pl, 0.16, 3.4, pl / 2, 3.75, -1.6).applyMatrix4(new THREE.Matrix4().makeRotationX(0)),
      box(pl, 0.16, 3.4, pl / 2, 3.75, 1.6),
      box(pl, 0.3, 0.3, pl / 2, 3.55, 0),
    ],
    M.roof,
    isl,
  );
  const cols = [],
    tubes = [];
  for (let x = 4; x < pl; x += 9) cols.push(box(0.24, 3.6, 0.24, x, 1.8, 0));
  for (let x = 6; x < pl; x += 6) for (const z of [-1.5, 1.5]) tubes.push(box(1.4, 0.05, 0.14, x, 3.63, z));
  mesh(cols, M.dark, isl);
  mesh(
    tubes,
    glowing(std({ color: 0xffffff, emissive: 0xf4f6ff }), (n) => 0.3 + n * 5),
    isl,
    false,
  );
  const hbf = word('Trier Hbf', '#1d3a8f', '#ffffff', 360);
  for (let x = 20; x < pl; x += 42)
    for (const z of [0.14, -0.14]) sign(hbf, 2.6, 0.55, x, 2.75, z, z > 0 ? 0 : Math.PI, 0.9, isl);
  // catenary masts wherever there is room between tracks
  const masts = [],
    d2 = (x, z) => {
      let m = 1e9;
      for (const p of map.rails)
        for (let i = 1; i < p.length; i++) {
          const a = p[i - 1],
            b = p[i],
            dx = b[0] - a[0],
            dz = b[1] - a[1],
            t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
          m = Math.min(m, Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z));
        }
      return m;
    };
  const track = map.track,
    cum = [0];
  for (let i = 1; i < track.length; i++)
    cum.push(cum[i - 1] + Math.hypot(track[i][0] - track[i - 1][0], track[i][1] - track[i - 1][1]));
  const len = cum.at(-1);
  const at = (d) => {
    d = Math.min(len - 0.01, Math.max(0, d));
    let i = 1;
    while (cum[i] < d) i++;
    const a = track[i - 1],
      b = track[i],
      t = (d - cum[i - 1]) / (cum[i] - cum[i - 1]);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[1] - a[1], b[0] - a[0])];
  };
  for (let d = 20; d < len; d += 48) {
    const [x, z, h] = at(d);
    for (const k of [2.6, -2.6, 3.2, -3.2, 7, -7, 11, -11]) {
      const X = x - Math.sin(h) * k,
        Z = z + Math.cos(h) * k;
      if (d2(X, Z) > 2.1) {
        masts.push([X, Z, -h + (k > 0 ? 0 : Math.PI)]);
        break;
      }
    }
  }
  inst(
    mergeGeometries([
      box(0.28, 8, 0.28, 0, 4, 0),
      box(0.08, 0.08, 3.4, 0, 6.9, -1.7),
      box(0.06, 0.06, 3.2, 0, 5.85, -1.6),
    ]),
    std({ color: 0x6f7a74, roughness: 0.6, metalness: 0.5 }),
    masts,
  );

  // ------------------------------------------------------------ red regional train, stops at platform 11
  const CAR = 18.4,
    N = 4,
    cars = [],
    red = std({ color: 0xc4121a, roughness: 0.32, metalness: 0.2 }),
    pane = glowing(
      std({ color: 0x0d1114, roughness: 0.05, metalness: 0.5, emissive: 0xffe2b0 }),
      (n) => 0.04 + n * 1.3,
    ),
    lamp = std({ color: 0xffffff, emissive: 0xfff2d8, emissiveIntensity: 6 }),
    tail = std({ color: 0x550000, emissive: 0xff1408, emissiveIntensity: 4 });
  const slope = (geo, dir) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++)
      if (p.getX(i) * dir > CAR / 2 - 0.6 && p.getY(i) > 2) p.setX(i, p.getX(i) - dir * (p.getY(i) - 2) * 0.55);
    geo.computeVertexNormals();
    return geo;
  };
  for (let i = 0; i < N; i++) {
    const c = new THREE.Group(),
      end = i === 0 ? -1 : i === N - 1 ? 1 : 0;
    let body = box(CAR - 0.3, 2.9, 2.85, 0, 2.55, 0);
    if (end) body = slope(body, end);
    mesh([body], red, c);
    mesh([box(CAR - 1.6, 0.35, 2.4, -end * 0.8, 4.15, 0)], M.roof, c);
    mesh([box(CAR - 0.8, 0.7, 2.3, 0, 0.8, 0)], M.dark, c);
    mesh([box(CAR - (end ? 4.6 : 1.4), 0.95, 2.9, -end * 1.2, 2.95, 0)], pane, c);
    mesh(
      [-5, 5].map((x) => box(1.3, 2.05, 2.93, x, 2.25, 0)),
      M.white,
      c,
    );
    mesh(
      [-5, 5].map((x) => box(1, 1, 2.96, x, 2.7, 0)),
      pane,
      c,
    );
    if (end) {
      mesh(
        [
          box(0.06, 1.1, 2.1, 0, 0, 0)
            .rotateZ(end * 0.5)
            .translate(end * (CAR / 2 - 0.62), 3, 0),
        ],
        M.glass,
        c,
      );
      mesh(
        [-0.95, 0.95].map((z) => box(0.08, 0.2, 0.34, end * (CAR / 2 - 0.13), 1.75, z)),
        end > 0 ? lamp : tail,
        c,
        false,
      );
    }
    root.add(c);
    cars.push(c);
  }
  let tStop = 0,
    bestD = 1e9;
  for (let d = 0; d < len; d += 1) {
    const [x, z] = at(d),
      e = Math.hypot(x - 597, z - 309);
    if (e < bestD) {
      bestD = e;
      tStop = d;
    }
  }
  const half = (N * CAR) / 2,
    V = 19,
    acc = 0.75,
    T1 = V / acc,
    D1 = (V * V) / (2 * acc);
  const approach = tStop + half,
    inT = (approach - D1) / V + T1,
    wait = 24,
    outD = len + half * 2 - tStop,
    outT = T1 + Math.max(0, outD - D1) / V,
    cycle = inT + wait + outT + 30;
  let clockT = 0;
  const update = (dt, t) => {
    if ((clockT -= dt) < 0) {
      clockT = 5;
      setClock();
    }
    let k = (t + inT + 4) % cycle,
      d; // first visit is already standing in the station
    if (k < inT) {
      const rem = inT - k;
      d = tStop - (rem < T1 ? 0.5 * acc * rem * rem : D1 + V * (rem - T1));
    } else if ((k -= inT) < wait) d = tStop;
    else {
      k -= wait;
      d = tStop + (k < T1 ? 0.5 * acc * k * k : D1 + V * (k - T1));
    }
    cars.forEach((c, i) => {
      const m = d - half + CAR * (i + 0.5),
        a = at(m - 6),
        b = at(m + 6);
      c.visible = m > 10 && m < len - 10;
      c.position.set((a[0] + b[0]) / 2, KERB + 0.2, (a[1] + b[1]) / 2);
      c.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    });
  };
  update(0, 0);

  // ------------------------------------------------------------ city buses in the bays
  const busPaint = [0xd9dcde, 0xb3151d, 0x1f5fa8];
  const bus = (x, z, h, col, line) => {
    const c = new THREE.Group();
    c.position.set(x, 0, z);
    c.rotation.y = -h;
    root.add(c);
    mesh([box(11.9, 2.55, 2.5, 0, 1.68, 0)], std({ color: col, roughness: 0.35 }), c);
    mesh([box(11.3, 0.25, 2.2, 0, 3.05, 0)], M.white, c);
    mesh([box(11.2, 1.15, 2.54, 0, 2.1, 0), box(11.96, 1.35, 2.2, 0, 2, 0)], pane, c);
    mesh(
      [-3.9, 0.4, 4.7].map((q) => box(1.25, 2.2, 0.05, q, 1.5, 1.27)),
      M.glass,
      c,
    );
    mesh(
      [-3.4, 3.1].flatMap((q) =>
        [-1, 1].map((e) =>
          new THREE.CylinderGeometry(0.48, 0.48, 0.3, 24).rotateX(Math.PI / 2).translate(q, 0.48, e * 1.13),
        ),
      ),
      M.dark,
      c,
    );
    mesh(
      [-0.9, 0.9].map((q) => box(0.05, 0.16, 0.36, -5.97, 0.95, q)),
      tail,
      c,
      false,
    );
    const t = canvasTex(256, 40, (k) => {
        k.fillStyle = '#0a0a0a';
        k.fillRect(0, 0, 256, 40);
        k.fillStyle = '#ffb52e';
        k.font = '700 30px monospace';
        k.textBaseline = 'middle';
        k.fillText(line, 8, 22, 240);
      }),
      f = mesh(
        [new THREE.PlaneGeometry(1.9, 0.3)],
        std({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 2 }),
        c,
        false,
      );
    f.position.set(5.99, 2.72, 0);
    f.rotation.y = Math.PI / 2;
    const C = Math.cos(h),
      S = Math.sin(h),
      K = [
        [5.95, 1.25],
        [5.95, -1.25],
        [-5.95, -1.25],
        [-5.95, 1.25],
      ].map(([a, b]) => [x + C * a - S * b, z + S * a + C * b]);
    K.forEach((q, i) => colliders.push([...q, ...K[(i + 1) % 4]]));
  };
  const bh = Math.atan2(0.86, -0.511);
  bus(582.5, 232.2, bh, busPaint[1], '3 Porta Nigra');
  bus(561.6, 238.3, bh, busPaint[0], '16 Universität');
  bus(601.8, 222.6, bh + Math.PI, busPaint[2], '8 Trier-Süd');

  root.traverse((m) => {
    if (m.isMesh && !m.isInstancedMesh) m.matrixWorldNeedsUpdate = true;
  });
  const th = -A - Math.PI; // taxis queue along the kerb in front of the hall
  const taxis = [21, 27, 33].map((x, i) => [...stationWorld(x, -8.5), th, i === 1 ? 'suv' : 'estate', '#efe6c4']);
  return {
    colliders,
    poles,
    taxis,
    update,
    heads: [
      [-6, -4],
      [6, -4],
      [-24, -3],
      [28, -3],
      [48, -3],
    ].map((p) => stationWorld(...p)),
    setNight: (n) => night.forEach((f) => f(n)),
  };
}
