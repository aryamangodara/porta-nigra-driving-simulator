# Porta Nigra Drive

A browser driving simulator set in Trier, Germany, from the Roman Porta Nigra to the Hauptbahnhof. Built with Three.js; no game engine and no image or model files.

## Run

```bash
npm install
npm run dev
```

Open the address it prints. `npm run build` writes a static site to `dist/`. Every push to `main` is tested, built and published to the live site by `.github/workflows/deploy.yml`.

## Controls

| Key | Action |
| --- | --- |
| W A S D / arrows | Drive (hold S at standstill to reverse) |
| Space | Handbrake (flick it with steering to start a drift) |
| Shift | Boost (fills while drifting) |
| G | Tuning sliders and telemetry |
| C | Camera: chase, far, bonnet, bumper |
| T | Afternoon, golden hour, night |
| N | Weather: clear, overcast, rain, thunderstorm, valley fog, light snow |
| L / H | Headlights / horn |
| R | Back to the nearest road |
| J | Jump between the Porta Nigra and the Hauptbahnhof |
| B | Motion blur on / off |
| P / M | Pause / mute |
| Mouse drag | Look around |

On phones and tablets, on-screen controls appear: drag on the left to steer, pedals on the right, everything else under Menu. Mobile devices also get lighter graphics (`src/quality.js`); `?mobile=1` or `?mobile=0` in the address forces either mode.

Gamepads work too: left stick, triggers, A for handbrake, B for horn, X or RB for boost.

## What is real and what is not

- Streets, one-way directions, lanes, building footprints, storey counts, traffic lights and many trees come from OpenStreetMap (about 800 x 535 m drivable). So do shop names, walls, fences, benches, bus stops, tracks and platforms.
- The Porta Nigra is modelled by hand on its mapped outline, with both gateways open to drive through.
- The Hauptbahnhof is modelled by hand from photos of the 1953 building, on its mapped outline. The train, buses and taxis are generic.
- Facades, sign designs, parked cars, lamps and the avenue trees are generated. The ground is flat.

## Weather

The game starts with Trier's current weather from [Open-Meteo](https://open-meteo.com/) (CC BY 4.0); the request contains only the town's coordinates. Offline it starts clear. Puddles appear only in rain and storms. Weather does not change grip.

## Handling

The car is rear-wheel drive. Below the slip-angle threshold it grips; above it, or with the handbrake, it enters a drift state with less rear grip and a counter-steer assist. Each wheel casts a ray down to the ground and has its own spring and damper, and the resulting wheel loads set the available tyre grip.

All variables live in `src/tuning.js` and can be changed live with G. Changes are saved in the browser. Yards count as gravel, streets and squares as asphalt.

Telemetry is sampled 20 times a second (last ten minutes, exportable as CSV) and includes speed, slip angle, surface and spinouts. A spinout is logged when the car was going forwards and turns past 100° while still moving.

`npm test` drives the controller through standard manoeuvres without a browser.

## Code

| File | Purpose |
| --- | --- |
| `src/porta.js` | The gate |
| `src/city.js` | Ground, kerbs, markings, buildings |
| `src/station.js` | Hauptbahnhof, tracks, platforms, train, buses |
| `src/details.js` | Shop signs, walls, fences, street furniture, lane arrows |
| `src/post.js` | Emissive bloom, ambient occlusion, puddle reflections (rain only), motion blur, soft shadows |
| `src/weather.js` | Weather types, live lookup, rain and snow |
| `src/quality.js`, `src/touch.js` | Mobile graphics settings, touch controls |
| `src/props.js` | Trees, lamps, signals, parked cars |
| `src/cars.js` | Car bodies and paint shader |
| `src/physics.js` | Drift controller, suspension, collisions |
| `src/tuning.js` | Handling variables and ranges |
| `src/telemetry.js`, `src/panel.js` | Logging, tuning panel |
| `src/traffic.js` | AI traffic |
| `src/textures.js` | Procedural textures |
| `tools/build-map.mjs` | Converts an Overpass export into `public/data/map.json` |

## Data licence

`public/data/map.json` is derived from OpenStreetMap, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).
