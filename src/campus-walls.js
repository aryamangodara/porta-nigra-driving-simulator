// Facades and roofs of the university. Each building is given as its outline, its storeys and a style; everything is
// built at its true height, so that the storeys stay level while the ground slopes.
import * as THREE from 'three';
import { LOW } from './quality.js';
import { height } from './terrain.js';
import { area, rng } from './util.js';

const PANES = 8, // on one picture of windows
  PANE = 1.65; // metres

/** Collects coloured faces for one material. Texture coordinates are in metres unless given. */
export class Faces {
  constructor() {
    this.p = [];
    this.n = [];
    this.t = [];
    this.c = [];
  }
  /** Four corners in order round the face; n: the side it is seen from. */
  quad(q, n, color, uv) {
    const [a, b, c] = q,
      u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      l = Math.hypot(...m) || 1,
      s = m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0 ? -1 : 1;
    for (const k of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
      this.p.push(...q[k]);
      this.n.push((m[0] / l) * s, (m[1] / l) * s, (m[2] / l) * s);
      this.t.push(...(uv ? uv[k] : [0, 0]));
      this.c.push(...color);
    }
  }
  /** Upright box from a to b (points on the plan), y0 to y1, reaching from d0 to d1 along the normal n. */
  bar(a, b, y0, y1, n, d0, d1, color) {
    const at = (p, y, d) => [p[0] + n[0] * d, y, p[1] + n[1] * d],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      e = [(b[0] - a[0]) / l, 0, (b[1] - a[1]) / l],
      N = [n[0], 0, n[1]];
    this.quad([at(a, y0, d1), at(b, y0, d1), at(b, y1, d1), at(a, y1, d1)], N, color);
    this.quad([at(a, y1, d0), at(b, y1, d0), at(b, y1, d1), at(a, y1, d1)], [0, 1, 0], color);
    this.quad([at(a, y0, d0), at(b, y0, d0), at(b, y0, d1), at(a, y0, d1)], [0, -1, 0], color);
    this.quad([at(a, y0, d0), at(a, y0, d1), at(a, y1, d1), at(a, y1, d0)], [-e[0], 0, -e[2]], color);
    this.quad([at(b, y0, d0), at(b, y0, d1), at(b, y1, d1), at(b, y1, d0)], e, color);
  }
  /** A finished geometry with its own colour. */
  add(g, color) {
    g = g.index ? g.toNonIndexed() : g;
    this.p.push(...g.attributes.position.array);
    this.n.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) {
      this.t.push(0, 0);
      this.c.push(...color);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry(),
      f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.p, 3));
    g.setAttribute('normal', f(this.n, 3));
    g.setAttribute('uv', f(this.t, 2));
    g.setAttribute('color', f(this.c, 3));
    return g;
  }
}
export const tint = (c, k = 1) => new THREE.Color(c).multiplyScalar(k).toArray();

/** Drops corners that stand out less than d metres from the line between their neighbours. */
export function plain(p, d) {
  const q = [...p];
  for (;;) {
    let at = -1,
      least = d;
    q.forEach((b, i) => {
      const a = q[(i + q.length - 1) % q.length],
        c = q[(i + 1) % q.length],
        l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1,
        off = Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / l;
      if (off < least) {
        least = off;
        at = i;
      }
    });
    if (at < 0 || q.length < 5) return q;
    q.splice(at, 1);
  }
}
const crosses = (p) =>
  p.some((a, i) => {
    const b = p[(i + 1) % p.length];
    return p.some((c, j) => {
      if (j <= i + 1 || (i === 0 && j === p.length - 1)) return false;
      const d = p[(j + 1) % p.length],
        s = (u, v, w) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]);
      return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0;
    });
  });
/** The outline moved inwards for a terrace; the same outline again where it is too jagged for that. */
export function setBack(p, d) {
  for (const k of [1, 0.7, 0.45]) {
    const q = plain(p, 1.4 * k),
      n = q.length,
      side = q.map((a, i) => {
        const b = q[(i + 1) % n],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      }),
      s = q.map((a, i) => {
        const u = side[(i + n - 1) % n],
          v = side[i],
          w = Math.max(0.35, 1 + u[0] * v[0] + u[1] * v[1]);
        return [a[0] + ((u[0] + v[0]) * d * k) / w, a[1] + ((u[1] + v[1]) * d * k) / w];
      });
    if (area(s) > area(p) * 0.45 && !crosses(s)) return s;
  }
  return p;
}

