// Passers-by around the player, plus pavement cafes. People step or jump out of the way of the car.
// They are moved on the GPU with clips from Quaternius' Universal Animation Library (CC0).
import * as THREE from 'three';
import { weldGeometry } from './weld.js';
import { crosses, detour, inCar, pushOut } from './avoid.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Parts } from './parts.js';
import { KERB } from './city.js';
import { LOW, Q } from './quality.js';
import { rng, pick, angDiff } from './util.js';
const SKIN = ['#f0c8a8', '#e3b08c', '#c98f68', '#8d5a3c', '#5d3a28'],
  TOP = ['#2d3a4f', '#7a2e2e', '#d8d2c4', '#3f5a45', '#c48a2e', '#1f2226', '#5c7a99', '#a34f63', '#e6e6e2', '#6b5a48'],
  LEG = ['#26303f', '#1b1c1f', '#6d6558', '#3a4a63', '#a39a88'],
  HAIR = ['#2a1d14', '#5b3a20', '#b98b4a', '#141210', '#8d8a86'];

// Animation baked by tools/build-people.mjs: one row per frame, two texels (position, rotation) per bone.
let A = null;
const anim = { value: null };
export async function loadPeople(url) {
  const b = await (await fetch(url)).arrayBuffer(),
    n = new DataView(b).getUint32(0, true);
  A = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  const t = new THREE.DataTexture(
    new Uint16Array(b, 4 + n),
    A.bones.length * 2,
    A.rows,
    THREE.RGBAFormat,
    THREE.HalfFloatType,
  );
  t.minFilter = t.magFilter = THREE.LinearFilter; // blends neighbouring frames for free
  t.needsUpdate = true;
  anim.value = t;
}
/** Texture row for a point in a looping clip; phase counts loops. */
const row = (clip, phase) => A.clips[clip].first + (phase - Math.floor(phase)) * A.clips[clip].frames;

const NEAR = LOW ? 9 : 16; // beyond this many metres people get the light body
/** About 1.8 m tall. Every part hangs on one bone. aCol: 0 skin, 1 top, 2 legs, 3 hair or cap, 4 shoes. */
export function body(cap = false, far = false) {
  const out = [],
    n = far ? 4 : LOW ? 6 : 8,
    { thigh, shin, upperArm, forearm } = A.size,
    add = (bone, g, col) => {
      if (g.index) g = g.toNonIndexed();
      g.deleteAttribute('uv');
      const c = g.attributes.position.count;
      g.setAttribute('aBone', new THREE.BufferAttribute(new Float32Array(c).fill(A.bones.indexOf(bone)), 1));
      g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(c).fill(col), 1));
      out.push(g);
    },
    // modelled upright and facing +x, relative to the joint
    upright = (bone, g, col) =>
      add(bone, g.applyQuaternion(new THREE.Quaternion(...A.rest[A.bones.indexOf(bone)]).invert()), col),
    ball = (x, y, z, rx, ry, rz) =>
      new THREE.SphereGeometry(1, n + (far ? 1 : 2), far ? 3 : n).scale(rx, ry, rz).translate(x, y, z),
    lathe = (points) =>
      new THREE.LatheGeometry(
        points.map((p) => new THREE.Vector2(...p)),
        n,
      ),
    // rounded, tapering limb along the bone (+y)
    limb = (bone, L, r0, r1, col) =>
      add(
        bone,
        lathe([
          [0, -r0],
          [r0 * 0.75, -r0 * 0.66],
          [r0, 0],
          [(r0 + r1) / 2 + 0.004, L * 0.45],
          [r1, L],
          [r1 * 0.7, L + r1 * 0.7],
          [0, L + r1],
        ]),
        col,
      );
  upright('hips', ball(0, 0.01, 0, 0.115, 0.13, 0.155), 2);
  const torso = (points) => lathe(points).scale(0.7, 1, 1);
  upright(
    'spine.002',
    torso([
      [0.165, -0.24],
      [0.172, -0.2],
      [0.158, -0.05],
      [0.165, 0.1],
      [0.12, 0.2],
      [0, 0.22],
    ]),
    1,
  );
  upright(
    'spine.003',
    torso([
      [0, -0.14],
      [0.12, -0.11],
      [0.168, 0],
      [0.19, 0.09],
      [0.165, 0.16],
      [0.07, 0.205],
      [0.055, 0.225],
    ]),
    1,
  );
  upright('head', new THREE.CylinderGeometry(0.05, 0.056, 0.16, n).translate(-0.012, -0.02, 0), 0);
  upright('head', ball(0.022, 0.13, 0, 0.094, 0.122, 0.078), 0);
  upright('head', ball(0.118, 0.115, 0, 0.018, 0.022, 0.013), 0);
  if (cap) {
    upright('head', new THREE.CylinderGeometry(0.135, 0.108, 0.07, n * 2).translate(0.01, 0.25, 0), 3);
    upright('head', new THREE.CylinderGeometry(0.106, 0.106, 0.045, n * 2).translate(0.01, 0.2, 0), 2);
    upright('head', new THREE.BoxGeometry(0.09, 0.012, 0.14).translate(0.135, 0.18, 0), 4);
  } else {
    const hair = new THREE.SphereGeometry(1, n * 2, n, 0, 6.2832, 0, 1.75).scale(0.104, 0.122, 0.088);
    upright('head', hair.rotateZ(0.42).translate(0.008, 0.142, 0), 3);
  }
  for (const s of ['L', 'R']) {
    limb(`thigh.${s}`, thigh, 0.085, 0.063, 2);
    limb(`shin.${s}`, shin - 0.03, 0.063, 0.05, 2);
    limb(`upper_arm.${s}`, upperArm, 0.058, 0.046, 1);
    limb(`forearm.${s}`, forearm - 0.015, 0.047, 0.037, 1);
    add(`hand.${s}`, ball(0, 0.065, 0, 0.032, 0.085, 0.03), 0);
    const shoe = ball(0.055, -0.045, 0, 0.145, 0.07, 0.048),
      v = shoe.attributes.position;
    for (let i = 0; i < v.count; i++) v.setY(i, Math.max(v.getY(i), -0.1)); // flat sole
    shoe.computeVertexNormals();
    upright(`foot.${s}`, shoe, 4);
  }
  const g = mergeGeometries(out);
  weldGeometry(g, THREE.BufferAttribute);
  return g;
}

