// The end of the game: congratulations, the credits, then a window for sharing the drive.
import './finale.css';
import { version } from '../package.json';
import { clock, shareUrl, STARTS } from './arrival.js';
import { G, logo } from './brand.js';
import { money, num, t } from './lang.js';
import { once } from './visits.js';

export const GAME = 'https://aryamangodara.github.io/porta-nigra-driving-simulator/';
/** The developer's own pages, shown in the credits. */
export const LINKS = [
  ['GitHub', 'https://github.com/aryamangodara', 'aryamangodara'],
  ['LinkedIn', 'https://www.linkedin.com/in/aryamangodara/', 'aryamangodara'],
  ['Instagram', 'https://www.instagram.com/aryaman_godara/', '@aryaman_godara'],
  ['X', 'https://x.com/aryamangodara', '@aryamangodara'],
  ['Medium', 'https://medium.com/@aryamangodara', '@aryamangodara'],
];
const PLACES = [
  'Porta Nigra',
  'Hauptmarkt',
  'Trierer Dom',
  'Hauptbahnhof',
  'Kornmarkt',
  'Römerbrücke & Mosel',
  'Westbahnhof',
];
export const THANKS = [
  ['Map data', 'https://www.openstreetmap.org/copyright', '© OpenStreetMap contributors'],
  ['Terrain', 'https://lvermgeo.rlp.de/', '© GeoBasis-DE / LVermGeoRP (dl-de/by-2-0)'],
  ['Weather', 'https://open-meteo.com/', 'Open-Meteo.com'],
  ['People animation', 'https://quaternius.com/', 'Quaternius'],
  ['3D engine', 'https://threejs.org/', 'Three.js'],
];
/** Pages that take a link to share; Instagram has none and gets a picture instead. */
export const shareLinks = (text, url) => ({
  WhatsApp: `https://wa.me/?text=${encodeURIComponent(`${text} ${url('whatsapp')}`)}`,
  X: `https://x.com/intent/post?${new URLSearchParams({ text, url: url('x') })}`,
  Facebook: `https://www.facebook.com/sharer/sharer.php?${new URLSearchParams({ u: url('facebook') })}`,
  LinkedIn: `https://www.linkedin.com/sharing/share-offsite/?${new URLSearchParams({ url: url('linkedin') })}`,
});
const ICONS = {
  WhatsApp:
    'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z',
  X: 'M4 3h4.6l4 5.6L17.4 3H20l-6.2 7.2L20.8 21h-4.6l-4.5-6.3L6.3 21H3.6l6.9-8L4 3zm3.4 1.9 9.7 14.2h1.7L9.2 4.9H7.4z',
  Facebook:
    'M13.5 21v-7.6h2.7l.5-3.2h-3.2V8.3c0-1 .4-1.7 1.8-1.7h1.5V3.8c-.4 0-1.3-.2-2.3-.2-2.5 0-4.1 1.5-4.1 4.2v2.4H7.7v3.2h2.7V21z',
  Instagram:
    'M8 3h8a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5zm0 2a3 3 0 0 0-3 3v8a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3V8a3 3 0 0 0-3-3zm4 2.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zm4.8-3.3a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2z',
  LinkedIn:
    'M4 9h3.5v11.5H4zM5.750 3.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM10 9h3.3v1.6c.6-1 1.8-1.9 3.5-1.9 3.3 0 4.2 2 4.2 5v6.8h-3.5v-6.1c0-1.5-.2-2.7-1.8-2.7s-2.2 1.2-2.2 2.7v6.1H10z',
};
const icon = (k) =>
    `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${ICONS[k]}"/></svg>`,
  link = ([k, url, name]) =>
    `<a class="pill" href="${url}" target="_blank" rel="noopener"><small>${k}</small><span>${name}</span></a>`;

