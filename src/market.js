// Trier Hauptmarkt: Petrusbrunnen (1595), market cross, Steipe, Rotes Haus, St. Gangolf and the market stalls.
// Positions and the church's heights come from OpenStreetMap; the sculpture is modelled freely.
import * as THREE from 'three';
import { Parts } from './parts.js';
import { KERB, uniforms } from './city.js';
import { LOW } from './quality.js';
import { rng } from './util.js';

export const FOUNTAIN = [-195.6, 344],
  CROSS = [-197.2, 322.6],
  MARKET_SPAWN = [-191.5, 303, 1.68];
const SAND = '#c9a488',
  RED = '#7c2f28',
  PALE = '#e9dfca',
  GOLD = '#d9a437',
  SKIN = '#d9a98a',
  V2 = (x, y) => new THREE.Vector2(x, y);

/** A robed sculpture, feet at the origin, facing +z. */
function figure(robe, cloak, h = 1.35, prop) {
  const P = new Parts(),
    n = LOW ? 24 : 44,
    g = new THREE.LatheGeometry(
      [
        [0, 0],
        [0.27, 0],
        [0.28, 0.05],
        [0.24, 0.35],
        [0.19, 0.68],
        [0.16, 0.86],
        [0.2, 1.05],
        [0.21, 1.17],
        [0.13, 1.27],
        [0.06, 1.31],
        [0.055, 1.38],
      ].map((p) => V2(...p)),
      n,
    ),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i),
      a = Math.atan2(p.getX(i), p.getZ(i)),
      k = 1 + Math.sin(a * 9 + y * 2.5) * 0.1 * Math.max(0, 1 - y / 0.95);
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k * 0.86);
  }
  g.computeVertexNormals();
  P.add(g, robe);
  P.add(
    new THREE.CylinderGeometry(0.225, 0.33, 1.02, n, 6, true, Math.PI * 0.62, Math.PI * 0.86).translate(
      0,
      0.68,
      -0.015,
    ),
    cloak,
  );
  P.ball(0.115, 0, 1.47, 0.01, SKIN, 20).ball(0.125, 0, 1.505, -0.03, '#6b4a30', 20);
  P.rod([-0.19, 1.17, 0], [-0.3, 0.9, 0.12], 0.06, robe, 0.05)
    .rod([-0.3, 0.9, 0.12], [-0.22, 0.98, 0.33], 0.05, robe, 0.035)
    .ball(0.045, -0.22, 0.99, 0.35, SKIN);
  P.rod([0.19, 1.17, 0], [0.32, 0.92, 0.1], 0.06, robe, 0.05)
    .rod([0.32, 0.92, 0.1], [0.27, 1.08, 0.32], 0.05, robe, 0.035)
    .ball(0.045, 0.27, 1.09, 0.34, SKIN);
  prop?.(P);
  const s = h / 1.6;
  for (const q of P.list) q.scale(s, s, s);
  return P;
}
const PROPS = {
  peter: (P) => {
    P.rod([0.27, 0.72, 0.36], [0.27, 1.5, 0.36], 0.022, GOLD)
      .add(new THREE.TorusGeometry(0.08, 0.022, 10, 24).translate(0.27, 0.65, 0.36), GOLD)
      .box(0.13, 0.1, 0.03, 0.335, 1.42, 0.36, GOLD);
    P.ball(0.1, 0, 1.4, 0.06, '#d8d2c4', 18);
    P.box(0.2, 0.26, 0.06, -0.22, 1.02, 0.4, '#7c2a22');
  },
  justice: (P) => {
    P.rod([0.27, 0.95, 0.36], [0.27, 1.75, 0.36], 0.018, '#cfd3d6').box(0.2, 0.03, 0.04, 0.27, 1.13, 0.36, GOLD);
    P.rod([-0.4, 1.02, 0.36], [-0.04, 1.02, 0.36], 0.012, GOLD);
    for (const x of [-0.4, -0.04])
      P.cyl(0.07, 0.03, 0.03, x, 0.78, 0.36, GOLD).rod([x, 1.02, 0.36], [x, 0.79, 0.36], 0.005, GOLD);
  },
  fortitude: (P) => {
    P.cyl(0.085, 0.095, 0.95, 0.36, 0.48, 0.24, PALE).cyl(0.12, 0.09, 0.08, 0.36, 0.98, 0.24, PALE);
  },
  temperance: (P) => {
    P.cyl(0.045, 0.06, 0.17, -0.22, 1.1, 0.38, GOLD).cyl(0.075, 0.03, 0.12, 0.27, 0.98, 0.38, GOLD);
  },
  prudence: (P) => {
    P.add(
      new THREE.CylinderGeometry(0.09, 0.09, 0.02, 24).rotateX(Math.PI / 2).translate(0.27, 1.24, 0.36),
      '#cfe0e6',
    ).add(new THREE.TorusGeometry(0.09, 0.015, 8, 24).translate(0.27, 1.24, 0.36), GOLD);
    P.add(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(
          [
            [-0.22, 0.7, 0.36],
            [-0.32, 0.85, 0.42],
            [-0.16, 0.98, 0.42],
            [-0.28, 1.12, 0.4],
            [-0.2, 1.25, 0.42],
          ].map((q) => new THREE.Vector3(...q)),
        ),
        24,
        0.018,
        8,
      ),
      '#3f6b3c',
    );
  },
};

