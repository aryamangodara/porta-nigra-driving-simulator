// Fountain water: a rippling basin, spouts that arc into it, and the spray where they land.
import * as THREE from 'three';
import { LOW } from './quality.js';
import { rng } from './util.js';

/**
 * Adds the water to a fountain group. surface: flat geometry of the basin; level: height of the water;
 * jets: [{ from: [x, y, z], to: [x, z] }]. Returns the clock the caller has to advance.
 */
export function basinWater(g, night, { surface, level, jets }) {
  const time = { value: 0 },
    N = jets.length,
    hit = jets.map((j) => new THREE.Vector2(...j.to));
  const wm = new THREE.MeshStandardMaterial({ color: 0x2b4a48, roughness: 0.06, metalness: 0.1 });
  wm.onBeforeCompile = (s) => {
    s.uniforms.uT = time;
    s.uniforms.uHit = { value: hit };
    s.vertexShader =
      'varying vec2 vL;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position.xz;');
    s.fragmentShader =
      `varying vec2 vL; uniform float uT; uniform vec2 uHit[${N}];\n` +
      s.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `vec2 sl = vec2(0.); float foam = 0.; for (int i = 0; i < ${N}; i++) { vec2 d = vL - uHit[i]; float l = length(d) + .001; sl += d / l * cos(l * 26. - uT * 9.) * .3 * exp(-l * 1.5); foam += smoothstep(.34, .05, l); }
      sl += vec2(sin(vL.y * 9. + uT * 2.1), sin(vL.x * 8. - uT * 1.7)) * .05; normal = normalize((viewMatrix * vec4(normalize(vec3(-sl.x, 1., -sl.y)), 0.)).xyz); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8), min(foam, 1.) * .6); roughnessFactor += min(foam, 1.) * .5;`,
        )
        .replace(
          '#include <lights_physical_fragment>',
          '#include <lights_physical_fragment>\nmaterial.diffuseColor = diffuseColor.rgb;',
        );
  };
  wm.customProgramCacheKey = () => 'basin' + N;
  const water = new THREE.Mesh(surface, wm);
  water.position.y = level;
  water.receiveShadow = true;
  g.add(water);
  const jm = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { t: time, k: { value: 1 } },
    vertexShader:
      'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader:
      'varying vec2 vU; uniform float t, k; void main(){ float s = sin(vU.x * 38. - t * 22. + sin(vU.y * 12.) * 2.) * .5 + .5; gl_FragColor = vec4(vec3(.78, .86, .9) * k, .28 + .4 * s); }',
  });
  for (const { from, to } of jets) {
    const c = [],
      fall = from[1] - level;
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      c.push(
        new THREE.Vector3(
          from[0] + (to[0] - from[0]) * u,
          from[1] + 0.05 * u - (fall + 0.05) * u * u,
          from[2] + (to[1] - from[2]) * u,
        ),
      );
    }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), 20, 0.028, 8), jm));
  }
  const n = LOW ? 160 : 420,
    a = new Float32Array(n * 3),
    b = new Float32Array(n * 4),
    r = rng(8);
  for (let i = 0; i < n; i++) {
    const h = hit[i % N];
    a.set([h.x, level + 0.01, h.y], i * 3);
    const t = r() * 6.28,
      v = 0.25 + r() * 0.55;
    b.set([Math.cos(t) * v, 0.7 + r() * 1.1, Math.sin(t) * v, r()], i * 4);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(a, 3));
  sg.setAttribute('vel', new THREE.BufferAttribute(b, 4));
  g.add(
    new THREE.Points(
      sg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { t: time, k: jm.uniforms.k },
        vertexShader: `attribute vec4 vel; uniform float t; varying float a; void main(){ float u = fract(t * 2.2 + vel.w) * .42; vec3 p = position + vel.xyz * u; p.y -= 4.9 * u * u; a = p.y < ${level.toFixed(2)} ? 0. : 1.; vec4 v = viewMatrix * modelMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(26. / -v.z, 1., 7.); }`,
        fragmentShader:
          'varying float a; uniform float k; void main(){ if (length(gl_PointCoord - .5) > .5) discard; gl_FragColor = vec4(vec3(.85, .92, .95) * k, a * .55); }',
      }),
    ),
  );
  night.push((k) => (jm.uniforms.k.value = 1 - 0.65 * k));
  return time;
}
