// Windows, lamps, grille and shut lines of the player's car, drawn on four views of it: side, top, front and rear.
// Each view is a parallel projection, so everything here is in metres on the car.
import * as THREE from 'three';
import { LOW } from './quality.js';

/** The part of the picture that a view fills: [left, top, metres across, metres down] and its place, 0 to 1. */
export const VIEWS = {
  side: { u: 2.32, v: 1.4, w: 4.64, h: 1.4, at: [0, 0, 1, 0.302] },
  top: { u: 2.32, v: -0.04, w: 4.64, h: 0.92, at: [0, 0.31, 1, 0.198] },
  front: { u: -0.04, v: 0.96, w: 0.96, h: 0.86, at: [0, 0.52, 0.49, 0.439] },
  rear: { u: -0.04, v: 1.02, w: 0.96, h: 0.86, at: [0.51, 0.52, 0.49, 0.439] },
};
const N = LOW ? 1024 : 2048;
// how each view maps the car to its picture; side and top run from the nose on the left to the tail
const across = {
    side: (a) => (VIEWS.side.u - a) / 4.64,
    top: (a) => (VIEWS.top.u - a) / 4.64,
    front: (a) => (a + 0.04) / 0.96,
    rear: (a) => (a + 0.04) / 0.96,
  },
  down = {
    side: (b) => (1.4 - b) / 1.4,
    top: (b) => (b + 0.04) / 0.92,
    front: (b) => (0.96 - b) / 0.86,
    rear: (b) => (1.02 - b) / 0.86,
  };

