// Everything beyond the modelled streets: the Mosel valley with its banks, the wooded hill with the Mariensäule on
// the west side, the vineyards in the east, and the roofs of the rest of the town.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Area } from './area.js';
import { uniforms } from './city.js';
import { LEVEL, uphill } from './places.js';
import { LOW } from './quality.js';
import { height, rigid } from './terrain.js';
import { clamp, lerp, rng } from './util.js';

const smooth = (a, b, v) => {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  },
  pairs = (l) => l.reduce((a, v, i) => (i % 2 ? a.at(-1).push(v) : a.push([v]), a), []),
  wave = (x, z) =>
    Math.sin(x * 0.0061 + z * 0.0043 + 1.3) * 0.5 +
    Math.sin(x * 0.0137 - z * 0.0093) * 0.27 +
    Math.sin(x * 0.029 + z * 0.0241 + 2) * 0.13;

/** Where the valley ends in the west: the foot of the hill, in metres from the river. */
const foot = (z) => lerp(150, 430, smooth(-500, 800, z)) + 260 * smooth(1300, 2400, z);

/** Height of the open country, before it is fitted to the river and to the model. */
export function valley(x, z, river) {
  const west = x < -1450 + smooth(300, -900, z) * 700,
    d = Math.max(0, -river); // metres from the water
  let h = -3.2 + wave(x, z) * 0.8;
  if (west) {
    const up = d - foot(z) + wave(x * 1.7, z * 1.7) * 45;
    // the hills sink towards the ends of the land that is drawn, or they would end like a wall
    const end = smooth(-1640, -900, z) * smooth(3100, 2300, z);
    h +=
      end *
      (smooth(0, 300, up) * (142 + wave(x, z) * 26) + smooth(250, 900, up) * 45 + smooth(15, 60, up) * 14 * (z < 700));
  } else h += smooth(1000, 1700, x + wave(x, z) * 70) * (92 + wave(z, x) * 24);
  return h;
}

/** The open country as it is drawn: next to the model it lies as high as the model itself. dm: metres to the model. */
function lay(x, z, dr, dm) {
  const wide = lerp(160, 520, smooth(700, 1000, x)), // the hills in the east are shaped by the road up to the university
    h = valley(x, z, dr);
  return dm < wide ? lerp(height(x, z) - 0.04, h, smooth(12, wide, dm)) : h;
}

export const COLUMN = [-2085, 668]; // the Mariensäule above the west bank

/** Two crossed pictures of a tree: enough beyond a few hundred metres. */
export function cardGeometry() {
  const pos = [],
    nor = [],
    uv = [];
  for (const a of [0.3, 0.3 + Math.PI / 2]) {
    const c = Math.cos(a),
      s = Math.sin(a);
    for (const [u, v] of [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 0],
      [1, 1],
      [-1, 1],
    ]) {
      pos.push(c * u * CARD, v * CARD * 2, s * u * CARD);
      const n = new THREE.Vector3(c * u * 0.8, v * 1.1 - 0.05, s * u * 0.8).normalize();
      nor.push(n.x, n.y, n.z);
      uv.push((u + 1) / 2, v);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a, n] of [
    ['position', pos, 3],
    ['normal', nor, 3],
    ['uv', uv, 2],
  ])
    g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  return g;
}
const CARD = 6.6; // half the width of the picture in metres

