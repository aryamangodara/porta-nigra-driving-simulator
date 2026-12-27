// On-screen controls. Easy mode: steer with two arrows, the car does the rest. Manual: slider and pedals.
import { say, t } from './lang.js';
import { clamp } from './util.js';
const $ = (s) => document.querySelector(s);
export class Touch {
  constructor(actions, force) {
    this.steer = 0;
    this.on = false;
    this.held = {};
    const root = $('#touch'),
      pad = $('#pad'),
      knob = $('#knob');
    let id = null,
      x0 = 0;
    this.enable = () => {
      if (this.on) return;
      this.on = true;
      document.body.classList.add('touch');
    };
    if (force) this.enable();
    addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'touch') this.enable();
      },
      { passive: true },
    );
    const move = (e) => {
      this.steer = clamp((e.clientX - x0) / 62, -1, 1);
      knob.style.transform = `translate(${this.steer * 46}px)`;
    };
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      this.steer = 0;
      knob.style.transform = '';
      pad.classList.remove('on');
    };
    pad.addEventListener('pointerdown', (e) => {
      if (id !== null) return;
      id = e.pointerId;
      x0 = e.clientX;
      pad.setPointerCapture(id);
      pad.classList.add('on');
    });
    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId === id) move(e);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, end);
    for (const b of root.querySelectorAll('[data-hold]')) {
      const k = b.dataset.hold,
        up = (e) => {
          if (this.held[k] === e.pointerId) {
            delete this.held[k];
            b.classList.remove('on');
          }
        };
      b.addEventListener('pointerdown', (e) => {
        b.setPointerCapture(e.pointerId);
        this.held[k] = e.pointerId;
        b.classList.add('on');
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
    }
    // easy mode: two big arrows; one finger can slide between them, the latest finger wins
    this.arrows = new Map();
    const E = $('#arrows'),
      show = () => {
        const d = this.dir();
        $('#a-left').classList.toggle('on', d < 0);
        $('#a-right').classList.toggle('on', d > 0);
      },
      side = (e) => {
        const q = E.getBoundingClientRect();
        return e.clientX < q.left + q.width / 2 ? -1 : 1;
      };
    E.addEventListener('pointerdown', (e) => {
      E.setPointerCapture(e.pointerId);
      this.arrows.delete(e.pointerId);
      this.arrows.set(e.pointerId, side(e));
      show();
    });
    E.addEventListener('pointermove', (e) => {
      if (this.arrows.has(e.pointerId)) {
        this.arrows.set(e.pointerId, side(e));
        show();
      }
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
      E.addEventListener(t, (e) => {
        this.arrows.delete(e.pointerId);
        show();
      });
    const mode = (v) => {
      this.easy = v;
      document.body.classList.toggle('easy', v);
      say($('#b-mode'), () => t(this.easy ? 'Controls: easy' : 'Controls: manual'));
      try {
        localStorage.setItem('controls', v ? 'easy' : 'manual');
      } catch {
        /* private mode */
      }
    };
    let saved = null;
    try {
      saved = localStorage.getItem('controls');
    } catch {
      /* private mode */
    }
    mode(saved !== 'manual');
    actions.controls = () => {
      this.release();
      mode(!this.easy);
    };
    const sheet = $('#sheet'),
      toggle = (v) => {
        sheet.hidden = !v;
        $('#more').setAttribute('aria-expanded', v);
      };
    $('#more').onclick = () => toggle(sheet.hidden);
    for (const b of sheet.querySelectorAll('button'))
      b.onclick = () => {
        actions[b.dataset.key]?.();
        if (b.dataset.close != null) toggle(false);
      };
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  dir() {
    let d = 0;
    for (const v of this.arrows.values()) d = v;
    return d;
  }
  state() {
    const d = this.dir(),
      h = (k) => k in this.held;
    return { left: d < 0, right: d > 0, brake: h('ebrake'), fast: h('fast') };
  }
  release() {
    this.arrows.clear();
    this.held = {};
    this.steer = 0;
    document.querySelectorAll('#touch .on').forEach((b) => b.classList.remove('on'));
    $('#knob').style.transform = '';
  }
  /** Merge into the keyboard / gamepad input. */
  apply(i) {
    if (!this.on) return i;
    const h = (k) => +(k in this.held);
    if (this.steer) {
      i.steer = Math.sign(this.steer) * Math.abs(this.steer) ** 1.35;
      i.analog = true;
    }
    i.throttle = Math.max(i.throttle, h('gas'));
    i.brake = Math.max(i.brake, h('brake'));
    i.handbrake = Math.max(i.handbrake, h('drift'));
    i.boost = Math.max(i.boost, h('boost'));
    return i;
  }
}
/** Full screen, landscape and no screen dimming, where the browser allows it. */
export async function immersive() {
  try {
    await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    await screen.orientation?.lock?.('landscape');
  } catch {
    /* iPhone and some browsers refuse */
  }
  const lock = async () => {
    try {
      await navigator.wakeLock?.request('screen');
    } catch {
      /* not available */
    }
  };
  lock();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) lock();
  });
}
