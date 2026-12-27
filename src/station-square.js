// Bahnhofsplatz: what stands on the square in front of the station, and Haus Michelle on its west side.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Parts } from './parts.js';
import { KERB } from './city.js';
import { rng } from './util.js';

const std = (o) => new THREE.MeshStandardMaterial(o);
/** The two old trees in their raised bed, metres in the station's frame: x, z, size, copper beech or not. */
export const SQUARE_TREES = [
  [9.9, -15.3, 0.8, false],
  [7.4, -15.6, 0.62, true],
];

/** Traffic signs and panels share one picture, so all of them are one draw. */
function signs() {
  const N = 4,
    S = 256,
    c = Object.assign(document.createElement('canvas'), { width: N * S, height: N * S }),
    x = c.getContext('2d'),
    list = [];
  let n = 0;
  /** draw(ctx) paints 256 x 256; at: Matrix4 of the panel's middle, facing its +z. */
  const add = (w, h, at, draw, round = false) => {
    const cx = n % N,
      cy = Math.floor(n++ / N);
    x.save();
    x.translate(cx * S, cy * S);
    x.beginPath();
    x.rect(0, 0, S, S);
    x.clip();
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    draw(x);
    x.restore();
    const g = (round ? new THREE.CircleGeometry(w / 2, 32) : new THREE.PlaneGeometry(w, h)).toNonIndexed(),
      uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (cx + 0.01 + uv.getX(i) * 0.98) / N, 1 - (cy + 0.99 - uv.getY(i) * 0.98) / N);
    list.push(g.applyMatrix4(at));
  };
  const build = () => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return new THREE.Mesh(
      mergeGeometries(list),
      std({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.05, roughness: 0.45 }),
    );
  };
  return { add, build };
}
const at = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);

