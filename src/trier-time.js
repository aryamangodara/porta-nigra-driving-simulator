// The time in Trier right now, for every clock in the city, wherever the player is.
import * as THREE from 'three';
const berlin = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Berlin',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
export const trierTime = (date = new Date()) => {
  const [h, m] = berlin.format(date).split(':').map(Number);
  return { h, m };
};
/** Turn of the hour and minute hand, clockwise from twelve, in radians. */
export const handAngles = ({ h, m }) => [((h % 12) + m / 60) * (Math.PI / 6), (m * Math.PI) / 30];

/** A station clock face with its hands, redrawn once a minute. Returns { tex, update() }. */
export function clockFace(size = 512) {
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size }),
    x = c.getContext('2d'),
    tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  let shown = -1;
  const update = () => {
    const t = trierTime(),
      now = t.h * 60 + t.m;
    if (now === shown) return;
    shown = now;
    const k = size / 512;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = '#f8f8f4';
    x.fillRect(0, 0, size, size);
    x.fillStyle = '#101214';
    const bar = (a, w, from, to) => {
      x.setTransform(k, 0, 0, k, size / 2, size / 2);
      x.rotate(a);
      x.fillRect(-w / 2, -to, w, to - from);
    };
    for (let i = 0; i < 60; i++) i % 5 ? bar((i * Math.PI) / 30, 6, 216, 238) : bar((i * Math.PI) / 30, 18, 180, 238);
    const [h, m] = handAngles(t);
    bar(h, 30, -46, 142);
    bar(m, 22, -50, 214);
    x.beginPath();
    x.arc(0, 0, 20, 0, 7);
    x.fill();
    tex.needsUpdate = true;
  };
  update();
  return { tex, update };
}