/** Windows as one long picture of eight panes that repeats; a second picture holds the light behind them. */
export function windowPicture({ frame, seed, tall = false, tone = '#1d2730' }) {
  const S = LOW ? 128 : 256,
    r = rng(seed),
    make = () => Object.assign(document.createElement('canvas'), { width: S * PANES, height: tall ? S * 2 : S }),
    day = make(),
    night = make(),
    H = day.height,
    x = day.getContext('2d'),
    e = night.getContext('2d');
  e.fillStyle = '#000';
  e.fillRect(0, 0, night.width, H);
  for (let i = 0; i < PANES; i++) {
    const X = i * S,
      g = x.createLinearGradient(0, 0, 0, H),
      lit = r() < 0.5;
    g.addColorStop(0, '#5f7482');
    g.addColorStop(0.35, tone);
    g.addColorStop(1, '#10161b');
    x.fillStyle = g;
    x.fillRect(X, 0, S, H);
    if (lit) {
      const w = e.createLinearGradient(0, 0, 0, H);
      w.addColorStop(0, r() < 0.7 ? '#ffe2ae' : '#e6efff');
      w.addColorStop(1, '#6a4c2a');
      e.fillStyle = w;
      e.fillRect(X, 0, S, H);
    }
    // the ceiling with its lamps, shelves or a desk, somebody at work
    x.fillStyle = 'rgba(205,215,220,.34)';
    x.fillRect(X, 0, S, H * 0.07);
    x.fillStyle = 'rgba(250,250,240,.75)';
    for (let k = 0; k < 2; k++) x.fillRect(X + S * (0.14 + k * 0.45), H * 0.045, S * 0.26, H * 0.018);
    const dark = (a, b, c, d, o = 0.5) => {
      x.fillStyle = `rgba(4,7,10,${o})`;
      x.fillRect(X + a * S, b * H, c * S, d * H);
      if (lit) {
        e.fillStyle = `rgba(0,0,0,${o + 0.25})`;
        e.fillRect(X + a * S, b * H, c * S, d * H);
      }
    };
    const kind = r();
    if (kind < 0.4)
      for (let k = 0; k < 4; k++) {
        dark(0.08, 0.3 + k * 0.17, 0.84, 0.02);
        for (let b = 0.1; b < 0.88; b += 0.03 + r() * 0.04)
          dark(b, 0.2 + k * 0.17 + r() * 0.03, 0.022, 0.1, 0.3 + r() * 0.4);
      }
    else if (kind < 0.8) {
      dark(0.1, 0.72, 0.75, 0.03);
      dark(0.2 + r() * 0.3, 0.55, 0.22, 0.15, 0.7);
      dark(0.62, 0.5, 0.13, 0.5, 0.55);
      dark(0.645, 0.4, 0.08, 0.1, 0.55);
    }
    // a blind, let down by some length
    if (r() < 0.4) {
      const h = H * (0.15 + r() * 0.6);
      for (let y = 0; y < h; y += H / 34) {
        x.fillStyle = '#c9ccc8';
        x.fillRect(X, y, S, H / 34 - 1.4);
        if (lit) {
          e.fillStyle = 'rgba(20,14,8,.8)';
          e.fillRect(X, y, S, H / 34 - 1);
        }
      }
    }
    // the sky in the glass
    x.save();
    x.beginPath();
    x.rect(X, 0, S, H);
    x.clip();
    x.fillStyle = 'rgba(190,215,235,.13)';
    x.beginPath();
    x.moveTo(X + S * 0.1, H);
    x.lineTo(X + S * 0.55, 0);
    x.lineTo(X + S * 0.95, 0);
    x.lineTo(X + S * 0.5, H);
    x.fill();
    x.restore();
    const f = S * 0.035;
    for (const [c, o] of [
      [x, frame],
      [e, '#000'],
    ]) {
      c.fillStyle = o;
      c.fillRect(X, 0, f, H);
      c.fillRect(X + S - f, 0, f, H);
      c.fillRect(X, 0, S, f);
      c.fillRect(X, H - f, S, f);
      if (tall || i % 2) c.fillRect(X, H * (tall ? 0.5 : 0.3), S, f * 0.9);
    }
  }
  const tex = (c) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return new THREE.MeshStandardMaterial({
    map: tex(day),
    emissiveMap: tex(night),
    emissive: 0xffffff,
    emissiveIntensity: 0,
    vertexColors: true,
    roughness: 0.1,
    metalness: 0.25,
  });
}

/**
 * style: { wall, window, sill, head, recess, bay, post, rail, band, columns, top }
 * out: { panel, brick, metal, roof, ...glass } of Faces
 */
