// Procedural car bodies: lofted shell with real wheel arches, greenhouse, lights, wheels.
// Local frame: +x forward, +y up, +z right. Ground at y = 0.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp, clamp } from './util.js';
import { LOW } from './quality.js';

export const SPECS = {
  hatch: {
    L: 4.3,
    W: 1.8,
    wb: 2.63,
    H: 1.46,
    R: 0.325,
    cowl: 0.86,
    front: 0.12,
    back: -1.35,
    tail: -2.0,
    hood: 0.72,
    belt: 0.95,
    boot: 0.99,
  },
  sedan: {
    L: 4.75,
    W: 1.84,
    wb: 2.85,
    H: 1.43,
    R: 0.335,
    cowl: 0.9,
    front: 0.1,
    back: -1.02,
    tail: -1.72,
    hood: 0.72,
    belt: 0.95,
    boot: 1.0,
  },
  estate: {
    L: 4.75,
    W: 1.83,
    wb: 2.82,
    H: 1.49,
    R: 0.33,
    cowl: 0.95,
    front: 0.18,
    back: -1.85,
    tail: -2.24,
    hood: 0.72,
    belt: 0.95,
    boot: 0.99,
  },
  suv: {
    L: 4.5,
    W: 1.88,
    wb: 2.68,
    H: 1.67,
    R: 0.36,
    cowl: 0.88,
    front: 0.2,
    back: -1.6,
    tail: -2.12,
    hood: 0.86,
    belt: 1.09,
    boot: 1.12,
  },
};
const ss = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function grid(rows, close = false) {
  // rows of [x,y,z], smooth normals
  const n = rows[0].length,
    pos = rows.flat(2),
    idx = [];
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j;
      idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const mirror = (g) => {
  const m = g.clone().scale(1, 1, -1);
  const i = m.index.array;
  for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]];
  m.computeVertexNormals();
  return m;
};
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const strip = (g) => {
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  return g.index ? g.toNonIndexed() : g;
};
const merge = (a) => mergeGeometries(a.map(strip));

export function wheelGeometry(R, hi) {
  const w = 0.21,
    s = hi ? (LOW ? 40 : 72) : LOW ? 14 : 26,
    pt = (r, z) => new THREE.Vector2(r, z),
    rr = R * 0.7;
  const tyre = new THREE.LatheGeometry(
    [
      pt(rr, -w / 2),
      pt(R * 0.9, -w / 2 - 0.005),
      pt(R * 0.985, -w / 2 + 0.03),
      pt(R, -w / 4),
      pt(R, w / 4),
      pt(R * 0.985, w / 2 - 0.03),
      pt(R * 0.9, w / 2 + 0.005),
      pt(rr, w / 2),
    ],
    s,
  ).rotateX(Math.PI / 2);
  const rim = [
    new THREE.LatheGeometry([pt(rr * 0.9, w / 2 - 0.05), pt(rr * 0.93, w / 2 - 0.01), pt(rr * 1.01, w / 2)], s).rotateX(
      Math.PI / 2,
    ),
  ];
  for (let i = 0; i < 5; i++)
    for (const o of hi ? [-0.13, 0.13] : [0])
      rim.push(
        new THREE.BoxGeometry(rr * 0.86, hi ? 0.026 : 0.07, 0.03)
          .translate(rr * 0.5, 0, 0)
          .rotateZ((i / 5) * Math.PI * 2 + o)
          .translate(0, 0, w / 2 - 0.035),
      );
  rim.push(new THREE.CylinderGeometry(0.055, 0.06, 0.04, 12).rotateX(Math.PI / 2).translate(0, 0, w / 2 - 0.02));
  const well = [new THREE.CylinderGeometry(rr * 0.98, rr * 0.98, 0.06, s).rotateX(Math.PI / 2)];
  if (hi)
    rim.push(new THREE.CylinderGeometry(rr * 0.66, rr * 0.66, 0.015, 32).rotateX(Math.PI / 2).translate(0, 0, 0.035));
  return { tyre: merge([tyre, ...well]), rim: merge(rim) };
}

