// The city buses of Stadtwerke Trier (SWT): the silver Mercedes eCitaro and the older red and white Citaro.
// One curved shell; livery, windows, doors and logos are painted on canvases in metres, straight from the measurements.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOW } from './quality.js';
import { wheelGeometry } from './cars.js';
import { clamp } from './util.js';

const L = 12.14, // Citaro, two axles
  W = 2.55,
  HL = L / 2,
  HW = W / 2,
  AXLES = [3.26, -2.64],
  WHEEL = 0.48,
  ARCH = 0.58,
  SILL = 0.3,
  WALL = 2.86, // from here the wall bends into the roof
  TOP = 3.45, // highest point the canvas covers
  ROW = 3.25, // height of one canvas row: right side + front above, left side + rear below
  WIDE = 14.5,
  K = LOW ? 106 : 212; // canvas pixels per metre
const ROOF = {
  silver: [[0, WALL], [0.015, 3.0], [0.06, 3.13], [0.15, 3.24], [0.3, 3.32], [0.55, 3.36], [HW, 3.38]], // prettier-ignore
  red: [[0, WALL], [0.02, 2.93], [0.06, 2.98], [0.13, 3.01], [0.3, 3.03], [HW, 3.05]], // prettier-ignore
};
const lean = (y) => 0.13 * clamp((y - 1.15) / 1.8, 0, 1.2) ** 1.3,
  frontX = (z, y) => HL - 0.13 * (z / HW) ** 2 - lean(y);

// ---- outline seen from above, in two parts: rear right corner to front left corner, and back again
const outline = (() => {
  const pts = [],
    arc = (x, z, r, from) => {
      for (let i = 0; i <= 8; i++) {
        const a = ((from - i * 11.25) * Math.PI) / 180;
        pts.push([x + r * Math.cos(a), z + r * Math.sin(a)]);
      }
    },
    side = (dir) => {
      for (let x = -HL + 0.2; x < HL - 0.32;) {
        x += AXLES.some((a) => Math.abs(Math.abs(x * dir - a) - ARCH) < 0.12) ? 0.02 : 0.08;
        pts.push([dir * Math.min(x, HL - 0.32), dir * HW]);
      }
    },
    front = 0.3,
    rear = 0.18;
  arc(-HL + rear, HW - rear, rear, 180);
  side(1);
  arc(HL - front, HW - front, front, 90);
  for (let i = 1; i < 14; i++) pts.push([HL, (HW - front) * (1 - i / 7)]);
  arc(HL - front, -HW + front, front, 0);
  const back = pts.length;
  side(-1);
  arc(-HL + rear, -HW + rear, rear, 270);
  for (let i = 1; i < 6; i++) pts.push([-HL, (HW - rear) * (i / 3 - 1)]);
  pts.push([...pts[0]]);
  const run = (a) => {
    let s = 0;
    return a.map(([x, z], i) => [x, z, i ? (s += Math.hypot(x - a[i - 1][0], z - a[i - 1][1])) : 0]);
  };
  // the parts meet in the middle of the round corners, where there is only paint
  return [run(pts.slice(4, back - 4)), run([...pts.slice(back - 5), ...pts.slice(1, 5)])];
})();
/** Canvas metres along a row for a place on a side ('right', 'front', 'left', 'rear'). */
const middle = (() => {
  const at = (row, k, v, ok) => {
    const a = outline[row].filter(ok),
      i = Math.max(
        1,
        a.findIndex((p, j) => j && (a[j - 1][k] - v) * (p[k] - v) <= 0),
      );
    const p = a[i - 1],
      q = a[i];
    return p[2] + ((v - p[k]) / (q[k] - p[k])) * (q[2] - p[2]);
  };
  return {
    right: [0, at(0, 0, 0, (p) => p[1] > HW - 0.01)],
    front: [0, at(0, 1, 0, (p) => p[0] > HL - 0.01)],
    left: [1, at(1, 0, 0, (p) => p[1] < -HW + 0.01)],
    rear: [1, at(1, 1, 0, (p) => p[0] < -HL + 0.01)],
  };
})();
const uv = (row, s, y) => [s / WIDE, 1 - (row * ROW + TOP - y) / (2 * ROW + 0.25)];
const SWATCH = { paint: 0.25, black: 0.75, rubber: 1.25, metal: 1.75 };

