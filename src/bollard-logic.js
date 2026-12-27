// When retractable bollards sink and rise. No Three.js in here, so that it can be tested on its own.
const LINK = 4, // posts closer together than this form one row and move together
  NEAR = 7, // a row always opens for a car this close
  TRAVEL = 0.9, // seconds to sink
  HOLD = 2.2, // seconds to stay down after the last car has gone
  OFF = -99; // collision radius of a post that is out of the way

/** Group [x, z] posts into rows. */
export function rows(posts) {
  const left = new Set(posts.keys()),
    out = [];
  while (left.size) {
    const queue = [left.values().next().value],
      row = [];
    left.delete(queue[0]);
    while (queue.length) {
      const i = queue.pop();
      row.push(i);
      for (const j of left)
        if (Math.hypot(posts[i][0] - posts[j][0], posts[i][1] - posts[j][1]) < LINK) {
          left.delete(j);
          queue.push(j);
        }
    }
    out.push(row);
  }
  return out;
}

export class BollardRow {
  /** poles: [x, z, radius] collision entries, shared with Colliders and switched on and off here. */
  constructor(poles) {
    this.poles = poles;
    this.radius = poles.map((p) => p[2]);
    this.down = 0; // 0 raised, 1 flush with the ground
    this.hold = 0;
    this.open = false;
  }
  /** cars: [{ x, z, vx, vz }]. Returns true while the posts are moving. */
  step(dt, cars) {
    let wanted = false,
      above = false;
    for (const c of cars) {
      const v = Math.hypot(c.vx, c.vz);
      for (const [x, z] of this.poles) {
        const dx = x - c.x,
          dz = z - c.z,
          d = Math.hypot(dx, dz);
        if (d < 3.4) above = true;
        // far enough ahead for a fast car to find them already down
        if (d < NEAR || (d < NEAR + v * 1.9 && dx * c.vx + dz * c.vz > 0.85 * d * v)) wanted = true;
      }
    }
    if (wanted) this.hold = HOLD;
    else this.hold -= dt;
    this.open = this.hold > 0 || (above && this.down > 0); // never rise under a car
    const before = this.down;
    this.down = Math.min(1, Math.max(0, this.down + (this.open ? dt : -dt) / TRAVEL));
    const solid = this.down < 0.75;
    this.poles.forEach((p, i) => (p[2] = solid ? this.radius[i] : OFF));
    return this.down !== before;
  }
}
