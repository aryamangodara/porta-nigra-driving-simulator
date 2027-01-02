// Counts visits, starts, finishes and a few steps between them with GoatCounter: no cookies, no script from elsewhere, only one tiny request each.
/** The site code from goatcounter.com (<code>.goatcounter.com). Empty: nothing is counted. */
export const SITE = 'porta-nigra-drive';
/** Only the published game counts: not the development server, not a copy of it somewhere else. */
export const HOST = 'aryamangodara.github.io';
export const EVENTS = {
    visit: { p: '/', t: 'Opened the game' },
    start: { p: 'start', t: 'Started driving', e: true },
    finish: { p: 'finish', t: 'Finished the drive', e: true },
    ...Object.fromEntries(
      Object.entries({
        loading: 'Started loading',
        'start-porta': 'Started at the Porta Nigra',
        'start-uni': 'Started at the university',
        'start-station': 'Started at the Hauptbahnhof',
        'start-taxi': 'Started a taxi shift',
        'start-day': 'Started the drive of the day',
        'drove-1': 'Drove for 1 minute',
        'drove-3': 'Drove for 3 minutes',
        'drove-10': 'Drove for 10 minutes',
        police: 'Stopped by a closed road',
        'sight-1': 'Collected a sight',
        'sight-3': 'Collected three sights',
        'sight-all': 'Collected all sights',
        near: 'Saw the parking sign',
        jump: 'Jumped to a sight',
        again: 'Drove again',
        continue: 'Continued a drive',
        'hint-way': 'Asked for the way',
        share: 'Pressed a share button',
      }).map(([p, t]) => [p, { p, t, e: true }]),
    ),
  },
  OWN = 'not-counted',
  told = new Set();

/** Address that counts this event, or null when this visit is not to be counted. */
export function countUrl(name, { site, host, search = '', referrer = '', width, robot, framed, own }) {
  if (
    !Object.hasOwn(EVENTS, name) ||
    !site ||
    host !== HOST ||
    robot ||
    framed ||
    own ||
    new URLSearchParams(search).has('perf')
  )
    return null;
  const q = new URLSearchParams(EVENTS[name]);
  const tag = new URLSearchParams(search).get('from')?.toLowerCase();
  if (name === 'visit' && /^[a-z0-9-]{1,30}$/.test(tag ?? ''))
    q.set('r', tag); // a link such as ?from=whatsapp: many apps do not say where a visitor comes from
  else if (name === 'visit' && referrer) {
    const from = new URL(referrer); // where the link was, without the rest of the address
    if (from.host !== HOST) q.set('r', from.origin);
  }
  if (width) q.set('s', width);
  q.set('rnd', Math.random().toString(36).slice(2, 8));
  return `https://${site}.goatcounter.com/count?${q}`;
}

/** Leaves this browser out (address with #dont-count) or counts it again (#count). Returns whether it is left out. */
function ownBrowser() {
  try {
    if (location.hash === '#dont-count') localStorage.setItem(OWN, '1');
    if (location.hash === '#count') localStorage.removeItem(OWN);
    return !!localStorage.getItem(OWN);
  } catch {
    return false; // storage is switched off
  }
}

/** Counts an event. Never waits, and never disturbs the game when it fails. */
export function count(name) {
  try {
    const url = countUrl(name, {
      site: SITE,
      host: location.hostname,
      search: location.search,
      referrer: document.referrer,
      width: screen.width,
      robot: navigator.webdriver,
      framed: self !== top,
      own: ownBrowser(),
    });
    if (url) navigator.sendBeacon(url);
  } catch {
    // counting is not worth an error
  }
}
/** Counts an event the first time it happens after the page was opened. */
export function once(name) {
  if (told.has(name)) return;
  told.add(name);
  count(name);
}
