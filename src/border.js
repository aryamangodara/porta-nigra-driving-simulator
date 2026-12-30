// Where the mapped area ends the Trier police have closed the roads: patrol cars, barriers, officers, flashing blue lights.
import * as THREE from 'three';
import { Parts } from './parts.js';
import { carGeometry, shellMaterial, MATS, SPECS, placed } from './cars.js';
import { body, material, settle, standing } from './people.js';
import { height, rigid } from './terrain.js';
import { KERB } from './city.js';
import { Area, shrink } from './area.js';
import { DECKS, UNDER, deckFrame, onCampus, uphill } from './places.js';
import { angDiff, inside, rng } from './util.js';
const TILE = 120;
const canvas = (w, h, f) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  f(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

export function buildBorder(scene, map, surf, solid) {
  const IN = 8.05,
    play = new Area(map.bounds),
    ring = shrink(play.p, IN), // the barriers stand a little inside the outline
    r = rng(5),
    o = new THREE.Object3D(),
    blocks = [],
    colliders = [],
    fence = [],
    rail = [], // along the country road
    mesh = [], // around the campus
    tiles = new Map();
  const M = (x, y, z, a = 0, long = 1) => {
    o.position.set(x, y, z);
    o.rotation.set(0, -a, 0);
    o.scale.set(long, 1, 1);
    o.updateMatrix();
    return o.matrix.clone();
  };
  // every road leaving the area: centre, width, outward heading
  const inn = (p) => play.has(...p, IN);
  for (const q of map.roads) {
    if (!q.nd || (q.k === 'service' && q.w < 3.4)) continue;
    for (let i = 1; i < q.p.length; i++) {
      let a = q.p[i - 1],
        b = q.p[i];
      if (inn(a) === inn(b)) continue;
      if (!inn(a)) [a, b] = [b, a];
      let lo = 0,
        hi = 1;
      for (let k = 0; k < 20; k++) {
        const m = (lo + hi) / 2;
        inn([a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m]) ? (lo = m) : (hi = m);
      }
      const x = a[0] + (b[0] - a[0]) * lo,
        z = a[1] + (b[1] - a[1]) * lo,
        near = blocks.find((k) => Math.hypot(k.x - x, k.z - z) < 11);
      if (near) {
        near.w = Math.max(near.w, q.w + 3);
        continue;
      }
      play.dist(x, z);
      const line = Math.atan2(play.nz, play.nx) + Math.PI,
        road = Math.atan2(b[1] - a[1], b[0] - a[0]),
        // the block stands across the road, however the outline cuts it
        out = Math.abs(angDiff(road, line)) < 1 ? road : line;
      blocks.push({ x, z, w: q.w, out, big: q.k.startsWith('secondary') || q.w > 6 });
    }
  }
  // streets for pedestrians and squares are open too: look for every remaining gap between the houses
  const OPEN = 3.4;
  for (let e = 0; e < ring.length; e++) {
    const [ax, az] = ring[e],
      [bx, bz] = ring[(e + 1) % ring.length],
      L = Math.hypot(bx - ax, bz - az),
      out = Math.atan2(bz - az, bx - ax) - Math.PI / 2,
      at = (t) => [ax + ((bx - ax) * t) / L, az + ((bz - az) * t) / L],
      passable = (t) => {
        const [x, z] = at(t);
        return (
          [1, 2, 3].includes(surf(x, z)) &&
          !solid(x, z, 0.4) &&
          // roads with their own block are taken care of
          !blocks.some((b) => !b.gap && Math.hypot(b.x - x, b.z - z) < b.w / 2 + 3)
        );
      };
    for (let t = 0, from = null; t <= L; t += 0.5) {
      const open = t < L - 0.5 && passable(t);
      if (open) from ??= t;
      else if (from !== null) {
        const w = t - from,
          n = Math.ceil(w / 16);
        if (w >= OPEN)
          for (let i = 0; i < n; i++) {
            const [x, z] = at(from + (w * (i + 0.5)) / n);
            blocks.push({ x, z, w: w / n - 1.2, out, big: w / n > 7, gap: true });
          }
        from = null;
      }
    }
  }
  // crowd-control barriers close every other gap in the ring
  const rails = map.ground.ballast.map(([p]) => p.reduce((a, v, i) => (i % 2 ? a.at(-1).push(v) : a.push([v]), a), []));
  const side = (ax, az, bx, bz) => {
    const L = Math.hypot(bx - ax, bz - az),
      n = Math.max(1, Math.floor(L / 2.3)),
      a = Math.atan2(bz - az, bx - ax);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n,
        x = ax + (bx - ax) * t,
        z = az + (bz - az) * t;
      if ([0, 5, 7].includes(surf(x, z)) || rails.some((p) => inside(p, x, z))) continue;
      if (onCampus(x, z)) mesh.push([x, z, a, L / n / 2.5]);
      else if (uphill(x, z)) rail.push([x, z, a, L / n / 2.5]);
      else fence.push([x, z, a + (r() - 0.5) * 0.05]);
    }
  };
  ring.forEach((a, i) => side(...a, ...ring[(i + 1) % ring.length]));
  // the towpath and the meadows below the Römerbrücke are closed as well, from the wall to the water
  const under = deckFrame(DECKS.roman);
  for (const t of [-DECKS.roman.w / 2 - UNDER - 1, DECKS.roman.w / 2 + UNDER + 1])
    for (const [from, to] of [
      [-6, 34],
      [under.len - 26, under.len + 4],
    ]) {
      const line = [...under.to(from, t), ...under.to(to, t)];
      side(...line);
      colliders.push(line);
    }
  const F = new Parts();
  for (const y of [0.22, 1.08]) F.rod([-1.1, y, 0], [1.1, y, 0], 0.022, '#c4c8ca');
  for (const s of [-1.1, 1.1])
    F.rod([s, 0.1, 0], [s, 1.08, 0], 0.024, '#c4c8ca')
      .rod([s * 0.82, 0.02, -0.32], [s * 0.82, 0.02, 0.32], 0.022, '#9aa0a3')
      .rod([s * 0.82, 0.02, 0], [s * 0.82, 0.24, 0], 0.022, '#9aa0a3');
  for (let i = 1; i < 14; i++)
    F.rod([-1.1 + i * 0.157, 0.22, 0], [-1.1 + i * 0.157, 1.08, 0], 0.009, '#b4b9bb', 0.009, 5);
  const meshes = [];
  /** car: the kind of car these belong to; they stand stiffly on its wheels */
  const tile = (list, geo, mat, y, car) => {
    const by = new Map();
    for (const q of list) {
      const k = Math.floor(q[0] / TILE) + ':' + Math.floor(q[1] / TILE);
      (by.get(k) ?? by.set(k, []).get(k)).push(q);
    }
    for (const l of by.values()) {
      const m = new THREE.InstancedMesh(geo, mat, l.length);
      l.forEach((q, i) => {
        const up = y ?? (surf(q[0], q[1]) === 1 ? 0 : KERB);
        m.setMatrixAt(i, car ? placed(car, q[0], q[1], -q[2], up) : M(q[0], up, q[1], q[2], q[3]));
      });
      m.castShadow = m.receiveShadow = true;
      if (car) rigid(m);
      m.computeBoundingSphere();
      scene.add(m);
      meshes.push(m);
    }
  };
  tile(fence, F.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.7 }));

  // guard rails up the hill: a folded steel band on posts
  const G = new Parts(),
    band = new THREE.Shape(
      [
        [0, 0.44],
        [0.05, 0.48],
        [0.05, 0.55],
        [0, 0.59],
        [0.05, 0.63],
        [0.05, 0.7],
        [0, 0.74],
        [-0.02, 0.73],
        [0.02, 0.69],
        [0.02, 0.64],
        [-0.03, 0.59],
        [0.02, 0.54],
        [0.02, 0.49],
        [-0.02, 0.45],
      ].map((p) => new THREE.Vector2(...p)),
    );
  G.add(
    new THREE.ExtrudeGeometry(band, { depth: 2.52, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(1.26, 0, 0),
    '#b3b9bb',
  ).box(0.06, 0.72, 0.1, 0, 0.3, -0.1, '#8f9698');
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.65 });
  tile(rail, G.geometry(), steel);
  // the green double-rod fence of every German school and university
  const N = new Parts(),
    rods = canvas(256, 128, (x) => {
      x.clearRect(0, 0, 256, 128);
      x.fillStyle = '#17402c';
      for (let i = 0; i < 256; i += 8) x.fillRect(i, 0, 2, 128);
      for (let i = 0; i < 128; i += 21) x.fillRect(0, i, 256, 4);
    });
  N.box(0.06, 1.35, 0.06, -1.25, 0.6, 0, '#17402c');
  tile(mesh, N.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));
  tile(
    mesh,
    new THREE.PlaneGeometry(2.5, 1.2).translate(0, 0.64, 0),
    new THREE.MeshStandardMaterial({ map: rods, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.5 }),
  );

  // ---- the road blocks
  const cars = [],
    boards = [],
    cops = [],
    signs = [],
    lights = [];
  for (const b of blocks) {
    const c = Math.cos(b.out),
      s = Math.sin(b.out),
      at = (f, k) => [b.x + c * f - s * k, b.z + s * f + c * k],
      W = b.w / 2 + 0.6;
    for (let k = -W + 1; k <= W - 0.6; k += 2.15) boards.push([...at(-0.3, k), b.out + Math.PI / 2]);
    // patrol cars stand broadside, nose to tail, so that nobody gets past
    const n = Math.max(1, Math.min(3, Math.round((W * 2) / 5.4)));
    for (let i = 0; i < n; i++) {
      const k = n === 1 ? 0 : (i - (n - 1) / 2) * Math.min(5.6, (W * 2) / n),
        turn = b.out + Math.PI / 2 + (i % 2 ? 0.24 : -0.18) + (r() - 0.5) * 0.12,
        fits = ([x, z]) => [-1.5, 0, 1.5].every((d) => !solid(x + Math.cos(turn) * d, z + Math.sin(turn) * d, 0.85)),
        // a lamp post or a wall in the way: a little to the side or further back
        spot = [0, 2.2, 4.4]
          .flatMap((back) => [0, 0.7, -0.7, 1.4, -1.4].map((d) => at(3.3 + (i % 2) * 0.7 + back, k + d)))
          .find((p) => fits(p) && cars.every((c) => Math.hypot(c[0] - p[0], c[1] - p[1]) > 4.6));
      if (!spot) continue;
      const [x, z] = spot;
      cars.push([x, z, turn]);
      lights.push([x, z]);
    }
    signs.push([...at(-0.75, -W * 0.5), b.out + Math.PI]);
    // officers face whoever comes; the first of each block holds up a hand
    (W > 5 ? [0.15, -0.72, 0.78] : W > 2.6 ? [0.15, -0.75] : [0.1]).forEach((q, i) => {
      const [x, z] = at(0.85 + r() * 0.4, q * W);
      if (!solid(x, z, 0.3)) cops.push([x, z, b.out + Math.PI + (i ? (r() - 0.5) * 0.7 : 0), !i]);
    });
  }
  const stripe = canvas(256, 64, (x) => {
    x.fillStyle = '#f3f3f0';
    x.fillRect(0, 0, 256, 64);
    x.fillStyle = '#c8141d';
    for (let i = -1; i < 5; i++) {
      x.beginPath();
      x.moveTo(i * 64, 64);
      x.lineTo(i * 64 + 32, 64);
      x.lineTo(i * 64 + 64, 0);
      x.lineTo(i * 64 + 32, 0);
      x.fill();
    }
  });
  const board = new THREE.BoxGeometry(2.05, 0.25, 0.05).translate(0, 1, 0),
    P = new Parts();
  for (const k of [-0.8, 0.8]) P.box(0.05, 1, 0.05, k, 0.5, 0, '#8b9093').box(0.12, 0.06, 0.7, k, 0.05, 0, '#2b2d2f');
  P.cyl(0.09, 0.09, 0.16, 0.75, 1.22, 0, '#ffb21a', 14).cyl(0.09, 0.09, 0.16, -0.75, 1.22, 0, '#ffb21a', 14);
  tile(boards, board, new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.45 }));
  tile(boards, P.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
  const ban = canvas(256, 256, (x) => {
      x.fillStyle = '#c8141d';
      x.beginPath();
      x.arc(128, 128, 126, 0, 7);
      x.fill();
      x.fillStyle = '#f6f6f3';
      x.beginPath();
      x.arc(128, 128, 92, 0, 7);
      x.fill();
    }),
    txt = canvas(512, 160, (x) => {
      x.fillStyle = '#f6f6f3';
      x.fillRect(0, 0, 512, 160);
      x.strokeStyle = '#111';
      x.lineWidth = 8;
      x.strokeRect(8, 8, 496, 144);
      x.fillStyle = '#111';
      x.font = '700 62px Arial';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText('Straße gesperrt', 256, 84, 460);
    });
  const face = (g) => g.rotateY(Math.PI / 2);
  tile(
    signs,
    face(new THREE.CircleGeometry(0.42, 40)).translate(0.03, 2, 0),
    new THREE.MeshStandardMaterial({ map: ban, roughness: 0.4 }),
  );
  tile(
    signs,
    face(new THREE.PlaneGeometry(1.05, 0.33)).translate(0.03, 1.38, 0),
    new THREE.MeshStandardMaterial({ map: txt, roughness: 0.4 }),
  );
  {
    const Q = new Parts();
    Q.cyl(0.03, 0.03, 2.4, 0, 1.2, 0, '#8b9093').cyl(0.2, 0.24, 0.12, 0, 0.06, 0, '#333');
    tile(signs, Q.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.5 }));
  }

  // ---- patrol cars: silver estate, blue and neon-yellow bands, POLIZEI lettering, light bar
  const S = SPECS.estate,
    g = carGeometry('estate'),
    shell = shellMaterial('estate', '#c3c7ca'),
    L = new Parts(),
    hw = S.W / 2 + 0.012;
  shell.userData.lights.uHead.value = 1;
  shell.userData.lights.uTail.value = 1;
  const livery = canvas(1024, 128, (x) => {
    x.fillStyle = '#0d3f94';
    x.fillRect(0, 0, 1024, 128);
    x.fillStyle = '#d7e600';
    x.fillRect(0, 100, 1024, 28);
    x.fillStyle = '#fff';
    x.font = '800 84px Arial';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('POLIZEI', 512, 52);
  });
  const side1 = [1, -1].map((k) =>
      new THREE.PlaneGeometry(2.5, 0.3).rotateY(k > 0 ? 0 : Math.PI).translate(-0.1, 0.72, k * hw),
    ),
    top = 1.52,
    bar = new THREE.BoxGeometry(0.22, 0.1, 0.48);
  L.box(0.3, 0.05, 1.3, 0.05, top - 0.02, 0, '#1b1c1e').box(0.2, 0.1, 0.26, 0.05, top + 0.05, 0, '#dfe3e6');
  const lm = new THREE.MeshStandardMaterial({ map: livery, roughness: 0.35 }),
    blue = [0, 1].map(
      () =>
        new THREE.MeshStandardMaterial({ color: 0x0a2a9a, emissive: 0x1650ff, emissiveIntensity: 0, roughness: 0.2 }),
    );
  for (const [geo, mat] of [
    [g.shell, shell],
    [g.dark, MATS.dark],
    [g.chrome, MATS.chrome],
    ...side1.map((q) => [q, lm]),
    [L.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 })],
    [bar.clone().translate(0.05, top + 0.05, 0.4), blue[0]],
    [bar.clone().translate(0.05, top + 0.05, -0.4), blue[1]],
  ])
    tile(cars, geo, mat, undefined, S);

  // ---- officers in dark blue with hi-vis vests and peaked caps
  const lin = (c) => new THREE.Color(c).toArray(),
    officers = settle(
      scene,
      body(true),
      body(true, true),
      material(),
      cops.map(([x, z, a]) => [x, surf(x, z) === 1 ? 0 : KERB, z, -a]),
      r,
    );
  cops.forEach((_, i) => {
    officers.look.iTop[i] = lin(i % 2 ? '#d9e021' : '#15233f');
    officers.look.iLeg[i] = lin('#141d33');
    officers.look.iHair[i] = lin('#f0f0ee'); // the cap
    officers.look.iKind[i] = [0, 1, 0.3];
  });
  const lamp = new THREE.PointLight(0x2a5cff, 0, 38, 1.5);
  scene.add(lamp);
  let near = null;
  return {
    blocks,
    colliders,
    update(t, x, z, night) {
      for (const m of meshes) {
        const q = m.boundingSphere,
          far = Math.hypot(q.center.x - x, q.center.z - z) - q.radius;
        m.visible = far < 150;
        m.castShadow = far < 40;
      }
      officers.update(x, z, (i) => {
        const p = standing(t * 0.4 + i * 0.37),
          c = cops[i];
        p[3] = +(c[3] && Math.hypot(c[0] - x, c[1] - z) < 32); // stop!
        return p;
      });
      const a = (t * 1.9) % 1,
        on = [a < 0.09 || (a > 0.16 && a < 0.25), (a > 0.5 && a < 0.59) || (a > 0.66 && a < 0.75)];
      blue.forEach((m, i) => (m.emissiveIntensity = on[i] ? 16 : 0.15));
      let d = 70;
      near = null;
      for (const l of lights) {
        const q = Math.hypot(l[0] - x, l[1] - z);
        if (q < d) {
          d = q;
          near = l;
        }
      }
      lamp.intensity = near && (on[0] || on[1]) ? 60 + 240 * night : 0;
      if (near) lamp.position.set(near[0], height(...near) + 2.2, near[1]);
    },
    /** Behind the barriers there are only police: nobody else walks, sits or appears there. */
    closed: (x, z) => !play.has(x, z, IN + 0.8),
    cars,
    dist: (x, z) => blocks.reduce((m, b) => Math.min(m, Math.hypot(b.x - x, b.z - z)), 1e9),
  };
}
