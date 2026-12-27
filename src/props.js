// Trees, lamps, traffic lights, parked cars, surrounding hills.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, inside, pick } from './util.js';
import { carGeometry, SHELLS, MATS, COLORS, SPECS } from './cars.js';
import { Q } from './quality.js';
import { KERB, uniforms } from './city.js';
import { stationWorld } from './station.js';
import { SQUARE_TREES } from './station-square.js';

const lineDist = (x, z, a, b) => {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
};
function treeGeometry(seed) {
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

export function buildProps(scene, map, T, surf, taxis = []) {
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
    far = (geos, mat, list, R) => {
      const all = list.map((q) => ({ x: q[0], z: q[2], m: M(...q).clone(), c: q[5] }));
      culled.push({
        all,
        R: R * R,
        on: geos.map((g, i) => {
          const k = new THREE.InstancedMesh(g, mat[i], Math.max(1, list.length));
          k.castShadow = k.receiveShadow = true;
          k.frustumCulled = false;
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
  // ---- trees: surveyed ones from OSM + avenue planting inside the green belt
  const trees = map.trees
    .filter((p) => surf(...p) !== 1 && surf(...p) !== 5 && !clear(...p))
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
          !near(a, b, 7)
        )
          trees.push([a, b, 0.85 + r() * 0.5]);
      }
  }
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

  // ---- street lamps
  const lamps = [],
    roads = map.roads.filter((q) => q.nd && q.k !== 'service');
  for (const q of [...roads, ...map.roads.filter((k) => k.k === 'ped').map((k) => ({ ...k, w: 7 }))]) {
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
  for (const l of lamps) l[3] = Math.atan2(-l[5][1], l[5][0]);
  const steel = new THREE.MeshStandardMaterial({ color: 0x30363a, roughness: 0.5, metalness: 0.6 });
  inst(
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
  inst(
    new THREE.BoxGeometry(0.5, 0.02, 0.18).translate(1.55, 6.645, 0),
    bulb,
    lamps.map((l) => l.slice(0, 5)),
    false,
  );
  const heads = lamps.map((l) => [l[0] + l[5][0] * 1.55, l[2] + l[5][1] * 1.55]);
  const pool = new THREE.MeshBasicMaterial({
    map: T.glow,
    color: 0xffb066,
    transparent: true,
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
    new THREE.PlaneGeometry(22, 22).rotateX(-Math.PI / 2),
    pool,
    heads.map((h) => [h[0], KERB + 0.04, h[1]]),
    false,
  );
  pools.receiveShadow = false;
  for (const l of lamps) poles.push([l[0], l[2], 0.12]);

  // ---- traffic lights
  const sig = map.signals.map((s) => {
    const o = s.o ? s.w / 2 + 0.6 : s.w / 2 + 0.6;
    return {
      ...s,
      x: s.p[0] - s.d[1] * o,
      z: s.p[1] + s.d[0] * o,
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
    bad = [...map.crossings.map((c) => c.p), ...map.signals.map((c) => c.p)];
  for (const q of roads) q.p.forEach((p, i) => q.j[i] && bad.push(p));
  const taken = [];
  for (const q of roads)
    if (!q.k.startsWith('secondary') && !q.minor && q.n !== 'Paulinstraße') {
      let run = 6;
      for (let i = 1; i < q.p.length; i++) {
        const [a, b] = [q.p[i - 1], q.p[i]],
          L = Math.hypot(b[0] - a[0], b[1] - a[1]),
          dx = (b[0] - a[0]) / L,
          dz = (b[1] - a[1]) / L;
        for (; run < L; run += 5.9 + r() * 1.2) {
          if (r() < 0.42) continue;
          const o = q.w / 2 - 0.35,
            x = a[0] + dx * run - dz * o,
            z = a[1] + dz * run + dx * o;
          if (
            bad.some((p) => Math.hypot(p[0] - x, p[1] - z) < 13) ||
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
            [-2, 0, 2].some((d) =>
              roads.some((k) => k.p.some((p, i) => i && lineDist(x + dx * d, z + dz * d, k.p[i - 1], p) < 2)),
            )
          )
            continue; // leave a lane free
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
    );
  }

  // ---- Moselle valley hills on the horizon
  const [ex0, ez0, ex1, ez1] = map.extent,
    mx = (ex0 + ex1) / 2,
    mz = (ez0 + ez1) / 2;
  const hp = [],
    hi = [],
    hc = [],
    S = 160,
    R = 14,
    hn = (q) =>
      Math.sin(q * 3 + 1) * 0.35 + Math.sin(q * 7) * 0.2 + Math.sin(q * 17 + 2) * 0.08 + Math.sin(q * 41) * 0.03,
    k = new THREE.Color();
  for (let j = 0; j <= R; j++)
    for (let i = 0; i <= S; i++) {
      const a = (i / S) * Math.PI * 2,
        d = 620 + j * 130,
        t = j / R,
        h = -4 + Math.max(0, t - 0.12) ** 0.8 * (150 + 90 * hn(a + t * 0.25)) * (0.75 + 0.25 * Math.cos(a * 2 - 1.0));
      hp.push(mx + Math.cos(a) * d, h, mz + Math.sin(a) * d);
      const w = hn(a * 2.3 + j) > 0 ? 1 : 0;
      k.set(w ? '#4c6035' : '#6c7a45').multiplyScalar(0.8 + 0.3 * r());
      hc.push(k.r, k.g, k.b);
      if (i < S && j < R) {
        const o = j * (S + 1) + i;
        hi.push(o, o + 1, o + S + 1, o + 1, o + S + 2, o + S + 1);
      }
    }
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
  hg.setAttribute('color', new THREE.Float32BufferAttribute(hc, 3));
  hg.setIndex(hi);
  hg.computeVertexNormals();
  scene.add(
    new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })),
  );
  const sg = new THREE.PlaneGeometry(2000, 2000, 70, 70).rotateX(-Math.PI / 2).translate(mx, -0.6, mz),
    sp = sg.attributes.position;
  for (let i = 0; i < sp.count; i++)
    if (sp.getX(i) > ex0 - 25 && sp.getX(i) < ex1 + 25 && sp.getZ(i) > ez0 - 25 && sp.getZ(i) < ez1 + 25)
      sp.setY(i, -7);
  const skirt = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x6f7360, roughness: 1 }));
  scene.add(skirt);

  const setNight = (n) => {
    bulb.emissiveIntensity = n * 9;
    pool.opacity = n * 0.3;
    pools.visible = n > 0.02;
  };
  return {
    cull,
    colliders,
    poles,
    heads,
    updateSignals,
    signalState,
    setNight,
    count: { trees: trees.length, lamps: lamps.length, parked: taken.length },
  };
}
