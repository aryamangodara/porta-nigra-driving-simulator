// Godara, the make of the player's car: a G whose crossbar is the double gate of the Porta Nigra.
import * as THREE from 'three';
/** Outline in a square of 100 by 100, to be filled 'evenodd' for the two gateways. */
export const G =
  'M86.2 21.7A46 46 0 1 0 96 50H42V76H71.9A34 34 0 1 1 76.8 29.1ZM48 71V60A4.25 4.25 0 0 1 56.5 60V71ZM61 71V60A4.25 4.25 0 0 1 69.5 60V71Z';
export const logo = (size = 64, color = 'currentColor') =>
  `<svg viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="Godara"><path fill="${color}" fill-rule="evenodd" d="${G}"/></svg>`;

const metal = (x, h) => {
  const g = x.createLinearGradient(0, 0, 0, h);
  for (const [t, c] of [
    [0, '#ffffff'],
    [0.48, '#c9cdd0'],
    [0.52, '#8f9599'],
    [1, '#eef0f1'],
  ])
    g.addColorStop(t, c);
  return g;
};
const picture = (w, h, draw) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
/** Round emblem: bright G on black enamel inside a bright rim. */
export const emblem = () =>
  new THREE.MeshStandardMaterial({
    map: picture(256, 256, (x) => {
      x.fillStyle = metal(x, 256);
      x.fillRect(0, 0, 256, 256);
      x.fillStyle = '#0d0e10';
      x.beginPath();
      x.arc(128, 128, 115, 0, 7);
      x.fill();
      x.translate(40, 40);
      x.scale(1.76, 1.76);
      x.fillStyle = metal(x, 100);
      x.fill(new Path2D(G), 'evenodd');
    }),
    roughness: 0.28,
    metalness: 0.35,
  });
/** The name in single bright letters, for the tailgate. */
export const lettering = () =>
  new THREE.MeshStandardMaterial({
    map: picture(1024, 96, (x) => {
      x.font = '700 92px "Avenir Next", "Segoe UI", Helvetica, Arial, sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'alphabetic';
      x.fillStyle = metal(x, 96);
      [...'GODARA'].forEach((c, i) => x.fillText(c, 92 + i * 168, 82));
    }),
    alphaTest: 0.5,
    roughness: 0.25,
    metalness: 0.35,
  });
