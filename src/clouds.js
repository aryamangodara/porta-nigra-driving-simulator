// Ray-marched clouds. Marching every pixel of every picture would be far too slow, so the whole sky is painted
// onto a round map, one small tile per picture. While one map is being painted, the last two are blended.
// The map holds light, not colour (r: sunlight, g: skylight, b: distance, a: cover), so the sky shader can tint it.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Q } from './quality.js';
const TILES = 8,
  WIND = [7, 3], // metres per second
  VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

// zenith in the middle of the map, horizon on its rim
const TO_MAP = `vec2 cloudUv(vec3 d) { float l = length(d.xz); return .5 + d.xz / max(l, 1e-5) * atan(l, max(d.y, 0.)) * .3183 * .985; }`;

/** 3D noise that repeats, painted once: r billowy shapes, g fine detail. */
function noise(renderer, n) {
  const rt = new THREE.WebGL3DRenderTarget(n, n, n, { depthBuffer: false }),
    t = rt.texture;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  const quad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { z: { value: 0 } },
      vertexShader: VERT,
      fragmentShader: `varying vec2 vUv; uniform float z;
      vec3 hash(vec3 p, float n) { p = mod(p, n); p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
      float worley(vec3 p, float n) { p *= n; vec3 i = floor(p), f = p - i; float d = 1.;
        for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int k = -1; k <= 1; k++) { vec3 o = vec3(x, y, k), q = o + hash(i + o, n) - f; d = min(d, dot(q, q)); }
        return 1. - sqrt(d); }
      float perlin(vec3 p, float n) { p *= n; vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.); float s = 0.;
        for (int k = 0; k < 8; k++) { vec3 o = vec3(k & 1, (k >> 1) & 1, k >> 2), w = mix(1. - u, u, o); s += w.x * w.y * w.z * dot(hash(i + o, n) * 2. - 1., f - o); }
        return s; }
      void main() { vec3 p = vec3(vUv, z);
        float a = perlin(p, 4.) + perlin(p, 8.) * .5 + perlin(p, 16.) * .25, w = worley(p, 4.) * .6 + worley(p, 8.) * .27 + worley(p, 16.) * .13;
        float g = clamp(a * .62 + .5, 0., 1.);
        gl_FragColor = vec4(clamp(mix(g, w, .5) * 1.15 - .06, 0., 1.), worley(p, 8.) * .55 + worley(p, 16.) * .3 + worley(p, 32.) * .15, 0., 1.); }`,
    }),
  );
  for (let i = 0; i < n; i++) {
    quad.material.uniforms.z.value = (i + 0.5) / n;
    renderer.setRenderTarget(rt, i);
    quad.render(renderer);
  }
  renderer.setRenderTarget(null);
  quad.material.dispose();
  quad.dispose();
  return t;
}