/** Flip a grid if its normals point into the car. */
function outward(g) {
  const p = g.attributes.position,
    n = g.attributes.normal;
  let d = 0;
  for (let i = 0; i < p.count; i++)
    d += p.getX(i) * n.getX(i) * 0.3 + (p.getY(i) - 0.6) * n.getY(i) + p.getZ(i) * n.getZ(i);
  if (d < 0) {
    const i = g.index.array;
    for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]];
    g.computeVertexNormals();
  }
  return g;
}
const smin = (a, b, k) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return lerp(b, a, h) - k * h * (1 - h);
};

/** Shell (paint + glass + lamps, split up in the shader) and separate dark / chrome parts. */
export function carGeometry(type, hi = false) {
  const s = SPECS[type],
    h = s.L / 2,
    hw = s.W / 2,
    ax = [s.wb / 2 + 0.03, -s.wb / 2 + 0.03],
    ar = s.R + 0.05;
  const G = { shell: [], dark: [], chrome: [] };
  const round = (d) => (d < 0.3 ? 0.13 * (1 - d / 0.3) ** 2.2 : 0);
  const width = (x) =>
    hw * (1 - 0.13 * ss(h - 0.9, h, x) - 0.08 * ss(-h + 0.8, -h, x)) * (1 - round(h - x) - round(h + x));
  const topY = (x) => {
    let y = lerp(s.belt, s.hood + 0.05, ss(s.cowl - 0.2, h - 0.1, x));
    y = lerp(y, s.boot, ss(0, s.tail, x));
    return y - 0.55 * round(h - x) - 0.4 * round(h + x);
  };
  const sill = (x) =>
    0.19 +
    (s.R - 0.33) +
    0.05 * ss(h - 0.5, h, x) +
    0.1 * ss(-h + 0.6, -h, x) +
    0.3 * round(h - x) +
    0.3 * round(h + x);
  const arch = (x) => {
    let y = sill(x);
    for (const a of ax) {
      const d = Math.abs(x - a);
      if (d < ar) y = Math.max(y, s.R + Math.sqrt(ar * ar - d * d));
    }
    return y;
  };
  const xs = new Set(),
    N = hi ? (LOW ? 60 : 110) : LOW ? 18 : 34;
  for (let i = 0; i <= N; i++) xs.add(-h + (s.L * i) / N);
  for (const d of hi ? [0.01, 0.025, 0.045, 0.07, 0.1, 0.14, 0.19] : [0.03, 0.1]) {
    xs.add(h - d);
    xs.add(-h + d);
  }
  const an = hi ? (LOW ? 24 : 40) : LOW ? 8 : 16;
  for (const a of ax) for (let i = 0; i <= an; i++) xs.add(a - Math.cos((i / an) * Math.PI) * ar);
  const st = [...xs].sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > 0.004);
  const SEC = [
    [0.93, 0],
    [0.975, 0.1],
    [0.99, 0.24],
    [0.995, 0.4],
    [0.99, 0.55],
    [1.0, 0.68],
    [1.0, 0.76],
    [0.975, 0.84],
    [0.945, 0.92],
    [0.9, 0.972],
    [0.83, 1.0],
    [0.68, 1.016],
    [0.45, 1.032],
    [0.2, 1.042],
    [0, 1.044],
  ];
  let sec = SEC; // Catmull-Rom refinement keeps reflections smooth
  if (hi) {
    sec = [];
    for (let i = 0; i < SEC.length - 1; i++)
      for (let k = 0; k < 4; k++) {
        const t = k / 4,
          P = [-1, 0, 1, 2].map((o) => SEC[clamp(i + o, 0, SEC.length - 1)]);
        sec.push(
          [0, 1].map((c) => {
            const [a, b, d, e] = P.map((q) => q[c]);
            return 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t ** 3);
          }),
        );
      }
    sec.push(SEC.at(-1));
  }
  const rows = st.map((x) => {
    const w = width(x),
      t = topY(x),
      b = arch(x),
      lo = sill(x);
    return sec.map(([k, f]) => {
      const y = lerp(lo, t, f);
      return [x, Math.max(y, b), k * w];
    });
  });
  const half = [outward(grid(rows))];
  for (const [r, d, k] of [
    [rows.at(-1), 1, 0.07],
    [rows[0], -1, 0.05],
  ]) {
    const y0 = r[0][1],
      y1 = r.at(-1)[1],
      c = [];
    for (let i = 0; i <= 10; i++) {
      const f = i / 10;
      c.push(
        r.map((p) => {
          const q = (2 * (p[1] - y0)) / (y1 - y0) - 1;
          return [p[0] + d * k * (1 - f * f) * (1 - q * q), p[1], p[2] * f];
        }),
      );
    }
    half.push(outward(grid(c)));
  }
  const weld = (list) => {
    const g = mergeVertices(
      mergeGeometries(
        list.map((g) => {
          g = g.clone();
          g.deleteAttribute('normal');
          return g;
        }),
      ),
      2e-4,
    );
    g.computeVertexNormals();
    return g;
  };
  const body = weld([...half, ...half.map(mirror)]);
  body.setAttribute(
    'extra',
    new THREE.Float32BufferAttribute(Array.from({ length: body.attributes.position.count }, () => [0, -1]).flat(), 2),
  );

  // greenhouse: one loft, glazing is masked in the shader from (roofline y, section parameter)
  const y0 = s.belt - 0.03,
    bw = hw * 0.915,
    rw = hw * 0.7,
    xf = s.cowl + 0.02,
    xb = s.tail - 0.02;
  const line = (x, ax_, ay, bx, by) => ay + ((x - ax_) * (by - ay)) / (bx - ax_);
  const roof = (x) => {
    const mid = (s.front + s.back) / 2 + 0.15,
      cr = s.H - 0.045 * ((x - mid) / 1.1) ** 2;
    return Math.max(
      y0,
      smin(smin(line(x, xf, y0, s.front, s.H + 0.02), cr, 0.09), line(x, xb, s.boot - 0.05, s.back, s.H + 0.01), 0.08),
    );
  };
  const gx = [],
    gn = hi ? (LOW ? 70 : 130) : LOW ? 22 : 44;
  for (let i = 0; i <= gn; i++)
    gx.push(lerp(xb, xf, 0.5 - 0.5 * Math.cos((i / gn) * Math.PI) * 0.35 - 0.325 * (1 - (2 * i) / gn)));
  const ex = [],
    gr = gx.map((x) => {
      const Y = roof(x),
        row = [],
        n = hi ? (LOW ? 22 : 36) : LOW ? 10 : 18,
        plan = 1 - 0.1 * ss(0.1, xf + 0.1, x) - 0.12 * ss(-0.9, xb, x);
      for (let j = 0; j <= n; j++) {
        const a = ((j / n) * Math.PI) / 2,
          c = Math.cos(a) ** 0.3,
          sy = Math.sin(a) ** 0.42,
          y = y0 + (Y - y0) * sy,
          w = lerp(bw, rw, clamp((y - y0) / (s.H - y0), 0, 1)) * plan;
        row.push([x, y, w * (j === n ? 0 : c)]);
        ex.push(Y, j / n);
      }
      return row;
    });
  const cab = outward(grid(gr));
  cab.setAttribute('extra', new THREE.Float32BufferAttribute(ex, 2));
  const cabM = mirror(cab);
  const shell = [body, cab, cabM].map((g) => (g.index ? g.toNonIndexed() : g));
  G.shell = mergeGeometries(shell);

  G.dark.push(box(s.L - 0.5, 0.1, s.W - 0.42, 0, 0.27, 0), box(s.L - 0.75, 0.42, s.W - 0.64, 0, 0.5, 0));
  for (const z of [1, -1]) {
    const mg = new THREE.SphereGeometry(0.115, hi ? 32 : 14, hi ? 20 : 10)
      .scale(0.62, 0.6, 1)
      .translate(s.cowl - 0.3, s.belt + 0.07, z * (hw + 0.06));
    G.dark.push(mg, box(0.07, 0.035, 0.18, s.cowl - 0.3, s.belt + 0.02, z * (hw - 0.05)));
    G.dark.push(box(s.wb - 2 * ar - 0.02, 0.08, 0.05, 0.03, sill(0) + 0.02, z * hw * 0.93));
    if (hi)
      for (const x of [-0.18, -0.98])
        G.chrome.push(
          new THREE.CapsuleGeometry(0.014, 0.16, 4, 10)
            .rotateZ(Math.PI / 2)
            .translate(x, topY(x) - 0.13, z * (width(x) + 0.012)),
        );
    if (hi)
      G.chrome.push(
        new THREE.CylinderGeometry(0.036, 0.036, 0.1, 20, 1, true)
          .rotateZ(Math.PI / 2)
          .translate(-h + 0.03, 0.3, z * 0.5),
      );
  }
  G.chrome.push(
    new THREE.CylinderGeometry(0.042, 0.042, 0.02, 20).rotateZ(Math.PI / 2).translate(h + 0.062, s.hood - 0.11, 0),
    new THREE.CylinderGeometry(0.036, 0.036, 0.02, 20).rotateZ(Math.PI / 2).translate(-h - 0.044, s.boot - 0.22, 0),
  );
  const out = { shell: G.shell, dark: merge(G.dark), chrome: merge(G.chrome) };
  if (!hi) {
    const w = wheelGeometry(s.R, false),
      t = [],
      r = [];
    for (const x of ax)
      for (const z of [1, -1]) {
        const f = (g) => {
          g = g.clone();
          if (z < 0) g.rotateY(Math.PI);
          return g.translate(x, s.R, z * (hw - 0.13));
        };
        t.push(f(w.tyre));
        r.push(f(w.rim));
      }
    out.dark = merge([out.dark, ...t]);
    out.chrome = merge([out.chrome, ...r]);
  }
  return out;
}