/** g: group in the station's frame. clock: { tex }. Returns { colliders, poles } in the same frame. */
export function buildSquare(g, clock, glowing) {
  const colliders = [],
    poles = [],
    P = new Parts(),
    S = signs(),
    r = rng(23),
    STEEL = '#8d9294',
    pole = (x, z, h, rad = 0.035, c = STEEL) => {
      P.cyl(rad, rad, h, x, KERB + h / 2, z, c, 12);
      poles.push([x, z, rad + 0.06]);
    };
  const text =
    (s, font, color, x0, y0, w = 236) =>
    (x) => {
      x.fillStyle = color;
      x.font = font;
      x.fillText(s, x0, y0, w);
    };
  const plate =
    (bg, border, ...lines) =>
    (x) => {
      x.fillStyle = border;
      x.fillRect(0, 0, 256, 256);
      x.fillStyle = bg;
      x.fillRect(6, 6, 244, 244);
      for (const l of lines) l(x);
    };

  // the public clock on its black post, four faces
  const [cx, cz] = [46.6, -20.6],
    B = 1.12;
  pole(cx, cz, 5.2, 0.14, '#17191b');
  P.box(B + 0.1, 0.09, B + 0.1, cx, KERB + 5.72, cz, '#17191b', 0.6)
    .box(B + 0.1, 0.09, B + 0.1, cx, KERB + 4.62, cz, '#17191b', 0.6)
    .box(B - 0.04, 1.05, B - 0.04, cx, KERB + 5.17, cz, '#17191b', 0.6)
    .box(1.3, 1.5, 0.22, cx, KERB + 3.7, cz, '#17191b');
  const faces = [];
  for (let i = 0; i < 4; i++) {
    const a = 0.6 + (i * Math.PI) / 2;
    faces.push(
      new THREE.PlaneGeometry(1.02, 1.02)
        .rotateY(a)
        .translate(cx + Math.sin(a) * (B / 2), KERB + 5.17, cz + Math.cos(a) * (B / 2)),
    );
  }
  g.add(
    new THREE.Mesh(
      mergeGeometries(faces),
      glowing(
        std({ map: clock.tex, emissiveMap: clock.tex, emissive: 0xffffff, roughness: 0.35 }),
        (n) => 0.12 + n * 0.7,
      ),
    ),
  );
  for (const s of [1, -1])
    S.add(1.16, 1.36, at(cx, KERB + 3.7, cz + s * 0.12, s > 0 ? 0 : Math.PI), (x) => {
      const k = x.createLinearGradient(0, 0, 0, 256);
      k.addColorStop(0, '#3f8fc9');
      k.addColorStop(1, '#a9d4ea');
      x.fillStyle = k;
      x.fillRect(0, 0, 256, 256);
      text('TRIER', '800 62px Arial', '#fff', 128, 78)(x);
      text('älteste Stadt', '600 30px Arial', '#fff', 128, 140)(x);
      text('Deutschlands', '600 30px Arial', '#fff', 128, 178)(x);
    });

  // no entry for vehicles, at the tip of the square
  const front = Math.PI; // towards Bahnhofstraße
  pole(16.3, -37.2, 3.35);
  S.add(
    0.72,
    0.72,
    at(16.3, KERB + 2.95, -37.25, front),
    (x) => {
      x.fillStyle = '#c1121c';
      x.fillRect(0, 0, 256, 256);
      x.fillStyle = '#fbfbf8';
      x.beginPath();
      x.arc(128, 128, 88, 0, 7);
      x.fill();
    },
    true,
  );
  S.add(
    0.62,
    0.44,
    at(16.3, KERB + 2.34, -37.25, front),
    plate(
      '#fbfbf8',
      '#111',
      text('Radverkehr und', '700 34px Arial', '#111', 128, 62),
      text('Linienverkehr', '700 34px Arial', '#111', 128, 128),
      text('frei', '700 38px Arial', '#111', 128, 194),
    ),
  );
  S.add(
    0.62,
    0.44,
    at(16.3, KERB + 1.86, -37.25, front),
    plate(
      '#fbfbf8',
      '#111',
      text('Lieferverkehr', '700 34px Arial', '#111', 128, 62),
      text('und Taxi', '700 34px Arial', '#111', 128, 128),
      text('frei', '700 38px Arial', '#111', 128, 194),
    ),
  );
  // taxi rank
  pole(25.4, -10.4, 2.9);
  S.add(0.46, 0.66, at(25.4, KERB + 2.5, -10.45, front), (x) => {
    x.fillStyle = '#1b4f9c';
    x.fillRect(0, 0, 256, 256);
    x.strokeStyle = '#c1121c';
    x.lineWidth = 16;
    x.beginPath();
    x.ellipse(128, 88, 62, 44, 0, 0, 7);
    x.moveTo(86, 58);
    x.lineTo(170, 118);
    x.moveTo(170, 58);
    x.lineTo(86, 118);
    x.stroke();
    text('TAXI', '800 74px Arial', '#fff', 128, 200)(x);
  });
  // DB pylon by the annex
  P.box(0.9, 3.1, 0.24, -11.6, KERB + 1.55, -1.6, '#24468f');
  colliders.push([-12.1, -1.6, -11.1, -1.6]);
  S.add(0.82, 0.6, at(-11.6, KERB + 2.7, -1.73, front), (x) => {
    x.fillStyle = '#fff';
    x.fillRect(0, 0, 256, 256);
    x.strokeStyle = '#ec0016';
    x.lineWidth = 24;
    x.beginPath();
    x.roundRect(18, 18, 220, 220, 36);
    x.stroke();
    text('DB', '800 140px Arial', '#ec0016', 128, 136)(x);
  });
  S.add(0.82, 0.6, at(-11.6, KERB + 2.05, -1.73, front), (x) => {
    x.fillStyle = '#24468f';
    x.fillRect(0, 0, 256, 256);
    text('Trier', '700 76px Arial', '#fff', 128, 92)(x);
    text('Hauptbahnhof', '700 38px Arial', '#fff', 128, 172)(x);
  });

  // raised bed under the two trees, yellow flower tub
  P.box(5.2, 0.72, 2.7, 8.7, KERB + 0.3, -15.4, '#9b968c').box(4.8, 0.06, 2.3, 8.7, KERB + 0.67, -15.4, '#4b3b2c');
  for (const [a, b, c, d] of [
    [6.1, -16.75, 11.3, -16.75],
    [11.3, -16.75, 11.3, -14.05],
    [11.3, -14.05, 6.1, -14.05],
    [6.1, -14.05, 6.1, -16.75],
  ])
    colliders.push([a, b, c, d]);
  P.cyl(0.52, 0.38, 0.95, 14.9, KERB + 0.47, -35, '#e2c011', 28).cyl(
    0.55,
    0.55,
    0.08,
    14.9,
    KERB + 0.95,
    -35,
    '#d8b60d',
  );
  poles.push([14.9, -35, 0.55]);
  const bush = (x, y, z, spread, n, colours) => {
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283,
        d = Math.sqrt(r()) * spread;
      P.add(
        new THREE.IcosahedronGeometry(0.09 + r() * 0.08, 0)
          .scale(1, 0.8, 1)
          .rotateY(a)
          .translate(
            x + Math.cos(a) * d,
            y + r() * 0.16 + (spread - d) * 0.2,
            z + Math.sin(a) * d * (spread > 1 ? 0.5 : 1),
          ),
        colours[i % colours.length],
      );
    }
  };
  bush(14.9, KERB + 1, -35, 0.45, 34, ['#4f7a34', '#3f6a2c', '#5f8a3c', '#e8e4da', '#4f7a34', '#c8518a']);
  bush(8.7, KERB + 0.72, -15.4, 2.1, 70, ['#4f7a34', '#3f6a2c', '#5b8038', '#466f2e']);

  const m = P.mesh({ roughness: 0.6 });
  g.add(m, S.build());
  return { colliders, poles };
}