const canvas = () => {
  const c = Object.assign(document.createElement('canvas'), { width: N, height: N });
  return [c, c.getContext('2d')];
};
/** Two pictures: colours, see-through where there is paint; and [roughness, white light, coloured light]. */
export function paintwork() {
  const [ca, a] = canvas(),
    [cb, b] = canvas();
  b.fillStyle = '#800000';
  b.fillRect(0, 0, N, N);
  const px = (view, p) => {
    const [x, y, w, h] = VIEWS[view].at;
    return [(x + across[view](p[0]) * w) * N, (y + down[view](p[1]) * h) * N];
  };
  const scale = (view) => (VIEWS[view].at[2] * N) / VIEWS[view].w; // pixels per metre
  const within = (view, f) => {
    const [x, y, w, h] = VIEWS[view].at;
    for (const c of [a, b]) {
      c.save();
      c.beginPath();
      c.rect(x * N, y * N, w * N, h * N);
      c.clip();
    }
    f();
    a.restore();
    b.restore();
  };
  /** A closed shape with corners rounded by r metres. */
  const outline = (c, view, pts, r = 0, close = true) => {
    const q = pts.map((p) => px(view, p)),
      n = q.length,
      k = r * scale(view);
    c.beginPath();
    if (!close) {
      c.moveTo(...q[0]);
      for (let i = 1; i < n - 1; i++) c.arcTo(...q[i], ...q[i + 1], k);
      c.lineTo(...q[n - 1]);
      return;
    }
    c.moveTo((q[0][0] + q[n - 1][0]) / 2, (q[0][1] + q[n - 1][1]) / 2);
    for (let i = 0; i < n; i++) c.arcTo(...q[i], ...q[(i + 1) % n], k);
    c.closePath();
  };
  // light: [white, coloured], 0 to 1
  const props = (rough, [w, r] = [0, 0]) =>
    `rgb(${Math.round(rough * 255)},${Math.round(w * 255)},${Math.round(r * 255)})`;
  const fill = (view, pts, colour, rough, light, r = 0.01) => {
    for (const [c, s] of [
      [a, colour],
      [b, props(rough, light)],
    ]) {
      c.fillStyle = s;
      outline(c, view, pts, r);
      c.fill();
    }
  };
  const line = (view, pts, width, colour, rough, light, r = 0.02, close = false) => {
    for (const [c, s] of [
      [a, colour],
      [b, props(rough, light)],
    ]) {
      c.strokeStyle = s;
      c.lineWidth = Math.max(1, width * scale(view));
      c.lineJoin = 'round';
      c.lineCap = 'round';
      outline(c, view, pts, r, close);
      c.stroke();
    }
  };
  const seam = (view, pts, r = 0.04, close = false) =>
    line(view, pts, 0.0045, 'rgba(12,8,9,.88)', 0.8, [0, 0], r, close);
  const TRIM = '#202123',
    GLASS = '#26292c';

  // ---- side
  within('side', () => {
    const trim = [
        [0.83, 0.918],
        [0.7, 0.99],
        [0.46, 1.128],
        [0.2, 1.255],
        [-0.04, 1.31],
        [-0.33, 1.329],
        [-0.72, 1.3],
        [-1.0, 1.25],
        [-1.24, 1.187],
        [-1.42, 1.122],
        [-1.5, 1.082],
        [-1.44, 1.05],
        [-1.17, 0.993],
        [-0.7, 0.967],
        [-0.25, 0.946],
      ],
      glass = [
        [0.72, 0.94],
        [0.45, 1.1],
        [0.2, 1.228],
        [-0.04, 1.286],
        [-0.33, 1.304],
        [-0.72, 1.275],
        [-1.0, 1.226],
        [-1.23, 1.167],
        [-1.39, 1.113],
        [-1.45, 1.081],
        [-1.41, 1.066],
        [-1.16, 1.012],
        [-0.7, 0.985],
        [-0.25, 0.963],
      ];
    fill('side', trim, TRIM, 0.24, [0, 0], 0.03);
    fill('side', glass, GLASS, 0.03, [0, 0], 0.02);
    // seats and posts end at the frame
    for (const c of [a, b]) {
      c.save();
      outline(c, 'side', trim, 0.03);
      c.clip();
    }
    // seats behind the dark glass
    for (const x of [-0.12, -0.92])
      fill(
        'side',
        [
          [x + 0.07, x < -0.5 ? 1.02 : 0.972],
          [x + 0.02, 1.13],
          [x + 0.05, 1.2],
          [x - 0.06, 1.21],
          [x - 0.09, 1.12],
          [x - 0.12, x < -0.5 ? 1.03 : 0.978],
        ],
        '#17191b',
        0.03,
        [0, 0],
        0.03,
      );
    const post = (p) => fill('side', p, TRIM, 0.2, [0, 0], 0.004);
    post([
      [-0.175, 0.93],
      [-0.245, 1.33],
      [-0.365, 1.33],
      [-0.325, 0.93],
    ]);
    post([
      [-0.985, 0.96],
      [-0.925, 1.3],
      [-0.985, 1.29],
      [-1.075, 0.98],
    ]);
    line('side', [
      [-0.25, 0.94],
      [-0.305, 1.325],
    ], 0.004, '#050505', 0.6); // prettier-ignore
    a.restore();
    b.restore();
    // doors
    seam('side', [
      [0.8, 0.917],
      [0.905, 0.8],
      [0.925, 0.6],
      [0.9, 0.31],
      [0.88, 0.262],
      [-0.72, 0.262],
      [-0.86, 0.32],
      [-0.985, 0.5],
      [-1.12, 0.74],
      [-1.2, 0.93],
      [-1.17, 1.0],
    ], 0.08); // prettier-ignore
    seam('side', [
      [-0.25, 0.945],
      [-0.21, 0.76],
      [-0.18, 0.5],
      [-0.188, 0.262],
    ], 0.2); // prettier-ignore
    // handles, flush with the doors
    for (const [x, y] of [
      [-0.02, 0.81],
      [-0.99, 0.842],
    ]) {
      const w = 0.105;
      seam('side', [
        [x + w, y + 0.016],
        [x - w, y + 0.022],
        [x - w, y - 0.014],
        [x + w, y - 0.02],
      ], 0.014, true); // prettier-ignore
    }
    // black sill
    fill('side', [
      [1.2, 0.262],
      [-1.1, 0.262],
      [-1.1, 0.1],
      [1.2, 0.1],
    ], '#1d1e20', 0.45); // prettier-ignore
    // black corners of the rear bumper
    fill('side', [
      [-1.72, 0.285],
      [-1.98, 0.315],
      [-2.2, 0.43],
      [-2.4, 0.45],
      [-2.4, 0.1],
      [-1.72, 0.1],
    ], '#1d1e20', 0.4); // prettier-ignore
    seam('side', [
      [-1.8, 0.62],
      [-1.95, 0.7],
      [-1.99, 0.82],
    ]); // prettier-ignore
    seam('side', [
      [1.87, 0.47],
      [1.95, 0.6],
      [1.92, 0.66],
    ]); // prettier-ignore
  });

  // ---- top: windscreen, black roof and rear screen are one dark band
  within('top', () => {
    fill('top', [
      [1.0, -0.3],
      [1.0, 0.45],
      [0.93, 0.665],
      [0.5, 0.572],
      [0.12, 0.525],
      [-0.4, 0.51],
      [-1.0, 0.505],
      [-1.5, 0.535],
      [-1.86, 0.56],
      [-1.95, 0.5],
      [-1.975, 0.3],
      [-1.985, -0.3],
    ], TRIM, 0.16, [0, 0], 0.05); // prettier-ignore
    fill('top', [
      [0.955, -0.3],
      [0.95, 0.4],
      [0.9, 0.615],
      [0.5, 0.54],
      [0.17, 0.497],
      [0.2, -0.3],
    ], GLASS, 0.03, [0, 0], 0.03); // prettier-ignore
    fill('top', [
      [0.13, -0.3],
      [0.11, 0.49],
      [-0.42, 0.485],
      [-0.42, -0.3],
    ], '#1b1c1e', 0.05, [0, 0], 0.02); // prettier-ignore
    fill('top', [
      [-0.435, -0.3],
      [-0.435, 0.485],
      [-0.86, 0.48],
      [-0.89, -0.3],
    ], '#1b1c1e', 0.05, [0, 0], 0.02); // prettier-ignore
    fill('top', [
      [-0.96, -0.3],
      [-0.93, 0.478],
      [-1.5, 0.505],
      [-1.84, 0.528],
      [-1.92, 0.46],
      [-1.945, 0.3],
      [-1.955, -0.3],
    ], GLASS, 0.03, [0, 0], 0.04); // prettier-ignore
    for (let i = 0; i < 13; i++) {
      const x = -1.12 - i * 0.062;
      line('top', [
        [x, -0.02],
        [x, 0.44],
      ], 0.0025, '#2f3235', 0.05); // prettier-ignore
    } // heating wires
    fill('top', [
      [1.0, -0.3],
      [1.0, 0.45],
      [0.955, 0.61],
      [0.93, 0.6],
      [0.965, 0.42],
      [0.97, -0.3],
    ], '#141416', 0.7); // prettier-ignore
    for (const [x, z] of [
      [0.945, 0.05],
      [0.935, 0.5],
    ]) line('top', [
      [x, z],
      [x - 0.045, z < 0.1 ? 0.42 : 0.12],
    ], 0.012, '#0d0d0e', 0.7); // prettier-ignore
    // bonnet and boot lid
    seam('top', [
      [1.02, 0.74],
      [1.4, 0.735],
      [1.75, 0.725],
      [2.02, 0.66],
      [2.13, 0.4],
      [2.16, -0.1],
    ], 0.12); // prettier-ignore
    seam('top', [
      [-1.93, 0.62],
      [-2.24, 0.66],
    ]); // prettier-ignore
    line('top', [
      [-1.955, -0.1],
      [-1.935, 0.5],
      [-1.86, 0.6],
      [-1.93, 0.62],
    ], 0.004, 'rgba(12,8,9,.5)', 0.8); // prettier-ignore
  });

  // ---- front
  const mesh = (view, shape, r, s, d) => {
    // honeycomb behind a grille
    fill(view, shape, '#0c0d0e', 0.6, [0, 0], r);
    a.save();
    outline(a, view, shape, r);
    a.clip();
    a.strokeStyle = '#3d4043';
    a.lineWidth = d * scale(view);
    a.beginPath();
    for (let j = -2; j < 60; j++)
      for (let i = -2; i < 60; i++) {
        const [x, y] = px(view, [i * s * 1.5, 0.66 - (j + (i & 1) / 2) * s * 1.1]),
          k = scale(view) * s;
        a.moveTo(x - k, y);
        a.lineTo(x - k / 2, y - k * 0.5);
        a.lineTo(x + k / 2, y - k * 0.5);
        a.lineTo(x + k, y);
      }
    a.stroke();
    a.restore();
  };
  within('front', () => {
    mesh(
      'front',
      GRILLE.map(([z, y]) => [z, y]),
      0.03,
      0.021,
      0.005,
    );
    mesh('front', [
      [-0.2, 0.292],
      [0.4, 0.292],
      [0.47, 0.262],
      [0.47, 0.222],
      [-0.2, 0.222],
    ], 0.01, 0.018, 0.004); // prettier-ignore
    for (const [y, z] of [
      [0.558, 0.455],
      [0.447, 0.465],
    ])
      line('front', [
        [-0.2, y],
        [z, y],
      ], 0.008, '#8d9194', 0.2); // prettier-ignore
    // side intakes
    mesh('front', INTAKE, 0.02, 0.018, 0.004);
    line('front', [...INTAKE, INTAKE[0]], 0.008, '#161718', 0.3, [0, 0], 0.02);
    line('front', [
      [0.862, 0.44],
      [0.838, 0.36],
      [0.848, 0.262],
    ], 0.02, '#17181a', 0.25); // prettier-ignore
    // lamps: dark glass, two projectors, a line of light that runs along the lower edge and hooks up outside
    fill('front', LAMP, '#1f2326', 0.05, [0, 0], 0.012);
    line('front', [...LAMP, LAMP[0], LAMP[1]], 0.007, '#0a0a0b', 0.2, [0, 0], 0.012);
    const inset = [
      [0.5, 0.614],
      [0.56, 0.571],
      [0.79, 0.597],
      [0.842, 0.7],
      [0.87, 0.712],
    ];
    line('front', inset, 0.015, '#f6fbff', 0.2, [0.75, 0], 0.018);
    line('front', [
      [0.665, 0.588],
      [0.7, 0.63],
      [0.685, 0.675],
    ], 0.009, '#f6fbff', 0.2, [0.55, 0], 0.01); // prettier-ignore
    for (const [z, y] of [
      [0.623, 0.631],
      [0.758, 0.657],
    ]) {
      fill('front', [
        [z - 0.042, y - 0.026],
        [z + 0.04, y - 0.018],
        [z + 0.046, y + 0.027],
        [z - 0.036, y + 0.019],
      ], '#6d7376', 0.1, [0, 0], 0.012); // prettier-ignore
      fill('front', [
        [z - 0.028, y - 0.015],
        [z + 0.027, y - 0.01],
        [z + 0.031, y + 0.017],
        [z - 0.024, y + 0.011],
      ], '#f2f6f8', 0.08, [0.12, 1], 0.01); // prettier-ignore
    }
    seam('front', [
      [-0.1, 0.69],
      [0.36, 0.684],
      [0.47, 0.664],
      [0.6, 0.692],
    ], 0.1); // prettier-ignore
  });

  // ---- rear
  within('rear', () => {
    // bumper: black below, with a step up to the exhausts
    fill('rear', [
      [-0.2, 0.425],
      [0.36, 0.425],
      [0.46, 0.455],
      [0.72, 0.44],
      [1.0, 0.43],
      [1.0, 0.1],
      [-0.2, 0.1],
    ], '#1b1c1e', 0.35, [0, 0], 0.02); // prettier-ignore
    fill('rear', [
      [-0.2, 0.37],
      [0.4, 0.37],
      [0.44, 0.1],
      [-0.2, 0.1],
    ], '#131415', 0.7); // prettier-ignore
    // plate recess
    fill('rear', [
      [-0.2, 0.632],
      [0.3, 0.632],
      [0.345, 0.6],
      [0.325, 0.47],
      [-0.2, 0.47],
    ], 'rgba(10,4,5,.42)', 0.5, [0, 0], 0.02); // prettier-ignore
    seam('rear', [
      [-0.1, 0.665],
      [0.42, 0.665],
      [0.6, 0.7],
      [0.63, 0.79],
    ], 0.05); // prettier-ignore
    seam('rear', [
      [0.62, 0.885],
      [0.63, 0.97],
    ]); // prettier-ignore
    // reflectors
    fill('rear', [
      [0.56, 0.487],
      [0.76, 0.477],
      [0.76, 0.462],
      [0.56, 0.47],
    ], '#7a1015', 0.15, [0, 0.03], 0.004); // prettier-ignore
    // lamps, joined by a line of light
    fill('rear', TAIL, '#3a090c', 0.06, [0, 0.06], 0.012);
    line('rear', [...TAIL.slice(1, 6)], 0.006, '#0c0304', 0.3, [0, 0], 0.012);
    line('rear', [
      [-0.1, 0.851],
      [0.5, 0.853],
      [0.62, 0.862],
      [0.9, 0.872],
    ], 0.017, '#ff3a30', 0.25, [0, 0.8], 0.05); // prettier-ignore
    line('rear', [
      [0.44, 0.822],
      [0.6, 0.806],
      [0.79, 0.806],
      [0.84, 0.838],
      [0.9, 0.838],
    ], 0.015, '#ff3a30', 0.25, [0, 0.9], 0.02); // prettier-ignore
    for (let i = 0; i < 9; i++)
      line('rear', [
        [0.5 + i * 0.034, 0.824],
        [0.507 + i * 0.034, 0.846],
      ], 0.006, '#a3161a', 0.2, [0, 0.22]); // prettier-ignore
  });

  const texture = (c, colour) => {
    const t = new THREE.CanvasTexture(c);
    t.flipY = false;
    t.colorSpace = THREE.NoColorSpace;
    t.premultiplyAlpha = colour;
    t.anisotropy = 8;
    return t;
  };
  return { colour: texture(ca, true), finish: texture(cb, false) };
}
export const GRILLE = [
    [-0.405, 0.622],
    [0.405, 0.622],
    [0.53, 0.5],
    [0.38, 0.335],
    [-0.38, 0.335],
    [-0.53, 0.5],
  ],
  LAMP = [
    [0.47, 0.618],
    [0.86, 0.733],
    [0.9, 0.728],
    [0.885, 0.655],
    [0.82, 0.575],
    [0.56, 0.543],
  ],
  INTAKE = [
    [0.86, 0.46],
    [0.74, 0.435],
    [0.58, 0.335],
    [0.6, 0.31],
    [0.845, 0.262],
  ],
  TAIL = [
    [-0.1, 0.872],
    [0.5, 0.875],
    [0.62, 0.895],
    [0.95, 0.9],
    [0.95, 0.79],
    [0.56, 0.788],
    [0.42, 0.825],
    [-0.1, 0.83],
  ];
