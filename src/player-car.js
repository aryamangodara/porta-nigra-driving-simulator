// The player's own car, a red fastback saloon made by "Godara". Its shape is in player-body.js, its windows, lamps and
// shut lines in player-paint.js; here they become meshes, with the parts that stand out from the body and the wheels.
import { COLOURS, STANDARD } from './plate.js';
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { emblem } from './brand.js';
import { coat, MATS } from './cars.js';
import { ARCH, AXLES, cut, face, FRONT, low, REAR, section, sweep, top, WHEEL, width } from './player-body.js';
import { GRILLE, LOOKUP, PAINT, paintwork } from './player-paint.js';
import { LOW } from './quality.js';
import { rigid } from './terrain.js';

const lerp = (a, b, t) => a + (b - a) * t;
/** What the driving, the shadows and the tilt on slopes need to know, see SPECS in cars.js. */
export const SPEC = { L: 4.58, W: 1.85, wb: AXLES[0] - AXLES[1], off: (AXLES[0] + AXLES[1]) / 2, H: 1.377, R: WHEEL };
const GLOSS = 1,
  MATT = 2; // tags for parts that are not painted

const plain = (g) => {
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  return g.index ? g.toNonIndexed() : g;
};
const merge = (list) => mergeGeometries(list.map(plain));
const tagged = (g, kind) => {
  g = plain(g);
  const n = g.attributes.position.count;
  g.setAttribute(
    'extra',
    new THREE.Float32BufferAttribute(
      new Float32Array(n * 2).map((_, i) => (i % 2 ? kind : 0)),
      2,
    ),
  );
  return g;
};
/** A skin over rows of [x, y, z, tag]; `out` tells which way is outside. */
function skin(rows, out = 1) {
  const n = rows[0].length,
    pos = [],
    ex = [],
    idx = [];
  for (const r of rows)
    for (const p of r) {
      pos.push(p[0], p[1], p[2]);
      ex.push(p[3] ?? 0, 0);
    }
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j,
        b = a + n;
      if (out > 0) idx.push(a, a + 1, b, a + 1, b + 1, b);
      else idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('extra', new THREE.Float32BufferAttribute(ex, 2));
  g.setIndex(idx);
  return g;
}

function bodyShell() {
  const fine = LOW ? 3 : 6,
    xs = [];
  for (let i = 0, n = LOW ? 56 : 116; i <= n; i++) xs.push(lerp(REAR, FRONT, i / n));
  for (const a of AXLES)
    for (let i = 0, n = LOW ? 22 : 40; i <= n; i++) xs.push(a - Math.cos((i / n) * Math.PI) * ARCH);
  for (const d of [0.008, 0.02, 0.05, 0.09, 0.13]) xs.push(FRONT - d, REAR + d);
  const at = xs.sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > 0.004),
    // the edges of the front and rear face are rounded
    edge = (x) => {
      const d = Math.min(FRONT - x, x - REAR);
      return d < 0.18 ? 0.04 * (1 - d / 0.18) ** 2 : 0;
    };
  const flat = at.map((x) => {
    const c = cut(x),
      r = edge(x);
    return section(x, fine).map(([z, y, k]) => {
      y = Math.max(y, c);
      for (const a of AXLES) {
        const d = (Math.hypot(x - a, y - WHEEL) - ARCH) / 0.07;
        if (d > -0.05 && d < 1 && k < 6) z += 0.012 * (1 - Math.max(0, d)) ** 2; // lip round the arches
      }
      return [x, y - (k > 5 ? r * 0.33 : 0), Math.max(0, z - (k < 8 ? r : 0)), k];
    });
  });
  const half = [flat.map((r) => r.map(([x, y, z, k]) => [sweep(x, z), y, z, k]))];
  for (const [side, r] of [
    [1, flat.at(-1)],
    [-1, flat[0]],
  ]) {
    const rows = [],
      n = LOW ? 9 : 18;
    for (let i = 0; i <= n; i++) {
      const f = 1 - (i / n) ** 1.5;
      rows.push(r.map(([x, y, z, k]) => [i ? face(side, y, z * f, f) : sweep(x, z), y, z * f, k]));
    }
    half.push(side > 0 ? rows : rows.reverse());
  }
  const all = [];
  for (const rows of half) {
    all.push(skin(rows, -1));
    all.push(
      skin(
        rows.map((r) => r.map(([x, y, z, k]) => [x, y, -z, k])),
        1,
      ),
    );
  }
  return toCreasedNormals(mergeGeometries(all), 1);
}

