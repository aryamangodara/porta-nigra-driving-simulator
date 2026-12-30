// Ground surfaces, road markings and buildings from the OSM-derived map.
import * as THREE from 'three';
import { snowCap } from './weather.js';
import { height, slope, rigid, glsl } from './terrain.js';
import { LOW } from './quality.js';
import { Area } from './area.js';
import { Soup, rng, area, inside, pick, clamp, normal } from './util.js';

export const uniforms = {
  uNight: { value: 0 },
  uNoise: { value: null },
  uWet: { value: 0 },
  uSnow: { value: 0 },
  uSunXZ: { value: new THREE.Vector3() },
  uLift: { value: 1 }, // sky light on the gate, whose street side never sees the sun
}; // uWet: 0 dry, 1 after steady rain
export const KERB = 0.11;

/** World-space ground material: breaks tiling with a large scale tint. */
export function groundMat(t, scale, extra = {}, wet = 0, relief = false) {
  // wet: how readily this surface holds puddles; relief: stones stand out and shade each other
  const m = new THREE.MeshStandardMaterial({ ...t, roughness: 1, ...extra });
  if (wet) m.defines = { ...m.defines, WET_GROUND: '' };
  if (relief && !LOW) m.defines = { ...m.defines, RELIEF: '' };
  m.onBeforeCompile = (s) => {
    s.uniforms.uNoise = uniforms.uNoise;
    s.uniforms.uWet = uniforms.uWet;
    s.uniforms.uSnow = uniforms.uSnow;
    s.uniforms.uSunXZ = uniforms.uSunXZ;
    s.vertexShader = ('#ifdef RELIEF\nvarying vec3 vEye;\n#endif\n' + s.vertexShader)
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
      #ifndef RIGID
      { vec2 tp = (modelMatrix * vec4(position, 1.)).xz; objectNormal = normalize(vec3(terrainH(tp - vec2(1.5, 0.)) - terrainH(tp + vec2(1.5, 0.)), 3., terrainH(tp - vec2(0., 1.5)) - terrainH(tp + vec2(0., 1.5)))); }
      #endif`,
      )
      .replace(
        '#include <uv_vertex>',
        `
      vec3 gp = (modelMatrix * vec4(position,1.)).xyz; vec2 gw = gp.xz;
      #ifdef RELIEF
      vEye = gp - cameraPosition;
      #endif
      vMapUv = gw * ${(1 / scale).toFixed(4)};
      #ifdef USE_NORMALMAP
      vNormalMapUv = vMapUv;
      #endif
      #ifdef USE_ROUGHNESSMAP
      vRoughnessMapUv = vMapUv;
      #endif`,
      );
    s.fragmentShader =
      `#ifdef RELIEF
      varying vec3 vEye; uniform vec3 uSunXZ;
      #endif
` +
      'uniform sampler2D uNoise; uniform float uWet, uSnow; float wetDamp = 0., wetPool = 0., snowK = 0.;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      #ifdef RELIEF
      vec2 guv = vMapUv; float gShade = 1.;
      { float far = 1. - smoothstep(9., 26., length(vEye)); if (far > 0.) { // tall stones hide the joints behind them, and the sun leaves shade in the joints
          vec2 e = vEye.xz / max(-vEye.y, .35 * length(vEye)); guv += e * (texture2D(roughnessMap, guv).r - .7) * ${(0.009 / scale).toFixed(5)} * far;
          float h0 = texture2D(roughnessMap, guv).r, h1 = texture2D(roughnessMap, guv + uSunXZ.xy * ${(0.01 / scale).toFixed(5)}).r, h2 = texture2D(roughnessMap, guv + uSunXZ.xy * ${(0.022 / scale).toFixed(5)}).r;
          gShade = 1. - uSunXZ.z * far * clamp(max(h1 - h0, h2 - h0 - .12) * .42 - .03, 0., .24); } }
      #define vMapUv guv
      #define vNormalMapUv guv
      #define vRoughnessMapUv guv
      #endif
      #include <map_fragment>
      #ifdef RELIEF
      diffuseColor.rgb *= gShade;
      #endif
      vec3 gn = texture2D(uNoise, vMapUv * ${(scale / 61).toFixed(4)}).rgb; vec3 gn2 = texture2D(uNoise, vMapUv * ${(scale / 17).toFixed(4)}).rgb;
      diffuseColor.rgb *= .62 + .5 * gn.r + .26 * gn2.r;
      #ifdef WET_GROUND
      { vec2 wm = vMapUv * ${scale.toFixed(3)}; float hollow = texture2D(uNoise, wm / 47.).r * .62 + texture2D(uNoise, wm / 19. + .37).r * .38 + (texture2D(uNoise, wm / 3.1).g - .5) * .05, lim = ${(0.7 - wet * 0.075).toFixed(3)} + (1. - uWet) * .07; // puddles start small and grow
        wetDamp = max(.5, smoothstep(lim - .05, lim, hollow)) * smoothstep(0., .5, uWet); wetPool = smoothstep(lim, lim + .018, hollow) * smoothstep(.1, .5, uWet); diffuseColor.rgb *= mix(1., .5, wetDamp); }
      #endif
      { float lie = texture2D(uNoise, vMapUv * ${(scale / 23).toFixed(4)}).r * .7 + gn2.g * .3, thr = 1. - uSnow * ${wet === 1 ? '.5' : '.85'}; // thin on the carriageway, thicker elsewhere
        snowK = smoothstep(thr - .12, thr + .12, lie) * step(.01, uSnow) * ${wet === 1 ? '.75' : '.95'}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.74, .78, .84), snowK); }`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, max(wetPool * .97, snowK * .6)));',
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
      roughnessFactor *= .8 + .3 * gn.g; roughnessFactor = mix(mix(roughnessFactor, roughnessFactor * .5, wetDamp), .035, wetPool); roughnessFactor = mix(roughnessFactor, .85, snowK);`,
        );
  };
  m.customProgramCacheKey = () => 'ground' + scale + wet + relief;
  return m;
}

