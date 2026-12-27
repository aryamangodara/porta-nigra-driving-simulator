// Post-processing: emissive-driven bloom, ambient occlusion, wet-road reflections, camera motion blur.
// The scene's alpha channel carries material data: a > 1 is emission strength, a < 1 is standing water.
import * as THREE from 'three';
import { Q } from './quality.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** Must run before any material compiles. */
export function patchShaders() {
  const tag = e => `#include <opaque_fragment>\n#ifdef OPAQUE\n  gl_FragColor.a = 1. + ${e};\n#endif`;
  for (const k of ['standard', 'physical']) THREE.ShaderLib[k].fragmentShader = THREE.ShaderLib[k].fragmentShader.replace('#include <opaque_fragment>', tag('max(totalEmissiveRadiance.r, max(totalEmissiveRadiance.g, totalEmissiveRadiance.b))') + '\n#ifdef WET_GROUND\n  gl_FragColor.a = 1. - .5 * wetPool;\n#endif');
  THREE.ShaderLib.basic.fragmentShader = THREE.ShaderLib.basic.fragmentShader.replace('#include <opaque_fragment>', tag('max(0., max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)) - 1.)'));
  // Sun shadows: sharp at the contact, softer the further away the blocker is. Probing the comparison
  // map at shallower depths estimates that distance; the receiver-plane slope keeps wide kernels free of acne.
  const C = THREE.ShaderChunk, src = C.shadowmap_pars_fragment, a = src.indexOf('shadow = ('), b = src.indexOf(') * 0.2;', a);
  if (a < 0 || b < 0) { console.warn('shadow shader changed, soft shadows off'); return; }
  C.shadowmap_pars_fragment = src.slice(0, a) + `
    vec3 sdx = dFdx(shadowCoord.xyz), sdy = dFdy(shadowCoord.xyz); float sdet = sdx.x * sdy.y - sdx.y * sdy.x;
    vec2 sg = abs(sdet) > 1e-14 ? vec2(sdy.y * sdx.z - sdx.y * sdy.z, sdx.x * sdy.z - sdy.x * sdx.z) / sdet : vec2(0.);
    #define SHTAP(o, dz) texture(shadowMap, vec3(shadowCoord.xy + (o), shadowCoord.z + clamp(dot(sg, o), -.006, .006) - (dz)))
    float far1 = 0., far2 = 0., far3 = 0.;
    for (int i = 0; i < ${Q.probes}; i++) { vec2 o = vogelDiskSample(i, ${Q.probes}, phi) * radius * 7.; far1 += 1. - SHTAP(o, .0022); far2 += 1. - SHTAP(o, .0087); far3 += 1. - SHTAP(o, .026); }
    vec2 pen = radius * (1.1 + (far1 * .45 + far2 * .7 + far3 * 1.1) * ${(4 / Q.probes).toFixed(1)});
    shadow = 0.; for (int i = 0; i < ${Q.shadowTaps}; i++) { vec2 o = vogelDiskSample(i, ${Q.shadowTaps}, phi) * pen; shadow += SHTAP(o, 0.); } shadow /= ${Q.shadowTaps}.;` + src.slice(b + 8);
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
  setCar(root) { this.maskScene = new THREE.Scene(); this.maskScene.matrixWorldAutoUpdate = false; this.maskScene.overrideMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false }); this.maskScene.children.push(root); /* the root stays parented to the real scene */ }
  constructor(camera) {
    super(); this.maskRT = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) }); this.camera = camera; this.ao = Q.ao; this.blur = 1; this.ssr = false; /* puddle reflections, switched on by rain */ this.prevVP = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.car = new THREE.Matrix4(); this.prevCar = new THREE.Matrix4(); this.fresh = true; this.dt = 1 / 60;
    this.aoRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGFormat, minFilter: THREE.LinearFilter, depthBuffer: false });
    const m = () => ({ value: new THREE.Matrix4() }), v2 = () => ({ value: new THREE.Vector2() });
    this.aoMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tDepth: { value: null }, invP: m(), px: v2(), proj: { value: 1 } }, vertexShader: VERT, fragmentShader: COMMON + `
      uniform float proj;
      void main(){
        vec2 c = (floor(vUv / px) + .5) * px; // exact texel centres, or flat ground bands
        vec3 p = vpos(c); float z = -p.z; if (z > 140.) { gl_FragColor = vec4(1., z, 0., 1.); return; }
        vec3 l = vpos(c - vec2(px.x, 0.)), r = vpos(c + vec2(px.x, 0.)), d = vpos(c - vec2(0., px.y)), u = vpos(c + vec2(0., px.y));
        vec3 dx = abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, dy = abs(d.z - p.z) < abs(u.z - p.z) ? p - d : u - p, n = normalize(cross(dx, dy));
        float R = 1.5, a = ign(gl_FragCoord.xy) * 6.2832, o = 0.; vec2 s = min(R * proj / z, .16) * vec2(px.x / px.y, 1.);
        for (int i = 0; i < 14; i++) { float k = (float(i) + .5) / 14., t = a + float(i) * 2.39996; vec3 v = vpos(c + vec2(cos(t), sin(t)) * k * s) - p; float q = dot(v, v); o += max(0., dot(v, n) - .012 - z * .0018) / (q + .02) * max(0., 1. - q / (R * R)); }
        gl_FragColor = vec4(mix(clamp(1. - o * .17, 0., 1.), 1., smoothstep(80., 140., z)), z, 0., 1.);
      }` });
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, tAO: { value: null }, tCar: { value: null }, invP: m(), P: m(), V: m(), invVP: m(), prevVP: m(), invCar: m(), prevCar: m(), px: v2(), apx: v2(), blur: { value: 0 }, aoK: { value: 1 }, ssr: { value: 1 } }, vertexShader: VERT, fragmentShader: COMMON + `
      uniform sampler2D tDiffuse, tAO, tCar; uniform mat4 P, V, invVP, prevVP, invCar, prevCar; uniform vec2 apx; uniform float blur, aoK, ssr;
      vec3 wpos(vec2 uv){ vec4 q = invVP * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2. - 1., 1.); return q.xyz / q.w; }
      float viewZ(float d){ vec2 q = (invP * vec4(0., 0., d * 2. - 1., 1.)).zw; return q.x / q.y; }
      bool onCar(vec2 uv){ float m = texture2D(tCar, uv).r; return m < 1. && abs(viewZ(m) - viewZ(texture2D(tDepth, uv).r)) < .06; }
      float occlusion(float z){ float s = 0., w = 0.; for (int i = -1; i <= 2; i++) for (int j = -1; j <= 2; j++) { vec2 q = texture2D(tAO, vUv + (vec2(i, j) - .5) * apx).rg; float k = exp(-abs(q.g - z) * 6. / (1. + z * .15)); s += q.r * k; w += k; } return w > .01 ? s / w : 1.; }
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
        if (aoK > 0. && d < 1.) col *= mix(1., occlusion(z), aoK * (1. - clamp(c0.a - 1., 0., 1.)));
        gl_FragColor = vec4(col, a);
      }` });
    this.quad = new FullScreenQuad(this.mat);
  }
  setSize(w, h) { this.w = w; this.h = h; this.maskRT.setSize(w, h); this.aoRT.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); }
  /** Call on camera cuts so one frame is not smeared across the map. */
  cut() { this.fresh = true; }
  render(renderer, writeBuffer, readBuffer) {
    const c = this.camera, u = this.mat.uniforms, o = this.aoMat.uniforms; this.vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); if (this.fresh) { this.prevVP.copy(this.vp); this.prevCar.copy(this.car); this.fresh = false; }
    o.tDepth.value = u.tDepth.value = readBuffer.depthTexture; o.invP.value.copy(c.projectionMatrixInverse); o.px.value.set(1 / this.w, 1 / this.h); o.proj.value = c.projectionMatrix.elements[5] * 0.5;
    if (this.ao) { this.quad.material = this.aoMat; renderer.setRenderTarget(this.aoRT); this.quad.render(renderer); }
    if (this.maskScene && this.blur) { const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(this.maskRT); renderer.clear(); renderer.render(this.maskScene, c); renderer.shadowMap.autoUpdate = au; }
    u.tCar.value = this.maskRT.depthTexture; u.tDiffuse.value = readBuffer.texture; u.tAO.value = this.aoRT.texture; u.invP.value.copy(c.projectionMatrixInverse); u.P.value.copy(c.projectionMatrix); u.V.value.copy(c.matrixWorldInverse); u.invVP.value.copy(this.vp).invert(); u.prevVP.value.copy(this.prevVP); u.invCar.value.copy(this.car).invert(); u.prevCar.value.copy(this.prevCar);
    u.px.value.copy(o.px.value); u.apx.value.set(1 / this.aoRT.width, 1 / this.aoRT.height); u.blur.value = this.blur * Math.min(2, 1 / 65 / Math.max(this.dt, 1 / 240)); u.aoK.value = +this.ao; u.ssr.value = +this.ssr;
    this.quad.material = this.mat; renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.render(renderer); this.prevVP.copy(this.vp); this.prevCar.copy(this.car);
  }
}
