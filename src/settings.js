// What the player has chosen for good: sound, camera, picture and so on. No Three.js in here, so that it can be tested on
// its own. The window that changes it is in settings-window.js.
import { COLOURS, STANDARD, isPlate } from './plate.js';
import { browserStore } from './store.js';
const KEY = 'settings',
  VERSION = 1,
  FORMER = 'controls'; // until 1.14.0 only easy or manual driving was saved, under this name

/** Skies and weathers by name, as the settings know them. */
export const SKIES = ['afternoon', 'golden', 'night'];
export const SKY_WEATHERS = ['clear', 'sunny', 'cloudy', 'rain', 'storm', 'fog', 'snow'];

/**
 * Every setting: the values it may have (a list, the lowest and highest number, or a test) and its default.
 * low: a phone or tablet, calm: the system asks for less movement.
 */
export const spec = ({ low = false, calm = false } = {}) => ({
  volume: { range: [0, 1], is: 1 },
  muted: { of: [false, true], is: false },
  camera: { of: [0, 1, 2, 3], is: low ? 1 : 0 },
  blur: { of: [true, false], is: !calm },
  rumble: { of: [true, false], is: !calm },
  ghost: { of: [true, false], is: true },
  grip: { of: ['auto', true, false], is: 'auto' }, // see gripOn()
  size: { of: ['normal', 'large'], is: 'normal' },
  picture: { of: ['auto', 'sharp', 'smooth'], is: 'auto' },
  sky: { of: ['trier', ...SKIES], is: 'trier' },
  weather: { of: ['trier', ...SKY_WEATHERS], is: 'trier' },
  controls: { of: ['easy', 'manual'], is: 'easy' },
  // the player's own car, which has its own window and stays when the settings are reset
  paint: { of: COLOURS.map((c) => c.id), is: 'red', keep: true },
  plate: { test: isPlate, is: STANDARD, keep: true },
});

/** Does the weather change the grip? Unless chosen otherwise: yes, but not in easy driving on phones. */
export const gripOn = (settings, low) =>
  settings.get('grip') === 'auto' ? !(low && settings.get('controls') === 'easy') : settings.get('grip');

const fits = ({ of, range, test }, v) =>
  test ? test(v) : of ? of.includes(v) : typeof v === 'number' && v >= range[0] && v <= range[1]; /* NaN fits nowhere */

/** Defaults overlaid with what was saved; anything unknown or out of range is dropped. */
export function sanitize(saved, rules = spec()) {
  const own = saved && typeof saved === 'object' ? saved : {};
  return Object.fromEntries(
    Object.entries(rules).map(([k, rule]) => [k, Object.hasOwn(own, k) && fits(rule, own[k]) ? own[k] : rule.is]),
  );
}

export class Settings {
  /** store: null to ignore everything that was saved, as the speed test does */
  constructor(env = {}, store = browserStore()) {
    this.rules = spec(env);
    this.store = store;
    this.hear = [];
    this.now = sanitize(this.load(), this.rules);
  }
  load() {
    try {
      const saved = JSON.parse(this.store.getItem(KEY));
      if (saved) return saved;
      const former = this.store.getItem(FORMER);
      if (!former) return null;
      const taken = { controls: former };
      this.store.setItem(KEY, JSON.stringify(this.changed(sanitize(taken, this.rules))));
      this.store.removeItem(FORMER);
      return taken;
    } catch {
      return null; // nothing or nonsense saved, or storage is switched off
    }
  }
  get(k) {
    return this.now[k];
  }
  /** Only what differs from the default is kept, so that better defaults reach everyone later. */
  changed(all = this.now) {
    return { v: VERSION, ...Object.fromEntries(Object.entries(all).filter(([k, v]) => v !== this.rules[k].is)) };
  }
  /** Calls f(name, value) after every change. */
  listen(f) {
    this.hear.push(f);
  }
  set(k, v) {
    if (!fits(this.rules[k], v) || this.now[k] === v) return;
    this.now[k] = v;
    try {
      this.store.setItem(KEY, JSON.stringify(this.changed()));
    } catch {
      // then it counts for this visit
    }
    for (const f of this.hear) f(k, v);
  }
  reset() {
    for (const [k, rule] of Object.entries(this.rules)) if (!rule.keep) this.set(k, rule.is);
  }
}
