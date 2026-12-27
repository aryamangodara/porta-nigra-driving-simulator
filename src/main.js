import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeTextures } from './textures.js';
import { buildGround, buildCity, uniforms, KERB } from './city.js';
import { buildPorta, toWorld, THETA } from './porta.js';
import { buildProps } from './props.js';
import { playerCar, SHELLS } from './cars.js';
import { Car, Colliders } from './physics.js';
import { Traffic } from './traffic.js';
import { Sound } from './audio.js';
import { Hud } from './hud.js';
import { Telemetry } from './telemetry.js';
import { Panel, loadTuning } from './panel.js';
import { clamp, damp, angDiff, lerp } from './util.js';

const $ = s => document.querySelector(s), status = async s => { $('#status').textContent = s; await new Promise(r => setTimeout(r, 30)); };
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.25, 4500);
scene.fog = new THREE.FogExp2(0xb9c6d2, 0.00085);

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.12, 0.5, 1); composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(new OutputPass());
let ratio = Math.min(devicePixelRatio, 1.5); const resize = () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setPixelRatio(ratio); composer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); }; addEventListener('resize', resize); resize();

await status('Reading the street map…');
const map = await (await fetch(`${import.meta.env.BASE_URL}data/map.json`)).json();
await status('Cutting sandstone…'); const T = makeTextures(); uniforms.uNoise.value = T.noise;

// surface lookup: 0 outside, 1 road, 2 cobbles, 3 pavement, 4 grass, 5 building, 6 yard
const surf = (() => {
  const K = 2, [x0, z0, x1, z1] = map.bounds, w = (x1 - x0) * K, h = (z1 - z0) * K, c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d', { willReadFrequently: true }); x.setTransform(K, 0, 0, K, -x0 * K, -z0 * K);
  const fill = (rings, v) => { x.fillStyle = `rgb(${v * 30},0,0)`; x.beginPath(); for (const r of rings) { for (let i = 0; i < r.length; i += 2) x[i ? 'lineTo' : 'moveTo'](r[i], r[i + 1]); x.closePath(); } x.fill('evenodd'); };
  fill([[x0, z0, x1, z0, x1, z1, x0, z1]], 6); for (const [k, v] of [['walk', 3], ['grass', 4], ['ped', 2], ['road', 1]]) map.ground[k].forEach(p => fill(p, v)); map.buildings.forEach(b => { if (!b.mn) fill([b.p.flat()], 5); });
  const d = x.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h); for (let i = 0; i < a.length; i++) a[i] = Math.round(d[i * 4] / 30);
  return (px, pz) => { const i = Math.floor((px - x0) * K), j = Math.floor((pz - z0) * K); return i < 0 || j < 0 || i >= w || j >= h ? 0 : a[j * w + i]; };
})();

await status('Laying cobblestones…'); scene.add(buildGround(map, T));
await status(`Raising ${map.buildings.length} buildings…`); const city = buildCity(map, T); scene.add(city.group);
await status('Building the Porta Nigra…'); const porta = buildPorta(T); scene.add(porta.group);
await status('Planting trees, parking cars…'); const props = buildProps(scene, map, T, surf);

