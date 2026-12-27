// GPU particles: tyre smoke, wet spray, dust, boost flames, sparks and falling leaves.
import * as THREE from 'three';
import { uTerrain, glsl } from './terrain.js';
import { Q } from './quality.js';

/** Ring buffer of soft sprites, simulated in the vertex shader. */
export class Particles {
  constructor(scene, n = Q.particles) {
    this.n = n;
    this.i = 0;
    this.t = 0;
    this.due = {};
    const g = new THREE.BufferGeometry(),
      A = (k, s) => {
        const a = new THREE.BufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(k, a);
        return a;
      };
    this.a = { position: A('position', 3), vel: A('vel', 4), look: A('look', 4), life: A('life', 4) };
    for (let i = 0; i < n; i++) this.a.life.setXYZW(i, -99, 1, 0, 0);
    this.u = { t: { value: 0 }, h: { value: 800 }, light: { value: 1 }, uTerrain };
    this.m = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: this.u,
        vertexShader: `${glsl || 'float terrainH(vec2 p){return 0.;}'} attribute vec4 vel, look, life; uniform float t, h; varying vec4 vC; varying float vS; void main(){ float a = (t - life.x) / life.y; if (a < 0. || a > 1.) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; } float s = a * life.y; vec3 p = position + vel.xyz * (vel.w > 0. ? (1. - exp(-vel.w * s)) / vel.w : s); p.y += .5 * life.z * s * s; p.y = max(p.y, .03) + terrainH(p.xz); vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = min(420., life.w * (1. + (life.z >= 0. ? 3.2 * a : 0.)) * h / max(.3, -v.z)); vS = step(1.5, look.r); vC = vec4(look.rgb, look.a * (life.z < 0. ? 1. - a * a : (1. - a) * smoothstep(0., .08, a)) * smoothstep(.3, 1.4, -v.z)); }`,
        fragmentShader: `uniform float light; varying vec4 vC; varying float vS; void main(){ float d = length(gl_PointCoord - .5) * 2.; float k = vC.a * (1. - smoothstep(mix(.1, .3, vS), 1., d)); if (k < .004) discard; gl_FragColor = vec4(vC.rgb * mix(light, 1., vS), k); }`,
      }),
    );
    this.m.frustumCulled = false;
    this.m.renderOrder = 5;
    scene.add(this.m);
  }
  emit(x, y, z, vx, vy, vz, drag, r, g, b, al, life, grav, size) {
    const i = this.i,
      a = this.a;
    this.i = (i + 1) % this.n;
    a.position.setXYZ(i, x, y, z);
    a.vel.setXYZW(i, vx, vy, vz, drag);
    a.look.setXYZW(i, r, g, b, al);
    a.life.setXYZW(i, this.t, life, grav, size);
    this.dirty = true;
  }
  rate(k, dt, n) {
    const v = (this.due[k] ?? 0) + n * dt,
      c = Math.floor(v);
    this.due[k] = v - c;
    return c;
  }
  update(dt, car, surf, rain, wet, dark, pxH) {
    this.t += dt;
    this.u.t.value = this.t;
    this.u.h.value = pxH;
    this.u.light.value = dark;
    const [c, s] = car.fwd,
      R = Math.random,
      v = Math.hypot(car.vx, car.vz),
      k = this.n / 900;
    for (const o of [-0.77, 0.77]) {
      const x = car.x - c * car.b - s * o,
        z = car.z - s * car.b + c * o,
        g = surf(x, z),
        y = car.heave;
      if (car.slip > 0.4 && v > 3 && (g === 1 || g === 2 || g === 3) && wet < 0.3)
        for (let i = this.rate('s' + o, dt, 46 * k * car.slip); i-- > 0;)
          this.emit(
            x + (R() - 0.5) * 0.3,
            y + 0.12,
            z + (R() - 0.5) * 0.3,
            car.vx * 0.22 + (R() - 0.5) * 1.6,
            0.5 + R() * 0.7,
            car.vz * 0.22 + (R() - 0.5) * 1.6,
            1.6,
            0.74,
            0.74,
            0.75,
            0.2 + car.slip * 0.16,
            1.3 + R() * 0.8,
            0.25,
            0.55,
          );
      if ((g === 4 || g === 6 || g === 0) && v > 4 && wet < 0.3)
        for (let i = this.rate('d' + o, dt, 26 * k * Math.min(1, v / 14)); i-- > 0;)
          this.emit(
            x,
            y + 0.1,
            z,
            car.vx * 0.3 + (R() - 0.5),
            0.7 + R(),
            car.vz * 0.3 + (R() - 0.5),
            1.3,
            0.5,
            0.42,
            0.31,
            0.3,
            1 + R() * 0.7,
            0.1,
            0.5,
          );
      if (wet > 0.25 && v > 6)
        for (let i = this.rate('w' + o, dt, 60 * k * Math.min(1, v / 20) * wet); i-- > 0;)
          this.emit(
            x,
            y + 0.15,
            z,
            car.vx * 0.45 + (R() - 0.5) * 1.8,
            0.9 + R() * 1.3,
            car.vz * 0.45 + (R() - 0.5) * 1.8,
            1.8,
            0.68,
            0.72,
            0.76,
            0.17,
            0.55 + R() * 0.4,
            0.05,
            0.42,
          );
      if (car.boosting)
        for (let i = this.rate('b' + o, dt, 50 * k); i-- > 0;)
          this.emit(
            car.x - c * 2.1 - s * o * 0.7,
            y + 0.3,
            car.z - s * 2.1 + c * o * 0.7,
            car.vx * 0.7 - c * 3,
            0.2,
            car.vz * 0.7 - s * 3,
            3,
            9,
            3.2 + R() * 2,
            0.8,
            0.8,
            0.22,
            -0.5,
            0.1,
          );
    }
    if (car.hitForce > 1.6) {
      const [hx, hz] = car.hitAt ?? [car.x + c * 2, car.z + s * 2];
      for (let i = 0; i < Math.min(40, car.hitForce * 5) * Math.max(0.4, k); i++)
        this.emit(
          hx,
          0.45 + R() * 0.3,
          hz,
          car.vx * 0.3 + (R() - 0.5) * 7,
          1 + R() * 4,
          car.vz * 0.3 + (R() - 0.5) * 7,
          0.5,
          14,
          7 + R() * 3,
          2,
          1,
          0.35 + R() * 0.5,
          -9.8,
          0.045,
        );
    }
    if (rain < 0.1)
      for (let i = this.rate('leaf', dt, 5 * k); i-- > 0;) {
        const a = R() * 6.28,
          d = 6 + R() * 26;
        this.emit(
          car.x + Math.cos(a) * d,
          4 + R() * 5,
          car.z + Math.sin(a) * d,
          0.7 + R() * 0.7,
          -0.75,
          0.3 + (R() - 0.5),
          0,
          0.5 + R() * 0.2,
          0.33 + R() * 0.1,
          0.09,
          0.9,
          6.5,
          -0.0001,
          0.09,
        );
      }
    if (this.dirty) {
      for (const q of Object.values(this.a)) q.needsUpdate = true;
      this.dirty = false;
    }
  }
}
