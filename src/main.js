import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FxPass, patchShaders, emissiveBloom, gradePass } from './post.js';
import { loadTerrain, height, slope, growBounds, rigid } from './terrain.js';
import { buildDom, DOM_SPAWN } from './dom.js';
import { buildMarket, FOUNTAIN, MARKET_SPAWN } from './market.js';
import { buildFacades } from './facades.js';
import { CLOSE, People, buildCafes, seat, loadPeople } from './people.js';
import { buildPlaza } from './plaza.js';
import { buildBorder } from './border.js';
import { buildCampus } from './campus.js';
import { planCampus, UNI_SPAWN } from './campus-plan.js';
import {
  BRIDGE_SPAWN,
  CRANE_SPAWN,
  MARX_SPAWN,
  DECKS,
  balconyEdge,
  deckFrame,
  FOUNTAIN_G,
  KORN_SPAWN,
  LEVEL,
  UNDER,
  WEST_SPAWN,
  deckBox,
} from './places.js';
import { cutUp, Reach } from './cull.js';
import { Arrival, BAY, bayOnMap, challenge, clock, guide, record, STARTS } from './arrival.js';
import { Finale, GAME, THANKS } from './finale.js';
import { Photo } from './photo.js';
import { SIGHTS, Sights, stamp } from './sights.js';
import { count, once } from './visits.js';
import { Progress } from './progress.js';
import { BUTTON, Gamepads, Repeat, rumble } from './gamepad.js';
import * as padMenu from './pad-menu.js';
import { Daily, dayLink, dayUrl, driveOf, faults, find, fromText, GOALS, to, today, untilTomorrow } from './goals.js';
import { Ghosts, mapSign, Recorder } from './ghost.js';
import { DriftScore } from './drift.js';
import { Hints, TEXTS } from './hints.js';
import { changed } from './tuning.js';
import { plan as planShift, RIDES, Taxi } from './taxi.js';
import { openWays, Routes } from './routes.js';
import { SavedDrive } from './resume.js';
import { buildParking, buildStop } from './parking.js';
import { bindGarage } from './garage.js';
import { paintOf } from './plate.js';
import { keepForLater } from './offline/register.js';
import { buildLandscape, cardGeometry, cardMaterial, treePicture } from './landscape.js';
import { River } from './river.js';
import { buildBridges } from './bridge.js';
import { buildKornmarkt } from './kornmarkt.js';
import { buildWestbahnhof } from './westbahnhof.js';
import { buildCranes } from './cranes.js';
import { buildDecals } from './decals.js';
import { Particles } from './particles.js';
import { Pigeons } from './pigeons.js';
import { Assist } from './assist.js';
import { ShadowCache } from './shadows.js';
import { Clouds } from './clouds.js';
import { weldGeometry } from './weld.js';
import { buildBollards } from './bollards.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeTextures } from './textures.js';
import { buildGround, buildCity, uniforms, KERB } from './city.js';
import { buildPorta, toWorld, THETA } from './porta.js';
import { buildProps, treeGeometry } from './props.js';
import { buildStation, STATION_SPAWN } from './station.js';
import { buildDetails } from './details.js';
import { stance, SHELLS } from './cars.js';
import { ghostCar, playerCar } from './player-car.js';
import { Car, Colliders } from './physics.js';
import { Traffic } from './traffic.js';
import { Sound } from './audio.js';
import { Bells } from './city-sound.js';
import { skyNow, trierTime } from './trier-time.js';
import { Hud } from './hud.js';
import { CityMap } from './city-map.js';
import { cutStreets, Driven } from './driven.js';
import { Telemetry } from './telemetry.js';
import { Around } from './reflections.js';
import { Rain, Snow, WEATHERS, trierNow } from './weather.js';
import { LOW, Q } from './quality.js';
import { SKIES, Settings, gripOn } from './settings.js';
import { bindSettings } from './settings-window.js';
import { Touch, immersive } from './touch.js';
import { Panel, loadTuning } from './panel.js';
import { addDrafts, current, initLanguage, money, num, say, t, translate, within } from './lang.js';
import { clamp, damp, angDiff, inside, lerp } from './util.js';

once('loading');
patchShaders();
const $ = (s) => document.querySelector(s),
  PERF = new URLSearchParams(location.search).has('perf'), // the speed test always measures the same game
  settings = PERF
    ? new Settings({ low: LOW }, null)
    : new Settings({ low: LOW, calm: matchMedia('(prefers-reduced-motion: reduce)').matches }),
  STEPS = 9, // calls of status() below
  status = async (s, values) => {
    say($('#status'), () => t(s, values));
    $('#bar i').style.transform = `scaleX(${++steps / (STEPS + 1)})`;
    await new Promise((r) => setTimeout(r, 30));
  };
let steps = 0;
if (import.meta.env.DEV) await addDrafts();
initLanguage($('#lang'));
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.25, 6500);
scene.fog = new THREE.FogExp2(0xb9c6d2, 0.00085);

const composer = new EffectComposer(
  renderer,
  new THREE.WebGLRenderTarget(innerWidth, innerHeight, {
    type: THREE.HalfFloatType,
    samples: Q.samples,
    depthTexture: new THREE.DepthTexture(innerWidth, innerHeight, THREE.UnsignedIntType),
  }),
);
const fx = new FxPass(camera);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.5, 0.65, 14);
emissiveBloom(bloom);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(fx);
composer.addPass(bloom);
const out = new OutputPass(),
  grade = gradePass(out);
composer.addPass(out);
/** Lowest and highest fineness of the picture; between them the game finds what runs smoothly. */
const limits = () => {
  const top = Math.min(devicePixelRatio, Q.ratio);
  return {
    auto: [Q.minRatio, top],
    sharp: [Math.min(1, top), top],
    smooth: [Q.minRatio, Math.min(top, Q.minRatio * 1.2)],
  }[settings.get('picture')];
};
let ratio = limits()[1];
const shown = {};
/** fine: how many pixels a photo gets; nothing for the running game */
const resize = (fine) => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  // big windows get a coarser grid instead of more work
  const k = fine
    ? Math.max(shown.k, Math.sqrt(fine / (innerWidth * innerHeight)))
    : Math.min(ratio, Math.sqrt(Q.pixels / (innerWidth * innerHeight)));
  // each of these calls builds all picture buffers anew, so only the ones that are needed
  const size = `${innerWidth} ${innerHeight}`;
  if (k !== shown.k) {
    renderer.setPixelRatio(k);
    composer.setPixelRatio(k);
  }
  if (size !== shown.size) {
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
  }
  Object.assign(shown, { k, size });
  mirrorSize?.(innerWidth * k, innerHeight * k);
};
let mirrorSize = null; // set once there is a river
addEventListener('resize', () => resize());
resize();

await status('Reading the street map…');
/** Address of a data file; its hash keeps the map of one release away from the script of another, see src/offline. */
const data = (name) => `${import.meta.env.BASE_URL}data/${name}?v=${__DATA__[`data/${name}`]}`;
const map = await (await fetch(data('map.json'))).json();
const sign = mapSign(map);
await Promise.all([loadTerrain(data('terrain.bin')), loadPeople(data('people.bin'))]);
await status('Cutting sandstone…');
const T = makeTextures();
uniforms.uNoise.value = T.noise;

// surface lookup: 0 outside, 1 road, 2 cobbles, 3 pavement, 4 grass, 5 building, 6 yard, 7 water
const surf = (() => {
  const K = 2,
    T = 512, // drawn piece by piece: one picture of the whole map would be too large for a phone
    [x0, z0, x1, z1] = map.extent,
    w = (x1 - x0) * K,
    h = (z1 - z0) * K,
    c = Object.assign(document.createElement('canvas'), { width: T, height: T }),
    x = c.getContext('2d', { willReadFrequently: true }),
    // one entry per piece: its picture, or a single number where all of it is the same
    a = [],
    across = Math.ceil(w / T),
    shapes = [],
    fill = (rings, v) => {
      const b = [1e9, 1e9, -1e9, -1e9];
      for (let i = 0; i < rings[0].length; i += 2) {
        const [p, q] = [rings[0][i], rings[0][i + 1]];
        b[0] = Math.min(b[0], p);
        b[1] = Math.min(b[1], q);
        b[2] = Math.max(b[2], p);
        b[3] = Math.max(b[3], q);
      }
      shapes.push([b, rings, `rgb(${v * 30},0,0)`]);
    },
    all = (k, v) => map.ground[k].forEach((p) => fill(p, v));
  map.outline.forEach((p) => fill([p.flat()], 6));
  all('walk', 3);
  all('grass', 4);
  all('meadow', 4);
  map.water.forEach((p) => fill(p, 7));
  for (const d of Object.values(DECKS)) {
    fill([deckBox(d, UNDER).flat()], 5); // nobody walks or drives below a bridge
    fill([deckBox(d).flat()], 3);
  }
  fill([balconyEdge().flatMap((q) => deckFrame(DECKS.roman).to(...q))], 3);
  all('ped', 2);
  all('road', 1);
  fill([map.station.flat()], 5);
  map.buildings.forEach((b) => {
    if (!b.mn) fill([b.p.flat()], 5);
  });
  for (let v = 0; v < h; v += T)
    for (let u = 0; u < w; u += T) {
      const l = u / K + x0,
        t = v / K + z0,
        s = T / K;
      const here = shapes.filter(([b]) => !(b[0] > l + s || b[2] < l || b[1] > t + s || b[3] < t));
      if (!here.length) {
        a.push(0);
        continue;
      }
      x.setTransform(K, 0, 0, K, -l * K, -t * K);
      x.fillStyle = '#000';
      x.fillRect(l, t, s, s);
      for (const [, rings, col] of here) {
        x.fillStyle = col;
        x.beginPath();
        for (const r of rings) {
          for (let i = 0; i < r.length; i += 2) x[i ? 'lineTo' : 'moveTo'](r[i], r[i + 1]);
          x.closePath();
        }
        x.fill('evenodd');
      }
      const d = x.getImageData(0, 0, T, T).data,
        q = new Uint8Array(T * T);
      for (let i = 0; i < q.length; i++) q[i] = Math.round(d[i * 4] / 30);
      a.push(q.every((k) => k === q[0]) ? q[0] : q);
    }
  return (px, pz) => {
    const i = Math.floor((px - x0) * K),
      j = Math.floor((pz - z0) * K);
    if (i < 0 || j < 0 || i >= w || j >= h) return 0;
    const q = a[Math.floor(j / T) * across + Math.floor(i / T)];
    return typeof q === 'number' ? q : q[(j % T) * T + (i % T)];
  };
})();

await status('Laying cobblestones…');
const ground = buildGround(map, T);
scene.add(ground);
await status('Raising {n} buildings…', { n: map.buildings.length });
const city = buildCity(map, T);
scene.add(city.group);
const facades = buildFacades(scene, city.wins);
await status('Building the Porta Nigra…');
const porta = buildPorta(T),
  plaza = buildPlaza(scene, map, T, surf);
scene.add(porta.group);
await status('Carving the cathedral…');
const dom = buildDom(scene, T),
  market = buildMarket(scene, map),
  korn = buildKornmarkt(scene);
await status('Planting trees, parking cars…');
const plan = planCampus(map, surf);
map.trees.push(...plan.trees);
const tree = treeGeometry(5),
  cards = { geo: cardGeometry(), mat: cardMaterial(treePicture(renderer, tree, T.leaf)) },
  country = buildLandscape(scene, map, cards),
  bridges = buildBridges(scene, T, cards),
  west = buildWestbahnhof(scene, map, T),
  cranes = buildCranes(scene),
  station = buildStation(scene, map, T),
  props = buildProps(scene, map, T, surf, [...station.taxis, ...plan.cars], cards, country.river),
  details = buildDetails(scene, map, T, surf),
  parking = buildParking(scene, BAY, { lamp: [0, -1.6] }),
  daySpace = buildParking(scene, GOALS[0].bay, { like: parking }),
  taxiStop = buildStop(scene);
