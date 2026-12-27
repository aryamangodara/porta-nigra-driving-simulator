// The Westbahnhof on the far side of the Mosel: the old station building, today the Benedikt-Labre-Haus, and beside it
// the stop Trier West, opened in 2025, with two platforms, lifts, a footbridge and trains.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KERB, uniforms } from './city.js';
import { DECKS, UNDER, deckFrame } from './places.js';
import { height, heightUnder, rigid } from './terrain.js';
import { buildTrain, layPlatforms, layTracks, mastsAlong, trackLine } from './tracks.js';
import { rng } from './util.js';
import { snowCap } from './weather.js';

const std = (o) => new THREE.MeshStandardMaterial(o),
  box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z),
  // old building: x from the tracks (0) to the forecourt, z from its north end to its south end
  O = [-1454.42, 825.62],
  TURN = -0.0272;

/** Hipped roof over a rectangle; the eaves flare out a little. ridge: how far the ridge ends lie inside. */
function hip(x0, x1, z0, z1, y, rise, over = 0.75, ridge = null) {
  const mx = (x0 + x1) / 2,
    r = ridge ?? (x1 - x0) / 2,
    ring = (o, h) => [
      [x0 + o, y + h, z0 + o],
      [x1 - o, y + h, z0 + o],
      [x1 - o, y + h, z1 - o],
      [x0 + o, y + h, z1 - o],
    ],
    A = ring(-over, -0.12),
    B = ring(0.9, 0.62),
    top = [
      [mx, y + rise, z0 + r],
      [mx, y + rise, z1 - r],
    ],
    pos = [],
    quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    quad(A[j], A[i], B[i], B[j]);
  }
  pos.push(...B[1], ...B[0], ...top[0], ...B[3], ...B[2], ...top[1]);
  quad(B[2], B[1], top[0], top[1]);
  quad(B[0], B[3], top[1], top[0]);
  quad(A[0], A[1], A[2], A[3]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // slates: rows across the slope
  const uv = [];
  for (let i = 0; i < pos.length; i += 9) {
    const n = new THREE.Vector3(pos[i + 3] - pos[i], pos[i + 4] - pos[i + 1], pos[i + 5] - pos[i + 2])
      .cross(new THREE.Vector3(pos[i + 6] - pos[i], pos[i + 7] - pos[i + 1], pos[i + 8] - pos[i + 2]))
      .normalize();
    for (let k = i; k < i + 9; k += 3)
      uv.push((Math.abs(n.x) > Math.abs(n.z) ? pos[k + 2] : pos[k]) / 4.5, pos[k + 1] / 3.4);
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function lettering(text, w, h, color, back = null, font = 0.62) {
  const c = Object.assign(document.createElement('canvas'), { width: 1024, height: Math.round((1024 * h) / w) }),
    x = c.getContext('2d');
  if (back) {
    x.fillStyle = back;
    x.fillRect(0, 0, c.width, c.height);
  }
  x.fillStyle = color;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = `600 ${c.height * font}px "Helvetica Neue", Arial, sans-serif`;
  x.fillText(text, 512, c.height * 0.54, 980);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function oldStation(T, night) {
  const g = new THREE.Group(),
    P = { wall: [], base: [], white: [], sill: [], dark: [], lit: [], roof: [], door: [], pipe: [] },
    r = rng(17);
  g.position.set(O[0], height(O[0] + 13.5, O[1] + 24), O[1]);
  g.rotation.y = TURN;
  const block = (x0, x1, z0, z1, h) => {
    P.wall.push(box(x1 - x0, h + 2, z1 - z0, (x0 + x1) / 2, h / 2 - 1, (z0 + z1) / 2));
    P.base.push(box(x1 - x0 + 0.14, 2.9, z1 - z0 + 0.14, (x0 + x1) / 2, 0.95 - 1.45, (z0 + z1) / 2));
    P.sill.push(box(x1 - x0 + 0.2, 0.1, z1 - z0 + 0.2, (x0 + x1) / 2, 0.98, (z0 + z1) / 2));
  };
  block(0, 13.2, 0, 9.6, 6.3); // north wing
  block(0.6, 12.6, 9.4, 14.6, 3.5); // passage
  block(-0.7, 13.5, 14.4, 33.6, 7.1); // main house
  block(0, 12.4, 33.4, 40.7, 3.5); // south wing
  P.roof.push(
    hip(0, 13.2, 0, 9.6, 6.3, 4.6, 0.7, 4.3),
    hip(0.6, 12.6, 6.4, 17.5, 3.5, 3.9, 0.6, 1),
    hip(-0.7, 13.5, 14.4, 33.6, 7.1, 7.2, 0.8, 6.4),
    hip(0, 12.4, 27.5, 40.7, 3.5, 5.6, 0.7, 5.6),
  );
  // a window in the wall x = const (s: +1 east, -1 west) or z = const (s: +2 south, -2 north)
  const win = (at, y, u, w, h, s, n = 2) => {
    const side = Math.abs(s) === 1,
      d = Math.sign(s),
      put = (list, a, b, c, du, dy, out) =>
        list.push(side ? box(c, b, a, at + d * out, y + dy, u + du) : box(a, b, c, u + du, y + dy, at + d * out));
    put(r() < 0.45 ? P.lit : P.dark, w, h, 0.1, 0, 0, 0);
    for (const k of [-1, 1]) put(P.white, 0.09, h, 0.16, (k * (w - 0.09)) / 2, 0, 0.01);
    for (const k of [-1, 1]) put(P.white, w, 0.09, 0.16, 0, (k * (h - 0.09)) / 2, 0.01);
    for (let i = 1; i < n; i++) put(P.white, 0.1, h, 0.15, (i / n - 0.5) * w, 0, 0.01);
    put(P.white, w, 0.05, 0.14, 0, h * 0.18, 0.01);
    put(P.sill, w + 0.24, 0.13, 0.34, 0, -h / 2 - 0.07, 0.04);
  };
  // east side with the forecourt
  for (const z of [16.4, 19.2]) win(13.5, 5.6, z, 1.7, 1.45, 1);
  for (const z of [24, 27, 30.4]) win(13.5, 5.6, z, 1.05, 1.45, 1, 2);
  for (const z of [24, 27, 30.4]) win(13.5, 2.3, z, 1.75, 1.7, 1, 3);
  for (const z of [2.2, 4.8, 7.4]) win(13.2, 5, z, 1.05, 1.35, 1);
  for (const z of [2.2, 4.8, 7.4]) win(13.2, 2.25, z, 1.05, 1.5, 1);
  win(12.6, 2.2, 12, 1.6, 1.5, 1, 3);
  for (const z of [36, 38.6]) win(12.4, 2.2, z, 1.35, 1.55, 1, 3);
  // side of the tracks
  for (const z of [16.6, 20.4, 24, 27.6, 31.4]) win(-0.7, 5.6, z, 1.5, 1.45, -1, 3);
  for (let z = 16; z < 33; z += 2.35) win(-0.7, 2.35, z, 1.05, 1.75, -1);
  for (const z of [2, 4.8, 7.6]) {
    win(0, 5, z, 1.05, 1.35, -1);
    win(0, 2.25, z, 1.05, 1.5, -1);
  }
  win(0.6, 2.2, 12, 1.4, 1.4, -1, 3);
  for (const z of [35.6, 38.4]) win(0, 2.2, z, 1.05, 1.5, -1);
  for (const x of [3.2, 6.6, 10]) {
    win(0, 5, x, 1.05, 1.35, -2);
    win(0, 2.25, x, 1.05, 1.5, -2);
    win(40.7, 2.2, x, 1.2, 1.5, 2);
  }
  // entrance in the northern half of the main house: a porch below a slate roof on two pillars
  const porch = hip(13.2, 16.3, 15.2, 22.8, 3.45, 1.25, 0.45, 1.5);
  P.roof.push(porch);
  for (const z of [15.8, 18.1, 20.2, 22.2]) P.wall.push(box(0.5, 3.3, 0.5, 15.9, 1.7, z));
  P.base.push(box(3, 0.32, 7.6, 14.9, 0.1, 19), box(0.6, 0.16, 6, 16.7, 0.02, 19));
  P.door.push(box(0.12, 2.35, 1.7, 13.55, 1.45, 19), box(0.12, 2.35, 1.1, 13.55, 1.45, 21.4));
  P.lit.push(box(0.14, 0.7, 1.3, 13.56, 2.05, 19), box(0.14, 1.1, 1.6, 13.56, 1.9, 16.7));
  // triangular dormers, eyebrow windows, chimneys, drainpipes
  const dormer = (x, y, z, s, w = 2.6, h = 1.5) => {
    const q = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
    P.roof.push(
      new THREE.ExtrudeGeometry(q, { depth: 2.6, bevelEnabled: false })
        .rotateY((s * Math.PI) / 2)
        .translate(x - s * 2.4, y, z)
        .toNonIndexed(),
    );
    P.white.push(box(0.1, h * 0.46, w * 0.5, x + s * 0.21, y + h * 0.28, z));
    P.dark.push(box(0.12, h * 0.36, w * 0.42, x + s * 0.22, y + h * 0.28, z));
  };
  dormer(11.2, 9.1, 24, 1, 3.6, 1.7);
  dormer(1.6, 9.1, 24, -1, 3.6, 1.7);
  for (const [x, y, z, s] of [
    [11.3, 7.9, 4.8, 1],
    [1.9, 7.9, 4.8, -1],
    [10.4, 5.5, 36.2, 1],
    [2, 5.5, 36.2, -1],
  ])
    dormer(x, y, z, s, 1.5, 0.75);
  P.sill.push(box(0.7, 1.7, 0.9, 5.2, 13.6, 21.5), box(0.6, 1.2, 0.7, 6.6, 10.6, 5));
  for (const [x, z, h] of [
    [13.6, 14.55, 7],
    [13.6, 33.4, 7],
    [-0.8, 14.55, 7],
    [-0.8, 33.4, 7],
    [13.3, 0.2, 6.2],
    [-0.1, 0.2, 6.2],
  ])
    P.pipe.push(new THREE.CylinderGeometry(0.06, 0.06, h, 8).translate(x, h / 2, z));
  const M = {
      wall: std({ color: 0xd8cba6, roughness: 0.95 }),
      base: std({ ...T.basalt, color: 0x9a9a9c, roughness: 1 }),
      white: std({ color: 0xe9e8e2, roughness: 0.6 }),
      sill: std({ color: 0x6d6b68, roughness: 0.9 }),
      dark: std({ color: 0x0f1417, roughness: 0.06, metalness: 0.45 }),
      lit: std({ color: 0x141a1e, roughness: 0.06, metalness: 0.4, emissive: 0xffc27a, emissiveIntensity: 0 }),
      roof: snowCap(std({ ...T.roof, color: 0x3b3d42, roughness: 0.8, side: THREE.DoubleSide }), uniforms.uSnow),
      door: std({ color: 0xd9d6ca, roughness: 0.5 }),
      pipe: std({ color: 0x77706a, roughness: 0.5, metalness: 0.4 }),
    },
    lay = (list) =>
      mergeGeometries(
        list.map((q) => {
          const o = q.index ? q.toNonIndexed() : q;
          return o;
        }),
      );
  night.push((n) => (M.lit.emissiveIntensity = n * 0.75));
  for (const k in P) {
    if (!P[k].length) continue;
    const m = new THREE.Mesh(lay(P[k]), M[k]);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  // box textures lie in metres
  for (const k of [0, 1]) {
    const a = g.children[k].geometry.attributes,
      p = a.position,
      n = a.normal;
    for (let i = 0; i < p.count; i++)
      a.uv.setXY(i, (Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i)) / 3.2, p.getY(i) / 3.2);
  }
  const name = new THREE.Mesh(
    new THREE.PlaneGeometry(6.6, 0.62).rotateY(Math.PI / 2),
    std({ map: lettering('Benedikt-Labre-Haus', 6.6, 0.62, '#4b4a46'), transparent: true, roughness: 0.8 }),
  );
  name.position.set(13.53, 4.05, 27.2);
  g.add(name);
  return rigid(g);
}

export function buildWestbahnhof(scene, map, T) {
  const root = new THREE.Group(),
    colliders = [],
    poles = [],
    night = [],
    glowing = (mat, k) => {
      night.push((n) => (mat.emissiveIntensity = k(n)));
      return mat;
    };
  scene.add(root);
  root.add(oldStation(T, night));

  // ---- tracks: they run on below the flyover, where the height map holds the street on top
  const f = deckFrame(DECKS.flyover),
    room = DECKS.flyover.w / 2 + UNDER,
    level = (x, z) => {
      const [s, t] = f.from(x, z);
      return s > 0 && s < f.len && Math.abs(t) < room ? heightUnder(1, x, z) : height(x, z);
    },
    near = (p, line) =>
      line.some((a, i) => {
        if (!i) return false;
        const b = line[i - 1],
          dx = b[0] - a[0],
          dz = b[1] - a[1],
          t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)));
        return Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1]) < 0.4;
      }),
    // pieces that end at the flyover are there a second time in one length
    single = map.rails.filter((p) => p[0][0] < -800 && !map.west.rails.some((w) => p.every((q) => near(q, w)))),
    Z0 = 200,
    Z1 = 1100,
    clip = (p) => {
      const out = [];
      p.forEach((a, i) => {
        if (i) {
          const b = p[i - 1];
          for (const z of b[1] < a[1] ? [Z0, Z1] : [Z1, Z0])
            if (b[1] < z !== a[1] < z) out.push([b[0] + ((a[0] - b[0]) * (z - b[1])) / (a[1] - b[1]), z]);
        }
        if (a[1] >= Z0 && a[1] <= Z1) out.push(a);
      });
      return out;
    },
    rails = [...map.west.rails, ...single].map(clip).filter((p) => p.length > 1),
    line = trackLine(clip(map.west.track));
  layTracks(root, rails, level);
  layPlatforms(root, map.west.platforms, T, 0.8);
  mastsAlong(root, rails, line, level);

  const M = {
    roof: std({ color: 0x3c4146, roughness: 0.75 }),
    white: std({ color: 0xeeeeea, roughness: 0.55 }),
    dark: std({ color: 0x26272a, roughness: 0.55, metalness: 0.3 }),
    glass: std({ color: 0x141a1e, roughness: 0.05, metalness: 0.5 }),
  };
  const train = buildTrain(root, { line, stop: [-1468, 905], glowing, M, level, late: 40 });

  // ---- the stop itself: everything at its true height
  const g = new THREE.Group(),
    base = height(-1470, 880) + 0.8, // top of the platforms
    B = { steel: [], glass: [], pale: [], dark: [], lamp: [] };
  g.position.y = base;
  root.add(g);
  const TOP = 6.1, // floor of the footbridge above the platforms
    W = -1481.6,
    E = -1457.4;
  const tower = (x, z) => {
    B.pale.push(box(3.1, 0.35, 3.1, x, TOP + 3.4, z), box(3, 1, 3, x, 0.1, z));
    for (const i of [-1.4, 1.4])
      for (const j of [-1.4, 1.4]) B.steel.push(box(0.16, TOP + 3.3, 0.16, x + i, (TOP + 3.3) / 2, z + j));
    for (let y = 1.6; y < TOP + 3; y += 1.6)
      for (const i of [-1.4, 1.4]) B.steel.push(box(0.08, 0.08, 2.8, x + i, y, z), box(2.8, 0.08, 0.08, x, y, z + i));
    B.glass.push(box(2.72, TOP + 2.8, 2.72, x, (TOP + 3.3) / 2 + 0.2, z));
  };
  const stairs = (x, z, dx, dz) => {
    // two flights with a landing; dx, dz: the way down
    const n = 36,
      rise = TOP / n;
    for (let i = 0; i < n; i++) {
      const run = i * 0.3 + (i >= n / 2 ? 1.4 : 0) + 0.15;
      B.pale.push(box(dx ? 0.32 : 2.2, 0.09, dx ? 2.2 : 0.32, x + dx * run, TOP - (i + 1) * rise, z + dz * run));
    }
    const l = n * 0.3 + 1.4;
    B.pale.push(box(dx ? 1.6 : 2.2, 0.14, dx ? 2.2 : 1.6, x + dx * (l / 2), TOP / 2 - 0.02, z + dz * (l / 2)));
    for (const k of [-1.12, 1.12])
      for (const [from, to, y0, y1] of [
        [0, (n / 2) * 0.3, TOP, TOP / 2],
        [(n / 2) * 0.3 + 1.4, l, TOP / 2, 0],
      ]) {
        const a = new THREE.Vector3(x + dx * from + (dz ? k : 0), y0, z + dz * from + (dx ? k : 0)),
          b = new THREE.Vector3(x + dx * to + (dz ? k : 0), y1, z + dz * to + (dx ? k : 0)),
          d = b.clone().sub(a),
          q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize()),
          m = a.clone().add(b).multiplyScalar(0.5);
        for (const [h, w, y] of [
          [0.3, 0.12, -0.2],
          [0.06, 0.06, 1.0],
          [0.03, 0.03, 0.55],
        ])
          B.steel.push(new THREE.BoxGeometry(w, h, d.length()).applyQuaternion(q).translate(m.x, m.y + y, m.z));
        for (let i = 0; i <= 6; i++) {
          const p = a.clone().lerp(b, i / 6);
          B.steel.push(box(0.05, 1.1, 0.05, p.x, p.y + 0.5, p.z));
        }
      }
    for (const s of [0.5, 1]) if (s < 1) B.steel.push(box(0.2, TOP / 2, 0.2, x + dx * l * s, TOP / 4, z + dz * l * s));
  };
  tower(W, 863);
  tower(E + 0.6, 863.6);
  stairs(W, 869.2, 0, 1);
  stairs(E + 2.6, 869.6, 1, 0);
  // footbridge across the tracks
  const span = E + 2 - W + 2;
  B.pale.push(box(span, 0.35, 3.2, (W + E) / 2 + 0.6, TOP - 0.18, 867.6));
  for (const z of [866.05, 869.15]) {
    B.steel.push(
      box(span, 0.5, 0.18, (W + E) / 2 + 0.6, TOP - 0.45, z),
      box(span, 0.08, 0.08, (W + E) / 2 + 0.6, TOP + 1.25, z),
    );
    for (let x = W - 1; x < E + 2.6; x += 1.5) B.steel.push(box(0.06, 1.25, 0.06, x, TOP + 0.62, z));
    B.glass.push(box(span, 0.95, 0.03, (W + E) / 2 + 0.6, TOP + 0.65, z));
  }
  for (const x of [W, E + 0.6]) B.pale.push(box(2.6, 0.3, 4, x, TOP - 0.16, 865.4));
  // shelters, benches, lamps and name boards along both platforms; [x at z, slope] follows the platform
  const mid = (east, z) => (east ? -1460.6 - (z - 803) * 0.0333 : -1476.5 - (z - 803) * 0.0345),
    sign = std({ map: lettering('Trier West', 3, 0.62, '#ffffff', '#1b3a8c', 0.6), roughness: 0.5 }),
    names = [],
    lamps = [];
  for (const east of [false, true])
    for (const z of [815, 840, 902, 918, 945]) {
      const x = mid(east, z),
        s = east ? 1 : -1; // back towards the outside
      if (z > 895 && z < 925) {
        B.dark.push(box(1.7, 0.1, 5.2, x + s * 0.7, 2.6, z), box(0.4, 0.07, 3.4, x + s * 1.1, 0.5, z));
        B.glass.push(
          box(0.05, 2.1, 5, x + s * 1.45, 1.4, z),
          box(1.4, 2.1, 0.05, x + s * 0.75, 1.4, z - 2.5),
          box(1.4, 2.1, 0.05, x + s * 0.75, 1.4, z + 2.5),
        );
        for (const k of [-2.5, 0, 2.5]) B.steel.push(box(0.08, 2.6, 0.08, x + s * 1.45, 1.3, z + k));
      }
      for (const k of [-6, 6]) {
        B.steel.push(new THREE.CylinderGeometry(0.06, 0.09, 5.2, 10).translate(x + s * 1.2, 2.6, z + k));
        B.lamp.push(box(0.7, 0.05, 0.22, x + s * 0.8, 5.18, z + k));
        lamps.push([x + s * 0.8, z + k]);
      }
      names.push(
        new THREE.PlaneGeometry(3, 0.62).rotateY(-Math.PI / 2).translate(x + s * 1.2 - 0.04, 2.95, z + 9),
        new THREE.PlaneGeometry(3, 0.62).rotateY(Math.PI / 2).translate(x + s * 1.2 + 0.04, 2.95, z + 9),
      );
      for (const k of [-1.3, 1.3]) B.steel.push(box(0.08, 3.2, 0.08, x + s * 1.2, 1.6, z + 9 + k));
    }
  const mats = {
    steel: std({ color: 0x59636a, roughness: 0.45, metalness: 0.6 }),
    glass: std({
      color: 0xb8ccd2,
      roughness: 0.05,
      metalness: 0.2,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
    pale: std({ ...T.slab, color: 0xc4c0b6, roughness: 1 }),
    dark: M.dark,
    lamp: glowing(std({ color: 0xffffff, emissive: 0xfff0d8, emissiveIntensity: 0 }), (n) => 0.1 + n * 7),
  };
  for (const k in B) {
    const m = new THREE.Mesh(mergeGeometries(B[k].map((q) => (q.index ? q.toNonIndexed() : q))), mats[k]);
    m.castShadow = k !== 'glass' && k !== 'lamp';
    m.receiveShadow = true;
    g.add(m);
  }
  const boards = new THREE.Mesh(mergeGeometries(names), sign);
  g.add(boards);
  rigid(g);

  // ---- forecourt: the board with the history of the house
  {
    const at = [-1436.5, 849],
      b = new THREE.Group(),
      c = Object.assign(document.createElement('canvas'), { width: 512, height: 640 }),
      x = c.getContext('2d');
    x.fillStyle = '#f4f1e8';
    x.fillRect(0, 0, 512, 640);
    x.fillStyle = '#7a1f22';
    x.fillRect(0, 0, 512, 96);
    x.fillStyle = '#fff';
    x.font = '700 44px Georgia, serif';
    x.fillText('Westbahnhof Trier', 32, 64);
    x.fillStyle = '#33302c';
    x.font = '27px Georgia, serif';
    [
      'Empfangsgebäude des früheren',
      'Bahnhofs Trier West, heute',
      'Benedikt-Labre-Haus.',
      '',
      'Seit 2025 halten hier wieder',
      'Züge: Haltepunkt Trier West.',
    ].forEach((t, i) => x.fillText(t, 32, 170 + i * 44));
    const map2 = new THREE.CanvasTexture(c);
    map2.colorSpace = THREE.SRGBColorSpace;
    map2.anisotropy = 8;
    const post = new THREE.Mesh(
        mergeGeometries([
          box(0.08, 2, 0.08, -0.5, 1, 0),
          box(0.08, 2, 0.08, 0.5, 1, 0),
          box(1.1, 1.3, 0.05, 0, 1.4, 0),
        ]),
        M.dark,
      ),
      face = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1.22).translate(0, 1.4, 0.032),
        std({ map: map2, roughness: 0.6 }),
      );
    post.castShadow = true;
    b.add(post, face);
    b.position.set(at[0], KERB, at[1]);
    b.rotation.y = 0.9;
    root.add(b);
    poles.push([...at, 0.5]);
  }
  root.traverse((m) => {
    if (m.isMesh && !m.isInstancedMesh) m.matrixWorldNeedsUpdate = true;
  });
  // the pillars, lift towers and stairs that a car can reach
  const [cx, cz] = [E + 0.6, 863.6];
  for (const [a, b] of [
    [
      [-1.6, -1.6],
      [1.6, -1.6],
    ],
    [
      [1.6, -1.6],
      [1.6, 1.6],
    ],
    [
      [1.6, 1.6],
      [-1.6, 1.6],
    ],
  ])
    colliders.push([cx + a[0], cz + a[1], cx + b[0], cz + b[1]]);
  colliders.push([E + 2, 868.4, E + 15, 868.4], [E + 2, 870.8, E + 15, 870.8], [E + 15, 868.4, E + 15, 870.8]);
  // house walls
  const c = Math.cos(-TURN),
    s = Math.sin(-TURN),
    to = (x, z) => [O[0] + x * c - z * s, O[1] + x * s + z * c];
  for (const [a, b] of [
    [
      [13.2, 0],
      [13.2, 9.6],
    ],
    [
      [12.6, 9.5],
      [12.6, 14.5],
    ],
    [
      [13.5, 14.4],
      [16.4, 15.2],
    ],
    [
      [16.4, 15.2],
      [16.4, 22.8],
    ],
    [
      [16.4, 22.8],
      [13.5, 23.2],
    ],
    [
      [13.5, 23.2],
      [13.5, 33.6],
    ],
    [
      [12.4, 33.6],
      [12.4, 40.7],
    ],
    [
      [12.4, 40.7],
      [0, 40.7],
    ],
    [
      [13.2, 0],
      [0, 0],
    ],
  ])
    colliders.push([...to(...a), ...to(...b)]);
  let t = 0;
  return {
    root,
    colliders,
    poles,
    lamps,
    setNight: (n) => night.forEach((q) => q(n)),
    update: (dt) => train((t += dt)),
  };
}