function shell(roof) {
  const pos = [],
    tex = [],
    idx = [];
  outline.forEach((line, row) => {
    const n = 6,
      rows = n + roof.length,
      base = pos.length / 3;
    line.forEach(([x, z, s]) => {
      let low = SILL;
      if (Math.abs(z) > HW - 0.01)
        for (const a of AXLES)
          if (Math.abs(x - a) < ARCH) low = Math.max(low, WHEEL + Math.sqrt(ARCH ** 2 - (x - a) ** 2));
      const f = clamp((x - HL + 0.6) / 0.6, 0, 1);
      for (let j = 0; j < rows; j++) {
        const [cut, y] = j < n ? [0, low + ((WALL - low) * j) / n] : roof[j - n],
          X = x - f * (0.13 * (z / HW) ** 2 + lean(y)),
          tuck = y < 0.55 ? (0.55 - y) * 0.16 : 0; // the skirt turns in a little
        pos.push(X * (1 - cut / HL), y, z * (1 - cut / HW) * (1 - tuck / HW));
        tex.push(...uv(row, s, y));
      }
    });
    for (let i = 0; i < line.length - 1; i++)
      for (let j = 0; j < rows - 1; j++) {
        const a = base + i * rows + j,
          b = a + rows;
        idx.push(a, b, b + 1, a, b + 1, a + 1);
      }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}
/** Gives a part one plain colour from the strip at the bottom of the canvas. */
const plain = (g, swatch) => {
  g = g.index ? g.toNonIndexed() : g;
  const a = new Float32Array(g.attributes.position.count * 2);
  for (let i = 0; i < a.length; i += 2) {
    a[i] = SWATCH[swatch] / WIDE;
    a[i + 1] = 0.12 / (2 * ROW + 0.25);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(a, 2));
  return g;
};
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

function body(kind) {
  const parts = [shell(ROOF[kind])],
    add = (swatch, ...g) => parts.push(...g.map((q) => plain(q, swatch)));
  add('rubber', box(L - 0.5, 0.1, W - 0.3, 0, 0.36, 0), box(L - 0.5, 1.5, W - 1.3, 0, 1.1, 0));
  for (const x of AXLES)
    for (const e of [-1, 1]) {
      // inside of the wheel arch
      const well = new THREE.CylinderGeometry(ARCH, ARCH, 0.6, LOW ? 14 : 24, 1, true, 0, Math.PI);
      well.rotateZ(Math.PI / 2).rotateY(Math.PI / 2);
      const index = well.index.array;
      for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
      well.computeVertexNormals();
      add('rubber', well.translate(x, WHEEL, e * (HW - 0.31)));
      const { tyre } = wheelGeometry(WHEEL, false),
        turn = (g) => (e < 0 ? g.rotateY(Math.PI) : g).translate(x, WHEEL, e * (HW - 0.17)),
        dish = x > 0 ? 0.1 : -0.03; // front hubs stand out, rear ones sit deep
      add('rubber', turn(tyre.scale(1, 1, 1.35)));
      add(
        'metal',
        turn(new THREE.CylinderGeometry(0.31, 0.335, 0.03, 28).rotateX(Math.PI / 2).translate(0, 0, 0.1)),
        turn(new THREE.CylinderGeometry(0.12, 0.17, 0.07, 20).rotateX(Math.PI / 2).translate(0, 0, 0.09 + dish * 0.5)),
      );
      const holes = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        holes.push(
          new THREE.CylinderGeometry(0.03, 0.03, 0.01, 8)
            .rotateX(Math.PI / 2)
            .translate(0.235 * Math.cos(a), 0.235 * Math.sin(a), 0.116),
        );
      }
      add('rubber', ...holes.map(turn));
    }
  for (const e of [-1, 1])
    add(
      'black',
      box(0.42, 0.05, 0.05, HL - 0.03, 2.72, e * (HW - 0.04)),
      box(0.13, 0.52, 0.24, HL + 0.17, 2.42, e * (HW + 0.03)),
    );
  if (kind === 'red') {
    const hump = (len, high, wide, x) => {
      const s = new THREE.Shape();
      s.moveTo(-len / 2, 0).lineTo(-len / 2 + 0.35, high - 0.06).quadraticCurveTo(-len / 2 + 0.45, high, -len / 2 + 0.6, high); // prettier-ignore
      s.lineTo(len / 2 - 0.6, high)
        .quadraticCurveTo(len / 2 - 0.45, high, len / 2 - 0.35, high - 0.06)
        .lineTo(len / 2, 0);
      return new THREE.ExtrudeGeometry(s, { depth: wide, bevelSize: 0.05, bevelThickness: 0.08, bevelSegments: 3 }) // prettier-ignore
        .translate(x, 3.0, -wide / 2);
    };
    add('paint', hump(3.3, 0.24, 1.7, 1.6), hump(1.7, 0.14, 1.5, -3.6));
  }
  for (const p of parts)
    for (const k of Object.keys(p.attributes)) if (!['position', 'normal', 'uv'].includes(k)) p.deleteAttribute(k);
  return mergeGeometries(parts);
}

// ---- the painted skin: colour, surface (roughness, metal) and light, drawn together
function skin(kind) {
  const silver = kind === 'silver',
    make = (scale) => {
      const c = Object.assign(document.createElement('canvas'), {
          width: Math.round(WIDE * K * scale),
          height: Math.round((2 * ROW + 0.25) * K * scale),
        }),
        k = c.getContext('2d');
      return { c, k, scale: K * scale };
    },
    colour = make(1),
    surface = make(0.5),
    light = make(0.25),
    all = [colour, surface, light];
  const GLASS = ['#0b0e11', 0.05, 0.45],
    BLACK = ['#0d0e10', 0.16, 0.2],
    MATT = ['#17181a', 0.7, 0],
    SILVER = ['#a9adb1', 0.33, 0.55],
    RED = ['#d3202a', 0.3, 0.05],
    WHITE = ['#eeede6', 0.3, 0],
    BLUE = ['#1c4fa3', 0.35, 0],
    paint = silver ? SILVER : RED;
  /** Draws a path in metres on all canvases. `glow` is what shines at night. */
  const fill = ([col, rough, metal], path, glow = '#000') => {
    const styles = [col, `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`, glow];
    all.forEach(({ k }, i) => {
      k.fillStyle = styles[i];
      k.beginPath();
      path(k);
      k.fill();
    });
  };
  const rect = (x0, y0, x1, y1, r = 0) => {
      return (k) => k.roundRect(Math.min(x0, x1), -Math.max(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0), r);
    },
    poly = (...p) => {
      return (k) => {
        p.forEach(([x, y], i) => (i ? k.lineTo(x, -y) : k.moveTo(x, -y)));
        k.closePath();
      };
    },
    line = (col, w, ...p) => {
      const { k } = colour;
      k.strokeStyle = col;
      k.lineWidth = w;
      k.beginPath();
      p.forEach(([x, y], i) => (i ? k.lineTo(x, -y) : k.moveTo(x, -y)));
      k.stroke();
    },
    text = (s, x, y, size, col, font = '700', align = 'center') => {
      const { k } = colour;
      k.save();
      k.translate(x, -y);
      k.scale(0.01, 0.01); // canvases round very small letters
      k.fillStyle = col;
      k.font = `${font} ${size * 100}px Arial, Helvetica, sans-serif`;
      k.textAlign = align;
      k.textBaseline = 'middle';
      k.fillText(s, 0, 0);
      k.restore();
    };
  /** Face coordinates: metres to the right of the middle as seen from outside, and metres above the road. */
  const face = (name, draw) => {
    const [row, s] = middle[name];
    for (const { k, scale } of all) {
      k.save();
      k.setTransform(scale, 0, 0, scale, 0, 0);
      k.beginPath();
      k.rect(0, row * ROW, WIDE, ROW);
      k.clip();
      k.translate(s, row * ROW + TOP);
    }
    draw();
    for (const { k } of all) k.restore();
  };
  const swt = (x, y, h) => {
      const w = h * 2.5;
      fill(WHITE, rect(x - w / 2 - h * 0.07, y - h * 0.57, x + w / 2 + h * 0.07, y + h * 0.57));
      fill(BLUE, rect(x - w / 2, y - h / 2, x + w / 2, y + h / 2));
      fill(WHITE, poly([x - w * 0.43, y - h * 0.36], [x - w * 0.36, y - h * 0.36], [x - w * 0.27, y + h * 0.36], [x - w * 0.34, y + h * 0.36])); // prettier-ignore
      text('SWT', x + w * 0.1, y - h * 0.02, h * 0.82, '#fff', 'italic 700');
    },
    vrt = (x, y, h) => {
      line('#5fb53a', h * 0.17, [x - h * 0.92, y + h * 0.25], [x - h * 0.62, y - h * 0.4], [x - h * 0.3, y + h * 0.45], [x + h * 0.25, y + h * 0.85]); // prettier-ignore
      text('RT', x + h * 0.45, y, h * 1.05, silver ? '#7fa4e0' : '#4a72bd');
    },
    star = (x, y, r) => {
      const { k } = colour;
      k.strokeStyle = '#d9dde0';
      k.lineWidth = r * 0.13;
      k.beginPath();
      k.arc(x, -y, r, 0, 7);
      k.stroke();
      const p = [];
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 2 + (i * Math.PI) / 3,
          q = i % 2 ? r * 0.17 : r * 0.96;
        p.push([x + q * Math.cos(a), y + q * Math.sin(a)]);
      }
      fill(['#d9dde0', 0.2, 0.7], poly(...p));
    },
    signs = (x, y, n) => {
      for (let i = 0; i < n; i++) {
        const X = x + i * 0.2;
        fill(BLUE, (k) => k.arc(X, -y, 0.08, 0, 7));
        fill(WHITE, (k) => k.arc(X, -y - 0.045, 0.015, 0, 7));
        line('#fff', 0.022, [X, y + 0.025], [X, y - 0.015], [X + (i ? 0.03 : 0.02), y - 0.05]);
        line('#fff', 0.016, [X - 0.03, y - 0.005], [X + 0.03, y - 0.005]);
      }
    };
  for (const { k, scale } of all) k.setTransform(scale, 0, 0, scale, 0, 0);
  fill(paint, (k) => k.rect(0, 0, WIDE, 2 * ROW + 0.25));
  const strip = 2 * ROW;
  [paint, BLACK, MATT, ['#a4a7aa', 0.35, 0.75]].forEach((m, i) => fill(m, (k) => k.rect(i * 0.5, strip, 0.5, 0.25)));

  const INSIDE = '#d8c8a2', // light inside the bus
    BELT = silver ? 1.02 : 1.17, // lower edge of the side windows
    HEAD = 2.9;
  // ---- sides; `d` turns metres from the middle of the bus towards its front into face metres
  for (const [name, d] of [
    ['right', 1],
    ['left', -1],
  ])
    face(name, () => {
      if (!silver) {
        fill(RED, rect(-HL, 0, HL, 0.62));
        fill(WHITE, rect(-HL * d, 0.62, 5.62 * d, BELT));
        for (const a of AXLES) fill(RED, rect((a - 0.66) * d, 0, (a + 0.66) * d, 0.62));
      }
      fill(BLACK, rect(-5.95 * d, BELT, 5.62 * d, HEAD, 0.08)); // the dark band all windows sit in
      const doors = name === 'right' ? [[4.05, 5.4], [-1.85, -0.5]] : [], // prettier-ignore
        free = (x0, x1) => !doors.some(([a, b]) => x1 > a && x0 < b);
      const panes = name === 'right'
        ? [[-5.75, -4.15], [-4.08, -1.98], [-0.38, 1.16], [1.23, 2.77], [2.84, 3.94]] // prettier-ignore
        : [[-5.75, -4.15], [-4.08, -2.35], [-2.28, -0.55], [-0.48, 1.16], [1.23, 2.77], [2.84, 4.2], [4.3, 5.52]]; // prettier-ignore
      for (const [a, b] of panes) {
        if (!free(a, b)) continue;
        const driver = name === 'left' && a > 4.2,
          low = driver ? BELT - 0.1 : BELT + 0.07;
        fill(GLASS, rect(a * d, low, b * d, 2.5, 0.05), driver ? '#3a352a' : INSIDE);
        if (!driver) {
          for (let x = a + 0.3; x < b - 0.2; x += 0.78) {
            // backs of the seats
            fill(['#141b26', 0.06, 0.4], rect(x * d, low, (x + 0.42) * d, low + 0.36, 0.08), '#3d4760');
          }
          line('#1d2125', 0.018, [a * d, 2.18], [b * d, 2.18]); // tilting upper window
        }
        line('#23272b', 0.012, [a * d, low], [b * d, low], [b * d, 2.5], [a * d, 2.5], [a * d, low]);
      }
      for (const [a, b] of doors) {
        fill(MATT, rect(a, SILL, b, 2.56, 0.05));
        const m = (a + b) / 2;
        for (const [p, q] of [
          [a + 0.06, m - 0.03],
          [m + 0.03, b - 0.06],
        ]) {
          fill(GLASS, rect(p, 0.46, q, 2.46, 0.06), INSIDE);
          line('#33383d', 0.022, [p, 0.46], [q, 0.46], [q, 2.46], [p, 2.46], [p, 0.45]);
        }
        line('#d8b52c', 0.03, [m - 0.1, 0.95], [m - 0.1, 1.75]); // handrails
        line('#d8b52c', 0.03, [m + 0.1, 0.95], [m + 0.1, 1.75]);
        line('#c9ccce', 0.03, [a + 0.03, 0.36], [b - 0.03, 0.36]);
        fill(['#2f8a4a', 0.4, 0], rect(a - 0.2, 1.42, a - 0.1, 1.54, 0.01));
        if (a < 0)
          for (const x of [a + 0.33, b - 0.33]) {
            fill(['#c81e24', 0.4, 0], (k) => k.arc(x, -1.6, 0.07, 0, 7));
            fill(WHITE, rect(x - 0.045, 1.585, x + 0.045, 1.615));
          }
      }
      // joints between the panels, flaps, markers
      const joint = silver ? '#83878b' : '#c2c1ba';
      for (const x of [-4.6, -3.45, -0.2, 0.9, 2.0, 5.55])
        if (free(x - 0.1, x + 0.1)) line(joint, 0.01, [x * d, SILL], [x * d, BELT]);
      if (silver) line('#8b8f93', 0.012, [-HL, 0.56], [HL, 0.56]);
      for (const x of [-5.4, -3.6, 0.2, 2.35])
        if (free(x - 0.1, x + 0.1)) fill(['#e88a1a', 0.3, 0], rect(x * d - 0.05, 0.66, x * d + 0.05, 0.7), '#7a4000');
      fill(MATT, rect(-5.75 * d, 0.62, -4.9 * d, 1.0, 0.02)); // engine or battery cooling
      for (let y = 0.67; y < 0.98; y += 0.055) line('#3a3d40', 0.014, [-5.72 * d, y], [-4.93 * d, y]);
      for (const a of AXLES) {
        const { k } = colour;
        k.strokeStyle = silver ? '#7d8185' : '#a51820';
        k.lineWidth = 0.03;
        k.beginPath();
        k.arc(a * d, -WHEEL, ARCH + 0.01, Math.PI, 0);
        k.stroke();
      }
      if (silver) swt(name === 'right' ? 0.35 : -0.4, 0.78, 0.36);
      swt(name === 'right' ? 3.5 : -3.6, 2.7, 0.24);
      text(silver ? '100 % elektrisch' : 'Stadtwerke Trier', -4.9 * d, 2.7, 0.17, '#e4e7ea');
    });

  // ---- front
  face('front', () => {
    if (silver) {
      fill(BLACK, (k) => k.roundRect(-1.17, -3.0, 2.34, 2.42, [0.2, 0.2, 0.1, 0.1]));
      fill(GLASS, rect(-1.12, 1.13, 1.12, 2.53, 0.08), '#2c2820');
      for (const y of [0.98, 0.89]) line('#c3c8cc', 0.018, [-1.12, y + 0.03], [-0.5, y], [0.5, y], [1.12, y + 0.03]);
      swt(-0.58, 0.99, 0.13);
      star(0, 0.93, 0.15);
      vrt(0.56, 1.0, 0.11);
      for (const e of [-1, 1])
        for (const i of [0, 1]) {
          fill(['#cfd6da', 0.1, 0.5], (k) => k.arc(e * (0.9 + i * 0.13), -0.69, 0.05, 0, 7), '#ffffff');
        }
    } else {
      fill(BLACK, rect(-1.13, 1.12, 1.13, 2.98, 0.1));
      fill(GLASS, rect(-1.1, 1.24, 1.1, 2.5, 0.08), '#2c2820');
      fill(WHITE, poly([-1.02, 1.14], [1.02, 1.14], [0.86, 0.7], [0.72, 0.62], [-0.72, 0.62], [-0.86, 0.7]));
      star(0, 0.86, 0.13);
      vrt(0.66, 0.98, 0.13);
      for (const e of [-1, 1]) {
        fill(['#c9d0d4', 0.08, 0.5], poly([e * 1.2, 0.86], [e * 0.93, 0.8], [e * 0.74, 0.64], [e * 1.2, 0.62]));
        for (const x of [0.92, 1.07]) fill(['#eef2f4', 0.05, 0.6], (k) => k.arc(e * x, -0.71, 0.055, 0, 7), '#ffffff');
        fill(MATT, rect(e * 0.8, 0.4, e * 1.0, 0.5, 0.03));
      }
    }
    line('#15171a', 0.035, [-0.15, 1.2], [-0.85, 1.42]); // wipers
    line('#15171a', 0.035, [0.95, 1.2], [0.15, 1.38]);
    line(silver ? '#7f8387' : '#a51820', 0.012, [-1.2, 0.58], [1.2, 0.58]);
    signs(-0.92, 0.46, silver ? 3 : 2);
  });

  // ---- rear
  face('rear', () => {
    fill(BLACK, rect(-1.08, 1.75, 1.08, 2.92, 0.1));
    fill(GLASS, rect(-0.98, 1.83, 0.98, 2.5, 0.06), INSIDE);
    if (!silver) fill(WHITE, rect(-1.0, 0.72, 1.0, 1.68, 0.04));
    line(
      silver ? '#7f8387' : '#bdbcb5',
      0.014,
      [-0.95, 0.76],
      [0.95, 0.76],
      [0.95, 1.64],
      [-0.95, 1.64],
      [-0.95, 0.76],
    );
    for (let y = 0.84; y < 1.1; y += 0.05) line(silver ? '#66696c' : '#8f8e89', 0.02, [-0.45, y], [0.45, y]);
    swt(0, 1.42, 0.26);
    for (const e of [-1, 1]) {
      fill(MATT, rect(e * 1.03, 0.82, e * 1.2, 1.6, 0.05));
      for (const [y, col, glow] of [
        [1.48, '#c4141a', '#ff1408'],
        [1.3, '#e08a1c', '#000'],
        [1.12, '#c4141a', '#ff1408'],
        [0.94, '#d9dcdd', '#000'],
      ])
        fill([col, 0.15, 0.1], (k) => k.arc(e * 1.115, -y, 0.07, 0, 7), glow);
      fill(['#a8141a', 0.3, 0], rect(e * 0.7, 0.42, e * 1.0, 0.48));
    }
  });
  const map = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const s = map(surface.c);
  return new THREE.MeshStandardMaterial({
    map: map(colour.c, true),
    roughnessMap: s,
    metalnessMap: s,
    roughness: 1,
    metalness: 1,
    emissiveMap: map(light.c, true),
    emissive: 0xffffff,
  });
}

