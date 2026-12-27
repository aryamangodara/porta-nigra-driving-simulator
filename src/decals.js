// Road decals (cracks, covers, drains, oil, repairs, leaves, tyre marks) and advertising columns.
import * as THREE from 'three';
import { Soup, rng, pick } from './util.js';
import { Parts } from './parts.js';
import { KERB } from './city.js';
import { Q } from './quality.js';

export function buildDecals(scene, map, surf, solid) {
  const S = 256,
    N = 4,
    cv = Object.assign(document.createElement('canvas'), { width: S * N, height: S * N }),
    x = cv.getContext('2d'),
    r = rng(404),
    poles = [];
  const cell = (i, f) => {
    x.save();
    x.translate((i % N) * S + S / 2, Math.floor(i / N) * S + S / 2);
    x.beginPath();
    x.rect(-S / 2 + 2, -S / 2 + 2, S - 4, S - 4);
    x.clip();
    f();
    x.restore();
  };
  const crack = (a, l, w, d) => {
    x.beginPath();
    let px = (-Math.cos(a) * l) / 2,
      py = (-Math.sin(a) * l) / 2;
    x.moveTo(px, py);
    for (let i = 0; i < 16; i++) {
      a += (r() - 0.5) * 0.9;
      px += (Math.cos(a) * l) / 15;
      py += (Math.sin(a) * l) / 15;
      x.lineTo(px, py);
      if (d && r() < 0.3) {
        x.save();
        x.translate(px, py);
        crack(a + (r() < 0.5 ? 1 : -1), l * 0.3, w * 0.6, d - 1);
        x.restore();
        x.moveTo(px, py);
      }
    }
    x.lineWidth = w;
    x.strokeStyle = 'rgba(12,11,10,.8)';
    x.stroke();
  };
  for (let i = 0; i < 4; i++) cell(i, () => crack(r() * 6, 220, 3.2, i < 2 ? 1 : 0));
  for (const i of [4, 5])
    cell(i, () => {
      x.fillStyle = '#4c4a47';
      x.beginPath();
      x.arc(0, 0, 92, 0, 7);
      x.fill();
      x.lineWidth = 7;
      x.strokeStyle = '#262524';
      x.stroke();
      x.fillStyle = '#343331';
      if (i === 4)
        for (let a = -4; a <= 4; a++)
          for (let b = -4; b <= 4; b++) {
            if (Math.hypot(a, b) < 4.3) x.fillRect(a * 18 - 6, b * 18 - 6, 12, 12);
          }
      else {
        for (let k = 0; k < 8; k++) {
          x.rotate(Math.PI / 4);
          x.fillRect(16, -5, 58, 10);
        }
        x.font = '700 22px Arial';
        x.textAlign = 'center';
        x.fillStyle = '#6a6763';
        x.fillText('TRIER', 0, 8);
      }
    });
  cell(6, () => {
    x.fillStyle = '#2a2a29';
    x.fillRect(-100, -60, 200, 120);
    x.fillStyle = '#0b0b0b';
    for (let i = 0; i < 9; i++) x.fillRect(-88 + i * 20, -48, 11, 96);
  }); // gully
  for (const i of [7, 8, 9])
    cell(i, () => {
      for (let k = 0; k < 9; k++) {
        const a = r() * 6,
          d = r() * 42,
          q = 22 + r() * 48,
          g = x.createRadialGradient(Math.cos(a) * d, Math.sin(a) * d, 2, Math.cos(a) * d, Math.sin(a) * d, q);
        g.addColorStop(0, `rgba(14,12,10,${0.22 + r() * 0.2})`);
        g.addColorStop(1, 'rgba(14,12,10,0)');
        x.fillStyle = g;
        x.fillRect(-128, -128, 256, 256);
      }
    });
  for (const i of [10, 11])
    cell(i, () => {
      x.fillStyle = 'rgba(28,28,29,.82)';
      x.beginPath();
      x.moveTo(-104, -70);
      x.lineTo(98, -76);
      x.lineTo(104, 66);
      x.lineTo(-96, 74);
      x.closePath();
      x.fill();
      x.lineWidth = 6;
      x.strokeStyle = 'rgba(8,8,8,.9)';
      x.stroke();
      for (let k = 0; k < 900; k++) {
        x.fillStyle = `rgba(${r() < 0.5 ? '90,88,84' : '8,8,8'},.35)`;
        x.fillRect(-98 + r() * 196, -68 + r() * 134, 2, 2);
      }
    }); // repair patch
  for (const i of [12, 13])
    cell(i, () => {
      for (let k = 0; k < 34; k++) {
        x.save();
        x.translate((r() - 0.5) * 210, (r() - 0.5) * 210);
        x.rotate(r() * 6);
        x.fillStyle = pick(r, ['#9c6b25', '#7c4a1c', '#b98a35', '#5e4a22']);
        x.beginPath();
        x.ellipse(0, 0, 9 + r() * 5, 5 + r() * 3, 0, 0, 7);
        x.fill();
        x.fillRect(8, -1, 9, 2);
        x.restore();
      }
    }); // leaves
  for (const i of [14, 15])
    cell(i, () => {
      for (const o of [-44, 44]) {
        const g = x.createLinearGradient(-128, 0, 128, 0);
        g.addColorStop(0, 'rgba(8,8,8,0)');
        g.addColorStop(0.3, 'rgba(8,8,8,.5)');
        g.addColorStop(0.75, 'rgba(8,8,8,.4)');
        g.addColorStop(1, 'rgba(8,8,8,0)');
        x.fillStyle = g;
        x.fillRect(-128, o - 9, 256, 18);
      }
    });
  const tiles = new Map(),
    put = (i, px, pz, a, w, h, y) => {
      const k = Math.floor(px / 130) + ':' + Math.floor(pz / 130),
        s = tiles.get(k) ?? tiles.set(k, new Soup()).get(k),
        c = Math.cos(a),
        n = Math.sin(a),
        P = (u, v) => [px + c * u * w - n * v * h, y, pz + n * u * w + c * v * h],
        u0 = (i % N) / N,
        v1 = 1 - Math.floor(i / N) / N,
        d = 1 / N;
      s.quad(
        P(-0.5, 0.5),
        P(0.5, 0.5),
        P(0.5, -0.5),
        P(-0.5, -0.5),
        [
          [u0, v1 - d],
          [u0 + d, v1 - d],
          [u0 + d, v1],
          [u0, v1],
        ],
        [1, 1, 1],
        [0, 0],
        [0, 1, 0],
      );
    };
  const roads = map.roads.filter((q) => q.nd && q.k !== 'service'),
    total = roads.reduce(
      (t, q) => t + q.p.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - q.p[i - 1][0], p[1] - q.p[i - 1][1]) : 0), 0),
      0,
    ),
    step = total / Q.decals;
  let count = 0,
    run = 4;
  for (const q of roads)
    for (let i = 1; i < q.p.length; i++) {
      const a = q.p[i - 1],
        b = q.p[i],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]),
        ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      for (; run < L; run += step * (0.4 + r() * 1.2)) {
        const o = (r() - 0.5) * (q.w - 1.4),
          px = a[0] + ((b[0] - a[0]) * run) / L - Math.sin(ang) * o,
          pz = a[1] + ((b[1] - a[1]) * run) / L + Math.cos(ang) * o;
        if (surf(px, pz) !== 1) continue;
        const t = r(),
          y = 0.008 + (count % 4) * 0.0008;
        count++;
        if (t < 0.36) {
          const s = 1.6 + r() * 2.6;
          put(Math.floor(r() * 4), px, pz, r() * 6.28, s, s, y);
        } else if (t < 0.5) put(4 + (r() < 0.4), px, pz, r() * 6, 1, 1, y);
        else if (t < 0.58) {
          const e = q.w / 2 - 0.35,
            gx = a[0] + ((b[0] - a[0]) * run) / L - Math.sin(ang) * e,
            gz = a[1] + ((b[1] - a[1]) * run) / L + Math.cos(ang) * e;
          if (surf(gx, gz) === 1) put(6, gx, gz, ang, 0.75, 0.62, y);
        } else if (t < 0.78) {
          const s = 0.9 + r() * 1.7;
          put(7 + Math.floor(r() * 3), px, pz, r() * 6, s, s * 1.3, y);
        } else if (t < 0.9) put(10 + (r() < 0.5), px, pz, ang, 2 + r() * 3, 1.3 + r() * 1.2, y);
        else put(14, px, pz, ang + (r() - 0.5) * 0.12, 5 + r() * 5, 3.4, y);
      }
      run -= L;
    }
  for (const t of map.trees.slice(0, Q.decals / 6)) {
    const px = t[0] + (r() - 0.5) * 6,
      pz = t[1] + (r() - 0.5) * 6,
      s = surf(px, pz);
    if (s === 5 || !s) continue;
    put(12 + (r() < 0.5), px, pz, r() * 6, 2.2, 2.2, (s === 1 ? 0 : KERB) + 0.012);
    count++;
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      roughness: 0.82,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -8,
    }),
    G = new THREE.Group();
  for (const s of tiles.values()) {
    const m = new THREE.Mesh(s.build(THREE), mat);
    m.receiveShadow = true;
    m.renderOrder = -1;
    G.add(m);
  }
  scene.add(G);

  // advertising columns with posters
  const pc = Object.assign(document.createElement('canvas'), { width: 1024, height: 512 }),
    p = pc.getContext('2d');
  p.fillStyle = '#cfc8b6';
  p.fillRect(0, 0, 1024, 512);
  [
    ['MOSEL', 'WEIN-FEST', '#5b1530', '#f3dfa8'],
    ['THEATER', 'TRIER', '#10203a', '#f4f1e8'],
    ['ALTSTADT', 'FEST', '#d9a21b', '#22190c'],
    ['ORGEL', 'IM DOM', '#e9e3d2', '#7d1c1c'],
  ].forEach(([a, b, bg, fg], i) => {
    p.fillStyle = bg;
    p.fillRect(i * 256 + 12, 26 + (i % 2) * 16, 232, 430);
    p.fillStyle = fg;
    p.beginPath();
    p.arc(i * 256 + 128, 190, 62, 0, 7);
    p.fill();
    p.font = '800 46px Georgia';
    p.textAlign = 'center';
    p.fillText(a, i * 256 + 128, 340, 210);
    p.fillText(b, i * 256 + 128, 400, 210);
  });
  const pt = new THREE.CanvasTexture(pc);
  pt.colorSpace = THREE.SRGBColorSpace;
  const C = new Parts(),
    spots = [];
  for (let k = 0; k < 4000 && spots.length < 9; k++) {
    const q = pick(r, map.roads),
      a = pick(r, q.p),
      px = a[0] + (r() - 0.5) * 16,
      pz = a[1] + (r() - 0.5) * 16;
    if (
      ![
        [0, 0],
        [2, 0],
        [-2, 0],
        [0, 2],
        [0, -2],
      ].every(([i, j]) => [2, 3].includes(surf(px + i, pz + j))) ||
      solid(px, pz, 1.4) ||
      spots.some((s) => Math.hypot(s[0] - px, s[1] - pz) < 90) ||
      Math.hypot(px, pz) < 45
    )
      continue;
    spots.push([px, pz]);
    poles.push([px, pz, 0.72]);
    C.cyl(0.78, 0.8, 0.35, px, KERB + 0.17, pz, '#5d6a62', 32)
      .cyl(0.85, 0.72, 0.18, px, KERB + 3.1, pz, '#46554c', 32)
      .add(
        new THREE.SphereGeometry(0.72, 32, 12, 0, 7, 0, 1.57).scale(1, 0.55, 1).translate(px, KERB + 3.18, pz),
        '#4e6055',
      )
      .ball(0.1, px, KERB + 3.66, pz, '#b08c3c');
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 0.7, 2.7, 40, 1, true).translate(px, KERB + 1.68, pz),
      new THREE.MeshStandardMaterial({ map: pt, roughness: 0.8 }),
    );
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
  if (spots.length) scene.add(C.mesh());
  return { count, poles };
}