function fountain(root, night) {
  const g = new THREE.Group();
  g.position.set(FOUNTAIN[0], KERB, FOUNTAIN[1]);
  root.add(g);
  const P = new Parts(),
    turn = -1.424,
    hex = (pts, c) =>
      P.add(
        new THREE.LatheGeometry(
          pts.map((p) => V2(...p)),
          6,
        )
          .toNonIndexed()
          .rotateY(turn),
        c,
      );
  P.list.length = 0;
  hex(
    [
      [0, 0],
      [3.5, 0],
      [3.5, 0.13],
      [3.1, 0.13],
      [3.1, 0.26],
      [0, 0.26],
    ],
    '#9b8f80',
  );
  hex(
    [
      [2.78, 0.26],
      [2.86, 0.3],
      [2.86, 0.42],
      [2.7, 0.5],
      [2.66, 0.98],
      [2.78, 1.04],
      [2.84, 1.12],
      [2.8, 1.2],
      [2.44, 1.2],
      [2.42, 0.4],
      [0, 0.4],
    ],
    SAND,
  );
  for (const q of P.list) q.computeVertexNormals(); // flat faces
  for (let i = 0; i < 6; i++) {
    const a = turn + (i + 0.5) * (Math.PI / 3),
      r = 2.7 * Math.cos(Math.PI / 6),
      m = (geo, d, y, c) => P.add(geo.translate(0, y, r + d).rotateY(a), c);
    m(new THREE.BoxGeometry(2.1, 0.36, 0.05), 0, 0.74, RED);
    m(new THREE.BoxGeometry(1.9, 0.26, 0.06), 0.015, 0.74, PALE);
    m(new THREE.TorusGeometry(0.1, 0.028, 10, 28), 0.05, 0.74, GOLD);
    for (const s of [-1, 1])
      m(new THREE.TorusGeometry(0.075, 0.02, 8, 20, 4.4).translate(s * 0.45, 0, 0), 0.05, 0.74, GOLD);
  }
  const N = LOW ? 24 : 48,
    lathe = (pts, c, y = 0) =>
      P.add(
        new THREE.LatheGeometry(
          pts.map((p) => V2(...p)),
          N,
        ).translate(0, y, 0),
        c,
      );
  // pillar: carved foot, ledge for the four virtues, slender upper column, St Peter
  lathe(
    [
      [0.95, 0.4],
      [0.95, 0.75],
      [0.8, 0.85],
      [0.72, 1.3],
      [0.76, 1.9],
      [0.92, 2.1],
      [1.02, 2.2],
      [1.02, 2.32],
      [0, 2.32],
    ],
    SAND,
  );
  lathe(
    [
      [0.985, 2.13],
      [1.06, 2.19],
      [1.04, 2.24],
    ],
    GOLD,
  );
  lathe(
    [
      [0.44, 2.32],
      [0.44, 2.5],
      [0.34, 2.58],
      [0.3, 3.2],
      [0.33, 3.85],
      [0.42, 3.98],
      [0.5, 4.08],
      [0.5, 4.16],
      [0.34, 4.2],
      [0.27, 4.3],
      [0.24, 4.85],
      [0.3, 5.0],
      [0.42, 5.12],
      [0.44, 5.24],
      [0, 5.24],
    ],
    PALE,
  );
  for (const [r, y] of [
    [0.345, 2.6],
    [0.4, 3.95],
    [0.51, 4.12],
    [0.31, 5.0],
    [0.45, 5.2],
  ])
    P.add(new THREE.TorusGeometry(r, 0.025, 8, N).rotateX(Math.PI / 2).translate(0, y, 0), GOLD);
  [
    ['justice', '#ece4d4', '#c8962f'],
    ['fortitude', '#e6dcc8', '#7c2f28'],
    ['temperance', '#ece4d4', '#3f6f63'],
    ['prudence', '#e9e0d0', '#c8962f'],
  ].forEach(([k, a, b], i) => {
    const t = (i * Math.PI) / 2 + 0.3;
    figure(a, b, 1.35, PROPS[k]).at(P, Math.sin(t) * 0.72, 2.32, Math.cos(t) * 0.72, t);
    for (const s of [-0.28, 0.28])
      P.ball(0.1, Math.sin(t + 0.785 + s) * 0.44, 4.28, Math.cos(t + 0.785 + s) * 0.44, SKIN);
  });
  figure('#ece6da', '#d9a437', 1.75, PROPS.peter).at(P, 0, 5.24, 0, 0.3);
  const jets = [];
  for (let i = 0; i < 4; i++) {
    const t = (i * Math.PI) / 2 + 0.3 + Math.PI / 4,
      sx = Math.sin(t),
      cz = Math.cos(t);
    P.ball(0.17, sx * 0.76, 1.62, cz * 0.76, GOLD, 20)
      .ball(0.09, sx * 0.92, 1.57, cz * 0.92, GOLD)
      .rod([sx * 0.9, 1.56, cz * 0.9], [sx * 1.08, 1.55, cz * 1.08], 0.025, '#5a4a30');
    jets.push([sx, cz]);
  }
  const stone = P.mesh({ roughness: 0.72, emissive: 0xffb070, emissiveIntensity: 0 });
  stone.material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      'totalEmissiveRadiance *= diffuseColor.rgb;',
    );
  };
  night.push((n) => (stone.material.emissiveIntensity = n * 0.35));
  g.add(stone);

  // water: rippling basin, four spouts, spray
  const time = { value: 0 },
    hit = jets.map(([x, z]) => new THREE.Vector2(x * 1.86, z * 1.86));
  const wm = new THREE.MeshStandardMaterial({ color: 0x2b4a48, roughness: 0.06, metalness: 0.1 });
  wm.onBeforeCompile = (s) => {
    s.uniforms.uT = time;
    s.uniforms.uHit = { value: hit };
    s.vertexShader =
      'varying vec2 vL;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position.xz;');
    s.fragmentShader =
      'varying vec2 vL; uniform float uT; uniform vec2 uHit[4];\n' +
      s.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `vec2 sl = vec2(0.); float foam = 0.; for (int i = 0; i < 4; i++) { vec2 d = vL - uHit[i]; float l = length(d) + .001; sl += d / l * cos(l * 26. - uT * 9.) * .3 * exp(-l * 1.5); foam += smoothstep(.34, .05, l); }
      sl += vec2(sin(vL.y * 9. + uT * 2.1), sin(vL.x * 8. - uT * 1.7)) * .05; normal = normalize((viewMatrix * vec4(normalize(vec3(-sl.x, 1., -sl.y)), 0.)).xyz); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8), foam * .6); roughnessFactor += foam * .5;`,
        )
        .replace(
          '#include <lights_physical_fragment>',
          '#include <lights_physical_fragment>\nmaterial.diffuseColor = diffuseColor.rgb;',
        );
  };
  const water = new THREE.Mesh(new THREE.CircleGeometry(2.44, 6).rotateX(-Math.PI / 2).rotateY(turn + Math.PI / 2), wm);
  water.position.y = 1.02;
  water.receiveShadow = true;
  g.add(water);
  const jm = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { t: time, k: { value: 1 } },
    vertexShader:
      'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader:
      'varying vec2 vU; uniform float t, k; void main(){ float s = sin(vU.x * 38. - t * 22. + sin(vU.y * 12.) * 2.) * .5 + .5; gl_FragColor = vec4(vec3(.78, .86, .9) * k, .28 + .4 * s); }',
  });
  for (const [x, z] of jets) {
    const c = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      c.push(new THREE.Vector3(x * (1.08 + 0.78 * u), 1.55 + 0.05 * u - 0.58 * u * u, z * (1.08 + 0.78 * u)));
    }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), 20, 0.028, 8), jm));
  }
  const n = LOW ? 160 : 420,
    a = new Float32Array(n * 3),
    b = new Float32Array(n * 4),
    r = rng(8);
  for (let i = 0; i < n; i++) {
    const h = hit[i % 4];
    a.set([h.x, 1.03, h.y], i * 3);
    const t = r() * 6.28,
      v = 0.25 + r() * 0.55;
    b.set([Math.cos(t) * v, 0.7 + r() * 1.1, Math.sin(t) * v, r()], i * 4);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(a, 3));
  sg.setAttribute('vel', new THREE.BufferAttribute(b, 4));
  g.add(
    new THREE.Points(
      sg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { t: time, k: jm.uniforms.k },
        vertexShader:
          'attribute vec4 vel; uniform float t; varying float a; void main(){ float u = fract(t * 2.2 + vel.w) * .42; vec3 p = position + vel.xyz * u; p.y -= 4.9 * u * u; a = p.y < 1.02 ? 0. : 1.; vec4 v = viewMatrix * modelMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(26. / -v.z, 1., 7.); }',
        fragmentShader:
          'varying float a; uniform float k; void main(){ if (length(gl_PointCoord - .5) > .5) discard; gl_FragColor = vec4(vec3(.85, .92, .95) * k, a * .55); }',
      }),
    ),
  );
  night.push((k) => (jm.uniforms.k.value = 1 - 0.65 * k));
  return { group: g, time };
}

