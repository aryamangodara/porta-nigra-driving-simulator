# Porta Nigra Drive

[![Deploy](https://github.com/aryamangodara/porta-nigra-driving-simulator/actions/workflows/deploy.yml/badge.svg)](https://github.com/aryamangodara/porta-nigra-driving-simulator/actions/workflows/deploy.yml)

Created by **[Aryaman Godara](https://github.com/aryamangodara)**.

A browser driving simulator set in Trier, Germany, around the Roman Porta Nigra, the Hauptmarkt, the cathedral and the Hauptbahnhof. Built with Three.js; no game engine and no image or model files. People move with animation clips by [Quaternius](https://quaternius.com/) (CC0).

**Play it:** https://aryamangodara.github.io/porta-nigra-driving-simulator/

![The Porta Nigra from the city side](docs/images/porta-nigra.jpg)

| Hauptmarkt | Trier Cathedral | Porta Nigra at night |
| --- | --- | --- |
| ![Hauptmarkt with the fountain and market stalls](docs/images/hauptmarkt.jpg) | ![Cathedral square](docs/images/dom.jpg) | ![The gate floodlit at night](docs/images/night.jpg) |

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
| J | Next sight: Porta Nigra, Hauptmarkt, cathedral, Hauptbahnhof |
| B | Motion blur on / off |
| P / M | Pause / mute |
| Esc | Back to the main menu |
| Mouse drag | Look around |

On phones and tablets the car drives itself forward in easy mode: tap an arrow to set off, steer with the two arrows, hold Brake to stop and keep holding to reverse. It slows for bends, walls and traffic. Menu > Controls switches to manual steering and pedals.

PCs get the full graphics, phones a lighter version (`src/quality.js`). `?mobile=1` or `?mobile=0` in the address forces either.

Gamepads work too: left stick, triggers, A for handbrake, B for horn, X or RB for boost.

## What is real and what is not

- Streets, one-way directions, lanes, building footprints, storey counts, traffic lights and many trees come from OpenStreetMap (about 800 x 535 m drivable). So do shop names, walls, fences, benches, bus stops, tracks and platforms.
- Ground heights come from the state survey's laser scan, so the city side of the Porta Nigra lies lower than the road side.
- The Porta Nigra and its square, the Hauptmarkt with the Petrusbrunnen, the cathedral, the Liebfrauenkirche and the Hauptbahnhof with its square are modelled by hand on their mapped outlines, with photos as reference. They are close, not survey-exact.
- Facades, sign designs, parked cars, people, market stalls, lamps and the avenue trees are generated. The train, buses and taxis are generic.
- The clocks show the real time in Trier, whatever time of day the game has.
- Bollard positions are real. In the game all of them are retractable and open for any car.
- Where the map ends, police roadblocks close the streets, and only police stand behind them. Those are invented.

## Weather

The game starts with Trier's current weather from [Open-Meteo](https://open-meteo.com/) (CC BY 4.0); the request contains only the town's coordinates. Offline it starts clear. Puddles appear only in rain and storms. Weather does not change grip.

## Handling

The car is rear-wheel drive. Below the slip-angle threshold it grips; above it, or with the handbrake, it enters a drift state with less rear grip and a counter-steer assist. Each wheel casts a ray down to the ground and has its own spring and damper, and the resulting wheel loads set the available tyre grip.

All variables live in `src/tuning.js` and can be changed live with G. Changes are saved in the browser. Yards count as gravel, streets and squares as asphalt.

Telemetry is sampled 20 times a second (last ten minutes, exportable as CSV) and includes speed, slip angle, surface and spinouts. A spinout is logged when the car was going forwards and turns past 100° while still moving.

`npm test` drives the controller through standard manoeuvres without a browser.

## Code

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before changing anything larger. It covers conventions, the terrain system, rendering, adding landmarks and rebuilding the data.

| Files in `src/` | Purpose |
| --- | --- |
| `main.js` | Start-up, input, camera, time of day, frame loop |
| `city.js`, `facades.js`, `details.js`, `props.js` | Ground and buildings; window and shutter depth; shop signs, walls and benches; trees, lamps, signals and parked cars |
| `porta.js`, `plaza.js` | The gate and its square |
| `market.js`, `dom.js`, `station.js`, `station-square.js` | Hauptmarkt; cathedral and Liebfrauenkirche; Hauptbahnhof; its square with the street clock and Haus Michelle |
| `trier-time.js` | The time in Trier for every clock |
| `border.js` | Police roadblocks at the edge of the map |
| `terrain.js` | Ground heights |
| `decals.js`, `particles.js`, `pigeons.js` | Road wear and poster columns; smoke, spray and sparks; birds |
| `bus.js` | City buses at the station |
| `clouds.js` | Ray-marched clouds |
| `shadows.js`, `reflections.js` | Reuses the shadows of everything that stands still; the town mirrored in the car |
| `people.js`, `body.js`, `traffic.js` | Crowd and cafés; the shape of a person; AI cars |
| `cars.js`, `physics.js`, `tuning.js` | Car bodies; handling and collisions; handling variables |
| `bollards.js`, `bollard-logic.js` | Retractable bollards: looks and lights; when they open |
| `assist.js`, `touch.js` | Easy mode; on-screen controls |
| `post.js`, `textures.js`, `weather.js`, `quality.js` | Post-processing; generated textures; weather; PC and phone settings |
| `hud.js`, `panel.js`, `telemetry.js`, `audio.js` | Dials and map; tuning panel; logging; sound |
| `parts.js`, `util.js` | Geometry and maths helpers |

`npm run perf` is the speed test: it plays the built game in Google Chrome for about two and a half minutes (a full drive from the Hauptmarkt to the Hauptbahnhof, dense crowds, drifts and crashes, rainy nights) and fails if it lags, freezes, throws an error or gets too heavy. `npm run perf -- --only=crowd` runs just the drives with that word in their name. Close other tabs with the game first. Run it before every release.

`npm run format` formats the code with Prettier; `npm run check` only reports. Run `npm run format` and `npm test` before committing.

## Project documents

[Architecture](docs/ARCHITECTURE.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

## Licence

© 2026 Aryaman Godara. All rights reserved. You can read the code and play the game, but not reuse or republish it without permission; see [LICENSE](LICENSE).

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) ([ODbL](https://opendatacommons.org/licenses/odbl/1-0/)). Terrain © [GeoBasis-DE / LVermGeoRP](https://lvermgeo.rlp.de/) ([dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0)), modified. Details are in the [third-party notices](THIRD_PARTY_NOTICES.md).
