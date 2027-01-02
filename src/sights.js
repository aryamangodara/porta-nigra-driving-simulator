// The sights to collect: who drives to one gets its stamp and a short fact. No Three.js in here, so that it can be
// tested on its own.
import { DECKS, FOUNTAIN_G, MARX, UNI_AT, ZOLLKRAN } from './places.js';
import { browserStore } from './store.js';

/**
 * at: a point, or both ends of a line; r: metres around it that count as being there; fact: English text, translated in
 * src/lang; icon: lines on a field of 48 by 48.
 */
export const SIGHTS = [
  {
    id: 'porta',
    name: 'Porta Nigra',
    at: [[0, 0]],
    r: 45,
    fact: 'The Romans began this city gate around 170 AD. No mortar was used: iron clamps hold the sandstone blocks together.',
    icon: 'M8 40V12h9v7h14v-7h9v28M8 19h9M31 19h9M17 26h14M17 40v-6a3 3 0 0 1 6 0v6M25 40v-6a3 3 0 0 1 6 0v6M5 40h38',
  },
  {
    id: 'markt',
    name: 'Hauptmarkt',
    at: [[-197, 330]],
    r: 42,
    fact: 'Archbishop Henry I put up the market cross in 958. This one is a copy, the original is in the city museum.',
    icon: 'M24 6v14M18 11h12M20 20h8l-2 4h-4zM22 24v10M26 24v10M17 34h14v4H17zM12 38h24v4H12z',
  },
  {
    id: 'dom',
    name: 'Trierer Dom',
    at: [[-85, 392]],
    r: 40,
    fact: "This is the oldest bishop's church in Germany. Building began around 320 AD, in the time of Emperor Constantine.",
    icon: 'M9 41V17l5-9 5 9v24M29 41V17l5-9 5 9v24M19 23l5-5 5 5M19 41v-6a5 5 0 0 1 10 0v6M5 41h38M14 22v5M34 22v5',
  },
  {
    id: 'hbf',
    name: 'Hauptbahnhof',
    at: [[552, 285]],
    r: 42,
    fact: 'The station opened in 1878 with the Moselle line, which was part of a military railway from Berlin to Metz.',
    icon: 'M14 8h20a4 4 0 0 1 4 4v18a5 5 0 0 1-5 5H15a5 5 0 0 1-5-5V12a4 4 0 0 1 4-4zM10 23h28M24 12v11M17 35l-5 7M31 35l5 7M16 29h2M30 29h2',
  },
  {
    id: 'georg',
    name: 'Georgsbrunnen',
    at: [FOUNTAIN_G],
    r: 40,
    fact: 'This rococo fountain of 1751 honours Elector Franz Georg. Saint George stands on top, four figures show the seasons.',
    icon: 'M24 6v18M20 12h8M18 24h12l-3 6h-6zM21 30v6M27 30v6M18 25c-6 0-8 4-8 9M30 25c6 0 8 4 8 9M7 34h34l-3 8H10z',
  },
  {
    id: 'bridge',
    name: 'Römerbrücke',
    at: [DECKS.roman.a, DECKS.roman.b],
    r: 9,
    fact: 'This is the oldest bridge in Germany. Its Roman piers have stood in the Mosel since the 2nd century and still carry the traffic.',
    icon: 'M4 16h40M4 21h40M10 21v15M24 21v15M38 21v15M10 32a7 8 0 0 1 14 0M24 32a7 8 0 0 1 14 0M5 41q5-3 9 0t10 0 10 0 9 0',
  },
  {
    id: 'west',
    name: 'Westbahnhof',
    at: [[-1438, 852]],
    r: 40,
    fact: "Trier's first station was on this side of the Mosel. After more than 40 years, passenger trains came back in 2025.",
    icon: 'M6 22l18-12 18 12M10 20v18M38 20v18M16 38V28h6v10M27 28h6v5h-6zM4 38h40M8 43h32M24 15v2',
  },
  {
    id: 'marx',
    name: 'Karl-Marx-Haus',
    at: [MARX],
    r: 22,
    fact: 'Karl Marx was born in this house on 5 May 1818. Built in 1727, it is a museum today.',
    icon: 'M10 41V19l4-9h20l4 9v22M10 19h28M15 24h5v6h-5zM28 24h5v6h-5zM20 41v-8a4 4 0 0 1 8 0v8M31 34h4v4h-4zM5 41h38M19 14h3M26 14h3',
  },
  {
    id: 'zollkran',
    name: 'Zollkran',
    at: [ZOLLKRAN],
    r: 25,
    fact: 'This crane of 1774 loaded ships on the Mosel. It was built to help the older crane downstream, which dates from 1413.',
    icon: 'M15 38V22h18v16M12 22l12-11 12 11zM28 15l15-6v13M20 15L5 9v9M22 38v-7h4v7M5 42q5-3 9 0t10 0 10 0 9 0',
  },
  {
    id: 'uni',
    name: 'Universität Trier',
    at: [UNI_AT],
    r: 40,
    fact: "Trier had a university from 1473 to 1798. Today's began in 1970, after a break of 172 years.",
    icon: 'M24 16c-4-4-10-5-17-4v24c7-1 13 0 17 4 4-4 10-5 17-4V12c-7-1-13 0-17 4zM24 16v24M12 19c3 0 5 0 7 2M12 26c3 0 5 0 7 2M36 19c-3 0-5 0-7 2M36 26c-3 0-5 0-7 2',
  },
];
const KEY = 'sights',
  DRIVEN = 40; // metres to drive after a jump or a start: a stamp is for driving there

/** Distance from a point to a place or a line. */
const away = ([a, b = a], x, z) => {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
};
export const sightAt = (x, z) => SIGHTS.find((s) => away(s.at, x, z) < s.r) ?? null;

/** Which sights have been collected; remembered in the browser. */
export class Sights {
  constructor(store = browserStore()) {
    this.store = store;
    this.driven = 0;
    let saved = null;
    try {
      saved = JSON.parse(store.getItem(KEY));
    } catch {
      // nothing saved, or storage is switched off
    }
    this.found = new Set(Array.isArray(saved) ? saved.filter((id) => SIGHTS.some((s) => s.id === id)) : []);
  }
  get all() {
    return this.found.size === SIGHTS.length;
  }
  /** The car has been put somewhere else. */
  jumped() {
    this.driven = 0;
  }
  /** Returns a sight in the one step in which it is collected, otherwise null. */
  update(dt, car) {
    this.driven += Math.abs(car.speed) * dt;
    if (this.all || this.driven < DRIVEN) return null;
    const s = sightAt(car.x, car.z);
    if (!s || this.found.has(s.id)) return null;
    this.found.add(s.id);
    try {
      this.store.setItem(KEY, JSON.stringify([...this.found]));
    } catch {
      // then it only counts for this visit
    }
    return s;
  }
}

/** A round stamp; without its colour while the sight has not been visited. */
export const stamp = (s, found = true) =>
  `<svg class="stamp${found ? '' : ' open'}" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="37"/><circle cx="40" cy="40" r="32"/><path transform="translate(16 16)" d="${s.icon}"/></svg>`;
