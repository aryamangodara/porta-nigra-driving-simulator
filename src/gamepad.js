// What a gamepad says, in the words of the game. Button numbers are those of the browser's standard mapping. No Three.js
// and no page in here, so that it can be tested on its own.
export const BUTTON = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  VIEW: 8,
  MENU: 9,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
};
const DEAD = 0.08,
  LOOSE = 0.15, // the right stick and the menus do not need to be that fine
  HALF = 0.5;

/** Dead zone and curve of the steering. */
export const shape = (x) => (Math.abs(x) > DEAD ? Math.sign(x) * ((Math.abs(x) - DEAD) / (1 - DEAD)) ** 1.4 : 0);
const loose = (x = 0) => (Math.abs(x) > LOOSE ? (x - Math.sign(x) * LOOSE) / (1 - LOOSE) : 0);

/**
 * pad: as the browser gives it; held: Set of the buttons that were down in the last frame; taken: those that were pressed in
 * a menu and do nothing in the car until they are let go.
 */
export function read(pad, held = new Set(), taken = new Set()) {
  const down = new Set();
  pad.buttons.forEach((b, i) => (b?.pressed || b?.value > HALF) && down.add(i));
  const on = (...c) => +c.some((i) => down.has(i) && !taken.has(i)),
    pull = (i) => (taken.has(i) ? 0 : (pad.buttons[i]?.value ?? 0)),
    [x = 0, y = 0, u, v] = pad.axes;
  return {
    steer: shape(x),
    throttle: pull(BUTTON.RT),
    brake: pull(BUTTON.LT),
    handbrake: on(BUTTON.A),
    boost: on(BUTTON.X, BUTTON.RB),
    horn: on(BUTTON.B),
    look: [loose(u), loose(v)],
    stick: [loose(x), loose(y)],
    /** the way the choice moves in a menu: one of four directions, or [0, 0] */
    way: direction(
      (Math.abs(x) > HALF ? x : 0) || down.has(BUTTON.RIGHT) - down.has(BUTTON.LEFT),
      (Math.abs(y) > HALF ? y : 0) || down.has(BUTTON.DOWN) - down.has(BUTTON.UP),
    ),
    down,
    pressed: new Set([...down].filter((i) => !held.has(i))),
  };
}
const direction = (x, y) => (Math.abs(x) > Math.abs(y) ? [Math.sign(x), 0] : [0, Math.sign(y)]);

/** Of all that is plugged in, the gamepad that was used last; null until one is used. */
export class Gamepads {
  constructor() {
    this.held = new Map(); // index of the gamepad -> buttons that were down
    this.taken = new Set();
    this.last = null;
  }
  read(list) {
    let now = null;
    for (const pad of list ?? []) {
      if (pad?.mapping !== 'standard' || pad.connected === false) continue;
      const s = read(pad, this.held.get(pad.index), this.last === pad.index ? this.taken : undefined);
      this.held.set(pad.index, s.down);
      if (s.pressed.size || Math.abs(pad.axes[0]) > HALF || Math.abs(pad.axes[1]) > HALF) this.last = pad.index;
      if (this.last === pad.index) now = { ...s, pad };
    }
    for (const i of this.taken) if (!now?.down.has(i)) this.taken.delete(i);
    return now;
  }
  /** What is held down now belongs to the menu, not to the car. */
  take(state) {
    for (const i of state.down) this.taken.add(i);
  }
  gone(index) {
    this.held.delete(index);
    const was = this.last === index;
    if (was) this.last = null;
    return was;
  }
}

/** A stick that is held moves the choice at once, again after 350 ms, then every 120 ms. */
export class Repeat {
  constructor() {
    this.way = [0, 0];
    this.wait = 0;
  }
  update(dt, [x, y]) {
    const same = x === this.way[0] && y === this.way[1];
    this.way = [x, y];
    if (!x && !y) return null;
    if (!same) this.wait = 0.35;
    else if ((this.wait -= dt) > 0) return null;
    else this.wait = 0.12;
    return this.way;
  }
}

/** Number of the rectangle { x, y, w, h } next to number i in the direction (dx, dy); i itself where there is none. */
export function neighbour(rects, i, dx, dy) {
  const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2],
    [x, y] = mid(rects[i]),
    from = rects[i];
  let best = Infinity,
    at = i;
  rects.forEach((r, k) => {
    const [u, v] = mid(r),
      along = (u - x) * dx + (v - y) * dy;
    if (k === i || along < 3) return;
    // how far beside: nothing while the two overlap seen in that direction
    const gap = dx
        ? Math.max(0, r.y - from.y - from.h, from.y - r.y - r.h)
        : Math.max(0, r.x - from.x - from.w, from.x - r.x - r.w),
      // to the side it stays in its row; up and down it goes to the next row, even if that begins further over
      cost = dx ? along + (gap ? 200 + gap * 4 : 0) + Math.abs(v - y) * 0.3 : along * 4 + gap + Math.abs(u - x) * 0.3;
    if (cost < best) {
      best = cost;
      at = k;
    }
  });
  return at;
}

/** A push in the player's hands. Not every browser and not every gamepad can. */
export function rumble(pad, ms, strong, weak) {
  try {
    pad?.vibrationActuator
      ?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })
      ?.catch?.(() => {});
  } catch {
    // then not
  }
}
