// Pigeons on the squares.
import * as THREE from 'three';
import { Parts } from './parts.js';
import { KERB } from './city.js';
import { Q } from './quality.js';

/** Pigeons peck about on the squares and burst into the air when the car comes close. */
export class Pigeons {
  constructor(scene, homes, n = Q.birds) {
    const B = new Parts();
    B.add(new THREE.SphereGeometry(0.085, 12, 8).scale(1.55, 0.95, 0.9).translate(0, 0.14, 0), '#7f858d')
      .ball(0.045, 0.14, 0.25, 0, '#5d6470', 10)
      .rod([0.09, 0.17, 0], [0.13, 0.24, 0], 0.035, '#5c6a6c')
      .box(0.14, 0.02, 0.07, -0.18, 0.14, 0, '#4d525a')
      .box(0.03, 0.012, 0.012, 0.19, 0.245, 0, '#c9a24a');
    for (const s of [-0.03, 0.03]) B.rod([0, 0, s], [0, 0.09, s], 0.006, '#b5523f', 0.006, 5);
    const W = new Parts();
    W.add(new THREE.BoxGeometry(0.15, 0.012, 0.24).translate(-0.02, 0, 0.12), '#8d939b').box(
      0.09,
      0.013,
      0.1,
      -0.05,
      0,
      0.28,
      '#3f444b',
    );
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
      I = (g) => {
        const m = new THREE.InstancedMesh(g, mat, n);
        m.castShadow = true;
        m.userData.moves = true;
        m.frustumCulled = false;
        scene.add(m);
        return m;
      };
    this.b = I(B.geometry());
    this.w = [I(W.geometry()), I(W.geometry())];
    this.o = new THREE.Object3D();
    this.q = new THREE.Object3D();
    this.o.add(this.q);
    this.list = Array.from({ length: n }, (_, i) => {
      const h = homes[i % homes.length];
      return {
        h,
        x: h[0] + (Math.random() - 0.5) * 9,
        z: h[1] + (Math.random() - 0.5) * 9,
        y: 0,
        a: Math.random() * 6,
        up: 0,
        ph: Math.random() * 6,
        vx: 0,
        vz: 0,
      };
    });
    this.t = 0;
  }
  /** Returns how many took off in this step, and where: { n, x, z }. */
  update(dt, car, surf) {
    this.t += dt;
    const up = (this.took ??= { n: 0, x: 0, z: 0 });
    up.n = 0;
    const { o, q } = this;
    this.list.forEach((p, i) => {
      const dx = p.x - car.x,
        dz = p.z - car.z,
        d = Math.hypot(dx, dz),
        v = Math.hypot(car.vx, car.vz);
      if (!p.up && d < 4 + v * 0.55 && v > 1) {
        p.up = 5 + Math.random() * 3;
        up.n++;
        up.x = p.x;
        up.z = p.z;
        const a = Math.atan2(dz, dx) + (Math.random() - 0.5) * 1.2;
        p.vx = Math.cos(a) * 5.5;
        p.vz = Math.sin(a) * 5.5;
      }
      if (p.up) {
        p.up = Math.max(0, p.up - dt);
        const back = p.up < 3.2;
        if (back) {
          const hx = p.h[0] + Math.cos(i) * 3.5 - p.x,
            hz = p.h[1] + Math.sin(i) * 3.5 - p.z,
            l = Math.hypot(hx, hz) || 1;
          p.vx += ((hx / l) * 6 - p.vx) * dt * 2;
          p.vz += ((hz / l) * 6 - p.vz) * dt * 2;
          if (l > 3) p.up = Math.max(p.up, 0.6);
          p.y += ((l > 9 ? 6 : l * 0.4) - p.y) * dt * 1.8;
        } else p.y += (6.5 - p.y) * dt * 0.9;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.a = Math.atan2(p.vz, p.vx);
        if (!p.up) p.y = 0;
      } else if (Math.sin(this.t * 0.5 + p.ph * 3) > 0.2) {
        p.a += Math.sin(this.t * 1.3 + p.ph) * dt * 1.5;
        const nx = p.x + Math.cos(p.a) * 0.22 * dt,
          nz = p.z + Math.sin(p.a) * 0.22 * dt;
        if (Math.hypot(nx - p.h[0], nz - p.h[1]) < 8) {
          p.x = nx;
          p.z = nz;
        } else p.a += 2 * dt;
      }
      const fly = p.y > 0.05,
        s = surf(p.x, p.z);
      o.position.set(p.x, p.y + (s === 1 ? 0 : KERB), p.z);
      o.rotation.set(0, -p.a, fly ? 0 : -Math.max(0, Math.sin(this.t * 5 + p.ph)) * 0.5, 'YZX');
      q.position.set(0, 0, 0);
      q.rotation.set(0, 0, 0);
      q.scale.set(1, 1, 1);
      o.updateMatrixWorld(true);
      this.b.setMatrixAt(i, o.matrixWorld);
      const f = fly ? Math.sin(this.t * 34 + p.ph) * 0.9 : 1.45;
      this.w.forEach((w, k) => {
        q.position.set(0, 0.17, k ? -0.05 : 0.05);
        q.rotation.set(fly ? (k ? f : -f) : k ? -1.45 : 1.45, 0, 0);
        q.scale.set(1, 1, k ? -1 : 1);
        o.updateMatrixWorld(true);
        w.setMatrixAt(i, q.matrixWorld);
      });
    });
    this.b.instanceMatrix.needsUpdate =
      this.w[0].instanceMatrix.needsUpdate =
      this.w[1].instanceMatrix.needsUpdate =
        true;
    return up;
  }
}
