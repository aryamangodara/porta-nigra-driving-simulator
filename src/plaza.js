// The sunken square round the Porta Nigra, from surveyed positions: stone blocks, retaining wall, steps, palms, flower bed, bronzes.
import * as THREE from 'three';
import { Parts } from './parts.js';
import { toWorld, THETA } from './porta.js';
import { height, rigid } from './terrain.js';
import { KERB } from './city.js';
import { LOW } from './quality.js';
import { rng } from './util.js';

export function buildPlaza(scene, map, T, surf) {
  const P = new Parts(true),
    G = new Parts(),
    B = new Parts(),
    colliders = [],
    poles = [],
    r = rng(23),
    RY = -THETA;
  const block = (g, x, y, z, ry, c, to = P) => to.add(g.rotateY(ry).translate(x, y, z), c),
    gy = (x, z) => height(x, z) + KERB;
  // rows of cut sandstone blocks flanking the walkway
  for (const f of map.furniture)
    if (f.k === 'block') {
      const [x, z] = f.p,
        y = gy(x, z),
        w = 0.78 + r() * 0.22,
        h = 0.62 + r() * 0.25,
        ry = RY + (r() - 0.5) * 0.12,
        c = ['#b8a88e', '#a89a84', '#c4b498'][Math.floor(r() * 3)];
      block(new THREE.BoxGeometry(w + 0.24, 0.34, w + 0.24), x, y + 0.1, z, ry, '#9c8f7c');
      block(new THREE.BoxGeometry(w, h, w), x, y + 0.24 + h / 2, z, ry, c);
      poles.push([x, z, 0.6]);
    }
  // retaining wall between the square and the street above, with a handrail
  for (const b of map.barriers)
    if (b.k === 'wall')
      for (let i = 1; i < b.p.length; i++) {
        const a = b.p[i - 1],
          c = b.p[i],
          L = Math.hypot(c[0] - a[0], c[1] - a[1]),
          mx = (a[0] + c[0]) / 2,
          mz = (a[1] + c[1]) / 2;
        if (Math.hypot(mx, mz) > 68 || (mz < -20 && mx > 45)) continue;
        const n = Math.max(1, Math.round(L / 3)),
          nx = (c[1] - a[1]) / L,
          nz = -(c[0] - a[0]) / L;
        for (let k = 0; k < n; k++) {
          const at = (t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t],
            p = at(k / n),
            q = at((k + 1) / n),
            m = at((k + 0.5) / n),
            s1 = surf(m[0] + nx, m[1] + nz),
            s2 = surf(m[0] - nx, m[1] - nz);
          if (surf(...m) === 1 || (s1 === 1 && s2 === 1)) continue;
          const hi = Math.max(...[-3, 3].map((o) => height(m[0] + nx * o, m[1] + nz * o))) + 0.5,
            lo = Math.min(...[-3, 0, 3].map((o) => height(m[0] + nx * o, m[1] + nz * o))) - 0.4,
            ry = -Math.atan2(c[1] - a[1], c[0] - a[0]),
            l = L / n;
          block(new THREE.BoxGeometry(l + 0.05, hi - lo, 0.4), m[0], (hi + lo) / 2, m[1], ry, '#b4a68e');
          block(new THREE.BoxGeometry(l + 0.08, 0.14, 0.54), m[0], hi + 0.07, m[1], ry, '#8f887c');
          B.rod([p[0], hi + 0.95, p[1]], [q[0], hi + 0.95, q[1]], 0.025, '#4a5054').rod(
            [p[0], hi, p[1]],
            [p[0], hi + 0.95, p[1]],
            0.022,
            '#4a5054',
          );
          colliders.push([...p, ...q]);
        }
      }
  // six steps from Simeonstrasse down to the square
  {
    const top = height(...toWorld(17.5, 24)) + KERB,
      bot = height(...toWorld(11.6, 24)) + KERB,
      n = 7;
    for (let i = 0; i < n; i++) {
      const u = 16.6 - i * 0.62,
        y = top + ((bot - top) * i) / n,
        [x, z] = toWorld(u, 23.2);
      block(new THREE.BoxGeometry(0.66, 1.1, 8.4), x, y - 0.55, z, RY, i % 2 ? '#8d8b88' : '#9a9894');
    }
    for (const v of [19.2, 23.2, 27.2]) {
      const a = toWorld(16.8, v),
        b = toWorld(12.6, v);
      B.rod([a[0], top + 0.95, a[1]], [b[0], bot + 1, b[1]], 0.026, '#6d7376')
        .rod([a[0], top, a[1]], [a[0], top + 0.95, a[1]], 0.024, '#6d7376')
        .rod([b[0], bot - 0.1, b[1]], [b[0], bot + 1, b[1]], 0.024, '#6d7376');
    }
    const e = [
      [12.2, 19],
      [17, 19],
      [17, 27.4],
      [12.2, 27.4],
    ].map((p) => toWorld(...p));
    e.forEach((p, i) => colliders.push([...p, ...e[(i + 1) % 4]]));
  }
  // three date palms in wooden tubs
  for (const [u, v, s] of [
    [23.5, -10.5, 1],
    [14.5, -14.6, 1.08],
    [8.4, -15.2, 0.8],
  ]) {
    const [x, z] = toWorld(u, v);
    if (surf(x, z) === 1) continue;
    const y = gy(x, z);
    poles.push([x, z, 0.85]);
    block(new THREE.BoxGeometry(1.45, 1.05, 1.45), x, y + 0.6, z, RY, '#6b3f26', G);
    for (const k of [0.25, 0.95]) block(new THREE.BoxGeometry(1.5, 0.08, 1.5), x, y + k, z, RY, '#33291f', G);
    for (let i = 0; i < 9; i++)
      G.add(
        new THREE.CylinderGeometry(0.3 * s, 0.24 * s, 0.24, 14).translate(x, y + 1.2 + i * 0.21 * s, z),
        i % 2 ? '#6e5a41' : '#85704f',
      );
    const N = LOW ? 22 : 44,
      ty = y + 1.2 + 1.9 * s;
    for (let i = 0; i < N; i++) {
      const a = i * 2.4,
        up = 1.15 - (i / N) * 1.25,
        L = (1.9 + r() * 0.5) * s,
        pts = [],
        M = 9;
      for (let k = 0; k <= M; k++) {
        const t = k / M,
          d = L * t * Math.cos(up * (1 - t * 0.5)),
          h = L * t * Math.sin(up) - 1.05 * s * t * t;
        pts.push([x + Math.cos(a) * d, ty + h, z + Math.sin(a) * d]);
      }
      const v3 = [],
        sx = -Math.sin(a),
        sz = Math.cos(a);
      for (let k = 0; k < M; k++) {
        const p = pts[k],
          q = pts[k + 1],
          w = 0.42 * s * Math.sin(Math.PI * (0.12 + (k / M) * 0.8));
        for (const e of [-1, 1])
          for (const o of [0, 0.5]) {
            const f = (t) => p.map((c, j) => c + (q[j] - c) * t),
              a0 = f(o),
              a1 = f(o + 0.22),
              tip = f(o + 0.55);
            v3.push(...a0, ...a1, tip[0] + sx * e * w, tip[1] - w * 0.35, tip[2] + sz * e * w);
          }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v3, 3));
      g.computeVertexNormals();
      G.add(g, i % 3 ? '#5e7f3a' : '#7b9a48');
    }
  }
  // flower bed along the street, in front of the east tower
  {
    const n = LOW ? 260 : 900,
      C = ['#d9382e', '#f0b429', '#e8e4da', '#c04a86', '#e8702a', '#7a4fa0'];
    for (let i = 0; i < n; i++) {
      const u = 10.5 + r() * 15,
        v = -13.6 - r() * 3 + (u - 18) * 0.22,
        [x, z] = toWorld(u, v);
      if (surf(x, z) !== 4 && surf(x, z) !== 2) continue;
      const y = height(x, z) + KERB;
      G.add(
        new THREE.IcosahedronGeometry(0.13 + r() * 0.07, 0).scale(1, 0.8, 1).translate(x, y + 0.08, z),
        i % 2 ? '#4a6f2c' : '#5d8237',
      );
      if (i % 2)
        G.add(
          new THREE.IcosahedronGeometry(0.075, 0).translate(x, y + 0.23 + r() * 0.06, z),
          C[Math.floor((u - 10) / 1.3) % 6],
        );
    }
  }
  // bronze touch models of the gate and of Roman Trier, and the Marcus Aurelius memorial
  const BZ = '#6d5232',
    table = (u, v, f) => {
      const [x, z] = toWorld(u, v),
        y = gy(x, z);
      block(new THREE.BoxGeometry(1.1, 0.85, 1.1), x, y + 0.42, z, RY, '#8f8878');
      block(new THREE.BoxGeometry(1.05, 0.05, 1.05), x, y + 0.87, z, RY, BZ, B);
      f(x, y + 0.9, z);
      poles.push([x, z, 0.75]);
    };
  table(-0.95, -17.6, (x, y, z) => {
    for (const [u, w, h] of [
      [-0.3, 0.2, 0.36],
      [0.3, 0.2, 0.28],
      [0, 0.45, 0.26],
    ]) {
      const [a, b] = toWorld(u, 0);
      block(new THREE.BoxGeometry(w, h, 0.34), x + a, y + h / 2, z + b, RY, BZ, B);
    }
  });
  table(-17.9, 39.4, (x, y, z) => {
    for (let i = 0; i < 40; i++)
      block(
        new THREE.BoxGeometry(0.06 + r() * 0.08, 0.04 + r() * 0.06, 0.06 + r() * 0.08),
        x + (r() - 0.5) * 0.85,
        y + 0.03,
        z + (r() - 0.5) * 0.85,
        r(),
        BZ,
        B,
      );
  });
  {
    const [x, z] = toWorld(7.5, 40),
      y = gy(x, z),
      H = new Parts(),
      cap = (a, b, c, d) => H.rod(a, b, c, BZ, d ?? c, 18);
    H.add(new THREE.SphereGeometry(0.42, 24, 16).scale(1.75, 1, 0.9).translate(0, 1.45, 0), BZ);
    cap([0.5, 1.65, 0], [0.98, 2.35, 0], 0.26, 0.17);
    H.add(new THREE.SphereGeometry(0.18, 18, 12).scale(1.75, 1, 0.8).rotateZ(-0.6).translate(1.15, 2.36, 0), BZ);
    for (const [a, s, k] of [
      [0.5, 0.2, 0.35],
      [0.5, -0.2, -0.05],
      [-0.5, 0.2, -0.15],
      [-0.5, -0.2, 0.12],
    ]) {
      cap([a, 1.2, s], [a + k, 0.62, s], 0.13, 0.08);
      cap([a + k, 0.62, s], [a + k * 0.7, 0, s], 0.075, 0.06);
    }
    cap([-0.68, 1.6, 0], [-1, 0.8, 0], 0.09, 0.03);
    cap([-0.05, 1.8, 0], [0, 2.45, 0], 0.22, 0.25);
    H.ball(0.15, 0.03, 2.72, 0, BZ, 18);
    for (const s of [-1, 1]) {
      cap([0, 1.85, s * 0.2], [0.25, 1.15, s * 0.44], 0.11, 0.07);
    }
    cap([0.02, 2.4, -0.22], [0.6, 2.62, -0.32], 0.07, 0.05);
    cap([0.02, 2.4, 0.22], [0.3, 2, 0.28], 0.07, 0.05);
    block(new THREE.BoxGeometry(2.6, 0.9, 1.3), x, y + 0.45, z, RY, '#a3998a');
    H.at(B, x, y + 0.9, z, RY);
    const e = [
      [-1.3, -0.65],
      [1.3, -0.65],
      [1.3, 0.65],
      [-1.3, 0.65],
    ].map(([a, b]) => {
      const [i, j] = toWorld(a, b);
      return [x + i, z + j];
    });
    e.forEach((p, i) => colliders.push([...p, ...e[(i + 1) % 4]]));
  }
  const st = { map: T.sandstone.map.clone(), normalMap: T.sandstone.normalMap.clone() };
  for (const t of Object.values(st)) {
    t.repeat.set(0.3, 0.3);
    t.needsUpdate = true;
  }
  for (const m of [
    P.mesh({ ...st, roughness: 0.95 }),
    G.mesh({ side: THREE.DoubleSide }),
    B.mesh({ roughness: 0.42, metalness: 0.55, side: THREE.DoubleSide }),
  ])
    scene.add(rigid(m));
  return { colliders, poles };
}