// ------------------------------------------------------------------ sky, sun, time of day
const sky = new Sky(); sky.scale.setScalar(4000); scene.add(sky);
const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); const SR = 105; Object.assign(sun.shadow.camera, { left: -SR, right: SR, top: SR, bottom: -SR, near: 10, far: 700 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.06; scene.add(sun, sun.target);
const pmrem = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(), envSky = new Sky(); envSky.scale.setScalar(1000); envScene.add(envSky); envScene.add(new THREE.Mesh(new THREE.CircleGeometry(900, 32).rotateX(-Math.PI / 2).translate(0, -4, 0), new THREE.MeshBasicMaterial({ color: 0x4a4844 }))); let env;
const envGround = envScene.children[1].material;
const TIMES = [
  { name: 'Afternoon', el: 38, az: 215, ray: 1.1, mie: 0.004, sun: '#fff1dc', si: 6.2, ei: 0.5, exp: 0.68, fog: '#b4c3d1', night: 0, g: 0.32 },
  { name: 'Golden hour', el: 9, az: 262, ray: 2.2, mie: 0.006, sun: '#ffc48c', si: 5, ei: 1.25, exp: 0.7, fog: '#d3b597', night: 0.25, g: 0.2 },
  { name: 'Night', el: -4, az: 280, ray: 0.6, mie: 0.002, sun: '#8fa8d8', si: 0.7, ei: 0.9, exp: 0.85, fog: '#0b0f18', night: 1, g: 0.01 },
];
const hemi = new THREE.HemisphereLight(0x5b76b8, 0x3a2f26, 0); scene.add(hemi); scene.background = new THREE.Color(0x070b16);
const stars = (() => { const a = []; for (let i = 0; i < 1400; i++) { const y = Math.random() * 0.95 + 0.05, t = Math.random() * 6.283, r = Math.sqrt(1 - y * y); a.push(r * Math.cos(t) * 1900, y * 1900, r * Math.sin(t) * 1900); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xaab8d8, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.7 })); p.frustumCulled = false; scene.add(p); return p; })();
const sunDir = new THREE.Vector3(); let time = 0;
function setTime(i) {
  time = i; const t = TIMES[i], phi = THREE.MathUtils.degToRad(90 - t.el), th = THREE.MathUtils.degToRad(180 - t.az); sunDir.setFromSphericalCoords(1, phi, th);
  for (const s of [sky, envSky]) { const u = s.material.uniforms; u.sunPosition.value.copy(sunDir); u.rayleigh.value = t.ray; u.mieCoefficient.value = t.mie; u.mieDirectionalG.value = 0.8; if (u.cloudCoverage) { u.cloudCoverage.value = 0.38; u.cloudDensity.value = 0.45; } }
  envSky.material.uniforms.showSunDisc.value = 0; envGround.color.set(0x8a857a).multiplyScalar(t.g); env?.dispose(); env = pmrem.fromScene(envScene, 0, 0.1, 2000); scene.environment = env.texture; scene.environmentIntensity = t.ei;
  sky.visible = i !== 2; stars.visible = i === 2; hemi.intensity = i === 2 ? 0.8 : 0;
  if (t.el < 5) sunDir.setFromSphericalCoords(1, 0.9, 1.2); sun.color.set(t.sun); sun.intensity = t.si; renderer.toneMappingExposure = t.exp; scene.fog.color.set(t.fog); uniforms.uNight.value = t.night; props.setNight(t.night); bloom.strength = i === 2 ? 0.28 : 0.02; bloom.threshold = i === 2 ? 0.9 : 6;
  for (const m of Object.values(SHELLS)) { m.userData.lights.uHead.value = +(t.night > 0.1); m.userData.lights.uTail.value = t.night > 0.1 ? 1 : 0; } setLights(t.night > 0.1);
}
// floodlights on the gate, headlights, moving street-lamp pool lights
const player = playerCar(); scene.add(player.root);
const flood = [[-6, -26, -2, -8], [12, -24, 11, -8], [-10, 24, -8, 10], [10, 24, 10, 10]].map(([u, v, tu, tv]) => { const l = new THREE.SpotLight(0xffb870, 900, 60, 0.75, 0.8, 1.7), p = toWorld(u, v), q = toWorld(tu, tv); l.position.set(p[0], 0.6, p[1]); l.target.position.set(q[0], 13, q[1]); scene.add(l, l.target); return l; });
const beam = [-0.62, 0.62].map(z => { const l = new THREE.SpotLight(0xfff0d8, 260, 75, 0.5, 0.65, 1.6); l.position.set(2.1, 0.66, z); l.target.position.set(16, -0.6, z * 1.8); player.body.add(l, l.target); return l; });
const near = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight(0xffb878, 60, 26, 1.8); l.position.y = 6.3; scene.add(l); return l; });
let lightsOn = false; const setLights = on => { lightsOn = on; beam.forEach(b => (b.intensity = on ? 260 : 0)); player.lights.uHead.value = +on; };
const blob = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: (() => { const c = Object.assign(document.createElement('canvas'), { width: 128, height: 64 }), x = c.getContext('2d'); x.filter = 'blur(7px)'; x.fillStyle = 'rgba(0,0,0,.8)'; x.fillRect(16, 14, 96, 36); return new THREE.CanvasTexture(c); })(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 })); scene.add(blob);

