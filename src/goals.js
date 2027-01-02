// Places in Trier where a drive can end, and the drive of the day: the same one for everybody, worked out from the date
// alone. No Three.js in here, so that it can be tested on its own.
import { clock } from './arrival.js';
import { browserStore } from './store.js';
import { rng } from './util.js';

/** Length and width of every marked space. */
const L = 5.6,
  W = 2.8,
  FIRST = '2027-01-02'; // the first day there is a drive for
/**
 * The list is part of the rule: who changes it changes the drives of past and future days. So only add at the end, with the
 * day from which on the new place may come up. name: as on a sign in Trier, never translated; the: the English phrase, with
 * which to() and find() make whole sentences that each language translates in one piece; x, z, psi: the space.
 */
export const GOALS = [
  ['markt', 'Hauptmarkt', 'the Hauptmarkt', -198, 334, -3.14],
  ['dom', 'Trierer Dom', 'the cathedral', -119, 371, 1.57],
  ['korn', 'Kornmarkt', 'the Kornmarkt', -403, 517, -2.75],
  ['hbf', 'Hauptbahnhof', 'the Hauptbahnhof', 552, 285, 1.18],
  ['forum', 'Forum Universität', 'the Forum of the university', 1676, 1246, -1.57],
  ['bib', 'Universitätsbibliothek', 'the university library', 1702, 1174, 1.57],
  ['mensa', 'Mensa', 'the Mensa', 1672, 1278, -2.36],
  ['theater', 'Theater Trier', 'the theatre', -631, 774, 2.75],
  ['rathaus', 'Rathaus', 'the town hall', -814, 781, -0.39],
  ['marx', 'Karl-Marx-Haus', 'the Karl-Marx-Haus', -557, 668, -1.57],
  ['mpg', 'Max-Planck-Gymnasium', 'the Max-Planck-Gymnasium', 215, 356, -3.14],
  ['simeon', 'Simeonstiftplatz', 'the Simeonstiftplatz', -80, 20, 0.39],
  ['koenig', 'Dreikönigenhaus', 'the Dreikönigenhaus', -93, 163, -0.79],
  ['zollkran', 'Zollkran', 'the Zollkran', -1102, 639, 0.39],
  ['maximin', 'Sankt Maximin', 'the abbey of Sankt Maximin', 533, 55, -0.79],
  ['museum', 'Museum am Dom', 'the Museum am Dom', 57, 374, -2.75],
  ['helena', 'St. Helena-Schule', 'the St. Helena-Schule', 132, 399, 0.39],
  ['welsch', 'Welschnonnenkirche', 'the Welschnonnenkirche', 73, 236, 0.39],
  ['domschule', 'Grundschule am Dom', 'the Grundschule am Dom', 167, 436, -2.75],
  ['maxschule', 'Privatschule Sankt Maximin', 'the Privatschule Sankt Maximin', 464, -99, 0.79],
  ['porta', 'Porta Nigra', 'the Porta Nigra', 0, 39, -0.39],
  ['alleen', 'Alleencenter', 'the Alleencenter', 394, 397, -3.14],
  ['liebfrauen', 'Liebfrauenkirche', 'the Liebfrauenkirche', -88, 451, 0],
].map(([id, name, the, x, z, psi, since = FIRST]) => ({ id, name, the, since, bay: { x, z, psi, L, W } }));
export const to = (g) => `to ${g.the}`;
export const find = (g) => `Find ${g.the} and park there`;
/** Where a drive of the day may begin: the same places as in STARTS, in metres. */
const FROM = { porta: [-16, 30], uni: [1900, 1252], station: [528, 272] };
export const fromText = { porta: 'from the Porta Nigra', uni: 'from the university', station: 'from the Hauptbahnhof' };
const FAR = 600, // metres at least, as the crow flies
  REST = 10, // days until a place may come up again
  KEEP = 60; // days for which the best time is kept

const DAY = 864e5,
  number = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY,
  text = (n) => new Date(n * DAY).toISOString().slice(0, 10),
  seed = (s) => {
    let h = 2166136261;
    for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    return h;
  };
const all = []; // the drive of each day since the first; each one depends on the ten before it
/** The drive of a day: { day, from, goal }. day: '2027-01-03' */
export function driveOf(day) {
  const n = number(day) - number(FIRST);
  for (let i = all.length; i <= n; i++) {
    const iso = text(number(FIRST) + i),
      r = rng(seed(iso)),
      tired = new Set(all.slice(Math.max(0, i - REST)).map((d) => d.goal)),
      open = GOALS.filter((g) => g.since <= iso && !tired.has(g)),
      goal = open[Math.floor(r() * open.length)],
      far = Object.keys(FROM).filter((k) => Math.hypot(FROM[k][0] - goal.bay.x, FROM[k][1] - goal.bay.z) >= FAR);
    all.push({ day: iso, from: far[Math.floor(r() * far.length)], goal });
  }
  return all[n];
}