export class Clouds {
  constructor(renderer) {
    this.renderer = renderer;
    const size = Q.cloudMap;
    this.maps = [0, 1, 2].map(
      () => new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false }),
    );
    this.size = size;
    this.tile = 0;
    this.hurry = 0;
    this.t = 0;
    this.u = {
      tNoise: { value: noise(renderer, Q.cloudNoise) },
      sun: { value: new THREE.Vector3(0, 1, 0) },
      wind: { value: new THREE.Vector2() },
      cover: { value: 0.4 },
      thick: { value: 0.4 },
    };
    // shared with the sky; gloom: how much a closed cover greys the air below it
    this.look = { gloom: { value: 0 }, tA: { value: null }, tB: { value: null }, blend: { value: 1 } };
    this.quad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: this.u,
        depthTest: false,
        depthWrite: false,
        vertexShader: VERT,
        fragmentShader: `varying vec2 vUv; uniform highp sampler3D tNoise; uniform vec3 sun; uniform vec2 wind; uniform float cover, thick;
        const float R = 6.36e6, LOW = 1300.; const int N = ${Q.cloudSteps};
        float top() { return mix(3300., 2700., thick); }
        float shell(float y, float h) { float k = 2. * R * h + h * h, b = R * y; return k / (b + sqrt(b * b + k)); }
        // h: 0 at the flat base, 1 at the top of the layer
        float density(vec3 p, float h, bool fine) {
          vec3 q = p + vec3(wind.x, 0., wind.y);
          float field = texture(tNoise, vec3(q.xz / 26000., .37)).r, c = clamp(cover + (field - .5) * 1.5 * (1. - cover * .75), 0., 1.);
          float crown = mix(.3 + .7 * c, 1., cover * cover), shape = smoothstep(0., .1, h) * (1. - smoothstep(crown * .45, crown, h));
          h -= (texture(tNoise, vec3(q.xz / 3300., .71)).r - .35) * .75 * thick * thick; // hanging bellies
          crown = max(crown, .3); shape = smoothstep(0., .1, h) * (1. - smoothstep(crown * .45, crown, h));
          float d = texture(tNoise, q / 5200.).r * .72 + texture(tNoise, q / 1900.).r * .28, lim = mix(.77, .2, c);
          d = clamp((d - lim) / .17, 0., 1.) * shape;
          if (fine && d > 0.) d = clamp(d - (texture(tNoise, q / 900.).g * .62 + texture(tNoise, q / 290.).g * .38) * (1. - d * .8) * .62 * (1. - thick * .4), 0., 1.);
          return d; }
        float hg(float c, float g) { float k = 1. + g * g - 2. * g * c; return (1. - g * g) / (k * sqrt(k)); }
        void main() {
          vec2 e = (vUv - .5) / .985; float r = length(e), a = min(r * 3.14159265, 1.5707963); if (r > .515) { gl_FragColor = vec4(0.); return; }
          vec3 rd = vec3(e.x / max(r, 1e-5) * sin(a), max(cos(a), .0005), e.y / max(r, 1e-5) * sin(a));
          float T = top(), t0 = shell(rd.y, LOW), t1 = min(shell(rd.y, T), t0 + 14000.), dt = (t1 - t0) / float(N);
          float t = t0 + dt * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          float mu = dot(rd, sun), phase = mix(hg(mu, -.2), min(hg(mu, .65), 4.), .5), sigma = mix(.0042, .0085, thick), T1 = 1., far = 0.; vec2 light = vec2(0.);
          bool close = t0 < 24000.;
          for (int i = 0; i < N; i++) {
            vec3 p = rd * t; float alt = p.y + dot(p.xz, p.xz) / (2. * R), h = (alt - LOW) / (T - LOW), d = density(p, h, close);
            if (d > .004) {
              float tau = 0., s = 70.; vec3 l = p; // towards the sun
              for (int k = 0; k < 5; k++) { l += sun * s; tau += density(l, (l.y + dot(l.xz, l.xz) / (2. * R) - LOW) / (T - LOW), false) * s; s *= 1.75; }
              tau *= sigma; float lit = exp(-tau) * phase * 1.15 * (1. - .4 * exp(-d * 5.)) + .3 * exp(-tau * .3) + .09 * exp(-tau * .05), k = exp(-d * sigma * dt), w = T1 * (1. - k);
              light += w * vec2(lit * mix(1., .55, thick * thick), mix(.22 + .85 * h, 3.2 * h * h + .1, thick * thick)); far += w * t; T1 *= k; if (T1 < .015) break; }
            t += dt; }
          float cover1 = 1. - max(0., T1 - .02) / .98, haze = smoothstep(.012, .075, rd.y);
          gl_FragColor = vec4(light, cover1 > 0. ? far / 1000. : 0., cover1) * haze; }`,
      }),
    );
  }
  set(sun, cover, thick) {
    const u = this.u;
    if (u.cover.value === cover && u.thick.value === thick && u.sun.value.distanceTo(sun) < 1e-4) return;
    u.sun.value.copy(sun);
    u.cover.value = cover;
    u.thick.value = thick;
    this.look.gloom.value = THREE.MathUtils.smoothstep(cover, 0.6, 1) * thick;
    this.tile = 0;
    this.hurry = TILES * TILES; // new weather: paint one map quickly, then fade to it
  }
  paint() {
    const rt = this.maps[2],
      s = this.size / TILES,
      R = this.renderer,
      before = R.getRenderTarget();
    if (!this.tile) this.u.wind.value.set(WIND[0] * this.t, WIND[1] * this.t);
    rt.scissorTest = true;
    rt.scissor.set((this.tile % TILES) * s, Math.floor(this.tile / TILES) * s, s, s);
    R.setRenderTarget(rt);
    this.quad.render(R);
    R.setRenderTarget(before);
    if (++this.tile < TILES * TILES) return;
    this.tile = 0;
    this.maps.unshift(this.maps.pop()); // newest first
  }
  /** Paints everything at once; only while loading. */
  fill() {
    this.tile = 0;
    for (let i = 0; i < 2 * TILES * TILES; i++) this.paint();
    this.hurry = 0;
    this.share();
  }
  share() {
    this.look.tB.value = this.maps[0].texture;
    this.look.tA.value = this.maps[1].texture;
    if (!this.hurry) this.look.blend.value = this.tile / (TILES * TILES);
  }
  update(dt) {
    this.t += dt;
    for (let n = this.hurry ? Q.cloudRush : 1; n--;) {
      this.paint();
      if (this.hurry) this.hurry--;
    }
    this.share();
  }

  /** Replaces the flat clouds of three's Sky. */
  dress(sky) {
    const m = sky.material,
      f = m.fragmentShader,
      a = f.indexOf('// Volumetric Cloud Slab'),
      b = f.indexOf('gl_FragColor = vec4( texColor');
    if (a < 0 || b < 0) {
      console.warn('sky shader changed, keeping its own clouds');
      return;
    }
    Object.assign(m.uniforms, this.look);
    m.fragmentShader =
      `uniform sampler2D tA, tB; uniform float blend, gloom;\n${TO_MAP}\n` +
      f.slice(0, a) +
      `skyInscatter = mix(skyInscatter, vec3(.93, .98, 1.05) * dot(skyInscatter, vec3(.2, .7, .1)) * .6, gloom); texColor = mix(texColor, skyInscatter, gloom);
      if (direction.y > 0.) {
        vec2 cu = cloudUv(direction); vec4 cl = mix(texture2D(tA, cu), texture2D(tB, cu), blend);
        if (cl.a > .002) {
          float day = max(smoothstep(-.1, .02, vSunDirection.y), .03);
          vec3 sunC = vSunE * vSunFex * mix(.011, .028, smoothstep(0., .5, vSunDirection.y));
          vec3 amb = (vBetaR * (THREE_OVER_SIXTEENPI * 1.5) + vBetaM * ONE_OVER_FOURPI) / (vBetaR + vBetaMExt), ab = max(vec3(0.), vSunE * amb * (1. - Fex));
          vec3 col = (sunC * cl.r + (ab * sqrt(ab) * .04 + vec3(0., .0003, .00075)) * cl.g) * day; // premultiplied by cover
          float air = exp(-cl.b / cl.a * .028); // far clouds sink into the haze
          texColor = texColor * (1. - cl.a) + mix(skyInscatter * cl.a, col, air); } }
      ` +
      f.slice(b);
    m.needsUpdate = true;
  }
  /** Clouds in front of the stars, faintly lit by the moon and by the town below. */
  night() {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(1800, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: this.look,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.ZeroFactor, // the picture's alpha channel carries other data
        blendDstAlpha: THREE.OneFactor,
        vertexShader:
          'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w; }',
        fragmentShader: `varying vec3 vD; uniform sampler2D tA, tB; uniform float blend; ${TO_MAP}
          void main() { vec3 d = normalize(vD); vec2 cu = cloudUv(d); vec4 c = mix(texture2D(tA, cu), texture2D(tB, cu), blend);
            vec3 town = vec3(.034, .024, .017) * (1. - .6 * d.y); gl_FragColor = vec4(vec3(.034, .046, .075) * c.r + town * max(0., c.a - c.g * .5), c.a); }`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = -1;
    return m;
  }
}