export class Finale {
  /** drive: go on driving, again: the same drive once more, menu: back to the start screen */
  constructor(actions) {
    this.on = false;
    this.timers = [];
    this.raf = 0;
    this.scrollY = 0;
    this.paused = false;
    this.pauseUntil = 0;
    this.dragging = false;
    const el = (this.el = document.createElement('div'));
    el.id = 'finale';
    el.hidden = true;
    el.innerHTML = `
      <section class="won" role="dialog" aria-label="Congratulations">
        <span class="eyebrow">Journey complete</span>
        <h2>Congratulations!</h2>
        <p>You explored Trier, found the developer's home and parked there.</p>
        <p class="best"></p>
        <p class="next"></p>
        <dl><div><dt>Time</dt><dd></dd></div><div><dt>Distance</dt><dd></dd></div><div><dt>Top speed</dt><dd></dd></div><div><dt>Drift points</dt><dd></dd></div></dl>
        <div class="won-actions">
          <button data-go="again">Drive again</button>
          <button data-go="share" class="plain">Share drive</button>
          <button data-go="roll" class="plain">Show credits</button>
        </div>
      </section>
      <section class="roll" role="dialog" aria-label="Credits">
        <div class="roll-stage">
          <div class="reel">
            <div class="hero">
              <div class="mark">${logo(72)}</div>
              <h2>Porta Nigra Drive</h2>
              <p class="subtitle">Trier, Germany · Edition <span>${version.split('.', 2).join('.')}</span></p>
              <div class="rule" aria-hidden="true"></div>
            </div>
            <div class="credit-block">
              <h3>Created by</h3>
              <p class="creator">Aryaman Godara</p>
            </div>
            <div class="credit-block">
              <h3>Connect</h3>
              <div class="social-grid">${LINKS.map(link).join('')}</div>
            </div>
            <div class="credit-block">
              <h3>The car</h3>
              <div class="car-badge">
                <span class="make">Godara</span>
                <span class="plate"><i aria-hidden="true">D</i><span>TR AG 007</span></span>
              </div>
            </div>
            <div class="credit-block">
              <h3>Landmarks of Trier</h3>
              <ul class="places">${PLACES.map((p) => `<li>${p}</li>`).join('')}</ul>
            </div>
            <div class="credit-block">
              <h3>With thanks to</h3>
              <dl class="thanks">${THANKS.map(
                ([role, url, name]) =>
                  `<div><dt>${role}</dt><dd><a href="${url}" target="_blank" rel="noopener">${name}</a></dd></div>`,
              ).join('')}</dl>
            </div>
            <div class="closing">
              <div class="rule" aria-hidden="true"></div>
              <p class="signoff">Thank you for playing.</p>
              <p class="copy">© 2026 Aryaman Godara</p>
            </div>
          </div>
        </div>
        <div class="roll-bar">
          <button data-act="pause" class="plain">Pause</button>
          <button data-go="share">Skip credits</button>
        </div>
      </section>
      <section class="share" role="dialog" aria-label="Share your drive">
        <img alt="Your parked car" />
        <div>
          <span class="eyebrow">Trier-West · Finish</span>
          <h2>Share your drive</h2>
          <p class="note" aria-live="polite">Challenge your friends to find the developer's home faster than you.</p>
          <button data-net="share" class="all">Share</button>
          <div class="nets">${Object.keys(ICONS)
            .map((k) => `<button data-net="${k}">${icon(k)}${k}</button>`)
            .join('')}<button data-net="copy">Copy text and link</button></div>
          <footer><button data-go="again">Drive again</button><button data-go="drive" class="plain">Keep driving</button><button data-go="menu" class="plain">Main menu</button></footer>
        </div>
      </section>`;
    document.body.append(el);
    this.note = el.querySelector('.note');
    this.stage = el.querySelector('.roll-stage');
    this.reel = el.querySelector('.reel');
    this.pauseBtn = el.querySelector('[data-act="pause"]');
    const nudge = () => {
      this.scrollY = this.stage.scrollTop;
      this.pauseUntil = performance.now() + 1600;
    };
    const endDrag = () => {
      if (!this.dragging) return;
      this.dragging = false;
      nudge();
    };
    this.stage.addEventListener('wheel', nudge, { passive: true });
    this.stage.addEventListener('touchmove', nudge, { passive: true });
    this.stage.addEventListener('pointerdown', () => (this.dragging = true));
    addEventListener('pointerup', endDrag);
    addEventListener('pointercancel', endDrag);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const { go, net, act } = b.dataset;
      if (act === 'pause') {
        this.paused = !this.paused;
        this.pauseBtn.textContent = t(this.paused ? 'Resume' : 'Pause');
      } else if (net) {
        once('share');
        this.send(net);
      } else if (Object.hasOwn(actions, go)) {
        this.close();
        actions[go]();
      } else if (go) this.show(go);
    });
  }
  stopScroll() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
  startScroll() {
    this.stopScroll();
    this.paused = false;
    this.pauseUntil = 0;
    this.dragging = false;
    this.pauseBtn.textContent = t('Pause');
    this.scrollY = 0;
    this.appliedY = 0;
    this.stage.scrollTop = 0;
    let last = 0;
    const step = (now) => {
      if (!this.on || this.step !== 'roll') return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (Math.abs(this.stage.scrollTop - this.appliedY) > 2) {
        this.scrollY = this.appliedY = this.stage.scrollTop;
        this.pauseUntil = now + 1600;
      }
      const hoveringLink = !!this.reel.querySelector('a:hover, a:focus-visible');
      if (!this.paused && !this.dragging && !hoveringLink && now >= this.pauseUntil) {
        const max = Math.max(0, this.stage.scrollHeight - this.stage.clientHeight);
        if (this.scrollY >= max - 1) {
          this.stopScroll();
          this.timers.push(setTimeout(() => this.on && this.step === 'roll' && this.show('share'), 1600));
          return;
        }
        this.scrollY = Math.min(max, this.scrollY + 54 * dt);
        this.stage.scrollTop = this.scrollY;
        this.appliedY = this.stage.scrollTop;
      } else if (this.dragging || now < this.pauseUntil) {
        this.scrollY = this.appliedY = this.stage.scrollTop;
      }
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
  /** Shows one of the three pages: won, roll, share. */
  show(step) {
    this.step = step;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.stopScroll();
    this.el.dataset.step = step;
    for (const s of this.el.children) s.inert = !s.classList.contains(step);
    let focusTarget =
      step === 'roll' ? this.el.querySelector('.roll [data-go="share"]') : this.el.querySelector(`.${step} button`);
    // a phone has its own menu for sharing, with every app that is installed
    if (step === 'share') {
      const own = document.body.classList.contains('touch') && !!navigator.share;
      this.el.querySelector('.share').classList.toggle('own-menu', own);
      if (!own) focusTarget = this.el.querySelector('.nets button');
    }
    focusTarget?.focus({ preventScroll: true });
    if (step === 'won') this.timers.push(setTimeout(() => this.show(this.credits ? 'roll' : 'share'), 9000));
    if (step === 'roll') this.startScroll();
    if (step === 'share') this.note.textContent = t(this.shareNote);
  }
  /** The page after a taxi shift. bill: see bill() in taxi.js */
  openShift({ fares, tips, sum, dist, before, best, isNew }, points = 0) {
    const km = `${num(dist / 1000, 1)} km`;
    this.url = (where) => `${GAME}?from=${where}`;
    this.text = t('I earned {sum} with five taxi rides through Trier on Porta Nigra Drive.', { sum: money(sum) });
    this.fill({
      eyebrow: t('Taxi'),
      title: t('Shift finished'),
      text: t('Five guests, and all of them arrived.'),
      best: !isNew
        ? t('Best shift: {sum}', { sum: money(best) })
        : before === null
          ? t('Your first shift: {sum}', { sum: money(sum) })
          : t('New best shift! Before: {sum}', { sum: money(before) }),
      rows: [
        ['Fares', money(fares)],
        ['Tips', money(tips)],
        ['Distance', km],
        ['Drift points', points && num(points)],
      ],
      picture: [t('Taxi'), money(sum), km],
      place: t('Taxi'),
      share: 'Show your friends how well you drive a taxi.',
      credits: false,
    });
  }
  /** Puts the texts of this drive on the pages and shows the first one. rows: [label, value]; credits: show them by itself */
  fill({ eyebrow, title, text, best, next = '', rows, picture, place, share, credits }) {
    this.el.querySelector('.won dl').classList.toggle('four', rows.filter((r) => r[1]).length > 3);
    const put = (q, s) => (this.el.querySelector(q).textContent = s);
    this.on = true;
    this.shot = false;
    this.credits = credits;
    this.shareNote = share;
    put('.won .eyebrow', eyebrow);
    put('.won h2', title);
    put('.won > p', text);
    put('.best', best);
    put('.next', next);
    put('.share .eyebrow', place);
    this.el.querySelectorAll('.won dl > div').forEach((el, i) => {
      el.hidden = !rows[i][1];
      el.querySelector('dt').textContent = t(rows[i][0]);
      el.querySelector('dd').textContent = rows[i][1];
    });
    this.result = picture.join('  ·  ');
    this.el.hidden = false;
    this.show('won');
  }
  /** best: what record() says about a timed run; a free drive has no time */
  /** day: a drive of the day: { goal, date, streak, next, url() } */
  open({ time, dist, top, from }, best, beat, day = null, points = 0) {
    const km = `${num(dist / 1000, 1)} km`,
      speed = `${Math.round(top * 3.6)} km/h`,
      place = from && t(STARTS[from]),
      own = day && { date: day.date, goal: day.goal.name, time: clock(time) };
    this.url = day ? day.url : (where) => shareUrl(GAME, { time, from }, where);
    this.text = day
      ? t(
          place
            ? 'Porta Nigra Drive, {date}: {goal} in {time}. Can you do it faster?'
            : 'Porta Nigra Drive, {date}: {goal}. Can you find it?',
          own,
        )
      : place
        ? t(
            "I found the developer's home in Trier in {time}, starting from {place}, on Porta Nigra Drive. Can you find it faster?",
            { time: clock(time), place },
          )
        : t("I found the developer's home in Trier on Porta Nigra Drive. Can you find it?");
    const verdict = () => {
      if (!place) return t('This was a free drive without a time. "Drive again" starts a timed run.');
      if (beat?.from === from) {
        const late = Math.floor(time) - beat.time,
          values = { gap: clock(Math.abs(late)), time: clock(beat.time) };
        return late < 0
          ? t('Challenge won! You were {gap} faster than the {time} to beat.', values)
          : late
            ? t('{gap} too slow for the {time} to beat. Try again!', values)
            : t('Exactly the {time} to beat. One second faster and you win!', values);
      }
      const values = { place, time: clock(best.isNew ? (best.before ?? 0) : best.best) };
      if (day)
        return !best.isNew
          ? t('Your best time on this drive is {time}.', values)
          : best.before === null
            ? t('Your first time on this drive.')
            : t('New best time on this drive! Before: {time}.', values);
      return !best.isNew
        ? t('Your best time from {place} is {time}.', values)
        : best.before === null
          ? t('Your first time from {place}. Can you beat it?', values)
          : t('New best time from {place}! Before: {time}.', values);
    };
    const next = day && [
      day.streak && (day.streak > 1 ? t('{n} days in a row', { n: day.streak }) : t('First day')),
      t('New destination in {time}', {
        time: `${Math.floor(day.next / 3600)} h ${Math.floor(day.next / 60) % 60} min`,
      }),
    ];
    this.fill({
      eyebrow: day ? `${t('Drive of the day')} · ${day.date}` : t('Journey complete'),
      title: t('Congratulations!'),
      text: day
        ? t('Destination found, car parked: {goal}.', own)
        : t("You explored Trier, found the developer's home and parked there."),
      best: verdict(),
      next: next ? next.filter(Boolean).join(' · ') : '',
      rows: [
        ['Time', place && clock(time)],
        ['Distance', km],
        ['Top speed', speed],
        ['Drift points', points && num(points)],
      ],
      picture: [...(day ? [day.goal.name] : []), km, place ? clock(time) : t('Free drive'), speed],
      place: day ? `${day.goal.name} · ${day.date}` : t('Trier-West · Finish'),
      share: day
        ? 'Challenge your friends to be faster than you.'
        : "Challenge your friends to find the developer's home faster than you.",
      credits: !day,
    });
  }
  close() {
    this.on = false;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.stopScroll();
    this.el.hidden = true;
    document.activeElement?.blur();
  }
  /** Makes the picture to share from the drawing surface of the game; call it right after a frame has been drawn. */
  photograph(canvas) {
    const S = 1080,
      c = Object.assign(document.createElement('canvas'), { width: S, height: S }),
      x = c.getContext('2d'),
      k = Math.max(S / canvas.width, S / canvas.height),
      [w, h] = [canvas.width * k, canvas.height * k];
    x.drawImage(canvas, (S - w) / 2, (S - h) / 2, w, h);
    const g = x.createLinearGradient(0, S * 0.62, 0, S);
    g.addColorStop(0, 'rgba(14,12,9,0)');
    g.addColorStop(1, 'rgba(14,12,9,.9)');
    x.fillStyle = g;
    x.fillRect(0, S * 0.6, S, S * 0.4);
    x.fillStyle = '#f4f1ea';
    x.font = '600 84px "Iowan Old Style", Palatino, Georgia, serif';
    x.fillText('Porta Nigra Drive', 60, 940);
    x.font = '500 38px system-ui, sans-serif';
    x.fillStyle = '#f0b44c';
    x.fillText(this.result, 62, 1006);
    x.translate(S - 170, 60);
    x.scale(1.1, 1.1);
    x.fillStyle = '#f4f1ea';
    x.fill(new Path2D(G), 'evenodd');
    this.el.querySelector('img').src = c.toDataURL('image/jpeg', 0.85);
    c.toBlob(
      (b) => (this.file = b && new File([b], 'porta-nigra-drive.jpg', { type: 'image/jpeg' })),
      'image/jpeg',
      0.92,
    );
  }
  async copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }
  async send(net) {
    const say = (text) => (this.note.textContent = text);
    if (net === 'copy') {
      const all = `${this.text} ${this.url('copy')}`;
      return say((await this.copy(all)) ? t('Text and link copied.') : all);
    }
    if (net === 'share') {
      const words = { text: `${this.text} ${this.url('share')}` },
        withPicture = { ...words, files: [this.file] };
      try {
        await navigator.share(this.file && navigator.canShare?.(withPicture) ? withPicture : words);
      } catch (e) {
        if (e.name !== 'AbortError') this.send('copy'); // AbortError: closed without sharing
      }
      return;
    }
    if (net !== 'Instagram') {
      window.open(shareLinks(this.text, this.url)[net], '_blank', 'noopener');
      return;
    }
    // Instagram takes pictures only: save it
    if (!this.file) return say(t('The picture is not ready yet. Try again in a moment.'));
    const a = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(this.file),
      download: this.file.name,
    });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    say(t('Picture saved. Create a post on Instagram and choose it there.'));
    window.open('https://www.instagram.com/', '_blank', 'noopener');
  }
}
