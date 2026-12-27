// The viewing balcony of the Römerbrücke, opposite the monument: a rounded platform over the pier with a bronze block
// that carries a small model of the bridge, and a plaque about the 2nd of March 1945 on the railing.
import * as THREE from 'three';
import { Parts } from './parts.js';
import { BALCONY, balconyEdge } from './places.js';

const BRONZE = '#483826';

/** Lettering for the block, the plaque and the stickers, drawn on one picture. */
function lettering() {
  const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 512 }),
    x = c.getContext('2d');
  // front of the block: raised letters on a sunken panel; [0..320] x [0..512]
  const bronze = (l, w) => {
    x.fillStyle = BRONZE;
    x.fillRect(l, 0, w, 512);
    for (let i = 0; i < 260; i++) {
      // scratches and stains
      const a = i * 2.399,
        u = l + ((i * 97.3) % w),
        v = (i * 61.7) % 512;
      x.strokeStyle = i % 3 ? 'rgba(150,120,84,.16)' : 'rgba(28,18,10,.2)';
      x.lineWidth = 0.6 + (i % 4) * 0.4;
      x.beginPath();
      x.moveTo(u, v);
      x.lineTo(Math.min(l + w, Math.max(l, u + Math.cos(a) * (8 + (i % 7) * 6))), v + Math.sin(a) * 26);
      x.stroke();
    }
    const g = x.createLinearGradient(0, 380, 0, 512);
    g.addColorStop(0, 'rgba(120,112,60,0)');
    g.addColorStop(1, 'rgba(120,112,60,.38)');
    x.fillStyle = g;
    x.fillRect(l, 380, w, 132);
  };
  bronze(0, 320);
  x.fillStyle = 'rgba(30,18,10,.3)';
  x.fillRect(26, 88, 268, 124);
  x.strokeStyle = 'rgba(190,150,104,.4)';
  x.lineWidth = 2;
  x.strokeRect(27, 89, 266, 122);
  const raised = (text, y, font, max) => {
    x.font = font;
    x.textAlign = 'center';
    for (const [d, col] of [
      [2.4, 'rgba(18,10,5,.85)'],
      [0, '#b3925f'],
    ]) {
      x.fillStyle = col;
      x.fillText(text, 160 + d, y + d, max);
    }
  };
  raised('RÖMERBRÜCKE', 146, '600 34px Georgia, "Times New Roman", serif', 246);
  raised('Pfeilerkonstruktion', 182, '22px Georgia, "Times New Roman", serif', 190);
  // its west side, with what somebody left on it; [320..560]
  bronze(320, 240);
  x.strokeStyle = '#e0488a';
  x.lineWidth = 11;
  x.lineCap = x.lineJoin = 'round';
  const line = (...p) => {
    x.beginPath();
    p.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](320 + a, b));
    x.stroke();
  };
  x.beginPath();
  x.ellipse(438, 170, 62, 78, 0.25, 0, 7);
  x.stroke();
  line([70, 268], [104, 62], [176, 282]);
  line([44, 186], [196, 204]);
  line([92, 30], [106, 64], [136, 42]);
  // the plaque; [560..1024] x [0..300]
  x.fillStyle = '#3c1a10';
  x.fillRect(560, 0, 464, 300);
  x.strokeStyle = '#d8c8b0';
  x.lineWidth = 3;
  x.strokeRect(565, 5, 454, 290);
  x.fillStyle = '#efe6d8';
  x.font = 'italic 19px Georgia, "Times New Roman", serif';
  [
    'Soldaten der zur 10. US-Panzerdivision gehörenden',
    'Task Force Richardson unter dem Kommando von',
    'Lieutenant Colonel Jack J. Richardson',
    '(* 9. Januar 1912 in Athens/Texas, + 22. April 1945 in Oberlenningen)',
    'eroberten in den frühen Morgenstunden des 2. März 1945',
    'diese Brücke. An diesem Tag endeten in Trier der',
    'Zweite Weltkrieg und die nationalsozialistische Herrschaft,',
    'die Tod und Zerstörung über die Menschen in dieser Stadt',
    'und der ganzen Region gebracht hatten.',
  ].forEach((t, i) => x.fillText(t, 792, 46 + i * 28, 426));
  for (const [u, v] of [
    [580, 18],
    [1004, 18],
    [580, 282],
    [1004, 282],
  ]) {
    x.beginPath();
    x.arc(u, v, 5, 0, 7);
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** Plane showing the part [l, t, r, b] (pixels) of the picture, facing +z. */
function sheet(w, h, [l, t, r, b]) {
  const g = new THREE.PlaneGeometry(w, h),
    u = g.attributes.uv;
  for (let i = 0; i < 4; i++) u.setXY(i, (u.getX(i) ? r : l) / 1024, 1 - (u.getY(i) ? t : b) / 512);
  g.userData.uv = 1;
  return g;
}

/** p: middle of the pier along the bridge, y: height of the walkway there, top: height of the road along the bridge, edge: half its width. */
export function buildLookout({ p, y, top: road, edge, inset, concrete }) {
  // the railing, a little inside the rim; the group's z points to the north
  const rail = balconyEdge(18).map(([s, t]) => {
      const [u, v] = [s - p, -t - edge + 2.5],
        k = inset / Math.hypot(u, v);
      return [s - u * k, -t - v * k];
    }),
    level = (s) => y + road(s) - road(p),
    under = new THREE.Shape([
      ...balconyEdge(18).map(([s, t], i, l) => {
        const k = i / (l.length - 1) - 0.5;
        return new THREE.Vector2(s + k * 0.1, -t + 0.1);
      }),
      new THREE.Vector2(p + BALCONY.half, edge - 0.4),
      new THREE.Vector2(p - BALCONY.half, edge - 0.4),
    ]),
    slab = new THREE.Mesh(
      new THREE.ExtrudeGeometry(under, {
        depth: 0.3,
        bevelEnabled: true,
        bevelSize: 0.03,
        bevelThickness: 0.03,
        bevelSegments: 2,
      })
        .rotateX(Math.PI / 2)
        .translate(0, y - 0.045, 0),
      concrete,
    );
  // it follows the slope of the bridge, just below the walkway's own surface
  const v = slab.geometry.attributes.position;
  for (let i = 0; i < v.count; i++) v.setY(i, v.getY(i) + road(v.getX(i)) - road(p) - 0.02);
  slab.castShadow = slab.receiveShadow = true;

  const P = new Parts(),
    letters = [],
    [x, z] = [p - 0.25, edge + 1.18],
    [W, H, D] = [0.47, 0.75, 0.34];
  P.box(0.78, 0.012, 0.64, x, y + 0.006, z, '#3b2a20');
  P.box(W, H, D, x, y + H / 2, z, BRONZE);
  letters.push(
    sheet(W, H, [0, 0, 320, 512])
      .rotateY(Math.PI)
      .translate(x, y + H / 2, z - D / 2 - 0.002), // towards the road
    sheet(D, H, [320, 0, 560, 512])
      .rotateY(Math.PI / 2)
      .translate(x + W / 2 + 0.002, y + H / 2, z),
  );
  // one arch of the bridge in small: a gently rising road on two masonry piers
  const top = y + H;
  for (const k of [-1, 1]) {
    P.add(
      new THREE.BoxGeometry(0.21, 0.022, 0.13).rotateZ(k * -0.05).translate(x + k * 0.103, top + 0.118, z + 0.03),
      '#6d4a33',
    );
    P.add(
      new THREE.BoxGeometry(0.21, 0.012, 0.012).rotateZ(k * -0.05).translate(x + k * 0.103, top + 0.134, z - 0.03),
      '#8a6242',
    );
    P.box(0.066, 0.108, 0.13, x + k * 0.12, top + 0.054, z + 0.03, '#7a5a30');
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++)
        P.box(
          0.02,
          0.02,
          0.136,
          x + k * 0.12 + (j - 1) * 0.0225 + (i % 2) * 0.004,
          top + 0.018 + i * 0.026,
          z + 0.03,
          i % 2 ? '#b08a48' : '#9a7a40',
        );
    P.box(0.072, 0.02, 0.022, x + k * 0.12, top + 0.05, z - 0.037, '#b08a48');
  }
  // the plaque hangs on the railing north-west of the block, turned towards the reader
  const i = 13,
    [a, b] = [rail[i], rail[i + 1]],
    n = [b[1] - a[1], a[0] - b[0]].map((q) => q / Math.hypot(b[1] - a[1], a[0] - b[0])), // inwards
    at = [(a[0] + b[0]) / 2 + n[0] * 0.07, (a[1] + b[1]) / 2 + n[1] * 0.07],
    turn = Math.atan2(n[0], n[1]);
  P.add(new THREE.BoxGeometry(0.56, 0.37, 0.018).rotateY(turn).translate(at[0], y + 0.82, at[1]), '#3c1a10');
  letters.push(
    sheet(0.56, 0.37, [560, 0, 1024, 300])
      .translate(0, 0, 0.011)
      .rotateY(turn)
      .translate(at[0], y + 0.82, at[1]),
  );
  // stickers on the handrail
  ['#e8e4da', '#22252a', '#d8a03a', '#c94a3c', '#ece9e2', '#2d5f8a', '#1f2124', '#dfe3e0'].forEach((c, k) => {
    const j = 6 + ((k * 5) % 9),
      f = (k * 0.37) % 1,
      [u, v] = [rail[j], rail[j + 1]],
      dir = Math.atan2(-(v[1] - u[1]), v[0] - u[0]);
    P.add(
      new THREE.CylinderGeometry(0.0425, 0.0425, 0.05 + (k % 3) * 0.02, 12, 1, true, -3 + (k % 3) * 0.35, 1.2)
        .rotateZ(-Math.PI / 2)
        .rotateY(dir)
        .translate(u[0] + (v[0] - u[0]) * f, level(u[0]) + 1.09, u[1] + (v[1] - u[1]) * f),
      c,
    );
  });
  const text = new Parts(true);
  for (const g of letters) text.add(g, '#ffffff');
  return {
    rail,
    meshes: [
      slab,
      P.mesh({ roughness: 0.42, metalness: 0.35 }),
      text.mesh({ map: lettering(), roughness: 0.48, metalness: 0.2 }),
    ],
    // what a car runs into: the block
    block: [
      [x - W / 2, z - D / 2],
      [x + W / 2, z - D / 2],
      [x + W / 2, z + D / 2],
      [x - W / 2, z + D / 2],
      [x - W / 2, z - D / 2],
    ],
  };
}