parking.move(BAY);
daySpace.root.visible = false;
daySpace.root.userData.moves = true;
daySpace.root.traverse((m) => (m.frustumCulled = false)); // it is lifted to the height of the ground wherever it goes
await status('Building the university…');
const campus = buildCampus(scene, map, T, surf, plan);
props.heads.push(...station.heads, [BAY.x, BAY.z - 1.6], ...campus.heads);
const bollards = buildBollards(scene, details.bollards);
const firstCol = new Colliders(
    [
      ...city.colliders,
      ...porta.colliders,
      ...plaza.colliders,
      ...market.colliders,
      ...korn.colliders,
      ...props.colliders,
      ...station.colliders,
      ...details.colliders,
      ...campus.colliders,
    ],
    [
      ...bollards.poles,
      ...props.poles,
      ...station.poles,
      ...details.poles,
      ...plaza.poles,
      ...market.poles,
      ...campus.poles,
    ],
  ),
  solid = (x, z, r) => {
    let h = false;
    firstCol.query(x, z, r, () => (h = true));
    return h;
  };
await status('Opening the cafés…');
const cafes = buildCafes(scene, map, surf, solid),
  decals = buildDecals(scene, map, surf, solid),
  border = buildBorder(scene, map, surf, solid);

// ------------------------------------------------------------------ sky, sun, time of day
const sky = new Sky();
sky.scale.setScalar(4000);
scene.add(sky);
const clouds = new Clouds(renderer),
  nightClouds = clouds.night();
clouds.dress(sky);
scene.add(nightClouds);
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(Q.shadow, Q.shadow);
const SR = Q.shadowR;
Object.assign(sun.shadow.camera, { left: -SR, right: SR, top: SR, bottom: -SR, near: 10, far: 700 });
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias = -0.00025;
sun.shadow.normalBias = 0.05;
sun.shadow.radius = 1.15;
scene.add(sun, sun.target);
const pmrem = new THREE.PMREMGenerator(renderer),
  envScene = new THREE.Scene(),
  envSky = new Sky();
envSky.scale.setScalar(1000);
envScene.add(envSky);
envScene.add(
  new THREE.Mesh(
    new THREE.CircleGeometry(900, 32).rotateX(-Math.PI / 2).translate(0, -4, 0),
    new THREE.MeshBasicMaterial({ color: 0x4a4844 }),
  ),
);
let env;
const envGround = envScene.children[1].material;
envGround.defines = { RIGID: '' };
const TIMES = [
  {
    name: 'Afternoon',
    el: 30,
    az: 192,
    ray: 1.25,
    mie: 0.005,
    sun: '#ffdcb0',
    si: 9,
    ei: 0.21,
    exp: 0.62,
    fog: '#c3c6c6',
    night: 0,
    g: 0.32,
    bloom: 0.22,
  },
  {
    name: 'Golden hour',
    el: 9,
    az: 262,
    ray: 2.2,
    mie: 0.006,
    sun: '#ffc48c',
    si: 5,
    ei: 1.25,
    exp: 0.7,
    fog: '#d3b597',
    night: 0.25,
    g: 0.2,
    bloom: 0.34,
  },
  {
    name: 'Night',
    el: -4,
    az: 280,
    ray: 0.6,
    mie: 0.002,
    sun: '#8fa8d8',
    si: 0.7,
    ei: 0.9,
    exp: 0.85,
    fog: '#0b0f18',
    night: 1,
    g: 0.01,
    bloom: 0.34,
  },
];
const hemi = new THREE.HemisphereLight(0x5b76b8, 0x3a2f26, 0),
  bounce = new THREE.HemisphereLight(0x000000, 0xd9b183, 0);
scene.add(hemi, bounce);
scene.background = new THREE.Color(0x070b16);
const stars = (() => {
  const a = [];
  for (let i = 0; i < 1400; i++) {
    const y = Math.random() * 0.95 + 0.05,
      t = Math.random() * 6.283,
      r = Math.sqrt(1 - y * y);
    a.push(r * Math.cos(t) * 1900, y * 1900, r * Math.sin(t) * 1900);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
  const p = new THREE.Points(
    g,
    new THREE.PointsMaterial({
      color: 0xaab8d8,
      size: 1.6,
      sizeAttenuation: false,
      fog: false,
      transparent: true,
      depthWrite: false,
      opacity: 0.7,
    }),
  );
  p.frustumCulled = false;
  p.renderOrder = -2;
  rigid(p);
  scene.add(p);
  return p;
})();
const sunDir = new THREE.Vector3();
let time = 0;
let W = WEATHERS.clear,
  rainAmt = 0,
  snowAmt = 0,
  flashT = 6,
  flash = 0;
const rain = new Rain(scene),
  snow = new Snow(scene),
  GREY = new THREE.Color(0x7f8a94),
  MIST = new THREE.Color(0xc3cad0),
  NIGHTFOG = new THREE.Color(0x15181e);
function setTime(i) {
  time = i;
  const t = TIMES[i],
    phi = THREE.MathUtils.degToRad(90 - t.el),
    th = THREE.MathUtils.degToRad(180 - t.az);
  sunDir.setFromSphericalCoords(1, phi, th);
  for (const s of [sky, envSky]) {
    const u = s.material.uniforms;
    u.sunPosition.value.copy(sunDir);
    u.rayleigh.value = t.ray;
    u.mieCoefficient.value = t.mie;
    u.mieDirectionalG.value = 0.8;
    if (u.cloudCoverage) {
      u.cloudCoverage.value = s === envSky ? Math.max(0.62, W.cov) : W.cov;
      u.cloudDensity.value = s === envSky ? Math.max(0.6, W.dens) : W.dens;
    }
  }
  envSky.material.uniforms.showSunDisc.value = 0;
  envGround.color.set(0x8a857a).multiplyScalar(t.g);
  env?.dispose();
  env = pmrem.fromScene(envScene, 0, 0.1, 2000);
  scene.environment = env.texture;
  // the less sun comes through, the more light comes from the whole sky; phones lack the light bounced off houses
  scene.environmentIntensity = t.ei + (i ? 0 : 0.42 * (1 - W.sun) + (LOW ? 0.12 : 0.02));
  uniforms.uLift.value = i ? 1 : 1 + 1.1 * W.sun;
  sky.visible = i !== 2;
  stars.visible = i === 2;
  hemi.intensity = i === 2 ? 0.8 : 0;
  bounce.intensity = [0.7, 0.6, 0.12][i] * W.sun;
  if (t.el < 5) sunDir.setFromSphericalCoords(1, 0.9, 1.2);
  sun.color.set(t.sun);
  uniforms.uSunXZ.value.set(
    sunDir.x / Math.hypot(sunDir.x, sunDir.z),
    sunDir.z / Math.hypot(sunDir.x, sunDir.z),
    i === 2 ? 0 : W.sun,
  ); // paving relief
  sun.intensity = t.si * (i === 2 ? Math.max(0.3, W.sun) : W.sun);
  renderer.toneMappingExposure = t.exp * (W.dark && i !== 2 ? W.dark : 1);
  scene.fog.color.set(t.fog);
  scene.fog.density = W.fog;
  scene.fog.color.lerp(i === 2 ? NIGHTFOG : W.solid ? MIST : GREY, W.grey);
  sky.visible = i !== 2 && !W.solid;
  nightClouds.visible = i === 2 && !W.solid;
  clouds.set(sunDir, W.cov, W.dens);
  stars.visible = i === 2 && W.cov < 0.6;
  if (W.solid) scene.background.copy(scene.fog.color);
  else scene.background.set(0x070b16);
  uniforms.uNight.value = t.night;
  for (const q of [props, station, details, dom, market, korn, west, campus, country, river.ship]) q.setNight(t.night);
  bloom.strength = t.bloom;
  for (const m of Object.values(SHELLS)) {
    m.userData.lights.uHead.value = +(t.night > 0.1);
    m.userData.lights.uTail.value = t.night > 0.1 ? 1 : 0;
  }
  setLights(t.night > 0.1);
  overLight();
}
// At night cars and people are drawn after the light of the street lamps on the ground, or it would shine through their
// wheels and feet. By day they stay in front, where they save drawing what is behind them.
let standing = [];
function overLight() {
  const n = uniforms.uNight.value > 0.02 ? 2 : 0;
  for (const o of standing) o.renderOrder = n;
}
// the colour of the light that falls into the river, and of the sky above it where nothing is mirrored
const WATER = [
  [2.5, new THREE.Color(0.3, 0.42, 0.62)],
  [1.15, new THREE.Color(0.34, 0.36, 0.42)],
  [0.05, new THREE.Color(0.006, 0.009, 0.017)],
];
// floodlights on the gate, headlights, moving street-lamp pool lights
const player = playerCar();
scene.add(player.root);
const ghost = ghostCar(player);
fx.setCar(player.root);
const flood = [
  [-6, -26, -2, -8],
  [12, -24, 11, -8],
  [-10, 24, -8, 10],
  [10, 24, 10, 10],
  ...(LOW
    ? []
    : [
        [-19, -22, -11, -5],
        [20, -20, 14, -3],
      ]),
].map(([u, v, tu, tv]) => {
  const l = new THREE.SpotLight(0xffb870, 900, 60, 0.75, 0.8, 1.7),
    p = toWorld(u, v),
    q = toWorld(tu, tv);
  l.position.set(p[0], 4.6 + height(...p), p[1]);
  l.target.position.set(q[0], 13, q[1]);
  scene.add(l, l.target);
  return l;
});
const lampRig = new THREE.Group();
scene.add(lampRig);
const beam = [-0.62, 0.62].map((z) => {
  const l = new THREE.SpotLight(0xfff0d8, 260, 75, 0.5, 0.65, 1.6);
  l.position.set(2.1, 0.66, z);
  l.target.position.set(16, -0.6, z * 1.8);
  lampRig.add(l, l.target);
  return l;
});
const near = Array.from({ length: Q.lights }, () => {
  const l = new THREE.PointLight(0xffb878, 60, 26, 1.8);
  l.position.y = 6.3;
  scene.add(l);
  return l;
});
const river = new River(renderer, scene, map, country, T.noise);
mirrorSize = (w, h) => river.resize(w, h);
mirrorSize(innerWidth * shown.k, innerHeight * shown.k);
let lightsOn = false;
const setLights = (on) => {
  lightsOn = on;
  beam.forEach((b) => (b.intensity = on ? 260 : 0));
  player.lights.uHead.value = +on;
  player.taxi.glow(on ? 1.1 : 0);
};
const blob = new THREE.Mesh(
  new THREE.PlaneGeometry(5.6, 2.9).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({
    map: (() => {
      const c = Object.assign(document.createElement('canvas'), { width: 128, height: 64 }),
        x = c.getContext('2d');
      x.filter = 'blur(7px)';
      x.fillStyle = 'rgba(0,0,0,.8)';
      x.fillRect(16, 14, 96, 36);
      return new THREE.CanvasTexture(c);
    })(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -6,
    polygonOffsetUnits: -12,
  }),
);
scene.add(blob);

// ------------------------------------------------------------------ game state
const colliders = new Colliders(
  [
    ...city.colliders,
    ...porta.colliders,
    ...plaza.colliders,
    ...market.colliders,
    ...korn.colliders,
    ...props.colliders,
    ...station.colliders,
    ...details.colliders,
    ...campus.colliders,
    ...bridges.colliders,
    ...west.colliders,
    ...border.colliders,
  ],
  [
    ...props.poles,
    ...station.poles,
    ...details.poles,
    ...plaza.poles,
    ...market.poles,
    ...cafes.poles,
    ...decals.poles,
    ...bollards.poles,
    ...west.poles,
    ...cranes.poles,
    [BAY.x + parking.post, BAY.z, 0.06],
    ...campus.poles,
  ],
);
const people = new People(scene, surf, colliders);
const updateGuests = seat(
  people,
  cafes.seats.filter(([x, z]) => !border.closed(x, z)),
);
people.eye = camera.position;
people.closed = border.closed;
people.dir = new THREE.Vector3(1, 0, 0);
const particles = new Particles(scene),
  pigeons = new Pigeons(scene, [
    [FOUNTAIN[0] + 7, FOUNTAIN[1] - 3],
    [-90, 398],
    toWorld(-14, 30),
    [FOUNTAIN[0] - 2, FOUNTAIN[1] - 9],
  ]);
for (const [f, at] of [
  [market, FOUNTAIN],
  [korn, FOUNTAIN_G],
])
  f.root.traverse((m) => {
    if (m.material?.isShaderMaterial) m.position.y += height(...at);
  });
const tuning = loadTuning(),
  telemetry = new Telemetry(),
  panel = new Panel(tuning, telemetry);
const car = new Car(player.spec, surf, colliders, map.bounds, tuning),
  SPAWN = [...toWorld(2.65, 34), THETA - Math.PI / 2]; // in line with one of the two gateways
car.slope = slope;
props.updateSignals(0);
const traffic = new Traffic(scene, map, props.signalState, Q.traffic, surf, (x, z) => {
    let wall = false;
    colliders.query(x, z, 0.5, () => (wall = true));
    return wall;
  }),
  hud = new Hud(map),
  sound = new Sound(LOW),
  assist = new Assist(
    car,
    colliders,
    map.bounds,
    traffic.edges.map((e) => [...e.a, ...e.b]),
  );
const wallAt = (x, z, r) => {
  let wall = false;
  colliders.query(x, z, r, () => (wall = true));
  return wall;
};
/** The streets already driven, and the big map that shows them. */
const driven = new Driven(
  cutStreets(map, (x, z) => wallAt(x, z, 0.5)),
  ...(PERF ? [null] : []),
);
/** How far it is to the goal along the streets, from everywhere. */
const _r0 = performance.now(),
  narrow = (x, z) => wallAt(x, z, 0.8),
  routes = new Routes(openWays(map, narrow)).bridge(15, narrow);
let toGoal = routes.to(BAY.x, BAY.z);
console.info(`routes: ${(performance.now() - _r0).toFixed(0)}ms`);
const hints = new Hints();
/** Whether the parking sign may be seen on the maps: close to it, or because the player asked for the way. */
const signOnMap = () => {
  if (shift) return taxi.stop && [taxi.stop.x, taxi.stop.z, true];
  const { x, z } = arrival.bay;
  return hints.shown || (day ? Math.hypot(car.x - x, car.z - z) < 250 : bayOnMap(car.x, car.z)) ? [x, z] : null;
};
const cityMap = new CityMap($('#map'), {
  map,
  base: hud.base,
  K: hud.K,
  shapes: hud.shapes,
  driven,
  blocks: border.blocks,
  state: () => ({ car, found: sights.found, marker: hud.marker, sign: signOnMap() }),
  mark: (at) => (hud.marker = at),
});
const respawn = () => {
  // nearest clear bit of street, facing along it
  let best = [1e9];
  for (const e of traffic.edges) {
    const x = (e.a[0] + e.b[0]) / 2,
      z = (e.a[1] + e.b[1]) / 2,
      d = Math.hypot(x - car.x, z - car.z);
    if (d < best[0] && !traffic.cars.some((c) => Math.hypot(c.x - x, c.z - z) < 7))
      best = [d, x, z, Math.atan2(e.d[1], e.d[0])];
  }
  go(best.slice(1));
};
const go = (at) => {
  car.reset(...at);
  assist.reset();
  people.reset();
  snap = true;
};
/** Begins a drive at a place, with the road ahead free of traffic. */
const goTo = (at) => {
  go(at);
  traffic.clear(car);
};
let snap = true;
car.reset(...SPAWN);
car.telemetry = telemetry;
telemetry.onEvent = (e) => {
  console.info(
    '[telemetry]',
    JSON.stringify(e, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)),
  );
  if (e.type === 'spinout' && e.cause === 'handling') hud.toast(t('Spinout'));
};
let weather = 'clear',
  picked = false;
const setWeather = (k, settled) => {
  weather = k;
  W = WEATHERS[k];
  if (settled) {
    uniforms.uWet.value = W.rain ? 0.8 : 0;
    uniforms.uSnow.value = W.snow;
  }
  setTime(time);
};
/** The sky and the weather from the settings: fixed ones, or those over Trier right now. */
let overTrier = 'clear';
const chosenSky = () => {
  const k = SKIES.indexOf(settings.get('sky'));
  setTime(PERF ? 0 : k < 0 ? skyNow() : k);
};
const chosenWeather = () => {
  const k = settings.get('weather');
  picked = k !== 'trier';
  setWeather(picked ? k : overTrier, true);
  rainAmt = W.rain;
  snowAmt = W.snow;
};
chosenSky();
chosenWeather();
trierNow().then((n) => {
  if (!n) {
    if (!navigator.onLine) say($('#now'), () => t('No connection: the weather in Trier is not available'));
    return;
  }
  overTrier = n.key;
  if (!picked) setWeather(n.key, true);
  say($('#now'), () => {
    const name = t(WEATHERS[n.key].name);
    return t('Trier right now: {weather}, {temp} °C', {
      weather: within(name),
      temp: num(n.temp),
    });
  });
});

// ---- skid marks (ring buffer of quads)
const SK = 1400,
  sg = new THREE.BufferGeometry();
sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SK * 18), 3).setUsage(THREE.DynamicDrawUsage));
const skid = new THREE.Mesh(
  sg,
  new THREE.MeshBasicMaterial({
    color: 0x080808,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -6,
  }),
);
skid.frustumCulled = false;
scene.add(skid);
let sk = 0;
const lastW = [null, null];
function skids() {
  const [c, s] = car.fwd;
  [1, -1].forEach((o, i) => {
    const x = car.x - c * car.b - s * o * 0.77,
      z = car.z - s * car.b + c * o * 0.77,
      y = car.h[2 + i] + 0.016,
      L = lastW[i];
    // water leaves a thin trace at most, snow none
    if (uniforms.uSnow.value > 0.4 || car.slip < 0.35 + 0.3 * uniforms.uWet.value) {
      lastW[i] = null;
      return;
    }
    if (!L) {
      lastW[i] = [x, z, y];
      return;
    }
    const d = Math.hypot(x - L[0], z - L[1]);
    if (d < 0.25) return;
    lastW[i] = [x, z, y];
    if (d > 3) return;
    const wide = 0.095 - 0.045 * uniforms.uWet.value,
      nx = (-(z - L[1]) / d) * wide,
      nz = ((x - L[0]) / d) * wide,
      A = [L[0] + nx, L[2], L[1] + nz],
      B = [L[0] - nx, L[2], L[1] - nz],
      C = [x + nx, y, z + nz],
      D = [x - nx, y, z - nz];
    sg.attributes.position.array.set([...A, ...B, ...C, ...B, ...D, ...C], sk * 18);
    sk = (sk + 1) % SK;
    sg.attributes.position.needsUpdate = true;
  });
}

