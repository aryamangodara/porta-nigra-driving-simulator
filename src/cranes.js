// The two old treadwheel cranes on the bank of the Mosel: the Alte Krahnen (1413) and the Zollkran (1774).
import * as THREE from 'three';
import { uniforms } from './city.js';
import { LOW } from './quality.js';
import { Parts } from './parts.js';
import { KRAHNEN, ZOLLKRAN } from './places.js';
import { height, rigid } from './terrain.js';
import { snowCap } from './weather.js';

const V2 = (x, y) => new THREE.Vector2(x, y),
  N = LOW ? 28 : 56,
  RED = '#8f4437';

/** jibs: [[direction, length, how steep, chain], ...]; angles seen from above, 0 = east, clockwise. */
function crane(at, { base, wall, stone, plinth, jibs, chimney }) {
  const g = new THREE.Group(),
    P = new Parts(),
    R = new Parts(),
    lathe = (Q, pts, c) =>
      Q.add(
        new THREE.LatheGeometry(
          pts.map((p) => V2(...p)),
          N,
        ),
        c,
      ),
    B = base;
  // tower, red eaves, slate roof that sweeps up to a ball
  if (stone)
    lathe(
      P,
      [
        [5.55, -3],
        [5.55, B - 0.35],
        [5.7, B - 0.3],
        [5.7, B],
        [4.6, B],
      ].map((p) => p),
      '#8a6b58',
    );
  if (plinth)
    lathe(
      P,
      [
        [4.95, -3],
        [4.95, B + 0.42],
        [4.8, B + 0.5],
      ],
      '#9a4a3a',
    );
  lathe(
    P,
    [
      [4.85, -3],
      [4.82, B],
      [4.68, B + wall],
    ],
    '#eadfc3',
  );
  lathe(
    P,
    [
      [4.68, B + wall - 0.05],
      [4.9, B + wall + 0.1],
      [5.12, B + wall + 0.34],
      [5.12, B + wall + 0.44],
      [4.5, B + wall + 0.5],
    ],
    RED,
  );
  const y = B + wall + 0.42;
  lathe(
    R,
    [
      [5.34, y],
      [4.4, y + 0.55],
      [3.35, y + 0.95],
      [2.72, y + 1.35],
      [1.75, y + 2.9],
      [0.85, y + 4.45],
      [0.22, y + 5.5],
      [0, y + 5.55],
    ],
    '#ffffff',
  );
  P.cyl(0.16, 0.24, 0.5, 0, y + 5.7, 0, '#b9b4a8')
    .ball(0.3, 0, y + 6.15, 0, '#c9c4b8', 18)
    .cyl(0.02, 0.05, 0.5, 0, y + 6.6, 0, '#b9b4a8');
  // window and porthole
  for (const a of [0.55, 2.4, 4.1]) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    P.box(0.14, 1.3, 0.95, c * 4.78, B + 1.75, s * 4.78, '#a5563f', -a).box(
      0.16,
      0.95,
      0.62,
      c * 4.8,
      B + 1.75,
      s * 4.8,
      '#14110f',
      -a,
    );
    for (const k of [-0.18, 0, 0.18])
      P.box(0.18, 0.95, 0.03, c * 4.81 - s * k, B + 1.75, s * 4.81 + c * k, '#3a3634', -a);
    const b = a + 0.8;
    P.add(
      new THREE.CylinderGeometry(0.26, 0.26, 0.12, 18)
        .rotateZ(Math.PI / 2)
        .rotateY(-b)
        .translate(Math.cos(b) * 4.79, B + 1, Math.sin(b) * 4.79),
      '#2a2624',
    );
  }
  if (chimney) {
    const a = 2.0,
      [c, s] = [Math.cos(a), Math.sin(a)];
    P.box(1.1, B + wall + 0.6 + 3, 1.25, c * 4.85, (B + wall + 0.6 - 3) / 2, s * 4.85, '#e6dabd', -a);
    P.box(1.7, B + 2.2 + 3, 1.5, c * 5.0, (B + 2.2 - 3) / 2, s * 5.0, '#e6dabd', -a);
    P.box(1.75, 0.5, 1.55, c * 5.01, B + 0.22, s * 5.01, '#9a4a3a', -a);
  }
  for (const [a, l, tilt, chain] of jibs) {
    const [c, s] = [Math.cos(a), Math.sin(a)],
      r0 = 1.3,
      y0 = y + 2.1,
      r1 = r0 + Math.cos(tilt) * l,
      y1 = y0 + Math.sin(tilt) * l,
      wood = '#6b1f1c';
    for (const k of [-0.2, 0.2])
      P.add(
        new THREE.BoxGeometry(l + 1.4, 0.4, 0.17)
          .rotateZ(tilt)
          .translate((r0 + r1) / 2, (y0 + y1) / 2, k)
          .rotateY(-a),
        wood,
      );
    P.add(
      new THREE.BoxGeometry(l + 1.5, 0.05, 0.62)
        .translate(0, 0.23, 0)
        .rotateZ(tilt)
        .translate((r0 + r1) / 2, (y0 + y1) / 2, 0)
        .rotateY(-a),
      '#7d8487',
    );
    P.add(new THREE.TorusGeometry(0.33, 0.07, 8, 20).translate(r1 + 0.35, y1 - 0.25, 0).rotateY(-a), '#2c2a29');
    P.rod(
      [0, y + 5.9, 0],
      [c * (r0 + (r1 - r0) * 0.55), y0 + (y1 - y0) * 0.55 + 0.25, s * (r0 + (r1 - r0) * 0.55)],
      0.03,
      '#3a3735',
    );
    if (!chain) continue;
    for (const k of [0.32, 0.02])
      for (let i = 0; i < 26; i++)
        P.add(
          new THREE.TorusGeometry(0.07, 0.02, 5, 8)
            .scale(0.7, 1.3, 1)
            .rotateY(i % 2 ? 1.57 : 0)
            .translate(r1 + 0.35 + k, y1 - 0.45 - i * 0.17, 0)
            .rotateY(-a),
          '#2c2a29',
        );
    P.add(new THREE.TorusGeometry(0.13, 0.035, 6, 14, 4.2).translate(r1 + 0.52, y1 - 5.05, 0).rotateY(-a), '#2c2a29');
  }
  const body = P.mesh({ roughness: 0.92, side: THREE.DoubleSide }),
    roof = R.mesh({ color: 0x3f4147, roughness: 0.7 });
  snowCap(roof.material, uniforms.uSnow);
  g.add(body, roof);
  g.position.set(at[0], height(...at), at[1]);
  return rigid(g);
}

export function buildCranes(scene) {
  const old = crane(KRAHNEN, {
      base: 0.1,
      wall: 6.4,
      plinth: true,
      chimney: true,
      jibs: [
        [3.35, 9.5, 0.93, true],
        [0.2, 6.2, 0.42, false],
      ],
    }),
    toll = crane(ZOLLKRAN, { base: 1.2, wall: 5.3, stone: true, jibs: [[2.75, 7.2, 1.16, false]] });
  scene.add(old, toll);
  return {
    root: [old, toll],
    poles: [
      [...KRAHNEN, 5.4],
      [...ZOLLKRAN, 5.8],
    ],
  };
}