export const MATS = {
  dark: new THREE.MeshStandardMaterial({ color: 0x101011, roughness: 0.7 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xa9adb2, metalness: 0.95, roughness: 0.28 }),
};
/** Clear-coated paint; glass, lamps, grille and shut lines are carved out by position. */
export function shellMaterial(type, color = 0xffffff) {
  const s = SPECS[type],
    u = { uHead: { value: 0 }, uTail: { value: 0 } },
    f = (v) => v.toFixed(4),
    m = new THREE.MeshPhysicalMaterial({
      color,
      metalness: 0.4,
      roughness: 0.4,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      side: THREE.DoubleSide,
    });
  m.onBeforeCompile = (q) => {
    Object.assign(q.uniforms, u);
    q.vertexShader =
      'attribute vec2 extra, aSig; varying vec2 vEx, vSig; varying vec3 vL;\n' +
      q.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvEx = extra; vL = position; vSig = aSig;',
      );
    q.fragmentShader =
      `varying vec2 vEx, vSig; varying vec3 vL; uniform float uHead, uTail; vec3 carGlow = vec3(0.); float carRough = -1.;
      float gt(float a, float b){ float w = fwidth(a) * .7 + 1e-5; return smoothstep(b - w, b + w, a); }
      float seam(float a, float b){ float w = max(fwidth(a), .0035); return (1. - smoothstep(w * .5, w * 1.2, abs(a - b))) * min(1., .0035 / w); }\n` +
      q.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
      { vec3 col = diffuseColor.rgb; float az = abs(vL.z), x = vL.x, y = vL.y, h = ${f(s.L / 2)}, hood = ${f(s.hood)}, boot = ${f(s.boot)}, belt = ${f(s.belt)};
        if (vEx.y >= 0.) { // greenhouse
          float side = 1. - gt(vEx.y, .56), over = vEx.x - y;
          float sg = side * gt(y, belt + .022) * gt(over, .062) * gt(x, ${f(s.tail + 0.3)} + (y - belt) * .55);
          float bp = 1. - gt(abs(x + .62 + (y - belt) * .1), .045);
          float fr = max(gt(x, ${f(s.front + 0.04)}), 1. - gt(x, ${f(s.back - 0.05)})) * gt(vEx.y, .585) * gt(y, belt + .012);
          float g = clamp(sg + fr, 0., 1.); col = mix(col, vec3(.012,.015,.017), g); if (g > .5) carRough = bp * side > .5 ? .35 : .03;
          float rim = side * gt(y, belt + .004) * (1. - gt(y, belt + .022)) * gt(x, ${f(s.tail + 0.3)}); col = mix(col, vec3(.03), rim);
        } else {
          float dk = 0.;
          // shut lines
          float sd = gt(az, .62) * gt(y, ${f(0.29 + s.R - 0.33)}); dk = max(dk, sd * max(seam(x, ${f(s.cowl - 0.1)}), max(seam(x, -.6), seam(x, ${f(s.tail + 0.62)} + max(0., .72 - y) * .3))) * .85);
          dk = max(dk, seam(az, ${f(s.W / 2)} * .8 - (x - ${f(s.cowl)}) * .05) * gt(x, ${f(s.cowl)}) * gt(y, hood - .04) * .8);
          dk = max(dk, (1. - gt(az, .7)) * seam(y, boot - .42) * (1. - gt(x, -h + .3)) * .8);
          col = mix(col, vec3(.01), dk); if (dk > .4) carRough = .8;
          float cowl = gt(x, ${f(s.cowl - 0.06)}) * (1. - gt(x, ${f(s.cowl + 0.09)})) * gt(y, belt - .05) * (1. - gt(az, ${f(s.W * 0.42)})); col = mix(col, vec3(.012), cowl); if (cowl > .5) carRough = .8;
          // nose
          float nose = gt(x, h - .16), gr = nose * (1. - gt(az, .43 + (y - hood) * .4)) * gt(y, hood - .2) * (1. - gt(y, hood - .075));
          float low = gt(x, h - .25) * (1. - gt(az, .66 - (y - .3) * .5)) * gt(y, .25) * (1. - gt(y, .385));
          float bars = smoothstep(.3, .5, abs(fract(y * 34.) - .5)); col = mix(col, mix(vec3(.01), vec3(.1), bars), max(gr, low)); if (gr + low > .5) carRough = .45;
          // headlamps
          float yl = hood - .065 + (az - .45) * .05, lb = hood - .185 + (az - .45) * .16, hl = gt(x, h - .5 + (hood - y) * .5) * gt(az, .47) * gt(y, lb) * (1. - gt(y, yl));
          if (hl > .01) { vec3 L = vec3(.07,.075,.08); float r = 1e3; for (int i = 0; i < 2; i++) r = min(r, length(vec2(az - .56 - float(i) * .115, y - hood + .122))); float lens = 1. - smoothstep(.036, .041, r); L = mix(L, vec3(.6), lens) + vec3(.35) * (1. - smoothstep(.002, .005, abs(r - .043)));
            float drl = 1. - smoothstep(.007, .012, abs(y - yl + .016)); col = mix(col, L + drl * .6, hl); carRough = .05; carGlow += hl * vec3(1., .95, .86) * (drl * (1.6 + uHead * 3.) + lens * uHead * 16.); }
          // tail lamps
          float tb = boot - .17, ta = boot - .3 + (az - .4) * .06, tl = (1. - gt(x, -h + .34 + (y - boot) * .4)) * gt(az, .4) * gt(y, ta) * (1. - gt(y, tb));
          float bar = (1. - gt(x, -h + .1)) * (1. - gt(az, .42)) * gt(y, tb - .03) * (1. - gt(y, tb - .008));
          if (tl + bar > .01) { float e = 1. - smoothstep(.007, .012, abs(min(y - ta, tb - y) - .02)); float k = max(tl, bar); col = mix(col, mix(vec3(.018,.004,.005), vec3(.5,.01,.012), max(e, bar)), k); carRough = .05; carGlow += k * vec3(1., .035, .02) * ((uTail + vSig.x * 4.) * (.35 + e * 2.) + .03 + e * .22); }
          float ind = abs(vSig.y) * step(0., vL.z * vSig.y) * gt(az, .62) * (gt(x, h - .42) * gt(y, hood - .19) * (1. - gt(y, hood - .13)) + (1. - gt(x, -h + .34)) * gt(y, ta) * (1. - gt(y, ta + .05))); carGlow += ind * vec3(9., 3.4, .15); // indicators
          float rb = (1. - gt(x, -h + .3)) * (1. - gt(y, .4 + az * .02)); float sk = 1. - gt(y, ${f(0.245 + s.R - 0.33)}); float b2 = max(rb, sk); col = mix(col, vec3(.018), b2); if (b2 > .5) carRough = .75;
        }
        diffuseColor.rgb = col; }`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nif (carRough >= 0.) roughnessFactor = carRough;',
        )
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\nif (carRough >= 0.) metalnessFactor = 0.;',
        )
        .replace(
          '#include <lights_physical_fragment>',
          '#include <lights_physical_fragment>\nif (carRough >= 0.) material.clearcoat = 0.;',
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance += carGlow;',
        );
  };
  m.customProgramCacheKey = () => 'shell' + type;
  m.userData.lights = u;
  return m;
}
export const SHELLS = Object.fromEntries(Object.keys(SPECS).map((t) => [t, shellMaterial(t)]));
export const COLORS = [
  '#e9eaec',
  '#17181a',
  '#8d9296',
  '#5b6066',
  '#1d3557',
  '#7d1519',
  '#c9ccce',
  '#2c3d34',
  '#0f2038',
  '#9c8f7a',
  '#34373b',
  '#b5492b',
];

/** Instanced fleet; returns setter(i, matrix, color). */
export class Fleet {
  constructor(type, n, scene) {
    const g = carGeometry(type);
    this.parts = Object.keys(g).map((k) => {
      const m = new THREE.InstancedMesh(g[k], k === 'shell' ? SHELLS[type] : MATS[k], n);
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.moves = true;
      m.frustumCulled = false;
      scene.add(m);
      return [k, m];
    });
    this.sig = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
    g.shell.setAttribute('aSig', this.sig);
  }
  signal(i, brake, side) {
    this.sig.setXY(i, brake, side);
    this.sig.needsUpdate = true;
  }
  set(i, mat, color) {
    for (const [k, m] of this.parts) {
      m.setMatrixAt(i, mat);
      m.instanceMatrix.needsUpdate = true;
      if (color && k === 'shell') m.setColorAt(i, color);
    }
  }
}

function plate(text) {
  const c = Object.assign(document.createElement('canvas'), { width: 520, height: 110 }),
    x = c.getContext('2d');
  x.fillStyle = '#f7f7f5';
  x.fillRect(0, 0, 520, 110);
  x.strokeStyle = '#111';
  x.lineWidth = 6;
  x.strokeRect(3, 3, 514, 104);
  x.fillStyle = '#123f9e';
  x.fillRect(6, 6, 42, 98);
  x.fillStyle = '#fff';
  x.font = '700 26px Arial';
  x.fillText('D', 17, 92);
  x.fillStyle = '#111';
  x.font = '700 84px "Arial Narrow", Arial';
  x.textBaseline = 'middle';
  x.fillText(text, 66, 60, 430);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 });
}
export function playerCar(color = '#8c1016') {
  const type = 'hatch',
    s = SPECS[type],
    g = carGeometry(type, true),
    root = new THREE.Group(),
    body = new THREE.Group();
  root.add(body);
  root.userData.moves = true;
  const shell = shellMaterial(type, color),
    mats = { ...MATS, shell },
    lights = shell.userData.lights;
  for (const k in g) {
    const m = new THREE.Mesh(g[k], mats[k]);
    m.castShadow = m.receiveShadow = true;
    body.add(m);
  }
  const pm = plate('TR AG 007');
  for (const [x, y, r] of [
    [s.L / 2 + 0.075, 0.44, Math.PI / 2],
    [-s.L / 2 - 0.056, 0.62, -Math.PI / 2],
  ]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.11), pm);
    p.position.set(x, y, 0);
    p.rotation.y = r;
    body.add(p);
  }
  const wg = wheelGeometry(s.R, true),
    wheels = [];
  for (const x of [s.wb / 2 + 0.03, -s.wb / 2 + 0.03])
    for (const z of [1, -1]) {
      const pivot = new THREE.Group(),
        spin = new THREE.Group();
      pivot.position.set(x, s.R, z * (s.W / 2 - 0.125));
      for (const [q, m] of [
        [wg.tyre, MATS.dark],
        [wg.rim, MATS.chrome],
      ]) {
        const k = new THREE.Mesh(q, m);
        if (z < 0) k.rotation.y = Math.PI;
        k.castShadow = true;
        spin.add(k);
      }
      pivot.add(spin);
      root.add(pivot);
      wheels.push({ pivot, spin, front: x > 0 });
    }
  return { root, body, wheels, lights, spec: s };
}
