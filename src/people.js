// Passers-by around the player, plus pavement cafes. People step or jump out of the way of the car.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Parts } from './parts.js';
import { KERB } from './city.js';
import { LOW, Q } from './quality.js';
import { rng, pick, angDiff } from './util.js';
const SKIN = ['#f0c8a8', '#e3b08c', '#c98f68', '#8d5a3c', '#5d3a28'],
  TOP = ['#2d3a4f', '#7a2e2e', '#d8d2c4', '#3f5a45', '#c48a2e', '#1f2226', '#5c7a99', '#a34f63', '#e6e6e2', '#6b5a48'],
  LEG = ['#26303f', '#1b1c1f', '#6d6558', '#3a4a63', '#a39a88'],
  HAIR = ['#2a1d14', '#5b3a20', '#b98b4a', '#141210', '#8d8a86'];

/** Facing +x, 1.75 m tall. aPart: which limb swings; aCol: 0 skin, 1 top, 2 legs, 3 hair, 4 shoes. */
export function body() {
  const out = [],
    n = LOW ? 6 : 9,
    add = (g, part, col) => {
      if (g.index) g = g.toNonIndexed();
      g.deleteAttribute('uv');
      const c = g.attributes.position.count;
      g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(c).fill(part), 1));
      g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(c).fill(col), 1));
      out.push(g);
    },
    cap = (r, l, x, y, z) => new THREE.CapsuleGeometry(r, l, LOW ? 2 : 3, n).translate(x, y, z);
  add(
    new THREE.LatheGeometry(
      [
        [0, 0.86],
        [0.15, 0.87],
        [0.16, 0.98],
        [0.145, 1.12],
        [0.18, 1.32],
        [0.17, 1.42],
        [0.07, 1.49],
        [0, 1.5],
      ].map((p) => new THREE.Vector2(...p)),
      n * 2,
    ).scale(0.72, 1, 1.12),
    0,
    1,
  );
  add(cap(0.05, 0.08, 0, 1.51, 0), 0, 0);
  add(new THREE.SphereGeometry(0.105, n * 2, n).scale(1, 1.18, 0.88).translate(0.01, 1.64, 0), 0, 0);
  add(
    new THREE.SphereGeometry(0.115, n * 2, n, 0, 6.3, 0, 1.75)
      .scale(1, 1.15, 0.92)
      .rotateZ(0.35)
      .translate(-0.012, 1.655, 0),
    0,
    3,
  );
  for (const [s, leg, arm] of [
    [1, 1, 4],
    [-1, 2, 3],
  ]) {
    add(cap(0.075, 0.3, 0, 0.7, s * 0.085), leg, 2);
    add(cap(0.058, 0.32, 0, 0.3, s * 0.085), leg, 2);
    add(new THREE.BoxGeometry(0.25, 0.08, 0.09).translate(0.05, 0.04, s * 0.085), leg, 4);
    add(cap(0.047, 0.46, 0, 1.17, s * 0.235), arm, 1);
    add(new THREE.SphereGeometry(0.045, n, 8).translate(0, 0.87, s * 0.235), arm, 0);
  }
  return mergeGeometries(out);
}
export function material() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  m.onBeforeCompile = (s) => {
    s.vertexShader =
      `attribute float aPart, aCol; attribute vec3 iSkin, iTop, iLeg, iHair, iPose; varying vec3 vP;
      ` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `vec3 transformed = position; vP = aCol < .5 ? iSkin : aCol < 1.5 ? iTop : aCol < 2.5 ? iLeg : aCol < 3.5 ? iHair : vec3(.03);
      { bool leg = aPart > .5 && aPart < 2.5, arm = aPart > 2.5; float sg = aPart == 1. || aPart == 3. ? 1. : -1.;
        if (iPose.z > .5) { if (leg) { float y = transformed.y; if (y > .46) { transformed = vec3(.9 - y, .9 + transformed.x * .9, transformed.z); } else transformed.x += .44; } if (arm) { float d = 1.4 - transformed.y; transformed = vec3(transformed.x + d * .62, 1.4 - d * .72, transformed.z); } if (!leg || position.y > .46) transformed.y -= .42; }
        else if (leg || arm) { float hy = leg ? .92 : 1.4, a = sin(iPose.x) * sg * iPose.y * (leg ? .5 : .42), c = cos(a), q = sin(a), y = transformed.y - hy; float x = transformed.x; if (leg && y < -.46) x -= max(0., -cos(iPose.x) * sg) * iPose.y * (-.46 - y) * .7; transformed.x = x * c - y * q; transformed.y = hy + x * q + y * c; }
        if (iPose.z < .5) transformed.y += abs(cos(iPose.x)) * iPose.y * .035; }`,
      );
    s.fragmentShader =
      'varying vec3 vP;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vP;');
  };
  return m;
}
const lin = (c) => {
  const k = new THREE.Color(c);
  return [k.r, k.g, k.b];
};
export function crowd(scene, geo, mat, n, r) {
  const g = geo.clone(),
    m = new THREE.InstancedMesh(g, mat, Math.max(1, n)),
    pose = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3);
  g.setAttribute('iPose', pose);
  pose.setUsage(THREE.DynamicDrawUsage);
  for (const [k, list] of [
    ['iSkin', SKIN],
    ['iTop', TOP],
    ['iLeg', LEG],
    ['iHair', HAIR],
  ]) {
    const a = new Float32Array(Math.max(1, n) * 3);
    for (let i = 0; i < n; i++) a.set(lin(list[Math.floor(r() ** (k === 'iSkin' ? 1.7 : 1) * list.length)]), i * 3);
    g.setAttribute(k, new THREE.InstancedBufferAttribute(a, 3));
  }
  m.castShadow = m.receiveShadow = true;
  m.count = n;
  scene.add(m);
  return { m, pose };
}