// ------------------------------------------------------------------ game state
const colliders = new Colliders([...city.colliders, ...porta.colliders, ...props.colliders], props.poles);
const tuning = loadTuning(), telemetry = new Telemetry(), panel = new Panel(tuning, telemetry);
const car = new Car(player.spec, surf, colliders, map.bounds, tuning), SPAWN = [...toWorld(-1, 34), THETA - Math.PI / 2];
props.updateSignals(0); const traffic = new Traffic(scene, map, props.signalState), hud = new Hud(map), sound = new Sound();
const respawn = () => { // nearest clear bit of street, facing along it
  let best = [1e9]; for (const e of traffic.edges) { const x = (e.a[0] + e.b[0]) / 2, z = (e.a[1] + e.b[1]) / 2, d = Math.hypot(x - car.x, z - car.z); if (d < best[0] && !traffic.cars.some(c => Math.hypot(c.x - x, c.z - z) < 7)) best = [d, x, z, Math.atan2(e.d[1], e.d[0])]; } car.reset(...best.slice(1)); snap = true;
};
let snap = true; car.reset(...SPAWN); car.telemetry = telemetry;
telemetry.onEvent = e => { console.info('[telemetry]', JSON.stringify(e, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v))); if (e.type === 'spinout' && e.cause === 'handling') hud.toast('Spinout'); else if (e.type === 'drift' && e.duration > 1.5) hud.toast(`Drift ${e.duration.toFixed(1)} s, ${e.peak.toFixed(0)}°`); };
 if (TIMES[0]) setTime(0);

// ---- skid marks (ring buffer of quads)
const SK = 1400, sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SK * 18), 3).setUsage(THREE.DynamicDrawUsage)); const skid = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: 0x080808, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })); skid.frustumCulled = false; scene.add(skid); let sk = 0; const lastW = [null, null];
function skids() {
  const [c, s] = car.fwd;
  [1, -1].forEach((o, i) => {
    const x = car.x - c * car.b - s * o * 0.77, z = car.z - s * car.b + c * o * 0.77, y = car.h[2 + i] + 0.016, L = lastW[i];
    if (car.slip < 0.35) { lastW[i] = null; return; } if (!L) { lastW[i] = [x, z, y]; return; } const d = Math.hypot(x - L[0], z - L[1]); if (d < 0.25) return; lastW[i] = [x, z, y]; if (d > 3) return;
    const nx = (-(z - L[1]) / d) * 0.095, nz = ((x - L[0]) / d) * 0.095, A = [L[0] + nx, L[2], L[1] + nz], B = [L[0] - nx, L[2], L[1] - nz], C = [x + nx, y, z + nz], D = [x - nx, y, z - nz]; sg.attributes.position.array.set([...A, ...B, ...C, ...B, ...D, ...C], sk * 18); sk = (sk + 1) % SK; sg.attributes.position.needsUpdate = true;
  });
}