/** iPose: row of clip A, row of clip B, blend between them, 1 when an umbrella is held up. */
const skin = (s) => {
  s.uniforms.uAnim = anim;
  const f = (v) => v.toFixed(5);
  s.vertexShader =
    `attribute float aBone; attribute vec4 iPose; uniform highp sampler2D uAnim; vec3 pAt; vec4 pTurn;
    vec4 pTexel(float row, float k) { return texture2D(uAnim, vec2((aBone * 2. + k + .5) / ${f(A.bones.length * 2)}, (row + .5) / ${f(A.rows)})); }
    void pPose() {
      vec2 rows = iPose.w > .5 && aBone > ${f(A.arm - 0.5)} && aBone < ${f(A.arm + 2.5)} ? vec2(${f(A.clips.hold.first)}) : iPose.xy;
      pAt = mix(pTexel(rows.x, 0.).xyz, pTexel(rows.y, 0.).xyz, iPose.z);
      vec4 a = pTexel(rows.x, 1.), b = pTexel(rows.y, 1.); pTurn = normalize(mix(a, dot(a, b) < 0. ? -b : b, iPose.z)); }
    vec3 pRotate(vec3 v) { return v + 2. * cross(pTurn.xyz, cross(pTurn.xyz, v) + pTurn.w * v); }
    ` +
    s.vertexShader
      .replace('void main() {', 'void main() { pPose();')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = pRotate(normal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = pAt + pRotate(position);');
};
export function material() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    skin(s);
    s.vertexShader =
      'attribute float aCol; attribute vec3 iSkin, iTop, iLeg, iHair; varying vec3 vP;\n' +
      s.vertexShader.replace(
        'pPose();',
        'pPose(); vP = aCol < .5 ? iSkin : aCol < 1.5 ? iTop : aCol < 2.5 ? iLeg : aCol < 3.5 ? iHair : vec3(.03);',
      );
    s.fragmentShader =
      'varying vec3 vP;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vP;');
  };
  return m;
}
const shadow = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); // so that shadows move too
shadow.onBeforeCompile = skin;
const lin = (c) => {
  const k = new THREE.Color(c);
  return [k.r, k.g, k.b];
};
function crowd(scene, geo, mat, n, r) {
  const g = geo.clone(),
    m = new THREE.InstancedMesh(g, mat, Math.max(1, n)),
    pose = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 4), 4);
  g.setAttribute('iPose', pose);
  pose.setUsage(THREE.DynamicDrawUsage);
  const look = {}, // clothes by person; the drawing slots change hands as people come and go
    who = new Int32Array(Math.max(1, n)).fill(-1);
  for (const [k, list] of [
    ['iSkin', SKIN],
    ['iTop', TOP],
    ['iLeg', LEG],
    ['iHair', HAIR],
  ]) {
    look[k] = Array.from({ length: n }, () => lin(list[Math.floor(r() ** (k === 'iSkin' ? 1.7 : 1) * list.length)]));
    const a = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3);
    a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(k, a);
  }
  /** Draws person i in a slot. Returns true when somebody else was there before. */
  const wear = (slot, i) => {
    if (who[slot] === i) return false;
    who[slot] = i;
    for (const k in look) {
      g.attributes[k].array.set(look[k][i], slot * 3);
      g.attributes[k].needsUpdate = true;
    }
    return true;
  };
  m.castShadow = m.receiveShadow = true;
  m.customDepthMaterial = shadow;
  m.userData.moves = true;
  m.count = n;
  scene.add(m);
  return { m, pose, look, wear };
}
/** The same people twice: in full detail nearby and with a light body further away. */
function twoCrowds(scene, near, far, mat, n, r) {
  const list = [crowd(scene, near, mat, n, r), crowd(scene, far, mat, n, r)];
  list[1].look = Object.assign(list[1].look, list[0].look);
  const used = [0, 0];
  for (const c of list) c.m.frustumCulled = false;
  return {
    list,
    start: () => used.fill(0),
    /** Draws person i. d: metres from the camera. */
    put(i, matrix, pose, d) {
      const k = +(d > NEAR),
        c = list[k],
        slot = used[k]++;
      c.wear(slot, i);
      c.m.setMatrixAt(slot, matrix);
      c.pose.array.set(pose, slot * 4);
    },
    end() {
      list.forEach((c, k) => {
        c.m.count = used[k];
        c.m.visible = used[k] > 0;
        c.m.instanceMatrix.needsUpdate = c.pose.needsUpdate = true;
      });
    },
  };
}

