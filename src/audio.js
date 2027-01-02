// Fully synthesised sound: engine, tyres, wind, rain, water, impacts, horn. The loops come from voices.js.
import { clamp } from './util.js';
import { RATE, REVS, blend, dropsLoop, engineLoop, pinkLoop } from './voices.js';

export class Sound {
  constructor() {
    this.loops = {
      engine: REVS.map((v, i) => engineLoop(v, 5 + i)),
      pink: [pinkLoop(3.1, 9), pinkLoop(3.1, 10)],
      drops: [dropsLoop(3.7, 420, 3), dropsLoop(3.7, 420, 4)],
    };
    this.last = new Map();
    this.level = 1;
  }
  /** v: 0 (silent) to 1; may be set before anything is heard. */
  volume(v) {
    this.level = v;
    this.master?.gain.setTargetAtTime(0.6 * v, this.ctx.currentTime, 0.03);
  }
  start(ctx) {
    if (this.ctx) return this.ctx.resume();
    const c = (this.ctx = ctx ?? new AudioContext()),
      m = (this.master = c.createGain());
    m.gain.value = 0.6 * this.level;
    const comp = c.createDynamicsCompressor();
    m.connect(comp).connect(c.destination);
    const buffer = (...sides) => {
        const b = c.createBuffer(sides.length, sides[0].length, RATE);
        sides.forEach((d, i) => b.copyToChannel(d, i));
        return b;
      },
      play = (b, rate = 1) => {
        const s = c.createBufferSource();
        s.buffer = b;
        s.loop = true;
        s.playbackRate.value = rate;
        s.start(0, Math.random() * b.duration);
        return s;
      },
      filter = (type, f, q = 0.7) => {
        const b = c.createBiquadFilter();
        b.type = type;
        b.frequency.value = f;
        b.Q.value = q;
        return b;
      },
      gain = (v = 0) => {
        const g = c.createGain();
        g.gain.value = v;
        return g;
      },
      // a loop through filters into its own volume: { g: volume, b: first filter, s: the source }
      voice = (b, rate, ...chain) => {
        const s = play(b, rate),
          g = gain();
        [s, ...chain, g, m].reduce((p, q) => (p.connect(q), q));
        return { s, g, b: chain[0] };
      },
      pink = (this.buf = buffer(...this.loops.pink)),
      drops = buffer(...this.loops.drops);

    // engine: loops blended by revs, a touch of warmth from soft clipping, and a pipe that opens with the throttle
    this.eng = gain();
    this.lp = filter('lowpass', 400, 0.5);
    const warm = c.createWaveShaper(),
      body = filter('peaking', 110, 0.8),
      low = filter('highpass', 30, 0.5);
    body.gain.value = 2;
    warm.curve = Float32Array.from({ length: 513 }, (_, i) => Math.tanh((i / 256 - 1) * 1.5) / Math.tanh(1.5));
    warm.connect(this.lp).connect(body).connect(low).connect(this.eng).connect(m);
    this.cyl = this.loops.engine.map((d) => {
      const s = play(buffer(d)),
        g = gain();
      s.connect(g).connect(warm);
      return { s, g };
    });
    this.intake = voice(pink, 1.1, filter('bandpass', 420, 0.7), filter('lowpass', 1500));

    this.tyre = voice(pink, 1, filter('bandpass', 760, 3.5), filter('lowpass', 2200));
    this.wind = voice(pink, 0.7, filter('lowpass', 420, 0.3));
    this.road = voice(pink, 0.5, filter('lowpass', 170, 0.6));
    this.servo = voice(pink, 1, filter('bandpass', 240, 6));
    // rain: a soft wash far away and single drops close by
    this.wash = voice(pink, 0.9, filter('lowpass', 2700, 0.2), filter('highpass', 480, 0.4));
    this.drops = voice(drops, 1.15, filter('lowpass', 3400, 0.3));
    this.water = voice(pink, 1.3, filter('bandpass', 1100, 0.4), filter('lowpass', 3200));
    this.splash = voice(drops, 1.5, filter('highpass', 500, 0.4));
    this.crowdN = voice(pink, 1, filter('bandpass', 420, 1.4));
    this.hornG = gain();
    this.hornG.connect(m);
    for (const f of [415, 523]) {
      const o = c.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      o.connect(filter('lowpass', 1500)).connect(this.hornG);
      o.start();
    }
    // free the working copies, the sound card has its own now
    this.loops = null;
  }
  /** near: metres to the next fountain. */
  update(car, horn, rain = 0, near = 1e3, crowd = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime,
      set = (p, v, slow = 0.04) => {
        const old = this.last.get(p);
        if (old !== undefined && Math.abs(old - v) < 1e-4 + Math.abs(v) * 2e-3) return;
        this.last.set(p, v);
        p.setTargetAtTime(v, t, slow);
      },
      v = Math.abs(car.speed),
      rpm = Math.max(700, car.rpm),
      rev = clamp((rpm - 800) / 5200, 0, 1),
      mix = blend(rpm);
    this.cyl.forEach(({ s, g }, i) => {
      set(g.gain, mix[i]);
      if (mix[i] > 0) set(s.playbackRate, rpm / REVS[i]);
    });
    // calm when rolling, full when accelerating; the throttle opens softly although a key is only up or down
    set(this.eng.gain, 0.055 + rev * 0.055 + car.thr * (0.095 + rev * 0.05), 0.11);
    set(this.lp.frequency, 420 + rev * 900 + car.thr * (700 + rev * 1700), 0.13);
    set(this.intake.g.gain, car.thr * (0.03 + rev * 0.13), 0.15);
    set(this.intake.b.frequency, 320 + rev * 520, 0.1);
    set(this.tyre.g.gain, Math.min(1, car.slip) * 0.42, 0.06);
    set(this.tyre.b.frequency, 620 + v * 9);
    set(this.wind.g.gain, clamp(v / 45, 0, 1) ** 2 * 0.36, 0.1);
    set(this.road.g.gain, clamp(v / 16, 0, 1) * (0.13 + (car.rough ?? 0) * 0.9), 0.07);
    // gusts: the rain swells and fades a little, never evenly
    const gust = 1 + 0.16 * Math.sin(t * 0.43) + 0.1 * Math.sin(t * 1.13 + 2);
    set(this.wash.g.gain, rain * 0.17 * gust, 0.3);
    set(this.drops.g.gain, rain * 0.48 * (2 - gust), 0.3);
    set(this.servo.g.gain, (this.motor ?? 0) * 0.5); // bollards going up or down
    const by = 1 / (1 + (near / 8) ** 2);
    set(this.water.g.gain, 0.2 * by, 0.1);
    set(this.splash.g.gain, 0.3 * by, 0.1);
    set(this.crowdN.g.gain, clamp(crowd, 0, 1) * 0.06 * (0.7 + 0.3 * Math.sin(t * 2.3) * Math.sin(t * 3.7)));
    set(this.hornG.gain, horn ? 0.08 : 0, 0.02);
    if (car.hitForce > 0.8) this.hit(car.hitForce);
  }
  hit(k) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (t < (this.next ?? 0)) return;
    this.next = t + 0.18;
    const s = this.ctx.createBufferSource(),
      b = this.ctx.createBiquadFilter(),
      g = this.ctx.createGain();
    s.buffer = this.buf;
    b.frequency.setValueAtTime(1500, t);
    b.frequency.exponentialRampToValueAtTime(90, t + 0.3);
    g.gain.setValueAtTime(clamp(k / 7, 0.1, 1.2), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    s.connect(b).connect(g).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + 0.45);
  }
  thunder() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime,
      s = this.ctx.createBufferSource(),
      b = this.ctx.createBiquadFilter(),
      g = this.ctx.createGain();
    s.buffer = this.buf;
    s.loop = true;
    b.type = 'lowpass';
    b.frequency.setValueAtTime(260, t);
    b.frequency.exponentialRampToValueAtTime(50, t + 3.5);
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.7, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.9);
    g.gain.exponentialRampToValueAtTime(0.45, t + 1.3);
    g.gain.exponentialRampToValueAtTime(0.001, t + 4);
    s.connect(b).connect(g).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + 4.1);
  }
  /** Rising chord of soft bells when the car has been parked at the end of the drive. */
  cheer() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.15;
    [392, 493.9, 587.3, 784, 987.8].forEach((f, i) => {
      for (const [k, v] of [
        [1, 0.16],
        [2.01, 0.045],
        [3.02, 0.018],
      ]) {
        const o = this.ctx.createOscillator(),
          g = this.ctx.createGain(),
          at = t + i * 0.13;
        o.frequency.value = f * k;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(v, at + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 2.6 / k);
        o.connect(g).connect(this.master);
        o.start(at);
        o.stop(at + 2.7);
      }
    });
  }
}