/** The house at Bahnhofsplatz 5: front between a and b (world metres), its left end first as seen from the square. */
export function buildMichelle(scene, a, b, T, glowing) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
    ux = (b[0] - a[0]) / L,
    uz = (b[1] - a[1]) / L,
    g = new THREE.Group();
  g.position.set((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2);
  g.rotation.y = Math.atan2(-uz, ux); // +x along the front, +z out into the street
  scene.add(g);
  const W = L - 0.3,
    P = new Parts(),
    WINE = '#4a1220',
    DARK = '#17131a';
  P.box(W, 3.35, 0.12, 0, 1.72, 0.06, WINE)
    .box(W + 0.1, 0.5, 0.18, 0, 0.25, 0.09, '#2b2a2c')
    .box(W + 0.12, 0.12, 0.3, 0, 3.4, 0.15, DARK)
    .box(1.24, 2.5, 0.1, -W / 2 + 1.25, 1.28, 0.14, DARK) // door frame
    .box(1, 2.32, 0.06, -W / 2 + 1.25, 1.2, 0.18, '#6d1427')
    .box(0.05, 0.5, 0.05, -W / 2 + 1.62, 1.15, 0.24, '#d8b46a')
    .box(1.7, 0.08, 0.95, -W / 2 + 1.25, 2.72, 0.55, DARK) // small canopy
    .box(1.5, 0.16, 0.6, -W / 2 + 1.25, 0.1, 0.42, '#77736c');
  const panes = [],
    first = -W / 2 + 2.95,
    step = (W - 3.1) / 2;
  for (let i = 0; i < 2; i++) {
    const x = first + step * i + 0.15;
    P.box(1.5, 1.72, 0.08, x, 1.72, 0.14, DARK);
    panes.push(new THREE.PlaneGeometry(1.34, 1.56).translate(x, 1.72, 0.19));
  }
  const canvas = (w, h, draw) => {
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  // drawn curtains
  const cloth = canvas(256, 256, (x) => {
    for (let i = 0; i < 256; i++) {
      const k = 0.55 + 0.45 * Math.sin(i * 0.33 + Math.sin(i * 0.05) * 2);
      x.fillStyle = `rgb(${120 + k * 110}, ${14 + k * 26}, ${34 + k * 34})`;
      x.fillRect(i, 0, 1, 256);
    }
  });
  // lettering as a neon tube: soft halo, coloured tube, white core
  const neon = (x, s, font, px, py, w) => {
    x.font = font;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    x.shadowColor = '#ff2458';
    x.shadowBlur = 26;
    x.strokeStyle = '#ff2f63';
    x.lineWidth = 11;
    x.strokeText(s, px, py, w);
    x.shadowBlur = 0;
    x.fillStyle = '#ffd3de';
    x.fillText(s, px, py, w);
  };
  const board = canvas(1024, 192, (x) => {
      x.fillStyle = '#1a0a10';
      x.fillRect(0, 0, 1024, 192);
      neon(x, 'Haus Michelle', 'italic 700 128px Georgia, "Times New Roman", serif', 512, 100, 940);
    }),
    blade = canvas(160, 768, (x) => {
      x.fillStyle = '#1a0a10';
      x.fillRect(0, 0, 160, 768);
      x.strokeStyle = '#ff2f63';
      x.lineWidth = 7;
      x.strokeRect(12, 12, 136, 744);
      [...'MICHELLE'].forEach((s, i) => neon(x, s, '800 82px Arial', 80, 66 + i * 91, 110));
    }),
    number = canvas(128, 128, (x) => {
      x.fillStyle = '#1b3f8f';
      x.fillRect(0, 0, 128, 128);
      x.fillStyle = '#fff';
      x.font = '700 96px Arial';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText('5', 64, 70);
    });
  const lit = (map, day, night) =>
      glowing(std({ map, emissiveMap: map, emissive: 0xffffff, roughness: 0.4 }), (n) => day + n * night),
    show = (geo, mat) => {
      const m = new THREE.Mesh(geo, mat);
      g.add(m);
      return m;
    };
  const by = 4.02,
    bw = Math.min(W, 5.2);
  P.box(bw + 0.12, 1.06, 0.14, 0, by, 0.1, DARK);
  show(new THREE.PlaneGeometry(bw, 0.975).translate(0, by, 0.18), lit(board, 0.3, 1.15));
  // blade sign across the pavement, readable from both ends of the square
  const ex = W / 2 - 0.2;
  P.box(0.2, 3.72, 0.92, ex, 6.6, 0.72, DARK)
    .box(0.06, 0.06, 0.3, ex, 8, 0.14, DARK)
    .box(0.06, 0.06, 0.3, ex, 5.2, 0.14, DARK);
  show(
    mergeGeometries([
      new THREE.PlaneGeometry(0.76, 3.6).rotateY(Math.PI / 2).translate(ex + 0.105, 6.6, 0.72),
      new THREE.PlaneGeometry(0.76, 3.6).rotateY(-Math.PI / 2).translate(ex - 0.105, 6.6, 0.72),
    ]),
    lit(blade, 0.3, 1.15),
  );
  show(mergeGeometries(panes), lit(cloth, 0.06, 0.9));
  show(new THREE.PlaneGeometry(0.26, 0.26).translate(-W / 2 + 2.05, 2.1, 0.13), lit(number, 0.05, 0.5));
  // light strip under the cornice
  show(
    new THREE.BoxGeometry(W, 0.05, 0.05).translate(0, 3.31, 0.24),
    glowing(std({ color: 0x552030, emissive: 0xff2f63 }), (n) => 0.15 + n * 4),
  );
  // the red light it throws on wall and pavement
  const wash = new THREE.MeshBasicMaterial({
    map: T.glow,
    color: 0xff2a50,
    transparent: true,
    opacity: 0,
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
  });
  glowing(wash, (n) => {
    wash.opacity = n * 0.34;
    wash.visible = n > 0.01;
    return 1;
  });
  show(new THREE.PlaneGeometry(13, 11).rotateX(-Math.PI / 2).translate(0, KERB + 0.03, 3), wash);
  show(new THREE.PlaneGeometry(11, 10).translate(0, 4.5, 0.03), wash);
  const m = P.mesh({ roughness: 0.5 });
  g.add(m);
}
