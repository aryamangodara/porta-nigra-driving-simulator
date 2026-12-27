// All textures are generated at load time - no image assets needed.
import * as THREE from 'three';
import { rng, clamp, lerp } from './util.js';
import { LOW, Q } from './quality.js';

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
/** fn(u,v) -> [r,g,b (0..255), height, roughness 0..1, relief 0..1 for the ground shader (optional)] */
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
      ri.data[o * 4] = clamp(q[5] ?? 0, 0, 1) * 255;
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
    return [clamp(e / gap, 0, 1), ids[ry * (cols + 1) + rx], fx, fy];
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
  // worn setts: every stone has its own colour, tilt and height, so that low sun picks them out one by one
  const CR = 24,
    CC = 21,
    cb = blocks(CR, CC, 9, 0.0098, 0.42),
    SETT = [
      [130, 121, 111],
      [140, 127, 111],
      [118, 113, 108],
      [149, 137, 122],
      [124, 111, 99],
      [136, 130, 123],
    ];
  T.cobble = surface(LOW ? 768 : 1536, LOW ? 2.4 : 3.4, (u, v) => {
    const w = (n2(u, v) - 0.5) * 0.013,
      U = (u + w + 1) % 1,
      V = (v + (n2(v, u) - 0.5) * 0.011 + 1) % 1,
      [e, id, fx, fy] = cb(U, V),
      f = fine(u, v),
      m = n2((u * 2) % 1, (v * 2) % 1),
      id2 = (id * 57.31) % 1,
      id3 = (id * 191.7) % 1,
      s = Math.min(1, e * 1.15) ** 0.55, // rounded shoulders
      top = s * (0.82 + id2 * 0.3) + s * ((fx - 0.5) * (id2 - 0.5) + (fy - 0.5) * (id3 - 0.5)) * 0.3,
      c = SETT[Math.floor(id3 * SETT.length)],
      dirt = 1 - s,
      k = (0.3 + 0.6 * s) * (0.84 + id * 0.26) * (0.8 + f * 0.2 + m * 0.22);
    return [
      (c[0] * (1 - dirt * 0.4) + 92 * dirt * 0.4) * k,
      (c[1] * (1 - dirt * 0.4) + 80 * dirt * 0.4) * k,
      (c[2] * (1 - dirt * 0.4) + 62 * dirt * 0.4) * k,
      top * 1.7 + f * 0.2 + m * 0.35,
      1 - s * (0.3 + id * 0.2) + f * 0.08,
      top * 0.8,
    ];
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
  // non-slip coating with light grains, on the walkways of the bridges
  T.grit = surface(512, 1.6, (u, v) => {
    const f = fine(u, v),
      m = n2(u, v),
      grain = fine((u * 2.7 + 0.31) % 1, (v * 2.7 + 0.17) % 1) > 0.71 ? 1.55 : 1,
      k = (0.7 + f * 0.24 + n1(u, v) * 0.22) * grain;
    return [126 * k, 116 * k, 107 * k, f * 0.9 + (grain > 1 ? 0.7 : 0) + m * 0.3, 0.96 - (grain > 1 ? 0.25 : 0)];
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
  // the Römerbrücke: red sandstone above (4 m of wall per picture), basalt and limestone blocks of the Roman piers below
  const rs = blocks(10, 5, 61, 0.004, 0.9);
  T.redstone = surface(LOW ? 512 : 1024, 5, (u, v) => {
    const [e, id] = rs(u, v),
      f = fine(u, v),
      b = n1(u, v),
      m = n2(u, v),
      lime = clamp((n1((u * 3) % 1, (v * 2) % 1) - 0.62) * 4, 0, 0.45), // pale runs from the joints
      k = (0.66 + 0.34 * e) * (0.8 + id * 0.28) * (0.8 + f * 0.28) * (0.72 + b * 0.5),
      warm = (id * 7.3) % 1;
    return [
      lerp((138 + warm * 26) * k, 168, lime * 0.6),
      lerp((90 + warm * 24) * k, 148, lime * 0.6),
      lerp((76 + warm * 20) * k, 132, lime * 0.6),
      e * 2.2 + m * 1.2 + f * 0.5,
      0.95,
    ];
  });
  const bs = blocks(7, 4, 67, 0.0055, 0.7);
  T.basalt = surface(LOW ? 512 : 1024, 5, (u, v) => {
    const [e, id] = bs(u, v),
      f = fine(u, v),
      b = n1(u, v),
      m = n2(u, v),
      shade = (id * 9.7) % 1,
      dark = id < 0.76 ? 1 : 0, // black basalt, with paler blocks from later repairs in between
      k = (0.8 + f * 0.3) * (0.66 + b * 0.62) * (0.8 + m * 0.34),
      s = dark
        ? [48 + shade * 42, 47 + shade * 38, 46 + shade * 32]
        : [100 + shade * 48, 95 + shade * 45, 84 + shade * 40],
      c = s.map((q, i) => lerp([146, 133, 112][i], q, e)), // lime mortar shows between them
      moss = clamp((m - 0.6) * 4, 0, 0.5);
    return [
      lerp(c[0] * k, 74, moss),
      lerp(c[1] * k, 80, moss),
      lerp(c[2] * k, 44, moss),
      e * 3 + m * 1.8 + f * 0.6,
      0.92,
    ];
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

/** What stands in shop window number n: clothes, books, shoes, bags, bread or flowers in a lit room. */
function display(c, x, y, w, h, n, r) {
  const rect = (a, b, cw, ch, col) => {
      c.fillStyle = col;
      c.fillRect(x + a, y + b, cw, ch);
    },
    disc = (a, b, rx, ry, col) => {
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(x + a, y + b, rx, ry, 0, 0, 7);
      c.fill();
    },
    any = (l) => l[Math.floor(r() * l.length)],
    CLOTH = ['#7d3038', '#28374f', '#b9ab92', '#4d5b46', '#1f2022', '#9a7f4e', '#6e7f8d', '#c8c3b8'],
    kind = [0, 1, 2, 0, 3, 4, 0, 5, 1, 0, 3, 2, 0, 5, 4, 0][n];
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  // the room behind: back wall, ceiling, floor, spotlights
  const wall = c.createLinearGradient(0, y, 0, y + h);
  wall.addColorStop(0, '#2a2119');
  wall.addColorStop(0.3, any(['#6d5840', '#655a4b', '#5b5146', '#4e5253']));
  wall.addColorStop(1, '#2f271f');
  rect(0, 0, w, h, wall);
  rect(0, 0, w, 16, '#17130f');
  rect(0, h - 20, w, 20, '#54483a');
  for (let k = 0; k < 5; k++) {
    const a = (k + 0.5) * (w / 5),
      g = c.createRadialGradient(x + a, y + 15, 1, x + a, y + 42, 46);
    g.addColorStop(0, 'rgba(255,226,170,.8)');
    g.addColorStop(0.25, 'rgba(255,206,140,.26)');
    g.addColorStop(1, 'rgba(255,200,130,0)');
    rect(0, 10, w, h - 30, g);
    rect(a - 3, 12, 6, 3, '#fff3d8');
  }
  const shelves = (a, cw, rows, goods) => {
    rect(a - 2, 30, cw + 4, h - 48, 'rgba(24,18,13,.75)');
    for (let k = 0; k < rows; k++) {
      const top = 34 + (k * (h - 56)) / rows,
        sh = (h - 56) / rows;
      goods(a, top, cw, sh - 3);
      rect(a - 2, top + sh - 3, cw + 4, 3, '#8d7354');
    }
  };
  const row = (a, cw, step, f) => {
    for (let p = a; p < a + cw - 2;) p += f(p) + step;
  };
  if (kind === 0) {
    // clothes: rails behind, dummies in front
    row(8, w - 20, 1, (p) => (rect(p, 46 + r() * 3, 5, 30 + r() * 16, any(CLOTH)), 5));
    rect(6, 44, w - 12, 2, '#b9b2a6');
    for (let k = 0; k < 3; k++) {
      const a = w * (0.2 + k * 0.3) + r() * 8,
        top = any(CLOTH),
        low = any(CLOTH),
        b = h - 20;
      disc(a, b - 104, 5.5, 7.5, '#d8c9b4');
      rect(a - 2, b - 98, 4, 6, '#d8c9b4');
      c.fillStyle = top;
      c.beginPath();
      c.moveTo(x + a - 6, y + b - 93);
      c.lineTo(x + a + 6, y + b - 93);
      c.lineTo(x + a + 14, y + b - 86);
      c.lineTo(x + a + 15, y + b - 54);
      c.lineTo(x + a + 10, y + b - 54);
      c.lineTo(x + a + 9, y + b - 46);
      c.lineTo(x + a - 9, y + b - 46);
      c.lineTo(x + a - 10, y + b - 54);
      c.lineTo(x + a - 15, y + b - 54);
      c.lineTo(x + a - 14, y + b - 86);
      c.fill();
      if (r() < 0.4) {
        c.fillStyle = low;
        c.beginPath();
        c.moveTo(x + a - 8, y + b - 47);
        c.lineTo(x + a + 8, y + b - 47);
        c.lineTo(x + a + 14, y + b - 16);
        c.lineTo(x + a - 14, y + b - 16);
        c.fill();
        for (const s of [-6, 3]) rect(a + s, b - 16, 3, 15, '#d8c9b4');
      } else for (const s of [-8, 1]) rect(a + s, b - 47, 7, 46, low);
      rect(a - 12, b - 1, 24, 3, '#b9b2a6');
      rect(a + 4, b - 92, 9, 44, 'rgba(0,0,0,.2)');
    }
  } else if (kind === 1) {
    // books
    for (const a of [6, w / 2 + 3])
      shelves(a, w / 2 - 10, 5, (p0, top, cw, sh) =>
        row(p0, cw, 0.6, (p) => {
          const t = 2.5 + r() * 3,
            hh = sh * (0.62 + r() * 0.3);
          rect(
            p,
            top + sh - hh,
            t,
            hh,
            any(['#7c2f2c', '#2d4560', '#c9bd9f', '#3f5a44', '#a9803a', '#d9d4c6', '#51394f', '#222']),
          );
          return t;
        }),
      );
    for (let k = 0; k < 7; k++)
      rect(8 + k * 27 + r() * 5, h - 40, 17, 23, any(['#b23a32', '#e4dcc6', '#2f5673', '#d8a93c', '#46624a']));
  } else if (kind === 2) {
    // shoes
    shelves(8, w - 18, 4, (p0, top, cw, sh) =>
      row(p0 + 3, cw - 8, 5, (p) => {
        const col = any(['#2a2420', '#7a4a2c', '#d6d1c6', '#8c2f2f', '#35465c', '#b38a5a']);
        disc(p + 9, top + sh - 3, 9, 3, col);
        disc(p + 4, top + sh - 6, 4.5, 5, col);
        rect(p, top + sh - 1, 19, 1.4, '#ddd6c8');
        return 19;
      }),
    );
  } else if (kind === 3) {
    // bags, watches and jewellery on plinths
    for (let k = 0; k < 5; k++) {
      const a = 8 + k * 38,
        hh = 26 + ((k * 17) % 34),
        col = any(['#6d3b24', '#20201f', '#9c2f33', '#b89a6a', '#3f4a3c']);
      rect(a, h - 18 - hh, 28, hh, '#cfc6b6');
      rect(a + 21, h - 18 - hh, 7, hh, 'rgba(0,0,0,.2)');
      c.strokeStyle = col;
      c.lineWidth = 1.8;
      c.beginPath();
      c.arc(x + a + 14, y + h - 36 - hh, 7, Math.PI, 0);
      c.stroke();
      rect(a + 3, h - 37 - hh, 22, 19, col);
      rect(a + 12, h - 32 - hh, 4, 3, '#d9b765');
    }
    rect(w * 0.3, 34, w * 0.4, 34, '#e7dfcf');
    rect(w * 0.3 + 4, 38, w * 0.4 - 8, 26, any(['#7a2a33', '#22384c', '#4c5b45']));
  } else if (kind === 4) {
    // bakery: bread behind, cakes in the counter
    shelves(8, w - 18, 3, (p0, top, cw, sh) =>
      row(p0 + 4, cw - 10, 2.5, (p) => {
        const t = 8 + r() * 6;
        disc(p + t / 2, top + sh - 5, t / 2 + 1, 5 + r() * 2.5, any(['#b9793a', '#a3642c', '#cf9a55', '#8a5226']));
        disc(p + t / 2 - 1, top + sh - 8, t / 4, 1.6, 'rgba(255,228,170,.5)');
        return t;
      }),
    );
    rect(4, h - 52, w - 8, 34, '#d9d3c7');
    rect(6, h - 50, w - 12, 18, '#3b2f25');
    row(9, w - 22, 4, (p) => (rect(p, h - 42, 12, 9, any(['#e8d3a6', '#a7443c', '#6b3d23', '#f0e8da'])), 12));
  } else {
    // flowers in buckets
    for (let k = 0; k < 7; k++) {
      const a = 14 + k * 27,
        b = h - 20 - (k % 2) * 18;
      rect(a - 8, b - 16, 16, 18, any(['#7f8a8c', '#4b5558', '#a59c8c']));
      for (let f = 0; f < 26; f++)
        disc(
          a + (r() - 0.5) * 27,
          b - 20 - r() * 34,
          2 + r() * 2,
          2 + r() * 2,
          f < 14
            ? any(['#3d5c33', '#567a42', '#2d4728'])
            : any(['#d2566a', '#e8c04c', '#efe9dd', '#9a5aa0', '#d8713a']),
        );
    }
  }
  // the street mirrored in the pane
  const sheen = c.createLinearGradient(x, y, x + w, y + h);
  sheen.addColorStop(0, 'rgba(170,190,205,.2)');
  sheen.addColorStop(0.32, 'rgba(120,135,150,.05)');
  sheen.addColorStop(0.36, 'rgba(180,200,215,.13)');
  sheen.addColorStop(0.5, 'rgba(120,135,150,.03)');
  sheen.addColorStop(1, 'rgba(0,0,0,.18)');
  rect(0, 0, w, h, sheen);
  c.restore();
}

/** 4x4 cells (bay x floor). Three canvases: colour, mask (R glass, G untinted trim), height. */
function facade(seed, kind) {
  const S = 1024,
    N = 4,
    q = S / N,
    r = rng(seed * 77),
    nz = noise(seed, 8, 6);
  const fine = kind === 'shop' && !LOW ? 2 : 1, // shop windows are seen from close by
    [C, M, H] = [canvas(S * fine), canvas(S), canvas(S)],
    [c, m, h] = [C, M, H].map((k) => k.getContext('2d', { willReadFrequently: true }));
  c.scale(fine, fine);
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
        display(c, x + 30, y + 70, q - 60, q - 94, i + j * N, r);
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
  const ci = c.getImageData(0, 0, S * fine, S * fine),
    hi = h.getImageData(0, 0, S, S),
    ht = new Float32Array(S * S),
    gr = noise(seed + 50, 128, 3);
  for (let j = 0, o = 0; j < S; j++)
    for (let i = 0; i < S; i++, o++) {
      const u = i / S,
        v = j / S,
        a = nz(u, v),
        g = gr(u, v),
        run = nz((u * 3) % 1, (v * 0.25) % 1), // rain streaks
        k = 0.74 + a * 0.3 + g * 0.16 - Math.max(0, run - 0.55) * 0.35;
      for (let b = 0; b < fine; b++)
        for (let n = 0; n < fine; n++) {
          const p = ((j * fine + b) * S * fine + i * fine + n) * 4;
          ci.data[p] *= k;
          ci.data[p + 1] *= k;
          ci.data[p + 2] *= k;
        }
      ht[o] = hi.data[o * 4] / 40 + g * 0.42 + a * 0.3;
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
