// Every handling variable the player can change. [default, min, max, step, label, unit]
export const SPEC = {
  forwardForce: [8600, 3000, 14000, 100, 'Forward force', 'N'],
  lateralGrip: [1.15, 0.5, 1.8, 0.01, 'Lateral grip', '×'],
  slipThreshold: [11, 4, 30, 0.5, 'Slip-angle threshold', '°'],
  driftGrip: [0.7, 0.35, 1, 0.01, 'Rear grip in drift', '×'],
  counterSteer: [0.6, 0, 1, 0.01, 'Counter-steer assist', '×'],
  angularDamping: [1.4, 0, 6, 0.05, 'Angular damping', '1/s'],
  boostRate: [0.22, 0, 1.5, 0.01, 'Boost charge rate', '1/s'],
  boostForce: [6500, 0, 14000, 100, 'Boost force', 'N'],
  asphalt: [1, 0.4, 1.5, 0.01, 'Asphalt grip', '×'],
  gravel: [0.68, 0.2, 1.5, 0.01, 'Gravel grip', '×'],
  springRate: [32000, 15000, 70000, 500, 'Spring rate', 'N/m'],
  damperRatio: [0.42, 0.1, 1.2, 0.01, 'Damper ratio', ''],
};
export const defaults = () => Object.fromEntries(Object.entries(SPEC).map(([k, v]) => [k, v[0]]));
// Up to 1.12.0 every value was saved as soon as one was changed: these were the defaults then, not a choice.
const FORMER = { forwardForce: 7600, lateralGrip: 1.05, gravel: 0.6 };
/** What the player changed, to be saved: later improvements of the other values still arrive. */
export const changed = (tune) => ({
  v: 2,
  ...Object.fromEntries(Object.keys(SPEC).flatMap((k) => (tune[k] === SPEC[k][0] ? [] : [[k, tune[k]]]))),
});
/** Defaults overlaid with saved values; anything unknown or out of range is dropped. */
export function sanitize(saved) {
  const t = defaults();
  for (const k in SPEC) {
    const v = saved?.[k];
    if (!saved?.v && v === FORMER[k]) continue;
    if (typeof v === 'number' && v >= SPEC[k][1] && v <= SPEC[k][2]) t[k] = v;
  }
  return t;
}