// ------------------------------------------------------------------ input
const keys = new Set();
let camMode = settings.get('camera'),
  ended = 0, // seconds since the car was parked at the end of the drive
  playing = false,
  paused = false,
  orbit = [0, 0],
  idle = 9;
const CAMS = ['Chase camera', 'Far camera', 'Bonnet camera', 'Bumper camera'];
const linked = challenge(location.search), // a friend's time to beat, from the link
  linkedDay = dayLink(location.search), // or the drive of a day, with a time to beat
  daily = new Daily(...(PERF ? [null] : []));
/** Points for sliding in this drive. */
const drift = new DriftScore(...(PERF ? [null] : []));
let fair = true; // the handling is as it came
/** The best drive from this start, and the one that is being written down. */
const ghosts = new Ghosts(sign, ...(PERF ? [null] : [])),
  recorder = new Recorder();
let rival = null,
  gap = null, // seconds behind it
  greeting = 0;
/** A taxi shift, while there is one. */
const taxi = new Taxi(...(PERF ? [null] : []));
let shift = false;
let day = null; // the drive of the day, while it is being driven: { day, from, goal, counts }
let beat = linked, // the one that counts for this drive
  waiting = false; // a saved drive goes on with the first touch of the controls
/** An unfinished drive, kept for the next visit. */
const savedDrive = new SavedDrive(...(PERF ? [null] : []));
let kept = 0,
  quiet = 0;
const keepDrive = () => {
  if (!playing || ended || arrival.done || (shift && taxi.state === 'done')) return;
  kept = sim;
  const run = shift ? taxi : arrival;
  savedDrive.save({
    begun: begun[1],
    from: arrival.from,
    time: run.time,
    dist: run.dist,
    top: run.top,
    x: car.x,
    z: car.z,
    psi: car.psi,
    sky: SKIES[time],
    weather,
    street: hud.shown,
    beat,
    shown: hints.shown,
    day: day?.day ?? null,
    taxi: shift ? taxi.pack() : null,
  });
};
const arrival = new Arrival(),
  finale = new Finale({
    drive: () => {
      if (shift) {
        setMode(null);
        arrival.start(null, BAY);
      }
      ended = 0;
      snap = true;
      $('#hud').classList.add('on');
    },
    menu: () => toMenu(),
    again: () => restart(),
  });
