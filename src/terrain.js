// Real ground heights (laser scan, GeoBasis-DE / LVermGeoRP). The game is laid out on a flat plan; every vertex is
// lifted by the terrain under it on the GPU, and the same height field is available here for the car, camera and lights.
import * as THREE from 'three';
let H = null,
  X0 = 0,
  Z0 = 0,
  S = 2,
  W = 1,
  D = 1;
export async function loadTerrain(url) {
  const b = await (await fetch(url)).arrayBuffer(),
    h = new Float32Array(b, 0, 5),
    q = new Int16Array(b, 20);
  [X0, Z0, S, W, D] = h;
  H = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) H[i] = q[i] / 100;
  patch();
}
export function height(x, z) {
  if (!H) return 0;
  const u = Math.min(W - 1.001, Math.max(0, (x - X0) / S)),
    v = Math.min(D - 1.001, Math.max(0, (z - Z0) / S)),
    i = Math.floor(u),
    j = Math.floor(v),
    a = u - i,
    b = v - j,
    k = j * W + i;
  return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + W] * (1 - a) + H[k + W + 1] * a) * b;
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
/** For things whose vertices already carry their true height, or that sit nowhere on the map. */
export function rigid(root) {
  root.traverse((m) => {
    if (!m.material) return;
    for (const k of [].concat(m.material)) {
      k.defines = { ...k.defines, RIGID: '' };
    }
    if (m.castShadow) {
      m.customDepthMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
      m.customDepthMaterial.defines = { RIGID: '' };
    }
  });
  return root;
}
/** Meshes were bounded on the flat plan; allow for the hills when culling. */
export function growBounds(scene, m = 7) {
  const seen = new Set();
  scene.traverse((o) => {
    if (o.isInstancedMesh) {
      if (o.boundingSphere) o.boundingSphere.radius += m;
      return;
    }
    const g = o.geometry;
    if (!g || seen.has(g) || !o.frustumCulled) return;
    seen.add(g);
    g.computeBoundingSphere();
    g.boundingSphere.radius += m;
  });
}