/** Tyre and dark parts, bright faces of the spokes, and the brake that does not turn. */
function wheel() {
  const R = WHEEL,
    W = 0.235,
    r = R * 0.79,
    n = LOW ? 40 : 72,
    face = W / 2 - 0.012,
    lathe = (p) =>
      new THREE.LatheGeometry(
        p.map((q) => new THREE.Vector2(...q)),
        n,
      ).rotateX(Math.PI / 2);
  const dark = [
      lathe([
        [r * 0.985, -W / 2],
        [R * 0.95, -W / 2 - 0.004],
        [R * 0.99, -W / 2 + 0.02],
        [R, -W / 4],
        [R, W / 4],
        [R * 0.99, W / 2 - 0.02],
        [R * 0.95, W / 2 + 0.004],
        [R * 0.87, W / 2 + 0.006],
        [r * 0.99, W / 2 - 0.004],
      ]),
      lathe([
        [r * 0.93, -W / 2 + 0.01],
        [r * 0.93, face - 0.05],
        [r * 0.955, face - 0.002],
      ]),
      new THREE.CircleGeometry(r * 0.94, n).translate(0, 0, -0.06),
    ],
    bright = [
      lathe([
        [r * 0.95, face - 0.004],
        [r * 0.97, face + 0.008],
        [r * 1.0, face + 0.006],
      ]),
    ];
  /** One blade from the hub to the rim: a: its turn, bend: how far it leans on the way, w: half widths. */
  const blade = (a, bend, w, z, depth, list) => {
    const rows = [],
      m = LOW ? 6 : 12;
    for (let i = 0; i <= m; i++) {
      const t = i / m,
        q = lerp(0.045, r * 0.96, t),
        c = a + (bend * t ** 1.25) / Math.max(q, 0.09) ** 0.35,
        h = lerp(w[0], w[1], t ** 0.8),
        // dished: the hub lies deeper than the rim
        f = z - 0.03 * (1 - t) ** 1.6,
        p = (o, d) => [Math.cos(c) * q - Math.sin(c) * o, Math.sin(c) * q + Math.cos(c) * o, d];
      rows.push([
        p(-h * 0.8, f - depth),
        p(-h, f - 0.003),
        p(-h * 0.86, f),
        p(h * 0.86, f),
        p(h, f - 0.003),
        p(h * 0.8, f - depth),
      ]);
    }
    list.push(toCreasedNormals(skin(rows, -1), 0.5));
  };
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.31;
    for (const s of [-1, 1]) {
      const b = a + s * 0.16;
      blade(b, s * 0.115, [0.015, 0.027], face - 0.002, 0.05, dark);
      blade(b + s * 0.012, s * 0.115, [0.008, 0.017], face + 0.001, 0.004, bright);
    }
  }
  dark.push(new THREE.CylinderGeometry(0.058, 0.066, 0.05, 28).rotateX(Math.PI / 2).translate(0, 0, face - 0.045));
  bright.push(
    new THREE.CylinderGeometry(0.036, 0.036, 0.03, 24).rotateX(Math.PI / 2).translate(0, 0, face - 0.026),
    new THREE.CylinderGeometry(r * 0.76, r * 0.76, 0.02, 48).rotateX(Math.PI / 2).translate(0, 0, -0.02), // brake disc
  );
  const arc = new THREE.Shape();
  arc.absarc(0, 0, r * 0.84, -0.5, 0.5, false);
  arc.absarc(0, 0, r * 0.5, 0.42, -0.42, true);
  const brake = new THREE.ExtrudeGeometry(arc, {
    depth: 0.05,
    bevelSize: 0.006,
    bevelThickness: 0.006,
    bevelSegments: 2,
    curveSegments: 10,
  });
  return { dark: merge(dark), bright: merge(bright), brake: plain(brake.translate(0, 0, -0.022)), face };
}

