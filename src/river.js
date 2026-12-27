// The Mosel. The water is one flat sheet that shows the world upside down: before each picture the scene is drawn once
// more from below the surface (a planar reflection), and the waves then bend that picture ray by ray.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DECKS, LEVEL, PIERS, deckFrame } from './places.js';
import { LOW } from './quality.js';
import { glsl, rigid, uTerrain } from './terrain.js';
import { angDiff, clamp, damp, rng } from './util.js';

export const MIRROR = 6; // layer of the things that show up in the water
const REACH = LOW ? 190 : 330; // from further away the water mirrors only the colour of the sky

/** Slopes of a wavy surface that repeats, as red and green around the middle; blue: height. */
function waves(n = 512) {
  const r = rng(4),
    h = new Float32Array(n * n),
    sx = new Float32Array(n * n),
    sz = new Float32Array(n * n);
  for (let k = 0; k < 46; k++) {
    // whole numbers of waves across the picture, most of them running roughly down one direction
    const a = (r() - 0.5) * 2.4 + 0.5,
      f = 2.5 * 1.075 ** k,
      u = Math.round(Math.cos(a) * f),
      v = Math.round(Math.sin(a) * f);
    if (!u && !v) continue;
    const amp = 1 / Math.hypot(u, v) ** 1.12,
      ph = r() * 6.283,
      cx = Array.from({ length: n }, (_, i) => Math.cos((i / n) * u * 6.2832 + ph)),
      dx = Array.from({ length: n }, (_, i) => Math.sin((i / n) * u * 6.2832 + ph)),
      cz = Array.from({ length: n }, (_, i) => Math.cos((i / n) * v * 6.2832)),
      dz = Array.from({ length: n }, (_, i) => Math.sin((i / n) * v * 6.2832));
    for (let j = 0, q = 0; j < n; j++)
      for (let i = 0; i < n; i++, q++) {
        const c = cx[i] * cz[j] - dx[i] * dz[j],
          s = dx[i] * cz[j] + cx[i] * dz[j];
        h[q] += amp * c;
        sx[q] -= amp * u * s;
        sz[q] -= amp * v * s;
      }
  }
  let m = 0;
  for (let q = 0; q < h.length; q++) m = Math.max(m, Math.abs(sx[q]), Math.abs(sz[q]));
  const d = new Uint8Array(n * n * 4),
    b = (v) => clamp(Math.round(127.5 + 127.5 * v), 0, 255);
  for (let q = 0; q < h.length; q++) d.set([b(sx[q] / m), b(sz[q] / m), b(h[q] * 1.4), 255], q * 4);
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

const FRAG = () => {
  const d = DECKS.roman,
    f = deckFrame(d),
    [ux, uz] = [(d.b[0] - d.a[0]) / f.len, (d.b[1] - d.a[1]) / f.len],
    n = (v) => v.toFixed(3);
  return `
uniform sampler2D tMirror, tWave, uNoise; uniform mat4 uMirror; uniform float uTime, uMirrorOn, uRain, uAmb, uSnow;
uniform vec3 sunDir, sunCol, skyCol, fogColor; uniform float fogDensity; uniform vec4 uShip;
varying vec3 vW; varying float vDepth;
${glsl}
// slopes of the surface; the fine ones fade with distance because the pictures of the waves are averaged there
vec3 wave(vec2 p, vec2 flow, float size) { vec3 t = texture2D(tWave, (p - flow * uTime) / size).rgb; return vec3(t.rg * 2. - 1., t.b); }
vec2 ring(vec2 p) { // drops of rain
  vec2 s = vec2(0.);
  for (int k = 0; k < 2; k++) { vec2 q = p * (1.7 + float(k) * .9) + float(k) * 7.3, c = floor(q); 
    vec3 h = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)))) * 43758.5);
    float t = fract(uTime * 1.1 + h.z); vec2 o = q - c - .3 - .4 * h.xy; float r = length(o), w = r - t * .32;
    s += o / max(r, .01) * sin(w * 70.) * exp(-w * w * 900.) * (1. - t); }
  return s; }
void main() {
  vec3 E = cameraPosition - vW; float dist = length(E); vec3 V = E / dist; vec2 p = vW.xz;
  float bed = terrainH(p), deep = clamp((vW.y - bed) / 1.6, 0., 1.);
  // where the wind reaches the water it is ruffled, elsewhere it lies like glass
  float g1 = texture2D(uNoise, (p + vec2(-.5, .9) * uTime) / 210.).r, g2 = texture2D(uNoise, (p + vec2(.3, 1.3) * uTime) / 63.).r;
  float ruffle = smoothstep(.42, .72, g1 * .7 + g2 * .3); ruffle = mix(.28, 1., ruffle);
  vec3 a = wave(p, vec2(.35, -1.1), 41.), b = wave(p.yx * vec2(-1., 1.), vec2(.7, .5), 17.), c = wave(p, vec2(-.4, -.8), 6.3), d = wave(p.yx, vec2(.5, -.6), 2.1);
  vec2 s = a.xy * .055 + vec2(b.y, -b.x) * .06 + (c.xy * .085 + d.yx * .07 * (1. - smoothstep(30., 120., dist))) * ruffle;
  // bow wave and wash of the boat
  { vec2 o = p - uShip.xy; float ca = cos(uShip.z), sa = sin(uShip.z), lx = -(o.x * ca + o.y * sa), lz = abs(-o.x * sa + o.y * ca);
    float k = lx + 14., v = lz - k * .34 - 2.4, on = smoothstep(-2., 6., k) * exp(-max(k, 0.) / 85.) * uShip.w;
    s += vec2(sa, ca) * sin(v * 2.1 + lx * .5) * exp(-v * v * .09) * on * .22; s += (c.yx * .22 + d.xy * .2) * exp(-lz * lz * .06) * smoothstep(12., 20., k) * on; }
  if (uRain > .02 && dist < 60.) s += ring(p) * uRain * .32 * (1. - smoothstep(25., 60., dist));
  s *= .75 + .25 * deep;
  // what is too small to be seen one by one makes the surface rougher as a whole
  float rough = .012 + .045 * ruffle * smoothstep(20., 260., dist) + .05 * uRain;
  vec3 N = normalize(vec3(-s.x, 1., -s.y));
  float nv = max(dot(N, V), .015), F = .02 + .98 * pow(1. - nv, 5.) / (1. + 7. * rough);
  vec3 R = reflect(-V, N); float low = .004 + V.y * .55; R.y = max(abs(R.y), low); // a wave that looks further down is hidden behind the one before it
  // the picture from below: follow the bent ray for a while and look up where it ends
  vec3 sky = mix(fogColor, skyCol, smoothstep(0., .45, R.y)), M = vec3(0.); float far = clamp(dist * .9, 26., 130.);
  // near a bank the bent ray soon meets the slope; without this it would slip through below and show the sky
  for (int i = 0; i < 5; i++) { float t = float[](1.5, 4., 9., 19., 38.)[i]; if (terrainH(p + R.xz * t) > vW.y + R.y * t * .6) { far = min(far, t); break; } }
  if (uMirrorOn > .001) {
    vec2 e = normalize(V.xz + 1e-5);
    for (int i = 0; i < TAPS; i++) {
      float k = (float(i) + fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))))) / float(TAPS) * 2. - 1.;
      vec3 n = normalize(N + vec3(e.x, 0., e.y) * k * rough * 1.5), r = reflect(-V, n); r.y = max(abs(r.y), low);
      vec4 q = uMirror * vec4(vW + r * far, 1.); vec2 uv = clamp(q.xy / q.w * .5 + .5, vec2(.002), vec2(.998));
      M += min(texture2D(tMirror, uv).rgb, vec3(40.)); }
    M /= float(TAPS); M = mix(sky, M, uMirrorOn); }
  else M = sky;
  // shade of the bridge
  float lit = 1.;
  for (int i = 0; i < 2; i++) { vec2 h = p + sunDir.xz / max(sunDir.y, .05) * (i == 0 ? 8.6 : 11.8) - vec2(${n(d.a[0])}, ${n(d.a[1])}); float al = dot(h, vec2(${n(ux)}, ${n(uz)})), ac = h.x * ${n(uz)} - h.y * ${n(ux)};
    lit = min(lit, 1. - smoothstep(${n(d.w / 2 + 0.7)}, ${n(d.w / 2 - 0.3)}, abs(ac)) * step(0., al) * step(al, ${n(f.len)})); }
  // the water itself: green in the middle, brown over the shallows
  vec3 body = mix(vec3(.052, .046, .022), vec3(.0085, .023, .0165), smoothstep(.1, 1., deep));
  body *= uAmb * (.55 + .45 * lit) * (1. + (a.z + b.z - 1.) * .5);
  vec3 col = mix(body, M, F);
  // sparkle
  vec3 H = normalize(V + sunDir); float al2 = rough * .9 + .012; al2 *= al2; float nh = max(dot(N, H), 0.), q = nh * nh * (al2 - 1.) + 1.;
  float D = al2 / (3.14159 * q * q), Fs = .02 + .98 * pow(1. - max(dot(V, H), 0.), 5.);
  col += sunCol * min(D * Fs * .25, 6.) * lit * smoothstep(0., .06, sunDir.y);
  // foam: along the edge, and in the wake of the piers
  vec2 o = p - vec2(${n(d.a[0])}, ${n(d.a[1])}); float along = dot(o, vec2(${n(ux)}, ${n(uz)})), across = -(o.x * ${n(uz)} - o.y * ${n(ux)}), foam = smoothstep(.2, .03, deep) * .3 * (1. - smoothstep(40., 160., dist));
  float pier[${PIERS.length}] = float[](${PIERS.map(n).join(', ')});
  for (int i = 0; i < ${PIERS.length}; i++) { float w = abs(along - pier[i]), down = across - 5.; // downstream is the north side
    foam += (smoothstep(4.7, 3.5, w) * smoothstep(-15., -12., down) * smoothstep(5., 3., down) + exp(-pow((w - 3.1 - down * .02) / .9, 2.)) * smoothstep(-2., 2., down) * exp(-down / 24.)) * .5; }
  { vec2 q = p - uShip.xy; float lx = -(q.x * cos(uShip.z) + q.y * sin(uShip.z)), lz = -q.x * sin(uShip.z) + q.y * cos(uShip.z); foam += exp(-lz * lz * .12) * smoothstep(14., 17., lx) * exp(-(lx - 15.) / 26.) * uShip.w * .9; }
  float fleck = smoothstep(.52, .8, c.z * .5 + texture2D(tWave, (p.yx - vec2(-1., .3) * uTime) / 1.9).b * .5) * .8;
  col = mix(col, vec3(.55, .58, .55) * uAmb * (.35 + .3 * lit), clamp(foam, 0., 1.) * fleck * .7);
  float fog = 1. - exp(-fogDensity * fogDensity * vDepth * vDepth);
  gl_FragColor = vec4(mix(col, fogColor, fog), 1.);
}`;
};

const P = new THREE.Vector3(),
  Q4 = new THREE.Vector4(),
  PLANE = new THREE.Plane(),
  FR = new THREE.Frustum(),
  PM = new THREE.Matrix4(),
  BALL = new THREE.Sphere();

export class River {
  /** country: what buildLandscape returned. */
  constructor(renderer, scene, map, country, noise) {
    this.renderer = renderer;
    this.scene = scene;
    this.area = country.river;
    this.cam = new THREE.PerspectiveCamera();
    this.cam.layers.set(MIRROR);
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: LOW ? 0 : 2 });
    this.on = 0;
    this.u = {
      tMirror: { value: this.rt.texture },
      tWave: { value: waves(LOW ? 256 : 512) },
      uNoise: { value: noise },
      uTerrain,
      uMirror: { value: new THREE.Matrix4() },
      uTime: { value: 0 },
      uMirrorOn: { value: 0 },
      uRain: { value: 0 },
      uSnow: { value: 0 },
      uAmb: { value: 2 },
      sunDir: { value: new THREE.Vector3(0, 1, 0) },
      sunCol: { value: new THREE.Color() },
      skyCol: { value: new THREE.Color() },
      fogColor: { value: scene.fog.color },
      fogDensity: { value: 0 },
      uShip: { value: new THREE.Vector4(0, 0, 0, 0) },
    };
    const shapes = map.sheet.map(([o, ...holes]) => {
        const v = (l) => l.reduce((a, q, i) => (i % 2 ? (a.at(-1).y = -q) : a.push(new THREE.Vector2(q, 0)), a), []),
          s = new THREE.Shape(v(o));
        s.holes = holes.map((h) => new THREE.Path(v(h)));
        return s;
      }),
      g = new THREE.ShapeGeometry(shapes).rotateX(-Math.PI / 2).translate(0, LEVEL, 0);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        defines: { TAPS: LOW ? 2 : 5, WATER: '' },
        vertexShader:
          'varying vec3 vW; varying float vDepth; void main() { vW = (modelMatrix * vec4(position, 1.)).xyz; vec4 q = viewMatrix * vec4(vW, 1.); vDepth = -q.z; gl_Position = projectionMatrix * q; }',
        fragmentShader: FRAG(),
      }),
    );
    this.mesh.userData.whole = true;
    this.mesh.userData.reach = Infinity;
    this.mesh.renderOrder = 1; // after the town, so that hidden water costs nothing
    scene.add(this.mesh);
    scene.traverse((o) => o.isLight && o.layers.enable(MIRROR));
    // places on the water, to find out whether any of it is in the picture
    this.spots = [];
    const b = new THREE.Box3().setFromBufferAttribute(g.attributes.position);
    for (let z = b.min.z; z < b.max.z; z += 45)
      for (let x = b.min.x; x < b.max.x; x += 45) if (this.area.dist(x, z) > -10) this.spots.push([x, z]);
    this.ship = buildShip();
    scene.add(this.ship.root);
    this.show(this.ship.root);
  }
  show(...list) {
    for (const o of list) o.traverse((q) => q.layers.enable(MIRROR));
  }
  resize(w, h) {
    const k = Math.min(LOW ? 0.4 : 0.6, Math.sqrt((LOW ? 0.16e6 : 0.42e6) / (w * h)));
    this.rt.setSize(Math.round(w * k), Math.round(h * k));
  }
  update(dt, { sunDir, sun, fog, sky, amb, rain }) {
    const u = this.u;
    u.uTime.value = (u.uTime.value + dt) % 7200;
    u.sunDir.value.copy(sunDir);
    u.sunCol.value.copy(sun.color).multiplyScalar(sun.intensity);
    u.fogDensity.value = fog.density;
    u.skyCol.value.copy(sky);
    u.uAmb.value = amb;
    u.uRain.value = rain;
    this.ship.update(dt, u.uShip.value);
  }
  /** Draws the world upside down, if the camera sees water near enough for it to matter. */
  mirror(camera) {
    const c = camera.position,
      d = -this.area.dist(c.x, c.z),
      near = clamp((REACH - d) / 60, 0, 1);
    camera.updateMatrixWorld();
    FR.setFromProjectionMatrix(PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    BALL.radius = 34;
    this.seen =
      near > 0 &&
      c.y > LEVEL + 0.3 &&
      this.spots.some(([x, z]) => {
        if (Math.abs(x - c.x) > 700 || Math.abs(z - c.z) > 700) return false;
        BALL.center.set(x, LEVEL, z);
        return FR.intersectsSphere(BALL);
      });
    this.u.uMirrorOn.value = this.seen ? near : 0;
    if (!this.seen) return;
    const { cam, renderer, rt } = this;
    cam.position.set(c.x, 2 * LEVEL - c.y, c.z);
    camera.getWorldDirection(P);
    cam.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    cam.up.y *= -1;
    cam.lookAt(c.x + P.x, 2 * LEVEL - c.y - P.y, c.z + P.z);
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    this.u.uMirror.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    // nothing below the water may get into the picture: the near plane is laid onto the surface
    PLANE.setFromNormalAndCoplanarPoint(P.set(0, 1, 0), BALL.center.set(0, LEVEL - 0.04, 0)).applyMatrix4(
      cam.matrixWorldInverse,
    );
    const m = cam.projectionMatrix.elements,
      n = PLANE.normal;
    Q4.set((Math.sign(n.x) + m[8]) / m[0], (Math.sign(n.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
    const k = 2 / (n.x * Q4.x + n.y * Q4.y + n.z * Q4.z + PLANE.constant * Q4.w);
    m[2] = n.x * k;
    m[6] = n.y * k;
    m[10] = n.z * k + 1;
    m[14] = PLANE.constant * k;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const auto = renderer.shadowMap.autoUpdate,
      before = renderer.getRenderTarget();
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(this.scene, cam);
    renderer.setRenderTarget(before);
    renderer.shadowMap.autoUpdate = auto;
  }
}

/** A white excursion boat that sails up and down the river, through the fourth arch of the Römerbrücke. */
function buildShip() {
  const f = deckFrame(DECKS.roman),
    mid = (PIERS[3] + PIERS[4]) / 2,
    [ax, az] = f.to(mid, -45),
    [bx, bz] = f.to(mid, 45),
    way = [
      [-1015, -300],
      [-1105, -100],
      [-1165, 100],
      [-1201, 300],
      [-1214, 500],
      [-1240, 700],
      ...(az < bz
        ? [
            [ax, az],
            [bx, bz],
          ]
        : [
            [bx, bz],
            [ax, az],
          ]),
      [-1272, 1100],
      [-1277, 1500],
      [-1245, 1900],
      [-1220, 2150],
    ],
    curve = new THREE.CatmullRomCurve3(
      way.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      false,
      'centripetal',
    ),
    len = curve.getLength(),
    root = new THREE.Group(),
    std = (o) => new THREE.MeshStandardMaterial(o),
    box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  // hull: rounded towards the bow (+x)
  const hull = new THREE.Shape();
  hull.moveTo(-17, -3);
  hull.lineTo(9, -3);
  hull.quadraticCurveTo(15.5, -2.6, 18, 0);
  hull.quadraticCurveTo(15.5, 2.6, 9, 3);
  hull.lineTo(-17, 3);
  hull.quadraticCurveTo(-18.2, 0, -17, -3);
  const deck = (h, y, sx = 1, sz = 1) =>
      new THREE.ExtrudeGeometry(hull, { depth: h, bevelEnabled: false, curveSegments: 10 })
        .rotateX(-Math.PI / 2)
        .scale(sx, 1, sz)
        .translate(0, y, 0),
    add = (geos, mat) => {
      const m = new THREE.Mesh(mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g))), mat);
      m.castShadow = m.receiveShadow = true;
      root.add(m);
      return m;
    };
  add(
    [
      deck(1.25, -0.3),
      box(24, 0.16, 5.7, -3, 3.12, 0),
      box(6, 0.12, 3.4, 5.5, 5.3, 0),
      box(3.4, 0.9, 3.2, 5.4, 3.6, 0),
      ...Array.from({ length: 11 }, (_, i) =>
        [-1, 1].map((s) => box(0.2, 1.9, 0.12, -14.4 + i * 2.35, 2.1, s * 2.6)),
      ).flat(),
      ...Array.from({ length: 13 }, (_, i) =>
        [-1, 1].map((s) => box(0.05, 1, 0.05, -14.6 + i * 1.5, 3.7, s * 2.75)),
      ).flat(),
      ...[-1, 1].map((s) => box(18.2, 0.05, 0.05, -5.6, 4.2, s * 2.75)),
      ...[-1, 1].map((s) => box(18.2, 0.04, 0.04, -5.6, 3.9, s * 2.75)),
      box(0.05, 1, 5.5, -14.7, 3.7, 0),
    ],
    std({ color: 0xf2f3f1, roughness: 0.35 }),
  );
  add([deck(0.34, 0.62, 1.004, 1.02)], std({ color: 0x1b4f8f, roughness: 0.4 }));
  const glass = add(
    [box(23.4, 1.5, 5.1, -2.9, 2.2, 0), box(3, 0.85, 3, 5.4, 4.65, 0)],
    std({ color: 0x10181c, roughness: 0.08, metalness: 0.4, emissive: 0xffd9a0, emissiveIntensity: 0 }),
  );
  add(
    Array.from({ length: 7 }, (_, i) => [
      box(1.1, 0.07, 3.6, -13.4 + i * 2.2, 3.9, 0),
      box(0.1, 0.8, 0.1, -13.4 + i * 2.2, 3.5, 0),
    ]).flat(),
    std({ color: 0x8a5a34, roughness: 0.8 }),
  );
  root.userData.moves = true;
  rigid(root);
  let s = len * 0.72,
    dir = -1,
    psi = null;
  const at = new THREE.Vector3(),
    to = new THREE.Vector3();
  return {
    root,
    update(dt, u) {
      s += dir * dt * 3.2;
      if (s > len - 2 || s < 2) dir = s < 2 ? 1 : -1;
      curve.getPointAt(clamp(s / len, 0, 1), at);
      curve.getTangentAt(clamp(s / len, 0, 1), to);
      const want = Math.atan2(to.z * dir, to.x * dir);
      psi = psi === null ? want : psi + angDiff(want, psi) * (1 - Math.exp(-dt * 0.25));
      root.position.set(at.x, LEVEL + Math.sin(s * 0.21) * 0.03, at.z);
      root.rotation.set(Math.sin(s * 0.33) * 0.004, -psi, 0);
      u.set(at.x, at.z, psi, damp(u.w, 1, 0.5, dt));
    },
    setNight: (n) => (glass.material.emissiveIntensity = n * 1.1),
  };
}
