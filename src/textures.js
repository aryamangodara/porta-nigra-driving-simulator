// All textures are generated at load time - no image assets needed.
import * as THREE from 'three';
import { rng, clamp } from './util.js';
import { Q } from './quality.js';

/** Tileable fractal value noise, returned as a sampler over [0,1)^2. */
function noise(seed, base = 4, oct = 5) {
  const r = rng(seed),
    grids = [];
  for (let o = 0; o < oct; o++) {
    const n = base << o;
    grids.push([n, Float32Array.from({ length: n * n }, r)]);
  }
  return (u, v) => {
    let s = 0,
      a = 0.5,
      t = 0;
    for (const [n, g] of grids) {
      const x = u * n,
        y = v * n,
        xi = Math.floor(x),
        yi = Math.floor(y);
      let fx = x - xi,
        fy = y - yi;
      fx = fx * fx * (3 - 2 * fx);
      fy = fy * fy * (3 - 2 * fy);
      const x0 = ((xi % n) + n) % n,
        y0 = ((yi % n) + n) % n,
        x1 = (x0 + 1) % n,
        y1 = (y0 + 1) % n;
      s +=
        a *
        ((g[y0 * n + x0] * (1 - fx) + g[y0 * n + x1] * fx) * (1 - fy) +
          (g[y1 * n + x0] * (1 - fx) + g[y1 * n + x1] * fx) * fy);
      t += a;
      a *= 0.5;
    }
    return s / t;
  };
}
const canvas = (w, h = w) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const finish = (c, srgb, aniso = 8) => {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
function normalFrom(h, W, H, k) {
  const c = canvas(W, H),
    x = c.getContext('2d'),
    im = x.createImageData(W, H),
    d = im.data;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const dx = (h[j * W + ((i + 1) % W)] - h[j * W + ((i - 1 + W) % W)]) * k;
      const dy = (h[((j + 1) % H) * W + i] - h[((j - 1 + H) % H) * W + i]) * k;
      const l = 1 / Math.hypot(dx, dy, 1),
        o = (j * W + i) * 4;
      d[o] = (-dx * l * 0.5 + 0.5) * 255;
      d[o + 1] = (dy * l * 0.5 + 0.5) * 255;
      d[o + 2] = (l * 0.5 + 0.5) * 255;
      d[o + 3] = 255;
    }
  x.putImageData(im, 0, 0);
  return finish(c, false);
}
/** fn(u,v) -> [r,g,b (0..255), height, roughness 0..1] */
function surface(size, k, fn) {
  if (size > Q.tex) {
    k *= Q.tex / size;
    size = Q.tex;
  }
  const c = canvas(size),
    x = c.getContext('2d'),
    im = x.createImageData(size, size),
    d = im.data,
    h = new Float32Array(size * size),
    rc = canvas(size),
    rx = rc.getContext('2d'),
    ri = rx.createImageData(size, size);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const q = fn(i / size, j / size),
        o = j * size + i;
      d[o * 4] = q[0];
      d[o * 4 + 1] = q[1];
      d[o * 4 + 2] = q[2];
      d[o * 4 + 3] = 255;
      h[o] = q[3];
      ri.data[o * 4 + 1] = clamp(q[4] ?? 1, 0, 1) * 255;
      ri.data[o * 4 + 3] = 255;
    }
  x.putImageData(im, 0, 0);
  rx.putImageData(ri, 0, 0);
  return { map: finish(c, true), normalMap: normalFrom(h, size, size, k), roughnessMap: finish(rc, false) };
}
/** Rows of blocks: returns {edge 0..1, id} */
function blocks(rows, cols, seed, gap, jitter = 0.5) {
  const r = rng(seed),
    offs = Array.from({ length: rows }, (_, i) => (i % 2 ? 0.5 : 0) + (r() - 0.5) * jitter);
  const ids = Float32Array.from({ length: rows * (cols + 1) }, r);
  return (u, v) => {
    const y = v * rows,
      ry = Math.floor(y) % rows,
      x = (((u * cols + offs[ry]) % cols) + cols) % cols,
      rx = Math.floor(x);
    const fx = x - rx,
      fy = y - Math.floor(y);
    const e = Math.min(Math.min(fx, 1 - fx) / cols, Math.min(fy, 1 - fy) / rows);
    return [clamp(e / gap, 0, 1), ids[ry * (cols + 1) + rx]];
  };
}

