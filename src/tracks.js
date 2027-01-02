// Railway tracks, platforms, overhead wires and the red regional train: used by both stations.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flatMesh, groundMat, KERB } from './city.js';
import { rigid } from './terrain.js';
import { Soup } from './util.js';

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z),
  std = (o) => new THREE.MeshStandardMaterial(o),
  q0 = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];

/** Rails, sleepers and wires. level(x, z): true height of the ground, for tracks that the height map does not carry. */
export function layTracks(root, list, level = null) {
  const s = new Soup(),
    rust = [0.2, 0.12, 0.08],
    shine = [0.55, 0.55, 0.56],
    sleepers = [],
    wires = [],
    lift = level ?? (() => 0);
  if (level)
    list = list.map((p) =>
      // short pieces that follow the ground
      p.flatMap((a, i) => {
        const b = p[i + 1];
        if (!b) return [a];
        const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6));
        return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
      }),
    );
  for (const p of list) {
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
      const at = (k, o, y) => {
        const x = p[k][0] + nrm[k][0] * o,
          z = p[k][1] + nrm[k][1] * o;
        return [x, y + lift(...p[k]), z];
      };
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
          lift(a[0] + ((b[0] - a[0]) * run) / L, a[1] + ((b[1] - a[1]) * run) / L),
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
  const lines = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)),
    new THREE.LineBasicMaterial({ color: 0x2a2c2e }),
  );
  root.add(lines);
  const ties = instanced(
    root,
    box(0.26, 0.12, 2.5, 0, KERB + 0.05, 0),
    std({ color: 0x77716a, roughness: 0.95 }),
    sleepers,
    false,
  );
  if (level) for (const m of [rails, ties, lines]) rigid(m);
}
/** Copies of one thing: [x, z, turn, height] each. */
export function instanced(root, geo, mat, list, cast = true) {
  const o = new THREE.Object3D(),
    m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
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
  return m;
}
/** Raised platforms with their edges. */
export function layPlatforms(root, platforms, T, H = 0.87) {
  const side = new Soup();
  for (const { p } of platforms) {
    root.add(flatMesh([[p.flat()]], H, groundMat(T.slab, 3.4)));
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        n = [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l];
      side.quad([b[0], 0, b[1]], [a[0], 0, a[1]], [a[0], H, a[1]], [b[0], H, b[1]], q0, [0.5, 0.49, 0.47], [0, 0], n);
    });
  }
  root.add(new THREE.Mesh(side.build(THREE), std({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })));
}
/** Catenary masts wherever there is room beside the track. */
export function mastsAlong(root, rails, line, level = null) {
  const masts = [],
    d2 = (x, z) => {
      let m = 1e9;
      for (const p of rails)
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
  for (let d = 20; d < line.len; d += 48) {
    const [x, z, h] = line.at(d);
    for (const k of [2.6, -2.6, 3.2, -3.2, 7, -7, 11, -11]) {
      const X = x - Math.sin(h) * k,
        Z = z + Math.cos(h) * k;
      if (d2(X, Z) > 2.1) {
        masts.push([X, Z, -h + (k > 0 ? 0 : Math.PI), level?.(X, Z) ?? 0]);
        break;
      }
    }
  }
  const m = instanced(
    root,
    mergeGeometries([
      box(0.28, 8, 0.28, 0, 4, 0),
      box(0.08, 0.08, 3.4, 0, 6.9, -1.7),
      box(0.06, 0.06, 3.2, 0, 5.85, -1.6),
    ]),
    std({ color: 0x6f7a74, roughness: 0.6, metalness: 0.5 }),
    masts,
  );

  if (level) rigid(m);
}
/** A track that can be asked for the place at any distance along it. */
export function trackLine(track) {
  const cum = [0];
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
  return { len, at };
}

/** The train: comes, stops with its middle at `stop`, leaves and comes again. */
export function buildTrain(root, { line, stop, glowing, M, level = null, late = 0 }) {
  const { len, at } = line,
    mesh = (geos, mat, parent, shadow = true) => {
      const m = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], mat);
      m.castShadow = m.receiveShadow = shadow;
      parent.add(m);
      return m;
    };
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
    c.userData.moves = true;
    if (level) rigid(c);
    root.add(c);
    cars.push(c);
  }
  let tStop = 0,
    bestD = 1e9;
  for (let d = 0; d < len; d += 1) {
    const [x, z] = at(d),
      e = Math.hypot(x - stop[0], z - stop[1]);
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
  const state = { x: 0, z: 0, v: 0, brakes: false, here: false }; // what is heard of it
  const update = (t) => {
    let k = (t + late + inT + 4) % cycle,
      v = 0,
      d; // first visit is already standing in the station
    state.brakes = false;
    if (k < inT) {
      const rem = inT - k;
      d = tStop - (rem < T1 ? 0.5 * acc * rem * rem : D1 + V * (rem - T1));
      v = Math.min(V, acc * rem);
      state.brakes = rem < T1;
    } else if ((k -= inT) < wait) d = tStop;
    else {
      k -= wait;
      d = tStop + (k < T1 ? 0.5 * acc * k * k : D1 + V * (k - T1));
      v = Math.min(V, acc * k);
    }
    state.v = v;
    state.here = d > -half && d < len + half;
    [state.x, state.z] = at(Math.min(len, Math.max(0, d)));
    cars.forEach((c, i) => {
      const m = d - half + CAR * (i + 0.5),
        a = at(m - 6),
        b = at(m + 6);
      c.visible = m > 10 && m < len - 10;
      const x = (a[0] + b[0]) / 2,
        z = (a[1] + b[1]) / 2;
      c.position.set(x, KERB + 0.2 + (level?.(x, z) ?? 0), z);
      c.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    });
    return state;
  };
  update(0);
  return update;
}