export class People {
  constructor(scene, surf, colliders, n = Q.people) {
    this.surf = surf;
    this.col = colliders;
    this.r = Math.random;
    const geo = body(),
      mat = material();
    this.o = new THREE.Object3D();
    this.max = n;
    Object.assign(this, crowd(scene, geo, mat, n, this.r));
    this.m.frustumCulled = false;
    this.list = Array.from({ length: n }, () => ({
      on: false,
      x: 0,
      z: 0,
      a: 0,
      road: false,
      v: 1.2,
      ph: this.r() * 6,
      h: 0.92 + this.r() * 0.13,
      wait: 0,
      st: 0,
      tx: 0,
      tz: 0,
      dodge: 0,
    }));
    const U = new Parts();
    U.add(new THREE.ConeGeometry(0.58, 0.26, 10, 1, true).translate(0, 2.08, 0), '#fff').cyl(
      0.012,
      0.012,
      1,
      0,
      1.6,
      0,
      '#444',
      6,
    );
    this.umb = new THREE.InstancedMesh(
      U.geometry(),
      new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 }),
      n,
    );
    this.umb.castShadow = true;
    this.umb.frustumCulled = false;
    const c = new THREE.Color();
    for (let i = 0; i < n; i++)
      this.umb.setColorAt(i, c.set(pick(this.r, ['#1d1f24', '#7c2430', '#24466e', '#d2a63a', '#2c5a44'])));
    scene.add(this.umb);
    this.geo = geo;
    this.mat = mat;
    this.scene = scene;
  }
  free(x, z, rad = 0.4) {
    const s = this.surf(x, z);
    if (s !== 2 && s !== 3) return false;
    let ok = true;
    this.col.query(x, z, rad, () => (ok = false));
    return ok;
  }
  goal(p, spread = 1.1) {
    // a straight, unobstructed stretch, roughly onwards
    for (let k = 0; k < 7; k++) {
      const a = p.a + (this.r() - 0.5) * 2 * (spread + k * 0.35),
        L = 5 + this.r() * 16,
        c = Math.cos(a),
        s = Math.sin(a);
      let d = 0;
      while (d < L && this.free(p.x + c * (d + 0.8), p.z + s * (d + 0.8))) d += 0.8;
      if (d > 2.5) {
        p.tx = p.x + c * d;
        p.tz = p.z + s * d;
        return;
      }
    }
    p.tx = p.x;
    p.tz = p.z;
    p.wait = 1 + this.r() * 2;
    p.a += 2;
  }
  spawn(p, car, first) {
    for (let k = 0; k < 6; k++) {
      const a = this.r() * 6.283,
        d = first ? 7 + this.r() * 70 : 48 + this.r() * 40,
        x = car.x + Math.cos(a) * d,
        z = car.z + Math.sin(a) * d,
        s = this.surf(x, z);
      if ((s === 3 && this.r() < 0.6) || !this.free(x, z, 0.7)) continue;
      Object.assign(p, {
        on: true,
        x,
        z,
        a: this.r() * 6.283,
        v: 0.95 + this.r() * 0.6,
        wait: this.r() < 0.22 ? 5 + this.r() * 20 : 0,
        st: 0,
        dodge: 0,
      });
      this.goal(p, 3);
      return;
    }
  }
  reset() {
    this.fresh = true;
  }
  update(dt, car, share, rain) {
    const V = Math.hypot(car.vx, car.vz),
      ux = V > 0.5 ? car.vx / V : 0,
      uz = V > 0.5 ? car.vz / V : 0,
      first = this.fresh !== false;
    this.fresh = false;
    if (first) for (const p of this.list) p.on = false;
    let n = 0;
    const want = Math.round(this.max * share);
    this.list.forEach((p, i) => {
      const dx = p.x - car.x,
        dz = p.z - car.z,
        D = Math.hypot(dx, dz);
      if (D > 95 || (i >= want && D > 45)) p.on = false;
      if (!p.on) {
        if (i < want) this.spawn(p, car, first);
        if (!p.on) return;
      }
      const along = dx * ux + dz * uz,
        side = -dx * uz + dz * ux;
      if (V > 1 && along > -2.5 && along < 3 + V * 1.15 && Math.abs(side) < 2.1) {
        p.dodge = 0.35;
        p.da = Math.atan2(uz, ux) + (side >= 0 ? Math.PI / 2 : -Math.PI / 2);
      }
      let v = 0;
      if (p.dodge > 0) {
        p.dodge -= dt;
        v = 4.6;
        p.a += angDiff(p.da, p.a) * Math.min(1, dt * 14);
        const x = p.x + Math.cos(p.da) * v * dt,
          z = p.z + Math.sin(p.da) * v * dt;
        let hit = false;
        this.col.query(x, z, 0.3, () => (hit = true));
        if (!hit) {
          p.x = x;
          p.z = z;
        }
        if (p.dodge <= 0) {
          p.wait = 0.6 + this.r();
          this.goal(p, 3);
        }
      } else if (p.wait > 0) p.wait -= dt;
      else {
        const gx = p.tx - p.x,
          gz = p.tz - p.z,
          g = Math.hypot(gx, gz);
        if (g < 0.4) {
          if (this.r() < 0.12) p.wait = 3 + this.r() * 9;
          this.goal(p);
        } else {
          const e = angDiff(Math.atan2(gz, gx), p.a);
          p.a += e * Math.min(1, dt * 6);
          if (Math.abs(e) < 1) {
            v = p.v;
            p.x += (gx / g) * v * dt;
            p.z += (gz / g) * v * dt;
          }
        }
      }
      // never under the wheels: keep everyone outside the car's outline
      const [c, s] = car.fwd,
        lx = (p.x - car.x) * c + (p.z - car.z) * s,
        lz = -(p.x - car.x) * s + (p.z - car.z) * c;
      if (Math.abs(lx) < 2.55 && Math.abs(lz) < 1.25) {
        const k = lz >= 0 ? 1.25 : -1.25;
        p.x = car.x + lx * c - k * s;
        p.z = car.z + lx * s + k * c;
      }
      p.st += ((v > 0 ? Math.min(1.5, 0.55 + v * 0.33) : 0) - p.st) * Math.min(1, dt * 8);
      p.ph += dt * (2.5 + v * 3.6);
      const o = this.o,
        sf = this.surf(p.x, p.z);
      p.road = sf === 1;
      o.position.set(p.x, sf === 1 || sf === 5 ? 0 : KERB, p.z);
      o.rotation.set(0, -p.a, 0);
      o.scale.setScalar(this.eye && Math.hypot(p.x - this.eye.x, p.z - this.eye.z) < 1.9 ? 0.001 : p.h); // never right in front of the lens
      o.updateMatrix();
      this.m.setMatrixAt(n, o.matrix);
      this.umb.setMatrixAt(n, o.matrix);
      this.pose.array.set([p.ph, p.st, 0], n * 3);
      n++;
    });
    this.m.count = n;
    this.umb.count = rain > 0.3 ? n : 0;
    this.m.instanceMatrix.needsUpdate = this.umb.instanceMatrix.needsUpdate = this.pose.needsUpdate = true;
  }
}

