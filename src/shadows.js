// Reuses the shadows of everything that stands still. Their depth is drawn once and stored; every picture
// starts from a copy of it and adds only what moves. The stored part is drawn again when the view has moved on.
import * as THREE from 'three';
/** Shadow map with 16 bit depth (1 cm steps over the 690 m the sun sees) and no colour: a quarter of the usual memory traffic. */
function slimMap(renderer, size) {
  const gl = renderer.getContext(),
    rt = new THREE.WebGLRenderTarget(size, size),
    d = (rt.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedShortType));
  d.compareFunction = THREE.LessEqualCompare;
  d.minFilter = d.magFilter = THREE.LinearFilter;
  renderer.initRenderTarget(rt);
  const fb = renderer.properties.get(rt).__webglFramebuffer;
  renderer.state.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
  renderer.state.bindFramebuffer(gl.FRAMEBUFFER, null);
  return rt;
}
const STILL = 1, // layers used only while drawing shadows
  MOVING = 2;

export class ShadowCache {
  /** Objects with userData.moves, and everything below them, are drawn into every picture. */
  constructor(renderer, scene, light) {
    this.on = true;
    this.dirty = true;
    this.at = null;
    this.redrawn = 0;
    const map = renderer.shadowMap,
      draw = map.render,
      shadow = light.shadow,
      gl = renderer.getContext(),
      { state, properties } = renderer,
      buffer = (rt) => properties.get(rt).__webglFramebuffer,
      copy = (from, to) => {
        const { width, height } = shadow.map;
        state.bindFramebuffer(gl.READ_FRAMEBUFFER, buffer(from));
        state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, buffer(to));
        gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
        state.bindFramebuffer(gl.READ_FRAMEBUFFER, buffer(shadow.map));
        state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, buffer(shadow.map));
      };
    shadow.map = slimMap(renderer, shadow.mapSize.x);
    const store = slimMap(renderer, shadow.mapSize.x);
    const sort = (o, moves) => {
      moves ||= !!o.userData.moves;
      if (o.isMesh) o.layers.enable(moves ? MOVING : STILL);
      for (const c of o.children) sort(c, moves);
    };
    sort(scene, false);
    map.render = (lights, world, camera) => {
      const mine = map.enabled && (map.autoUpdate || map.needsUpdate) && lights.includes(light);
      if (!mine || !this.on) return draw.call(map, lights, world, camera);
      const { layers } = shadow.camera;
      if (this.dirty) {
        layers.set(STILL);
        draw.call(map, lights, world, camera);
        copy(shadow.map, store);
        this.dirty = false;
        this.redrawn++;
      }
      // the engine empties the map before it draws: hand it the stored shadows instead
      const { clear } = renderer;
      renderer.clear = () => {
        copy(store, shadow.map);
      };
      layers.set(MOVING);
      try {
        draw.call(map, lights, world, camera);
      } finally {
        renderer.clear = clear;
        layers.set(0);
      }
    };
  }
  /** Where the shadow map should be (metres along its two axes and towards the sun). Returns where it stays for now. */
  hold(a, b, e, sun, slack) {
    const p = this.at;
    if (this.on && p && Math.abs(a - p.a) < slack && Math.abs(b - p.b) < slack && p.sun.distanceToSquared(sun) < 1e-8)
      return p;
    this.dirty = true;
    return (this.at = { a, b, e, sun: sun.clone() });
  }
}