export function raise({ p, base, storeys, fh, style, steps = [], seed = 1 }, out) {
  const r = rng(seed),
    solid = out[style.brick ? 'brick' : 'panel'],
    glass = out[style.window],
    wall = tint(style.wall),
    top = tint(style.top ?? style.wall),
    up = [0, 1, 0],
    down = [0, -1, 0];
  let ring = plain(p, 0.25);
  if (area(ring) < 0) ring.reverse();
  const roofs = [];
  for (let k = 0; k < storeys; k++) {
    const step = steps.find((q) => q.at === k);
    if (step) {
      roofs.push([ring, base + k * fh, true]);
      ring = setBack(ring, step.by);
    }
    const y0 = base + k * fh,
      y1 = y0 + fh;
    const side = (a, b) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.04) return;
      const e = [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
        n = [e[1], -e[0]],
        N = [n[0], 0, n[1]],
        hs = [0, 0.25, 0.5, 0.75, 1].map((t) =>
          height(a[0] + (b[0] - a[0]) * t + n[0], a[1] + (b[1] - a[1]) * t + n[1]),
        ),
        [lo, hi] = [Math.min(...hs), Math.max(...hs)],
        at = (u, y, d = 0) => [a[0] + e[0] * u + n[0] * d, y, a[1] + e[1] * u + n[1] * d],
        uv = (u0, u1, v0, v1) => [
          [u0, v0],
          [u1, v0],
          [u1, v1],
          [u0, v1],
        ],
        flat = (f, u0, u1, v0, v1, d, c, t = uv(u0, u1, v0, v1)) =>
          v1 > v0 + 0.01 &&
          u1 > u0 + 0.01 &&
          f.quad([at(u0, v0, d), at(u1, v0, d), at(u1, v1, d), at(u0, v1, d)], N, c, t),
        // a shelf between two depths, seen from above or below, and the cheeks beside a deep window
        shelf = (y, u0, u1, d0, d1, from, c) =>
          solid.quad([at(u0, y, d0), at(u1, y, d0), at(u1, y, d1), at(u0, y, d1)], from, c, uv(u0, u1, d0, d1)),
        cheek = (u, v0, v1, d, s, c) =>
          solid.quad(
            [at(u, v0, 0), at(u, v0, d), at(u, v1, d), at(u, v1, 0)],
            [e[0] * s, 0, e[1] * s],
            c,
            uv(0, -d, v0, v1),
          );
      // where the ground climbs along a wall, only the part that lies in the ground has no windows
      if (hi > y0 + 1.15 && hi - lo > 0.5 && L > 6.6) {
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        side(a, m);
        side(m, b);
        return;
      }
      if (!k && lo < y0) flat(solid, 0, L, lo - 0.7, y0, 0, tint('#8f8c86'));
      if (y1 < lo + 0.4) return; // under the ground
      const buried = hi > y0 + 1.15,
        edge = style.brick ? 0.7 : 0.32;
      if (buried || L < 2.1) {
        flat(solid, 0, L, Math.max(y0, lo - 0.6), y1, 0, buried ? wall.map((v) => v * 0.92) : wall);
        return;
      }
      const ground = Math.abs(y0 - (lo + hi) / 2) < 1.5,
        deep = style.columns && ground && L > 9 ? 2 : (style.recess ?? 0.2),
        porch = deep > 1,
        sill = y0 + (porch ? 0.12 : style.sill),
        head = y1 - (porch ? 0.5 : style.head),
        shade = 0.93 + r() * 0.1;
      if (style.brick && !porch) {
        // windows one by one in the masonry
        const m = Math.max(1, Math.round((L - 1) / style.bay)),
          w = Math.min(style.wide, (L - 0.8) / m),
          c = wall.map((v) => v * shade);
        flat(solid, 0, L, y0, sill, 0, c);
        flat(solid, 0, L, head, y1, 0, c);
        let from = 0;
        for (let q = 0; q <= m; q++) {
          const mid = q < m ? ((q + 0.5) * L) / m : L + w / 2;
          flat(solid, from, Math.min(L, mid - w / 2), sill, head, 0, c);
          if (q === m) break;
          const s = Math.floor(r() * PANES) / PANES,
            z = w / PANE / PANES;
          flat(glass, mid - w / 2, mid + w / 2, sill, head, -deep, [1, 1, 1], uv(s, s + z, 0, 1));
          shelf(sill, mid - w / 2, mid + w / 2, -deep, 0.05, up, tint('#a9a59b'));
          shelf(head, mid - w / 2, mid + w / 2, -deep, 0, down, c);
          cheek(mid - w / 2, sill, head, -deep, 1, c);
          cheek(mid + w / 2, sill, head, -deep, -1, c);
          from = mid + w / 2;
        }
        return;
      }
      const u0 = porch ? 0 : edge,
        u1 = porch ? L : L - edge,
        m = Math.max(1, Math.round((u1 - u0) / PANE)),
        s = Math.floor(r() * PANES) / PANES;
      if (!porch) {
        flat(solid, 0, u0, y0, y1, 0, wall);
        flat(solid, u1, L, y0, y1, 0, wall);
      }
      flat(solid, u0, u1, y0, sill, porch ? -deep : 0, style.band ? tint(style.band) : wall);
      flat(solid, u0, u1, head, y1, 0, style.band ? tint(style.band) : wall);
      flat(glass, u0, u1, sill, head, -deep, [1, 1, 1], uv(s, s + m / PANES, 0, 1));
      shelf(porch ? y0 : sill, u0, u1, -deep, 0, up, porch ? tint('#77746e') : wall.map((v) => v * 0.9));
      shelf(head, u0, u1, -deep, 0, down, porch ? tint('#c9c7c0') : wall.map((v) => v * 0.8));
      cheek(u0, sill, head, -deep, 1, wall);
      cheek(u1, sill, head, -deep, -1, wall);
      const step2 = (L - 0.6) / Math.max(1, Math.round((L - 0.6) / (porch ? 4.95 : style.bay)));
      if (porch) {
        for (let u = 0.3; u < L; u += step2) {
          const c = at(u, 0, -0.45);
          out.metal.add(
            new THREE.CylinderGeometry(0.26, 0.26, head - lo + 0.4, LOW ? 8 : 14, 1, true).translate(
              c[0],
              (head + lo - 0.4) / 2,
              c[2],
            ),
            tint(style.columns),
          );
        }
        return;
      }
      if (style.post)
        for (let u = 0.3; u < L; u += step2) {
          const q = [a[0] + e[0] * (u - 0.09), a[1] + e[1] * (u - 0.09)],
            z = [q[0] + e[0] * 0.18, q[1] + e[1] * 0.18];
          out.metal.bar(
            q,
            z,
            style.postFrom === 'sill' ? sill - 0.05 : y0,
            style.postFrom === 'sill' ? head + 0.05 : y1,
            n,
            -0.05,
            style.out ?? 0.14,
            tint(style.post),
          );
        }
      if (style.band) out.metal.bar(a, b, y0 - 0.12, y0 + 0.1, n, 0, 0.16, tint(style.lip ?? style.band));
      if (style.rail && L > 2.6) {
        // sunshades: two rails on arms, a grille above the window
        const c = tint(style.rail);
        for (const y of [sill + 0.18, head - 0.12]) out.metal.bar(a, b, y, y + 0.06, n, 0.5, 0.56, c);
        out.metal.bar(
          a,
          b,
          head + 0.02,
          head + 0.06,
          n,
          0.06,
          0.56,
          c.map((v) => v * 1.15),
        );
        if (!LOW)
          for (let u = 0.3; u < L; u += step2) {
            const q = [a[0] + e[0] * (u - 0.03), a[1] + e[1] * (u - 0.03)],
              z = [q[0] + e[0] * 0.06, q[1] + e[1] * 0.06];
            out.metal.bar(q, z, sill - 0.3, head + 0.35, n, 0.5, 0.56, c);
            out.metal.bar(q, z, head + 0.28, head + 0.35, n, 0, 0.5, c);
          }
      }
    };
    ring.forEach((a, i) => side(a, ring[(i + 1) % ring.length]));
  }
  const y = base + storeys * fh;
  roofs.push([ring, y, false]);
  // roofs with their parapets; terraces have a railing as well
  for (const [q, h, terrace] of roofs) {
    const v = q.map((k) => new THREE.Vector2(...k));
    for (const t of THREE.ShapeUtils.triangulateShape(v, [])) {
      const f = t.map((k) => [q[k][0], h + 0.02, q[k][1]]);
      out.roof.quad(
        [f[0], f[1], f[2], f[2]],
        up,
        tint('#a9b0b6'),
        [...f, f[2]].map((k) => [k[0] / 3, k[2] / 3]),
      );
    }
    const tall = terrace ? 0.35 : (style.parapet ?? 0.75);
    q.forEach((a, i) => {
      const b = q[(i + 1) % q.length],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.05) return;
      const n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];
      out.metal.bar(a, b, h - (terrace ? 0.1 : 0.25), h + tall, n, -0.3, terrace ? 0.06 : 0.14, top);
      if (terrace && L > 1) {
        const c = tint(style.rail ?? style.railing ?? '#2f5f9e');
        for (const z of [0.62, 0.95]) out.metal.bar(a, b, h + z, h + z + 0.045, n, -0.2, -0.155, c);
      }
    });
  }
  return { ring, y, rings: roofs };
}
