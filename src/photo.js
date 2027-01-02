// Photo mode: the drive stands still, the dials are gone and the camera moves freely around a point near the car.
import { clamp } from './util.js';

const FAR = 45, // metres the camera may move away from the car, before zooming out
  ZOOM = [1.2, 40],
  UP = 25;

export class Photo {
  /**
   * canvas: where to drag; ground(x, z): height; blocked(x, y, z): inside a house or a wall there.
   */
  constructor(canvas, ground, blocked) {
    Object.assign(this, { on: false, ground, blocked, yaw: 0, pitch: 0.2, dist: 6, x: 0, y: 1, z: 0 });
    const fingers = new Map(),
      spread = () => {
        const [a, b] = [...fingers.values()];
        return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
      };
    canvas.addEventListener('pointerdown', (e) => {
      if (!this.on) return;
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      const was = fingers.get(e.pointerId);
      if (!was || !this.on) return;
      const two = fingers.size === 2 && spread(),
        [dx, dy] = [e.clientX - was[0], e.clientY - was[1]];
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (two) {
        const now = spread(),
          k = this.dist * 0.0016;
        this.zoom(two.d / Math.max(1, now.d));
        this.move((two.x - now.x) * k, 0, (now.y - two.y) * k);
      } else if (fingers.size === 1) {
        this.yaw += dx * 0.005;
        this.pitch = clamp(this.pitch + dy * 0.004, -0.5, 1.45);
      }
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
      canvas.addEventListener(t, (e) => fingers.delete(e.pointerId));
    canvas.addEventListener('wheel', (e) => this.on && this.zoom(Math.exp(clamp(e.deltaY, -60, 60) * 0.004)), {
      passive: true,
    });
    this.fingers = fingers;
  }
  /** Begins where the camera is now, so that the picture does not jump. */
  open(car, camera) {
    this.on = true;
    this.fingers.clear();
    this.home = [car.x, car.z];
    [this.x, this.y, this.z] = [car.x, 0.9, car.z];
    const [dx, dy, dz] = [
      camera.position.x - car.x,
      camera.position.y - this.ground(car.x, car.z) - this.y,
      camera.position.z - car.z,
    ];
    const flat = Math.hypot(dx, dz);
    if (flat > 3) {
      this.yaw = Math.atan2(dz, dx);
      this.pitch = clamp(Math.atan2(dy, flat), -0.5, 1.45);
      this.dist = clamp(Math.hypot(flat, dy), ...ZOOM);
    } else Object.assign(this, { yaw: car.psi + Math.PI, pitch: 0.2, dist: 6 }); // from inside the car
  }
  close() {
    this.on = false;
    this.fingers.clear();
  }
  zoom(k) {
    this.dist = clamp(this.dist * k, ...ZOOM);
  }
  /** Moves the point the camera looks at: to the right, up and forwards as seen in the picture. */
  move(right, up, ahead) {
    const [c, s] = [Math.cos(this.yaw), Math.sin(this.yaw)],
      x = this.x - c * ahead + s * right,
      z = this.z - s * ahead - c * right,
      y = clamp(this.y + up, 0.2, UP);
    if (this.blocked(x, this.ground(x, z) + y, z)) return;
    if (Math.hypot(x - this.home[0], z - this.home[1]) < FAR) Object.assign(this, { x, z });
    this.y = y;
  }
  /** keys: codes of the keys that are held down */
  update(dt, keys) {
    const k = (...c) => +c.some((q) => keys.has(q)),
      v = dt * (3 + this.dist * 0.5) * (1 + 2 * k('ShiftLeft', 'ShiftRight')),
      right = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'),
      ahead = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'),
      up = k('KeyE') - k('KeyQ');
    if (right || ahead || up) this.move(right * v, up * v * 0.6, ahead * v);
  }
  /** The same with a gamepad: both sticks, and the triggers to zoom. */
  steer(dt, [right, back], [yaw, pitch], zoom) {
    const v = dt * (3 + this.dist * 0.5);
    if (right || back) this.move(right * v, 0, -back * v);
    this.yaw += yaw * 1.8 * dt;
    this.pitch = clamp(this.pitch + pitch * 1.2 * dt, -0.5, 1.45);
    if (zoom) this.zoom(Math.exp(-zoom * 1.5 * dt));
  }
  /** Where the camera stands and what it looks at: never in a house or below the ground. */
  view() {
    const at = [this.x, this.ground(this.x, this.z) + this.y, this.z],
      dir = [
        Math.cos(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        Math.sin(this.yaw) * Math.cos(this.pitch),
      ],
      point = (d) => {
        const [x, y, z] = at.map((q, i) => q + dir[i] * d);
        return [x, Math.max(y, this.ground(x, z) + 0.25), z];
      };
    let d = Math.min(this.dist, 0.6);
    while (d < this.dist && !this.blocked(...point(Math.min(this.dist, d + 0.3)))) d = Math.min(this.dist, d + 0.3);
    return { from: point(d), at };
  }
}
