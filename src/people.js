// Passers-by around the player, plus pavement cafes. People step or jump out of the way of the car.
// They are moved on the GPU with clips from Quaternius' Universal Animation Library (CC0).
import * as THREE from 'three';
import { person } from './body.js';
import { crosses, detour, inCar, pushOut, refuge } from './avoid.js';
import { Parts } from './parts.js';
import { KERB } from './city.js';
import { LOW, Q } from './quality.js';
import { rng, pick, angDiff } from './util.js';
const SKIN = ['#eec4a4', '#e2b192', '#d9a180', '#c08a66', '#8d5a3c', '#5d3a28'],
  // clothes as seen in a German old town: mostly quiet colours, now and then a bright one
  TOP = [
    '#2b3648', '#23262b', '#4a5560', '#6a2f34', '#c9c2b4', '#3d5140', '#5d7690', '#8b8f92',
    '#7a5f4a', '#dcdad4', '#9c5566', '#a77f3c', '#31475f', '#55504a', '#7e8b74', '#1c1e22',
  ], // prettier-ignore
  LEG = ['#26303f', '#1b1c1f', '#5c564c', '#384a62', '#8f8674', '#2d3238', '#4a5a70'],
  HAIR = ['#1d140e', '#2f1f15', '#4b3120', '#6b4a2d', '#8d6d45', '#14110f', '#7b7873', '#a58a5e'];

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
/** About 1.8 m tall, see body.js. cap: police. far: the light body. */
export const body = (cap = false, far = false) =>
  person(A, far ? { cap, n: 5, soft: false, face: false } : { cap, n: LOW ? 8 : 14, soft: !LOW });

/**
 * iPose: row of clip A, row of clip B, blend between them, 1 when an umbrella is held up.
 * iKind: hairstyle (0 short, 1 bun, 2 long), below .16 short sleeves, up to .55 an open jacket, shade of the shoes (below .2: with a rucksack).
 */
