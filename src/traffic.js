// AI traffic that follows the real one-way system, obeys the lights and queues behind you.
import * as THREE from 'three';
import { Area } from './area.js';
import { openStreets } from './kerbside.js';
import { rng, pick, clamp, angDiff, damp } from './util.js';
import { Fleet, COLORS, SPECS, placed } from './cars.js';

const AWAY = 480; // cars further away than this come back into the streets around the player
export class Traffic {
  constructor(scene, map, signals, n = 18, surf = () => 1, solid = () => false) {
    this.surf = surf;
    this.signals = signals;
    this.r = rng(Date.now() & 0xffff);
    this.out = new Map();
    this.edges = [];
    const sig = new Set(map.signals.map((s) => s.id)),
      dirs = new Map(map.signals.map((s) => [s.id, s.d]));
    const inner = new Area(map.bounds),
      ok = (p) => inner.has(...p, 12);
    const add = (r, i, j) => {
      const a = r.p[i],
        b = r.p[j];
      if (!ok(a) || !ok(b)) return;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.05) return;
      const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
        main = r.k.startsWith('secondary'),
        lanes = r.l ?? 1,
        sd = dirs.get(r.nd[j]);
      // with a cycle lane the cars' lanes lie off the middle: one against the way, the others along it
      const lane = r.bike && (r.w - r.bike) / lanes,
        beside =
          r.bike &&
          (j < i ? [r.w / 2 - lane / 2] : Array.from({ length: lanes - 1 }, (_, k) => -r.w / 2 + lane * (k + 1.5)));
      const e = {
        a,
        b,
        na: r.nd[i],
        nb: r.nd[j],
        d,
        L,
        v: main ? 13.4 : 8,
        off:
          beside ||
          (r.o
            ? main && lanes > 1
              ? [-1, 1].map((k) => ((k * (r.w - 0.6)) / lanes) * (lanes > 2 ? 1 : 0.5))
              : [main ? 0 : -0.75]
            : main
              ? [r.w / 4]
              : [Math.min(r.w / 4, 1.35)]),
        sig: sig.has(r.nd[j]) && sd && sd[0] * d[0] + sd[1] * d[1] > 0.5 ? r.nd[j] : 0,
        j: r.j[j],
      };
      this.edges.push(e);
    };
    for (const r of map.roads)
      if (r.nd && r.k !== 'service' && !r.minor && (r.o || r.w >= 5))
        for (let i = 1; i < r.p.length; i++) {
          add(r, i - 1, i);
          if (!r.o) add(r, i, i - 1);
        }
    this.edges = openStreets(this.edges, solid);
    for (const e of this.edges) (this.out.get(e.na) ?? this.out.set(e.na, []).get(e.na)).push(e);
    const types = Object.keys(SPECS).filter((t) => t !== 'fastback'), // that one is the player's
      per = {};
    this.cars = Array.from({ length: n }, (_, i) => {
      const type = types[i % 4];
      return {
        type,
        idx: (per[type] = (per[type] ?? -1) + 1),
        spec: SPECS[type],
        color: new THREE.Color(pick(this.r, COLORS)),
        x: 0,
        z: 0,
        psi: 0,
        v: 0,
        wait: 0,
        ghost: 0,
        stun: 0,
        side: 0,
        sideT: 0,
        roll: 0,
        dr: 0,
        pitch: 0,
        dp: 0,
        turn: 0,
        nice: 0.85 + this.r() * 0.3,
        gapT: 1 + this.r() * 0.6,
      };
    });
    this.fleets = Object.fromEntries(types.map((t) => [t, new Fleet(t, (per[t] ?? 0) + 1, scene)]));
    this.time = 0;
    this.pace = 1; // everybody drives slower in bad weather
    this.cars.forEach((c) => this.spawn(c, { x: 0, z: 0 }, 35));
  }
  /** Frees the road around the player and ahead of them, so that a drive never begins in a queue. */
  clear(player, ahead = 60) {
    const [fx, fz] = [Math.cos(player.psi), Math.sin(player.psi)];
    for (const c of this.cars) {
      const x = c.x - player.x,
        z = c.z - player.z,
        along = x * fx + z * fz;
      if (along > -12 && along < ahead && Math.abs(z * fx - x * fz) < 6) this.spawn(c, player);
    }
  }
  spawn(c, player, min = 130) {
    for (let k = 0; k < 160; k++) {
      const e = pick(this.r, this.edges);
      if (e.L < 6 || (e.v < 10 && this.r() < 0.5)) continue;
      const x = (e.a[0] + e.b[0]) / 2,
        z = (e.a[1] + e.b[1]) / 2,
        d = Math.hypot(x - player.x, z - player.z);
      if (
        d < min ||
        d > AWAY - 60 ||
        // nobody appears out of thin air on the open road ahead
        (k < 100 &&
          d < 280 &&
          (x - player.x) * Math.cos(player.psi ?? 0) + (z - player.z) * Math.sin(player.psi ?? 0) > d * 0.7) ||
        this.cars.some((o) => o !== c && Math.hypot(o.x - x, o.z - z) < 14)
      )
        continue;
      c.lane = this.r();
      const o = e.off[Math.floor(c.lane * e.off.length)];
      Object.assign(c, {
        x: x - e.d[1] * o,
        z: z + e.d[0] * o,
        psi: Math.atan2(e.d[1], e.d[0]),
        v: e.v * 0.6,
        wait: 0,
        ghost: 0,
        edge: e,
        path: [],
        stun: 0,
      });
      this.node(c, e);
      return;
    }
  }
  node(c, e) {
    // append the far end of an edge, offset into the correct lane, mitred with the next edge
    const nx = (this.out.get(e.nb) ?? []).filter((k) => k.nb !== e.na && k.d[0] * e.d[0] + k.d[1] * e.d[1] > -0.75);
    const n = nx.length
      ? pick(
          this.r,
          nx.some((k) => k.d[0] * e.d[0] + k.d[1] * e.d[1] > 0.9) && this.r() < 0.55
            ? nx.filter((k) => k.d[0] * e.d[0] + k.d[1] * e.d[1] > 0.9)
            : nx,
        )
      : null;
    const lane = (q) => q.off[Math.floor(c.lane * q.off.length)],
      o = lane(e);
    let px = -e.d[1] * o,
      pz = e.d[0] * o;
    if (n) {
      const o2 = lane(n);
      px = (px - n.d[1] * o2) / 2;
      pz = (pz + n.d[0] * o2) / 2;
    }
    const bend = n ? Math.atan2(e.d[0] * n.d[1] - e.d[1] * n.d[0], e.d[0] * n.d[0] + e.d[1] * n.d[1]) : 0;
    c.path.push({
      x: e.b[0] + px,
      z: e.b[1] + pz,
      v: e.v,
      sig: e.sig,
      end: !n,
      j: e.j && !e.sig ? e.nb : 0,
      bend: Math.abs(bend) > 0.5 ? Math.sign(bend) : 0,
      rank: e.v,
    });
    c.edge = n;
  }
  update(dt, player, people = []) {
    this.time += dt;
    const all = this.cars;
    for (const c of all) {
      while (c.edge && c.path.length < 14) this.node(c, c.edge);
      if (!c.path.length || Math.hypot(c.x - player.x, c.z - player.z) > AWAY) {
        this.spawn(c, player);
        continue;
      }
      const f = [Math.cos(c.psi), Math.sin(c.psi)];
      while (
        c.path.length &&
        (c.path[0].x - c.x) * f[0] + (c.path[0].z - c.z) * f[1] < 1.2 &&
        Math.hypot(c.path[0].x - c.x, c.path[0].z - c.z) < 7
      ) {
        const p = c.path.shift();
        if (p.end) c.path.length = 0;
      }
      if (!c.path.length) {
        if (Math.hypot(c.x - player.x, c.z - player.z) > 70) this.spawn(c, player, 90);
        else c.v = 0;
        if (!c.path?.length) {
          this.place(c);
          c.wait += dt;
          if (c.wait > 6) this.spawn(c, player, 60);
          continue;
        }
      }
      // look-ahead: steering target, curvature speed, stop lines
      const look = 3.2 + c.v * 0.55;
      let x = c.x,
        z = c.z,
        run = 0,
        tgt = null,
        want = c.path[0].v,
        stop = 1e9,
        h0 = c.psi;
      for (const p of c.path) {
        const L = Math.hypot(p.x - x, p.z - z);
        if (!tgt && run + L >= look) {
          const t = (look - run) / L;
          tgt = [x + (p.x - x) * t, z + (p.z - z) * t];
        }
        if (L > 0.6) {
          const h = Math.atan2(p.z - z, p.x - x),
            turn = Math.abs(angDiff(h, h0));
          if (turn > 0.2) want = Math.min(want, Math.sqrt(clamp(8 / turn, 7, 200) + 2 * 2.2 * Math.max(0, run - 3)));
          h0 = h;
        }
        run += L;
        if (p.sig && this.signals.get(p.sig) !== 2 && run > 2.5) stop = Math.min(stop, run - 3.6);
        x = p.x;
        z = p.z;
        if (run > 55) break;
      }
      tgt ??= [x, z];
      // vehicles ahead
      let gap = stop,
        byCar = false,
        vLead = 0;
      const half = c.spec.L / 2;
      const see = (ox, oz, ol, isP, ov = 0) => {
        const dx = ox - c.x,
          dz = oz - c.z,
          fx = dx * f[0] + dz * f[1];
        if (fx < 0.5 || fx > 34) return;
        const td = [tgt[0] - c.x, tgt[1] - c.z],
          tl = Math.hypot(...td) || 1,
          bend = fx > look ? 0.6 : 0.4,
          ux = f[0] * (1 - bend) + (td[0] / tl) * bend,
          uz = f[1] * (1 - bend) + (td[1] / tl) * bend,
          lat = Math.abs(-dx * uz + dz * ux);
        if (lat < 1.85) {
          const g = fx - half - ol - 1.6;
          if (g < gap) {
            gap = g;
            byCar = !isP;
            vLead = ov;
          }
        }
      };
      if (c.ghost <= 0)
        for (const o of all)
          if (
            o !== c &&
            Math.abs(o.x - c.x) < 35 &&
            Math.abs(o.z - c.z) < 35 &&
            (angDiff(o.psi, c.psi) ** 2 < 5.5 || o.v < 0.5)
          )
            see(o.x, o.z, o.spec.L / 2, false, Math.max(0, o.v * Math.cos(o.psi - c.psi)));
      see(player.x, player.z, 2.1, true, Math.max(0, player.vx * f[0] + player.vz * f[1]));
      c.ghost -= dt;
      const kerb = gap;
      for (const p of people)
        if (p.on && p.road && Math.abs(p.x - c.x) < 22 && Math.abs(p.z - c.z) < 22) see(p.x, p.z, 0.4, true);
      if (gap < kerb) byCar = false; // stop for people in the road
      // right of way: at an uncontrolled junction give way to bigger roads, then to the right
      const J = c.path.findIndex((p) => p.j);
      if (J >= 0 && J < 4 && c.ghost <= 0) {
        const q = c.path[J],
          d = Math.hypot(q.x - c.x, q.z - c.z);
        if (d < 16 && d > 5)
          for (const o of all) {
            if (o === c) continue;
            const k = o.path?.find((p) => p.j === q.j);
            if (!k) continue;
            const od = Math.hypot(k.x - o.x, k.z - o.z),
              a = angDiff(o.psi, c.psi);
            if (od > 20 || Math.abs(a) < 0.6 || o.v < 0.3) continue;
            if (k.rank > q.rank + 1 || (k.rank > q.rank - 1 && a < -0.6 && a > -2.4)) {
              if (d - 5 < gap) {
                gap = d - 5;
                vLead = 0;
                byCar = true;
              }
            }
          }
      }
      // squeeze past something that has been standing in the lane
      if (c.v < 1 && gap < 5 && gap < stop) {
        if ((c.stuck = (c.stuck ?? 0) + dt) > 2.4 && !c.sideT) {
          for (const s of [-2.7, 2.7]) {
            const ok = [2, 5, 8, 11].every(
              (k) =>
                this.surf(c.x + f[0] * k - f[1] * s, c.z + f[1] * k + f[0] * s) === 1 &&
                !all.some(
                  (o) =>
                    o !== c && Math.hypot(o.x - (c.x + f[0] * k - f[1] * s), o.z - (c.z + f[1] * k + f[0] * s)) < 3,
                ),
            );
            if (ok) {
              c.sideT = s;
              c.pass = 5;
              c.stuck = 0;
              break;
            }
          }
        }
      } else c.stuck = 0;
      if (c.sideT && (c.pass -= dt) < 0) c.sideT = 0;
      c.side = damp(c.side, c.sideT, 1.6, dt);
      if (Math.abs(c.side) > 0.05) {
        tgt[0] -= f[1] * c.side;
        tgt[1] += f[0] * c.side;
        if (c.sideT) gap = Math.max(gap, 3.5);
      }
      want *= c.nice * this.pace;
      if (c.stun > 0) {
        c.stun -= dt;
        want = 0;
      }
      // intelligent driver model: smooth gaps, no jerky stops
      const v0 = Math.max(want, 0.1),
        dv = c.v - vLead,
        s0 = 1.2 + Math.max(0, c.v * c.gapT + (c.v * dv) / (2 * Math.sqrt(2.1 * 2.8))),
        acc = clamp(
          want < 0.05 ? -5 : 2.1 * (1 - (c.v / v0) ** 4 - (gap < 60 ? (s0 / Math.max(gap + 0.8, 0.3)) ** 2 : 0)),
          -7.5,
          2.1,
        );
      const vOld = c.v;
      c.v = Math.max(0, c.v + acc * dt);
      if (gap < 0.05) c.v = Math.min(c.v, vLead);
      if (c.v < 0.05 && want < 0.05) c.v = 0;
      if (c.v < 0.4 && byCar) {
        c.wait += dt;
        if (c.wait > 7) {
          c.ghost = 2.5;
          c.wait = 0;
        }
      } else c.wait = 0;
      const des = Math.atan2(tgt[1] - c.z, tgt[0] - c.x),
        kmax = (c.v * 0.62) / 2.7,
        psi0 = c.psi;
      c.psi += clamp(angDiff(des, c.psi) * 2.6 * clamp(c.v / 4, 0, 1), -kmax, kmax) * dt;
      c.x += Math.cos(c.psi) * c.v * dt;
      c.z += Math.sin(c.psi) * c.v * dt;
      if (Math.hypot(c.x - player.x, c.z - player.z) < 7) this.touch(c, player);
      // body on springs: dives under braking, leans in bends
      const ax = (c.v - vOld) / dt,
        ay = (angDiff(c.psi, psi0) / dt) * c.v;
      for (const [q, w, a] of [
        ['pitch', 'dp', -ax * 0.0085],
        ['roll', 'dr', ay * 0.011],
      ]) {
        c[w] += ((a - c[q]) * 70 - c[w] * 7) * dt;
        c[q] = clamp(c[q] + c[w] * dt, -0.09, 0.09);
      }
      const bend = c.path.slice(0, 4).find((p, i) => p.bend && Math.hypot(p.x - c.x, p.z - c.z) < 26),
        side = Math.abs(c.sideT) ? Math.sign(c.sideT) : bend ? bend.bend : 0;
      this.fleets[c.type].signal(
        c.idx,
        acc < -0.6 || c.v < 0.2 ? 1 : 0,
        side && (this.time * 1.5) % 1 < 0.55 ? side : 0,
      );
      this.place(c);
    }
  }
  touch(c, p) {
    const f = [Math.cos(c.psi), Math.sin(c.psi)];
    for (const k of [1.3, 0, -1.3])
      for (const [x, z] of p.circles()) {
        const ox = c.x + f[0] * k,
          oz = c.z + f[1] * k,
          dx = x - ox,
          dz = z - oz,
          d = Math.hypot(dx, dz),
          R = 1.78;
        if (d >= R || d < 1e-4) continue;
        const nx = dx / d,
          nz = dz / d,
          hit = p.impulse(x - nx * 0.89, z - nz * 0.89, nx, nz, R - d, f[0] * c.v, f[1] * c.v, 0.55);
        c.x -= nx * (R - d) * 0.45;
        c.z -= nz * (R - d) * 0.45;
        if (hit > 0.5) {
          c.v = Math.max(0, c.v * 0.4 - (nx * f[0] + nz * f[1]) * hit * 0.4);
          c.stun = 2.5;
        }
      }
  }
  place(c) {
    this.fleets[c.type].set(c.idx, placed(SPECS[c.type], c.x, c.z, c.psi, 0, c.pitch, c.roll), c.color);
  }
}