function facadeMat(t, glassy = true) {
  const m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, vertexColors: true, roughness: 0.92 });
  m.normalScale.set(0.9, 0.9);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uMask: { value: t.mask }, uNight: uniforms.uNight, uNoise: uniforms.uNoise });
    s.vertexShader =
      'attribute vec2 extra; varying vec2 vEx; varying vec3 vW;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvEx = extra; vW = (modelMatrix*vec4(position,1.)).xyz;',
      );
    s.fragmentShader =
      'uniform sampler2D uMask, uNoise; uniform float uNight; varying vec2 vEx; varying vec3 vW;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
        vec3 mk = texture2D(uMask, vMapUv).rgb; float gl = mk.r;
        float grime = texture2D(uNoise, vec2(vW.x + vW.z, vW.y * .35) * .045).r;`,
        )
        .replace(
          '#include <color_fragment>',
          `diffuseColor.rgb *= mix(vColor.rgb, vec3(1.), clamp(mk.r + mk.g, 0., 1.));
        diffuseColor.rgb *= mix(1., .78 + .4 * grime, 1. - gl) * mix(.62, 1., smoothstep(-.3, 2.6, vW.y));`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .06, gl);',
        )
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = gl * .45;')
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, gl));',
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
        vec2 cell = floor(vMapUv * 4.); float rnd = fract(sin(dot(cell + vEx.xy * 7.3, vec2(12.9898, 78.233))) * 43758.5453);
        float lit = step(1. - vEx.y, rnd) * gl * uNight;
        totalEmissiveRadiance += lit * mix(vec3(1., .62, .3), vec3(1., .82, .6), fract(rnd * 17.)) * (.35 + rnd * .5) * (diffuseColor.rgb * 3. + .35);`,
        );
  };
  return m;
}

/** Flat triangulated polygons ([outer, ...holes] as x,z lists) at height y. */
/** hem: how far the rim reaches down, in metres. */
export function flatMesh(polys, y, mat, hem = 0.09) {
  const pos = [],
    idx = [];
  for (const rings of polys) {
    const v = rings.map((r) => {
      const a = [];
      for (let i = 0; i < r.length; i += 2) a.push(new THREE.Vector2(r[i], r[i + 1]));
      return a;
    });
    const base = pos.length / 3;
    const tris = THREE.ShapeUtils.triangulateShape(v[0], v.slice(1));
    for (const p of v.flat()) pos.push(p.x, y, p.y);
    const split = [...tris],
      mid = new Map(),
      far = (i, j) =>
        Math.hypot(pos[(base + i) * 3] - pos[(base + j) * 3], pos[(base + i) * 3 + 2] - pos[(base + j) * 3 + 2]);
    const limit = (i, j) => {
      const x = (pos[(base + i) * 3] + pos[(base + j) * 3]) / 2,
        z = (pos[(base + i) * 3 + 2] + pos[(base + j) * 3 + 2]) / 2;
      return Math.hypot(x, z) < 62 ? 2.6 : LOW ? 9 : 6.5;
    };
    const cut = (i, j) => {
      const k = i < j ? i + ':' + j : j + ':' + i;
      let m = mid.get(k);
      if (m === undefined) {
        m = pos.length / 3 - base;
        pos.push(
          (pos[(base + i) * 3] + pos[(base + j) * 3]) / 2,
          y,
          (pos[(base + i) * 3 + 2] + pos[(base + j) * 3 + 2]) / 2,
        );
        mid.set(k, m);
      }
      return m;
    };
    while (split.length) {
      const [a, b, c] = split.pop();
      const e = [
        [a, b, c],
        [b, c, a],
        [c, a, b],
      ]
        .map((q) => [far(q[0], q[1]) / limit(q[0], q[1]), q])
        .sort((p, q) => q[0] - p[0])[0];
      if (e[0] > 1) {
        const [i, j, k] = e[1],
          m = cut(i, j);
        split.push([i, m, k], [m, j, k]);
        continue;
      }
      const [A, B, D] = [a, b, c].map((k) => [pos[(base + k) * 3], pos[(base + k) * 3 + 2]]);
      const up = (B[1] - A[1]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[1] - A[1]) > 0;
      idx.push(base + a, base + (up ? b : c), base + (up ? c : b));
    }
  }
  // a short skirt along the rim: neighbours are divided differently, and the sky would shine through the hairline gaps
  const rim = new Map();
  for (let i = 0; i < idx.length; i += 3)
    for (let j = 0; j < 3; j++) {
      const p = idx[i + j],
        q = idx[i + ((j + 1) % 3)];
      if (!rim.delete(q + ':' + p)) rim.set(p + ':' + q, [p, q]);
    }
  const low = new Map(),
    under = (i) => {
      if (!low.has(i)) {
        low.set(i, pos.length / 3);
        pos.push(pos[i * 3], pos[i * 3 + 1] - hem, pos[i * 3 + 2]);
      }
      return low.get(i);
    };
  for (const [p, q] of rim.values()) {
    const [P, Q] = [under(p), under(q)];
    idx.push(p, P, q, q, P, Q);
  }
  const b = new THREE.BufferGeometry();
  b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  b.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  b.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      pos.map((_, i) => +(i % 3 === 1)),
      3,
    ),
  );
  b.setIndex(idx);
  const m = new THREE.Mesh(b, mat);
  m.receiveShadow = true;
  return m;
}