// ------------------------------------------------------------------ input
const keys = new Set(); let camMode = 0, playing = false, paused = false, orbit = [0, 0], idle = 9; const CAMS = ['Chase', 'Far', 'Bonnet', 'Bumper'];
const start = () => { if (playing) return; playing = true; $('#menu').classList.add('off'); $('#hud').classList.add('on'); sound.start(); snap = true; };
$('#start').onclick = start;
addEventListener('keydown', e => {
  if (e.target.type === 'range' && e.code !== 'KeyG') return; // let the sliders have their arrow keys
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (e.repeat) return; if (!playing) { if (e.code === 'Enter' || e.code === 'Space') start(); return; } keys.add(e.code);
  const act = { KeyC: () => { camMode = (camMode + 1) % 4; snap = true; hud.toast(CAMS[camMode] + ' camera'); }, KeyT: () => { setTime((time + 1) % 3); hud.toast(TIMES[time].name); }, KeyL: () => { setLights(!lightsOn); hud.toast('Headlights ' + (lightsOn ? 'on' : 'off')); }, KeyR: respawn, KeyG: () => panel.toggle(), KeyM: () => hud.toast(sound.mute() ? 'Muted' : 'Sound on'), KeyP: () => { paused = !paused; hud.toast(paused ? 'Paused' : 'Go'); } }[e.code]; act?.();
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
renderer.domElement.addEventListener('pointermove', e => { if (e.buttons) { orbit[0] += e.movementX * 0.005; orbit[1] = clamp(orbit[1] + e.movementY * 0.003, -0.15, 0.9); idle = 0; } });
function input() {
  const k = (...c) => +c.some(q => keys.has(q)), i = { throttle: k('KeyW', 'ArrowUp'), brake: k('KeyS', 'ArrowDown'), steer: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), handbrake: k('Space'), horn: k('KeyH'), boost: k('ShiftLeft', 'ShiftRight'), analog: false };
  const p = navigator.getGamepads?.().find(Boolean); if (p) { const x = p.axes[0]; if (Math.abs(x) > 0.08) { i.steer = Math.sign(x) * ((Math.abs(x) - 0.08) / 0.92) ** 1.4; i.analog = true; } i.throttle = Math.max(i.throttle, p.buttons[7]?.value ?? 0); i.brake = Math.max(i.brake, p.buttons[6]?.value ?? 0); if (p.buttons[0]?.pressed) i.handbrake = 1; if (p.buttons[1]?.pressed) i.horn = 1; if (p.buttons[5]?.pressed || p.buttons[2]?.pressed) i.boost = 1; }
  return i;
}

// ------------------------------------------------------------------ camera
const cp = new THREE.Vector3(), look = new THREE.Vector3(); let camPsi = 0;
function moveCamera(dt) {
  const [c, s] = car.fwd, v = Math.abs(car.speed), y = car.heave; idle += dt; if (idle > 2.5) { orbit[0] = damp(orbit[0], 0, 3, dt); orbit[1] = damp(orbit[1], 0, 3, dt); }
  if (!playing) { const a = Math.sin(performance.now() * 0.00005) * 0.45 - 0.95, r = 46; camera.position.set(Math.cos(a) * r, 5, Math.sin(a) * r); camera.up.set(0, 1, 0); camera.lookAt(0, 11, 0); camera.fov = 52; camera.updateProjectionMatrix(); return; }
  if (camMode > 1) { const [f, h] = camMode === 2 ? [0.42, 1.3] : [2.25, 0.62]; camera.position.set(car.x + c * f, y + h, car.z + s * f); const a = car.psi + orbit[0]; camera.up.set(-s * car.roll * 0.6, 1, c * car.roll * 0.6); camera.lookAt(car.x + c * f + Math.cos(a) * 10, y + h - 0.35 - car.pitch * 6 - orbit[1] * 4, car.z + s * f + Math.sin(a) * 10); }
  else {
    const vd = v > 2 && car.speed > 0 ? Math.atan2(car.vz, car.vx) : car.psi, want = car.psi + clamp(angDiff(vd, car.psi), -0.6, 0.6) * 0.6; camPsi = snap ? want : camPsi + angDiff(want, camPsi) * (1 - Math.exp(-5.5 * dt)); const a = camPsi + orbit[0];
    let d = (camMode ? 8.6 : 5.4) + v * 0.03, h = (camMode ? 2.7 : 1.62) + orbit[1] * 5; const tx = car.x + c * 0.3, tz = car.z + s * 0.3; d = Math.max(1.6, d * colliders.rayBlocked(tx - Math.cos(a) * 2.9, tz - Math.sin(a) * 2.9, tx - Math.cos(a) * d, tz - Math.sin(a) * d) * (1 - 2.9 / d) + 2.9);
    cp.set(tx - Math.cos(a) * d, y + h, tz - Math.sin(a) * d); camera.position.copy(cp); look.set(car.x + Math.cos(a) * 2.2, y + 0.98, car.z + Math.sin(a) * 2.2); camera.up.set(0, 1, 0); camera.lookAt(look);
  }
  camera.fov = damp(camera.fov, 58 + clamp(v / 45, 0, 1) * 16 + (car.boosting ? 7 : 0), 5, dt); camera.updateProjectionMatrix(); snap = false;
}

// ------------------------------------------------------------------ loop
let settled = false, tried = 0, best = ratio, tick = 0, last = performance.now(), acc = 0, sim = 0, slow = 0, frames = 0, ft = 0; const H = 1 / 120, sunAt = new THREE.Vector3(), tmp = new THREE.Vector3(), rgt = new THREE.Vector3(), upv = new THREE.Vector3();
function advance(dt, inp) {
  acc += dt; while (acc >= H) { car.step(H, inp); acc -= H; } sim += dt; props.updateSignals(sim); traffic.update(dt, car);
}
function frame(now) {
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now; const inp = playing ? input() : { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
  if (!paused) { advance(dt, inp); skids(); }
  sound.update(car, inp.horn); car.hitForce = 0;
  player.root.position.set(car.x, 0, car.z); player.root.rotation.y = -car.psi; player.body.position.y = car.heave; player.body.rotation.set(car.roll, 0, -car.pitch, 'YZX');
  player.wheels.forEach((w, i) => { w.pivot.position.y = player.spec.R + car.h[i]; w.pivot.rotation.y = w.front ? -car.steer : 0; w.spin.rotation.z = -(w.front ? car.spin : car.spinR); });
  blob.position.set(car.x, car.heave + 0.02, car.z); blob.rotation.y = -car.psi; const nt = uniforms.uNight.value > 0.1; player.lights.uTail.value = car.brk > 0.1 && !car.reverse ? 5 : lightsOn ? 1 : 0;
  moveCamera(dt); if ((tick++ & 15) === 0 || snap) props.cull(camera.position.x, camera.position.z);
  // shadow frustum follows the view, snapped to texels to stop shimmering
  const f = camera.getWorldDirection(tmp); sunAt.set(camera.position.x + f.x * SR * 0.72, 0, camera.position.z + f.z * SR * 0.72); rgt.crossVectors(THREE.Object3D.DEFAULT_UP, sunDir).normalize(); upv.crossVectors(sunDir, rgt); const q = (2 * SR) / 4096, a = Math.round(sunAt.dot(rgt) / q) * q, b = Math.round(sunAt.dot(upv) / q) * q, e = sunAt.dot(sunDir); sunAt.copy(rgt).multiplyScalar(a).addScaledVector(upv, b).addScaledVector(sunDir, e); sun.target.position.copy(sunAt); sun.position.copy(sunAt).addScaledVector(sunDir, 350);
  for (const l of [...near, ...flood]) l.visible = nt;
  if (nt) { const px = playing ? car.x : camera.position.x, pz = playing ? car.z : camera.position.z, h = props.heads.map(p => [Math.hypot(p[0] - px, p[1] - pz), p]).sort((m, n) => m[0] - n[0]); near.forEach((l, i) => { l.position.set(h[i][1][0], 6.3, h[i][1][1]); l.intensity = 60 * uniforms.uNight.value * clamp((60 - h[i][0]) / 20, 0, 1); }); flood.forEach(l => (l.intensity = 900 * uniforms.uNight.value)); }
  if (sky.material.uniforms.time) sky.material.uniforms.time.value = now * 0.001; sky.position.set(camera.position.x, 0, camera.position.z); stars.position.copy(sky.position);
  if (playing) { hud.update(dt, car, traffic); panel.update(); }
  composer.render();
  // adaptive resolution keeps slower GPUs playable
  frames++; ft += raw; if (ft > 2) { const fps = frames / ft; window.__fps = fps; if (document.visibilityState === 'visible' && !settled && ++slow > 1) { slow = 0; if (tried && fps < tried * 1.12) { ratio = best; settled = true; resize(); } else if (fps < 50 && ratio > 0.75) { best = ratio; tried = fps; ratio = Math.max(0.75, ratio * 0.75); resize(); } else settled = true; } frames = ft = 0; }
}
await status('Warming up the engine…'); await renderer.compileAsync(scene, camera); composer.render();
$('#loading').remove(); $('#start').hidden = false; $('#start').focus(); renderer.setAnimationLoop(frame);
if (import.meta.env.DEV) window.__game = { car, telemetry, tuning, traffic, setTime, props, scene, renderer, camera, start, advance, frame, surf, colliders, setCam: m => { camMode = m; snap = true; }, THREE, composer, sun, setRatio: r => { ratio = r; resize(); } };
