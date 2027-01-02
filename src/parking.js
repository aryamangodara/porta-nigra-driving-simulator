// A marked parking space with its sign and a curtain of light: the one where the drive ends, and a second one that moves to
// the destination of the day.
import { STANDARD } from './plate.js';
import * as THREE from 'three';
import { G } from './brand.js';
import { KERB } from './city.js';
import { Parts } from './parts.js';

const V2 = (x, y) => new THREE.Vector2(x, y);
/** Sign: white P on blue, below it a plate that keeps the space for this one car. */
/** The sign; write(text) puts another number plate on it. */
function board() {
  const c = Object.assign(document.createElement('canvas'), { width: 512, height: 768 }),
    x = c.getContext('2d'),
    t = new THREE.CanvasTexture(c),
    plate = (y, h, bg, rim) => {
      x.fillStyle = rim;
      x.beginPath();
      x.roundRect(4, y + 4, 504, h - 8, 34);
      x.fill();
      x.fillStyle = bg;
      x.beginPath();
      x.roundRect(18, y + 18, 476, h - 36, 24);
      x.fill();
    };
  t.write = (text) => {
    x.fillStyle = '#8d9193';
    x.fillRect(0, 0, 512, 768);
    plate(0, 512, '#0b4ea2', '#f4f5f3');
    x.fillStyle = '#f8f9f7';
    x.textAlign = 'center';
    x.font = '700 400px "DIN Alternate", Arial, sans-serif';
    x.fillText('P', 256, 400);
    plate(520, 244, '#f4f5f3', '#15171a');
    x.fillStyle = '#15171a';
    x.font = '600 58px "DIN Alternate", Arial, sans-serif';
    x.fillText('Reserviert für', 256, 618);
    x.font = '700 74px "DIN Alternate", Arial, sans-serif';
    x.fillText(text, 256, 710, 440);
    t.needsUpdate = true;
  };
  t.write(STANDARD);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function emblem(onTop) {
  const art = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }),
    a = art.getContext('2d');
  a.scale(2.56, 2.56);
  a.fillStyle = '#e9e8e2';
  a.fill(new Path2D(G), 'evenodd');
  const mark = new THREE.CanvasTexture(art);
  mark.colorSpace = THREE.SRGBColorSpace;
  mark.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: mark, alphaTest: 0.5, roughness: 0.75, ...onTop });
}
const glowing = () =>
  new THREE.MeshBasicMaterial({
    color: 0xf0b44c,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
/** How bright the light is at a distance d of the car. */
const strength = (t, d, night, near) =>
  Math.min(1, Math.max(0, (d - near) / 5)) *
  Math.min(1, Math.max(0, (150 - d) / 40)) *
  (0.42 + 0.18 * Math.sin(t * 2.6)) *
  (1 - night * 0.45);
/** A ring of the same light on the ground, where a taxi has to stop. */
export function buildStop(scene, r = 6) {
  const g = new THREE.CylinderGeometry(r, r, 1.15, 48, 1, true).translate(0, KERB + 1.15 / 2, 0),
    y = g.attributes.position,
    fade = [];
  for (let i = 0; i < y.count; i++) fade.push(...Array(3).fill(y.getY(i) > KERB + 0.5 ? 0 : 1));
  g.setAttribute('color', new THREE.Float32BufferAttribute(fade, 3));
  const light = glowing(),
    ring = new THREE.Mesh(g, light);
  ring.frustumCulled = false; // it is lifted to the height of the ground wherever it goes
  ring.userData.moves = true;
  ring.visible = false;
  scene.add(ring);
  return {
    /** at: { x, z } of the next stop, or null */
    update(t, at, car, night) {
      light.opacity = at ? strength(t, Math.hypot(at.x - car.x, at.z - car.z), night, -6) : 0;
      ring.visible = light.opacity > 0.01;
      if (at) ring.position.set(at.x, 0, at.z);
    },
  };
}
/**
 * like: another parking space, from which pictures and materials are taken; lamp: [x, z] of one on the wall behind, beside the
 * space. The space lies around its own origin; move() puts it somewhere.
 */
export function buildParking(scene, { L, W }, { like, lamp } = {}) {
  const root = new THREE.Group(),
    stuff = like?.stuff ?? {},
    add = (geo, mat, shadow = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = shadow;
      m.receiveShadow = true;
      root.add(m);
      return m;
    };
  // ---- paint: three lines, a P and the emblem, lengthways so that they are read when driving in
  const flat = [],
    bar = (cx, cz, w, d) => {
      const g = new THREE.PlaneGeometry(w, d, Math.ceil(w / 1.5), Math.ceil(d / 1.5)).rotateX(-Math.PI / 2);
      flat.push(g.translate(cx, 0, cz));
    },
    T = 0.12;
  bar(0, -W / 2, L, T);
  bar(0, W / 2, L, T);
  bar(L / 2 - T / 2, 0, T, W - T);
  const P = new THREE.Shape([V2(0, 0), V2(0.16, 0), V2(0.16, 0.46), V2(0.4, 0.46)]);
  P.absarc(0.4, 0.73, 0.27, -Math.PI / 2, Math.PI / 2);
  P.lineTo(0, 1);
  const eye = new THREE.Path([V2(0.16, 0.61), V2(0.16, 0.85), V2(0.4, 0.85)]);
  eye.absarc(0.4, 0.73, 0.12, Math.PI / 2, -Math.PI / 2, true);
  P.holes.push(eye);
  // up in the letter points along the space, away from the driver
  const lay = (g, k, cx, cz) =>
    g
      .scale(k, k * 1.35, 1)
      .rotateX(-Math.PI / 2)
      .rotateY(-Math.PI / 2)
      .translate(cx, 0, cz);
  flat.push(lay(new THREE.ShapeGeometry(P, 14).translate(-0.33, -0.5, 0), 1.05, -1.25, 0));
  const paint = new Parts();
  for (const g of flat) paint.add(g, '#e9e8e2');
  const ground = (g) => g.translate(0, KERB + 0.012, 0),
    onTop = { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 };
  add(
    ground(paint.geometry()),
    (stuff.paint ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, ...onTop })),
    false,
  );
  // the emblem further in, as a picture
  stuff.emblem ??= emblem(onTop);
  add(ground(lay(new THREE.PlaneGeometry(1, 1), 1.1, 1.05, 0)), stuff.emblem, false);
  // ---- sign at the head of the space, lamp on the wall of the house
  const metal = new Parts(),
    sx = L / 2 + 0.45,
    face = (stuff.face ??= new THREE.MeshStandardMaterial({
      map: board(),
      roughness: 0.45,
      emissive: 0xffffff,
      emissiveIntensity: 0,
    }));
  face.emissiveMap = face.map;
  metal.cyl(0.035, 0.035, 2.75, sx, KERB + 1.37, 0, '#9da2a4');
  metal.box(0.02, 0.96, 0.64, sx - 0.045, KERB + 2.2, 0, '#8d9193');
  add(new THREE.PlaneGeometry(0.62, 0.93).rotateY(-Math.PI / 2).translate(sx - 0.058, KERB + 2.2, 0), face, false);
  let bulb = null;
  if (lamp) {
    const [x, z] = lamp;
    metal.rod([x, 5.7, z - 1.55], [x, 6.15, z], 0.03, '#23262a');
    metal.cyl(0.05, 0.26, 0.2, x, 6.12, z, '#23262a');
    bulb = new THREE.MeshStandardMaterial({ color: 0xfff1d8, emissive: 0xffc27a, emissiveIntensity: 0 });
    add(new THREE.SphereGeometry(0.17, 14, 8).scale(1, 0.55, 1).translate(x, 6.02, z), bulb, false);
  }
  stuff.metal ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4 });
  add(metal.geometry(), stuff.metal);
  // ---- a soft curtain of light round the space, which shows the way from afar
  const pos = [],
    fade = [],
    H = 1.15,
    c = [
      [-L / 2, -W / 2],
      [L / 2, -W / 2],
      [L / 2, W / 2],
      [-L / 2, W / 2],
    ];
  for (let i = 0; i < 4; i++) {
    const [p, q] = [c[i], c[(i + 1) % 4]];
    for (const [r, h] of [
      [p, 0],
      [q, 0],
      [q, 1],
      [p, 0],
      [q, 1],
      [p, 1],
    ]) {
      pos.push(r[0], h * H, r[1]);
      fade.push(1 - h, 1 - h, 1 - h);
    }
  }
  const curtain = new THREE.BufferGeometry();
  curtain.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  curtain.setAttribute('color', new THREE.Float32BufferAttribute(fade, 3));
  const light = glowing();
  const glow = add(ground(curtain), light, false);
  glow.receiveShadow = false;
  scene.add(root);
  const move = ({ x, z, psi }, kerb = true) => {
    root.position.set(x, kerb ? 0 : -KERB, z);
    root.rotation.y = -psi;
    root.updateMatrixWorld(true);
  };
  return {
    root,
    stuff,
    move,
    /** Whom the space is kept for; the same sign stands at every space. */
    reserve: (plate) => face.map.write(plate),
    /** Where the post of the sign stands, and the lamp, in the space's own metres. */
    post: sx,
    /** d: distance of the car, night: 0 to 1, over: the drive has ended here. */
    update(t, d, night, over) {
      light.opacity = over ? 0 : strength(t, d, night, 2.5);
      glow.visible = light.opacity > 0.01;
      face.emissiveIntensity = night * 0.35;
      if (bulb) bulb.emissiveIntensity = night * 5;
    },
  };
}
