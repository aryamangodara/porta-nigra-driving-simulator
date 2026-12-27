// What car paint and windows mirror: a small picture of the houses, ground and sky all around the player.
// One of its six sides is drawn at a time, and only after the car has moved on, so it costs next to nothing.
import * as THREE from 'three';

const LAYER = 5; // things that show up in reflections
/** Shared by every car shader. */
export const AROUND = { uAround: { value: null }, uAroundOn: { value: 0 } };

export class Around {
  constructor(renderer, scene, size = 192) {
    this.renderer = renderer;
    this.scene = scene;
    this.rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true });
    this.rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.cam = new THREE.CubeCamera(1.2, 260, this.rt);
    this.cam.coordinateSystem = renderer.coordinateSystem;
    this.cam.updateCoordinateSystem();
    for (const c of this.cam.children) c.layers.set(LAYER);
    this.side = 0;
    this.at = null;
    scene.traverse((o) => o.isLight && o.layers.enable(LAYER));
    AROUND.uAround.value = this.rt.texture;
  }
  /** Makes these objects, and everything below them, visible in reflections. */
  show(...list) {
    for (const o of list) o.traverse((q) => q.layers.enable(LAYER));
  }
  draw(side) {
    const { renderer, rt, cam } = this,
      map = renderer.shadowMap,
      auto = map.autoUpdate,
      target = renderer.getRenderTarget();
    map.autoUpdate = false; // the shadows of the last picture will do
    rt.texture.generateMipmaps = side === 5;
    renderer.setRenderTarget(rt, side);
    renderer.clear();
    renderer.render(this.scene, cam.children[side]);
    renderer.setRenderTarget(target);
    map.autoUpdate = auto;
  }
  /** Call once per picture. y: height of the eye above sea level zero of the scene. */
  update(x, y, z, light, all = false) {
    const p = this.at;
    if (this.side === 0) {
      if (!all && p && p.light === light && Math.hypot(p.x - x, p.z - z) < 3.5) return;
      this.at = { x, z, light };
      this.cam.position.set(x, y, z);
      this.cam.updateMatrixWorld();
    }
    do this.draw(this.side);
    while ((this.side = (this.side + 1) % 6) && all);
    if (this.side === 0) AROUND.uAroundOn.value = 1;
  }
}