/** Everything that stands out from the body: [glossy black, matt black, chrome]. */
function parts() {
  const gloss = [],
    matt = [],
    chrome = [];
  const warp = (g, f) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(p.getX(i), p.getY(i), p.getZ(i)));
    g.computeVertexNormals();
    return g;
  };
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const n = LOW ? 24 : 48;
  // front lip, drawn round the corners; its ends rise a little
  const lip = [];
  for (let i = 0; i <= n; i++) {
    const s = lerp(-1, 1, i / n),
      z = s * 0.885,
      x = face(1, 0.24, z),
      y = 0.17 + 0.035 * Math.abs(s) ** 6;
    lip.push([
      [x - 0.12, y + 0.062, z],
      [x + 0.012, y + 0.056, z],
      [x + 0.05, y + 0.034, z * 1.015],
      [x + 0.05, y + 0.018, z * 1.015],
      [x - 0.25, y, z * 0.97],
    ]);
  }
  gloss.push(toCreasedNormals(skin(lip, -1), 0.5));
  // rear: black diffuser with fins between the exhausts
  const under = [];
  for (let i = 0; i <= n; i++) {
    const z = lerp(-0.84, 0.84, i / n),
      x = face(-1, 0.4, z),
      m = 1 - Math.min(1, (Math.abs(z) / 0.46) ** 8);
    under.push([
      [x + 0.02, 0.4, z],
      [x - 0.022 + 0.05 * m, 0.385 - 0.02 * m, z],
      [x - 0.015 + 0.07 * m, 0.33 - 0.01 * m, z],
      [x + 0.1 + 0.06 * m, 0.255, z],
      [x + 0.5, 0.2, z * 0.96],
    ]);
  }
  gloss.push(toCreasedNormals(skin(under, 1), 0.6));
  for (const z of [-0.33, -0.11, 0.11, 0.33])
    gloss.push(
      warp(new THREE.BoxGeometry(0.24, 0.085, 0.016), (x, y, c) => [
        REAR + 0.1 + x + (y > 0 ? 0 : 0.07),
        0.295 + y + (x > 0 && y < 0 ? -0.02 : 0),
        z + c,
      ]),
    );
  for (const z of [1, -1]) {
    // sills: a blade that widens to the rear
    const a = AXLES[0] - ARCH - 0.015,
      b = AXLES[1] + ARCH + 0.015,
      rows = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12,
        x = lerp(a, b, t),
        w = width(x),
        e = 0.012 + 0.022 * t ** 2;
      rows.push([
        [x, 0.27, z * (w - 0.02)],
        [x, 0.246, z * (w + e * 0.55)],
        [x, 0.215 + 0.012 * t, z * (w + e)],
        [x, 0.185 + 0.012 * t, z * (w + e * 0.5)],
        [x, 0.17, z * (w - 0.16)],
      ]);
    }
    gloss.push(toCreasedNormals(skin(rows, z > 0 ? -1 : 1), 0.5));
    // mirrors: rounded in front, glass behind, on a slim foot
    const mx = 0.6,
      my = 1.0,
      mz = 0.975;
    gloss.push(
      warp(new THREE.SphereGeometry(1, LOW ? 18 : 28, LOW ? 12 : 18), (p, q, s) => [
        mx + Math.max(p, -0.25) * (0.1 - 0.02 * s * z) - 0.012 * s * z,
        my + Math.sign(q) * Math.abs(q) ** 0.8 * (0.064 - 0.012 * Math.max(0, p)) - 0.012 * Math.max(0, -s * z),
        z * mz + Math.sign(s) * Math.abs(s) ** 0.72 * 0.112,
      ]),
      warp(new THREE.BoxGeometry(0.09, 0.05, 0.16, 1, 1, 4), (p, q, s) => {
        const t = (s * z + 0.08) / 0.16;
        return [mx + 0.02 + p * (1 - 0.35 * t), 0.922 + q * (1 - 0.3 * t) + 0.035 * t, z * (0.79 + 0.14 * t)];
      }),
    );
    chrome.push(box(0.005, 0.088, 0.17, mx - 0.027 + 0.0, my, z * mz));
    // exhausts
    const ex = face(-1, 0.4, 0.63) - 0.035;
    chrome.push(
      new THREE.LatheGeometry(
        [
          [0.05, 0.14],
          [0.052, 0.0],
          [0.057, -0.01],
          [0.062, 0.0],
          [0.062, 0.14],
        ].map((q) => new THREE.Vector2(...q)),
        LOW ? 20 : 36,
      )
        .rotateZ(-Math.PI / 2)
        .scale(1, 0.92, 1.18)
        .translate(ex, 0.325, z * 0.63),
    );
    matt.push(
      new THREE.CircleGeometry(0.052, 24)
        .rotateY(-Math.PI / 2)
        .scale(1, 0.92, 1.18)
        .translate(ex + 0.05, 0.325, z * 0.63),
    );
  }
  // aerial on the roof
  gloss.push(
    warp(new THREE.BoxGeometry(0.17, 0.055, 0.036, 6, 3, 2), (x, y, z) => {
      const t = (y + 0.0275) / 0.055;
      return [x * (1 - 0.7 * t) - 0.05 * t - 1.03, y + top(-1.03) + 0.018, z * (1 - 0.65 * t)];
    }),
  );
  // chrome frame round the grille, following the bend of the nose
  const frame = new THREE.CurvePath(),
    on = ([z, y]) => new THREE.Vector3(face(1, y, z) + 0.006, y, z),
    m = GRILLE.length;
  for (let i = 0; i < m; i++) {
    const [p, q, r] = [GRILLE[(i + m - 1) % m], GRILLE[i], GRILLE[(i + 1) % m]],
      near = (a, b, d) => {
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        return [lerp(a[0], b[0], d / l), lerp(a[1], b[1], d / l)];
      },
      [a, b] = [near(q, p, 0.035), near(q, r, 0.035)],
      c = near(r, q, 0.035);
    frame.add(new THREE.QuadraticBezierCurve3(on(a), on(q), on(b)));
    const line = [];
    for (let k = 0; k <= 8; k++) line.push(on([lerp(b[0], c[0], k / 8), lerp(b[1], c[1], k / 8)]));
    frame.add(new THREE.CatmullRomCurve3(line));
  }
  chrome.push(new THREE.TubeGeometry(frame, LOW ? 90 : 200, 0.0085, 6, true));
  // floor and wheel houses, so that nobody looks through the car
  matt.push(
    box(1.98, 0.1, 1.5, 0.055, 0.25, 0),
    box(3.6, 0.3, 1.16, 0, 0.52, 0),
    box(0.55, 0.24, 1.4, REAR + 0.42, 0.44, 0),
    box(0.4, 0.2, 1.4, FRONT - 0.42, 0.33, 0),
  );
  return { gloss, matt, chrome };
}