export function makeTextures() {
  const n1 = noise(11, 4, 6),
    n2 = noise(23, 16, 5),
    fine = noise(37, 128, 2),
    T = {};
  const rgb = (r, g, b, k, h, rough) => [r * k, g * k, b * k, h, rough];

  T.asphalt = surface(1024, 2.6, (u, v) => {
    const f = fine(u, v),
      s = f > 0.74 ? 1.14 : 1,
      big = n1(u, v);
    const crack = Math.abs(n2(u + 0.3, v) - 0.5) < 0.006 && big > 0.52 ? 0.6 : 1;
    return rgb(
      88,
      85,
      80,
      (0.78 + f * 0.2 + big * 0.16) * s * crack,
      f + (crack < 1 ? -0.8 : 0),
      crack < 1 ? 1 : 0.98 - (f > 0.6 ? 0.22 : 0.05) - big * 0.12,
    );
  });
  const pv = blocks(8, 6, 5, 0.004);
  T.paving = surface(512, 3, (u, v) => {
    const [e, id] = pv(u, v),
      f = fine(u, v),
      b = n1(u, v);
    return rgb(166, 157, 143, (0.62 + 0.3 * e) * (0.88 + id * 0.16) * (0.82 + b * 0.24 + f * 0.1), e * 1.2 + f * 0.25);
  });
  const cb = blocks(14, 12, 9, 0.014, 0.3);
  T.cobble = surface(1024, 5, (u, v) => {
    const w = (n2(u, v) - 0.5) * 0.02,
      [e, id] = cb((u + w + 1) % 1, (v + w + 1) % 1),
      f = fine(u, v),
      s = Math.sqrt(e);
    return rgb(
      134,
      122,
      110,
      (0.42 + 0.5 * s) * (0.78 + id * 0.34) * (0.85 + f * 0.25),
      s * 2 + f * 0.3,
      1 - s * (0.3 + id * 0.14) + f * 0.06,
    );
  });
  const sl = blocks(16, 16, 15, 0.0035, 0.2);
  T.slab = surface(512, 2, (u, v) => {
    const [e, id] = sl(u, v),
      f = fine(u, v),
      b = n1(u, v);
    return rgb(
      150,
      147,
      141,
      (0.7 + 0.22 * e) * (0.92 + id * 0.1) * (0.8 + b * 0.25 + f * 0.12),
      e + f * 0.3,
      1 - e * (0.14 + id * 0.14),
    );
  });
  T.grass = surface(512, 2.5, (u, v) => {
    const f = fine(u, v),
      b = n1(u, v),
      m = n2(u, v),
      k = 0.55 + f * 0.6 + b * 0.25;
    return [(74 + m * 34) * k, (98 + m * 14) * k, 40 * k, f * 1.6];
  });
  T.yard = surface(512, 3, (u, v) => {
    // loose gravel
    const f = fine(u, v),
      b = n1(u, v),
      m = n2(u, v),
      p = f > 0.6 ? 1.18 : f < 0.36 ? 0.7 : 1;
    return rgb(138, 130, 117, (0.68 + f * 0.16 + b * 0.18 + (m > 0.6 ? -0.05 : 0)) * (1 + (p - 1) * 0.5), f * 0.9);
  });
  const st = blocks(8, 5, 3, 0.006, 0.6);
  T.stone = surface(1024, 5, (u, v) => {
    const [e, id] = st(u, v),
      f = fine(u, v),
      b = n1(u, v),
      m = n2(u, v);
    const soot = clamp((b - 0.42) * 3.2, 0, 1),
      chip = m > 0.66 ? 0.8 : 1;
    const k = (0.4 + 0.6 * e) * (0.72 + id * 0.5) * (0.78 + f * 0.4) * chip;
    return [
      (128 - 66 * soot) * k,
      (110 - 56 * soot) * k,
      (86 - 40 * soot) * k,
      e * 2.4 + m * 1.6 + f * 0.5,
      1 - e * 0.1 - soot * 0.12,
    ];
  });
  const sb = blocks(9, 7, 41, 0.0035, 0.8);
  T.sandstone = surface(1024, 5, (u, v) => {
    // pale, tinted per vertex
    const [e, id] = sb(u, v),
      f = fine(u, v),
      b = n1(u, v),
      m = n2(u, v),
      k = (0.66 + 0.34 * e) * (0.88 + id * 0.16) * (0.86 + f * 0.2) * (0.86 + b * 0.24);
    return [238 * k, (229 + id * 5) * k, (217 + (1 - id) * 10) * k, e * 1.5 + m * 0.9 + f * 0.4, 0.95];
  });
  const rf = blocks(28, 18, 7, 0.0045, 0.1);
  T.roof = surface(512, 3, (u, v) => {
    const [e, id] = rf(u, v),
      f = fine(u, v),
      b = n1(u, v),
      fy = (v * 28) % 1;
    return rgb(
      235,
      235,
      235,
      (0.55 + 0.3 * e) * (0.75 + id * 0.35) * (0.8 + b * 0.3) * (0.92 + f * 0.12),
      e * 0.8 + fy * 1.4,
      0.95 - e * 0.2 - id * 0.15,
    );
  });
  T.bark = surface(256, 3, (u, v) => {
    const m = n2(u * 1, (v * 0.25) % 1),
      f = fine(u, v),
      patch = n1(u, v) > 0.55 ? 1.35 : 1;
    return rgb(112, 101, 82, (0.5 + m * 0.6 + f * 0.15) * patch, m * 2 + f);
  });
  T.noise = surface(256, 1, (u, v) => {
    const b = n1(u, v) * 255;
    return [b, n2(u, v) * 255, fine(u, v) * 255, 0];
  }).map;
  T.noise.colorSpace = THREE.NoColorSpace;
  T.leaf = leafCard();
  T.glow = glow();
  T.facades = {
    old: facade(1, 'old'),
    plain: facade(2, 'plain'),
    office: facade(3, 'office'),
    shop: facade(4, 'shop'),
    ground: facade(5, 'ground'),
    blank: facade(6, 'blank'),
  };
  return T;
}

