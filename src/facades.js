// Real depth for the house fronts: window surrounds, sills, shutters and flower boxes, instanced in small tiles.
import * as THREE from 'three';
import { Parts } from './parts.js';
import { LOW } from './quality.js';
import { rng } from './util.js';
import { rigid } from './terrain.js';
const TILE = 48,
  RANGE = LOW ? 85 : 115,
  SHADOW = 40; // window frames further away cast no visible shadow

/** Unit window: opening spans x -.5....5, y 0..1; scaled per instance. Colours multiply the instance tint. */
const GEO = () => {
  const W = '#fff',
    S = new Parts();
  for (const s of [-1, 1]) S.box(0.13, 1.12, 0.09, s * 0.575, 0.52, 0.045, W);
  S.box(1.34, 0.1, 0.11, 0, 1.06, 0.055, W)
    .box(1.5, 0.045, 0.2, 0, 1.13, 0.1, W)
    .box(1.5, 0.05, 0.2, 0, -0.035, 0.1, W);
  S.box(0.045, 1, 0.045, 0, 0.5, 0.02, W).box(1, 0.03, 0.045, 0, 0.7, 0.02, W);
  const P = new Parts();
  P.box(1.16, 0.045, 0.2, 0, -0.03, 0.1, W).box(1.1, 0.12, 0.1, 0, 1.06, 0.05, W).box(0.04, 1, 0.04, 0, 0.5, 0.02, W);
  const H = new Parts();
  for (const s of [-1, 1]) {
    H.box(0.44, 1.04, 0.035, s * 0.9, 0.5, 0.035, W);
    for (let i = 0; i < 9; i++) H.box(0.34, 0.045, 0.03, s * 0.9, 0.08 + i * 0.105, 0.06, '#cfcfcf');
  }
  const F = new Parts(),
    r = rng(4),
    BL = ['#d8315a', '#e8482c', '#f2f0ea', '#c23b8f'];
  F.box(1.1, 0.13, 0.19, 0, 0.05, 0.27, '#6b4a30');
  for (let i = 0; i < (LOW ? 14 : 34); i++)
    F.add(
      new THREE.IcosahedronGeometry(0.075, 0)
        .scale(0.9, 0.75, 1)
        .translate((r() - 0.5) * 1.05, 0.13 + r() * 0.12, 0.2 + r() * 0.2),
      i % 3 ? '#466f2e' : BL[i % 4],
    );
  return { old: S.geometry(), plain: P.geometry(), shutter: H.geometry(), flowers: F.geometry() };
};
export function buildFacades(scene, wins) {
  const geo = GEO(),
    mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    tiles = new Map(),
    o = new THREE.Object3D(),
    meshes = [];
  for (const w of wins) {
    const k = `${w.kind}:${Math.floor(w.x / TILE)}:${Math.floor(w.z / TILE)}`;
    (tiles.get(k) ?? tiles.set(k, []).get(k)).push(w);
  }
  for (const [k, list] of tiles) {
    const m = new THREE.InstancedMesh(geo[k.split(':')[0]], mat, list.length),
      c = new THREE.Color();
    list.forEach((w, i) => {
      o.position.set(w.x, w.y, w.z);
      o.rotation.set(0, Math.atan2(w.nx, w.nz), 0);
      o.scale.set(w.w, w.h, 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.setRGB(...w.c));
    });
    m.castShadow = !LOW;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    m.visible = false;
    rigid(m);
    scene.add(m);
    meshes.push(m);
  }
  return {
    count: wins.length,
    cull: (x, z) => {
      for (const m of meshes) {
        const b = m.boundingSphere;
        const d = Math.hypot(b.center.x - x, b.center.z - z) - b.radius;
        m.visible = d < RANGE;
        m.castShadow = !LOW && d < SHADOW;
      }
    },
  };
}
