// The town as seen from above: for the small map in the corner and the big one in its window.
import { FOUNTAIN_G, toWorld, ZOLLKRAN } from './places.js';

const box = (rings) => {
  const b = [1e9, 1e9, -1e9, -1e9];
  for (const r of rings)
    for (let i = 0; i < r.length; i += 2) {
      b[0] = Math.min(b[0], r[i]);
      b[1] = Math.min(b[1], r[i + 1]);
      b[2] = Math.max(b[2], r[i]);
      b[3] = Math.max(b[3], r[i + 1]);
    }
  return b;
};
/** Everything on the map in the order in which it is painted: { rings, col, box }. */
export function mapShapes(map) {
  const all = [],
    add = (rings, col) => all.push({ rings, col, box: box(rings) });
  map.water.forEach((p) => add(p, '#2f6f96'));
  for (const p of [...map.ground.grass, ...map.ground.meadow]) add(p, '#3f5a3c');
  map.ground.ped.forEach((p) => add(p, '#5d5347'));
  map.ground.ballast.forEach((p) => add(p, '#4b3d35'));
  map.buildings.forEach((b) => add([b.p.flat()], '#434a4e'));
  map.ground.road.forEach((p) => add(p, '#b9c0c3'));
  const gate = [
    [-19, -11],
    [17, -10.5],
    [21, 1],
    [17, 10],
    [-19, 10],
  ];
  add([gate.flatMap((p) => toWorld(...p))], '#e8a93a');
  add([map.station.flat()], '#e8a93a');
  map.buildings.forEach((b) => (b.own || b.n === 'Karl-Marx-Haus') && add([b.p.flat()], '#e8a93a'));
  return all;
}
/** Paints the shapes that reach into the view [x0, z0, x1, z1]; the canvas is already set to world metres. */
export function paintTown(x, shapes, [x0, z0, x1, z1]) {
  x.fillStyle = '#2b2f31';
  x.fillRect(x0, z0, x1 - x0, z1 - z0);
  for (const { rings, col, box: b } of shapes) {
    if (b[0] > x1 || b[2] < x0 || b[1] > z1 || b[3] < z0) continue;
    x.fillStyle = col;
    x.beginPath();
    for (const r of rings) {
      for (let i = 0; i < r.length; i += 2) x[i ? 'lineTo' : 'moveTo'](r[i], r[i + 1]);
      x.closePath();
    }
    x.fill('evenodd');
  }
  x.fillStyle = '#7cc7e8';
  x.beginPath();
  x.arc(-195.6, 344, 3.4, 0, 7);
  x.arc(...FOUNTAIN_G, 4, 0, 7);
  x.fill();
  x.fillStyle = '#e8a93a';
  x.beginPath();
  x.arc(...ZOLLKRAN, 4.5, 0, 7);
  x.fill();
}
/** A pin that marks the place the player has chosen: round and turquoise, never to be taken for the blue P. */
export function drawPin(x, size) {
  x.beginPath();
  x.moveTo(0, 0);
  x.bezierCurveTo(-size * 0.2, -size * 0.5, -size * 0.55, -size * 0.7, -size * 0.55, -size * 1.1);
  x.arc(0, -size * 1.1, size * 0.55, Math.PI, 0);
  x.bezierCurveTo(size * 0.55, -size * 0.7, size * 0.2, -size * 0.5, 0, 0);
  x.fillStyle = '#35d0ba';
  x.strokeStyle = '#06332d';
  x.lineWidth = size * 0.12;
  x.fill();
  x.stroke();
  x.beginPath();
  x.arc(0, -size * 1.1, size * 0.2, 0, 7);
  x.fillStyle = '#06332d';
  x.fill();
}
/** The blue sign with the white P, 34 wide. */
/** The blue parking sign, or the yellow one of a taxi stop. */
export function drawParking(x, taxi = false) {
  x.fillStyle = taxi ? '#f0b44c' : '#0b5cc2';
  x.strokeStyle = taxi ? '#1a1611' : '#fff';
  x.lineWidth = 3;
  x.beginPath();
  x.roundRect(-17, -17, 34, 34, 7);
  x.fill();
  x.stroke();
  x.fillStyle = x.strokeStyle;
  x.font = '700 26px system-ui';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(taxi ? 'T' : 'P', 0, 2);
}
/** The red arrow that stands for the car, pointing up. */
export function drawCar(x) {
  x.fillStyle = '#e33b2e';
  x.strokeStyle = '#fff';
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(0, -14);
  x.lineTo(10, 11);
  x.lineTo(0, 5);
  x.lineTo(-10, 11);
  x.closePath();
  x.fill();
  x.stroke();
}