const skin = (soft) => (s) => {
  s.uniforms.uAnim = anim;
  const f = (v) => v.toFixed(5);
  s.vertexShader =
    `${soft ? '#define SOFT' : ''}
    attribute vec4 aBone, iPose; attribute vec3 iKind; uniform highp sampler2D uAnim; vec3 pPos, pNor;
    #ifdef SOFT
    attribute vec3 aPos2, aNor2;
    #endif
    vec4 pTexel(float bone, float row, float k) { return texture2D(uAnim, vec2((bone * 2. + k + .5) / ${f(A.bones.length * 2)}, (row + .5) / ${f(A.rows)})); }
    void pBone(float bone, out vec3 at, out vec4 turn) {
      vec2 rows = iPose.w > .5 && bone > ${f(A.arm - 0.5)} && bone < ${f(A.arm + 2.5)} ? vec2(${f(A.clips.hold.first)}) : iPose.xy;
      at = mix(pTexel(bone, rows.x, 0.).xyz, pTexel(bone, rows.y, 0.).xyz, iPose.z);
      vec4 a = pTexel(bone, rows.x, 1.), b = pTexel(bone, rows.y, 1.); turn = normalize(mix(a, dot(a, b) < 0. ? -b : b, iPose.z)); }
    vec3 pRotate(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
    void pPose() {
      vec3 at; vec4 q; pBone(aBone.x, at, q); pPos = at + pRotate(q, position); pNor = pRotate(q, normal);
      #ifdef SOFT
      if (aBone.z > .002) { pBone(aBone.y, at, q); pPos = mix(pPos, at + pRotate(q, aPos2), aBone.z); pNor = mix(pNor, pRotate(q, aNor2), aBone.z); }
      #endif
      float part = aBone.w; // hairstyles and rucksacks this person does not have shrink to nothing
      if ((part > 3.1 && part < 3.9 && abs(part - 3. - iKind.x * .25) > .1) || (part > 7.5 && iKind.z > .2)) pPos = vec3(0.);
    }
    ` +
    s.vertexShader
      .replace('void main() {', 'void main() { pPose();')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = pNor;')
      .replace('#include <begin_vertex>', 'vec3 transformed = pPos;');
};
/** People this close to the camera (metres) are gone, and fully there from the second distance on. */
export const CLOSE = { value: new THREE.Vector2(2.6, 4.2) };
/** Lets a crowd fade out in front of the lens. Dots instead of glass: the alpha channel is taken, see post.js. */
function fade(s) {
  s.uniforms.uClose = CLOSE;
  s.vertexShader =
    'uniform vec2 uClose; varying float vThere;\n' +
    s.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      { vec3 at = (modelMatrix * instanceMatrix[3]).xyz;
        #ifdef TERRAIN_ON
        at.y += terrainH(at.xz);
        #endif
        at.y = clamp(cameraPosition.y, at.y, at.y + 1.8); vThere = smoothstep(uClose.x, uClose.y, distance(cameraPosition, at)); }`,
    );
  s.fragmentShader =
    'varying float vThere;\n' +
    s.fragmentShader.replace(
      'void main() {',
      'void main() { if (vThere < .999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) >= vThere) discard;',
    );
}
/** The look of people, for the near and for the light body. */
export function material() {
  return [!LOW, false].map((soft, far) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    m.onBeforeCompile = (s) => {
      skin(soft)(s);
      s.vertexShader =
        'attribute vec3 iSkin, iTop, iLeg, iHair; varying vec3 vP, vCoat, vShirt; varying float vSheen;\n' +
        s.vertexShader.replace(
          'pPose();',
          `pPose(); { float c = aBone.w; vSheen = c < .5 || c > 4.5 && c < 6.5 ? .55 : c > 2.9 && c < 4.5 ? .6 : .92;
          vP = c < .5 ? iSkin : c < 1.1 ? iTop : c < 1.5 ? mix(iTop, iSkin, step(iKind.y, .16)) : c < 2.5 ? iLeg : c < 3.9 ? iHair * (.72 + .5 * fract(sin(float(gl_VertexID) * 12.99) * 437.5)) : c < 4.5 ? vec3(.02) :
            c < 5.5 ? iSkin * vec3(.72, .4, .38) : c < 6.5 ? vec3(.5, .48, .46) : c < 7.5 ? mix(vec3(.018), vec3(.5, .48, .45), smoothstep(.6, 1., iKind.z)) : iLeg * .7 + .012;
          vCoat = vec3(position.xy, c > .9 && c < 1.1 && iKind.y > .16 && iKind.y < .55 && position.z > .05 ? 1. : 0.);
          vCoat.y += aBone.x < .5 ? .93 : aBone.x < 1.5 ? 1.187 : 1.328; vShirt = mix(vec3(.5, .49, .47), iTop.zxy * .5 + .03, step(.36, iKind.y)); }`,
        );
      s.fragmentShader =
        'varying vec3 vP, vCoat, vShirt; varying float vSheen;\n' +
        s.fragmentShader
          .replace(
            '#include <color_fragment>',
            `float open = step(.999, vCoat.z), rim = abs(vCoat.x) - mix(.006, .055, smoothstep(1.02, 1.47, vCoat.y)); // an open jacket over a shirt
          diffuseColor.rgb *= mix(vP, mix(vShirt, vP * .5, smoothstep(-.002, .002, rim)), open * (1. - smoothstep(.007, .01, rim)));`,
          )
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vSheen;');
      if (!far) fade(s);
    };
    m.customProgramCacheKey = () => 'person' + soft + far;
    return m;
  });
}
const shadow = [!LOW, false].map((soft) => {
  // so that shadows move too
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = skin(soft);
  m.customProgramCacheKey = () => 'personShadow' + soft;
  return m;
});
const lin = (c) => {
  const k = new THREE.Color(c);
  return [k.r, k.g, k.b];
};
function crowd(scene, geo, mat, depth, n, r) {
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
  look.iKind = Array.from({ length: n }, () => [r() < 0.55 ? 0 : r() < 0.4 ? 1 : 2, r(), r()]);
  const kinds = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3);
  kinds.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iKind', kinds);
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
  m.customDepthMaterial = depth;
  m.userData.moves = true;
  m.count = n;
  scene.add(m);
  return { m, pose, look, wear };
}
/** The same people twice: in full detail nearby and with a light body further away. */
function twoCrowds(scene, near, far, mat, n, r) {
  const list = [crowd(scene, near, mat[0], shadow[0], n, r), crowd(scene, far, mat[1], shadow[1], n, r)];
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
    this.umb.material.onBeforeCompile = fade;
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
    if (!this.free(p.x, p.z)) {
      // jumped onto the road: straight back to the pavement
      const to = refuge(p.x, p.z, (x, z) => this.free(x, z));
      if (to) {
        [p.tx, p.tz] = to;
        p.wait = Math.min(p.wait, 0.5);
        return;
      }
    }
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
      o.scale.setScalar(p.h);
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

/** A parasol of eight sewn panels with a hanging edge, ribs and a vent on top; y: height of its edge. */
function parasol(out, x, y, z, turn, cloth) {
  const N = 8,
    R = 1.55,
    c = new THREE.Color(cloth),
    at = (a, k, sag = 0) => {
      const e = k * R;
      return [Math.cos(a) * e, 0.62 * (1 - k ** 1.18) - sag, Math.sin(a) * e];
    };
  for (let i = 0; i < N; i++) {
    const a = turn + (i / N) * Math.PI * 2,
      b = a + (Math.PI * 2) / N,
      m = (a + b) / 2,
      flat = Math.cos(Math.PI / N),
      p = [],
      quad = (q0, q1, q2, q3) => p.push(...q0, ...q1, ...q2, ...q1, ...q3, ...q2),
      ks = [0.07, 0.4, 0.72, 1];
    for (let k = 0; k < 3; k++)
      for (const [s, t] of [
        [a, m],
        [m, b],
      ]) {
        const w = (q, k0) => at(q, k0 * (q === m ? flat : 1), q === m ? 0.035 * k0 : 0);
        quad(w(s, ks[k]), w(t, ks[k]), w(s, ks[k + 1]), w(t, ks[k + 1]));
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    out.add(g.translate(x, y, z), c.clone().multiplyScalar(i % 2 ? 0.93 : 1));
    // hanging edge, a little scalloped
    const v = [],
      e0 = at(a, 1),
      e1 = at(m, flat, 0.035),
      e2 = at(b, 1),
      down = (q, d) => [q[0] * 1.005, q[1] - d, q[2] * 1.005];
    for (const [s, t, d0, d1] of [
      [e0, e1, 0.13, 0.19],
      [e1, e2, 0.19, 0.13],
    ])
      v.push(...s, ...t, ...down(s, d0), ...t, ...down(t, d1), ...down(s, d0));
    const h = new THREE.BufferGeometry();
    h.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    h.computeVertexNormals();
    out.add(h.translate(x, y, z), c.clone().multiplyScalar(0.8));
    if (!LOW) {
      const q = at(a, 0.98, 0.02);
      out.rod([x, y + 0.56, z], [x + q[0], y + q[1], z + q[2]], 0.009, '#a99a80', 0.009, 4);
      out.rod([x, y - 0.12, z], [x + q[0] * 0.5, y + at(a, 0.5)[1] - 0.02, z + q[2] * 0.5], 0.008, '#a99a80', 0.008, 4);
    }
  }
  out
    .add(new THREE.ConeGeometry(0.24, 0.11, N, 1, true).rotateY(-turn).translate(x, y + 0.66, z), cloth)
    .ball(0.035, x, y + 0.73, z, '#8d7a5c', 8);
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
        .cyl(0.27, 0.3, 0.07, tx, KERB + 0.035, tz, '#5b5e60', 16);
      parasol(all, tx, KERB + 2.28, tz, a, cloth);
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
