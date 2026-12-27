// Retractable bollards: a red light on top while they are up, green as they sink into the ground for a car.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rows, BollardRow } from './bollard-logic.js';
const H = 0.92,
  R = 0.1;

/** posts: [x, z, angle, ground height][] from details.js. */
export function buildBollards(scene, posts) {
  const poles = posts.map(([x, z]) => [x, z, R]),
    list = rows(poles).map((ids) => ({ ids, row: new BollardRow(ids.map((i) => poles[i])), shown: null, open: null })),
    o = new THREE.Object3D(),
    cyl = (r0, r1, h, y) => new THREE.CylinderGeometry(r0, r1, h, 24).translate(0, y, 0),
    mesh = (geo, mat) => {
      const m = new THREE.InstancedMesh(geo, mat, posts.length);
      m.castShadow = m.receiveShadow = true;
      m.userData.moves = true;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(m);
      return m;
    };
  const steel = new THREE.MeshStandardMaterial({ color: 0x2f3437, roughness: 0.4, metalness: 0.6 }),
    white = new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.35 }),
    glow = new THREE.MeshStandardMaterial({
      color: 0x111111,
      emissive: 0xffffff,
      emissiveIntensity: 4,
      roughness: 0.3,
    });
  glow.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;',
    );
  };
  const collar = mesh(
    new THREE.RingGeometry(R + 0.005, R + 0.07, 28).rotateX(-Math.PI / 2).translate(0, 0.006, 0),
    steel,
  );
  const moving = [
    mesh(mergeGeometries([cyl(R, R, H - 0.08, (H - 0.08) / 2), cyl(R * 0.96, R, 0.02, H - 0.01)]), steel),
    mesh(cyl(R + 0.002, R + 0.002, 0.09, H - 0.24), white), // reflective band
    mesh(mergeGeometries([cyl(R * 0.97, R * 0.97, 0.06, H - 0.05), cyl(R * 0.7, R * 0.7, 0.01, H + 0.004)]), glow),
  ];
  const place = (m, i, sink) => {
    o.position.set(posts[i][0], posts[i][3] - sink, posts[i][1]);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  };
  posts.forEach((_, i) => place(collar, i, 0));
  const RED = new THREE.Color(1, 0.02, 0.01),
    GREEN = new THREE.Color(0.03, 1, 0.16),
    show = () => {
      for (const q of list) {
        if (q.shown !== q.row.down) {
          q.shown = q.row.down;
          const t = q.shown * q.shown * (3 - 2 * q.shown);
          for (const m of moving) {
            for (const i of q.ids) place(m, i, t * (H - 0.012)); // the light stays visible, flush with the paving
            m.instanceMatrix.needsUpdate = true;
          }
        }
        if (q.open !== q.row.open) {
          q.open = q.row.open;
          for (const i of q.ids) moving[2].setColorAt(i, q.open ? GREEN : RED);
          moving[2].instanceColor.needsUpdate = true;
        }
      }
    };
  show();
  for (const m of [collar, ...moving]) m.computeBoundingSphere();
  return {
    poles,
    rows: list.map((q) => q.row),
    /** Returns how loud the motors are at the player's position, 0 to 1. */
    update(dt, player, traffic) {
      const cars = [
        player,
        ...traffic.map((c) => ({ x: c.x, z: c.z, vx: Math.cos(c.psi) * c.v, vz: Math.sin(c.psi) * c.v })),
      ];
      let loud = 0;
      for (const { row } of list)
        if (row.step(dt, cars))
          loud = Math.max(loud, 1 - Math.hypot(row.poles[0][0] - player.x, row.poles[0][1] - player.z) / 30);
      show();
      return loud;
    },
  };
}
