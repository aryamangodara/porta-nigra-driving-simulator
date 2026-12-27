// Fully synthesised sound: engine harmonics, intake noise, tyres, wind, impacts, horn.
import { clamp } from './util.js';
export class Sound {
  start() {
    if (this.ctx) return this.ctx.resume();
    const c = (this.ctx = new AudioContext()),
      m = (this.master = c.createGain());
    m.gain.value = 0.55;
    const comp = c.createDynamicsCompressor();
    m.connect(comp).connect(c.destination);
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate),
      d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.buf = buf;
    const noise = (type, f, q) => {
      const s = c.createBufferSource(),
        b = c.createBiquadFilter(),
        g = c.createGain();
      s.buffer = buf;
      s.loop = true;
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      g.gain.value = 0;
      s.connect(b).connect(g).connect(m);
      s.start();
      return { b, g };
    };
    this.eng = c.createGain();
    this.eng.gain.value = 0;
    this.lp = c.createBiquadFilter();
    this.lp.type = 'lowpass';
    this.lp.frequency.value = 500;
    this.eng.connect(this.lp).connect(m);
    // 4-cylinder four-stroke: firing at 2x crank speed plus half orders
    this.osc = [
      [0.5, 0.16],
      [1, 0.3],
      [2, 0.62],
      [3, 0.14],
      [4, 0.26],
      [6, 0.12],
    ].map(([k, a]) => {
      const o = c.createOscillator(),
        g = c.createGain();
      o.type = k === 2 ? 'sawtooth' : 'triangle';
      g.gain.value = a;
      o.connect(g).connect(this.eng);
      o.start();
      return [k, o];
    });
    this.intake = noise('bandpass', 300, 0.8);
    this.tyre = noise('bandpass', 950, 5);
    this.wind = noise('lowpass', 500, 0.3);
    this.road = noise('lowpass', 160, 0.7);
    this.rainN = noise('highpass', 1700, 0.4);
    this.servo = noise('bandpass', 240, 6);
    this.water = noise('bandpass', 1500, 0.5);
    this.crowdN = noise('bandpass', 420, 1.4);
    this.hornG = c.createGain();
    this.hornG.gain.value = 0;
    this.hornG.connect(m);
    for (const f of [415, 523]) {
      const o = c.createOscillator();
      o.type = 'square';
      o.frequency.value = f;
      const l = c.createBiquadFilter();
      l.frequency.value = 1800;
      o.connect(l).connect(this.hornG);
      o.start();
    }
  }
  update(car, horn, rain = 0, fountain = 1e3, crowd = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime,
      set = (p, v) => p.setTargetAtTime(v, t, 0.03),
      f = car.rpm / 60,
      v = Math.abs(car.speed);
    for (const [k, o] of this.osc) set(o.frequency, f * k);
    set(this.eng.gain, 0.12 + car.thr * 0.2);
    set(this.lp.frequency, 260 + car.rpm * 0.16 + car.thr * 900);
    set(this.intake.b.frequency, f * 4);
    set(this.intake.g.gain, 0.02 + car.thr * 0.07);
    set(this.tyre.g.gain, car.slip * 0.3);
    set(this.tyre.b.frequency, 780 + v * 14);
    set(this.wind.g.gain, clamp(v / 45, 0, 1) ** 2 * 0.3);
    set(this.road.g.gain, clamp(v / 14, 0, 1) * (0.1 + (car.rough ?? 0) * 0.9));
    set(this.rainN.g.gain, rain * 0.07);
    set(this.servo.g.gain, (this.motor ?? 0) * 0.5); // bollards going up or down
    set(this.water.g.gain, 0.22 / (1 + (fountain / 7) ** 2));
    set(this.crowdN.g.gain, clamp(crowd, 0, 1) * 0.035 * (0.7 + 0.3 * Math.sin(t * 2.3) * Math.sin(t * 3.7)));
    set(this.hornG.gain, horn ? 0.09 : 0);
    if (car.hitForce > 0.8) this.hit(car.hitForce);
  }
  hit(k) {
    const t = this.ctx.currentTime;
    if (t < (this.next ?? 0)) return;
    this.next = t + 0.18;
    const s = this.ctx.createBufferSource(),
      b = this.ctx.createBiquadFilter(),
      g = this.ctx.createGain();
    s.buffer = this.buf;
    b.frequency.setValueAtTime(1500, t);
    b.frequency.exponentialRampToValueAtTime(90, t + 0.3);
    g.gain.setValueAtTime(clamp(k / 9, 0.1, 1), t);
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
  mute() {
    this.off = !this.off;
    if (this.master) this.master.gain.value = this.off ? 0 : 0.55;
    return this.off;
  }
}