/** The car stands in its parking space: the end of the game. */
const finish = () => {
  ended = 0.001;
  savedDrive.forget();
  hints.stop();
  keys.clear();
  touch.release();
  if (!panel.el.hidden) panel.toggle();
  $('#hud').classList.remove('on');
  $('#toast').classList.remove('on');
  $('#card').classList.remove('on');
  sound.cheer();
  const timed = arrival.from;
  const points = drift.sum;
  if (shift) finale.openShift(taxi.bill(), points);
  else if (day)
    finale.open(
      arrival,
      timed && daily.finish(day.day, arrival.time, day.counts),
      beat,
      {
        ...day,
        date: dateText(day.day),
        streak: timed && day.counts ? daily.inRow() : 0,
        next: untilTomorrow(),
        url: (where) => dayUrl(GAME, day.day, timed ? arrival.time : 0, where),
      },
      points,
    );
  else {
    const result = timed && record(timed, arrival.time);
    if (result?.isNew) ghosts.save(timed, recorder.text(sign));
    finale.open(arrival, result, beat, null, points);
  }
  recorder.stop();
  count('finish');
};
const dateText = (iso) =>
  new Intl.DateTimeFormat(current(), { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(iso));
const TASK = "Find the developer's home and park there";
/** The normal drive, or that of a day: where it ends, and under which sky. iso: the date, or null */
const setDay = (iso) => {
  if (iso) {
    day = { ...driveOf(iso), counts: iso === today() };
    daySpace.move(day.goal.bay, surf(day.goal.bay.x, day.goal.bay.z) !== 1);
    // the same for everyone, until the player wants it otherwise
    setTime(0);
    setWeather('clear', true);
    rainAmt = snowAmt = uniforms.uWet.value = uniforms.uSnow.value = 0;
    picked = true;
  } else if (day) {
    day = null;
    chosenSky();
    chosenWeather();
  }
  daySpace.root.visible = !!day;
  const { x, z } = day?.goal.bay ?? BAY;
  toGoal = routes.to(x, z);
};
/** mode: null for the normal drive, 'taxi', or the date of a drive of the day */
const setMode = (mode) => {
  shift = mode === 'taxi';
  player.taxi.visible = shift;
  setDay(shift ? null : mode);
};
/** Somebody has been put back on the road; a guest does not like that. */
const rescue = () => {
  respawn();
  if (shift) taxi.fell();
};
let lawful = null; // the streets for those who respect the signs, for the fare
const newShift = () => {
  lawful ??= new Routes(openWays(map, narrow), true).bridge(15, narrow);
  const far = new Map(); // one search for each place
  taxi.start(
    planShift((a, b) => {
      if (!far.has(b)) far.set(b, lawful.to(b.x, b.z));
      return lawful.distance(far.get(b), a.x, a.z) ?? Infinity;
    }),
  );
};
/** What happens during a ride: 'picked', 'paid', 'near' or 'finished'. */
const ride = (event) => {
  const values = { n: taxi.n + 1, all: RIDES };
  if (event === 'finished') return finish();
  if (event === 'near') return hud.toast(t('Stop here'), 1400);
  sound.door();
  if (event === 'picked')
    showNote(
      t('Ride {n} of {all} · fare {fare}', { ...values, fare: money(taxi.fare) }),
      GOALS.find((g) => g.id === taxi.ride.guest.id).name,
      t(taxi.ride.guest.wish),
      7000,
    );
  else {
    const { fare, tip } = taxi.paid,
      more = taxi.n < RIDES - 1 ? ` ${t('The next guest is waiting nearby.')}` : '';
    showNote(
      t('Ride {n} of {all}', values),
      money(fare + tip),
      t('Fare {fare}, tip {tip}.', { fare: money(fare), tip: money(tip) }) + more,
      6000,
    );
  }
};
/** "To the theatre": where the guest wants to go. */
const taxiTo = () => {
  const text = t(to(GOALS.find((g) => g.id === taxi.ride.guest.id)));
  return text[0].toUpperCase() + text.slice(1);
};
/** at: where the drive begins, from: the name of that place in STARTS, mode: see setMode() */
let begun = [SPAWN, 'porta'];
const STARTING = { porta: SPAWN, station: STATION_SPAWN, uni: UNI_SPAWN, dom: DOM_SPAWN };
const start = (at = SPAWN, from = 'porta', mode = null) => {
  if (playing) return;
  savedDrive.forget();
  begun = [at, from, mode];
  const asked = linkedDay?.day === mode ? linkedDay?.beat : null;
  beat = !mode ? linked : asked ? { time: asked, from } : null;
  setMode(mode);
  if (shift) newShift();
  goTo(at);
  arrival.start(from, day?.goal.bay ?? BAY);
  hints.start();
  const alone = shift || !!day;
  drift.start();
  rival = alone || PERF ? null : ghosts.load(from);
  gap = null;
  if (alone) recorder.stop();
  else recorder.start();
  clearTimeout(greeting);
  if (rival && settings.get('ghost'))
    greeting = setTimeout(
      () => playing && rival && !photo.on && hud.toast(t('Your best drive is on the road too'), 3600),
      6000,
    );
  count('start');
  once(shift ? 'start-taxi' : day ? 'start-day' : `start-${from}`);
  progress.begin();
  if (!shift) setTimeout(() => playing && !photo.on && hud.toast(t(day ? find(day.goal) : TASK), 4200), 1200);
  play();
};
/** Goes on with the saved drive: same place, time, sky and weather. */
const goOn = () => {
  const d = savedDrive.load();
  if (playing || !d) return;
  begun = [STARTING[d.begun], d.begun, d.taxi ? 'taxi' : d.day];
  beat = d.beat;
  setMode(begun[2]);
  if (shift) taxi.resume(d.taxi, d);
  goTo([d.x, d.z, d.psi]);
  // a new version of the town may have a house there
  if (![1, 2].includes(surf(d.x, d.z)) || !car.area.has(d.x, d.z, 10) || wallAt(d.x, d.z, 1.5)) {
    respawn();
    traffic.clear(car);
  }
  arrival.resume(d, day?.goal.bay ?? BAY);
  // the first part of this drive is not written down
  recorder.stop();
  rival = gap = null;
  drift.start();
  hints.start(d.time);
  if (d.shown) hints.reveal();
  setTime(SKIES.indexOf(d.sky));
  setWeather(d.weather, true);
  rainAmt = W.rain;
  snowAmt = W.snow;
  picked = true;
  waiting = true;
  once('continue');
  play();
};
const play = () => {
  waiting &&= !!(shift ? taxi : arrival).time;
  kept = sim;
  quiet = sim + 4; // the first message is about the goal
  playing = true;
  sights.jumped();
  $('#menu').classList.add('off');
  $('#hud').classList.add('on');
  sound.start();
  snap = true;
  if (LOW) immersive();
};
/** Goes on after a pause. The browser's own close event would come too late for the next picture. */
const resume = () => {
  paused = false;
  $('#pause').close();
  if (playing) sound.ctx?.resume();
};
/** The same drive once more, with a new time. */
const restart = () => {
  once('again');
  closePhoto();
  playing = false;
  ended = 0;
  resume();
  keys.clear();
  start(...begun);
};
// ---- the sights: a stamp and a fact for each
const sights = new Sights(),
  progress = new Progress();
let cardGone = 0;
/** A card with a small line, a strong one and a sentence; picture: HTML, if there is one. */
const showNote = (small, strong, text, ms, picture = '') => {
  const el = $('#card');
  el.querySelector('i').innerHTML = picture;
  el.querySelector('small').textContent = small;
  el.querySelector('b').textContent = strong;
  el.querySelector('p').textContent = text;
  el.classList.add('on');
  clearTimeout(cardGone);
  cardGone = setTimeout(() => el.classList.remove('on'), ms);
};
/** The stamp just collected, with its fact, for as long as it takes to read. */
const showCard = (s) => {
  const count = sights.all
    ? t('All sights found!')
    : t('Sight {n} of {all}', { n: sights.found.size, all: SIGHTS.length });
  // the card belongs to the guest during a taxi ride
  if (shift) hud.toast(`${s.name} · ${count}`, 2600);
  else showNote(count, s.name, t(s.fact), 11000, stamp(s));
};
/** Every sight in the window with the stamps; the fact only once it has been visited. */
const showStamps = () => {
  say($('#sights-count'), () =>
    t('{n} of {all} found. Drive to a sight to get its stamp.', { n: sights.found.size, all: SIGHTS.length }),
  );
  $('#sights ul').replaceChildren(
    ...SIGHTS.map((s) => {
      const li = document.createElement('li'),
        has = sights.found.has(s.id);
      li.innerHTML = `${stamp(s, has)}<div><b></b><p></p></div>`;
      li.querySelector('b').textContent = s.name;
      li.querySelector('p').textContent = t(has ? s.fact : 'Not visited yet');
      return li;
    }),
  );
};

// ---- photo mode
const photo = new Photo(renderer.domElement, height, (x, y, z) => {
  if (Math.hypot(x, z) < 30) {
    // the gate can be driven through, so its walls count and not its outline
    let wall = false;
    if (y < 30) colliders.query(x, z, 0.35, () => (wall = true));
    return wall;
  }
  if (surf(x, z) !== 5) return false;
  const b = map.buildings.find((q) => !q.mn && inside(q.p, x, z));
  return y < height(x, z) + (b ? (b.top ?? 24) + 4 : inside(map.station, x, z) ? 14 : 0);
});
let wanted = false; // a picture is to be saved
const openPhoto = () => {
  if (paused || ended || photo.on) return;
  if (!panel.el.hidden) panel.toggle();
  photo.open(car, camera);
  keys.clear();
  touch.release();
  sound.ctx?.suspend();
  for (const q of ['#hud', '#toast', '#card']) $(q).classList.remove('on');
  $('#photo').hidden = false;
  say($('#photo span'), () =>
    touch.on
      ? t('Drag to turn, pinch to zoom, move with two fingers')
      : t('Drag to turn, scroll to zoom, W A S D to move, Q and E for the height'),
  );
};
const closePhoto = () => {
  if (!photo.on) return;
  photo.close();
  wanted = false;
  keys.clear();
  $('#photo').hidden = true;
  $('#hud').classList.add('on');
  snap = true;
  if (playing) sound.ctx?.resume();
};
/** Draws the picture once more, finer than the running game does, and saves it. Phones show their own share menu. */
const takePhoto = () => {
  wanted = false;
  if (!LOW) {
    resize(3.7e6);
    fx.cut();
    composer.render();
  }
  renderer.domElement.toBlob(
    async (b) => {
      if (!b) return;
      const file = new File([b], 'porta-nigra-drive-photo.jpg', { type: 'image/jpeg' });
      if (touch.on && navigator.canShare?.({ files: [file] }))
        try {
          return await navigator.share({ files: [file] });
        } catch (e) {
          if (e.name === 'AbortError') return; // closed without sharing
        }
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      hud.toast(t('Picture saved'));
    },
    'image/jpeg',
    0.93,
  );
  if (!LOW) {
    resize();
    fx.cut();
    composer.render(); // the new, empty picture buffer must not be seen
  }
};
$('#ph-take').onclick = (e) => {
  wanted = true;
  e.currentTarget.blur(); // the keyboard goes on moving the camera
};
$('#ph-close').onclick = closePhoto;
/** The game stands still behind the pause screen until that is closed. */
const hold = () => {
  paused = true;
  keys.clear();
  touch.release();
  sound.ctx?.suspend();
  $('#toast').classList.remove('on');
  driven.save();
  keepDrive();
};
const pause = () => {
  if (paused || ended) return;
  hold();
  $('#p-note').textContent = drift.sum
    ? `${t('Drift points: {n}', { n: num(drift.sum) })} · ${t('Best drift: {n}', { n: num(drift.best || drift.top) })}`
    : '';
  $('#p-show').hidden = !hints.offer || hints.shown;
  $('#pause').showModal();
};
/** The big map: over the pause screen, or straight from the drive, which then waits. */
const openMap = () => {
  if (!playing || ended || photo.on || $('#map').open) return;
  if (!paused) hold();
  cityMap.show();
};
const closeMap = () => {
  $('#map').close();
  if (!$('#pause').open) resume();
};
$('#map').oncancel = (e) => {
  e.preventDefault();
  closeMap();
};
$('#map').onclose = () => paused && !$('#map').open && !$('#pause').open && resume();
$('#map [data-close]').onclick = closeMap;
$('#mini').onclick = openMap;
$('#pause').oncancel = (e) => {
  e.preventDefault(); // Escape goes on driving, like P
  resume();
};
// pressed twice in a row, a browser may close the window without asking
$('#pause').onclose = () => paused && !$('#pause').open && resume();
$('#p-resume').onclick = resume;
$('#p-restart').onclick = () => restart();
$('#p-menu').onclick = () => toMenu();
/** Back to the start screen, with the car where a new drive begins; the unfinished one is offered there. */
const toMenu = () => {
  keepDrive();
  closePhoto();
  $('#card').classList.remove('on');
  setMode(null);
  playing = false;
  lookForNew();
  resume();
  ended = 0;
  if (finale.on) finale.close();
  keys.clear();
  touch.release();
  go(SPAWN);
  if (!panel.el.hidden) panel.toggle();
  document.activeElement?.blur(); // or Enter would press the button of the last start again
  offerDrive();
  offerDay();
  $('#menu').classList.remove('off');
  $('#hud').classList.remove('on');
  sound.ctx?.suspend();
};
$('#t-close').onclick = () => panel.toggle();
/** One more button on the start screen while there is an unfinished drive. */
const offerDrive = () => {
  const d = savedDrive.load(),
    b = $('#go-on');
  b.hidden = !d;
  if (!d) return;
  say(b.querySelector('span'), () =>
    d.taxi
      ? t('Continue your taxi shift · {n} of {all}', { n: d.taxi.n + 1, all: RIDES })
      : d.from
        ? t('Continue · {time}', { time: clock(d.time) })
        : t('Continue your free drive'),
  );
  say(b.querySelector('small'), () => (d.street ? t('Last seen: {street}', { street: d.street }) : ''));
};
$('#go-on').onclick = goOn;
/** The button for the drive of the day, or of the day in the link. */
const dayOffered = () => linkedDay?.day ?? today();
const offerDay = () =>
  say($('#start-day small'), () => {
    const { day, from, goal } = driveOf(dayOffered());
    return t('{date}: {from} {to}', { date: dateText(day), from: t(fromText[from]), to: t(to(goal)) });
  });
$('#start-day').classList.toggle('asked', !!linkedDay);
$('.go').classList.toggle('day', !!linkedDay);
$('#start-day').onclick = () => {
  const d = driveOf(dayOffered());
  start(STARTING[d.from], d.from, d.day);
};
$('#p-show').onclick = () => {
  once('hint-way');
  arrival.free();
  recorder.stop();
  rival = gap = null;
  hints.reveal();
  resume();
};
// links from the time when the cathedral was a starting place: the first button begins there, so that the times compare
const old = linked?.from === 'dom';
if (old) $('#start').textContent = 'Start at the Cathedral';
$('#start').onclick = () => (old ? start(DOM_SPAWN, 'dom') : start());
$('#start-hbf').onclick = () => start(STATION_SPAWN, 'station');
$('#start-taxi').onclick = () => start(STATION_SPAWN, 'station', 'taxi');
$('#start-uni').onclick = () => start(UNI_SPAWN, 'uni');
/** Where the camera stands round the car while the window "Your car" is open; null: it is closed. */
let garage = null;
const openGarage = bindGarage($('#garage'), settings, (open) => {
  document.body.classList.toggle('garage', open);
  garage = open ? { ...openSide(), t: 0, aside: $('#garage').getBoundingClientRect().right } : null;
  snap = true;
});
for (const b of document.querySelectorAll('[data-open]'))
  b.onclick = () => {
    if (b.dataset.open === '#map') return openMap();
    if (b.dataset.open === '#sights') showStamps();
    if (b.dataset.open === '#garage') return openGarage();
    $(b.dataset.open).showModal();
  };
if (linked) {
  say($('#beat'), () =>
    t('A friend found it in {time}, starting from {place}. Can you beat that?', {
      time: clock(linked.time),
      place: t(STARTS[linked.from]),
    }),
  );
  $('#beat').hidden = false;
} else if (linkedDay?.beat) {
  say($('#beat'), () =>
    t('A friend needed {time} for the drive of {date}. Can you beat that?', {
      time: clock(linkedDay.beat),
      date: dateText(linkedDay.day),
    }),
  );
  $('#beat').hidden = false;
}
$('#credits dl').innerHTML = THANKS.map(
  ([role, url, name]) =>
    `<div><dt>${role}</dt><dd><a href="${url}" target="_blank" rel="noopener">${name}</a></dd></div>`,
).join('');
translate(); // what the panel, the end screen and the credits have added
addEventListener('keydown', (e) => {
  if ($('dialog[open]')) {
    if (e.code === 'Escape' && e.repeat) e.preventDefault(); // one press, one step
    if (e.code === 'KeyK' && !e.repeat && $('#map').open) closeMap();
    if (e.code === 'KeyP' && !e.repeat && document.querySelectorAll('dialog[open]').length === 1 && $('#pause').open)
      resume();
    return;
  }
  if (e.target.type === 'range' && e.code !== 'KeyG' && e.code !== 'Escape') return; // let the sliders have their arrow keys
  if (!playing && e.target.closest?.('button, a, summary')) return; // the chosen button does its own thing
  if (finale.on) {
    if (e.code === 'Escape') toMenu();
    return; // the buttons have the keyboard now
  }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Escape'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (!playing) {
    if (e.code === 'Enter' || e.code === 'Space') firstButton().click();
    return;
  }
  if (photo.on) {
    keys.add(e.code);
    if (e.code === 'KeyF') wanted = true;
    else if (e.code === 'Escape') closePhoto();
    else if (['KeyT', 'KeyN', 'KeyL'].includes(e.code)) actions[e.code](); // the light may still be chosen
    return;
  }
  keys.add(e.code);
  actions[e.code]?.();
});
/** What each setting does, at once and behind the open window. */
const APPLY = {
  volume: () => sound.volume(settings.get('muted') ? 0 : settings.get('volume')),
  muted: () => APPLY.volume(),
  camera: (v) => {
    camMode = v;
    snap = true;
  },
  blur: (v) => (fx.blur = +v),
  size: (v) => document.body.classList.toggle('large', v === 'large'),
  picture: () => {
    best = ratio = limits()[1];
    settled = false;
    tried = slow = retry = 0;
    resize();
  },
  paint: (v) => player.setColor(paintOf(v)),
  plate: (v) => {
    player.setPlate(v);
    parking.reserve(v);
  },
  sky: chosenSky,
  weather: chosenWeather,
  controls: (v) => touch.mode(v === 'easy'),
};
const actions = {
  settings: () => {
    pause();
    $('#settings').showModal();
  },
  controls: () => settings.set('controls', touch.easy ? 'manual' : 'easy'),
  KeyC: () => {
    settings.set('camera', (camMode + 1) % 4);
    hud.toast(t(CAMS[camMode]));
  },
  KeyT: () => {
    setTime((time + 1) % 3);
    hud.toast(t(TIMES[time].name));
  },
  KeyL: () => {
    setLights(!lightsOn);
    hud.toast(t(lightsOn ? 'Headlights on' : 'Headlights off'));
  },
  KeyR: rescue,
  KeyG: () => panel.toggle(),
  KeyN: () => {
    const k = Object.keys(WEATHERS);
    setWeather(k[(k.indexOf(weather) + 1) % k.length]);
    picked = true;
    hud.toast(t(W.name));
  },
  KeyB: () => {
    const on = !fx.blur;
    settings.set('blur', on);
    fx.blur = +on; // also where a slow phone had switched it off by itself
    hud.toast(t(fx.blur ? 'Motion blur on' : 'Motion blur off'));
  },
  KeyJ: () => {
    if (shift) return hud.toast(t('Not during a taxi shift'));
    const L = [
        ['Porta Nigra', SPAWN],
        ['Hauptmarkt', MARKET_SPAWN],
        ['Trierer Dom', DOM_SPAWN],
        ['Hauptbahnhof', STATION_SPAWN],
        ['Georgsbrunnen', KORN_SPAWN],
        ['Karl-Marx-Haus', MARX_SPAWN],
        ['Zollkran', CRANE_SPAWN],
        ['Römerbrücke', BRIDGE_SPAWN],
        ['Westbahnhof', WEST_SPAWN],
        ['Universität Trier', UNI_SPAWN],
      ],
      d = L.map((l) => Math.hypot(car.x - l[1][0], car.z - l[1][1])),
      n = L[(d.indexOf(Math.min(...d)) + 1) % L.length];
    once('jump');
    goTo(n[1]);
    sights.jumped();
    const timed = arrival.from && !arrival.done;
    arrival.free();
    recorder.stop();
    rival = gap = null;
    hints.moved();
    hud.toast(timed ? t('{place} · free drive, no time', { place: n[0] }) : n[0], timed ? 2600 : undefined);
  },
  KeyM: () => {
    const silent = settings.get('muted') || !settings.get('volume');
    if (silent && !settings.get('volume')) settings.set('volume', 1);
    settings.set('muted', !silent);
    hud.toast(t(silent ? 'Sound on' : 'Muted'));
  },
  KeyK: openMap,
  KeyP: () => pause(),
  KeyF: () => openPhoto(),
  Escape: () => (panel.el.hidden ? pause() : panel.toggle()),
};
const touch = new Touch(actions, LOW);
settings.listen((k, v) => APPLY[k]?.(v));
for (const k of ['volume', 'blur', 'size', 'controls', 'paint', 'plate']) APPLY[k](settings.get(k));
bindSettings($('#settings'), settings, { grip: () => gripOn(settings, LOW) });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    driven.save();
    keepDrive();
    touch.release();
    sound.ctx?.suspend();
  } else if (playing && !paused && !photo.on) sound.ctx?.resume();
});
addEventListener('pagehide', () => {
  driven.save();
  keepDrive();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => {
  keys.clear();
  touch.release();
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (e.buttons && !photo.on) {
    orbit[0] += e.movementX * 0.005;
    orbit[1] = clamp(orbit[1] + e.movementY * 0.003, -0.15, 0.9);
    idle = 0;
  }
});
// ---- gamepad: read once per picture, in the menus too
const pads = new Gamepads(),
  repeat = new Repeat();
let pad = null, // what it says now
  greet = false, // a new one has not been welcomed yet
  buzz = 0;
addEventListener('gamepadconnected', (e) => {
  if (e.gamepad.mapping !== 'standard') return;
  greet = true;
  document.body.classList.add('pad');
});
addEventListener('gamepaddisconnected', (e) => {
  const used = pads.gone(e.gamepad.index);
  if (![...navigator.getGamepads()].some((p) => p?.connected && p.mapping === 'standard'))
    document.body.classList.remove('pad');
  if (!used || !playing || paused || ended || photo.on) return;
  pause();
  $('#p-note').textContent = t('Controller disconnected, paused');
});
/** The window, end screen or start screen that the gamepad moves in; null while driving. */
const padRoot = () => {
  const open = [...document.querySelectorAll('dialog[open]')];
  if (open.length) return document.activeElement?.closest?.('dialog[open]') ?? open.at(-1);
  return finale.on ? finale.el : playing ? null : $('#menu');
};
function padFrame(dt) {
  pad = pads.read(navigator.getGamepads?.());
  if (greet && playing && sim > quiet && !paused && !ended && !$('#toast').classList.contains('on')) {
    greet = false;
    hud.toast(t('Controller connected'));
  }
  if (!pad) return;
  const hit = (k) => pad.pressed.has(BUTTON[k]),
    root = padRoot();
  if (root) {
    pads.take(pad);
    const first = firstButton(),
      step = repeat.update(dt, pad.way),
      onMap = root.id === 'map';
    if (step && !(onMap && document.activeElement === cityMap.c && pad.stick.some(Boolean)))
      padMenu.move(root, step, first);
    if (onMap) {
      // the sticks move the map, the triggers zoom, A marks the middle
      const [x, y] = [pad.look[0] || pad.stick[0], pad.look[1] || pad.stick[1]],
        pull = (k) => pad.pad.buttons[BUTTON[k]]?.value ?? 0;
      if (x || y) cityMap.shift(-x * 700 * dt, -y * 700 * dt);
      if (pull('RT') || pull('LT')) cityMap.zoom(Math.exp((pull('RT') - pull('LT')) * 1.6 * dt));
    } else if (pad.look[1]) padMenu.scroll(root, pad.look[1] * 900 * dt);
    if (hit('A')) {
      if (onMap && document.activeElement === cityMap.c)
        cityMap.click([cityMap.c.clientWidth / 2, cityMap.c.clientHeight / 2]);
      else padMenu.press(root, first);
    } else if (hit('B')) {
      if (root.tagName === 'DIALOG') padMenu.back(root);
      else if (finale.on) toMenu();
      else $('#lang').open = false;
    } else if (hit('MENU') && paused) {
      for (const d of document.querySelectorAll('dialog[open]')) d.close();
      resume();
    } else if (hit('VIEW') && onMap) closeMap();
    return;
  }
  if (photo.on) {
    pads.take(pad);
    photo.steer(
      dt,
      pad.stick,
      pad.look,
      (pad.pad.buttons[BUTTON.RT]?.value ?? 0) - (pad.pad.buttons[BUTTON.LT]?.value ?? 0),
    );
    if (hit('A')) wanted = true;
    else if (hit('B') || hit('UP')) closePhoto();
    else if (hit('LEFT')) actions.KeyT();
    else if (hit('RIGHT')) actions.KeyN();
    return;
  }
  if (ended || paused) return;
  if (pad.look[0] || pad.look[1]) {
    orbit[0] += pad.look[0] * 2.4 * dt;
    orbit[1] = clamp(orbit[1] + pad.look[1] * 1.2 * dt, -0.15, 0.9);
    idle = 0;
  }
  for (const [k, code] of Object.entries(PAD_KEYS)) if (hit(k)) return actions[code]();
}
const PAD_KEYS = {
  Y: 'KeyC',
  LB: 'KeyL',
  VIEW: 'KeyK',
  MENU: 'KeyP',
  UP: 'KeyF',
  DOWN: 'KeyR',
  LEFT: 'KeyT',
  RIGHT: 'KeyN',
};
// a gamepad button does not let every browser play sound: the next key or click does
for (const type of ['keydown', 'pointerdown'])
  addEventListener(type, () => {
    if (playing && !paused && !photo.on && sound.ctx?.state === 'suspended') sound.ctx.resume();
  });
let inDt = 1 / 60;
function input() {
  if (ended || (shift && taxi.held)) return { throttle: 0, brake: 0, steer: 0, handbrake: 1 };
  const k = (...c) => +c.some((q) => keys.has(q)),
    i = {
      throttle: k('KeyW', 'ArrowUp'),
      brake: k('KeyS', 'ArrowDown'),
      steer: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'),
      handbrake: k('Space'),
      horn: k('KeyH'),
      boost: k('ShiftLeft', 'ShiftRight'),
      analog: false,
    };
  if (pad) {
    if (pad.steer) {
      i.steer = pad.steer;
      i.analog = true;
    }
    for (const k of ['throttle', 'brake', 'handbrake', 'horn', 'boost']) i[k] = Math.max(i[k], pad[k]);
  }
  if (touch.on && touch.easy && !pad && ![...keys].some((q) => /^(Key[WASD]|Arrow|Space)/.test(q))) {
    // easy driving also leads the car into the parking space, unless the player steers or brakes
    const t = touch.state(),
      help = shift || arrival.done || t.left || t.right || t.brake || t.fast ? null : guide(car, arrival.bay);
    if (help) {
      const [c, s] = car.fwd;
      if (traffic.cars.some((o) => Math.hypot(o.x - car.x - c * 4.5, o.z - car.z - s * 4.5) < 2.6))
        Object.assign(help, { throttle: 0, brake: 0.6 });
      return { ...help, analog: true, horn: i.horn, boost: 0 };
    }
    return { ...assist.update(inDt, touch.state(), traffic.cars), horn: i.horn, boost: i.boost };
  }
  return touch.apply(i);
}

// ------------------------------------------------------------------ camera
const cp = new THREE.Vector3(),
  look = new THREE.Vector3();
let camPsi = 0,
  camY = 0;
const tall = () => clamp(1 - camera.aspect, 0, 0.6) * 38; // widen the view when the phone is upright
/** How much of the car is seen from r metres away in this direction: 1 if nothing stands in front of it. */
const seen = (a, r) => {
  const [c, s] = car.fwd,
    x = car.x + Math.cos(a) * r,
    z = car.z + Math.sin(a) * r;
  return Math.min(
    ...[-2, -1, 0, 1, 2].map((d) => colliders.rayBlocked(car.x + c * d, car.z + s * d, x, z)),
    wallAt(x, z, 0.5) ? 0 : 1,
  );
};
/** From where the car is best seen, with its plate: the front if there is room, otherwise the back. */
const openSide = () => {
  const far = innerHeight < 460 ? 6.6 : 5.8;
  let best = null;
  for (const r of [far, 4.6])
    for (const d of [0.5, -0.5, 0.3, -0.3, 0.75, -0.75, 2.6, -2.6, 2.85, -2.85, 1, -1]) {
      const a = car.psi + d,
        free = Math.min(seen(a - 0.1, r), seen(a, r), seen(a + 0.1, r));
      if (free === 1) return { a, r };
      if (!best || free > best.free) best = { a, r, free };
    }
  return best;
};
function moveCamera(dt) {
  if (import.meta.env.DEV && window.__cam) {
    const v = window.__cam;
    camera.up.set(0, 1, 0);
    camera.position.set(v[0], v[1], v[2]);
    camera.lookAt(v[3], v[4], v[5]);
    camera.fov = v[6] ?? 58;
    camera.updateProjectionMatrix();
    return;
  }
  if (photo.on) {
    const { from, at } = photo.view();
    camera.up.set(0, 1, 0);
    camera.position.set(...from);
    camera.lookAt(...at);
    camera.fov = 50 + tall();
    camera.updateProjectionMatrix();
    return;
  }
  const [c, s] = car.fwd,
    v = Math.abs(car.speed),
    y0 = height(car.x, car.z) + afloat();
  camY = snap ? y0 : damp(camY, y0, 9, dt);
  const y = car.heave + (camMode > 1 ? y0 : camY);
  idle += dt;
  if (idle > 2.5) {
    orbit[0] = damp(orbit[0], 0, 3, dt);
    orbit[1] = damp(orbit[1], 0, 3, dt);
  }
  if (garage) {
    garage.t += dt;
    const a = garage.a + Math.sin(garage.t * 0.4) * 0.1,
      r = garage.r,
      wide = camera.aspect > 1,
      // the window is on the left, or below: the car goes into the middle of what is left
      aside = wide ? (garage.aside / innerWidth) * r * 0.445 * camera.aspect : 0;
    camera.position.set(car.x + Math.cos(a) * r, y0 + 1.45, car.z + Math.sin(a) * r);
    camera.position.y = Math.max(camera.position.y, height(camera.position.x, camera.position.z) + 0.6);
    camera.up.set(0, 1, 0);
    camera.lookAt(car.x - Math.sin(a) * aside, y0 + (wide ? 0.7 : -0.9), car.z + Math.cos(a) * aside);
    camera.fov = 48 + tall();
    camera.updateProjectionMatrix();
    return;
  }
  if (!playing) {
    const a = Math.sin(performance.now() * 0.00005) * 0.45 - 0.95,
      r = 46;
    camera.position.set(Math.cos(a) * r, 5 + height(Math.cos(a) * r, Math.sin(a) * r) * 0.6, Math.sin(a) * r);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 11, 0);
    camera.fov = 52 + tall();
    camera.updateProjectionMatrix();
    return;
  }
  if (ended) {
    // slowly to and fro in the open part of the yard, with the car in front of the houses
    ended += dt;
    const a = car.psi + Math.PI - 0.72 - Math.sin(ended * 0.16) * 0.42,
      r = 6.6 + tall() * 0.09;
    camera.position.set(car.x + Math.cos(a) * r, y0 + 1.75, car.z + Math.sin(a) * r);
    camera.up.set(0, 1, 0);
    // once the picture for sharing is taken, make room for the text: car to the right, or up on an upright phone
    const e = clamp((ended - 0.8) / 2.2, 0, 1),
      k = e * e * (3 - 2 * e),
      wide = camera.aspect > 1 ? 1.75 * k : 0;
    camera.lookAt(
      car.x - Math.sin(a) * wide,
      y0 + 1.05 - (camera.aspect > 1 ? 0.35 : 1.5) * k,
      car.z + Math.cos(a) * wide,
    );
    camera.fov = 48 + tall();
    camera.updateProjectionMatrix();
    return;
  }
  if (camMode > 1) {
    const [f, h] = camMode === 2 ? [0.42, 1.3] : [2.25, 0.62];
    camera.position.set(car.x + c * f, y + h + (stood ? Math.sin(stood.pitch) * f : 0), car.z + s * f);
    const a = car.psi + orbit[0];
    camera.up.set(-s * car.roll * 0.6, 1, c * car.roll * 0.6);
    camera.lookAt(
      car.x + c * f + Math.cos(a) * 10,
      height(car.x + Math.cos(a) * 10, car.z + Math.sin(a) * 10) + car.heave + h - 0.35 - car.pitch * 6 - orbit[1] * 4,
      car.z + s * f + Math.sin(a) * 10,
    );
  } else {
    const vd = v > 2 && car.speed > 0 ? Math.atan2(car.vz, car.vx) : car.psi,
      want = car.psi + clamp(angDiff(vd, car.psi), -0.6, 0.6) * 0.6;
    camPsi = snap ? want : camPsi + angDiff(want, camPsi) * (1 - Math.exp(-5.5 * dt));
    const a = camPsi + orbit[0];
    let d = (camMode ? 8.6 : 5.4) + v * 0.03,
      h = (camMode ? 2.7 : 1.62) + orbit[1] * 5;
    const tx = car.x + c * 0.3,
      tz = car.z + s * 0.3;
    d = Math.max(
      1.6,
      d *
        colliders.rayBlocked(
          tx - Math.cos(a) * 2.9,
          tz - Math.sin(a) * 2.9,
          tx - Math.cos(a) * d,
          tz - Math.sin(a) * d,
        ) *
        (1 - 2.9 / d) +
        2.9,
    );
    cp.set(tx - Math.cos(a) * d, y + h, tz - Math.sin(a) * d);
    cp.y = Math.max(cp.y, height(cp.x, cp.z) + 0.75, sunk ? LEVEL + 1.3 : -1e3);
    camera.position.copy(cp);
    look.set(car.x + Math.cos(a) * 2.2, y + 0.98, car.z + Math.sin(a) * 2.2);
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
  }
  camera.fov = damp(camera.fov, 58 + tall() + clamp(v / 45, 0, 1) * 16 + (car.boosting ? 7 : 0), 5, dt);
  camera.updateProjectionMatrix();
  snap = false;
}

