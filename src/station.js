// Trier Hauptbahnhof (1953 building), platforms, tracks, a regional train and the bus bays.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildBuses } from './bus.js';
import { Soup, rng } from './util.js';
import { snowCap } from './weather.js';
import { flatMesh, groundMat, uniforms, KERB } from './city.js';
import { clockFace } from './trier-time.js';
import { buildMichelle, buildSquare } from './station-square.js';
import { buildTrain, layPlatforms, layTracks, mastsAlong, trackLine } from './tracks.js';

// Local frame: +x north-east along the facade (the wings' front is z = 0, the hall is centred on x = 17.7), +z into the building.
const O = [555.34, 308.57],
  A = Math.atan2(0.843, 0.538),
  CA = Math.cos(A),
  SA = Math.sin(A);
export const stationWorld = (x, z) => [O[0] + x * CA + z * SA, O[1] - x * SA + z * CA];
/** On the right-hand side of the street past the square: free for more than 40 m straight ahead, the hall in the picture. */
export const STATION_SPAWN = [528, 272, 1.36];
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
  const wing = (x0, x1, z0, H, groups) => {
    const w = x1 - x0,
      m = (x0 + x1) / 2,
      d = BACK - z0;
    P.plaster.push(box(w, H, d, m, H / 2, z0 + d / 2));
    P.dark.push(box(w + 0.1, 0.75, d + 0.1, m, 0.37, z0 + d / 2));
    P.wood.push(box(w + 1.8, 0.14, d + 2, m, H + 0.05, z0 + d / 2));
    P.roof.push(box(w + 2, 0.32, d + 2.2, m, H + 0.28, z0 + d / 2), box(w - 3, 0.5, d - 5, m, H + 0.65, z0 + d / 2));
    // groups of window columns: [first, step, how many, width, [[middle, height], ...], front only]
    for (const [first, step, n, ww, rows, front] of groups)
      for (let i = 0; i < n; i++)
        for (const [y, h] of rows) {
          win(first + i * step, y, ww, h, z0, -1, h < 3);
          if (!front) win(first + i * step, y, ww, h, BACK, 1, h < 3);
        }
  };
  // as in the 1953 plans and on photographs: ten window columns, the hall, six columns, then the lower annex
  const UP = [
    [7.3, 1.65],
    [10.4, 1.65],
  ];
  wing(24.9, 59.4, 0, 12, [
    [29.9, 2.74, 10, 1.22, [[3.05, 3.4], ...UP]],
    [
      27.1,
      1,
      1,
      0.72,
      [
        [7.4, 1.2],
        [10.5, 1.2],
      ],
      true,
    ],
  ]);
  wing(-10.5, 10.5, 0, 12, [[-7.4, 2.74, 6, 1.22, [[3.05, 3.4], ...UP]]]);
  wing(-32.7, -10.5, 3.4, 11.4, [
    [
      -13.9,
      -2.9,
      6,
      1.2,
      [
        [6.8, 1.65],
        [9.8, 1.65],
      ],
    ],
  ]);
  P.plaster.push(box(15.6, 4.7, 2, -19.6, 2.35, 2.5));
  P.dark.push(box(15.7, 0.75, 2.1, -19.6, 0.37, 2.5));
  P.roof.push(box(16.8, 0.26, 3.1, -19.4, 4.83, 2.1));
  for (let i = 0; i < 4; i++) {
    win(-14.2 - i * 3.4, 3, 1.3, 1.85, 1.5, -1);
    P.stone.push(box(1.98, 0.9, 0.2, -14.2 - i * 3.4, 1.45, 1.46));
  }
  // the hall stands 4 m forward: stone piers, five bays of tall glazing, the clock over the middle door
  const HX = 17.7,
    HF = -4,
    HH = 13,
    HW = 14.4,
    bays = [
      [-5.55, 1.7],
      [-2.95, 2.4],
      [0, 2.4],
      [2.95, 2.4],
      [5.55, 1.7],
    ];
  P.plaster.push(box(HW - 0.1, HH, BACK - HF - 1.4, HX, HH / 2, HF + 1.4 + (BACK - HF - 1.4) / 2));
  P.stone.push(
    box(HW, HH - 10.9, 0.8, HX, (HH + 10.9) / 2, HF + 0.75), // wall above the glass
    box(HW, 0.3, 0.8, HX, 3.62, HF + 0.75),
  );
  for (const s of [-1, 1]) {
    P.stone.push(box(0.8, HH, 4.2, HX + s * 6.82, HH / 2, HF + 2.1)); // corner piers reach back to the wings
    P.stone.push(box(1.75, 3.1, 0.5, HX + s * 5.55, 2.05, HF + 0.75)); // outer bays are closed at street level
    for (const c of [1.475, 4.43]) P.stone.push(box(0.55, HH, 1.05, HX + s * c, HH / 2, HF + 0.52));
  }
  P.hall = [];
  P.doors = [];
  for (const [c, w] of bays) {
    const x = HX + c,
      z = HF + 0.8;
    P.hall.push(box(w, 7.2, 0.08, x, 7.3, z));
    const n = w > 2 ? 4 : 3;
    for (let i = 0; i <= n; i++) P.dark.push(box(0.06, 7.2, 0.12, x - w / 2 + (w * i) / n, 7.3, z - 0.05));
    for (const y of [3.75, 5, 6.3, 7.6, 9.2, 10.85]) P.dark.push(box(w, 0.06, 0.12, x, y, z - 0.05));
    if (w < 2) continue;
    P.doors.push(box(w, 2.95, 0.08, x, 2, z));
    for (const i of [-0.5, -0.17, 0.17, 0.5]) P.dark.push(box(0.08, 2.95, 0.14, x + i * w, 2, z - 0.05));
    P.dark.push(box(w, 0.1, 0.14, x, 2.85, z - 0.05), box(w, 0.12, 0.14, x, 0.58, z - 0.05));
  }
  P.dark.push(box(HW - 1.4, 0.18, 1.3, HX, 3.62, HF - 0.1));
  P.soffit = [box(HW - 2, 0.04, 1, HX, 3.52, HF - 0.15)];
  P.wood.push(box(HW + 2, 0.14, BACK - HF + 2, HX, HH + 0.05, (HF + BACK) / 2 - 0.2));
  P.roof.push(
    box(HW + 2.3, 0.36, BACK - HF + 2.3, HX, HH + 0.3, (HF + BACK) / 2 - 0.2),
    box(HW - 3, 0.5, 14, HX, HH + 0.7, 8),
  );
  const steps = [];
  for (let i = 0; i < 4; i++)
    steps.push(box(HW - 0.6, 0.14, 0.9 + i * 0.36, HX, 0.52 - i * 0.14, HF - 0.05 - i * 0.18));
  P.steps = steps;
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
    hall: glowing(std({ color: 0x56666c, roughness: 0.06, metalness: 0.6, emissive: 0xffca86 }), (n) => n * 0.26),
    doors: glowing(
      std({ color: 0x1b1e1f, roughness: 0.06, metalness: 0.3, emissive: 0xffd9a0 }),
      (n) => 0.08 + n * 0.6,
    ),
    steps: std({ ...T.slab, color: 0x9a958c }),
    soffit: glowing(std({ color: 0x777777, emissive: 0xfff0d0 }), (n) => 0.15 + n * 1.5),
  };
  for (const k in P) mesh(P[k], M[k], g);

  // the station clock hangs in front of the middle bay and is lit from inside
  const clock = clockFace(),
    face = new THREE.Group();
  face.position.set(HX, 8.35, HF - 0.12);
  face.rotation.y = Math.PI;
  g.add(face);
  mesh([new THREE.CylinderGeometry(1.24, 1.24, 0.3, 48).rotateX(Math.PI / 2)], M.dark, face);
  mesh(
    [new THREE.CircleGeometry(1.14, 48).translate(0, 0, 0.16)],
    glowing(
      std({ map: clock.tex, emissiveMap: clock.tex, emissive: 0xffffff, roughness: 0.4 }),
      (n) => 0.12 + n * 0.75,
    ),
    face,
    false,
  );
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
  sign(word('PRESSE & BUCH', '#dedacf', '#4d5f77'), 5.6, 0.62, 46, 5.75, -0.17, Math.PI, 0.5);
  sign(word('Abfahrten · Departures', '#1c2f74', '#fff'), 2.3, 0.3, HX, 3.25, HF + 0.35, Math.PI, 1);
  const square = buildSquare(g, clock, glowing);
  colliders.push(...square.colliders.map(([a, b, c, d]) => [...stationWorld(a, b), ...stationWorld(c, d)]));
  poles.push(...square.poles.map(([x, z, r]) => [...stationWorld(x, z), r]));
  buildMichelle(root, [526.74, 311.58], [526.29, 304.65], T, glowing);
  for (const [x0, x1, z0] of [
    [-32.7, -10.5, 3.4],
    [-27.4, -11.8, 1.5],
    [-10.5, 10.5, 0],
    [10.5, 24.9, HF - 1.2],
    [24.9, 59.4, 0],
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
  const east = (x) => x > -800,
    rails = map.rails.filter((p) => east(p[0][0])),
    line = trackLine(map.track);
  layTracks(root, rails);
  layPlatforms(root, map.platforms, T);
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
  mastsAlong(root, rails, line);
  const train = buildTrain(root, { line, stop: [597, 309], glowing, M });
  let clockT = 0;
  const update = (dt, t) => {
    if ((clockT -= dt) < 0) {
      clockT = 5;
      clock.update();
    }
    return train(t);
  };
  update(0, 0);

  // ------------------------------------------------------------ city buses in the bays
  const bh = Math.atan2(0.86, -0.511),
    buses = buildBuses(root, [
      { kind: 'silver', x: 582.5, z: 232.2, h: bh, line: '5', to: ['FEYEN, CASTELNAU', 'WEISMARK'], number: '101' },
      { kind: 'red', x: 561.6, z: 238.3, h: bh, line: '3', to: ['PORTA NIGRA'], number: '105' },
      {
        kind: 'silver',
        x: 601.8,
        z: 222.6,
        h: bh + Math.PI,
        line: '86',
        to: ['NELLS PARK', 'HERZOGENB.STR'],
        number: '154',
      },
    ]);
  colliders.push(...buses.colliders);
  night.push(buses.setNight);

  root.traverse((m) => {
    if (m.isMesh && !m.isInstancedMesh) m.matrixWorldNeedsUpdate = true;
  });
  const th = -A - Math.PI; // taxis queue along the kerb in front of the hall
  const taxis = [32, 38.5, 45].map((x, i) => [...stationWorld(x, -5), th, i === 1 ? 'suv' : 'estate', '#efe6c4']);
  return {
    root,
    colliders,
    poles,
    taxis,
    update,
    buses: [
      [582.5, 232.2],
      [561.6, 238.3],
      [601.8, 222.6],
    ].map(([x, z]) => ({ x, z, v: 0, psi: 0, bus: true })),
    heads: [
      [13.5, -5.2],
      [22, -5.2],
      [-19, -1],
      [31, -3],
      [48, -3],
    ].map((p) => stationWorld(...p)),
    setNight: (n) => night.forEach((f) => f(n)),
  };
}