export class People {
  constructor(scene, surf, colliders, n = Q.people) {
    this.surf = surf;
    this.col = colliders;
    this.r = Math.random;
    const geo = body(),
      far = body(false, true),
      mat = material();
    this.o = new THREE.Object3D();
    this.max = n;
    this.draw = twoCrowds(scene, geo, far, mat, n, this.r);
    this.worn = new Int32Array(n).fill(-1); // whose umbrella is in which slot
    this.list = Array.from({ length: n }, () => ({
      on: false,
      x: 0,
      z: 0,
      a: 0,
      road: false,
      v: 1.2,
      ph: this.r(), // place in the walking loop
      rest: this.r(), // place in the standing loop
      still: this.r() < 0.35 ? 'talk' : 'idle',
      gait: this.r() < 0.65 ? 'stroll' : 'walk',
      run: 0,
      h: 0.92 + this.r() * 0.13,
      wait: 0,
      st: 0,
      tx: 0,
      tz: 0,
      dodge: 0,
    }));
    const U = new Parts();
    const [hx, hy, hz] = A.hand; // carried in the raised hand, canopy over the head
    U.add(new THREE.ConeGeometry(0.6, 0.26, 12, 1, true).translate(hx * 0.6, 2.12, hz * 0.6), '#fff').rod(
      [hx, hy - 0.08, hz],
      [hx * 0.6, 2.2, hz * 0.6],
      0.011,
      '#444',
      0.011,
      6,
    );
    this.umb = new THREE.InstancedMesh(
      U.geometry(),
      new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 }),
      n,
    );
    this.umb.castShadow = true;
    this.umb.userData.moves = true;
    this.umb.frustumCulled = false;
    this.umbCol = this.list.map(
      () => new THREE.Color(pick(this.r, ['#1d1f24', '#7c2430', '#24466e', '#d2a63a', '#2c5a44'])),
    );
    this.umbCol.forEach((c, i) => this.umb.setColorAt(i, c));
    scene.add(this.umb);
    this.geo = geo;
    this.far = far;
    this.mat = mat;
    this.scene = scene;
  }
  free(x, z, rad = 0.4) {
    const s = this.surf(x, z);
    if ((s !== 2 && s !== 3) || this.closed?.(x, z)) return false;
    if (this.car && inCar(this.car, x, z, 0.1)) return false;
    let ok = true;
    this.col.query(x, z, rad, () => (ok = false));
    return ok;
  }
  goal(p, spread = 1.1) {
    // a straight, unobstructed stretch, roughly onwards
    p.then = null;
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
    this.car = car;
    if (first) for (const p of this.list) p.on = false;
    let n = 0;
    this.draw.start();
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
        if (!hit && !this.closed?.(x, z)) {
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
        if (V < 3 && Math.hypot(dx, dz) < 9 && crosses(car, p.x, p.z, p.tx, p.tz)) {
          // the car stands in the way: round the nearest corner, then on to the old goal
          const end = p.then ?? [p.tx, p.tz],
            c = inCar(car, ...end) ? null : detour(car, p.x, p.z, ...end, (x, z) => this.free(x, z, 0.3));
          if (c) {
            [p.tx, p.tz] = c;
            p.then = end;
          } else this.goal(p, 3);
        } else if (g < 0.4 && p.then) {
          [p.tx, p.tz] = p.then;
          p.then = null;
        } else if (g < 0.4) {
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
      const out = pushOut(car, p.x, p.z);
      if (out) [p.x, p.z] = out;
      p.st += ((v > 0 ? 1 : 0) - p.st) * Math.min(1, dt * 7);
      p.run += ((v > 2 ? 1 : 0) - p.run) * Math.min(1, dt * 14);
      const gait = A.clips[p.gait];
      p.ph += v > 2 ? (dt / A.clips.jog.length) * 1.5 : (dt * v) / (gait.speed * p.h * gait.length); // feet do not slide
      p.rest += dt / A.clips[p.still].length;
      const o = this.o,
        sf = this.surf(p.x, p.z);
      p.road = sf === 1;
      // well behind the camera: they walk on but are not drawn
      if (this.eye && (p.x - this.eye.x) * this.dir.x + (p.z - this.eye.z) * this.dir.z < -14) return;
      if (this.worn[n] !== i) {
        this.worn[n] = i;
        this.umb.setColorAt(n, this.umbCol[i]);
        this.umb.instanceColor.needsUpdate = true;
      }
      o.position.set(p.x, sf === 1 || sf === 5 ? 0 : KERB, p.z);
      o.rotation.set(0, -p.a, 0);
      const away = this.eye ? Math.hypot(p.x - this.eye.x, p.z - this.eye.z) : 0;
      o.scale.setScalar(this.eye && away < 1.9 ? 0.001 : p.h); // never right in front of the lens
      o.updateMatrix();
      this.umb.setMatrixAt(n, o.matrix);
      const running = p.run > 0.02;
      this.draw.put(
        i,
        o.matrix,
        [
          running ? row(p.gait, p.ph) : row(p.still, p.rest),
          row(running ? 'jog' : p.gait, p.ph),
          running ? p.run : p.st,
          +(rain > 0.3),
        ],
        away,
      );
      n++;
    });
    this.draw.end();
    this.umb.count = rain > 0.3 ? n : 0;
    this.umb.instanceMatrix.needsUpdate = true;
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
/** People who stay in one place, drawn only near the camera. Returns { look, update(x, z, poseOf) }. */
export function settle(scene, geo, far, mat, places, r) {
  const draw = twoCrowds(scene, geo, far, mat, places.length, r),
    o = new THREE.Object3D(),
    at = places.map(([x, y, z, a]) => {
      o.position.set(x, y, z);
      o.rotation.set(0, a, 0);
      o.updateMatrix();
      return o.matrix.clone();
    });
  return {
    look: draw.list[0].look,
    update(x, z, poseOf) {
      draw.start();
      places.forEach((p, i) => {
        const d = Math.hypot(p[0] - x, p[2] - z);
        if (d < (LOW ? 60 : 95)) draw.put(i, at[i], poseOf(i), d);
      });
      draw.end();
    },
  };
}
/** Guests on the cafe chairs. Returns update(dt). */
export function seat(people, seats) {
  const r = rng(17),
    guests = seats.map(() => ({ clip: r() < 0.55 ? 'sitTalk' : 'sit', phase: r() })),
    // the clip sits behind its origin
    places = seats.map(([x, z, a]) => [x + Math.cos(a) * 0.3, KERB, z + Math.sin(a) * 0.3, -a]),
    group = settle(people.scene, people.geo, people.far, people.mat, places, r);
  return (dt) => {
    for (const g of guests) g.phase += dt / A.clips[g.clip].length;
    group.update(people.eye.x, people.eye.z, (i) => {
      const k = row(guests[i].clip, guests[i].phase);
      return [k, k, 0, 0];
    });
  };
}
/** Still, standing pose for people placed by other modules. */
export const standing = (phase) => [row('idle', phase), row('idle', phase), 0, 0];