export function buildGround(map, T) {
  const g = new THREE.Group(),
    flat = (...a) => g.add(flatMesh(...a));
  flat(map.ground.road, 0, groundMat(T.asphalt, 3.1, { normalScale: new THREE.Vector2(0.6, 0.6) }, 1));
  flat(map.ground.ped, KERB, groundMat(T.cobble, 3.45, { normalScale: new THREE.Vector2(1.1, 1.1) }, 0.85, true));
  flat(map.ground.walk, KERB, groundMat(T.slab, 4.8, {}, 0.6));
  flat(map.ground.deck, KERB, groundMat(T.grit, 1.6, {}, 0.6));
  flat(map.ground.grass, KERB, groundMat(T.grass, 4));
  flat(map.ground.rest, KERB, groundMat(T.yard, 4));
  flat(map.ground.meadow, KERB, groundMat(T.grass, 5), 1.6); // down into the river

  // kerb stones along every carriageway edge
  const s = new Soup(),
    edge = new Area(map.outline[0]),
    kc = [0.62, 0.61, 0.58];
  for (const rings of map.ground.road)
    for (const r of rings) {
      const pts = [];
      for (let i = 0; i < r.length; i += 2) pts.push([r[i], r[i + 1]]);
      const n = pts.length;
      const inwardSign = 1; // clipper: outer rings positive, holes negative => road is always on the same side
      const nrm = pts.map((p, i) => {
        const a = pts[(i + n - 1) % n],
          b = pts[(i + 1) % n];
        const dx = b[0] - a[0],
          dz = b[1] - a[1],
          l = Math.hypot(dx, dz) || 1;
        return [(dz / l) * inwardSign, (-dx / l) * inwardSign];
      });
      let u = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n,
          a = pts[i],
          b = pts[j],
          L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (L < 0.01) continue;
        if (Math.abs(edge.dist((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) < 1) continue; // cut edge of the map
        const W = 0.16,
          A = [a[0] + nrm[i][0] * W, a[1] + nrm[i][1] * W],
          B = [b[0] + nrm[j][0] * W, b[1] + nrm[j][1] * W],
          h = KERB + 0.012;
        const e = [0, 0],
          parts = Math.ceil(L / (Math.hypot((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) < 62 + L / 2 ? 2.6 : LOW ? 9 : 6.5)),
          mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
        for (let k = 0; k < parts; k++) {
          // short pieces, so that they follow the ground
          const t0 = k / parts,
            t1 = (k + 1) / parts,
            a1 = mix(a, b, t0),
            b1 = mix(a, b, t1),
            A1 = mix(A, B, t0),
            B1 = mix(A, B, t1),
            uv = [
              [u + L * t1, 0],
              [u + L * t0, 0],
              [u + L * t0, 0.2],
              [u + L * t1, 0.2],
            ];
          s.quad([b1[0], 0, b1[1]], [a1[0], 0, a1[1]], [a1[0], h, a1[1]], [b1[0], h, b1[1]], uv, kc, e);
          s.quad([a1[0], h, a1[1]], [b1[0], h, b1[1]], [B1[0], h, B1[1]], [A1[0], h, A1[1]], uv, kc, e, [0, 1, 0]);
        }
        u += L;
      }
    }
  const km = new THREE.Mesh(
    s.build(THREE),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }),
  );
  km.receiveShadow = true;
  g.add(km);
  g.add(markings(map));
  return g;
}

function markings(map) {
  const s = new Soup(),
    Y = 0.012,
    col = [0.82, 0.82, 0.8];
  const strip = (x, z, dx, dz, len, w) => {
    // centred at x,z
    const hx = (dx * len) / 2,
      hz = (dz * len) / 2,
      nx = (-dz * w) / 2,
      nz = (dx * w) / 2;
    const P = [
      [x - hx + nx, Y, z - hz + nz],
      [x + hx + nx, Y, z + hz + nz],
      [x + hx - nx, Y, z + hz - nz],
      [x - hx - nx, Y, z - hz - nz],
    ];
    s.quad(
      P[0],
      P[1],
      P[2],
      P[3],
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      col,
      [0, 0],
      [0, 1, 0],
    );
  };
  /** Low kerb of rubber, black with a pale band. */
  const hump = (x, z, dx, dz) => {
    for (const [l, w, h, c] of [
      [1.1, 0.2, 0.05, 0.05],
      [0.3, 0.202, 0.052, 0.8],
    ]) {
      const p = (u, v, y) => [x + dx * u * l - dz * v * w, y, z + dz * u * l + dx * v * w],
        t = [0, 0],
        q = [t, t, t, t],
        k = [c, c, c],
        [A, B, D, E] = [p(-0.5, -0.5, 0), p(0.5, -0.5, 0), p(0.5, 0.5, 0), p(-0.5, 0.5, 0)],
        [a, b, d, e] = [p(-0.46, -0.3, h), p(0.46, -0.3, h), p(0.46, 0.3, h), p(-0.46, 0.3, h)];
      for (const f of [
        [e, d, b, a],
        [A, a, b, B],
        [B, b, d, D],
        [D, d, e, E],
        [E, e, a, A],
      ])
        s.quad(...f, q, k);
    }
  };
  /** Turn-right arrow, its foot at x, z. */
  const arrow = (x, z, dx, dz) => {
    const at = (u, v) => [x + dx * u - dz * v, z + dz * u + dx * v],
      [m, b] = [at(1.2, 0), at(2.35, 0.3)];
    strip(...m, dx, dz, 2.5, 0.14);
    strip(...b, -dz, dx, 0.72, 0.16);
    const p = (u, v) => {
      const [i, j] = at(u, v);
      return [i, Y, j];
    };
    s.tri(p(2.35, 1.2), p(2.75, 0.62), p(1.95, 0.62), [0, 1, 0], [0, 0], [0, 0], [0, 0], col);
  };
  const blocked = [];
  for (const r of map.roads) if (r.j) r.p.forEach((p, i) => r.j[i] && blocked.push([p[0], p[1], 9]));
  for (const c of map.crossings) blocked.push([...c.p, 3.2]);
  const free = (x, z) => !blocked.some((b) => (b[0] - x) ** 2 + (b[1] - z) ** 2 < b[2] ** 2);
  for (const r of map.roads) {
    if (!r.nd || r.k === 'service' || r.minor) continue;
    const main = r.k.startsWith('secondary'),
      lanes = r.l ?? (r.o ? 1 : 2);
    if (lanes < 2 || (!main && r.n !== 'Paulinstraße')) continue;
    const offs = [];
    const lw = (r.w - (r.bike ?? 0.6)) / lanes,
      side = r.bike ? 0 : 0.3;
    for (let i = 1; i < lanes; i++)
      offs.push([-r.w / 2 + side + i * lw, r.bus?.[i - 1] || r.bus?.[i], r.bike && lanes > 2 && i === 1]);
    if (r.bike) offs.push([r.w / 2 - r.bike, 0, 1]);
    let run = 0;
    for (let i = 1; i < r.p.length; i++) {
      const a = r.p[i - 1],
        b = r.p[i],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.1) continue;
      const dx = (b[0] - a[0]) / L,
        dz = (b[1] - a[1]) / L;
      for (const [o, bus, solid] of offs) {
        const step = bus ? 2.4 : 9,
          len = bus ? 1.5 : solid ? 9.05 : 3;
        for (let d = step - (run % step); d < L; d += step) {
          const x = a[0] + dx * d - dz * o,
            z = a[1] + dz * d + dx * o;
          if (free(x, z)) strip(x, z, dx, dz, len, bus ? 0.22 : 0.13);
        }
      }
      run += L;
      if (!r.bike) continue;
      // rubber bumps keep the cars out of the cycle lane; arrows on the lanes towards the town
      for (let d = 1.5; d < L; d += 3)
        hump(a[0] + dx * d - dz * (r.w / 2 - r.bike), a[1] + dz * d + dx * (r.w / 2 - r.bike), dx, dz);
      if (r.tl && L > 40)
        for (const d of [16, 44])
          for (let k = 1; k < lanes; k++) {
            const o = -r.w / 2 + (k + 0.5) * lw;
            arrow(a[0] + dx * (L - d) - dz * o, a[1] + dz * (L - d) + dx * o, dx, dz);
          }
    }
  }
  for (const c of map.crossings) {
    const [dx, dz] = c.d,
      [x, z] = c.p;
    if (c.z) for (let o = -c.w / 2 + 0.5; o < c.w / 2 - 0.2; o += 1) strip(x - dz * o, z + dx * o, dx, dz, 3.4, 0.5);
    else
      for (const k of [-1.9, 1.9])
        for (let o = -c.w / 2 + 0.4; o < c.w / 2 - 0.1; o += 0.75)
          strip(x + dx * k - dz * o, z + dz * k + dx * o, -dz, dx, 0.5, 0.12);
  }
  for (const g of map.signals) {
    const [dx, dz] = g.d; // driving side: right half on two-way roads
    const w = g.o ? g.w - 0.5 : g.w / 2 - 0.3,
      o = g.o ? 0 : g.w / 4;
    strip(g.p[0] - dz * o - dx * 1.2, g.p[1] + dx * o - dz * 1.2, -dz, dx, w, 0.4);
  }
  const m = new THREE.Mesh(
    s.build(THREE),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.75,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
      side: THREE.DoubleSide,
    }),
  );
  m.receiveShadow = true;
  return m;
}