/** The plate, and what paints another text on it. */
function numberPlate(text) {
  const c = Object.assign(document.createElement('canvas'), { width: 1040, height: 220 }),
    x = c.getContext('2d'),
    t = new THREE.CanvasTexture(c),
    write = (text) => {
      paintPlate(x, text);
      t.needsUpdate = true;
    };
  x.scale(2, 2);
  write(text);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return { material: new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }), write };
}
function paintPlate(x, text) {
  x.fillStyle = '#f7f7f5';
  x.fillRect(0, 0, 520, 110);
  x.strokeStyle = '#111';
  x.lineWidth = 5;
  x.strokeRect(3, 3, 514, 104);
  x.fillStyle = '#123f9e';
  x.fillRect(6, 6, 46, 98);
  x.fillStyle = '#ffd617';
  for (let i = 0; i < 12; i++)
    x.fillRect(27.5 + Math.cos((i * Math.PI) / 6) * 13, 32.5 + Math.sin((i * Math.PI) / 6) * 13, 3.4, 3.4);
  x.fillStyle = '#fff';
  x.textBaseline = 'alphabetic';
  x.font = '700 28px Arial';
  x.fillText('D', 19, 92);
  x.fillStyle = '#111';
  x.font = '700 84px "Arial Narrow", Arial';
  x.textBaseline = 'middle';
  x.fillText(text, 68, 60, 430);
}

