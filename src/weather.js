// Weather typical of Trier, the live lookup, and falling rain / snow.
import * as THREE from 'three';
import { Q } from './quality.js';

// sun: share of direct light; cov/dens: clouds; fog: density; grey: how far the haze turns grey
export const WEATHERS = {
  clear: { name: 'Clear', sun: 1, cov: 0.38, dens: 0.45, fog: 0.00085, grey: 0, rain: 0, snow: 0 },
  sunny: { name: 'Sunny spells', sun: 0.92, cov: 0.6, dens: 0.6, fog: 0.001, grey: 0.15, rain: 0, snow: 0 },
  cloudy: { name: 'Overcast', sun: 0.22, cov: 0.93, dens: 0.9, fog: 0.0016, grey: 0.6, rain: 0, snow: 0 },
  rain: { name: 'Rain', sun: 0.16, cov: 0.95, dens: 0.95, fog: 0.0032, grey: 0.75, rain: 0.75, snow: 0 },
  storm: {
    name: 'Thunderstorm',
    sun: 0.07,
    cov: 1,
    dens: 1,
    fog: 0.0045,
    grey: 0.9,
    rain: 1,
    snow: 0,
    dark: 0.6,
    flash: true,
  },
  fog: {
    name: 'Moselle valley fog',
    sun: 0.12,
    cov: 1,
    dens: 1,
    fog: 0.014,
    grey: 0.95,
    rain: 0,
    snow: 0,
    solid: true,
  },
  snow: { name: 'Light snow', sun: 0.25, cov: 0.95, dens: 0.9, fog: 0.0042, grey: 0.85, rain: 0, snow: 1 },
};
/** WMO weather code -> one of the above. */
export const fromCode = (c) =>
  c >= 95
    ? 'storm'
    : (c >= 71 && c <= 77) || c === 85 || c === 86
      ? 'snow'
      : c >= 51
        ? 'rain'
        : c === 45 || c === 48
          ? 'fog'
          : c === 3
            ? 'sunny' // a grey sky takes the life out of the old town; Overcast stays one key press away
            : 'clear';
/** Current weather in Trier from Open-Meteo (free, no key); null when offline. */
export async function trierNow() {
  try {
    const r = await fetch(
        'https://api.open-meteo.com/v1/forecast?latitude=49.76&longitude=6.64&current=weather_code,temperature_2m',
        { signal: AbortSignal.timeout(5000), referrerPolicy: 'no-referrer' },
      ),
      c = (await r.json()).current;
    return Number.isFinite(c?.weather_code) ? { key: fromCode(c.weather_code), temp: c.temperature_2m } : null;
  } catch {
    return null;
  }
}

/** Snow lying on upward faces of roofs. */
export function snowCap(m, uSnow) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uSnow = uSnow;
    s.vertexShader =
      'varying float vUp;\n' +
      s.vertexShader.replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nvUp = normalize(mat3(modelMatrix) * objectNormal).y;',
      );
    s.fragmentShader =
      'varying float vUp; uniform float uSnow;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.74, .78, .84), smoothstep(.25, .75, abs(vUp)) * uSnow * .88);',
      );
  };
  m.customProgramCacheKey = () => 'snowcap';
  return m;
}

/** Slow drifting flakes, same wrap-around box as the rain. */
export class Snow {
  constructor(scene, n = Q.rain) {
    const seed = new Float32Array(n * 3).map(() => Math.random()),
      g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(seed, 3));
    this.u = {
      t: { value: 0 },
      amount: { value: 0 },
      cam: { value: new THREE.Vector3() },
      tint: { value: 1 },
      size: { value: 1 },
    };
    this.mesh = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        vertexShader: `uniform float t, size; uniform vec3 cam; varying float a; void main(){ vec3 B = vec3(34., 16., 34.), p = position * B; p.y -= t * (1. + .6 * position.x); p.x += sin(t * .7 + position.z * 40.) * .5 + t * .5; p.z += cos(t * .6 + position.x * 40.) * .5; p = mod(p - cam, B) - B * .5; a = 1. - smoothstep(9., 17., length(p.xz)); vec4 v = viewMatrix * vec4(p + cam, 1.); gl_Position = projectionMatrix * v; gl_PointSize = min(9. * size, size * (20. + 18. * position.z) / max(.6, -v.z)); }`,
        fragmentShader: `uniform float amount, tint; varying float a; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(tint), a * amount * .85 * (1. - smoothstep(.2, .5, d))); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  update(dt, amount, camera, night, ratio) {
    this.mesh.visible = amount > 0.01;
    this.u.amount.value = amount;
    this.u.t.value = (this.u.t.value + dt) % 3600;
    this.u.cam.value.copy(camera.position);
    this.u.tint.value = night ? 0.3 : 0.95;
    this.u.size.value = ratio * 1.6;
  }
}

/** Rain: line streaks in a box that wraps around the camera, stretched by the relative wind. */
export class Rain {
  constructor(scene, n = Q.rain) {
    const seed = new Float32Array(n * 6),
      end = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const s = [Math.random(), Math.random(), Math.random()];
      seed.set([...s, ...s], i * 6);
      end[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(seed, 3));
    g.setAttribute('tip', new THREE.BufferAttribute(end, 1));
    this.u = {
      fall: { value: 0 },
      amount: { value: 0 },
      cam: { value: new THREE.Vector3() },
      wind: { value: new THREE.Vector3() },
      tint: { value: new THREE.Color() },
    };
    this.mesh = new THREE.LineSegments(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        vertexShader: `attribute float tip; uniform float fall; uniform vec3 cam, wind; varying float a; void main(){ vec3 B = vec3(36., 18., 36.), p = position * B; p.y -= fall * (.85 + .3 * position.x); p = mod(p - cam, B) - B * .5; a = 1. - smoothstep(9., 18., length(p.xz)); p += cam + wind * tip; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
        fragmentShader: `uniform float amount; uniform vec3 tint; varying float a; void main(){ gl_FragColor = vec4(tint, a * amount * .3); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  update(dt, amount, camera, vx, vz, night) {
    this.mesh.visible = amount > 0.01;
    this.u.amount.value = amount;
    this.u.fall.value = (this.u.fall.value + dt * 9.5) % 3600;
    this.u.cam.value.copy(camera.position);
    this.u.wind.value.set(vx * 0.02, 0.32, vz * 0.02);
    this.u.tint.value.setScalar(night ? 0.22 : 0.85);
  }
}
