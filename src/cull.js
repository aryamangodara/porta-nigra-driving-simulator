// Keeps a big map light: long meshes are cut into tiles, and tiles that are far away are not drawn at all.
import * as THREE from 'three';
import { LOW } from './quality.js';

const TILE = 170,
  M = new THREE.Matrix4();

/** Sorts triangles into square tiles. Returns { "i:j": [first vertex of each triangle's place in the index] }. */
function cells(g) {
  const p = g.attributes.position.array,
    n = g.attributes.position.itemSize,
    idx = g.index?.array,
    count = idx ? idx.length : g.attributes.position.count,
    out = new Map();
  for (let i = 0; i < count; i += 3) {
    let x = 0,
      z = 0;
    for (let k = i; k < i + 3; k++) {
      const v = (idx ? idx[k] : k) * n;
      x += p[v];
      z += p[v + 2];
    }
    const key = Math.floor(x / 3 / TILE) + ':' + Math.floor(z / 3 / TILE);
    (out.get(key) ?? out.set(key, []).get(key)).push(i);
  }
  return out;
}
/** One geometry per tile, each with only the corners it needs. */
export function cutGeometry(g) {
  const idx = g.index?.array,
    attrs = Object.entries(g.attributes),
    out = [];
  for (const tris of cells(g).values()) {
    const seen = new Map(),
      index = new Uint32Array(tris.length * 3);
    tris.forEach((t, i) => {
      for (let k = 0; k < 3; k++) {
        const v = idx ? idx[t + k] : t + k;
        let n = seen.get(v);
        if (n === undefined) seen.set(v, (n = seen.size));
        index[i * 3 + k] = n;
      }
    });
    const q = new THREE.BufferGeometry();
    for (const [name, a] of attrs) {
      const s = a.itemSize,
        arr = new a.array.constructor(seen.size * s);
      for (const [v, n] of seen) for (let j = 0; j < s; j++) arr[n * s + j] = a.array[v * s + j];
      q.setAttribute(name, new THREE.BufferAttribute(arr, s, a.normalized));
    }
    // without shared corners the plain list is smaller, and it can still be welded later
    if (idx) q.setIndex(new THREE.BufferAttribute(seen.size < 65536 ? new Uint16Array(index) : index, 1));
    out.push(q);
  }
  return out;
}

/**
 * Cuts every still mesh that spans several tiles. The mesh itself stays in the scene as the empty parent of its tiles,
 * so whoever holds it can go on showing and hiding it or changing its material.
 */
export function cutUp(scene) {
  const big = [];
  scene.traverse((o) => {
    if (!o.isMesh || !o.frustumCulled || o.isSkinnedMesh || o.children.length) return;
    for (let q = o; q; q = q.parent) if (q.userData.moves || q.userData.whole) return;
    if (o.isInstancedMesh) {
      if (o.instanceMatrix.usage !== THREE.StaticDrawUsage) return;
      if (!o.boundingSphere) o.computeBoundingSphere();
      if (o.count > 8 && o.boundingSphere.radius > TILE * 0.9) big.push(o);
      return;
    }
    if (Object.values(o.geometry.attributes).some((a) => a.usage !== THREE.StaticDrawUsage)) return;
    o.geometry.computeBoundingSphere();
    if (o.geometry.boundingSphere.radius > TILE * 0.9 && !Array.isArray(o.material)) big.push(o);
  });
  for (const o of big) {
    const same = (m) => {
      for (const k of ['castShadow', 'receiveShadow', 'renderOrder', 'customDepthMaterial']) if (o[k]) m[k] = o[k];
      Object.assign(m.userData, o.userData);
      m.layers.mask = o.layers.mask;
      o.add(m);
    };
    if (o.isInstancedMesh) {
      const by = new Map();
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, M);
        const k = Math.floor(M.elements[12] / TILE) + ':' + Math.floor(M.elements[14] / TILE);
        (by.get(k) ?? by.set(k, []).get(k)).push(i);
      }
      const c = new THREE.Color();
      for (const list of by.values()) {
        const m = new THREE.InstancedMesh(o.geometry, o.material, list.length);
        list.forEach((i, n) => {
          o.getMatrixAt(i, M);
          m.setMatrixAt(n, M);
          if (o.instanceColor) {
            o.getColorAt(i, c);
            m.setColorAt(n, c);
          }
        });
        m.computeBoundingSphere();
        same(m);
      }
      o.count = 0;
    } else {
      for (const g of cutGeometry(o.geometry)) same(new THREE.Mesh(g, o.material));
      // empty, but with the same kinds of data: otherwise it would ask for a shader of its own
      const none = new THREE.BufferGeometry();
      for (const [k, q] of Object.entries(o.geometry.attributes))
        none.setAttribute(k, new THREE.BufferAttribute(new q.array.constructor(0), q.itemSize, q.normalized));
      o.geometry = none;
    }
    o.userData.cut = true;
    o.layers.mask = 0; // on no layer: passed over, while its tiles are drawn
    o.frustumCulled = false;
  }
  return big.length;
}

/** How far small and large things are drawn, in metres; userData.reach sets it for one object and all below it. */
const NEAR = LOW ? 210 : 330,
  FAR = LOW ? 430 : 720,
  MIRRORED = LOW ? 160 : 380,
  WET = 1 << 6; // the layer of the river's reflections, see river.js
export class Reach {
  constructor(scene) {
    this.list = [];
    this.at = null;
    const box = new THREE.Sphere();
    scene.updateMatrixWorld();
    const add = (o, reach) => {
      reach = o.userData.reach ?? reach;
      if (o.userData.moves) return;
      if (o.isMesh && o.frustumCulled && reach !== Infinity) {
        if (o.isInstancedMesh && !o.boundingSphere) o.computeBoundingSphere();
        if (!o.isInstancedMesh && !o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        box.copy(o.boundingSphere ?? o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
        if (Number.isFinite(box.radius)) {
          const r = box.radius + (reach ?? (box.radius > 40 ? FAR : NEAR));
          // seen in the river: a shorter way, the waves blur what is far anyway
          this.list.push([
            o,
            box.center.x,
            box.center.z,
            r,
            o.layers.mask & WET ? Math.min(r, box.radius + MIRRORED) : 0,
          ]);
        }
      }
      for (const c of o.children) add(c, reach);
    };
    add(scene);
  }
  /** Works through layer 0, so shadows, mirrors and `visible` stay in other hands. */
  update(x, z) {
    if (this.at && Math.hypot(this.at[0] - x, this.at[1] - z) < 12) return;
    this.at = [x, z];
    for (const [o, a, b, r, m] of this.list) {
      const dx = a - x,
        dz = b - z;
      if (dx * dx + dz * dz < r * r) o.layers.mask |= 1;
      else o.layers.mask &= ~1;
      if (m) o.layers.mask = dx * dx + dz * dz < m * m ? o.layers.mask | WET : o.layers.mask & ~WET;
    }
  }
}