function leafCard() {
  const c = canvas(512),
    x = c.getContext('2d'),
    r = rng(8);
  for (let i = 0; i < 420; i++) {
    const a = r() * 6.283,
      d = Math.sqrt(r()) * 205,
      s = 13 + r() * 13,
      l = 24 + (i / 420) * 22;
    x.save();
    x.translate(256 + Math.cos(a) * d, 256 + Math.sin(a) * d);
    x.rotate(r() * 6.283);
    x.fillStyle = `hsl(${78 + r() * 22},${36 + r() * 14}%,${l}%)`;
    x.beginPath();
    x.moveTo(-s, 0);
    x.quadraticCurveTo(-s * 0.2, -s * 0.75, s, 0);
    x.quadraticCurveTo(-s * 0.2, s * 0.75, -s, 0);
    x.fill();
    x.restore();
  }
  // Bleed colour under transparent texels so mipmaps do not get dark fringes.
  const im = x.getImageData(0, 0, 512, 512),
    d = im.data;
  for (let i = 0; i < d.length; i += 4)
    if (d[i + 3] < 8) {
      d[i] = 82;
      d[i + 1] = 100;
      d[i + 2] = 48;
      d[i + 3] = 1;
    }
  x.putImageData(im, 0, 0);
  const t = finish(c, true);
  t.premultiplyAlpha = false;
  return t;
}
function glow() {
  const c = canvas(128),
    x = c.getContext('2d'),
    g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.15, 'rgba(255,255,255,.45)');
  g.addColorStop(0.5, 'rgba(255,255,255,.08)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return finish(c, true);
}