// ------------------------------------------------------------------ buildings
const PLASTER = [
  '#e9e0cb',
  '#e4d3ae',
  '#d9c08e',
  '#e8d9c4',
  '#d8b59a',
  '#cfa386',
  '#e6e3da',
  '#d5d6d2',
  '#c9cfc9',
  '#efe9dc',
  '#dcc7a4',
  '#c98f76',
  '#d9cdbb',
  '#b9c0c0',
  '#e7cfa9',
  '#c7b299',
];
const SLATE = ['#4a4d53', '#43464b', '#54565a', '#4d4a4a', '#3f4349'],
  TILE = ['#8a4a36', '#7b4434', '#96573f', '#6e4438'];
const lin = (c) => {
  const k = new THREE.Color(c);
  return [k.r, k.g, k.b];
};
const safe = (c) => {
  try {
    return /^#[0-9a-f]{6}$/i.test(c) || c in THREE.Color.NAMES ? lin(c) : null;
  } catch {
    return null;
  }
};

function simplify(p, tol = 0.12) {
  let q = p.filter((a, i) => {
    const b = p[(i + 1) % p.length];
    return Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.08;
  });
  for (let i = 0; i < q.length && q.length > 3;) {
    const a = q[(i + q.length - 1) % q.length],
      b = q[i],
      c = q[(i + 1) % q.length],
      L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    const d = Math.abs((c[0] - a[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (c[1] - a[1])) / L;
    if (d < tol) q.splice(i, 1);
    else i++;
  }
  return q;
}
/** Parallel inset; null when the result degenerates. */
function inset(p, d) {
  const n = p.length,
    q = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n],
      b = p[i],
      c = p[(i + 1) % n];
    let ux = b[0] - a[0],
      uz = b[1] - a[1],
      vx = c[0] - b[0],
      vz = c[1] - b[1];
    const ul = Math.hypot(ux, uz),
      vl = Math.hypot(vx, vz);
    ux /= ul;
    uz /= ul;
    vx /= vl;
    vz /= vl;
    const k = 1 + ux * vx + uz * vz;
    if (k < 0.12) return null;
    q.push([b[0] + ((-uz - vz) * d) / k, b[1] + ((ux + vx) * d) / k]);
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if ((p[j][0] - p[i][0]) * (q[j][0] - q[i][0]) + (p[j][1] - p[i][1]) * (q[j][1] - q[i][1]) <= 0) return null;
  }
  return area(q) * area(p) > 0 ? q : null;
}