// ------------------------------------------------------------------ loop
let hintIn = 0, // seconds until the next look at the hints
  warned = -9e3,
  settled = false,
  tried = 0,
  best = ratio,
  tick = 0,
  last = performance.now(),
  acc = 0,
  sim = 0,
  slow = 0,
  retry = 0,
  began = 0,
  patience = 3,
  frames = 0,
  ft = 0;
let share = 1;
const H = 1 / 120,
  sunAt = new THREE.Vector3(),
  tmp = new THREE.Vector3(),
  rgt = new THREE.Vector3(),
  upv = new THREE.Vector3();
let shadows = null, // these are set once everything is built
  around = null,
  reach = null;
let sunk = 0; // seconds spent in the river
/** How far the water carries the car above the river bed; it goes down slowly. */
let stood = null; // how the car stands on the ground: see stand.js
const afloat = () => (sunk ? Math.max(0, LEVEL - 0.5 - sunk * 0.75 - height(car.x, car.z)) : 0);
/** What there is to hear around the camera; the same object every time. */
const heard = {
  car,
  cars: traffic.cars,
  // the buses in the bays in front of the station stand there with their engines on
  buses: station.buses,
  view: { x: 0, z: 0, rx: 1, rz: 0 },
  train: null,
  river: 1e3,
};
let riverIn = 0,
  bellsIn = 0;
