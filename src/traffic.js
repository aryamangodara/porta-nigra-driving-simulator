// AI traffic that follows the real one-way system, obeys the lights and queues behind you.
import * as THREE from 'three';
import { rng, pick, clamp, angDiff, damp } from './util.js';
import { Fleet, COLORS, SPECS } from './cars.js';

export class Traffic {
  constructor(scene, map, signals, n = 18) {
    this.signals = signals; this.r = rng(Date.now() & 0xffff); this.out = new Map(); this.edges = []; const sig = new Set(map.signals.map(s => s.id)), dirs = new Map(map.signals.map(s => [s.id, s.d]));
    const [x0, z0, x1, z1] = map.bounds, ok = p => p[0] > x0 + 12 && p[0] < x1 - 12 && p[1] > z0 + 12 && p[1] < z1 - 12;
    const add = (r, i, j) => {
      const a = r.p[i], b = r.p[j]; if (!ok(a) || !ok(b)) return; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) return;
      const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], main = r.k.startsWith('secondary'), lanes = r.l ?? 1, sd = dirs.get(r.nd[j]);
      const e = { a, b, na: r.nd[i], nb: r.nd[j], d, L, v: main ? 13.4 : 8, off: r.o ? (main && lanes > 1 ? [-1, 1].map(k => (k * (r.w - 0.6)) / lanes * (lanes > 2 ? 1 : 0.5)) : [main ? 0 : -0.75]) : main ? [r.w / 4] : [Math.min(r.w / 4, 1.35)], sig: sig.has(r.nd[j]) && sd && sd[0] * d[0] + sd[1] * d[1] > 0.5 ? r.nd[j] : 0, j: r.j[j] };
      this.edges.push(e); (this.out.get(e.na) ?? this.out.set(e.na, []).get(e.na)).push(e);
    };
    for (const r of map.roads) if (r.nd && r.k !== 'service' && !r.minor && (r.o || r.w >= 5)) for (let i = 1; i < r.p.length; i++) { add(r, i - 1, i); if (!r.o) add(r, i, i - 1); }
    const types = Object.keys(SPECS), per = {}; this.cars = Array.from({ length: n }, (_, i) => { const type = types[i % 4]; return { type, idx: (per[type] = (per[type] ?? -1) + 1), spec: SPECS[type], color: new THREE.Color(pick(this.r, COLORS)), x: 0, z: 0, psi: 0, v: 0, wait: 0, ghost: 0, stun: 0 }; });
    this.fleets = Object.fromEntries(types.map(t => [t, new Fleet(t, (per[t] ?? 0) + 1, scene)])); this.o = new THREE.Object3D(); this.time = 0;
    this.cars.forEach(c => this.spawn(c, { x: 0, z: 0 }, 35));
  }
  spawn(c, player, min = 130) {
    for (let k = 0; k < 60; k++) {
      const e = pick(this.r, this.edges); if (e.L < 6 || (e.v < 10 && this.r() < 0.5)) continue; const x = (e.a[0] + e.b[0]) / 2, z = (e.a[1] + e.b[1]) / 2;
      if (Math.hypot(x - player.x, z - player.z) < min || this.cars.some(o => o !== c && Math.hypot(o.x - x, o.z - z) < 14)) continue;
      c.lane = this.r(); const o = e.off[Math.floor(c.lane * e.off.length)]; Object.assign(c, { x: x - e.d[1] * o, z: z + e.d[0] * o, psi: Math.atan2(e.d[1], e.d[0]), v: e.v * 0.6, wait: 0, ghost: 0, edge: e, path: [], stun: 0 }); this.node(c, e); return;
    }
  }
  node(c, e) { // append the far end of an edge, offset into the correct lane, mitred with the next edge
    const nx = (this.out.get(e.nb) ?? []).filter(k => k.nb !== e.na && k.d[0] * e.d[0] + k.d[1] * e.d[1] > -0.75); const n = nx.length ? pick(this.r, nx.some(k => k.d[0] * e.d[0] + k.d[1] * e.d[1] > 0.9) && this.r() < 0.55 ? nx.filter(k => k.d[0] * e.d[0] + k.d[1] * e.d[1] > 0.9) : nx) : null;
    const lane = q => q.off[Math.floor(c.lane * q.off.length)], o = lane(e); let px = -e.d[1] * o, pz = e.d[0] * o;
    if (n) { const o2 = lane(n); px = (px - n.d[1] * o2) / 2; pz = (pz + n.d[0] * o2) / 2; }
    c.path.push({ x: e.b[0] + px, z: e.b[1] + pz, v: e.v, sig: e.sig, end: !n }); c.edge = n;
  }
  update(dt, player) {
    this.time += dt; const all = this.cars;
    for (const c of all) {
      while (c.edge && c.path.length < 14) this.node(c, c.edge);
      if (!c.path.length) { this.spawn(c, player); continue; }
      const f = [Math.cos(c.psi), Math.sin(c.psi)];
      while (c.path.length && (c.path[0].x - c.x) * f[0] + (c.path[0].z - c.z) * f[1] < 1.2 && Math.hypot(c.path[0].x - c.x, c.path[0].z - c.z) < 7) { const p = c.path.shift(); if (p.end) c.path.length = 0; }
      if (!c.path.length) { if (Math.hypot(c.x - player.x, c.z - player.z) > 70) this.spawn(c, player, 90); else c.v = 0; if (!c.path?.length) { this.place(c); c.wait += dt; if (c.wait > 6) this.spawn(c, player, 60); continue; } }
      // look-ahead: steering target, curvature speed, stop lines
      const look = 3.2 + c.v * 0.55; let x = c.x, z = c.z, run = 0, tgt = null, want = c.path[0].v, stop = 1e9, h0 = c.psi;
      for (const p of c.path) {
        const L = Math.hypot(p.x - x, p.z - z); if (!tgt && run + L >= look) { const t = (look - run) / L; tgt = [x + (p.x - x) * t, z + (p.z - z) * t]; }
        if (L > 0.6) { const h = Math.atan2(p.z - z, p.x - x), turn = Math.abs(angDiff(h, h0)); if (turn > 0.2) want = Math.min(want, Math.sqrt(clamp(8 / turn, 7, 200) + 2 * 2.2 * Math.max(0, run - 3))); h0 = h; }
        run += L; if (p.sig && this.signals.get(p.sig) !== 2 && run > 2.5) stop = Math.min(stop, run - 3.6); x = p.x; z = p.z; if (run > 55) break;
      }
      tgt ??= [x, z];
      // vehicles ahead
      let gap = stop, byCar = false; const half = c.spec.L / 2;
      const see = (ox, oz, ol, isP) => { const dx = ox - c.x, dz = oz - c.z, fx = dx * f[0] + dz * f[1]; if (fx < 0.5 || fx > 34) return; const td = [tgt[0] - c.x, tgt[1] - c.z], tl = Math.hypot(...td) || 1, bend = fx > look ? 0.6 : 0.4, ux = f[0] * (1 - bend) + (td[0] / tl) * bend, uz = f[1] * (1 - bend) + (td[1] / tl) * bend, lat = Math.abs(-dx * uz + dz * ux); if (lat < 1.85) { const g = fx - half - ol - 1.6; if (g < gap) { gap = g; byCar = !isP; } } };
      if (c.ghost <= 0) for (const o of all) if (o !== c && Math.abs(o.x - c.x) < 35 && Math.abs(o.z - c.z) < 35 && (angDiff(o.psi, c.psi) ** 2 < 5.5 || o.v < 0.5)) see(o.x, o.z, o.spec.L / 2);
      see(player.x, player.z, 2.1, true); c.ghost -= dt;
      want = Math.min(want, gap > 0 ? Math.sqrt(2 * 2.8 * gap) : 0); if (c.stun > 0) { c.stun -= dt; want = 0; }
      c.v += clamp(want - c.v, -7.5 * dt, 2.1 * dt); if (c.v < 0.05 && want < 0.05) c.v = 0;
      if (c.v < 0.4 && byCar) { c.wait += dt; if (c.wait > 7) { c.ghost = 2.5; c.wait = 0; } } else c.wait = 0;
      const des = Math.atan2(tgt[1] - c.z, tgt[0] - c.x), kmax = (c.v * 0.62) / 2.7; c.psi += clamp(angDiff(des, c.psi) * 2.6 * clamp(c.v / 4, 0, 1), -kmax, kmax) * dt; c.x += Math.cos(c.psi) * c.v * dt; c.z += Math.sin(c.psi) * c.v * dt;
      if (Math.hypot(c.x - player.x, c.z - player.z) < 7) this.touch(c, player);
      this.place(c);
    }
  }
  touch(c, p) {
    const f = [Math.cos(c.psi), Math.sin(c.psi)];
    for (const k of [1.3, 0, -1.3]) for (const [x, z] of p.circles()) {
      const ox = c.x + f[0] * k, oz = c.z + f[1] * k, dx = x - ox, dz = z - oz, d = Math.hypot(dx, dz), R = 1.78; if (d >= R || d < 1e-4) continue;
      const nx = dx / d, nz = dz / d, hit = p.impulse(x - nx * 0.89, z - nz * 0.89, nx, nz, R - d, f[0] * c.v, f[1] * c.v, 0.55);
      c.x -= nx * (R - d) * 0.45; c.z -= nz * (R - d) * 0.45; if (hit > 0.5) { c.v = Math.max(0, c.v * 0.4 - (nx * f[0] + nz * f[1]) * hit * 0.4); c.stun = 2.5; }
    }
  }
  place(c) { this.o.position.set(c.x, 0, c.z); this.o.rotation.set(0, -c.psi, 0); this.o.updateMatrix(); this.fleets[c.type].set(c.idx, this.o.matrix, c.color); }
}