/** The yellow sign of a taxi; it glows at night, but is no light of its own. */
function taxiSign() {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 96 }),
    x = c.getContext('2d');
  x.fillStyle = '#f7c325';
  x.fillRect(0, 0, 256, 96);
  x.fillStyle = '#111';
  x.font = '700 74px Arial';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('TAXI', 128, 53);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const face = new THREE.MeshStandardMaterial({
      map,
      emissiveMap: map,
      emissive: 0xffffff,
      emissiveIntensity: 0,
      roughness: 0.4,
    }),
    g = new THREE.BoxGeometry(0.13, 0.15, 0.42).translate(0, 0.1, 0),
    p = g.attributes.position,
    uv = g.attributes.uv,
    sign = new THREE.Group(),
    box = new THREE.Mesh(g, face),
    foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.3).translate(0, 0.012, 0), MATS.dark);
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > 0.1) p.setX(i, p.getX(i) * 0.55); // slimmer at the top
    if (i >= 8) uv.setXY(i, 0.01, 0.02); // plain yellow on the other sides
  }
  g.computeVertexNormals();
  box.castShadow = foot.castShadow = true;
  sign.add(box, foot);
  sign.glow = (v) => (face.emissiveIntensity = v);
  return sign;
}

/**
 * A blue copy of the car that one can see through: dots instead of glass, because the alpha channel is taken, see post.js.
 * there: 0 (gone) to 1.
 */
export function ghostCar({ root, body, wheels }) {
  const there = { value: 0 },
    look = new THREE.MeshStandardMaterial({
      color: 0x3d8fe0,
      emissive: 0x2f7fd6,
      emissiveIntensity: 0.3,
      roughness: 0.35,
    }),
    ghost = new THREE.Group();
  look.onBeforeCompile = (s) => {
    s.uniforms.uThere = there;
    s.fragmentShader =
      'uniform float uThere;\n' +
      s.fragmentShader.replace(
        'void main() {',
        'void main() { if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) >= uThere) discard;',
      );
  };
  look.customProgramCacheKey = () => 'ghost';
  const add = (from, to) => {
    const m = new THREE.Mesh(from.geometry, look);
    m.frustumCulled = false;
    to.add(m);
    return m;
  };
  add(body.children[0], ghost);
  for (const w of wheels) {
    const g = new THREE.Group();
    g.position.copy(w.pivot.position);
    for (const c of w.spin.children.slice(0, 2)) add(c, g).rotation.y = c.rotation.y;
    ghost.add(g);
  }
  ghost.userData.moves = true;
  ghost.visible = false;
  rigid(ghost);
  root.parent?.add(ghost);
  return { root: ghost, there };
}

function finish(color) {
  const { colour, finish: f } = paintwork(),
    lights = { uHead: { value: 0 }, uTail: { value: 0 } },
    m = new THREE.MeshPhysicalMaterial({
      color,
      metalness: 0.4,
      roughness: 0.38,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      side: THREE.DoubleSide,
    });
  if (!LOW) m.defines = { ...m.defines, AROUND: '' };
  m.onBeforeCompile = (q) => coat(q, { ...lights, uColour: { value: colour }, uFinish: { value: f } }, LOOKUP, PAINT);
  m.customProgramCacheKey = () => 'player';
  return { m, lights };
}

