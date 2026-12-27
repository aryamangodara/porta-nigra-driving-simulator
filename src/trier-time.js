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
/** Height of the sun over Trier in degrees, good to about half a degree. */
export function sunHeight(date = new Date()) {
  const rad = Math.PI / 180,
    d = date / 864e5 - 10957.5, // days since noon on 1 January 2000
    g = (357.529 + 0.98560028 * d) * rad,
    q = 280.459 + 0.98564736 * d,
    l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad,
    e = 23.44 * rad,
    dec = Math.asin(Math.sin(e) * Math.sin(l)),
    ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)),
    hour = (280.46062 + 360.98564737 * d + 6.644) * rad - ra,
    lat = 49.76 * rad;
  return Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(hour)) / rad;
}
/** The sky that fits Trier right now: 0 afternoon, 1 golden hour (sun 4° under to 6° over the horizon), 2 night. */
export const skyNow = (date) => {
  const h = sunHeight(date);
  return h > 6 ? 0 : h > -4 ? 1 : 2;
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
