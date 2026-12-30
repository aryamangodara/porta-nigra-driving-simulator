// Trees, lamps, traffic lights, parked cars, surrounding hills.
import * as THREE from 'three';
import { bends, lanesReach, offRoad, parkedAt } from './kerbside.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, inside, pick } from './util.js';
import { carGeometry, SHELLS, MATS, COLORS, SPECS, placed } from './cars.js';
import { rigid } from './terrain.js';
import { Q } from './quality.js';
import { KERB, uniforms } from './city.js';
import { stationWorld } from './station.js';
import { SQUARE_TREES } from './station-square.js';
import { DECKS, KRAHNEN, onCampus, PIERS, SHRINE, ZOLLKRAN, balconyEdge, deckFrame } from './places.js';
import { LOW } from './quality.js';
import { MIRROR } from './river.js';

const lineDist = (x, z, a, b) => {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
};
export function treeGeometry(seed) {
  const r = rng(seed),
    wood = [],
    V = THREE.Vector3,
    up = new V(0, 1, 0);
  const limb = (a, b, r0, r1, n = 10) => {
    const d = b.clone().sub(a),
      l = d.length();
    wood.push(
      new THREE.CylinderGeometry(r1, r0, l, n, 1, true)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize()))
        .translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2),
    );
  };
  const top = new V(0.15, 4, 0.1);
  limb(new V(0, -0.1, 0), top, 0.3, 0.21, 18);
  const pos = [],
    nor = [],
    uv = [],
    c0 = new V(0, 7.6, 0);
  const card = (c, size) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6.3, r() * 6.3, r() * 6.3)),
      P = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([x, y]) => new V(x * size, y * size, 0).applyQuaternion(q).add(c));
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const p = P[k],
        n = p
          .clone()
          .sub(c0)
          .multiply(new V(1, 0.9, 1))
          .normalize()
          .add(new V(0, 0.35, 0))
          .normalize();
      pos.push(p.x, p.y, p.z);
      nor.push(n.x, n.y, n.z);
      uv.push(k === 1 || k === 2 ? 1 : 0, k > 1 ? 1 : 0);
    }
  };
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28 + r(),
      el = 0.35 + r() * 0.8,
      l = 3 + r() * 1.7,
      b = new V(Math.cos(a) * Math.cos(el) * l, top.y + Math.sin(el) * l + 0.6, Math.sin(a) * Math.cos(el) * l);
    limb(top.clone().add(new V(0, -r() * 0.8, 0)), b, 0.13, 0.04, 8);
    for (let k = 0; k < 16; k++)
      card(b.clone().add(new V((r() - 0.5) * 3, (r() - 0.35) * 2.6, (r() - 0.5) * 3)), 0.85 + r() * 0.5);
  }
  for (let k = 0; k < 44; k++) card(new V((r() - 0.5) * 4, 8.6 + r() * 2.4, (r() - 0.5) * 4), 0.9 + r() * 0.5);
  const leaf = new THREE.BufferGeometry();
  for (const [k, a, n] of [
    ['position', pos, 3],
    ['normal', nor, 3],
    ['uv', uv, 2],
  ])
    leaf.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  return { wood: mergeGeometries(wood), leaf };
}