export function playerCar(color = COLOURS[0].hex) {
  const root = new THREE.Group(),
    body = new THREE.Group(),
    { m: shell, lights } = finish(color),
    { gloss, matt, chrome } = parts();
  root.add(body);
  root.userData.moves = true;
  const add = (geo, mat, to = body) => {
    const k = new THREE.Mesh(geo, mat);
    k.castShadow = k.receiveShadow = true;
    to.add(k);
    return k;
  };
  add(
    mergeGeometries([bodyShell(), ...gloss.map((g) => tagged(g, GLOSS)), ...matt.map((g) => tagged(g, MATT))]),
    shell,
  );
  add(merge(chrome), MATS.chrome);
  // number plates, and the make in front, behind and on the wheels
  const plate = numberPlate(STANDARD),
    make = emblem(),
    sign = (geo, mat, side, y, out) => {
      const k = add(geo, mat);
      k.castShadow = false;
      k.position.set(face(side, y, 0) + side * out, y, 0);
      k.rotation.y = (side * Math.PI) / 2;
    };
  for (const [side, y] of [
    [1, 0.33],
    [-1, 0.55],
  ]) {
    sign(new THREE.BoxGeometry(0.54, 0.125, 0.012), MATS.dark, side, y, 0.012);
    sign(new THREE.PlaneGeometry(0.52, 0.112), plate.material, side, y, 0.0195);
  }
  for (const [side, y, r] of [
    [1, 0.505, 0.075],
    [-1, 0.852, 0.062],
  ]) {
    sign(new THREE.CylinderGeometry(r, r * 1.04, 0.022, 40).rotateX(Math.PI / 2), MATS.chrome, side, y, 0.012);
    sign(new THREE.CircleGeometry(r * 0.96, 40), make, side, y, 0.0245);
  }
  const w = wheel(),
    red = new THREE.MeshStandardMaterial({ color: 0xa80d12, roughness: 0.35 }),
    silver = new THREE.MeshStandardMaterial({ color: 0xa4a7aa, metalness: 0.75, roughness: 0.3 }),
    tyre = new THREE.MeshStandardMaterial({ color: 0x121213, roughness: 0.62 }),
    cap = new THREE.CircleGeometry(0.033, 28).translate(0, 0, w.face - 0.0095),
    wheels = [];
  for (const x of AXLES)
    for (const z of [1, -1]) {
      const pivot = new THREE.Group(),
        spin = new THREE.Group(),
        turn = z < 0 ? Math.PI : 0;
      pivot.position.set(x, WHEEL, z * (width(x) - 0.112)); // flush with the arches
      for (const [g, m] of [
        [w.dark, tyre],
        [w.bright, silver],
        [cap, make],
      ])
        add(g, m, spin).rotation.y = turn;
      const brake = add(w.brake, red, pivot);
      brake.rotation.set(0, turn, z > 0 === x > 0 ? Math.PI : 0);
      pivot.add(spin);
      root.add(pivot);
      wheels.push({ pivot, spin, front: x > 0 });
    }
  const taxi = taxiSign();
  // on the roof, wherever that is
  body.updateMatrixWorld(true);
  const [roof] = new THREE.Raycaster(new THREE.Vector3(-0.15, 3, 0), new THREE.Vector3(0, -1, 0)).intersectObject(body);
  taxi.position.set(-0.15, roof.point.y, 0);
  taxi.visible = false;
  body.add(taxi);
  rigid(root);
  return {
    root,
    body,
    wheels,
    lights,
    taxi,
    spec: SPEC,
    /** Only the colour of the paint there is: another material would stop the game to build its shader. */
    setColor: (hex) => shell.color.set(hex),
    setPlate: plate.write,
  };
}
