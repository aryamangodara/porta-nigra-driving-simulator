// The big map in its own window. The game stands still behind it, so it is drawn only when something changes.
import { Area } from './area.js';
import { BAY } from './arrival.js';
import { num, say, t } from './lang.js';
import { drawCar, drawParking, drawPin, paintTown } from './map-picture.js';
import { UNI_AT } from './places.js';
import { SIGHTS } from './sights.js';
import { clamp } from './util.js';

const FONT = 'system-ui, sans-serif';
/**
 * Everything that is drawn above the town, in the order in which it may claim its place. sign: the parking sign may be seen.
 * While it may not, nothing in this list says so either.
 */
export function things({ car, found, marker, sign, blocks = [], streets = [] }) {
  return [
    { what: 'car', at: [car.x, car.z], psi: car.psi },
    ...(marker ? [{ what: 'marker', at: marker }] : []),
    ...(sign ? [{ what: 'finish', at: [BAY.x, BAY.z] }] : []),
    ...SIGHTS.map((s) => ({
      what: 'sight',
      at: s.at.length > 1 ? [(s.at[0][0] + s.at[1][0]) / 2, (s.at[0][1] + s.at[1][1]) / 2] : s.at[0],
      name: s.name,
      icon: s.icon,
      found: found.has(s.id),
    })),
    { what: 'place', at: UNI_AT, name: 'Universität Trier' },
    { what: 'water', at: [-1228, 560], turn: -1.42, name: 'Mosel' },
    { what: 'water', at: [-1265, 1000], turn: -1.5, name: 'Mosel' },
    ...streets.map((s) => ({ what: 'street', ...s })),
    ...blocks.map((b) => ({ what: 'police', at: [b.x, b.z] })),
  ];
}
/** The names of the larger streets inside the drivable area, each once, on its longest straight way: { name, at, turn, long }. */
export function streetNames(map) {
  const best = new Map(),
    area = new Area(map.bounds);
  for (const r of map.roads) {
    if (!r.n || !r.nd || r.minor || r.k === 'service') continue;
    const q = best.get(r.n) ?? best.set(r.n, { name: r.n, all: 0, long: 0, big: false }).get(r.n);
    q.big ||= r.k === 'secondary';
    const open = r.p.map((p) => area.has(...p, 0));
    for (let i = 1; i < r.p.length; i++) q.all += Math.hypot(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1]);
    // the longest piece that bends by less than about ten degrees
    for (let i = 0; i < r.p.length - 1; i++)
      for (let j = r.p.length - 1; j > i; j--) {
        const [a, b] = [r.p[i], r.p[j]],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l <= q.long) break;
        const off = (p) => Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l;
        if (open.indexOf(false, i) >= i && open.indexOf(false, i) <= j) continue;
        if (r.p.slice(i + 1, j).some((p) => off(p) > 4)) continue;
        let turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
        if (Math.cos(turn) < 0) turn += Math.PI;
        Object.assign(q, { long: l, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], turn });
      }
  }
  return [...best.values()].filter((q) => q.at && q.all > 90).sort((a, b) => b.big - a.big || b.all - a.all);
}