/** Takes the pictures: [{ wood, leaf }] from the tree models, side by side in one texture. */
export function treePicture(renderer, model, leafMap) {
  const S = 256,
    rt = new THREE.WebGLRenderTarget(S, S, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      samples: 4,
      colorSpace: THREE.SRGBColorSpace,
    }),
    sc = new THREE.Scene(),
    cam = new THREE.OrthographicCamera(-CARD, CARD, CARD, -CARD, 1, 60);
  cam.position.set(0, CARD, 30);
  const flat = (o) => {
    const m = new THREE.MeshBasicMaterial(o);
    m.defines = { RIGID: '' };
    return m;
  };
  sc.add(new THREE.Mesh(model.wood, flat({ color: 0x4a3d30 })));
  // the leaves deep inside the crown lie in shade
  const leaf = flat({ map: leafMap, alphaTest: 0.35, side: THREE.DoubleSide });
  leaf.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 vP;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
    s.fragmentShader =
      'varying vec3 vP;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        '#include <map_fragment>\ndiffuseColor.rgb *= mix(.38, 1.12, smoothstep(1.2, 4.6, length((vP - vec3(0., 7.4, 0.)) * vec3(1., .95, 1.))));',
      );
  };
  sc.add(new THREE.Mesh(model.leaf, leaf));
  const bg = renderer.getClearColor(new THREE.Color()).clone(),
    ba = renderer.getClearAlpha(),
    before = renderer.getRenderTarget();
  renderer.setClearColor(0x41552a, 0);
  renderer.setRenderTarget(rt);
  renderer.clear();
  renderer.render(sc, cam);
  renderer.setRenderTarget(before);
  renderer.setClearColor(bg, ba);
  rt.texture.anisotropy = 4;
  return rt.texture;
}
export function cardMaterial(map) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.9 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = uniforms.uNight;
    s.uniforms.uSnow = uniforms.uSnow;
    s.fragmentShader =
      'uniform float uNight, uSnow;\n' +
      s.fragmentShader
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.7, .74, .8), uSnow * .55);',
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(.10, .12, .03) * (1. - uNight);',
        );
  };
  return m;
}

function groundMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNoise = uniforms.uNoise;
    s.uniforms.uSnow = uniforms.uSnow;
    s.vertexShader =
      'varying vec3 vW;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;',
      );
    s.fragmentShader =
      'uniform sampler2D uNoise; uniform float uSnow; varying vec3 vW;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        { float a = texture2D(uNoise, vW.xz / 190.).r, b = texture2D(uNoise, vW.xz / 47.).r, c = texture2D(uNoise, vW.xz / 13.).g;
          diffuseColor.rgb *= .45 + .5 * a + .45 * b + .35 * c;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .76, .82), uSnow * smoothstep(.3, .6, b * .6 + c * .4) * .8); }`,
      );
  };
  return m;
}

function buildGround(map, river, model) {
  const { x0, z0, s, w, cells: packed, part } = map.land,
    cells = packed.replace(/(.)x(\d+);/g, (_, c, n) => c.repeat(+n)),
    pos = [],
    col = [],
    idx = [],
    known = new Map(),
    c = new THREE.Color(),
    A = new THREE.Color(),
    vertex = (x, z) => {
      const key = Math.round(x * 20) * 1e6 + Math.round(z * 20);
      let n = known.get(key);
      if (n !== undefined) return n;
      const dr = river.dist(x, z),
        dm = -model.dist(x, z);
      let h = lay(x, z, dr, dm);
      const open = h;
      h = Math.min(h, LEVEL - 0.35 + Math.max(0, -dr) * (0.62 - 0.1 * wave(x * 9, z * 9)));
      known.set(key, (n = pos.length / 3));
      pos.push(x, h, z);
      // meadows in the valley, vines on the lower eastern slopes, woods above
      c.set(0x6f7d48);
      if (-dr < 20) c.lerp(A.set(0x55692f), 0.8);
      const town = smooth(60, 160, -dr) * (1 - smooth(4, 14, open));
      c.lerp(A.set(0x7a7568), town * 0.75);
      if (x > 0) c.lerp(A.set(0x7c8a45), smooth(3, 25, open));
      c.lerp(A.set(0x2f4420), smooth(x > 0 ? 45 : 2, x > 0 ? 75 : 22, open));
      col.push(c.r, c.g, c.b);
      return n;
    };
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] !== '1') continue;
    const x = x0 + (i % w) * s,
      z = z0 + Math.floor(i / w) * s,
      [a, b, d, e] = [vertex(x, z), vertex(x, z + s), vertex(x + s, z + s), vertex(x + s, z)];
    idx.push(a, b, d, a, d, e);
  }
  // the model up the hill is not drawn from far away: a rough copy of the ground lies a little below it
  const under = (x, z) => {
    let low = Infinity;
    for (const i of [-0.7, 0, 0.7]) for (const j of [-0.7, 0, 0.7]) low = Math.min(low, height(x + i * s, z + j * s));
    pos.push(x, low - 0.8, z);
    c.set(0x55692f);
    col.push(c.r, c.g, c.b);
    return pos.length / 3 - 1;
  };
  for (let i = 0; i < cells.length; i++) {
    const x = x0 + (i % w) * s,
      z = z0 + Math.floor(i / w) * s;
    if (cells[i] === '1' || !uphill(x, z) || model.dist(x + s / 2, z + s / 2) < -s) continue;
    const [a, b, d, e] = [under(x, z), under(x, z + s), under(x + s, z + s), under(x + s, z)];
    idx.push(a, b, d, a, d, e);
  }
  for (const rings of part) {
    const v = rings.map((r) => pairs(r).map((p) => new THREE.Vector2(...p))),
      flat = v.flat();
    for (const t of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) {
      const [a, b, d] = t.map((k) => flat[k]),
        up = (b.y - a.y) * (d.x - a.x) - (b.x - a.x) * (d.y - a.y) > 0,
        n = [a, b, d].map((p) => vertex(p.x, p.y));
      idx.push(...(up ? n : [n[0], n[2], n[1]]));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // steep places show the red sandstone
  const n = g.attributes.normal,
    p = g.attributes.position,
    q = g.attributes.color;
  for (let i = 0; i < n.count; i++) {
    const rock = smooth(0.78, 0.62, n.getY(i)) * smooth(-2, 8, p.getY(i)) * smooth(95, 60, p.getY(i));
    if (rock > 0) q.setXYZ(i, lerp(q.getX(i), 0.27, rock), lerp(q.getY(i), 0.1, rock), lerp(q.getZ(i), 0.055, rock));
  }
  return new THREE.Mesh(g, groundMaterial());
}

/** Plain houses for the parts of the town that nobody can drive to. */
function buildTown(river, model) {
  const r = rng(31),
    list = [];
  for (let x = -2560; x < 1500; x += 27)
    for (let z = -1300; z < 2600; z += 24) {
      const px = x + (r() - 0.5) * 9,
        pz = z + (r() - 0.5) * 8;
      if (r() < 0.42 || Math.sin(px * 0.021 + Math.sin(pz * 0.013) * 2) > 0.8) continue;
      const dr = river.dist(px, pz);
      if (dr > -75) continue;
      const dm = model.dist(px, pz);
      if (dm > -16 || dm < -(LOW ? 420 : 900)) continue;
      const h = valley(px, pz, dr),
        base = lay(px, pz, dr, -dm);
      if (Math.max(h, base) > 26 || (h > 6 && r() < 0.8)) continue;
      const turn = Math.round(Math.sin(px * 0.0031 + pz * 0.0023) * 3) * 0.35 + (r() < 0.4 ? Math.PI / 2 : 0);
      list.push([px, base, pz, turn, 9 + r() * 9, 6 + r() * 8, 9 + r() * 4, r()]);
    }
  const roof = new THREE.BufferGeometry(),
    e = 0.53,
    P = [
      [-e, 1, e, e, 1, e, e, 1.42, 0, -e, 1, e, e, 1.42, 0, -e, 1.42, 0],
      [e, 1, -e, -e, 1, -e, -e, 1.42, 0, e, 1, -e, -e, 1.42, 0, e, 1.42, 0],
      [e, 1, e, e, 1, -e, e, 1.42, 0],
      [-e, 1, -e, -e, 1, e, -e, 1.42, 0],
    ].flat();
  roof.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  roof.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((P.length / 3) * 2).fill(0.01), 2));
  roof.computeVertexNormals();
  const walls = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0).toNonIndexed();
  const mark = (g, v) =>
    g.setAttribute('roof', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(v), 1));
  mark(walls, 0);
  mark(roof, 1);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uNight = uniforms.uNight;
    s.uniforms.uSnow = uniforms.uSnow;
    s.vertexShader =
      'attribute float roof; varying float vRoof; varying vec3 vL; varying float vId;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRoof = roof; vId = fract(instanceMatrix[3].x * .137 + instanceMatrix[3].z * .291);
        vL = vec3((position.x + .5) * length(instanceMatrix[0].xyz) + (position.z + .5) * length(instanceMatrix[2].xyz) * step(.5, abs(normal.x)), position.y * length(instanceMatrix[1].xyz), 0.);`,
      );
    s.fragmentShader =
      'uniform float uNight, uSnow; varying float vRoof, vId; varying vec3 vL;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        vec2 wc = vec2(vL.x / 2.7, vL.y / 3.1), wf = fract(wc); float pane = step(.3, wf.x) * step(wf.x, .68) * step(.26, wf.y) * step(wf.y, .74) * (1. - vRoof);
        vec3 slate = mix(vec3(.055, .055, .062), vec3(.19, .075, .05), step(.62, vId));
        diffuseColor.rgb = vRoof > .5 ? mix(slate, vec3(.7, .74, .8), uSnow * .85) : mix(diffuseColor.rgb, vec3(.03, .035, .04), pane * .85);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
        { float k = fract(sin(dot(floor(wc) + vId * 91., vec2(12.99, 78.23))) * 43758.5); totalEmissiveRadiance += pane * step(.62, k) * uNight * vec3(1., .62, .3) * (.4 + k * .8); }`,
        );
  };
  const m = new THREE.InstancedMesh(mergeGeometries([walls, roof]), mat, list.length),
    o = new THREE.Object3D(),
    c = new THREE.Color(),
    TONES = [0xd9cdb4, 0xcbb690, 0xe2ddd0, 0xb9a88c, 0xc79f7c, 0xd6c3a2, 0xbfb9ad];
  list.forEach(([x, y, z, a, w, h, d, t], i) => {
    o.position.set(x, y - 0.6, z);
    o.rotation.set(0, a, 0);
    o.scale.set(w, h, d);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, c.set(TONES[Math.floor(t * TONES.length)]).multiplyScalar(0.62));
  });
  return m;
}

/** The hillside opposite the town is one big wood; every tree is a picture of the same tree. */
function buildWoods(river, model, geo, mat) {
  const r = rng(77),
    lists = new Map(),
    gap = LOW ? 21 : 12.5,
    put = (x, y, z, s) => {
      const k = Math.floor((z + 1700) / 900) + (x > 0 ? 50 + Math.floor(x / 900) : 0);
      (lists.get(k) ?? lists.set(k, []).get(k)).push([x, y, z, s]);
    };
  for (let z = -1200; z < 2500; z += gap)
    for (let x = -2560; x < -900; x += gap) {
      const a = x + (r() - 0.5) * gap,
        b = z + (r() - 0.5) * gap,
        dr = river.dist(a, b);
      if (dr > -12) continue;
      const h = valley(a, b, dr);
      if (h < 5) continue;
      // only the side that faces the river, and the ridge
      if (-dr > foot(b) + 520 || (h < 22 && r() < 0.45)) continue;
      put(a, h - 1.2, b, 1.25 + r() * 0.75 + (LOW ? 0.5 : 0));
    }
  // woods on both sides of the road up to the university, with clearings
  const wide = gap * 1.15;
  for (let z = -900; z < 1900; z += wide)
    for (let x = 860; x < 2560; x += wide) {
      const a = x + (r() - 0.5) * wide,
        b = z + (r() - 0.5) * wide,
        dm = -model.dist(a, b);
      if (dm < 9 || dm > 330 || !uphill(a, b) || (dm > 25 && wave(a * 2.3, b * 2.3) > 0.32) || r() < dm / 700) continue;
      const h = lay(a, b, -900, dm);
      if (h > 9) put(a, h - 0.6, b, 0.85 + r() * 0.6 + (LOW ? 0.4 : 0));
    }
  // bushes and trees along the banks outside the model
  for (let z = -1100; z < 2500; z += 8)
    for (const p of [-1420, -900]) {
      let x = p;
      for (let i = 0; i < 40; i++) x += clamp(-14 - river.dist(x, z), -60, 60) * (p < -1200 ? -1 : 1) * -1;
      const d = river.dist(x, z);
      if (d > -8 || d < -30 || model.dist(x, z) > -6 || r() < 0.25) continue;
      put(x, LEVEL + 2 + r(), z + r() * 6, 0.6 + r() * 0.65);
    }
  const g = new THREE.Group(),
    o = new THREE.Object3D(),
    c = new THREE.Color();
  for (const l of lists.values()) {
    const m = new THREE.InstancedMesh(geo, mat, l.length);
    l.forEach(([x, y, z, s], i) => {
      o.position.set(x, y, z);
      o.rotation.set(0, r() * 3.1, 0);
      o.scale.set(s * (0.85 + r() * 0.3), s, s * (0.85 + r() * 0.3));
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      const v = 0.27 + r() * 0.34;
      m.setColorAt(i, c.setRGB(v * (0.95 + r() * 0.35), v, v * (0.8 + r() * 0.2)));
    });
    m.computeBoundingSphere();
    g.add(m);
  }
  return g;
}

/** The Mariensäule (1866): a red sandstone pillar with the Virgin Mary, high above the river. */
function buildColumn(y) {
  const box = (w, h, d, a) => new THREE.BoxGeometry(w, h, d).translate(0, a + h / 2, 0),
    cyl = (r0, r1, h, a, n = 16) => new THREE.CylinderGeometry(r1, r0, h, n).translate(0, a + h / 2, 0),
    stone = [box(11, 3, 11, 0), box(8, 6, 8, 3), box(9, 0.7, 9, 9), box(6, 8, 6, 9.7), box(7, 0.8, 7, 17.7)];
  for (const a of [0, 1, 2, 3])
    stone.push(new THREE.ConeGeometry(0.9, 4, 4).translate(2.9 * (a % 2 ? 1 : -1), 20.4, 2.9 * (a < 2 ? 1 : -1)));
  stone.push(cyl(1.7, 1.45, 13, 18.5), cyl(1.5, 2.3, 1.6, 31.5), box(4, 0.5, 4, 33.1));
  const figure = [cyl(1.25, 0.7, 4.6, 33.6, 12), new THREE.SphereGeometry(0.62, 12, 8).translate(0, 38.7, 0)];
  const g = new THREE.Group(),
    add = (geos, color) => {
      const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
      g.add(m);
      return m;
    };
  add(stone, 0x9a5a44);
  const fig = add(figure, 0xb9a99a);
  g.position.set(COLUMN[0], y, COLUMN[1]);
  g.userData.setNight = (n) => {
    for (const m of [g.children[0], fig]) {
      m.material.emissive.set(0xffc890);
      m.material.emissiveIntensity = n * 0.16;
    }
  };
  return g;
}

export function buildLandscape(scene, map, cards) {
  const root = new THREE.Group(),
    river = new Area(pairs([...map.river].sort((a, b) => b[0].length - a[0].length)[0][0])),
    model = new Area(map.outline[0]);
  const top = valley(...COLUMN, river.dist(...COLUMN));
  const column = buildColumn(top - 1);
  root.add(
    buildGround(map, river, model),
    buildTown(river, model),
    buildWoods(river, model, cards.geo, cards.mat.clone()),
    column,
  );
  // the copy of the material forgets how the shader was changed
  const woods = root.children[2];
  for (const m of woods.children) {
    m.material.onBeforeCompile = cards.mat.onBeforeCompile;
    m.material.customProgramCacheKey = () => 'woods';
  }
  rigid(root);
  root.userData.whole = true; // never cut into tiles, always drawn: it is the horizon
  root.userData.reach = Infinity;
  scene.add(root);
  return { root, river, setNight: column.userData.setNight };
}
