// Post-processing: emissive-driven bloom, ambient occlusion, wet-road reflections, camera motion blur.
// The scene's alpha channel carries material data: a > 1 is emission strength, a < 1 is standing water.
import * as THREE from 'three';
import { Q } from './quality.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** Must run before any material compiles. */
export function patchShaders() {
  const tag = (e) => `#include <opaque_fragment>\n#ifdef OPAQUE\n  gl_FragColor.a = 1. + ${e};\n#endif`;
  for (const k of ['standard', 'physical'])
    THREE.ShaderLib[k].fragmentShader = THREE.ShaderLib[k].fragmentShader.replace(
      '#include <opaque_fragment>',
      tag('max(totalEmissiveRadiance.r, max(totalEmissiveRadiance.g, totalEmissiveRadiance.b))') +
        '\n#ifdef WET_GROUND\n  gl_FragColor.a = 1. - .5 * wetPool;\n#endif',
    );
  THREE.ShaderLib.basic.fragmentShader = THREE.ShaderLib.basic.fragmentShader.replace(
    '#include <opaque_fragment>',
    tag('max(0., max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)) - 1.)'),
  );
  // Sun shadows: sharp at the contact, softer the further away the blocker is. Probing the comparison
  // map at shallower depths estimates that distance; the receiver-plane slope keeps wide kernels free of acne.
  const C = THREE.ShaderChunk,
    src = C.shadowmap_pars_fragment,
    a = src.indexOf('shadow = ('),
    b = src.indexOf(') * 0.2;', a);
  if (a < 0 || b < 0) {
    console.warn('shadow shader changed, soft shadows off');
    return;
  }
  C.shadowmap_pars_fragment =
    src.slice(0, a) +
    `
    vec3 sdx = dFdx(shadowCoord.xyz), sdy = dFdy(shadowCoord.xyz); float sdet = sdx.x * sdy.y - sdx.y * sdy.x;
    vec2 sg = abs(sdet) > 1e-14 ? vec2(sdy.y * sdx.z - sdx.y * sdy.z, sdx.x * sdy.z - sdy.x * sdx.z) / sdet : vec2(0.);
    #define SHTAP(o, dz) texture(shadowMap, vec3(shadowCoord.xy + (o), shadowCoord.z + clamp(dot(sg, o), -.006, .006) - (dz)))
    float far1 = 0., far2 = 0., far3 = 0.;
    for (int i = 0; i < ${Q.probes}; i++) { vec2 o = vogelDiskSample(i, ${Q.probes}, phi) * radius * 7.; far1 += 1. - SHTAP(o, .0022); far2 += 1. - SHTAP(o, .0087); far3 += 1. - SHTAP(o, .026); }
    vec2 pen = radius * (1.1 + (far1 * .45 + far2 * .7 + far3 * 1.1) * ${(4 / Q.probes).toFixed(1)});
    // fully lit or deep in shadow: the probes already know, and most of the picture is one or the other
    if (far1 + far2 + far3 < .001) shadow = 1.; else if (far1 + far2 + far3 > ${Q.probes * 3}. - .001) shadow = 0.; else {
    shadow = 0.; for (int i = 0; i < ${Q.shadowTaps}; i++) { vec2 o = vogelDiskSample(i, ${Q.shadowTaps}, phi) * pen; shadow += SHTAP(o, 0.); } shadow /= ${Q.shadowTaps}.; }` +
    src.slice(b + 8);
}

/** Bloom from emission only, plus extreme highlights such as the sun glinting on chrome. */
export function emissiveBloom(pass) {
  pass.materialHighPassFilter.fragmentShader = `uniform sampler2D tDiffuse; uniform float luminosityThreshold; varying vec2 vUv;
    void main() { vec4 t = texture2D(tDiffuse, vUv); float l = max(t.r, max(t.g, t.b)); float k = max(smoothstep(.3, 1.4, t.a - 1.), smoothstep(luminosityThreshold, luminosityThreshold * 1.6, l) * .4);
      gl_FragColor = vec4(min(t.rgb, vec3(14.)) * k, 1.); }`;
}

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const COMMON = `precision highp float; precision highp sampler2D; varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 invP; uniform vec2 px;
  vec3 vpos(vec2 uv){ vec4 q = invP * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2. - 1., 1.); return q.xyz / q.w; }
  float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }`;