/** Destination displays, number plates and car number of one bus. */
function displays(kind, { line, to, number }) {
  const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 384 }),
    k = c.getContext('2d'),
    led = kind === 'silver' ? '#f4f6ff' : '#ffae2b';
  k.fillStyle = '#060607';
  k.fillRect(0, 0, 1024, 384);
  k.textBaseline = 'middle';
  const say = (s, x, y, size, wide, col = led, align = 'left') => {
    k.fillStyle = col;
    k.font = `700 ${size}px "Courier New", monospace`;
    k.textAlign = align;
    k.fillText(s, x, y, wide);
  };
  say(line, 20, 98, 150, 190);
  to.forEach((s, i) => say(s, 610, to.length > 1 ? 56 + i * 84 : 98, to.length > 1 ? 84 : 120, 740, led, 'center'));
  say(line, 10, 238, 80, 100);
  say(to.join(' '), 120, 238, 56, 380);
  say(line, 640, 238, 80, 200, led, 'center');
  k.fillStyle = '#060607'; // gaps between the single lamps
  for (let i = 0; i < 1024; i += 6) k.fillRect(i, 0, 1.6, 286);
  for (let i = 0; i < 286; i += 6) k.fillRect(0, i, 1024, 1.6);
  k.fillStyle = '#8d8d8a'; // plates do not shine: grey here is white by day
  k.fillRect(0, 290, 420, 90);
  k.fillStyle = '#123a86';
  k.fillRect(0, 290, 38, 90);
  k.fillStyle = '#0a0a0a';
  k.font = '700 78px "DIN Alternate", Arial, sans-serif';
  k.textAlign = 'center';
  k.fillText(`TR S ${number}`, 230, 338, 340);
  k.fillStyle = '#cfd3d6';
  k.font = '700 80px Arial, sans-serif';
  k.fillText(number, 560, 338, 200);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const parts = [],
    /** px, py, pw, ph: the part of the canvas; place(a, b) gives the point for metres across and up. */
    put = (px, py, pw, ph, w, h, place) => {
      const g = new THREE.PlaneGeometry(w, h, 12, 1),
        p = g.attributes.position,
        t = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        p.setXYZ(i, ...place(p.getX(i), p.getY(i)));
        t.setXY(i, (px + t.getX(i) * pw) / 1024, 1 - (py + (1 - t.getY(i)) * ph) / 384);
      }
      g.computeVertexNormals();
      parts.push(g);
    },
    ahead =
      (y, off = 0, out = 0.012) =>
      (a, b) => [frontX(a + off, y + b) + out, y + b, -a - off];
  put(0, 0, 1000, 196, 1.75, 0.34, ahead(2.73));
  put(0, 292, 420, 88, 0.52, 0.11, ahead(0.44, 0.05, 0.02));
  put(470, 292, 180, 88, 0.2, 0.1, ahead(2.73, 1.0));
  put(0, 200, 500, 76, 1.15, 0.18, (a, b) => [2.0 + a, 2.7 + b, HW + 0.012]);
  put(470, 292, 180, 88, 0.26, 0.13, (a, b) => [2.92 + a, 2.7 + b, HW + 0.012]);
  put(540, 200, 200, 76, 0.5, 0.19, (a, b) => [-HL - 0.012, 2.7 + b, a]);
  put(0, 292, 420, 88, 0.52, 0.11, (a, b) => [-HL - 0.012, 0.6 + b, a]);
  return [mergeGeometries(parts), new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.3 })]; // prettier-ignore
}