/** Rows of planes on the town side of the Mosel, bushes and a loose wood on the other. */
function bankTrees(river, surf, r, add) {
  const bridge = deckFrame(DECKS.roman),
    ok = (x, z) => {
      const [s, t] = bridge.from(x, z);
      if (s > -30 && s < bridge.len + 25 && Math.abs(t) < 34) return false; // the view of the bridge stays open
      return [
        [0, 0],
        [1.6, 0],
        [-1.6, 0],
        [0, 1.6],
        [0, -1.6],
      ].every(([i, j]) => surf(x + i, z + j) === 4);
    },
    // the place d metres from the water, seen from the middle of the river towards side k
    shore = (z, d, k) => {
      let x = -1262 + (z < 560 ? (560 - z) * 0.18 : 0);
      for (let i = 0; i < 160 && river.dist(x, z) > -d; i++) x += k * 2;
      return x;
    };
  for (let z = 210; z < 1100; z += 11.5)
    for (const d of [15, 33]) {
      const x = shore(z, d, 1);
      if (r() < 0.9 && ok(x, z)) add(x, z, 0.85 + r() * 0.25);
    }
  for (let z = 210; z < 1100; z += 7)
    for (const d of [5, 13, 22, 32]) {
      const x = shore(z + r() * 5, d + r() * 5, -1);
      if (r() < 0.72 && ok(x, z)) add(x, z, (d < 9 ? 0.42 : 0.7) + r() * 0.4);
    }
}

