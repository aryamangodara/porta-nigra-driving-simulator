// The end of the game: congratulations, the credits, then a window for sharing the drive.
import './finale.css';
import { clock } from './arrival.js';
import { G, logo } from './brand.js';

export const GAME = 'https://aryamangodara.github.io/porta-nigra-driving-simulator/';
/** The developer's own pages, shown in the credits. */
export const LINKS = [
  ['GitHub', 'https://github.com/aryamangodara', 'aryamangodara'],
  ['LinkedIn', 'https://www.linkedin.com/in/aryamangodara/', 'aryamangodara'],
  ['X', 'https://x.com/aryamangodara', '@aryamangodara'],
  ['Medium', 'https://medium.com/@aryamangodara', '@aryamangodara'],
];
const CREDITS = [
  ['A game by', ['Aryaman Godara']],
  ['Find me on', LINKS],
  ['The car', ['Godara', 'TR AG 007']],
  [
    'The places',
    ['Porta Nigra', 'Hauptmarkt', 'Trierer Dom', 'Hauptbahnhof', 'Kornmarkt', 'Römerbrücke and Mosel', 'Westbahnhof'],
  ],
  [
    'With thanks to',
    [
      ['Map data', 'https://www.openstreetmap.org/copyright', '© OpenStreetMap contributors'],
      ['Terrain', 'https://lvermgeo.rlp.de/', '© GeoBasis-DE / LVermGeoRP (dl-de/by-2-0)'],
      ['Weather', 'https://open-meteo.com/', 'Open-Meteo.com'],
      ['Movement of the people', 'https://quaternius.com/', 'Quaternius'],
      ['3D engine', 'https://threejs.org/', 'Three.js'],
    ],
  ],
];
/** Pages that take a link to share; Instagram has none and gets a picture instead. */
export const shareLinks = (text) => ({
  X: `https://x.com/intent/post?${new URLSearchParams({ text, url: GAME })}`,
  Facebook: `https://www.facebook.com/sharer/sharer.php?${new URLSearchParams({ u: GAME })}`,
  LinkedIn: `https://www.linkedin.com/sharing/share-offsite/?${new URLSearchParams({ url: GAME })}`,
});
const ICONS = {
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
  link = ([k, url, t]) => `<a href="${url}" target="_blank" rel="noopener"><small>${k}</small>${t}</a>`;

export class Finale {
  /** drive: go on driving, menu: back to the start screen */
  constructor({ drive, menu }) {
    this.on = false;
    this.timers = [];
    const el = (this.el = document.createElement('div'));
    el.id = 'finale';
    el.hidden = true;
    el.innerHTML = `
      <section class="won" role="dialog" aria-label="Congratulations">
        <h2>Congratulations!</h2>
        <p>You drove through Trier, crossed the Mosel and parked where the journey ends. That completes Porta Nigra Drive.</p>
        <dl><div><dt>Time</dt><dd></dd></div><div><dt>Distance</dt><dd></dd></div><div><dt>Top speed</dt><dd></dd></div></dl>
        <button data-go="roll">Show credits</button>
      </section>
      <section class="roll" role="dialog" aria-label="Credits">
        <div class="reel">
          <div class="mark">${logo(120)}</div>
          <h2>Porta Nigra Drive</h2>
          ${CREDITS.map(
            ([t, l]) =>
              `<h3>${t}</h3><ul>${l.map((q) => `<li>${typeof q === 'string' ? q : link(q)}</li>`).join('')}</ul>`,
          ).join('')}
          <p>© 2026 Aryaman Godara<br />Thank you for playing.</p>
        </div>
        <button data-go="share">Skip credits</button>
      </section>
      <section class="share" role="dialog" aria-label="Share your drive">
        <img alt="Your parked car" />
        <div>
          <h2>Share your drive</h2>
          <p class="note" aria-live="polite">Challenge your friends to beat your time.</p>
          <div class="nets">${Object.keys(ICONS)
            .map((k) => `<button data-net="${k}">${icon(k)}${k}</button>`)
            .join('')}</div>
          <button data-net="copy" class="plain">Copy link</button>
          <footer><button data-go="drive">Keep driving</button><button data-go="menu" class="plain">Main menu</button></footer>
        </div>
      </section>`;
    document.body.append(el);
    this.note = el.querySelector('.note');
    this.reel = el.querySelector('.reel');
    this.reel.addEventListener('animationend', () => this.step === 'roll' && this.show('share'));
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const { go, net } = b.dataset;
      if (net) this.send(net);
      else if (go === 'drive' || go === 'menu') {
        this.close();
        (go === 'drive' ? drive : menu)();
      } else this.show(go);
    });
  }
  /** Shows one of the three pages: won, roll, share. */
  show(step) {
    this.step = step;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.el.dataset.step = step;
    for (const s of this.el.children) s.inert = !s.classList.contains(step);
    this.el.querySelector(`.${step} button`).focus({ preventScroll: true });
    if (step === 'won') this.timers.push(setTimeout(() => this.show('roll'), 9000));
    if (step === 'share') this.note.textContent = 'Challenge your friends to beat your time.';
  }
  open({ time, dist, top }) {
    const km = (dist / 1000).toFixed(1);
    this.on = true;
    this.shot = false;
    this.text = `I drove ${km} km through Trier in ${clock(time)} and parked at the finish of Porta Nigra Drive. Can you beat that?`;
    const dd = this.el.querySelectorAll('dd');
    dd[0].textContent = clock(time);
    dd[1].textContent = `${km} km`;
    dd[2].textContent = `${Math.round(top * 3.6)} km/h`;
    this.result = `${km} km  ·  ${clock(time)}  ·  ${Math.round(top * 3.6)} km/h`;
    this.el.hidden = false;
    this.show('won');
  }
  close() {
    this.on = false;
    this.timers.forEach(clearTimeout);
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
    const say = (t) => (this.note.textContent = t);
    if (net === 'copy') return say((await this.copy(GAME)) ? 'Link copied.' : GAME);
    if (net !== 'Instagram') {
      window.open(shareLinks(this.text)[net], '_blank', 'noopener');
      return;
    }
    // Instagram takes pictures only: hand it over on a phone, otherwise save it
    const data = { files: [this.file], text: `${this.text} ${GAME}` };
    if (document.body.classList.contains('touch') && this.file && navigator.canShare?.(data)) {
      try {
        await navigator.share(data);
      } catch {
        // closed without sharing
      }
      return;
    }
    if (!this.file) return say('The picture is not ready yet. Try again in a moment.');
    const a = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(this.file),
      download: this.file.name,
    });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    say('Picture saved. Create a post on Instagram and choose it there.');
    window.open('https://www.instagram.com/', '_blank', 'noopener');
  }
}
