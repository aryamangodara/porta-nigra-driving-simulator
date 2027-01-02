// Fully synthesised sound: engine, tyres, wind, rain, water, impacts, horn. The loops come from voices.js.
import { Ears, doppler, peal, place } from './city-sound.js';
import { clamp } from './util.js';
import { RATE, REVS, bellTone, blend, dropsLoop, engineLoop, pinkLoop, wingsLoop } from './voices.js';

const CITY = 0.7; // loudness of everything that is not the player's car or the weather: all of it together stays below half of the full engine

export class Sound {
  /** low: a phone, with fewer voices for the traffic */
  constructor(low = false) {
    this.low = low;
    this.ears = new Ears(low ? 2 : 3);
    this.honked = -1e9;
    this.loops = {
      wings: wingsLoop(),
      bell: bellTone(),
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
    // ---- the city, on a volume of its own
    const city = (this.city = gain(CITY));
    city.connect(m);
    const spot = (out) => {
      const p = c.createStereoPanner();
      out.connect(p).connect(city);
      return p.pan;
    };
    this.sound = { wings: buffer(this.loops.wings), bell: buffer(this.loops.bell) };
    // other cars: an engine and the noise of the tyres
    const motor = buffer(this.loops.engine[1]);
    this.passing = this.ears.voices.map((v, i) => {
      const s = play(motor),
        muffle = filter('lowpass', 600, 0.4),
        motorG = gain(),
        tyres = play(pink, 0.8 + i * 0.07),
        tyreB = filter('bandpass', 700, 0.5),
        tyreG = gain(),
        g = gain();
      s.connect(muffle).connect(motorG).connect(g);
      tyres.connect(tyreB).connect(tyreG).connect(g);
      return { s, muffle, motorG, tyreB, tyreG, g, pan: spot(g) };
    });
    // the train: wheels on the rails, and the brakes
    const rails = play(pink, 0.45),
      brakes = play(pink, 1.6),
      railB = filter('lowpass', 210, 0.8),
      brakeB = filter('bandpass', 2350, 24);
    this.rails = gain();
    this.brakes = gain();
    this.trainG = gain();
    rails.connect(railB).connect(this.rails).connect(this.trainG);
    brakes.connect(brakeB).connect(this.brakes).connect(this.trainG);
    this.trainPan = spot(this.trainG);
    this.river = gain();
    play(pink, 0.62)
      .connect(filter('bandpass', 430, 0.5))
      .connect(this.river)
      .connect(city);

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
  /**
   * car: the player's; wet, white: the streets, 0 to 1; near, river: metres to the next fountain and to the water; crowd: 0 to 1; cars, buses, train: see
   * main.js; view: where the camera is and what is to the right of it.
   */
  update(dt, { car, horn, rain, wet = 0, white = 0, near, crowd, cars, buses, train, river, view }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime,
      set = (p, v, slow = 0.04) => {
        const old = this.last.get(p);
        if (old !== undefined && Math.abs(old - v) < 1e-4 + Math.abs(v) * 2e-3) return;
        this.last.set(p, v);
        if (slow) p.setTargetAtTime(v, t, slow);
        else {
          p.cancelScheduledValues(t);
          p.setValueAtTime(v, t);
        }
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
    // dull in snow; water hisses under the tyres
    set(this.tyre.g.gain, Math.min(1, car.slip) * 0.42 * (1 - 0.55 * white) + clamp(v / 18, 0, 1) * 0.05 * wet, 0.06);
    set(this.tyre.b.frequency, (620 + v * 9) * (1 - 0.45 * white) * (1 + 0.5 * wet));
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

    // ---- the city
    const was = this.was ?? view,
      leap = Math.hypot(view.x - was.x, view.z - was.z) > 25; // put somewhere else: nothing may sweep across
    this.was = { x: view.x, z: view.z };
    this.list ??= [];
    this.list.length = 0;
    this.list.push(...cars, ...buses);
    this.ears.update(dt, this.list, view).forEach((e, i) => {
      const p = this.passing[i];
      if (!e.on) return set(p.g.gain, 0, 0.05);
      const o = e.car,
        go = Math.abs(o.v),
        at = place(view, o.x, o.z),
        bus = !!o.bus;
      set(p.pan, at.pan, e.fresh || leap ? 0 : 0.06);
      set(p.g.gain, at.gain * clamp((40 - at.d) / 12, 0, 1), 0.07);
      const shift = this.low
        ? 1
        : doppler(view, o.x, o.z, Math.cos(o.psi) * o.v - car.vx, Math.sin(o.psi) * o.v - car.vz);
      set(p.s.playbackRate, (bus ? 0.5 : 0.62 + (go % 9) * 0.06) * shift, e.fresh ? 0 : 0.1);
      set(p.muffle.frequency, bus ? 260 : 420 + go * 22, 0.1);
      set(p.motorG.gain, bus ? 0.06 : 0.035 + Math.min(go, 14) * 0.002, 0.1);
      set(p.tyreB.frequency, 480 + go * 22, 0.1);
      set(p.tyreG.gain, clamp(go / 14, 0, 1) * 0.085, 0.1);
    });
    const far = train?.here ? place(view, train.x, train.z, 26) : null;
    set(this.trainG.gain, far && far.d < 260 ? far.gain * clamp((260 - far.d) / 80, 0, 1) : 0, 0.15);
    if (far) {
      set(this.trainPan, far.pan, leap ? 0 : 0.1);
      set(this.rails.gain, clamp(train.v / 12, 0, 1) * 0.36, 0.2);
      set(this.brakes.gain, train.brakes && train.v > 0.3 ? clamp((7 - train.v) / 5, 0, 1) * 0.16 : 0, 0.2);
    }
    set(this.river.gain, 0.075 / (1 + (river / 22) ** 2), 0.5);
    // someone ahead answers the horn
    if (horn && !this.horn && t - this.honked > 20) {
      const [c, s] = [Math.cos(car.psi), Math.sin(car.psi)],
        o = cars.find((q) => {
          const [x, z] = [q.x - car.x, q.z - car.z],
            ahead = x * c + z * s;
          return ahead > 4 && ahead < 28 && Math.abs(z * c - x * s) < 6;
        });
      if (o) {
        this.honked = t;
        this.honk(o, view);
      }
    }
    this.horn = horn;
  }
  /** A way into the city for a sound that plays once. */
  spot(pan, v) {
    const g = this.ctx.createGain(),
      p = this.ctx.createStereoPanner();
    g.gain.value = v;
    p.pan.value = pan;
    g.connect(p).connect(this.city);
    return g;
  }
  honk(o, view) {
    const at = place(view, o.x, o.z),
      t = this.ctx.currentTime + 0.55,
      g = this.spot(at.pan, 0),
      b = this.ctx.createBiquadFilter();
    b.frequency.value = 1300;
    b.connect(g);
    for (const s of [t, t + 0.24]) {
      g.gain.setTargetAtTime(0.045 * Math.max(0.3, at.gain), s, 0.01);
      g.gain.setTargetAtTime(0, s + 0.13, 0.02);
    }
    for (const f of [349, 440]) {
      const q = this.ctx.createOscillator();
      q.type = 'square';
      q.frequency.value = f;
      q.connect(b);
      q.start(t - 0.05);
      q.stop(t + 0.7);
    }
  }
  /** A flock takes off; birds: { n, x, z } */
  wings(birds, view) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (t < (this.flew ?? 0)) return;
    this.flew = t + 0.35;
    const at = place(view, birds.x, birds.z),
      g = this.spot(at.pan, 0),
      s = this.ctx.createBufferSource();
    s.buffer = this.sound.wings;
    s.loop = true;
    s.playbackRate.value = 0.94 + Math.random() * 0.12;
    g.gain.setTargetAtTime(0.16 * at.gain * Math.min(1, 0.5 + birds.n * 0.17), t, 0.05);
    g.gain.setTargetAtTime(0, t + 0.5, 0.3);
    s.connect(g);
    s.start(t, Math.random());
    s.stop(t + 2.2);
  }
  /** ring: what strokes() says; tower: [x, z] */
  bells(ring, tower, view) {
    if (!this.ctx) return;
    const at = place(view, ...tower),
      loud = clamp(1 - at.d / 400, 0, 1) ** 1.5 * 0.2;
    if (!loud) return;
    const out = this.spot(at.pan, loud),
      t = this.ctx.currentTime + 0.1;
    for (const [when, tone] of peal(ring)) {
      const s = this.ctx.createBufferSource();
      s.buffer = this.sound.bell;
      s.playbackRate.value = [1, 1.682, 1.498][tone];
      if (tone) {
        const g = this.ctx.createGain();
        g.gain.value = 0.6;
        s.connect(g).connect(out);
      } else s.connect(out);
      s.start(t + when);
    }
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
  /** A car door falls shut. */
  door() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.35,
      s = this.ctx.createBufferSource(),
      b = this.ctx.createBiquadFilter(),
      g = this.ctx.createGain(),
      o = this.ctx.createOscillator();
    s.buffer = this.buf;
    b.frequency.setValueAtTime(900, t);
    b.frequency.exponentialRampToValueAtTime(160, t + 0.09);
    o.frequency.setValueAtTime(105, t);
    o.frequency.exponentialRampToValueAtTime(58, t + 0.12);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.42, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    s.connect(b).connect(g);
    o.connect(g).connect(this.master);
    for (const q of [s, o]) {
      q.start(t);
      q.stop(t + 0.26);
    }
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
