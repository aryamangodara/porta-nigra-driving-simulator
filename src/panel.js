// Tuning sliders + live telemetry. Values are written straight into the object the car reads.
import { t } from './lang.js';
import { SPEC, changed, defaults, sanitize } from './tuning.js';
const KEY = 'porta-nigra-tuning',
  $ = (s) => document.querySelector(s);
export const loadTuning = () => {
  try {
    return sanitize(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return defaults();
  }
};
export class Panel {
  constructor(tune, telemetry) {
    this.tune = tune;
    this.T = telemetry;
    this.el = $('#panel');
    this.g = $('#trace').getContext('2d');
    this.rows = {};
    const box = $('#sliders');
    for (const [k, [, min, max, step, label, unit]] of Object.entries(SPEC)) {
      const l = document.createElement('label'),
        n = document.createElement('span'),
        o = document.createElement('output'),
        i = Object.assign(document.createElement('input'), { type: 'range', min, max, step });
      n.textContent = label;
      l.append(n, o, i);
      box.append(l);
      const show = () => {
        i.value = tune[k];
        o.textContent = `${tune[k]}${unit === '×' || unit === '°' || !unit ? unit : ' ' + unit}`;
      };
      show();
      this.rows[k] = show;
      i.oninput = () => {
        tune[k] = +i.value;
        show();
        this.save();
      };
      i.onpointerup = () => i.blur();
    }
    $('#t-reset').onclick = (e) => {
      Object.assign(tune, defaults());
      Object.values(this.rows).forEach((f) => f());
      this.save();
      e.target.blur();
    };
    $('#t-clear').onclick = (e) => {
      telemetry.clear();
      e.target.blur();
    };
    $('#t-csv').onclick = (e) => {
      const a = Object.assign(document.createElement('a'), {
        href: URL.createObjectURL(new Blob([telemetry.csv()], { type: 'text/csv' })),
        download: 'telemetry.csv',
      });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      e.target.blur();
    };
  }
  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(changed(this.tune)));
    } catch {
      /* private mode: keep for this visit only */
    }
  }
  toggle() {
    this.el.hidden = !this.el.hidden;
    document.activeElement?.blur();
  }
  /** hold: what the weather leaves of the grip */
  update(hold = 1) {
    const T = this.T,
      r = T.last;
    if (this.el.hidden || !r || r === this.seen) return;
    this.seen = r;
    $('#t-speed').textContent = r.speed.toFixed(0);
    $('#t-slip').textContent = Math.abs(r.slip).toFixed(0) + '°';
    $('#t-spin').textContent = T.spinouts;
    $('#t-peak').textContent = T.peakSlip.toFixed(0) + '°';
    $('#t-hold').textContent = `${Math.round(hold * 100)} %`;
    $('#t-surf').textContent = t(r.surface);
    $('#t-state').textContent = t(r.drifting ? 'drift' : 'grip');
    const g = this.g,
      W = 560,
      h = 150,
      d = T.rows.slice(-200);
    g.clearRect(0, 0, W, h);
    const Y = (s) => h / 2 - (Math.max(-90, Math.min(90, s)) / 90) * (h / 2 - 4),
      th = this.tune.slipThreshold;
    g.fillStyle = 'rgba(255,255,255,.09)';
    g.fillRect(0, Y(th), W, Y(-th) - Y(th));
    const line = (col, f) => {
      g.strokeStyle = col;
      g.lineWidth = 3;
      g.beginPath();
      d.forEach((q, i) => g[i ? 'lineTo' : 'moveTo']((i / 199) * W, f(q)));
      g.stroke();
    };
    line('#8fb8d8', (q) => h - 4 - Math.min(1, q.speed / 200) * (h - 8));
    line('#f0b44c', (q) => Y(q.slip));
  }
}