const DOM_BELLS = [-85, 392], // the west towers of the cathedral
  bells = new Bells(),
  RING = [6, 14, 26, 42, 60]; // metres at which to look for water
function listen(dt, horn) {
  const e = camera.matrixWorld.elements,
    l = Math.hypot(e[0], e[2]) || 1;
  Object.assign(heard.view, { x: e[12], z: e[14], rx: e[0] / l, rz: e[2] / l });
  if ((riverIn -= dt) < 0) {
    riverIn = 0.4;
    heard.river = 1e3;
    search: for (const r of car.x < -900 ? RING : [])
      for (let a = 0; a < 6.28; a += 0.785)
        if (surf(car.x + Math.cos(a) * r, car.z + Math.sin(a) * r) === 7) {
          heard.river = r;
          break search;
        }
  }
  if ((bellsIn -= dt) < 0 && playing && !paused && !photo.on) {
    bellsIn = 1;
    const ring = bells.update(performance.now() / 1000, trierTime());
    if (ring) sound.bells(ring, DOM_BELLS, heard.view);
  }
  heard.horn = horn;
  heard.rain = rainAmt;
  heard.wet = uniforms.uWet.value;
  heard.white = uniforms.uSnow.value;
  heard.near = Math.min(Math.hypot(car.x - FOUNTAIN[0], car.z - FOUNTAIN[1]), Math.hypot(car.x - FOUNTAIN_G[0], car.z - FOUNTAIN_G[1])); // prettier-ignore
  heard.crowd = share * clamp(1.2 - Math.hypot(car.x + 190, car.z - 330) / 90, 0.1, 1);
  sound.update(dt, heard);
}
let slippery = 0; // bit 1: wet, bit 2: white; each message once a visit
/** The grip follows the streets as they are seen; the drive of the day is the same for everyone, so always dry. */
function weatherGrip() {
  const on = !day && gripOn(settings, LOW),
    [wet, snow] = [uniforms.uWet.value, uniforms.uSnow.value];
  car.wet = on ? wet : 0;
  car.snow = on ? snow : 0;
  traffic.pace = 1 - Math.max(0.1 * wet, 0.2 * snow);
  const now = snow > 0.4 ? 2 : wet > 0.5 ? 1 : 0;
  if (
    !on ||
    !now ||
    slippery & now ||
    !playing ||
    ended ||
    (shift ? taxi : arrival).time < 8 ||
    $('#toast').classList.contains('on')
  )
    return;
  slippery |= now;
  hud.toast(t(now === 2 ? 'Snow: gently does it' : 'Wet road: brake earlier'), 3200);
}
function advance(dt, inp) {
  weatherGrip();
  acc += dt;
  while (acc >= H) {
    car.step(H, inp);
    if (playing && !ended) {
      const e = drift.update(H, car, fair);
      if (e) hud.drifted(e);
    }
    acc -= H;
  }
  sim += dt;
  // off the quay: a splash, and a moment later the car stands on the nearest street again
  if (surf(car.x, car.z) === 7) {
    if (!sunk) {
      const y = LEVEL - height(car.x, car.z);
      for (let i = 0; i < 160; i++) {
        const a = Math.random() * 6.283,
          v = 0.5 + Math.random() * 3.5,
          [cx, cz] = [Math.cos(a), Math.sin(a)],
          up = 2.5 + Math.random() * 5.5;
        particles.emit(car.x + cx * 1.6, y, car.z + cz * 1.6, cx * v, up, cz * v, 0.4, 0.9, 0.95, 0.97, 0.6, up / 5 + 0.1, -9.8, 0.05 + Math.random() * 0.09); // prettier-ignore
      }
      sound.hit(7);
    }
    car.vx *= 0.94;
    car.vz *= 0.94;
    if ((sunk += dt) > 1.1) {
      rescue();
      hud.toast(t('Fished out of the Mosel'));
    }
  } else sunk = 0;
  props.updateSignals(sim);
  traffic.update(dt, car, people.list);
  sound.motor = bollards.update(dt, car, traffic.cars);
  camera.getWorldDirection(people.dir);
  people.update(dt, car, share, rainAmt);
  updateGuests(dt);
  const birds = pigeons.update(dt, car, surf);
  if (birds.n) sound.wings(birds, heard.view);
  market.update(dt);
  korn.update(dt);
  particles.update(
    dt,
    car,
    surf,
    rainAmt,
    uniforms.uWet.value,
    time === 2 ? 0.16 : time === 1 ? 0.6 : 0.85,
    renderer.domElement.height,
  );
  const trains = [station.update(dt, sim), west.update(dt)];
  heard.train = Math.hypot(trains[0].x - car.x, trains[0].z - car.z) < 600 ? trains[0] : trains[1];
}
function frame(now) {
  const raw = Math.max(0, (now - last) / 1000), // never backwards
    dt = Math.min(0.05, raw);
  last = now;
  inDt = dt;
  padFrame(dt);
  const inp = playing ? input() : { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
  share = (time === 2 ? 0.5 : 1) * (rainAmt > 0.3 ? 0.45 : 1);
  if (photo.on) {
    // nothing moves, but people behind the camera are not drawn: they have to know where it looks
    photo.update(dt, keys);
    camera.getWorldDirection(people.dir);
    people.update(0, car, share, rainAmt);
    updateGuests(0);
  } else if (!paused) {
    advance(dt, inp);
    skids();
    if (playing && !ended) {
      const s = sights.update(dt, car);
      if (s) showCard(s);
      progress.update(dt, { near: !!signOnMap(), stamp: !!s, all: sights.all }).forEach(once);
    }
    if (playing && (tick & 3) === 0) driven.update(car);
    if ((tick & 31) === 0) fair = Object.keys(changed(tuning)).length === 1; // only the version
    if (waiting && (inp.throttle || inp.brake || Math.abs(inp.steer) > 0.05)) waiting = false;
    if (playing && !waiting && !ended) {
      if (shift) {
        const event = taxi.update(dt, car);
        if (event) ride(event);
      } else {
        const there = arrival.update(dt, car);
        recorder.add(arrival.time, car);
        if (rival && (tick & 7) === 0) gap = rival.gap(arrival.time, car.x, car.z);
        if (there) finish();
      }
    }
    if (playing && !ended) {
      if ((hintIn -= dt) < 0) {
        hintIn = 0.5;
        const busy = ['#toast', '#card'].some((q) => $(q).classList.contains('on')),
          what = busy || shift ? null : hints.update(arrival.time, routes.distance(toGoal, car.x, car.z));
        if (what) hud.toast(t(TEXTS[what]), 4200);
      }
      if (sim - kept > 5 && !waiting) keepDrive();
    }
  }
  parking.update(now / 1000, Math.hypot(car.x - BAY.x, car.z - BAY.z), uniforms.uNight.value, ended || day);
  if (day) {
    const { x, z } = day.goal.bay;
    daySpace.update(now / 1000, Math.hypot(car.x - x, car.z - z), uniforms.uNight.value, ended);
  }
  showGhost();
  taxiStop.update(now / 1000, shift && !ended ? taxi.stop : null, car, uniforms.uNight.value);
  listen(dt, inp.horn);
  if (!paused) {
    rainAmt = damp(rainAmt, W.rain, 1.2, dt);
    snowAmt = damp(snowAmt, W.snow, 1.2, dt);
    const w = uniforms.uWet,
      s = uniforms.uSnow;
    w.value = clamp(w.value + (W.rain ? dt / 25 : -dt / 40), 0, 1);
    s.value = clamp(s.value + (W.snow ? dt / 30 : -dt / 20), 0, 1);
    fx.ssr = w.value > 0.1;
    if (W.flash && (flashT -= dt) < 0) {
      flashT = 9 + Math.random() * 14;
      flash = 1;
      setTimeout(() => sound.thunder(), 900 + Math.random() * 2200);
    }
    flash = Math.max(0, flash - dt * 2.2);
    hemi.intensity = (time === 2 ? 0.8 : 0) + flash * 2.5;
  } // roads soak in 25 s, dry in 40 s
  const bumped = car.hitForce > 0;
  if (pad && !paused && settings.get('rumble')) {
    if (car.hitForce > 0.8) rumble(pad.pad, 180, Math.min(1, car.hitForce / 9), 0.4);
    else if (car.drifting && (buzz -= dt) < 0) {
      buzz = 0.15;
      rumble(pad.pad, 170, 0, 0.14);
    }
  }
  car.hitForce = 0;
  // one stiff body on four wheels: it tilts with the ground, and the springs take up the rest
  const st = (stood = stance(player.spec, car.x, car.z, car.psi));
  player.root.position.set(car.x, st.y + afloat(), car.z);
  player.root.rotation.set(st.roll, -car.psi, st.pitch, 'YZX');
  player.body.position.y = car.heave;
  player.body.rotation.set(car.roll * 1.55, 0, -car.pitch * 1.55, 'YZX');
  lampRig.position.set(car.x, st.y + car.heave + afloat(), car.z);
  lampRig.rotation.set(0, -car.psi, st.pitch - car.pitch, 'YZX');
  player.wheels.forEach((w, i) => {
    w.pivot.position.y = player.spec.R + car.h[i] + st.wheels[i];
    w.pivot.rotation.y = w.front ? -car.steer : 0;
    w.spin.rotation.z = -(w.front ? car.spin : car.spinR);
  });
  blob.position.set(car.x, car.heave + 0.02, car.z);
  blob.rotation.y = -car.psi;
  const nt = uniforms.uNight.value > 0.1;
  player.lights.uTail.value = car.brk > 0.1 && !car.reverse ? 5 : lightsOn ? 1 : 0;
  const cut = snap;
  moveCamera(dt);
  // people between the chase camera and the car would hide it; in front of the bonnet they belong in the picture
  CLOSE.value.set(...(photo.on ? [0.5, 1] : camMode > 1 ? [1.2, 2] : [2.6, 4.2]));
  if (cut) fx.cut();
  fx.dt = raw;
  player.root.updateMatrixWorld();
  fx.car.copy(player.root.matrixWorld);
  if ((tick++ & 15) === 0 || cut) {
    reach?.update(camera.position.x, camera.position.z);
    props.cull(camera.position.x, camera.position.z);
    facades.cull(camera.position.x, camera.position.z);
  }
  border.update(now / 1000, camera.position.x, camera.position.z, uniforms.uNight.value);
  if (playing && !paused && bumped && border.dist(car.x, car.z) < 9 && now - warned > 5000) {
    warned = now;
    hud.toast(t('Police: road closed'));
    once('police');
  }
  grade(dt, time, Math.max(rainAmt, W.cov > 0.8 ? 0.4 : 0), snowAmt);
  haze(nt);
  snow.update(paused ? 0 : dt, snowAmt, camera, nt, ratio);
  rain.update(paused ? 0 : dt, rainAmt, camera, car.vx, car.vz, nt);
  // shadow frustum follows the view, snapped to texels to stop shimmering
  const f = camera.getWorldDirection(tmp);
  sunAt.set(camera.position.x + f.x * SR * 0.72, 0, camera.position.z + f.z * SR * 0.72);
  rgt.crossVectors(THREE.Object3D.DEFAULT_UP, sunDir).normalize();
  upv.crossVectors(sunDir, rgt);
  const q = (2 * SR) / Q.shadow,
    a = Math.round(sunAt.dot(rgt) / q) * q,
    b = Math.round(sunAt.dot(upv) / q) * q,
    e = sunAt.dot(sunDir),
    p = shadows ? shadows.hold(a, b, e, sunDir, 10) : { a, b, e };
  sunAt.copy(rgt).multiplyScalar(p.a).addScaledVector(upv, p.b).addScaledVector(sunDir, p.e);
  sun.target.position.copy(sunAt);
  sun.position.copy(sunAt).addScaledVector(sunDir, 350);
  for (const l of [...near, ...flood]) l.visible = nt;
  if (nt) {
    const px = playing ? car.x : camera.position.x,
      pz = playing ? car.z : camera.position.z,
      h = props.heads.map((p) => [Math.hypot(p[0] - px, p[1] - pz), p]).sort((m, n) => m[0] - n[0]);
    near.forEach((l, i) => {
      l.position.set(h[i][1][0], 6.3 + height(...h[i][1]), h[i][1][1]);
      l.intensity = 60 * uniforms.uNight.value * clamp((60 - h[i][0]) / 20, 0, 1);
    });
    flood.forEach((l) => (l.intensity = 900 * uniforms.uNight.value));
  }
  if (sky.material.uniforms.time) sky.material.uniforms.time.value = now * 0.001;
  sky.position.set(camera.position.x, 0, camera.position.z);
  stars.position.copy(sky.position);
  nightClouds.position.copy(sky.position);
  if (!W.solid) clouds.update(dt);
  if (playing) {
    hud.update(dt, car, traffic, signOnMap());
    if (shift)
      hud.task(
        taxi.state === 'driving' ? taxiTo() : t('Pick up the next guest'),
        taxi.state === 'driving' ? t('Tip {sum}', { sum: money(taxi.tip) }) : money(taxi.fares + taxi.tips),
        t('Ride {n} of {all}', { n: taxi.n + 1, all: RIDES }),
      );
    else
      hud.goal(
        day ? find(day.goal) : TASK,
        arrival,
        beat,
        sights.found.size,
        SIGHTS.length,
        settings.get('ghost') ? gap : null,
      );
    hud.drift(drift);
    panel.update(car.hold);
  }
  river.update(paused ? 0 : dt, {
    sunDir,
    sun,
    fog: scene.fog,
    amb: WATER[time][0] * (0.35 + 0.65 * W.sun),
    sky: W.solid || W.cov > 0.8 ? scene.fog.color : WATER[time][1],
    rain: rainAmt,
  });
  river.mirror(camera);
  around?.update(car.x, height(car.x, car.z) + 1.2, car.z, time + W.name, cut);
  composer.render();
  if (wanted) takePhoto();
  if (ended > 0.6 && !finale.shot) {
    finale.shot = true;
    finale.photograph(renderer.domElement);
  }
  // adaptive resolution keeps slower GPUs playable
  if (!playing) began = now; // loading and the menu say nothing about the speed of the game
  frames++;
  ft += raw;
  if (ft > 1) {
    const fps = frames / ft;
    window.__fps = fps;
    if (document.visibilityState === 'visible' && playing && now - began > 4000 && !settled && ++slow > 1) {
      slow = 0;
      if (tried && fps < tried * 1.12) {
        ratio = best;
        settled = true;
        resize();
      } else if (fps < 54 && ratio > limits()[0]) {
        best = ratio;
        tried = fps;
        ratio = Math.max(limits()[0], ratio * 0.75);
        resize();
      } else settled = true;
      if (settled && LOW && fps < 32) {
        bloom.enabled = false;
        fx.blur = 0;
      }
    }
    // look again later when a busier street turns out slower than the start
    retry = settled && fps < 52 && ratio > limits()[0] ? retry + 1 : 0;
    if (retry > patience) {
      settled = false;
      tried = retry = slow = 0;
      patience *= 2;
    }
    frames = ft = 0;
  }
}
/** The best drive goes along as a see-through car: it touches nothing and fades out before it is in the way. */
function showGhost() {
  const on = !!rival && playing && !ended && settings.get('ghost') && !arrival.done;
  ghost.root.visible = on;
  if (!on) return;
  const at = rival.at(arrival.time),
    near = Math.min(
      Math.hypot(at.x - car.x, at.z - car.z),
      Math.hypot(at.x - camera.position.x, at.z - camera.position.z),
    ),
    { y, roll, pitch } = stance(player.spec, at.x, at.z, at.psi);
  ghost.there.value = 0.68 * THREE.MathUtils.smoothstep(near, 6, 10);
  ghost.root.visible = near > 6;
  ghost.root.position.set(at.x, y, at.z);
  ghost.root.rotation.set(roll, -at.psi, pitch, 'YZX');
}
// what the air does with light: sun shafts, lamp halos and headlight beams
function haze(nt) {
  if (!fx.vol) return;
  const u = fx.volMat.uniforms,
    wetAir = Math.max(rainAmt, snowAmt * 0.6);
  u.dens.value = [0.0035, 0.0075, 0.011][time] + (W.fog - 0.00085) * 2.2 + wetAir * 0.012;
  u.hazeY.value = height(camera.position.x, camera.position.z) + 3;
  u.sunDir.value.copy(sunDir);
  u.sunCol.value.copy(sun.color).multiplyScalar(sun.intensity * [0.55, 1.05, 0.5][time]);
  fx.lamps.forEach((v, i) => {
    const l = near[i];
    if (l && nt) v.set(l.position.x, l.position.y, l.position.z, l.intensity * 0.035);
    else v.w = 0;
  });
  u.beamI.value = lightsOn ? 7 - wetAir * 4.2 : 0;
  if (lightsOn) {
    lampRig.updateMatrixWorld();
    beam.forEach((b, i) => u.beamP.value[i].setFromMatrixPosition(b.matrixWorld));
    u.beamD.value.set(1, -0.05, 0).transformDirection(lampRig.matrixWorld);
    // a camera close to the lamps looks along the whole beam at once: weaker there, or it is a grey wall
    const near = 1 - THREE.MathUtils.smoothstep(camera.position.distanceTo(u.beamP.value[0]), 2.5, 5.5);
    u.beamI.value *= 1 - 0.8 * near * Math.max(0, camera.getWorldDirection(tmp).dot(u.beamD.value));
  }
}
fx.sun = sun;
shadows = new ShadowCache(renderer, scene, sun);
if (!LOW) {
  around = new Around(renderer, scene);
  around.show(sky, nightClouds, city.group, ground, dom.root, market.root, porta.group, station.root);
}
river.show(sky, stars, nightClouds, country.root, city.group, ground, bridges.roman, ...cranes.root, ...props.mirrored);
clouds.fill();
cutUp(scene);
growBounds(scene);
scene.traverse((o) => o.isMesh && weldGeometry(o.geometry, THREE.BufferAttribute));
await status('Warming up the engine…');
const _w0 = performance.now();
// Build every shader now, for day and for night: building one later would freeze the drive.
{
  const lights = [...near, ...flood],
    nt = uniforms.uNight.value > 0.1,
    // Shadow-depth materials follow the exact cache keys of WebGLShadowMap.getDepthMaterial.
    depthScene = new THREE.Scene(),
    seenDepth = new Set(),
    depthMats = [],
    depthGeos = [],
    tri = (uv, norm) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
      if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
      if (norm) g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
      depthGeos.push(g);
      return g;
    },
    shadowSide = {
      [THREE.FrontSide]: THREE.BackSide,
      [THREE.BackSide]: THREE.FrontSide,
      [THREE.DoubleSide]: THREE.DoubleSide,
    };
  scene.traverse((o) => {
    if (!o.isMesh || !o.castShadow) return;
    const custom = o.customDepthMaterial,
      hasHook = custom && custom.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile;
    for (const m of [].concat(o.material)) {
      if (!m) continue;
      const side = m.shadowSide ?? shadowSide[m.side] ?? THREE.BackSide,
        alphaTest = m.alphaToCoverage ? 0.5 : m.alphaTest,
        hasUv = !!o.geometry.attributes.uv,
        hasNorm = !!o.geometry.attributes.normal,
        key = [
          custom?.id ?? 'd',
          +!!o.isInstancedMesh,
          +!!o.instanceColor,
          +!!o.isSkinnedMesh,
          +o.receiveShadow,
          +hasUv,
          +hasNorm,
          side,
          alphaTest,
          m.map ? 1 : 0,
          m.alphaMap ? 1 : 0,
        ].join('|');
      if (seenDepth.has(key)) continue;
      seenDepth.add(key);
      let dm;
      if (hasHook) {
        dm = custom;
      } else {
        dm = custom ? custom.clone() : new THREE.MeshDepthMaterial();
        dm.side = side;
        dm.alphaTest = alphaTest;
        dm.map = m.map ?? null;
        dm.alphaMap = m.alphaMap ?? null;
        depthMats.push(dm);
      }
      const g = hasHook ? o.geometry : tri(hasUv, hasNorm);
      let p;
      if (o.isInstancedMesh) {
        p = new THREE.InstancedMesh(g, dm, 1);
        if (o.instanceColor) p.setColorAt(0, new THREE.Color());
      } else {
        p = new THREE.Mesh(g, dm);
      }
      p.receiveShadow = o.receiveShadow;
      depthScene.add(p);
    }
  });
  // Compile against the composer's offscreen target so shaders match RenderPass (no inline toneMapping/sRGB).
  renderer.setRenderTarget(composer.renderTarget1);
  const savedFog = scene.fog,
    seen = [];
  scene.traverse((o) => {
    if (!o.isMesh && !o.isLine && !o.isPoints) return;
    seen.push([o, o.visible, o.frustumCulled]);
    o.visible = true;
    o.frustumCulled = false;
  });
  renderer.domElement.style.visibility = 'hidden';
  for (const on of [!nt, nt]) {
    const _p0 = performance.now();
    for (const l of lights) l.visible = on;
    const pMain = renderer.compileAsync(scene, camera);
    scene.fog = null; // WebGLShadowMap renders with scene = null (no fog)
    const pDepth = renderer.compileAsync(depthScene, camera, scene);
    scene.fog = savedFog;
    await Promise.all([pMain, pDepth]);
    // Then one real picture of everything: it finds the shadow shaders that the list above did not foresee.
    shadows.dirty = true;
    composer.render();
    await new Promise((r) => setTimeout(r));
    renderer.setRenderTarget(composer.renderTarget1);
    console.info(
      `warm(on=${on}, depth=${seenDepth.size}): ${(performance.now() - _p0).toFixed(0)}ms programs=${renderer.info.programs.length}`,
    );
  }
  // Do not dispose depthMats: material.dispose() releases the compiled WebGLPrograms from the renderer cache.
  depthGeos.forEach((g) => g.dispose());
  renderer.setRenderTarget(null);
  renderer.domElement.style.visibility = '';
  for (const [o, v, f] of seen) {
    o.visible = v;
    o.frustumCulled = f;
  }
  shadows.dirty = true;
}
reach = new Reach(scene);
scene.traverse((o) => {
  if (!o.isMesh || o.material.transparent) return;
  for (let q = o; q; q = q.parent)
    if (q.userData.moves || q.userData.stands) {
      standing.push(o);
      break;
    }
});
overLight();
// the first real picture is drawn before the loading picture fades away, so nothing dark shows in between
const _f0 = performance.now();
frame(performance.now());
console.info(
  `warm total=${(performance.now() - _w0).toFixed(0)}ms (first frame=${(performance.now() - _f0).toFixed(0)}ms)`,
);
$('#loading').remove();
$('#cover')?.classList.add('off');
setTimeout(() => $('#cover')?.remove(), 1500);
count('visit');
for (const b of document.querySelectorAll('.go button, #my-car')) b.hidden = false;
offerDrive();
offerDay();
const firstButton = () => $(!$('#go-on').hidden ? '#go-on' : linkedDay ? '#start-day' : '#start');
firstButton().focus();
// the game is kept for the next visit; a new version waits until somebody presses the button on the start screen
let lookForNew = () => {};
if (import.meta.env.PROD && !PERF)
  keepForLater((update) => {
    $('#fresh').hidden = false;
    $('#fresh button').onclick = (e) => {
      e.target.disabled = true;
      update();
    };
  }).then((look) => (lookForNew = look));