/** 4x4 cells (bay x floor). Three canvases: colour, mask (R glass, G untinted trim), height. */
function facade(seed, kind) {
  const S = 1024,
    N = 4,
    q = S / N,
    r = rng(seed * 77),
    nz = noise(seed, 8, 6);
  const [C, M, H] = [canvas(S), canvas(S), canvas(S)],
    [c, m, h] = [C, M, H].map((k) => k.getContext('2d', { willReadFrequently: true }));
  c.fillStyle = '#ececec';
  c.fillRect(0, 0, S, S);
  m.fillStyle = '#000';
  m.fillRect(0, 0, S, S);
  h.fillStyle = 'rgb(128,128,128)';
  h.fillRect(0, 0, S, S);
  const box = (x, y, w, hh, col, mask, ht) => {
    if (col) {
      c.fillStyle = col;
      c.fillRect(x, y, w, hh);
    }
    if (mask) {
      m.fillStyle = mask;
      m.fillRect(x, y, w, hh);
    }
    if (ht !== undefined) {
      h.fillStyle = `rgb(${ht},${ht},${ht})`;
      h.fillRect(x, y, w, hh);
    }
  };
  const TRIM = '#0f0',
    GLASS = '#f00',
    NONE = '#000';
  const pane = (x, y, w, hh, curtains = true) => {
    const g = c.createLinearGradient(x, y, x, y + hh);
    g.addColorStop(0, '#20262b');
    g.addColorStop(1, '#0d1013');
    box(x, y, w, hh, g, GLASS, 70);
    const k = r();
    if (!curtains) return;
    if (k < 0.45) {
      // net curtains
      for (const s of [0, 1]) {
        const cw = w * (0.18 + r() * 0.2);
        c.fillStyle = 'rgba(205,200,190,.6)';
        c.fillRect(s ? x + w - cw : x, y, cw, hh);
      }
    } else if (k < 0.62) {
      c.fillStyle = 'rgba(212,206,194,.75)';
      c.fillRect(x, y, w, hh * (0.25 + r() * 0.5));
    }
  };
  const win = (x, y, w, hh, frame, cross) => {
    box(x, y, w, hh, frame, TRIM, 95);
    const f = 7,
      cols = 2,
      top = cross ? hh * 0.3 : 0,
      pw = (w - f * (cols + 1)) / cols;
    for (let i = 0; i < cols; i++) {
      const px = x + f + i * (pw + f);
      if (cross) pane(px, y + f, pw, top - f, false);
      pane(px, y + top + f, pw, hh - top - f * 2);
    }
    const g = c.createLinearGradient(0, y, 0, y + 22);
    g.addColorStop(0, 'rgba(0,0,0,.6)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x, y, w, 22);
  };
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = i * q,
        y = j * q;
      if (kind === 'old') {
        const w = 104,
          hh = 160,
          wx = x + (q - w) / 2,
          wy = y + 50,
          s = 15;
        box(wx - s, wy - s, w + 2 * s, hh + 2 * s, '#b9a48b', TRIM, 165);
        box(wx - s - 8, wy + hh + 4, w + 2 * s + 16, 14, '#c4b097', TRIM, 215);
        box(wx - s - 6, wy - s - 14, w + 2 * s + 12, 12, '#c4b097', TRIM, 215);
        win(wx, wy, w, hh, '#e6e2d8', true);
        box(x, y + q - 12, q, 9, '#d8d4cc', NONE, 160);
      } else if (kind === 'plain') {
        const w = 128,
          hh = 132,
          wx = x + (q - w) / 2,
          wy = y + 62;
        box(wx - 5, wy - 22, w + 10, 22, '#cfcfcb', TRIM, 118); // shutter box
        win(wx, wy, w, hh, '#f1f1ee', false);
        if (r() < 0.3) {
          const d = hh * (0.2 + r() * 0.7);
          box(wx, wy, w, d, '#c9c7c0', TRIM, 105);
          c.fillStyle = 'rgba(0,0,0,.14)';
          for (let k = 0; k < d; k += 7) c.fillRect(wx, wy + k, w, 2);
        }
        box(wx - 9, wy + hh, w + 18, 9, '#a9a9a6', TRIM, 200);
      } else if (kind === 'office') {
        box(x, y + 46, q, 150, '#3b3f43', TRIM, 80);
        for (let k = 0; k < 2; k++) pane(x + 8 + k * 124, y + 54, 114, 134, r() < 0.5);
        box(x, y + 40, q, 7, '#8b8d8e', TRIM, 190);
        box(x, y + 196, q, 8, '#8b8d8e', TRIM, 200);
        box(x - 6, y, 12, q, '#d9d9d9', NONE, 175);
        box(x + q - 6, y, 6, q, '#d9d9d9', NONE, 175);
      } else if (kind === 'shop') {
        box(x, y, q, q, '#2e2c2a', TRIM, 60);
        box(x, y, 20, q, '#c9c3b8', NONE, 190);
        box(x + q - 20, y, 20, q, '#c9c3b8', NONE, 190);
        box(x, y, q, 20, '#d5d0c6', NONE, 200);
        const sign = ['#8d1f22', '#1c3a5e', '#23462f', '#e8e4da', '#2b2b2b', '#b98a2a', '#5b2a4a'][Math.floor(r() * 7)];
        box(x + 20, y + 22, q - 40, 34, sign, TRIM, 215);
        box(x + 24, y + 64, q - 48, q - 82, '#3a3a3a', TRIM, 90);
        pane(x + 30, y + 70, q - 60, q - 94, false);
        const g = c.createLinearGradient(0, y + 70, 0, y + q);
        g.addColorStop(0, 'rgba(255,214,150,.42)');
        g.addColorStop(1, 'rgba(120,90,60,.2)');
        c.fillStyle = g;
        c.fillRect(x + 30, y + 70, q - 60, q - 94);
        for (let k = 0; k < 7; k++) {
          c.fillStyle = `hsla(${r() * 360},35%,${35 + r() * 30}%,.7)`;
          const bh = 20 + r() * 65;
          c.fillRect(x + 36 + k * 26, y + q - 26 - bh, 18, bh);
        }
        if (i === 1) {
          box(x + 96, y + 70, 5, q - 88, '#222', TRIM, 130);
          box(x + 160, y + 70, 5, q - 88, '#222', TRIM, 130);
        }
        box(x + 20, y + q - 24, q - 40, 24, '#6d675f', TRIM, 150);
      } else if (kind === 'ground') {
        box(x, y + q - 46, q, 46, '#9b9184', TRIM, 165);
        if (i === 2) {
          box(x + 66, y + 34, 124, q - 34, '#b5a28a', TRIM, 170);
          const col = ['#4a2f20', '#27382f', '#3a2020', '#30343a'][j];
          box(x + 80, y + 48, 96, q - 48, col, TRIM, 85);
          pane(x + 86, y + 54, 84, 30, false);
          for (const k of [0, 1]) {
            c.strokeStyle = 'rgba(0,0,0,.45)';
            c.lineWidth = 3;
            c.strokeRect(x + 88 + k * 42, y + 98, 36, 62);
            c.strokeRect(x + 88 + k * 42, y + 172, 36, 62);
          }
        } else {
          const w = 104,
            hh = 128,
            wx = x + (q - w) / 2,
            wy = y + 56;
          box(wx - 12, wy - 12, w + 24, hh + 24, '#b5a28a', TRIM, 165);
          win(wx, wy, w, hh, '#e2ded4', false);
        }
      }
    }
  // plaster grain, staining and micro height
  const ci = c.getImageData(0, 0, S, S),
    hi = h.getImageData(0, 0, S, S),
    ht = new Float32Array(S * S),
    gr = noise(seed + 50, 128, 3);
  for (let j = 0, o = 0; j < S; j++)
    for (let i = 0; i < S; i++, o++) {
      const a = nz(i / S, j / S),
        g = gr(i / S, j / S),
        k = 0.8 + a * 0.26 + g * 0.1;
      ci.data[o * 4] *= k;
      ci.data[o * 4 + 1] *= k;
      ci.data[o * 4 + 2] *= k;
      ht[o] = hi.data[o * 4] / 40 + g * 0.18;
    }
  c.putImageData(ci, 0, 0);
  if (Q.facade < S) {
    // phones: draw at full size, keep a quarter of the memory
    const F = Q.facade,
      k = S / F,
      half = (c0) => {
        const d = canvas(F);
        d.getContext('2d').drawImage(c0, 0, 0, F, F);
        return d;
      },
      h2 = new Float32Array(F * F);
    for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) h2[j * F + i] = ht[j * k * S + i * k];
    return { map: finish(half(C), true, 4), mask: finish(half(M), false, 4), normalMap: normalFrom(h2, F, F, 0.7) };
  }
  return { map: finish(C, true), mask: finish(M, false), normalMap: normalFrom(ht, S, S, 1.1) };
}