export class FxPass extends Pass {
  /** The player's car is drawn alone into a depth mask, so only its exact outline is kept sharp. */
  setCar(root) {
    this.maskScene = new THREE.Scene();
    this.maskScene.matrixWorldAutoUpdate = false;
    this.maskScene.overrideMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
    this.maskScene.overrideMaterial.defines = { RIGID: '' };
    this.maskScene.children.push(root); /* the root stays parented to the real scene */
  }
  constructor(camera) {
    super();
    this.maskRT = new THREE.WebGLRenderTarget(1, 1, {
      depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
    });
    this.camera = camera;
    this.ao = Q.ao;
    this.blur = 1;
    this.ssr = false;
    /* puddle reflections, switched on by rain */ this.prevVP = new THREE.Matrix4();
    this.vp = new THREE.Matrix4();
    this.car = new THREE.Matrix4();
    this.prevCar = new THREE.Matrix4();
    this.fresh = true;
    this.dt = 1 / 60;
    this.aoRT = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    this.volRT = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    this.vol = Q.vol > 0;
    const m = () => ({ value: new THREE.Matrix4() }),
      v2 = () => ({ value: new THREE.Vector2() });
    this.aoMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { tDepth: { value: null }, tDiffuse: { value: null }, invP: m(), px: v2(), proj: { value: 1 } },
      vertexShader: VERT,
      fragmentShader:
        COMMON +
        `
      uniform float proj; uniform sampler2D tDiffuse; // r: occlusion, g: depth, b: light bounced from nearby surfaces, a: its warmth
      void main(){
        vec2 c = (floor(vUv / px) + .5) * px; // exact texel centres, or flat ground bands
        vec3 p = vpos(c); float z = -p.z; if (z > 90.) { gl_FragColor = vec4(1., z, 0., .5); return; } vec3 gi = vec3(0.);
        vec3 l = vpos(c - vec2(px.x, 0.)), r = vpos(c + vec2(px.x, 0.)), d = vpos(c - vec2(0., px.y)), u = vpos(c + vec2(0., px.y));
        vec3 dx = abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, dy = abs(d.z - p.z) < abs(u.z - p.z) ? p - d : u - p, n = normalize(cross(dx, dy));
        float R = 1.5, a = ign(gl_FragCoord.xy) * 6.2832, o = 0.; vec2 s = min(R * proj / z, .16) * vec2(px.x / px.y, 1.);
        for (int i = 0; i < 6; i++) { float k = (float(i) + .5) / 6., t = a + float(i) * 2.39996; vec3 v = vpos(c + vec2(cos(t), sin(t)) * k * s) - p; float q = dot(v, v); float w = max(0., dot(v, n) - .012 - z * .0018) / (q + .02) * max(0., 1. - q / (R * R)); o += w;
          vec2 far = c + vec2(cos(t + 1.), sin(t + 1.)) * k * s * 3.2; vec3 v2 = vpos(far) - p; float q2 = dot(v2, v2); gi += min(texture2D(tDiffuse, far).rgb, vec3(3.)) * max(0., dot(v2, n) * inversesqrt(q2 + .01) - .08) * max(0., 1. - q2 / (R * R * 14.)); }
        gi /= 6.; o *= 2.333; float gl = max(gi.r, max(gi.g, gi.b));
        gl_FragColor = vec4(mix(clamp(1. - o * .17, 0., 1.), 1., smoothstep(55., 90., z)), z, gl, .5 + .5 * (gi.r - gi.b) / (gl + 1e-4));
      }`,
    });
    this.mat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        tAO: { value: null },
        tCar: { value: null },
        tVol: { value: null },
        volK: { value: 0 },
        invP: m(),
        P: m(),
        V: m(),
        invVP: m(),
        prevVP: m(),
        invCar: m(),
        prevCar: m(),
        px: v2(),
        apx: v2(),
        blur: { value: 0 },
        aoK: { value: 1 },
        ssr: { value: 1 },
      },
      vertexShader: VERT,
      fragmentShader:
        COMMON +
        `
      uniform sampler2D tDiffuse, tAO, tCar, tVol; uniform float volK; uniform mat4 P, V, invVP, prevVP, invCar, prevCar; uniform vec2 apx; uniform float blur, aoK, ssr;
      vec3 wpos(vec2 uv){ vec4 q = invVP * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2. - 1., 1.); return q.xyz / q.w; }
      float viewZ(float d){ vec2 q = (invP * vec4(0., 0., d * 2. - 1., 1.)).zw; return q.x / q.y; }
      bool onCar(vec2 uv){ float m = texture2D(tCar, uv).r; return m < 1. && abs(viewZ(m) - viewZ(texture2D(tDepth, uv).r)) < .06; }
      vec3 fog3(float z){ vec3 s = vec3(0.); float w = 0.; for (int i = -1; i <= 2; i++) for (int j = -1; j <= 2; j++) { vec4 q = texture2D(tVol, vUv + (vec2(i, j) - .5) * apx); float k = exp(-abs(q.a - min(z, 95.)) * 2. / (1. + z * .12)) + 1e-4; s += q.rgb * k; w += k; } return s / w; }
      vec3 occlusion(float z){ vec3 s = vec3(0.); float w = 0.; for (int i = -1; i <= 2; i++) for (int j = -1; j <= 2; j++) { vec4 q = texture2D(tAO, vUv + (vec2(i, j) - .5) * apx); float k = exp(-abs(q.g - z) * 6. / (1. + z * .15)); s += q.rba * k; w += k; } return w > .01 ? s / w : vec3(1., 0., .5); }
      vec3 reflectWater(vec3 col, vec3 p, float wet){
        vec3 up = normalize((V * vec4(0., 1., 0., 0.)).xyz), e = normalize(p), r = reflect(e, up); float f = .04 + .96 * pow(1. - max(0., dot(-e, up)), 5.), st = .35, t = .15 + ign(gl_FragCoord.xy) * .3;
        for (int i = 0; i < 34; i++) { vec3 q = p + r * t; vec4 c = P * vec4(q, 1.); vec2 uv = c.xy / c.w * .5 + .5; if (c.w < 0. || uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) break;
          float dz = vpos(uv).z - q.z; if (dz > 0. && dz < .5 + st * 1.6) { for (int k = 0; k < 5; k++) { st *= .5; t += vpos(uv).z > (p + r * t).z ? -st : st; vec4 g = P * vec4(p + r * t, 1.); uv = g.xy / g.w * .5 + .5; }
            vec2 m = smoothstep(0., .08, uv) * (1. - smoothstep(.92, 1., uv)); return mix(col, min(texture2D(tDiffuse, uv).rgb, vec3(10.)) * f + col * .35, wet * m.x * m.y * min(1., f * 9.)); }
          st *= 1.13; t += st; }
        return col; }
      void main(){
        vec4 c0 = texture2D(tDiffuse, vUv); float d = texture2D(tDepth, vUv).r; vec3 p = vpos(vUv); float z = -p.z; vec3 col = c0.rgb;
        vec3 w = wpos(vUv), l = (invCar * vec4(w, 1.)).xyz; bool car = onCar(vUv); vec4 q = prevVP * vec4(car ? (prevCar * vec4(l, 1.)).xyz : w, 1.); vec2 vel = (vUv - (q.xy / q.w * .5 + .5)) * blur; if (q.w <= 0.) vel = vec2(0.);
        float len = length(vel); vel *= min(1., .055 / max(len, 1e-5)); float a = c0.a;
        if (len > px.x * .8) { vec3 s = col; float n = 1., j = ign(gl_FragCoord.xy) - .5; // the car stays sharp and never smears onto the street
          for (int i = 0; i < ${Q.blurTaps}; i++) { vec2 uv = vUv + vel * ((float(i) + .5 + j) / ${Q.blurTaps}. - .5); if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) continue; if (!car && onCar(uv)) continue; vec4 t = texture2D(tDiffuse, uv); s += min(t.rgb, vec3(24.)); a += t.a; n += 1.; } col = s / n; a /= n; }
        if (ssr > 0. && c0.a < .985 && d < 1.) col = reflectWater(col, p, clamp((1. - c0.a) * 2., 0., 1.));
        if (aoK > 0. && d < 1.) { vec3 k = occlusion(z); float e = aoK * (1. - clamp(c0.a - 1., 0., 1.)), b = (k.z - .5) * 2.; vec3 alb = col / (max(col.r, max(col.g, col.b)) + .22); col *= mix(1., k.x, e); col += alb * k.y * vec3(1., 1. - .35 * max(b, 0.) - .1 * max(-b, 0.), 1. - max(b, 0.)) * e * .62; }
        if (volK > 0.) col += fog3(d < 1. ? z : 95.) * volK;
        gl_FragColor = vec4(col, a);
      }`,
    });
    // light scattered by haze, mist and rain: sun shafts through the shadow map, headlight cones, lamp halos
    const LN = 6;
    this.lamps = Array.from({ length: LN }, () => new THREE.Vector4());
    this.sun = null;
    this.volMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDepth: { value: null },
        invP: m(),
        px: v2(),
        camW: m(),
        sunM: m(),
        tSun: { value: null },
        sunDir: { value: new THREE.Vector3(0, 1, 0) },
        sunCol: { value: new THREE.Color(0) },
        lampCol: { value: new THREE.Color(1, 0.62, 0.3) },
        lamps: { value: this.lamps },
        beamP: { value: [new THREE.Vector3(), new THREE.Vector3()] },
        beamD: { value: new THREE.Vector3(1, 0, 0) },
        beamI: { value: 0 },
        dens: { value: 0 },
        hazeY: { value: 0 },
      },
      vertexShader: VERT,
      fragmentShader:
        'precision highp sampler2DShadow;\n' +
        COMMON +
        `
      uniform mat4 camW, sunM; uniform sampler2DShadow tSun; uniform vec3 sunDir, sunCol, lampCol, beamD, beamP[2]; uniform vec4 lamps[${LN}]; uniform float beamI, dens, hazeY;
      void main(){
        vec3 p = vpos(vUv); float d = texture2D(tDepth, vUv).r, len = length(p); vec3 ro = (camW * vec4(0., 0., 0., 1.)).xyz, rd = normalize((camW * vec4(p, 0.)).xyz); if (d >= 1. || len > 95.) len = 95.; float zOut = d >= 1. ? 95. : min(-p.z, 95.);
        float n = ${Math.max(1, Q.vol)}.0, dt = len / n, j = ign(gl_FragCoord.xy), sunS = 0., bm = 0., T = 0.;
        for (float i = 0.; i < n; i++) { float t = (i + j) * dt; vec3 w = ro + rd * t; vec4 s = sunM * vec4(w, 1.); vec3 c = s.xyz / s.w; float lit = all(greaterThan(c.xy, vec2(0.))) && all(lessThan(c.xy, vec2(1.))) && c.z < 1. ? texture(tSun, vec3(c.xy, c.z - .0004)) : 1.;
          float h = exp(-max(0., w.y - hazeY) * .035), a = exp(-t * dens * 1.2); sunS += lit * h * a * dt;
          if (beamI > 0.) for (int k = 0; k < 2; k++) { vec3 v = w - beamP[k]; float q = length(v), cs = dot(v, beamD) / q; float e = smoothstep(.8, 1., cs); bm += e * e * a / (1.5 + q * q * .06) * dt; } }
        float g = .74, mu = dot(rd, sunDir), ph = .0796 * (1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5) + .035; vec3 o = sunCol * ph * sunS * dens + vec3(1., .93, .8) * bm * beamI * dens;
        for (int k = 0; k < ${LN}; k++) if (lamps[k].w > 0.) { vec3 q = lamps[k].xyz - ro; float b = dot(q, rd), h = sqrt(max(.04, dot(q, q) - b * b)); o += lampCol * lamps[k].w * dens * (atan((len - b) / h) + atan(b / h)) / h; }
        gl_FragColor = vec4(min(o, vec3(6.)), zOut); }`,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  setSize(w, h) {
    this.w = w;
    this.h = h;
    this.maskRT.setSize(w, h);
    this.aoRT.setSize(Math.ceil(w / 2.5), Math.ceil(h / 2.5));
    this.volRT.setSize(Math.ceil(w / 2.5), Math.ceil(h / 2.5));
  }
  /** Call on camera cuts so one frame is not smeared across the map. */
  cut() {
    this.fresh = true;
  }
  render(renderer, writeBuffer, readBuffer) {
    const c = this.camera,
      u = this.mat.uniforms,
      o = this.aoMat.uniforms;
    this.vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    if (this.fresh) {
      this.prevVP.copy(this.vp);
      this.prevCar.copy(this.car);
      this.fresh = false;
    }
    o.tDepth.value = u.tDepth.value = readBuffer.depthTexture;
    o.invP.value.copy(c.projectionMatrixInverse);
    o.px.value.set(1 / this.w, 1 / this.h);
    o.proj.value = c.projectionMatrix.elements[5] * 0.5;
    o.tDiffuse.value = readBuffer.texture;
    const volOn = this.vol && this.sun?.shadow.map?.depthTexture && this.volMat.uniforms.dens.value > 0;
    if (volOn) {
      const q = this.volMat.uniforms;
      q.tDepth.value = readBuffer.depthTexture;
      q.invP.value.copy(c.projectionMatrixInverse);
      q.px.value.copy(o.px.value);
      q.camW.value.copy(c.matrixWorld);
      q.sunM.value.copy(this.sun.shadow.matrix);
      q.tSun.value = this.sun.shadow.map.depthTexture;
      this.quad.material = this.volMat;
      renderer.setRenderTarget(this.volRT);
      this.quad.render(renderer);
    }
    u.tVol.value = this.volRT.texture;
    u.volK.value = +!!volOn;
    if (this.ao) {
      this.quad.material = this.aoMat;
      renderer.setRenderTarget(this.aoRT);
      this.quad.render(renderer);
    }
    if (this.maskScene && this.blur) {
      const au = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(this.maskRT);
      renderer.clear();
      renderer.render(this.maskScene, c);
      renderer.shadowMap.autoUpdate = au;
    }
    u.tCar.value = this.maskRT.depthTexture;
    u.tDiffuse.value = readBuffer.texture;
    u.tAO.value = this.aoRT.texture;
    u.invP.value.copy(c.projectionMatrixInverse);
    u.P.value.copy(c.projectionMatrix);
    u.V.value.copy(c.matrixWorldInverse);
    u.invVP.value.copy(this.vp).invert();
    u.prevVP.value.copy(this.prevVP);
    u.invCar.value.copy(this.car).invert();
    u.prevCar.value.copy(this.prevCar);
    u.px.value.copy(o.px.value);
    u.apx.value.set(1 / this.aoRT.width, 1 / this.aoRT.height);
    u.blur.value = this.blur * Math.min(2, 1 / 65 / Math.max(this.dt, 1 / 240));
    u.aoK.value = +this.ao;
    u.ssr.value = +this.ssr;
    this.quad.material = this.mat;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
    this.prevVP.copy(this.vp);
    this.prevCar.copy(this.car);
  }
}