const STATION_EAST = [606.3, 235.4];
export function buildCity(map, T) {
  const L = {
    old: new Soup(),
    plain: new Soup(),
    office: new Soup(),
    shop: new Soup(),
    ground: new Soup(),
    blank: new Soup(),
  };
  const roof = new Soup(),
    flatRoof = new Soup(),
    trim = new Soup(),
    colliders = [],
    foot = [];
  const streets = map.roads.filter((r) => (r.nd && r.k !== 'service') || r.k === 'ped');
  const nearStreet = (x, z) => {
    let m = 1e9;
    for (const r of streets)
      for (let i = 0; i < r.p.length; i++) {
        const d = (r.p[i][0] - x) ** 2 + (r.p[i][1] - z) ** 2;
        if (d < m) m = d;
      }
    return Math.sqrt(m);
  };
  // points every 6 m along the streets, hashed, to find the fronts people can see
  const G = new Set();
  for (const r of map.roads)
    for (let i = 1; i < r.p.length; i++) {
      const a = r.p[i - 1],
        b = r.p[i],
        n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6);
      for (let k = 0; k <= n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n,
          z = a[1] + ((b[1] - a[1]) * k) / n;
        for (let i2 = -1; i2 <= 1; i2++)
          for (let j = -1; j <= 1; j++) G.add(Math.floor(x / 14) + i2 + ':' + (Math.floor(z / 14) + j));
      }
    }
  const [mx0, mz0] = [-255, 270],
    seen = (x, z) =>
      G.has(Math.floor(x / 14) + ':' + Math.floor(z / 14)) || (x > mx0 && x < -155 && z > mz0 && z < 385),
    wins = [],
    awn = new Soup(),
    beams = new Soup();
  const all = [...Object.values(L), roof, flatRoof, trim, awn, beams],
    NONE = [
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
    ],
    CLOTH = ['#8e2b2b', '#24523f', '#d8cdb4', '#27405f', '#b5832c', '#5b2f45'];
  const oldTown = (x, z) => x < 120 && z > 20 && x > -1140;

  map.buildings.forEach((b, bi) => {
    const r = rng(bi * 131 + 7);
    let p = simplify(b.p);
    if (area(p) < 0) p.reverse();
    const A = Math.abs(area(p));
    if (A < 3 || p.length < 3) return;
    if (b.own) {
      p.forEach((a, i) => colliders.push([...a, ...p[(i + 1) % p.length]]));
      return;
    } // modelled by hand elsewhere
    const q = rng(bi * 977 + 5),
      hs = p.map((k) => height(...k)),
      gy = (hs.reduce((a, k) => a + k, 0) / hs.length) * 0.7 + Math.min(...hs) * 0.3,
      from = all.map((k) => k.p.length);
    b.gy = gy;
    const cx = p.reduce((s, k) => s + k[0], 0) / p.length,
      cz = p.reduce((s, k) => s + k[1], 0) / p.length,
      hit = (x, z) => inside(p, x, z),
      red = hit(-187.6, 285.5) || b.n === 'Rotes Haus',
      steipe = b.n === 'Steipe',
      brick = hit(...STATION_EAST), // the red office block left of the station
      timber = Math.hypot(cx + 183, cz - 272) < 14 && A < 260;
    const church = ['church', 'cathedral', 'chapel'].includes(b.k),
      small = ['garage', 'garages', 'shed', 'carport', 'roof', 'kiosk'].includes(b.k) || A < 28;
    const lv =
      b.lv ??
      (Math.hypot(cx + 45, cz + 5) < 45 && A > 500
        ? 2
        : small
          ? 1
          : church
            ? 4
            : A < 70
              ? 2
              : A > 1400
                ? 3
                : 3 + (r() < 0.4));
    const fh = church ? 4.4 : 3.05 + r() * 0.35,
      gh = small ? 2.7 : b.s ? 4.1 : 3.5;
    const y0 = b.mn ? gh + (b.mn - 1) * fh : 0;
    let H = Math.max(gh, gh + (lv - 1) * fh);
    if (b.ht && b.ht > 3 && !b.lv) H = Math.max(3, b.ht - (b.rs && b.rs !== 'flat' ? 3.5 : 0));
    const monastic = Math.hypot(cx + 45, cz + 5) < 45 && A > 500; // Simeonstift, built against the gate
    const shape = monastic ? 'hipped' : (b.rs ?? (small || A > 750 || p.length > 12 ? 'flat' : 'gabled'));
    const style = monastic
      ? 'old'
      : church || small
        ? 'blank'
        : A > 1200 || ['office', 'commercial', 'school', 'hospital', 'parking'].includes(b.k)
          ? r() < 0.65
            ? 'office'
            : 'plain'
          : shape === 'flat'
            ? 'plain'
            : shape === 'mansard' || oldTown(cx, cz) || r() < 0.55
              ? 'old'
              : 'plain';
    let col = safe(b.c) ?? lin(church ? '#c2a58a' : pick(r, PLASTER));
    const j = 0.86 + r() * 0.16;
    col = col.map((v) => v * j);
    if (brick) col = lin('#b8614a');
    if (red) col = lin('#8e2f28');
    if (steipe) col = lin('#ece7da');
    const rc = safe(b.rc) ?? lin(r() < 0.72 ? pick(r, SLATE) : pick(r, TILE));
    const seed = Math.floor(r() * 64),
      floors = Math.max(0, Math.round((H - gh) / fh));
    const rings = [
      p,
      ...(b.h ?? []).map((h) => {
        h = simplify(h);
        return area(h) > 0 ? h.reverse() : h;
      }),
    ];

    b.top = H;
    const shut =
        style === 'old' && q() < 0.42 ? lin(pick(q, ['#4b6a55', '#7a3b30', '#5a6f80', '#8a7a5c', '#e2ddd0'])) : null,
      blooms = style === 'old' && q() < 0.5,
      frame = lin(style === 'old' ? pick(q, ['#c98f76', '#b9927a', '#d8cbb4', '#a9836c', '#cfc6b4']) : '#d9d8d2'),
      stripe = lin(pick(q, CLOTH));
    rings.forEach((ring, ri) =>
      ring.forEach((a, i) => {
        const c = ring[(i + 1) % ring.length],
          len = Math.hypot(c[0] - a[0], c[1] - a[1]);
        if (len < 0.05) return;
        const n = [(c[1] - a[1]) / len, 0, -(c[0] - a[0]) / len];
        if (y0 < 2) colliders.push([a[0], a[1], c[0], c[1]]);
        if (y0 === 0) {
          const k = col.map((v) => v * 0.55);
          trim.quad([c[0], -4, c[1]], [a[0], -4, a[1]], [a[0], 0.02, a[1]], [c[0], 0.02, c[1]], NONE, k, [0, 0], n);
        } // plinth down to sloping ground
        const bays = Math.round(len / (style === 'office' ? 3.3 : 2.75)),
          has = bays > 0 && len > 1.7,
          off = Math.floor(r() * 4) / 4,
          voff = Math.floor(r() * 4) / 4;
        const wall = (soup, y1, y2, u1, v1, v2, lit) =>
          soup.quad(
            [c[0], y1, c[1]],
            [a[0], y1, a[1]],
            [a[0], y2, a[1]],
            [c[0], y2, c[1]],
            [
              [off, v1],
              [off + u1, v1],
              [off + u1, v2],
              [off, v2],
            ],
            col,
            [seed + i, lit],
            n,
          );
        if (style === 'blank' || !has) {
          wall(L.blank, y0, H, len / 10, 0, (H - y0) / 10, 0);
          return;
        }
        const front =
          ri === 0 && len > 3.5 && b.s && nearStreet((a[0] + c[0]) / 2 + n[0] * 3, (a[1] + c[1]) / 2 + n[2] * 3) < 16;
        if (y0 === 0) {
          const g = front ? L.shop : L.ground,
            gb = front ? Math.max(1, Math.round(len / 3.6)) : bays;
          wall(g, 0, gh, gb / 4, voff, voff + 0.25, front ? 0.85 : 0.35);
        }
        if (floors) {
          const f0 = Math.max(gh, y0),
            nf = Math.max(1, Math.round((H - f0) / fh));
          wall(L[style], f0, H, bays / 4, voff, voff + nf / 4, 0.42);
        }
        const eye = ri === 0 && !b.far && seen((a[0] + c[0]) / 2 + n[0] * 4, (a[1] + c[1]) / 2 + n[2] * 4);
        if (eye && (style === 'old' || style === 'plain')) {
          // window surrounds, sills, shutters and flower boxes
          const at = (d) => [c[0] + ((a[0] - c[0]) * d) / len, c[1] + ((a[1] - c[1]) * d) / len],
            bw = len / bays,
            f0 = Math.max(gh, y0),
            nf = floors ? Math.max(1, Math.round((H - f0) / fh)) : 0,
            sh = floors ? (H - f0) / nf : 0,
            S = style === 'old' ? [104 / 256, 160 / 256, 46 / 256] : [128 / 256, 132 / 256, 62 / 256];
          for (let k = 0; k < bays; k++) {
            const [x, z] = at((k + 0.5) * bw),
              o = { x, z, nx: n[0], nz: n[2], w: bw * S[0] };
            for (let f = 0; f < nf; f++) {
              const w = { ...o, y: gy + f0 + (f + S[2]) * sh, h: sh * S[1], kind: style, c: frame };
              wins.push(w);
              if (shut && bw > 2.3) wins.push({ ...w, kind: 'shutter', c: shut });
              if (blooms && f < 2 && q() < 0.6) wins.push({ ...w, kind: 'flowers', c: [1, 1, 1] });
            }
            if (y0 === 0 && !front && (off * 4 + k) % 4 !== 2)
              wins.push({ ...o, y: gy + (72 / 256) * gh, w: (bw * 104) / 256, h: gh / 2, kind: 'plain', c: frame });
          }
        }
        if (eye && front && len > 4 && q() < 0.62) {
          // cloth awnings over the shop windows
          const m = Math.max(1, Math.round(len / 3.6)),
            t = [(a[0] - c[0]) / len, (a[1] - c[1]) / len],
            P = (d, y, o) => [c[0] + t[0] * d + n[0] * o, y, c[1] + t[1] * d + n[2] * o],
            D = 1.15 + q() * 0.4,
            white = [0.78, 0.76, 0.7];
          for (let k = 0; k < m; k++) {
            if (q() < 0.25) continue;
            const d0 = (k * len) / m + 0.25,
              d1 = ((k + 1) * len) / m - 0.25,
              N = Math.round((d1 - d0) / 0.4);
            for (let i2 = 0; i2 < N; i2++) {
              const u = d0 + ((d1 - d0) * i2) / N,
                v = d0 + ((d1 - d0) * (i2 + 1)) / N,
                k2 = i2 % 2 ? stripe : white;
              awn.quad(P(u, 2.6, D), P(v, 2.6, D), P(v, 3.12, 0.05), P(u, 3.12, 0.05), NONE, k2);
              awn.quad(
                P(u, 2.38, D),
                P(v, 2.38, D),
                P(v, 2.6, D),
                P(u, 2.6, D),
                NONE,
                k2.map((w) => w * 0.9),
                [0, 0],
                n,
              );
            }
          }
        }
        if (timber && floors && len > 3) {
          // half-timbered Renaissance fronts
          const t = [(a[0] - c[0]) / len, (a[1] - c[1]) / len],
            W2 = (d0, y0b, d1, y1b, w) => {
              const l = Math.hypot(d1 - d0, y1b - y0b),
                ex = (-(y1b - y0b) / l) * w,
                ey = ((d1 - d0) / l) * w,
                P = (d, y) => [c[0] + t[0] * d + n[0] * 0.07, y, c[1] + t[1] * d + n[2] * 0.07];
              beams.quad(
                P(d0 - ex, y0b - ey),
                P(d1 - ex, y1b - ey),
                P(d1 + ex, y1b + ey),
                P(d0 + ex, y0b + ey),
                NONE,
                [0.09, 0.035, 0.02],
                [0, 0],
                n,
              );
            },
            bw = len / bays;
          for (let f = 0; f <= floors; f++) W2(0, gh + f * fh, len, gh + f * fh, 0.13);
          for (let k = 0; k <= bays; k++) W2(k * bw, gh, k * bw, H, 0.1);
          for (let f = 0; f < floors; f++)
            for (let k = 0; k < bays; k++) {
              W2(k * bw, gh + f * fh, (k + 0.28) * bw, gh + (f + 0.95) * fh, 0.06);
              W2((k + 1) * bw, gh + f * fh, (k + 0.72) * bw, gh + (f + 0.95) * fh, 0.06);
            }
        }
        if (ri === 0 && len > 1 && !b.far) {
          // string course + eaves give the walls real relief
          const band = (y, h, d, k) => {
            const e = Math.min(0.12, d),
              dx = ((c[0] - a[0]) / len) * e,
              dz = ((c[1] - a[1]) / len) * e;
            const a0 = [a[0] - dx, a[1] - dz],
              c0 = [c[0] + dx, c[1] + dz],
              a1 = [a0[0] + n[0] * d, a0[1] + n[2] * d],
              c1 = [c0[0] + n[0] * d, c0[1] + n[2] * d],
              t = [
                [0, 0],
                [0, 0],
                [0, 0],
                [0, 0],
              ];
            trim.quad(
              [c1[0], y, c1[1]],
              [a1[0], y, a1[1]],
              [a1[0], y + h, a1[1]],
              [c1[0], y + h, c1[1]],
              t,
              k,
              [0, 0],
              n,
            );
            trim.quad(
              [c1[0], y + h, c1[1]],
              [a1[0], y + h, a1[1]],
              [a0[0], y + h, a0[1]],
              [c0[0], y + h, c0[1]],
              t,
              k,
              [0, 0],
              [0, 1, 0],
            );
            trim.quad(
              [c0[0], y, c0[1]],
              [a0[0], y, a0[1]],
              [a1[0], y, a1[1]],
              [c1[0], y, c1[1]],
              t,
              k,
              [0, 0],
              [0, -1, 0],
            );
          };
          if (!small && floors && y0 === 0)
            band(
              gh - 0.12,
              0.2,
              0.1,
              col.map((v) => v * 0.85),
            );
          band(
            H - 0.16,
            0.24,
            shape === 'flat' ? 0.12 : 0.34,
            shape === 'flat' ? [0.4, 0.4, 0.39] : col.map((v) => v * 0.8),
          );
        }
      }),
    );
    foot.push({ p, H });

    // ---- roofs
    const tris = (poly, holes, y, soup, c) => {
      const v = [poly, ...holes].map((q) => q.map((k) => new THREE.Vector2(k[0], k[1]))),
        all = v.flat();
      for (const t of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) {
        let [d, e, f] = t.map((k) => all[k]);
        if ((e.x - d.x) * (f.y - d.y) - (e.y - d.y) * (f.x - d.x) > 0) [e, f] = [f, e];
        soup.tri(
          [d.x, y, d.y],
          [e.x, y, e.y],
          [f.x, y, f.y],
          [0, 1, 0],
          [d.x / 5, d.y / 5],
          [e.x / 5, e.y / 5],
          [f.x / 5, f.y / 5],
          c,
        );
      }
    };
    if (y0) tris(p, [], y0, trim, [0.3, 0.28, 0.26]); // the ceiling above the street
    const slope = (a, c, c2, a2) => {
      // eave a->c, upper a2->c2
      const n = normal([c[0], c[2], c[1]], [a[0], a[2], a[1]], [a2[0], a2[2], a2[1]]),
        l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      const uv = (q) => {
        const dx = q[0] - a[0],
          dz = q[1] - a[1],
          u = (dx * (c[0] - a[0]) + dz * (c[1] - a[1])) / l,
          w = (dx * (c[1] - a[1]) - dz * (c[0] - a[0])) / l;
        return [u / 5, Math.hypot(w, q[2] - a[2]) / 5];
      };
      const P = (q) => [q[0], q[2], q[1]];
      roof.quad(P(c), P(a), P(a2), P(c2), [uv(c), uv(a), uv(a2), uv(c2)], rc, [0, 0], n);
    };
    const up = (q, y) => [q[0], q[1], y];
    const dormers = (a, c, run, rise) => {
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (len < 5 || church || b.far || rise < 2 || r() < 0.35) return;
      const dx = (c[0] - a[0]) / len,
        dz = (c[1] - a[1]) / len,
        nx = dz,
        nz = -dx,
        k = Math.floor((len - 1.5) / 3);
      for (let i = 0; i < k; i++) {
        const d = (len * (i + 0.5)) / k,
          w = 0.62,
          h0 = 0.55,
          h1 = Math.min(rise - 0.1, 2.05),
          ins = (h0 / rise) * run,
          back = (h1 / rise) * run;
        const q = (s, inn, y) => [a[0] + dx * (d + s) - nx * inn, H + y, a[1] + dz * (d + s) - nz * inn],
          n = [nx, 0, nz];
        const f = [q(w, ins, h0), q(-w, ins, h0), q(-w, ins, h1), q(w, ins, h1)],
          u = Math.floor(r() * 4) / 4;
        L.old.quad(
          ...f,
          [
            [u + 0.04, 0.03],
            [u + 0.21, 0.03],
            [u + 0.21, 0.22],
            [u + 0.04, 0.22],
          ],
          [0.7, 0.68, 0.64],
          [seed + i, 0.4],
          n,
        );
        L.blank.tri(q(-w, ins, h0), q(-w, back, h1), q(-w, ins, h1), [-dx, 0, -dz], [0, 0], [0.1, 0.1], [0, 0.1], rc);
        L.blank.tri(q(w, ins, h0), q(w, ins, h1), q(w, back, h1), [dx, 0, dz], [0, 0], [0, 0.1], [0.1, 0.1], rc);
        trim.quad(
          q(w + 0.12, ins - 0.15, h1),
          q(-w - 0.12, ins - 0.15, h1),
          q(-w - 0.12, back + 0.3, h1 + 0.14),
          q(w + 0.12, back + 0.3, h1 + 0.14),
          [
            [0, 0],
            [0, 0],
            [0, 0],
            [0, 0],
          ],
          rc.map((v) => v * 0.8),
          [0, 0],
        );
      }
    };
    const chimney = (x, z, y) => {
      const w = 0.35,
        d = 0.3,
        k = lin('#7a5140');
      const t = [
          [0, 0],
          [0.05, 0],
          [0.05, 0.1],
          [0, 0.1],
        ],
        q = [
          [x - w, z - d],
          [x + w, z - d],
          [x + w, z + d],
          [x - w, z + d],
        ];
      q.forEach((a, i) => {
        const c = q[(i + 1) % 4];
        L.blank.quad([c[0], y - 1.5, c[1]], [a[0], y - 1.5, a[1]], [a[0], y + 0.9, a[1]], [c[0], y + 0.9, c[1]], t, k);
      });
      tris(q, [], y + 0.9, flatRoof, [0.1, 0.1, 0.1]);
    };
    const holes = rings.slice(1),
      pitched = shape !== 'flat' && !small;
    if (pitched && !holes.length && p.length === 4 && shape !== 'pyramidal') {
      const el = (i) => Math.hypot(p[(i + 1) % 4][0] - p[i][0], p[(i + 1) % 4][1] - p[i][1]);
      let s = el(0) + el(2) >= el(1) + el(3) ? 0 : 1;
      if (b.ac) s = 1 - s;
      const [a, c, d, e] = [0, 1, 2, 3].map((i) => p[(s + i) % 4]); // eaves a-c and d-e
      const span = (Math.hypot(e[0] - a[0], e[1] - a[1]) + Math.hypot(d[0] - c[0], d[1] - c[1])) / 2,
        mid = (q, w, t = 0.5) => [q[0] + (w[0] - q[0]) * t, q[1] + (w[1] - q[1]) * t];
      const steep = church ? 1.15 : shape === 'mansard' || shape === 'gambrel' ? 0.62 : 0.8 + r() * 0.2;
      let R = clamp((span / 2) * steep, 1.5, church ? 14 : 7.5);
      let r1 = mid(a, e),
        r2_ = mid(c, d);
      const hip = ['hipped', 'half-hipped'].includes(shape);
      if (shape === 'mansard' || shape === 'gambrel') {
        const t = clamp(1.3 / span, 0.05, 0.2),
          h = 2.7,
          [a1, e1, c1, d1] = [mid(a, e, t), mid(e, a, t), mid(c, d, t), mid(d, c, t)];
        R = h + Math.max(0.8, (span / 2 - 1.3) * 0.38);
        slope(up(a, H), up(c, H), up(c1, H + h), up(a1, H + h));
        slope(up(d, H), up(e, H), up(e1, H + h), up(d1, H + h));
        slope(up(a1, H + h), up(c1, H + h), up(r2_, H + R), up(r1, H + R));
        slope(up(d1, H + h), up(e1, H + h), up(r1, H + R), up(r2_, H + R));
        dormers(a, c, t * span, h);
        dormers(d, e, t * span, h);
        for (const [q, q1, m, w1, w] of [
          [c, c1, r2_, d1, d],
          [e, e1, r1, a1, a],
        ]) {
          const n = normal([w[0], 0, w[1]], [q[0], 0, q[1]], [q[0], 1, q[1]]),
            V = (k, y) => [k[0], y, k[1]],
            uv = [
              [0, 0],
              [0.5, 0],
              [0.5, 0.2],
              [0, 0.2],
            ];
          L.blank.quad(V(w, H), V(q, H), V(q1, H + h), V(w1, H + h), uv, col, [0, 0], n);
          L.blank.tri(V(w1, H + h), V(q1, H + h), V(m, H + R), n, uv[0], uv[1], uv[2], col);
        }
      } else {
        if (hip) {
          const l = Math.hypot(r2_[0] - r1[0], r2_[1] - r1[1]),
            t = Math.min(0.45, (shape === 'hipped' ? span / 2 : span / 5) / l),
            m = [...r1];
          r1 = mid(r1, r2_, t);
          r2_ = mid(r2_, m, t);
        }
        slope(up(a, H), up(c, H), up(r2_, H + R), up(r1, H + R));
        slope(up(d, H), up(e, H), up(r1, H + R), up(r2_, H + R));
        dormers(a, c, span / 2, R);
        dormers(d, e, span / 2, R);
        for (const [q0, w, m] of [
          [c, d, r2_],
          [e, a, r1],
        ]) {
          if (hip) slope(up(q0, H), up(w, H), up(m, H + R), up(m, H + R));
          else if (oldTown(cx, cz) && !church && span > 5 && q() < 0.3 && seen(...mid(q0, w))) {
            // stepped gable, rising above the roof
            const V = (t, y, o) => {
                const m2 = mid(w, q0, t);
                return [m2[0] + nn[0] * o, y, m2[1] + nn[2] * o];
              },
              nn = normal([w[0], 0, w[1]], [q0[0], 0, q0[1]], [q0[0], 1, q0[1]]),
              N = 5;
            for (let k = 0; k < N; k++) {
              const t0 = k / (2 * N + 1),
                t1 = 1 - t0,
                y1 = H + (R * k) / N,
                y2 = H + (R * (k + 1)) / N + 0.55,
                y3 = k ? y1 + 0.55 : H;
              L.blank.quad(
                V(t0, y3, 0.05),
                V(t1, y3, 0.05),
                V(t1, y2, 0.05),
                V(t0, y2, 0.05),
                [
                  [0, 0],
                  [0.5, 0],
                  [0.5, 0.1],
                  [0, 0.1],
                ],
                col,
                [0, 0],
                nn,
              );
              L.blank.quad(
                V(t1, y3, -0.35),
                V(t0, y3, -0.35),
                V(t0, y2, -0.35),
                V(t1, y2, -0.35),
                [
                  [0, 0],
                  [0.5, 0],
                  [0.5, 0.1],
                  [0, 0.1],
                ],
                col,
                [0, 0],
                nn.map((v) => -v),
              );
              for (const [e, s2] of [
                [t0, -1],
                [t1, 1],
              ])
                trim.quad(V(e, y3, 0.05), V(e, y3, -0.35), V(e, y2, -0.35), V(e, y2, 0.05), NONE, col, [0, 0]);
              trim.quad(
                V(t0, y2, 0.12),
                V(t1, y2, 0.12),
                V(t1, y2, -0.4),
                V(t0, y2, -0.4),
                NONE,
                col.map((v) => v * 0.7),
                [0, 0],
                [0, 1, 0],
              );
            }
          } else {
            const V = (k, y) => [k[0], y, k[1]];
            L.blank.tri(
              V(w, H),
              V(q0, H),
              V(m, H + R),
              normal([w[0], 0, w[1]], [q0[0], 0, q0[1]], [q0[0], 1, q0[1]]),
              [0, 0],
              [span / 10, 0],
              [span / 20, R / 10],
              col,
            );
          }
        }
      }
      if (!church && r() < 0.8) {
        const m = mid(r1, r2_, 0.25 + r() * 0.5);
        chimney(m[0], m[1], H + R);
      }
    } else {
      let done = false;
      if (pitched)
        for (const [d, h] of shape === 'mansard'
          ? [
              [1.3, 2.8],
              [0.8, 1.8],
            ]
          : [
              [4, 3.4],
              [2.6, 2.4],
              [1.5, 1.7],
            ]) {
          const q = inset(p, d),
            qh = holes.map((k) => inset(k, d));
          if (!q || area(q) < 4 || qh.includes(null)) continue;
          holes.forEach((k, hi) =>
            k.forEach((a, i) => {
              const j2 = (i + 1) % k.length;
              slope(up(a, H), up(k[j2], H), up(qh[hi][j2], H + h), up(qh[hi][i], H + h));
            }),
          );
          p.forEach((a, i) => {
            const k = (i + 1) % p.length;
            slope(up(a, H), up(p[k], H), up(q[k], H + h), up(q[i], H + h));
            dormers(a, p[k], d, h);
          });
          tris(
            q,
            qh,
            H + h,
            flatRoof,
            rc.map((v) => v * 0.9),
          );
          done = true;
          break;
        }
      if (!done) {
        tris(p, holes, H, flatRoof, [0.33, 0.32, 0.31]);
        if (A > 200)
          for (let k = 0; k < Math.min(6, A / 200); k++) {
            const x = cx + (r() - 0.5) * 14,
              z = cz + (r() - 0.5) * 14;
            if (inside(p, x, z)) chimney(x, z, H + 0.4);
          }
      }
    }
    all.forEach((k, i) => {
      for (let v = from[i] + 1; v < k.p.length; v += 3) k.p[v] += gy;
    });
  });

  const g = new THREE.Group();
  // split into tiles so the view and shadow cameras only draw what they can see
  const add = (soup, mat) => {
    const cells = new Map();
    for (let i = 0; i < soup.p.length; i += 9) {
      const k = Math.floor(soup.p[i] / 170) * 100 + Math.floor(soup.p[i + 2] / 170);
      let c = cells.get(k);
      if (!c) cells.set(k, (c = new Soup()));
      const v = i / 3;
      for (let j = 0; j < 9; j++) {
        c.p.push(soup.p[i + j]);
        c.n.push(soup.n[i + j]);
        c.c.push(soup.c[i + j]);
      }
      for (let j = 0; j < 6; j++) {
        c.t.push(soup.t[v * 2 + j]);
        c.e.push(soup.e[v * 2 + j]);
      }
    }
    for (const c of cells.values()) {
      const m = new THREE.Mesh(c.build(THREE), mat);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
  };
  for (const k in L) add(L[k], facadeMat(T.facades[k]));
  add(
    roof,
    snowCap(
      new THREE.MeshStandardMaterial({ ...T.roof, vertexColors: true, roughness: 0.72, side: THREE.DoubleSide }),
      uniforms.uSnow,
    ),
  );
  add(
    flatRoof,
    snowCap(
      new THREE.MeshStandardMaterial({ map: T.yard.map, vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }),
      uniforms.uSnow,
    ),
  );
  add(trim, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
  add(awn, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }));
  add(beams, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
  rigid(g);
  return { group: g, colliders, foot, wins };
}