// 60 pictures a second are plenty: a 120 Hz screen would only make the computer hot
let due = 0;
const loop = (now) => {
  if (now < due - 3) return;
  due = Math.max(due + 1000 / 60, now);
  frame(now);
};
renderer.setAnimationLoop(loop);
// for development and the speed test (npm run perf)
/** What is wrong with a parking space, as a list; empty if nothing is. */
const checkSpace = (bay) => {
  const lane = (x, z) =>
      Math.min(
        ...traffic.edges.map(({ a, d, L, off }) => {
          const u = clamp((x - a[0]) * d[0] + (z - a[1]) * d[1], 0, L);
          return Math.hypot(a[0] + d[0] * u - x, a[1] + d[1] * u - z) - Math.max(...off.map(Math.abs));
        }),
      ),
    list = faults(bay, { surf, height, wall: wallAt, lane, inside: (...p) => car.area.has(...p) }),
    way = routes.distance(toGoal, bay.x - Math.cos(bay.psi) * 11, bay.z - Math.sin(bay.psi) * 11);
  return way === null || way > 1e5 ? [...list, 'no way there'] : list;
};
if (import.meta.env.DEV || new URLSearchParams(location.search).has('perf'))
  window.__game = {
    clouds,
    shadows,
    resume: () => renderer.setAnimationLoop(loop),
    height,
    people,
    bollards,
    pigeons,
    particles,
    facades,
    dom,
    market,
    border,
    cafes,
    decals,
    assist,
    go,
    goTo,
    SPAWN,
    arrival,
    finale,
    sights,
    photo,
    sound,
    settings,
    driven,
    hints,
    routes,
    taxi,
    taxiStop,
    drift,
    ghost,
    recorder,
    get rival() {
      return rival;
    },
    get toGoal() {
      return toGoal;
    },
    checkSpace,
    /** What is wrong with the destinations of the drives of the day: { id: [...] }, empty if nothing is. */
    checkGoals: () => Object.fromEntries(GOALS.map((g) => [g.id, checkSpace(g.bay)]).filter((q) => q[1].length)),
    savedDrive,
    cityMap,
    hud,
    showCard,
    campus,
    SPOTS: {
      UNI_SPAWN,
      MARKET_SPAWN,
      DOM_SPAWN,
      STATION_SPAWN,
      KORN_SPAWN,
      BRIDGE_SPAWN,
      WEST_SPAWN,
      MARX_SPAWN,
      CRANE_SPAWN,
    },
    touch,
    input,
    Q,
    LOW,
    setWeather,
    strike: () => (flashT = 0),
    hemi,
    car,
    telemetry,
    tuning,
    traffic,
    setTime,
    props,
    scene,
    renderer,
    camera,
    start,
    advance,
    frame,
    surf,
    colliders,
    fx,
    bloom,
    uniforms,
    station,
    details,
    setCam: (m) => {
      camMode = m;
      snap = true;
    },
    THREE,
    composer,
    sun,
    setRatio: (r) => {
      ratio = r;
      resize();
    },
  };
