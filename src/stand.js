// How a vehicle stands on uneven ground: as one stiff body on its four wheels. No Three.js in here, so that it can be
// tested on its own.
const CLEAR = 0.14, // room under the floor of a car
  TRAVEL = 0.13; // so far can a spring take up what is left over

/**
 * h(x, z): height of the ground. psi: heading. front, rear: the axles along the car; half: half the track.
 * Returns the height of the middle, the tilt (pitch: nose up, roll: right side down, in radians) and what each wheel
 * has to be raised by to touch the ground, in the order front right, front left, rear right, rear left.
 */
export function stand(h, x, z, psi, front, rear, half) {
  const c = Math.cos(psi),
    s = Math.sin(psi),
    at = (f, o) => h(x + c * f - s * o, z + s * f + c * o),
    fr = at(front, half),
    fl = at(front, -half),
    rr = at(rear, half),
    rl = at(rear, -half),
    along = (fr + fl - rr - rl) / 2 / (front - rear),
    across = (fr + rr - fl - rl) / 4 / half,
    mid = (fr + fl + rr + rl) / 4 - (along * (front + rear)) / 2,
    // on the top of a ridge the floor would touch before the wheels do
    y = Math.max(mid, h(x, z) - CLEAR),
    up = (g, f, o) => Math.max(-TRAVEL, Math.min(TRAVEL, g - (y + along * f + across * o)));
  return {
    y,
    pitch: Math.atan(along),
    roll: -Math.atan(across),
    wheels: [up(fr, front, half), up(fl, front, -half), up(rr, rear, half), up(rl, rear, -half)],
  };
}
