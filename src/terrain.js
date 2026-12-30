// Real ground heights (laser scan, GeoBasis-DE / LVermGeoRP). The game is laid out on a flat plan; every vertex is
// lifted by the terrain under it on the GPU, and the same height field is available here for the car, camera and lights.
import * as THREE from 'three';
let below = [];
let H = null,
  X0 = 0,
  Z0 = 0,
  S = 2,
  W = 1,
  D = 1;
export async function loadTerrain(url) {
  const file = await fetch(url),
    b = await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
    n = new Float32Array(b, 0, 1)[0],
    head = new Float32Array(b, 4, n * 5),
    grids = [];
  for (let k = 0, at = 4 + n * 20; k < n; k++) {
    const [x0, z0, step, w, d] = head.subarray(k * 5),
      q = new Int16Array(b, at, w * d),
      h = new Float32Array(w * d);
    for (let i = 0, last = 0; i < q.length; i++) h[i] = (last += q[i]) / 100;
    grids.push([h, x0, z0, step, w, d]);
    at += w * d * 2;
  }
  [H, X0, Z0, S, W, D] = grids[0];
  below = grids.slice(1);
  patch();
}
const read = ([h, x0, z0, s, w, d], x, z) => {
  const u = Math.min(w - 1.001, Math.max(0, (x - x0) / s)),
    v = Math.min(d - 1.001, Math.max(0, (z - z0) / s)),
    i = Math.floor(u),
    j = Math.floor(v),
    a = u - i,
    b = v - j,
    k = j * w + i;
  return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + w] * (1 - a) + h[k + w + 1] * a) * b;
};
/** The ground below bridge number k (in the order of DECKS), where the height map holds the road on top. */
export const heightUnder = (k, x, z) => read(below[k], x, z);
export function height(x, z) {
  if (!H) return 0;
  return read([H, X0, Z0, S, W, D], x, z);
}
export const slope = (x, z) => [
  (height(x + 1.5, z) - height(x - 1.5, z)) / 3,
  (height(x, z + 1.5) - height(x, z - 1.5)) / 3,
];
const GLSL = () => `
#ifndef RIGID
#define TERRAIN_ON
uniform highp sampler2D uTerrain;
float terrainH(vec2 p) { return texture2D(uTerrain, ((p - vec2(${X0.toFixed(1)}, ${Z0.toFixed(1)})) / ${S.toFixed(1)} + .5) / vec2(${W.toFixed(1)}, ${D.toFixed(1)})).r; }
#endif
`;
export let glsl = '';
export const uTerrain = { value: null };
function patch() {
  const half = new Uint16Array(H.length);
  for (let i = 0; i < H.length; i++) half[i] = THREE.DataUtils.toHalfFloat(H[i]);
  const t = new THREE.DataTexture(half, W, D, THREE.RedFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  uTerrain.value = t;
  glsl = GLSL();
  const C = THREE.ShaderChunk;
  const local = 'vec4 tLoc = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\ntLoc = instanceMatrix * tLoc;\n#endif\n';
  C.project_vertex = C.project_vertex.replace(
    'gl_Position = projectionMatrix * mvPosition;',
    `#ifdef TERRAIN_ON\n{ ${local} mvPosition.xyz += (viewMatrix * vec4(0., terrainH((modelMatrix * tLoc).xz), 0., 0.)).xyz; }\n#endif\ngl_Position = projectionMatrix * mvPosition;`,
  );
  C.worldpos_vertex = C.worldpos_vertex.replace(
    'worldPosition = modelMatrix * worldPosition;',
    'worldPosition = modelMatrix * worldPosition;\n#ifdef TERRAIN_ON\nworldPosition.y += terrainH(worldPosition.xz);\n#endif',
  );
  if (!C.project_vertex.includes('terrainH') || !C.worldpos_vertex.includes('terrainH'))
    console.warn('vertex shader changed, terrain off');
  for (const k in THREE.ShaderLib) {
    const L = THREE.ShaderLib[k];
    if (!L.vertexShader?.includes('project_vertex')) continue;
    L.vertexShader = L.vertexShader.replace('void main() {', glsl + 'void main() {');
    L.uniforms.uTerrain = uTerrain;
  }
}
const RIGID_DEPTH = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
RIGID_DEPTH.defines = { RIGID: '' };
/** For things whose vertices already carry their true height, or that sit nowhere on the map. */
export function rigid(root) {
  root.traverse((m) => {
    if (!m.material) return;
    for (const k of [].concat(m.material)) {
      k.defines = { ...k.defines, RIGID: '' };
    }
    if (m.castShadow) m.customDepthMaterial = RIGID_DEPTH;
  });
  return root;
}
/**
 * Meshes were bounded on the flat plan; when culling, allow for the ground that lifts them. The university lies 80 m
 * higher than the old town, so the spheres move up with the ground instead of only growing.
 */
export function growBounds(scene, m = 13) {
  const seen = new Map(),
    at = new THREE.Sphere();
  scene.updateMatrixWorld();
  scene.traverse((o) => {
    if (!o.isMesh || (!o.isInstancedMesh && !o.frustumCulled)) return;
    const own = o.isInstancedMesh ? o : o.geometry;
    if (!own || (o.isInstancedMesh && !o.boundingSphere)) return;
    if (!o.isInstancedMesh && !seen.has(own)) own.computeBoundingSphere();
    const s = own.boundingSphere;
    if (!seen.has(own)) seen.set(own, [s, s.clone(), Infinity, -Infinity]);
    const known = seen.get(own),
      lifted = ![].concat(o.material).some((k) => k?.defines?.RIGID !== undefined);
    let [lo, hi] = [0, 0];
    if (lifted) {
      at.copy(known[1]).applyMatrix4(o.matrixWorld);
      [lo, hi] = [Infinity, -Infinity];
      for (let i = -3; i <= 3; i++)
        for (let j = -3; j <= 3; j++) {
          const h = height(at.center.x + (at.radius * i) / 3, at.center.z + (at.radius * j) / 3);
          lo = Math.min(lo, h);
          hi = Math.max(hi, h);
        }
    }
    known[2] = Math.min(known[2], lo);
    known[3] = Math.max(known[3], hi);
  });
  for (const [s, , lo, hi] of seen.values()) {
    s.center.y += (lo + hi) / 2;
    s.radius += Math.max(m, (hi - lo) / 2 + 3);
  }
}
