import { inside } from './util.js';
import { clock } from './arrival.js';
import { drawCar, drawParking, drawPin, mapShapes, paintTown } from './map-picture.js';
import { num, t } from './lang.js';
import { LOW } from './quality.js';
import { FOUNTAIN_G, MARX, ZOLLKRAN, DECKS, deckFrame } from './places.js';
const $ = (s) => document.querySelector(s),
  bridge = deckFrame(DECKS.roman);
export class Hud {
  constructor(map) {
    this.map = map;
    this.K = LOW ? 1.1 : 1.5; // phones only take pictures of up to 16 million dots
    const [x0, z0, x1, z1] = map.extent,
      c = (this.base = document.createElement('canvas'));
    c.width = (x1 - x0) * this.K;
    c.height = (z1 - z0) * this.K;
    const x = c.getContext('2d');
    x.scale(this.K, this.K);
    x.translate(-x0, -z0);
    this.shapes = mapShapes(map);
    paintTown(x, this.shapes, map.extent);
    this.named = map.roads.filter((r) => r.n);
    this.mm = $('#mini');
    this.mx = this.mm.getContext('2d');
    this.g = $('#gauge').getContext('2d');
    this.t = 0;
    this.shown = '';
    this.marker = null; // [x, z] chosen on the big map
  }
  /** sign: [x, z, taxi] of the parking sign if it may be seen on the map, or of the next taxi stop */
  update(dt, car, traffic, sign) {
    const kmh = Math.abs(car.speed) * 3.6;
    $('#speed').textContent = Math.round(kmh);
    $('#gear').textContent = car.reverse ? 'R' : kmh < 0.5 && car.thr < 0.02 ? 'N' : 'D' + car.gear;
    const g = this.g,
      a0 = Math.PI * 0.75,
      sweep = Math.PI * 1.5;
    g.clearRect(0, 0, 400, 400);
    g.lineCap = 'round';
    g.lineWidth = 10;
    const ring = (r, a, b, col) => {
      g.strokeStyle = col;
      g.beginPath();
      g.arc(200, 200, r, a, b);
      g.stroke();
    };
    ring(170, a0, a0 + sweep, 'rgba(255,255,255,.14)');
    ring(170, a0 + sweep * 0.9, a0 + sweep, 'rgba(214,69,51,.75)');
    ring(170, a0, a0 + sweep * Math.min(1, Math.max(0.01, car.rpm / 6500)), '#f2f2ee');
    if (car.boost > 0.01) ring(186, a0, a0 + sweep * car.boost, car.boosting ? '#fff3d0' : '#f0b44c');
    g.fillStyle = 'rgba(255,255,255,.6)';
    g.font = '600 18px system-ui';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i <= 6; i++) {
      const a = a0 + (sweep * i * 1000) / 6500;
      g.fillText(i, 200 + Math.cos(a) * 143, 200 + Math.sin(a) * 143);
    }
    // heading-up minimap
    const m = this.mx,
      S = 360,
      z = 1.25,
      K = this.K,
      [x0, z0] = this.map.extent;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.fillStyle = '#23272a';
    m.fillRect(0, 0, S, S);
    m.translate(S / 2, S * 0.62);
    m.rotate(-car.psi - Math.PI / 2);
    m.scale(z, z);
    m.translate(-car.x, -car.z);
    m.drawImage(this.base, x0, z0, this.base.width / K, this.base.height / K);
    m.fillStyle = '#7fb4ff';
    for (const c of traffic.cars) {
      m.beginPath();
      m.arc(c.x, c.z, 2.4, 0, 7);
      m.fill();
    }
    // the parking space at the end of the drive, once it may be seen, and the place the player has marked
    for (const [at, draw] of [
      [sign, () => drawParking(m, sign[2])],
      [this.marker, () => (m.translate(0, 14), drawPin(m, 26))],
    ]) {
      if (!at) continue;
      const a = -car.psi - Math.PI / 2,
        [dx, dz] = [(at[0] - car.x) * z, (at[1] - car.z) * z],
        q = 26,
        px = S / 2 + dx * Math.cos(a) - dz * Math.sin(a),
        pz = S * 0.62 + dx * Math.sin(a) + dz * Math.cos(a),
        k = Math.min(
          1,
          (S / 2 - q) / Math.max(1e-6, Math.abs(px - S / 2)),
          (pz < S * 0.62 ? S * 0.62 - q : S * 0.38 - q) / Math.max(1e-6, Math.abs(pz - S * 0.62)),
        );
      m.setTransform(1, 0, 0, 1, S / 2 + (px - S / 2) * k, S * 0.62 + (pz - S * 0.62) * k);
      draw();
    }
    m.setTransform(1, 0, 0, 1, S / 2, S * 0.62);
    drawCar(m);
    if ((this.t -= dt) < 0) {
      this.t = 0.4;
      let best = 18,
        n = '';
      const inGate = Math.hypot(car.x, car.z) < 24;
      for (const r of this.named)
        for (let i = 1; i < r.p.length; i++) {
          const [a, b] = [r.p[i - 1], r.p[i]],
            dx = b[0] - a[0],
            dz = b[1] - a[1],
            t = Math.min(1, Math.max(0, ((car.x - a[0]) * dx + (car.z - a[1]) * dz) / (dx * dx + dz * dz || 1))),
            d = Math.hypot(a[0] + dx * t - car.x, a[1] + dz * t - car.z);
          if (d < best) {
            best = d;
            n = r.n;
          }
        }
      if (inGate) n = 'Porta Nigra';
      else if (Math.hypot(car.x - 552, car.z - 285) < 34) n = 'Hauptbahnhof';
      else if (Math.hypot(car.x + 200, car.z - 326) < 36) n = 'Hauptmarkt';
      else if (Math.hypot(car.x + 85, car.z - 392) < 34) n = 'Trierer Dom';
      else if (Math.hypot(car.x - FOUNTAIN_G[0], car.z - FOUNTAIN_G[1]) < 42) n = 'Kornmarkt';
      else if (Math.hypot(car.x + 1438, car.z - 852) < 26) n = 'Westbahnhof';
      else if (Math.hypot(car.x - 1675, car.z - 1245) < 30) n = 'Forum Universität';
      else if (Math.hypot(car.x - MARX[0], car.z - MARX[1]) < 20) n = 'Karl-Marx-Haus';
      else if (Math.hypot(car.x - ZOLLKRAN[0], car.z - ZOLLKRAN[1]) < 22) n = 'Zollkran';
      else {
        const [s, t] = bridge.from(car.x, car.z);
        if (s > 0 && s < bridge.len && Math.abs(t) < 9) n = 'Römerbrücke';
      }
      if (n && n !== this.shown) {
        this.shown = n;
        $('#street').textContent = n;
      }
    }
  }
  /** The goal and the time, always in view; never where the finish is. task: what the player has to find; gap: seconds behind
   * the best drive, or null */
  goal(task, arrival, beat, sights, all, gap = null) {
    const text = t(arrival.done ? 'You found it!' : task),
      run = arrival.from ? clock(arrival.time) : t('Free drive'),
      time =
        beat && beat.from === arrival.from ? t('{time} · beat {best}', { time: run, best: clock(beat.time) }) : run;
    this.task(
      text,
      gap === null ? time : t('{time} · {gap} s', { time, gap: (gap < 0 ? '−' : '+') + num(Math.abs(gap), 1) }),
      t('Sights {n}/{all}', { n: sights, all }),
    );
  }
  /** Three short texts: what to do, the one that counts, and a small one. */
  task(text, strong, small) {
    const now = text + strong + small;
    if (this.goalShown === now) return;
    this.goalShown = now;
    $('#goal small').textContent = small;
    $('#goal span').textContent = text;
    $('#goal b').textContent = strong;
  }
  /** The points of the slide that is going on; score: see drift.js */
  drift(score) {
    const now = performance.now();
    if (now < (this.hold ?? 0)) return; // the last result is still shown
    if (now < (this.drew ?? 0) + 50) return;
    this.drew = now;
    const on = score.sliding && score.points >= 50;
    this.slide(
      on ? 'on' : '',
      on ? num(Math.round(score.points)) + (score.chain > 1 ? ` × ${score.chain}` : '') : null,
    );
  }
  /** A slide has ended: what it brought, for a moment. */
  drifted({ type, points, isNew }) {
    this.hold = performance.now() + (isNew ? 1600 : 1000);
    if (type === 'lost') this.slide('on lost', t('Lost'));
    else this.slide('on bank', `+${num(points)}`, isNew ? t('New best drift!') : '');
  }
  slide(look, text, more = '') {
    const el = (this.el ??= $('#drift'));
    if (el.className !== look) el.className = look;
    if (text === null) return; // it fades out with the last number
    el.firstChild.textContent = text;
    el.lastChild.textContent = more;
  }
  toast(s, ms = 1600) {
    const el = $('#toast');
    el.textContent = s;
    el.classList.add('on');
    clearTimeout(this.tt);
    this.tt = setTimeout(() => el.classList.remove('on'), ms);
  }
}
