// Device tier. LOW is for phones and tablets; force it with ?mobile=1 or avoid it with ?mobile=0.
const q = new URLSearchParams(globalThis.location?.search ?? '').get('mobile'),
  nav = globalThis.navigator ?? {};
export const LOW =
  q != null
    ? q !== '0'
    : nav.maxTouchPoints > 0 &&
      (/Android|iPhone|iPad|Mobile/i.test(nav.userAgent ?? '') ||
        !!globalThis.matchMedia?.('(pointer: coarse)').matches);
export const Q = LOW
  ? {
      ratio: 1.25,
      pixels: 1.1e6,
      cloudMap: 512,
      cloudNoise: 48,
      cloudSteps: 26,
      cloudRush: 4,
      minRatio: 0.6,
      samples: 2,
      shadow: 2048,
      shadowR: 62,
      shadowTaps: 6,
      probes: 2,
      blurTaps: 7,
      ao: false,
      vol: 0,
      people: 26,
      particles: 220,
      decals: 260,
      birds: 10,
      tex: 512,
      facade: 512,
      trees: 115,
      parked: 95,
      traffic: 10,
      rain: 2200,
      lights: 2,
    }
  : {
      ratio: 1.5,
      pixels: 1.4e6,
      cloudMap: 1024,
      cloudNoise: 80,
      cloudSteps: 48,
      cloudRush: 8,
      minRatio: 0.75,
      samples: 4,
      shadow: 4096,
      shadowR: 105,
      shadowTaps: 14,
      probes: 4,
      blurTaps: 14,
      ao: true,
      vol: 20,
      people: 150,
      particles: 900,
      decals: 1500,
      birds: 34,
      tex: 1536,
      facade: 1024,
      trees: 240,
      parked: 170,
      traffic: 18,
      rain: 5200,
      lights: 4,
    };