/** Tables with parasols outside cafes and restaurants, where the street is wide enough to drive past. */
export function buildCafes(scene, map, surf, solid) {
  const r = rng(31),
    poles = [],
    T = new Parts(),
    all = new Parts(),
    seats = [],
    done = [],
    CLOTH = ['#a83232', '#e9e2d0', '#2f5a48', '#c7963a', '#30496b'];
  T.cyl(0.4, 0.4, 0.035, 0, 0.73, 0, '#c9c4b8', 24)
    .cyl(0.03, 0.03, 0.72, 0, 0.36, 0, '#3a3d40')
    .cyl(0.24, 0.26, 0.04, 0, 0.02, 0, '#3a3d40');
  for (const a of [0, 2.09, 4.19]) {
    const C = new Parts();
    C.box(0.42, 0.04, 0.42, 0, 0.45, 0, '#8a6238').box(0.04, 0.42, 0.42, -0.2, 0.7, 0, '#8a6238');
    for (const i of [-0.18, 0.18]) for (const j of [-0.18, 0.18]) C.cyl(0.014, 0.014, 0.45, i, 0.22, j, '#3a3d40', 6);
    C.at(T, Math.cos(a) * 0.82, 0, Math.sin(a) * 0.82, -a + Math.PI);
  }
  T.cyl(0.04, 0.035, 0.09, 0.12, 0.79, 0.1, '#f4f2ec', 12).cyl(0.03, 0.026, 0.13, -0.14, 0.81, -0.08, '#c98a2a', 12);
  for (const { p, f } of map.pois) {
    if (!f || done.length >= (LOW ? 26 : 60)) continue;
    let best = [12];
    for (const b of map.buildings)
      for (let i = 0; i < b.p.length; i++) {
        const a = b.p[i],
          c = b.p[(i + 1) % b.p.length],
          L = Math.hypot(c[0] - a[0], c[1] - a[1]);
        if (L < 3 || Math.abs(a[0] - p[0]) > 40 || Math.abs(a[1] - p[1]) > 40) continue;
        const t = Math.min(
            0.85,
            Math.max(0.15, ((p[0] - a[0]) * (c[0] - a[0]) + (p[1] - a[1]) * (c[1] - a[1])) / (L * L)),
          ),
          x = a[0] + (c[0] - a[0]) * t,
          z = a[1] + (c[1] - a[1]) * t,
          d = Math.hypot(x - p[0], z - p[1]);
        if (d < best[0])
          for (const s of [1, -1]) {
            const nx = (s * (c[1] - a[1])) / L,
              nz = (-s * (c[0] - a[0])) / L;
            if ([1, 3, 5, 7.5].every((k) => surf(x + nx * k, z + nz * k) === 2)) best = [d, x, z, nx, nz];
          }
      }
    if (!best[1]) continue;
    const [, x, z, nx, nz] = best,
      cloth = pick(r, CLOTH);
    for (const k of [-3, 0, 3]) {
      const tx = x + nx * 2 - nz * k,
        tz = z + nz * 2 + nx * k;
      if (
        [
          [0, 0],
          [1.2, 0],
          [-1.2, 0],
          [0, 1.2],
          [0, -1.2],
        ].some(([i, j]) => surf(tx + i, tz + j) !== 2) ||
        solid(tx, tz, 1.3) ||
        done.some((q) => Math.hypot(q[0] - tx, q[1] - tz) < 2.9) ||
        Math.hypot(tx, tz) < 30
      )
        continue;
      done.push([tx, tz]);
      poles.push([tx, tz, 0.55]);
      const a = r() * 6;
      T.at(all, tx, KERB, tz, -a);
      all
        .cyl(0.025, 0.025, 2.5, tx, KERB + 1.3, tz, '#d8d2c4', 8)
        .add(new THREE.ConeGeometry(1.5, 0.5, 8, 1, true).rotateY(a).translate(tx, KERB + 2.5, tz), cloth);
      for (const q of [0, 2.09, 4.19])
        if (r() < 0.6) seats.push([tx + Math.cos(q + a) * 0.82, tz + Math.sin(q + a) * 0.82, q + a + Math.PI]);
    }
  }
  if (all.list.length) {
    const m = all.mesh({ side: THREE.DoubleSide });
    scene.add(m);
  }
  return { poles, seats, tables: done.length };
}
export function seat(people, seats) {
  const r = rng(17),
    { m, pose } = crowd(people.scene, people.geo, people.mat, seats.length, r),
    o = new THREE.Object3D();
  seats.forEach(([x, z, a], i) => {
    o.position.set(x, KERB, z);
    o.rotation.set(0, -a, 0);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    pose.array.set([0, 0, 1], i * 3);
  });
  m.computeBoundingSphere();
  return m;
}