export function buildMarket(scene, map) {
  const root = new THREE.Group(),
    night = [],
    colliders = [],
    poles = [];
  scene.add(root);
  const f = fountain(root, night);
  for (let i = 0; i < 6; i++) {
    const at = (k) => {
      const a = -1.424 + (k * Math.PI) / 3;
      return [FOUNTAIN[0] + Math.sin(a) * 3.3, FOUNTAIN[1] + Math.cos(a) * 3.3];
    };
    colliders.push([...at(i), ...at(i + 1)]);
  }

  // ---- market cross of 958 on its stepped base
  const B = new Parts(),
    [cx, cz] = CROSS;
  [
    [1.5, 0.2],
    [1.15, 0.45],
    [0.8, 0.75],
  ].forEach(([r, y], i) => B.cyl(r, r, 0.28, cx, KERB + y - 0.08, cz, i % 2 ? '#8e8478' : '#a0968a', 8));
  B.box(0.8, 0.7, 0.8, cx, KERB + 1.2, cz, '#a89c8c')
    .cyl(0.25, 0.29, 3.1, cx, KERB + 3.1, cz, '#7e7a76', 32)
    .cyl(0.44, 0.27, 0.45, cx, KERB + 4.85, cz, PALE, 24)
    .box(0.95, 0.12, 0.95, cx, KERB + 5.13, cz, PALE);
  B.box(0.22, 1.25, 0.18, cx, KERB + 5.8, cz, '#b6aa98')
    .box(0.95, 0.22, 0.18, cx, KERB + 5.95, cz, '#b6aa98')
    .add(new THREE.CylinderGeometry(0.2, 0.2, 0.24, 28).rotateX(Math.PI / 2).translate(cx, KERB + 5.95, cz), GOLD);
  poles.push([cx, cz, 1.45]);

  // ---- St. Gangolf: nave and the 62 m tower
  const roofC = '#474a50',
    wallC = '#e6dcc8',
    prism = (pts, y0, y1, c) => {
      const q = new THREE.Shape(pts.map((p) => V2(p[0], -p[1])));
      B.add(
        new THREE.ExtrudeGeometry(q, { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y0, 0),
        c,
      );
    };
  const spire = (pts, y0, y1, c) => {
    const m = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]),
      v = [];
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      v.push(p[0], y0, p[1], q[0], y0, q[1], m[0], y1, m[1]);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    B.add(g, c);
    return m;
  };
  const T = [
      [-249.1, 370.8],
      [-239.9, 375.2],
      [-244.6, 384.3],
      [-253.8, 379.7],
    ],
    nave = [
      [-238.5, 373.1],
      [-208.3, 381],
      [-211.1, 393.1],
      [-244.6, 384.3],
    ],
    aisle = [
      [-236.3, 373.5],
      [-234.6, 368.1],
      [-206.9, 376],
      [-208.1, 381],
    ],
    ring = (x, z, r, n, o = 0) =>
      Array.from({ length: n }, (_, i) => [
        x + Math.cos((i / n) * 6.2832 + o) * r,
        z + Math.sin((i / n) * 6.2832 + o) * r,
      ]);
  const tc = [-246.85, 377.5],
    grow = (p, k) => p.map(([x, z]) => [tc[0] + (x - tc[0]) * k, tc[1] + (z - tc[1]) * k]);
  prism(nave, 0, 14, wallC);
  prism(aisle, 0, 8.6, wallC);
  prism(T, 0, 40, '#ece5d6');
  for (const y of [13, 22, 31, 39.6]) prism(grow(T, 1.045), y, y + 0.5, '#c8a06c');
  {
    const [a, b, c, d] = nave,
      m = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
      r0 = m(a, d),
      r1 = m(b, c),
      v = [],
      t = (...k) => k.forEach(([p, y]) => v.push(p[0], y, p[1]));
    t([a, 14], [r0, 24], [r1, 24]);
    t([a, 14], [r1, 24], [b, 14]);
    t([c, 14], [r1, 24], [r0, 24]);
    t([c, 14], [r0, 24], [d, 14]);
    t([b, 14], [r1, 24], [c, 14]);
    t([d, 14], [r0, 24], [a, 14]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    B.add(g, roofC);
  }
  spire(grow(T, 0.94), 40, 47, roofC);
  spire(ring(...tc, 3, 10), 42, 62, roofC);
  B.ball(0.3, tc[0], 62, tc[1], GOLD).rod([tc[0], 62, tc[1]], [tc[0], 64, tc[1]], 0.05, GOLD);
  for (const p of T) {
    B.cyl(1.05, 1.05, 5.4, p[0], 38.6, p[1], '#ece5d6', 12);
    spire(ring(...p, 1.25, 12), 41.3, 46.5, roofC);
  }
  const arch = (a, b, t, y, w, h, c = '#1b2024') => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
      dx = (b[0] - a[0]) / L,
      dz = (b[1] - a[1]) / L,
      s = new THREE.Shape();
    const draw = (q, i) => {
      q.moveTo(-w / 2 - i, -i);
      q.lineTo(w / 2 + i, -i);
      q.lineTo(w / 2 + i, h - w * 0.8);
      q.quadraticCurveTo(w / 2 + i, h - w * 0.2, 0, h + i * 1.6);
      q.quadraticCurveTo(-w / 2 - i, h - w * 0.2, -w / 2 - i, h - w * 0.8);
      q.closePath();
    };
    draw(s, 0);
    const o = new THREE.Shape();
    draw(o, 0.22);
    const M = new THREE.Matrix4()
      .makeBasis(new THREE.Vector3(-dx, 0, -dz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(dz, 0, -dx))
      .setPosition(a[0] + dx * L * t, y, a[1] + dz * L * t);
    const oh = new THREE.Path();
    draw(oh, 0);
    o.holes.push(oh);
    B.add(new THREE.ShapeGeometry(s, 10).translate(0, 0, 0.03), c, M);
    B.add(new THREE.ExtrudeGeometry(o, { depth: 0.16, bevelEnabled: false, curveSegments: 10 }), PALE, M);
  };
  T.forEach((a, i) => {
    const b = T[(i + 1) % 4];
    for (const y of [15, 24, 33])
      for (const t of y === 33 ? [0.33, 0.67] : [0.5]) arch(a, b, t, y, y === 33 ? 1.5 : 1, y === 33 ? 4.6 : 3);
  });
  for (let i = 0; i < 5; i++) {
    arch(aisle[1], aisle[2], (i + 0.5) / 5, 2.6, 1.7, 5);
    arch(nave[0], nave[1], (i + 0.6) / 5.4, 9.4, 1.3, 3.8);
  }

  // ---- Steipe: open arcade, battlements and corner turrets; Rotes Haus: gold inscription
  const sa = [-215.84, 315.64],
    sb = [-222.99, 323.45],
    H = map.buildings.find((b) => b.n === 'Steipe')?.top ?? 14;
  for (let i = 0; i < 4; i++) arch(sa, sb, (i + 0.5) / 4, 0.12, 1.95, 3.5, '#14110f');
  {
    const L = Math.hypot(sb[0] - sa[0], sb[1] - sa[1]),
      dx = (sb[0] - sa[0]) / L,
      dz = (sb[1] - sa[1]) / L,
      nx = dz,
      nz = -dx,
      W = '#efe9dc',
      ry = -Math.atan2(dz, dx),
      at = (s, o) => [sa[0] + dx * s + nx * o, sa[1] + dz * s + nz * o];
    B.box(L + 0.5, 0.35, 0.5, at(L / 2, 0.15)[0], H + 0.1, at(L / 2, 0.15)[1], W, ry);
    for (let i = 0; i < 9; i++) {
      const q = at(((i + 0.5) / 9) * L, 0.22);
      B.box(L / 14, 0.85, 0.32, q[0], H + 0.6, q[1], W, ry);
    }
    for (const s of [0.1, L - 0.1]) {
      const q = at(s, 0.1);
      B.cyl(0.62, 0.62, 3.6, ...[q[0], H, q[1]], W, 18)
        .cyl(0.62, 0.1, 0.9, q[0], H - 2.2, q[1], W, 18)
        .cyl(0.02, 0.78, 1.9, q[0], H + 2.7, q[1], roofC, 18);
    }
    for (const [k, c] of [
      [0.25, '#8a3a2c'],
      [0.75, '#35507f'],
    ]) {
      const q = at(L * k, 0.35);
      figure(c, GOLD, 1.7).at(B, q[0], 4.3, q[1], Math.atan2(nx, nz));
      B.box(0.6, 0.2, 0.5, q[0], 4.2, q[1], PALE, ry);
    }
  }
  {
    const a = [-229.22, 318.97],
      b = [-237.11, 317.22],
      L = Math.hypot(b[0] - a[0], b[1] - a[1]),
      c = Object.assign(document.createElement('canvas'), { width: 1024, height: 128 }),
      x = c.getContext('2d');
    x.fillStyle = '#6d1d1a';
    x.fillRect(0, 0, 1024, 128);
    x.fillStyle = '#e0b04a';
    x.textAlign = 'center';
    x.font = '600 42px Georgia, serif';
    x.fillText('ANTE ROMAM TREVIRIS STETIT', 512, 54, 990);
    x.fillText('ANNIS MILLE TRECENTIS', 512, 104, 990);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    const nx = (b[1] - a[1]) / L,
      nz = -(b[0] - a[0]) / L,
      m = new THREE.Mesh(
        new THREE.PlaneGeometry(6.6, 0.82),
        new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }),
      );
    m.position.set((a[0] + b[0]) / 2 + nx * 0.2, 4.05, (a[1] + b[1]) / 2 + nz * 0.2);
    m.rotation.y = Math.atan2(nx, nz);
    root.add(m);
  }

  // ---- market stalls
  const r = rng(12),
    FRUIT = ['#c62f24', '#e08a1e', '#5d8f35', '#e9c63a', '#7a2c50', '#d8d2b0'],
    BLOOM = ['#d8416a', '#f0c23c', '#ffffff', '#9b4fb0', '#e6572e'];
  for (const [x, z, a, c1, flowers] of [
    [-180.4, 316.5, 1.94, '#b3322b', 0],
    [-182.3, 321.7, 1.94, '#2f6b45', 0],
    [-184.2, 326.9, 1.94, '#c98a1f', 1],
    [-211.5, 330.5, -0.92, '#2d5686', 0],
    [-215.6, 336, -0.92, '#b3322b', 1],
  ]) {
    const S = new Parts();
    for (const i of [-1.7, 1.7])
      for (const j of [-0.9, 0.9]) S.cyl(0.035, 0.035, 2.45 - j * 0.15, i, 1.2, j, '#8d8f90', 10);
    for (let i = 0; i < 8; i++) {
      const w = 0.475,
        u = -1.9 + (i + 0.5) * w,
        k = i % 2 ? '#efeadd' : c1;
      S.add(new THREE.BoxGeometry(w, 0.03, 2.5).rotateX(0.13).translate(u, 2.5, 0), k).box(
        w,
        0.24,
        0.02,
        u,
        2.22,
        1.24,
        k,
      );
    }
    S.box(3.3, 0.06, 1, 0, 0.82, 0.45, '#a07a4c')
      .box(3.3, 0.76, 0.03, 0, 0.4, 0.94, c1)
      .box(3.3, 0.06, 0.6, 0, 1.12, -0.35, '#a07a4c');
    for (let i = 0; i < 6; i++)
      for (const [y, zz] of [
        [0.9, 0.5],
        [1.2, -0.35],
      ]) {
        const u = -1.38 + i * 0.55,
          col = (flowers ? BLOOM : FRUIT)[Math.floor(r() * (flowers ? 5 : 6))];
        if (flowers) {
          S.cyl(0.11, 0.09, 0.2, u, y + 0.02, zz, '#4b5a52', 12);
          for (let k = 0; k < (LOW ? 7 : 14); k++)
            S.ball(
              0.05,
              u + (r() - 0.5) * 0.36,
              y + 0.3 + r() * 0.2,
              zz + (r() - 0.5) * 0.36,
              r() < 0.3 ? '#4d7a35' : col,
              7,
            );
        } else {
          S.box(0.5, 0.12, 0.42, u, y, zz, '#8a6238');
          for (let k = 0; k < (LOW ? 8 : 15); k++)
            S.ball(
              0.058,
              u - 0.18 + (k % 5) * 0.09,
              y + 0.09 + (k > 9 ? 0.04 : 0),
              zz - 0.12 + Math.floor(k / 5) * 0.12,
              col,
              8,
            );
        }
      }
    S.at(B, x, KERB, z, a);
    const c = Math.cos(a),
      s = Math.sin(a),
      K = [
        [1.8, 1.05],
        [1.8, -1.05],
        [-1.8, -1.05],
        [-1.8, 1.05],
      ].map(([i, j]) => [x + i * c + j * s, z - i * s + j * c]);
    K.forEach((p, i) => colliders.push([...p, ...K[(i + 1) % 4]]));
  }
  const all = B.mesh({ roughness: 0.85, side: THREE.DoubleSide });
  root.add(all);
  return {
    root,
    colliders,
    poles,
    setNight: (n) => night.forEach((q) => q(n)),
    update: (dt) => {
      f.time.value = (f.time.value + dt) % 600;
    },
  };
}
