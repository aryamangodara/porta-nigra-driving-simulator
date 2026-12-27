# Porta Nigra Drive

A browser driving simulator set in the centre of Trier, Germany, around the Roman Porta Nigra. Built with Three.js; no game engine and no image or model files.

## Run

```bash
npm install
npm run dev
```

Open the address it prints. `npm run build` writes a static site to `dist/`.

## Controls

| Key | Action |
| --- | --- |
| W A S D / arrows | Drive (hold S at standstill to reverse) |
| Space | Handbrake |
| C | Camera: chase, far, bonnet, bumper |
| T | Afternoon, golden hour, night |
| L / H | Headlights / horn |
| R | Back to the nearest road |
| P / M | Pause / mute |
| Mouse drag | Look around |

Gamepads work too: left stick, triggers, A for handbrake, B for horn.

## What is real and what is not

- Streets, one-way directions, lanes, building footprints, storey counts, traffic lights and many trees come from OpenStreetMap (about 900 x 800 m).
- The Porta Nigra is modelled by hand on its mapped outline, with both gateways open to drive through.
- Facades, shop names, parked cars, lamps and the avenue trees are generated. The ground is flat.

## Code

| File | Purpose |
| --- | --- |
| `src/porta.js` | The gate |
| `src/city.js` | Ground, kerbs, markings, buildings |
| `src/props.js` | Trees, lamps, signals, parked cars |
| `src/cars.js` | Car bodies and paint shader |
| `src/physics.js` | Tyres, gearbox, suspension, collisions |
| `src/traffic.js` | AI traffic |
| `src/textures.js` | Procedural textures |
| `tools/build-map.mjs` | Converts an Overpass export into `public/data/map.json` |

## Data licence

`public/data/map.json` is derived from OpenStreetMap, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).