export function buildProps(scene, map, T, surf, taxis, cards, river) {
  const r = rng(99),
    colliders = [],
    poles = [],
    dummy = new THREE.Object3D(),
    M = (x, y, z, ry = 0, s = 1) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      return dummy.matrix;
    };
  const inst = (geo, mat, list, cast = true) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    m.count = list.length;
    list.forEach((q, i) => m.setMatrixAt(i, M(...q)));
    m.castShadow = cast;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    scene.add(m);
    return m;
  };

  // instance lists rebuilt around the camera, nearest-first cost stays bounded
  const culled = [],
    /** car: the kind of car, if these are cars; they stand stiffly on their wheels */
    far = (geos, mat, list, R, car) => {
      const place = (q) => (car ? placed(car, q[0], q[2], -q[3], q[1]) : M(...q)).clone(),
        all = list.map((q) => ({ x: q[0], z: q[2], m: place(q), c: q[5] }));
      culled.push({
        all,
        R: R * R,
        on: geos.map((g, i) => {
          const k = new THREE.InstancedMesh(g, mat[i], Math.max(1, list.length));
          k.castShadow = k.receiveShadow = true;
          k.frustumCulled = false;
          if (car) rigid(k).userData.stands = true;
          if (all[0]?.c) k.setColorAt(0, all[0].c);
          scene.add(k);
          return k;
        }),
      });
    };
  const cull = (x, z) => {
    for (const { all, R, on } of culled) {
      let n = 0;
      for (const a of all) {
        if ((a.x - x) ** 2 + (a.z - z) ** 2 > R) continue;
        for (const k of on) {
          k.setMatrixAt(n, a.m);
          if (a.c && k.instanceColor) k.setColorAt(n, a.c);
        }
        n++;
      }
      for (const k of on) {
        k.count = n;
        k.instanceMatrix.needsUpdate = true;
        if (k.instanceColor) k.instanceColor.needsUpdate = true;
      }
    }
  };

  // the station and its clock stay in view from Bahnhofstraße
  const [S0, S1] = [stationWorld(0, 0), stationWorld(1, 0)],
    clear = (x, z) => {
      const a = (x - S0[0]) * (S1[0] - S0[0]) + (z - S0[1]) * (S1[1] - S0[1]),
        b = -(x - S0[0]) * (S1[1] - S0[1]) + (z - S0[1]) * (S1[0] - S0[0]);
      return a > 3 && a < 26.5 && b > -62 && b < 0;
    };
  // so do the two old cranes from the river path
  const open = (x, z) => [ZOLLKRAN, KRAHNEN].some((c) => Math.hypot(x - c[0], z - c[1]) < 15);
  // ---- trees: surveyed ones from OSM + avenue planting inside the green belt
  const trees = map.trees
    .filter((p) => surf(...p) !== 1 && surf(...p) !== 5 && !clear(...p) && !open(...p))
    .map((p) => [p[0], p[1], 0.75 + r() * 0.3]);
  for (const [a, b, s, red] of SQUARE_TREES) trees.push([...stationWorld(a, b), s, red]);
  const near = (x, z, d) => trees.some((t) => (t[0] - x) ** 2 + (t[1] - z) ** 2 < d * d);
  for (const [ring] of map.ground.grass) {
    const P = [];
    for (let i = 0; i < ring.length; i += 2) P.push([ring[i], ring[i + 1]]);
    const xs = P.map((p) => p[0]),
      zs = P.map((p) => p[1]);
    for (let x = Math.min(...xs); x < Math.max(...xs); x += 8.5)
      for (let z = Math.min(...zs); z < Math.max(...zs); z += 8.5) {
        const a = x + r() * 5,
          b = z + r() * 5;
        if (
          inside(P, a, b) &&
          [
            [2, 0],
            [-2, 0],
            [0, 2],
            [0, -2],
          ].every(([i, j]) => surf(a + i, b + j) === 4) &&
          Math.hypot(a, b) > 34 &&
          !clear(a, b) &&
          !open(a, b) &&
          !near(a, b, 7)
        )
          trees.push([a, b, 0.85 + r() * 0.5]);
      }
  }
  bankTrees(river, surf, r, (x, z, s) => !near(x, z, 6) && !open(x, z) && trees.push([x, z, s]));
  const leafMat = new THREE.MeshStandardMaterial({
    map: T.leaf,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.85,
  });
  leafMat.onBeforeCompile = (s) => {
    // keep the crown-shaped normals on back faces and add cheap translucency
    s.fragmentShader = s.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(.10,.12,.03) * (1. - uNight);',
      );
    s.uniforms.uNight = uniforms.uNight;
    s.uniforms.uSnow = uniforms.uSnow;
    s.fragmentShader =
      'uniform float uNight, uSnow;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.7, .74, .8), uSnow * .6);',
      );
  };
  const GREEN = new THREE.Color(1, 1, 1),
    BEECH = new THREE.Color(1.15, 0.24, 0.42); // copper beech
  const barkMat = new THREE.MeshStandardMaterial({ ...T.bark, roughness: 1 });
  for (let v = 0; v < 3; v++) {
    const g = treeGeometry(5 + v * 9),
      l = trees
        .filter((_, i) => i % 3 === v)
        .map((t) => [t[0], KERB, t[1], (t[0] * 7) % 6, t[2], t[3] ? BEECH : GREEN]);
    far([g.wood, g.leaf], [barkMat, leafMat], l, Q.trees);
  }
  for (const t of trees) poles.push([t[0], t[1], 0.3 * t[2]]);
  // beyond the reach of the models stand pictures of them
  const picture = cards.mat.clone();
  picture.onBeforeCompile = (s) => {
    cards.mat.onBeforeCompile(s);
    s.vertexShader = s.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\ntransformed *= step(${(Q.trees - 4).toFixed(1)}, distance(instanceMatrix[3].xz, cameraPosition.xz));`,
    );
  };
  picture.customProgramCacheKey = () => 'far trees';
  const pictures = inst(
    cards.geo,
    picture,
    trees.map((t) => [t[0], KERB, t[1], (t[0] * 7) % 6, t[2]]),
    false,
  );
  trees.forEach((t, i) => pictures.setColorAt(i, t[3] ? BEECH : GREEN));
  pictures.userData.reach = Q.trees * 4;
  // in the river every tree is a picture, near or far
  const plain = cards.mat.clone();
  plain.onBeforeCompile = cards.mat.onBeforeCompile;
  plain.customProgramCacheKey = () => 'mirrored trees';
  const wet = trees.filter((t) => river.dist(t[0], t[1]) > -110),
    inWater = inst(
      cards.geo,
      plain,
      wet.map((t) => [t[0], KERB, t[1], (t[0] * 7) % 6, t[2]]),
      false,
    );
  wet.forEach((t, i) => inWater.setColorAt(i, t[3] ? BEECH : GREEN));
  inWater.layers.set(MIRROR);
  inWater.userData.whole = true;
  inWater.userData.reach = Infinity;

  // ---- street lamps
  const lamps = [],
    necks = [],
    roman = deckFrame(DECKS.roman),
    roads = map.roads.filter((q) => q.nd && q.k !== 'service' && !q.bike); // the Römerbrücke has its own
  for (const q of [
    ...roads,
    ...map.roads.filter((k) => k.k === 'ped' && !onCampus(...k.p[0])).map((k) => ({ ...k, w: 7 })),
  ]) {
    let run = 12,
      side = 1;
    for (let i = 1; i < q.p.length; i++) {
      const [a, b] = [q.p[i - 1], q.p[i]],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]),
        dx = (b[0] - a[0]) / L,
        dz = (b[1] - a[1]) / L;
      for (; run < L; run += 27) {
        for (const o of [side, -side]) {
          const w = q.w / 2 + 0.7,
            x = a[0] + dx * run - dz * w * o,
            z = a[1] + dz * run + dx * w * o,
            s = surf(x, z);
          if (
            s !== 1 &&
            s !== 5 &&
            s &&
            Math.hypot(x, z) > 27 &&
            !lamps.some((l) => Math.hypot(l[0] - x, l[2] - z) < 15)
          ) {
            lamps.push([x, KERB, z, Math.atan2(-dx * o, -dz * o) + Math.PI / 2 + 0, 1, [dz * o, -dx * o]]);
            break;
          }
        }
        side = -side;
      }
      run -= L;
    }
  }
  // on the Römerbrücke swan-neck lamps stand in pairs beside the railings, and a few tall bare masts between them
  const masts = [];
  {
    const edge = DECKS.roman.w / 2 - 0.42,
      [o, a] = [roman.to(0, 0), roman.to(0, 1)];
    for (let s = PIERS[SHRINE] - 46.4; s < roman.len; s += 27)
      for (const k of [1, -1]) {
        const [x, z] = roman.to(s, k * edge);
        necks.push([x, KERB, z, 0, 1, [-(a[0] - o[0]) * k, -(a[1] - o[1]) * k]]);
      }
    for (const [s, k] of [
      [20, 1],
      [30, -1],
      [88, -1],
      [142, -1],
    ]) {
      const [x, z] = roman.to(s, k * edge);
      masts.push([x, KERB, z]);
    }
  }
  for (const l of [...lamps, ...necks]) l[3] = Math.atan2(-l[5][1], l[5][0]);
  const steel = new THREE.MeshStandardMaterial({ color: 0x30363a, roughness: 0.5, metalness: 0.6 });
  const lampPosts = inst(
    mergeGeometries([
      new THREE.CylinderGeometry(0.05, 0.085, 6.6, 18).translate(0, 3.3, 0),
      new THREE.CylinderGeometry(0.12, 0.14, 0.9, 18).translate(0, 0.45, 0),
      new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6).rotateZ(-1.45).translate(0.72, 6.63, 0),
      new THREE.BoxGeometry(0.62, 0.09, 0.24).translate(1.55, 6.7, 0),
    ]),
    steel,
    lamps.map((l) => l.slice(0, 5)),
  );
  const bulb = new THREE.MeshStandardMaterial({ color: 0xdddddd, emissive: 0xffc98a, emissiveIntensity: 0 });
  const bulbs = inst(
    new THREE.BoxGeometry(0.5, 0.02, 0.18).translate(1.55, 6.645, 0),
    bulb,
    lamps.map((l) => l.slice(0, 5)),
    false,
  );
  const alu = new THREE.MeshStandardMaterial({ color: 0xa6abaa, roughness: 0.42, metalness: 0.55 }),
    neck = new THREE.CatmullRomCurve3(
      [
        [0, 0],
        [0, 3.6],
        [0, 7.2],
        [0.1, 7.95],
        [0.42, 8.38],
        [0.9, 8.44],
        [1.3, 8.2],
        [1.5, 7.86],
      ].map(([x, y]) => new THREE.Vector3(x, y, 0)),
      false,
      'centripetal',
    ),
    bell = [
      [0.035, 7.9],
      [0.07, 7.86],
      [0.085, 7.74],
      [0.16, 7.66],
      [0.25, 7.5],
      [0.26, 7.44],
    ].map(([x, y]) => new THREE.Vector2(x, y));
  const neckPosts = inst(
      mergeGeometries([
        new THREE.TubeGeometry(neck, LOW ? 18 : 40, 0.052, LOW ? 6 : 10),
        new THREE.CylinderGeometry(0.085, 0.085, 1.1, 14).translate(0, 0.55, 0),
        new THREE.LatheGeometry(bell.reverse(), LOW ? 10 : 18).translate(1.5, 0, 0),
      ]),
      alu,
      necks.map((l) => l.slice(0, 5)),
    ),
    neckBulbs = inst(
      new THREE.SphereGeometry(0.2, 12, 6).scale(1, 0.5, 1).translate(1.5, 7.46, 0),
      bulb,
      necks.map((l) => l.slice(0, 5)),
      false,
    );
  const bare = inst(new THREE.CylinderGeometry(0.065, 0.11, 11.5, 14).translate(0, 5.75, 0), alu, masts);
  lamps.push(...necks);
  for (const l of masts) poles.push([l[0], l[2], 0.13]);
  const heads = lamps.map((l) => [l[0] + l[5][0] * 1.55, l[2] + l[5][1] * 1.55]);
  const pool = new THREE.MeshBasicMaterial({
    map: T.glow,
    color: 0xffb066,
    // blended, but drawn right after the ground: whatever stands on it comes later and is not painted over, see main.js
    transparent: false,
    opacity: 0,
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
  });
  const pools = inst(
    // fine enough to follow the hills: with four corners it hung up to half a metre above the road
    new THREE.PlaneGeometry(22, 22, LOW ? 6 : 11, LOW ? 6 : 11).rotateX(-Math.PI / 2),
    pool,
    heads.slice(0, -necks.length).map((h) => [h[0], KERB + 0.04, h[1]]),
    false,
  );
  // on the bridge the light ends at the railings instead of falling through to the river
  const strip = new THREE.PlaneGeometry(12.8, 22, 4, 8).rotateX(-Math.PI / 2).translate(6, 0, 0);
  for (let i = 0, p = strip.attributes.position, u = strip.attributes.uv; i < u.count; i++)
    u.setXY(i, (p.getX(i) - 1.55) / 22 + 0.5, p.getZ(i) / 22 + 0.5);
  const deckPools = inst(
    strip,
    pool,
    necks.map((l) => [l[0], KERB + 0.04, l[2], l[3], 1]),
    false,
  );
  pools.receiveShadow = deckPools.receiveShadow = false;
  // ... and on the balcony, from the lamp beside it
  const bay = new THREE.ShapeGeometry(new THREE.Shape(balconyEdge().map((q) => new THREE.Vector2(...q)))),
    bayPool = new THREE.Mesh(bay, pool);
  {
    const lamp = [PIERS[SHRINE] - 46.4 + 54, 1.97 - DECKS.roman.w / 2],
      p = bay.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [s, t] = [p.getX(i), p.getY(i)],
        [x, z] = roman.to(s, t);
      bay.attributes.uv.setXY(i, (s - lamp[0]) / 22 + 0.5, (t - lamp[1]) / 22 + 0.5);
      bay.attributes.normal.setXYZ(i, 0, 1, 0);
      p.setXYZ(i, x, KERB + 0.04, z);
    }
    bay.computeBoundingSphere();
    pool.side = THREE.DoubleSide;
    scene.add(bayPool);
  }
  for (const o of [pools, deckPools, bayPool]) o.renderOrder = 1;
  for (const l of lamps) poles.push([l[0], l[2], 0.12]);

  // ---- traffic lights
  const sig = map.signals.map((s) => {
    const o = s.w / 2 + 0.6,
      at = [s.p[0] - s.d[1] * o, s.p[1] + s.d[0] * o],
      // where a road widens into a junction, its edge is further away than its own width says
      [x, z] = offRoad(surf, ...at, -s.d[1], s.d[0]) ?? at;
    return {
      ...s,
      x,
      z,
      axis: Math.abs(s.d[0] * 0.9 + s.d[1] * 0.44) > 0.72 ? 0 : 1,
    };
  });
  const sl = sig.map((s) => [s.x, KERB, s.z, Math.atan2(-s.d[1], s.d[0])]);
  inst(
    mergeGeometries([
      new THREE.CylinderGeometry(0.06, 0.07, 3.6, 8).translate(0, 1.8, 0),
      new THREE.BoxGeometry(0.26, 0.96, 0.32).translate(0, 3.0, 0),
      ...[0, 1, 2].map((i) =>
        new THREE.CylinderGeometry(0.125, 0.125, 0.16, 12, 1, true, 0, Math.PI)
          .rotateZ(Math.PI / 2)
          .translate(-0.2, 3.3 - i * 0.3, 0),
      ),
    ]),
    new THREE.MeshStandardMaterial({ color: 0x17201c, roughness: 0.6, side: THREE.DoubleSide }),
    sl,
  );
  const lens = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.105, 18).rotateY(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    Math.max(1, sig.length * 3),
  );
  sig.forEach((s, i) => {
    for (let k = 0; k < 3; k++) {
      lens.setMatrixAt(i * 3 + k, M(s.x - s.d[0] * 0.14, KERB + 3.3 - k * 0.3, s.z - s.d[1] * 0.14, sl[i][3]));
      lens.setColorAt(i * 3 + k, new THREE.Color(0));
    }
  });
  lens.frustumCulled = false;
  scene.add(lens);
  for (const s of sig) poles.push([s.x, s.z, 0.12]);
  const signalState = new Map(),
    ON = [
      [4, 0.25, 0.15],
      [4, 2.2, 0.2],
      [0.3, 3.2, 1.4],
    ],
    OFF = [
      [0.09, 0.01, 0.01],
      [0.08, 0.05, 0.01],
      [0.01, 0.06, 0.03],
    ],
    col = new THREE.Color();
  let last = '';
  const updateSignals = (t) => {
    t %= 34;
    const st = [t < 15 ? 2 : t < 17.5 ? 1 : 0, t >= 19 && t < 30 ? 2 : t >= 30 && t < 32.5 ? 1 : 0],
      key = st.join();
    if (key === last) return;
    last = key;
    sig.forEach((s, i) => {
      signalState.set(s.id, st[s.axis]);
      for (let k = 0; k < 3; k++) lens.setColorAt(i * 3 + k, col.setRGB(...(k === st[s.axis] ? ON[k] : OFF[k])));
    });
    lens.instanceColor.needsUpdate = true;
  };

  // ---- parked cars, half on the kerb as is customary
  const parked = { hatch: [], sedan: [], estate: [], suv: [] },
    WIDE = Math.max(...Object.keys(parked).map((k) => SPECS[k].W)),
    bad = [...map.crossings.map((c) => c.p), ...map.signals.map((c) => c.p)];
  for (const q of roads) q.p.forEach((p, i) => q.j[i] && bad.push(p));
  const corners = roads.flatMap((q) => bends(q.p)),
    taken = [],
    boxes = new Map(
      roads.map((q) => {
        const [xs, zs] = [0, 1].map((i) => q.p.map((p) => p[i]));
        return [q, [Math.min(...xs) - 5, Math.max(...xs) + 5, Math.min(...zs) - 5, Math.max(...zs) + 5]];
      }),
    ),
    close = (q, x, z) => {
      const b = boxes.get(q);
      return x > b[0] && x < b[1] && z > b[2] && z < b[3];
    };
  for (const q of roads)
    if (!q.k.startsWith('secondary') && !q.minor && !['Paulinstraße', 'Universitätsring'].includes(q.n)) {
      let run = 6;
      for (let i = 1; i < q.p.length; i++) {
        const [a, b] = [q.p[i - 1], q.p[i]],
          L = Math.hypot(b[0] - a[0], b[1] - a[1]),
          dx = (b[0] - a[0]) / L,
          dz = (b[1] - a[1]) / L;
        for (; run < L; run += 5.9 + r() * 1.2) {
          if (r() < 0.42) continue;
          const o = parkedAt(q, WIDE),
            x = a[0] + dx * run - dz * o,
            z = a[1] + dz * run + dx * o;
          if (
            bad.some((p) => Math.hypot(p[0] - x, p[1] - z) < 13) ||
            corners.some((p) => Math.hypot(p[0] - x, p[1] - z) < 7.5) ||
            taken.some((p) => Math.hypot(p[0] - x, p[1] - z) < 5.2) ||
            Math.hypot(x, z) < 45
          )
            continue;
          if (
            [-2.3, 0, 2.3].some((d) =>
              [-1, 1].some((e) => {
                const s = surf(x + dx * d - dz * e, z + dz * d + dx * e);
                return s === 5 || !s;
              }),
            )
          )
            continue;
          if (
            roads.some(
              (k) =>
                close(k, x, z) &&
                [-2.2, 0, 2.2].some((d) =>
                  [-WIDE / 2, WIDE / 2].some((e) =>
                    k.p.some(
                      (p, i) => i && lineDist(x + dx * d - dz * e, z + dz * d + dx * e, k.p[i - 1], p) < lanesReach(k),
                    ),
                  ),
                ),
            )
          )
            continue; // leave the lanes free
          const type = pick(r, Object.keys(parked)),
            sp = SPECS[type],
            ang = Math.atan2(dz, dx) + (r() - 0.5) * 0.04,
            [c, s] = [Math.cos(ang), Math.sin(ang)];
          parked[type].push([x, KERB * 0.45, z, -ang]);
          taken.push([x, z]);
          const K = [
            [1, 1],
            [1, -1],
            [-1, -1],
            [-1, 1],
          ].map(([i2, j]) => [
            x + (c * i2 * sp.L) / 2 - (s * j * sp.W) / 2,
            z + (s * i2 * sp.L) / 2 + (c * j * sp.W) / 2,
          ]);
          K.forEach((p, i2) => colliders.push([...p, ...K[(i2 + 1) % 4]]));
        }
        run -= L;
      }
    }
  for (const [x, z, a, type, color] of taxis) {
    const sp = SPECS[type],
      c = Math.cos(a),
      s = Math.sin(a);
    parked[type].push([x, KERB * 0.5, z, -a, color]);
    const K = [
      [1, 1],
      [1, -1],
      [-1, -1],
      [-1, 1],
    ].map(([i, j]) => [x + (c * i * sp.L) / 2 - (s * j * sp.W) / 2, z + (s * i * sp.L) / 2 + (c * j * sp.W) / 2]);
    K.forEach((p, i) => colliders.push([...p, ...K[(i + 1) % 4]]));
  }
  for (const t in parked) {
    const g = carGeometry(t);
    far(
      [g.shell, g.dark, g.chrome],
      [SHELLS[t], MATS.dark, MATS.chrome],
      parked[t].map((q) => [...q.slice(0, 4), 1, new THREE.Color(q[4] ?? pick(r, COLORS))]),
      Q.parked,
      SPECS[t],
    );
  }

  const setNight = (n) => {
    bulb.emissiveIntensity = n * 9;
    pool.opacity = n * 0.3;
    pools.visible = deckPools.visible = bayPool.visible = n > 0.02;
  };
  return {
    cull,
    colliders,
    poles,
    heads,
    updateSignals,
    signalState,
    setNight,
    mirrored: [lampPosts, bulbs, neckPosts, neckBulbs, bare],
    count: { trees: trees.length, lamps: lamps.length, parked: taken.length },
  };
}