/** Colour grading in the final pass, after tone mapping: lift, gain, contrast, saturation, split tone, vignette, grain. */
export function gradePass(pass) {
  const u = {
      gLift: new THREE.Color(0, 0, 0),
      gGain: new THREE.Color(1, 1, 1),
      gShadow: new THREE.Color(0, 0, 0),
      gHigh: new THREE.Color(0, 0, 0),
      gCon: 1,
      gSat: 1,
      gVig: 0.2,
      gT: 0,
    },
    U = {};
  for (const k in u) U[k] = pass.uniforms[k] = { value: u[k] };
  const f = pass.material.fragmentShader;
  pass.material.fragmentShader = f
    .replace(
      'varying vec2 vUv;',
      'varying vec2 vUv; uniform vec3 gLift, gGain, gShadow, gHigh; uniform float gCon, gSat, gVig, gT;',
    )
    .replace(
      /\}\s*$/,
      `
      vec3 g = clamp(gl_FragColor.rgb, 0., 1.); g = g * gGain + gLift * (1. - g); g = mix(g, g * g * (3. - 2. * g), gCon - 1.);
      float y = dot(g, vec3(.2126, .7152, .0722)); g += gShadow * (1. - smoothstep(0., .5, y)) + gHigh * smoothstep(.45, 1., y); g = mix(vec3(y), g, gSat);
      vec2 q = vUv - .5; g *= 1. - gVig * smoothstep(.12, .62, dot(q, q) * 1.35); g += (fract(sin(dot(gl_FragCoord.xy + gT, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .012;
      gl_FragColor = vec4(g, 1.); }`,
    );
  pass.material.needsUpdate = true;
  const G = (lift, gain, sh, hi, con, sat, vig) => ({ lift, gain, sh, hi, con, sat, vig });
  const LOOK = [
      G([0.005, 0.008, 0.014], [1.03, 1.015, 0.985], [-0.006, 0, 0.012], [0.012, 0.006, -0.01], 1.22, 1.1, 0.16),
      G([0.012, 0.004, 0.008], [1.05, 0.995, 0.93], [-0.004, -0.002, 0.018], [0.025, 0.008, -0.022], 1.28, 1.12, 0.24),
      G([0.002, 0.004, 0.012], [1, 1, 1.03], [-0.004, 0, 0.012], [0.015, 0.004, -0.01], 1.25, 1.06, 0.3),
    ],
    WET = G([0.006, 0.01, 0.014], [0.97, 1, 1.02], [-0.004, 0.002, 0.008], [0, 0, 0.004], 1.12, 0.86, 0.24),
    SNOW = G([0.012, 0.016, 0.022], [0.99, 1.01, 1.03], [0, 0.004, 0.012], [0, 0, 0], 1.08, 0.88, 0.16);
  return (dt, time, wet, snow) => {
    const a = LOOK[time],
      k = 1 - Math.exp(-dt * 2.5),
      v = (f2, i2) => {
        let q = i2 == null ? a[f2] : a[f2][i2];
        const m = (o, w) => (q += ((i2 == null ? o[f2] : o[f2][i2]) - q) * w);
        m(WET, wet * (time === 2 ? 0.35 : 0.8));
        m(SNOW, snow * 0.8);
        return q;
      };
    for (const [n, f2] of [
      ['gLift', 'lift'],
      ['gGain', 'gain'],
      ['gShadow', 'sh'],
      ['gHigh', 'hi'],
    ]) {
      const c = U[n].value;
      c.r += (v(f2, 0) - c.r) * k;
      c.g += (v(f2, 1) - c.g) * k;
      c.b += (v(f2, 2) - c.b) * k;
    }
    for (const [n, f2] of [
      ['gCon', 'con'],
      ['gSat', 'sat'],
      ['gVig', 'vig'],
    ])
      U[n].value += (v(f2) - U[n].value) * k;
    U.gT.value = (U.gT.value + 7.13) % 289;
  };
}