/** Shader code that looks the car up in the two pictures. */
export const LOOKUP = `
      uniform sampler2D uColour, uFinish;
      vec2 onView(vec2 p, vec4 at){ return at.xy + clamp(p, .002, .998) * at.zw; }`;
const v4 = (a) => `vec4(${a.map((k) => k.toFixed(4)).join()})`;
export const PAINT = `
      { vec3 col = diffuseColor.rgb; float az = abs(vL.z);
        if (vEx.y > .5) { col = vec3(.011); carRough = vEx.y > 1.5 ? .5 : .12; } // mirrors, lip and sills
        else {
          vec3 n = normalize(vLn);
          bool nose = vL.x > 1.7 && n.x > .33, tail = vL.x < -1.85 && n.x < -.45, over = vEx.x > 7.;
          vec2 uvF = vec2((az + .04) / .96, (.96 - vL.y) / .86), uvR = vec2((az + .04) / .96, (1.02 - vL.y) / .86),
            uvT = vec2((2.32 - vL.x) / 4.64, (az + .04) / .92), uvS = vec2((2.32 - vL.x) / 4.64, (1.4 - vL.y) / 1.4);
          vec2 uv = nose ? onView(uvF, ${v4(VIEWS.front.at)}) : tail ? onView(uvR, ${v4(VIEWS.rear.at)}) : over ? onView(uvT, ${v4(VIEWS.top.at)}) : onView(uvS, ${v4(VIEWS.side.at)});
          // the jump between two views must not look like a tiny picture to the mip levels
          vec2 dx = dFdx(vL.xy) , dy = dFdy(vL.xy); float dz = max(abs(dFdx(vL.z)), abs(dFdy(vL.z)));
          float step1 = max(max(length(dx), length(dy)), dz) * .2155; vec2 gx = vec2(step1, 0.), gy = vec2(0., step1);
          gx *= .7; gy *= .7;
          vec4 c = textureGrad(uColour, uv, gx, gy); vec3 f = textureGrad(uFinish, uv, gx, gy).rgb;
          vec3 own = c.rgb / max(c.a, .004); col = mix(col, own * own * (own * .3 + .7), c.a);
          if (c.a > .5) { carRough = f.r;
            if (tail) carGlow += vec3(1., .035, .02) * f.b * (.7 + uTail * 1.9);
            else if (nose) carGlow += vec3(1., .97, .92) * (f.g * (.9 + uHead * 3.) + f.b * uHead * 14.); }
        }
        if (!gl_FrontFacing) { col = vec3(.008); carRough = .95; carGlow = vec3(0.); }
        diffuseColor.rgb = col; }`;