export class CityMap {
  /**
   * base: the painted town, K: its pixels per metre, shapes: what it was painted from, state(): { car, found, marker, sign },
   * mark(place or null): a click sets or removes the marker.
   */
  constructor(el, { map, base, K, shapes, driven, blocks, state, mark }) {
    Object.assign(this, { el, map, base, K, shapes, driven, state, mark, x: 0, z: 0, k: 1 });
    this.fixed = { blocks, streets: streetNames(map) };
    this.c = el.querySelector('canvas');
    this.g = this.c.getContext('2d');
    this.note = el.querySelector('[role="status"]');
    this.fingers = new Map();
    const c = this.c,
      at = (e) => {
        const r = c.getBoundingClientRect();
        return [e.clientX - r.left, e.clientY - r.top];
      };
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      this.fingers.set(e.pointerId, at(e));
      this.moved = this.fingers.size > 1 ? 99 : 0;
      c.focus({ preventScroll: true });
    });
    c.addEventListener('pointermove', (e) => {
      const old = this.fingers.get(e.pointerId);
      if (!old) return;
      const now = at(e),
        other = [...this.fingers].find(([id]) => id !== e.pointerId)?.[1];
      this.moved += Math.hypot(now[0] - old[0], now[1] - old[1]);
      this.fingers.set(e.pointerId, now);
      if (this.moved < 6) return;
      if (other) {
        const d = (p) => Math.max(20, Math.hypot(p[0] - other[0], p[1] - other[1])),
          mid = (p) => [(p[0] + other[0]) / 2, (p[1] + other[1]) / 2];
        this.shift(mid(now)[0] - mid(old)[0], mid(now)[1] - mid(old)[1]);
        this.zoom(d(now) / d(old), mid(now));
      } else this.shift(now[0] - old[0], now[1] - old[1]);
    });
    const up = (e) => {
      const was = this.fingers.get(e.pointerId);
      if (!this.fingers.delete(e.pointerId)) return;
      if (e.type === 'pointerup' && !this.fingers.size && this.moved < 6) this.click(was);
    };
    for (const type of ['pointerup', 'pointercancel']) c.addEventListener(type, up);
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * (e.ctrlKey ? 0.01 : 0.0025)), at(e));
      },
      { passive: false },
    );
    el.addEventListener('keydown', (e) => {
      const step = 90,
        go = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
      if (go) this.shift(...go);
      else if (e.key === '+' || e.key === '=') this.zoom(1.4);
      else if (e.key === '-') this.zoom(1 / 1.4);
      else return;
      e.preventDefault();
    });
    el.querySelector('[data-zoom="in"]').onclick = () => this.zoom(1.6);
    el.querySelector('[data-zoom="out"]').onclick = () => this.zoom(1 / 1.6);
    el.querySelector('[data-car]').onclick = () => this.toCar();
    new ResizeObserver(() => el.open && this.draw()).observe(c);
  }
  show() {
    this.el.showModal();
    this.note.textContent = '';
    say(this.el.querySelector('.share'), () => {
      const n = this.driven.share * 100;
      return t('You have driven {n} % of the streets', { n: num(n, n > 0 && n < 10 ? 1 : 0) });
    });
    this.toCar();
  }
  /** As much of the town as the small map shows three times over, with the car in the middle. */
  toCar() {
    const { car } = this.state();
    this.k = clamp(Math.min(this.c.clientWidth, this.c.clientHeight) / 800, this.least(), 4);
    [this.x, this.z] = [car.x, car.z];
    this.hold();
  }
  least() {
    const [x0, z0, x1, z1] = this.map.extent;
    return Math.min(this.c.clientWidth / (x1 - x0), this.c.clientHeight / (z1 - z0));
  }
  shift(dx, dy) {
    this.x -= dx / this.k;
    this.z -= dy / this.k;
    this.hold();
  }
  /** What lies below the point p stays there. */
  zoom(f, p = [this.c.clientWidth / 2, this.c.clientHeight / 2]) {
    const k = clamp(this.k * f, this.least(), 5),
      dx = p[0] - this.c.clientWidth / 2,
      dy = p[1] - this.c.clientHeight / 2;
    this.x += dx / this.k - dx / k;
    this.z += dy / this.k - dy / k;
    this.k = k;
    this.hold();
  }
  /** Never further than the edge of the map. */
  hold() {
    const [x0, z0, x1, z1] = this.map.extent,
      side = (v, a, b, half) => (b - a < 2 * half ? (a + b) / 2 : clamp(v, a + half, b - half));
    this.x = side(this.x, x0, x1, this.c.clientWidth / 2 / this.k);
    this.z = side(this.z, z0, z1, this.c.clientHeight / 2 / this.k);
    this.ask ||= requestAnimationFrame(() => this.draw());
  }
  on(x, z) {
    return [(x - this.x) * this.k + this.c.clientWidth / 2, (z - this.z) * this.k + this.c.clientHeight / 2];
  }
  click([px, py]) {
    const old = this.state().marker,
      [mx, my] = old ? this.on(...old) : [1e9, 1e9],
      off = Math.hypot(mx - px, my - 13 - py) < 20;
    this.mark(
      off ? null : [this.x + (px - this.c.clientWidth / 2) / this.k, this.z + (py - this.c.clientHeight / 2) / this.k],
    );
    this.note.textContent = t(off ? 'Marker removed' : 'Marker set');
    this.draw();
  }
  draw() {
    cancelAnimationFrame(this.ask);
    this.ask = 0;
    const { c, g, k } = this,
      [w, h] = [c.clientWidth, c.clientHeight],
      dpr = Math.min(2, devicePixelRatio);
    if (!w || !h) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const s = k * dpr,
      view = [this.x - w / 2 / k, this.z - h / 2 / k, this.x + w / 2 / k, this.z + h / 2 / k],
      [x0, z0, x1, z1] = this.map.extent;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#23272a';
    g.fillRect(0, 0, c.width, c.height);
    g.setTransform(s, 0, 0, s, c.width / 2 - this.x * s, c.height / 2 - this.z * s);
    // the painted picture where it is fine enough, otherwise the shapes themselves
    if (s <= this.K) g.drawImage(this.base, x0, z0, x1 - x0, z1 - z0);
    else paintTown(g, this.shapes, view);
    g.strokeStyle = '#f0a020';
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = Math.max(4.5, 3 / k);
    g.beginPath();
    this.driven.pieces.forEach(({ p }, i) => {
      if (this.driven.has(i)) p.forEach((q, n) => g[n ? 'lineTo' : 'moveTo'](...q));
    });
    g.stroke();
    this.labels(g, dpr, w, h);
  }
  labels(g, dpr, w, h) {
    const taken = [],
      /** Claims a rectangle; false where something already is. */
      free = (x, y, hw, hh) => {
        if (x + hw < 0 || y + hh < 0 || x - hw > w || y - hh > h) return false;
        if (taken.some((r) => Math.abs(r[0] - x) < r[2] + hw && Math.abs(r[1] - y) < r[3] + hh)) return false;
        taken.push([x, y, hw, hh]);
        return true;
      },
      put = (x, y, turn = 0, scale = 1) => {
        g.setTransform(dpr, 0, 0, dpr, x * dpr, y * dpr);
        g.rotate(turn);
        g.scale(scale, scale);
      },
      write = (text, font, col) => {
        g.font = font;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.lineJoin = 'round';
        g.lineWidth = 4;
        g.strokeStyle = 'rgba(14,12,9,.9)';
        g.strokeText(text, 0, 0);
        g.fillStyle = col;
        g.fillText(text, 0, 0);
      },
      wide = (text, font) => ((g.font = font), g.measureText(text).width / 2),
      all = things({ ...this.state(), ...this.fixed }),
      last = [];
    for (const q of all) {
      const [x, y] = this.on(...q.at);
      if (q.what === 'car' || q.what === 'marker' || q.what === 'finish') {
        const up = q.what === 'marker' ? 13 : 0;
        taken.push([x, y - up, 13, 13]);
        last.unshift(() => {
          put(x, y, q.what === 'car' ? q.psi + Math.PI / 2 : 0, q.what === 'finish' ? 0.75 : 1);
          if (q.what === 'car') drawCar(g);
          else if (q.what === 'marker') drawPin(g, 17);
          else drawParking(g);
        });
      } else if (q.what === 'sight') {
        const R = 15,
          font = `600 13px ${FONT}`,
          col = q.found ? '#f0b44c' : '#c9ccce';
        if (!free(x, y, R + 1, R + 1)) continue;
        put(x, y);
        g.beginPath();
        g.arc(0, 0, R, 0, 7);
        g.fillStyle = '#1a1611';
        g.strokeStyle = col;
        g.lineWidth = 2;
        g.fill();
        g.stroke();
        g.scale(0.46, 0.46);
        g.translate(-24, -24);
        g.lineWidth = 2.6;
        g.stroke(new Path2D(q.icon));
        const half = wide(q.name, font);
        for (const dy of [R + 10, -R - 10])
          if (free(x, y + dy, half + 3, 8)) {
            put(x, y + dy);
            write(q.name, font, col);
            break;
          }
      } else if (q.what === 'street') {
        const font = `500 12px ${FONT}`,
          half = wide(q.name, font);
        if (half * 2 > q.long * this.k * 1.6) continue;
        const [cs, sn] = [Math.abs(Math.cos(q.turn)), Math.abs(Math.sin(q.turn))];
        if (!free(x, y, half * cs + 7 * sn + 2, half * sn + 7 * cs + 2)) continue;
        put(x, y, q.turn);
        write(q.name, font, '#fff');
      } else if (q.what === 'police') {
        if (!free(x, y, 7, 5)) continue;
        put(x, y);
        g.fillStyle = '#fff';
        g.fillRect(-7, -3.5, 14, 7);
        g.fillStyle = '#d3261f';
        for (const u of [-7, -1.5, 4]) g.fillRect(u, -3.5, 3, 7);
        const text = t('Police'),
          font = `600 12px ${FONT}`;
        if (this.k > 0.6 && free(x, y + 13, wide(text, font) + 2, 7)) {
          put(x, y + 13);
          write(text, font, '#ff9d94');
        }
      } else {
        const water = q.what === 'water',
          font = `${water ? 'italic ' : ''}600 ${water ? 15 : 13}px ${FONT}`,
          half = wide(q.name, font);
        if (!free(x, y, half + 3, 9)) continue;
        put(x, y, q.turn ?? 0);
        write(q.name, font, water ? '#bfe3f7' : '#fff');
      }
    }
    last.forEach((f) => f());
    // which way is north
    const north = t('North'),
      font = `600 13px ${FONT}`;
    put(w - 18 - wide(north, font), 30);
    write(north, font, '#fff');
    put(w - 18 - wide(north, font), 15);
    g.beginPath();
    g.moveTo(0, -9);
    g.lineTo(6, 4);
    g.lineTo(-6, 4);
    g.closePath();
    g.fillStyle = '#fff';
    g.strokeStyle = 'rgba(14,12,9,.9)';
    g.lineWidth = 3;
    g.stroke();
    g.fill();
  }
}