const berlin = (options) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', ...options }),
  DATE = berlin({ year: 'numeric', month: '2-digit', day: '2-digit' }),
  TIME = berlin({ hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
/** The date in Trier, wherever the player is. */
export const today = (now = new Date()) => DATE.format(now).split('/').reverse().join('-');
/** Seconds until midnight in Trier. */
export function untilTomorrow(now = new Date()) {
  const since = (d) =>
    TIME.format(d)
      .split(':')
      .reduce((a, v) => a * 60 + +v, 0);
  let left = 86400 - since(now);
  // on the two days on which the clocks change, the day is an hour shorter or longer
  const off = since(new Date(+now + left * 1000));
  left += off > 43200 ? 86400 - off : -off;
  return left;
}
/** Is there, or was there, a drive on this day? */
export const playable = (day, now = new Date()) =>
  typeof day === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(day) &&
  !Number.isNaN(number(day)) &&
  text(number(day)) === day && // not the 31st of February
  day >= FIRST &&
  day <= today(now);

/** What a link such as ?day=2027-01-03&beat=2:41 asks for: { day, beat }, or null without a day. */
export function dayLink(search, now = new Date()) {
  const q = new URLSearchParams(search),
    day = q.get('day'),
    m = /^(\d{1,3}):([0-5]\d)$/.exec(q.get('beat') ?? '');
  if (day === null) return null;
  if (!playable(day, now)) return { day: today(now), beat: null };
  return { day, beat: m && m[1] * 60 + +m[2] > 0 ? m[1] * 60 + +m[2] : null };
}
export const dayUrl = (game, day, time, where) =>
  `${game}?day=${day}${time >= 1 ? `&beat=${clock(time)}` : ''}${where ? `&from=${where}` : ''}`;

/** Best times of the last days, and how many days in a row there was a drive; remembered in the browser. */
export class Daily {
  constructor(store = browserStore()) {
    this.store = store;
    Object.assign(this, { last: null, streak: 0, best: {} });
    try {
      const s = JSON.parse(store.getItem('daily'));
      if (s?.v === 1) {
        if (playable(s.last, new Date(8e12)) && s.streak > 0)
          Object.assign(this, { last: s.last, streak: s.streak | 0 });
        for (const [day, time] of Object.entries(s.best ?? {})) if (time > 0 && playable(day, new Date(8e12))) this.best[day] = +time; // prettier-ignore
      }
    } catch {
      // nothing or nonsense saved, or storage is switched off
    }
  }
  /** Days in a row up to now; yesterday's drive still counts, because today is not over. */
  inRow(now = today()) {
    return this.last && number(now) - number(this.last) <= 1 ? this.streak : 0;
  }
  /** counts: this was the drive of the current day when it began. Returns the same as record() in arrival.js. */
  finish(day, time, counts) {
    const before = this.best[day] ?? null,
      isNew = before === null || time < before;
    if (isNew) this.best[day] = Math.round(time * 1000) / 1000;
    if (counts && day !== this.last && !(this.last > day)) {
      this.streak = this.last && number(day) - number(this.last) === 1 ? this.streak + 1 : 1;
      this.last = day;
    }
    this.best = Object.fromEntries(
      Object.entries(this.best)
        .sort((a, b) => (a[0] < b[0] ? 1 : -1))
        .slice(0, KEEP),
    );
    try {
      this.store.setItem('daily', JSON.stringify({ v: 1, last: this.last, streak: this.streak, best: this.best }));
    } catch {
      // then it only counts for this visit
    }
    return { best: this.best[day], before, isNew };
  }
}

/**
 * What is wrong with a space, as a list of words; empty if a car can park there. world: { surf, height, wall(x, z, r),
 * lane(x, z): metres to the next lane, inside(x, z, m) }.
 */
export function faults({ x, z, psi, L, W }, { surf, height, wall, lane, inside }) {
  const [c, s] = [Math.cos(psi), Math.sin(psi)],
    at = (u, v) => [x + c * u - s * v, z + s * u + c * v],
    out = new Set();
  let low = Infinity,
    high = -Infinity;
  const ground = surf(x, z);
  for (let u = -L / 2; u <= L / 2 + 0.01; u += L / 8)
    for (let v = -W / 2; v <= W / 2 + 0.01; v += W / 4) {
      const p = at(u, v),
        h = height(...p);
      [low, high] = [Math.min(low, h), Math.max(high, h)];
      if (wall(...p, 0.3)) out.add('something stands in it');
      if (surf(...p) !== ground) out.add('half on a kerb');
      if (!inside(...p, 8)) out.add('outside the map');
    }
  if (![1, 2, 3, 6].includes(ground)) out.add(`surface ${ground}`);
  if (high - low > 0.35) out.add(`slopes by ${(high - low).toFixed(2)} m`);
  if (lane(x, z) < 1) out.add('in the traffic');
  for (let u = -L / 2; u > -L / 2 - 11; u -= 0.5)
    for (const v of [-1.1, 0, 1.1]) if (wall(...at(u, v), 0.3)) out.add('the way in is blocked');
  return [...out];
}