/** Soft dark patch on the road: hardly any sky light gets below a bus. */
function patch() {
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 32 }),
    k = c.getContext('2d');
  k.filter = 'blur(3px)';
  k.fillRect(6, 6, 116, 20);
  const g = new THREE.PlaneGeometry(L + 0.7, W + 0.7).rotateX(-Math.PI / 2).translate(0, 0.03, 0),
    map = new THREE.CanvasTexture(c);
  return [g, new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.72, depthWrite: false })];
}

/** Puts buses into `parent`. Returns their outlines as walls and the switch for the night. */
export function buildBuses(parent, list) {
  const kinds = {},
    under = patch(),
    colliders = [];
  for (const bus of list) {
    const { kind, x, z, h } = bus,
      model = (kinds[kind] ??= [body(kind), skin(kind)]),
      g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = -h;
    g.userData.stands = true;
    for (const [geo, mat] of [model, displays(kind, bus), under]) {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = mat === model[1];
      g.add(m);
    }
    parent.add(g);
    const C = Math.cos(h),
      S = Math.sin(h),
      q = [[HL, HW], [HL, -HW], [-HL, -HW], [-HL, HW]].map(([a, b]) => [x + C * a - S * b, z + S * a + C * b]); // prettier-ignore
    q.forEach((p, i) => colliders.push([...p, ...q[(i + 1) % 4]]));
  }
  return {
    colliders,
    setNight: (n) => Object.values(kinds).forEach(([, m]) => (m.emissiveIntensity = 0.02 + n * 0.42)),
  };
}
