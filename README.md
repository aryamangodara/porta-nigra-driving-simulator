# Porta Nigra Drive

[![Deploy](https://github.com/aryamangodara/porta-nigra-driving-simulator/actions/workflows/deploy.yml/badge.svg)](https://github.com/aryamangodara/porta-nigra-driving-simulator/actions/workflows/deploy.yml)

Created by **[Aryaman Godara](https://github.com/aryamangodara)**.

A browser driving simulator set in Trier, Germany, around the Roman Porta Nigra, the Hauptmarkt, the cathedral and the Hauptbahnhof, up to the university, and over the Mosel on the Römerbrücke to the Westbahnhof. Built with Three.js; no game engine and no image or model files. People move with animation clips by [Quaternius](https://quaternius.com/) (CC0).

**Play it:** https://aryamangodara.github.io/porta-nigra-driving-simulator/

![The Porta Nigra from the city side](docs/images/porta-nigra.jpg)

| Hauptmarkt | Trier Cathedral | Porta Nigra at night |
| --- | --- | --- |
| ![Hauptmarkt with the fountain and market stalls](docs/images/hauptmarkt.jpg) | ![Cathedral square](docs/images/dom.jpg) | ![The gate floodlit at night](docs/images/night.jpg) |

| Römerbrücke and Mosel | Georgsbrunnen | Westbahnhof |
| --- | --- | --- |
| ![The Roman bridge mirrored in the Mosel](docs/images/mosel.jpg) | ![The fountain of Saint George on the Kornmarkt](docs/images/georgsbrunnen.jpg) | ![The old station building of the Westbahnhof](docs/images/westbahnhof.jpg) |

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
| T | Afternoon, golden hour, night (starts with the sky over Trier right now) |
| N | Weather: clear, overcast, rain, thunderstorm, valley fog, light snow |
| L / H | Headlights / horn |
| R | Back to the nearest road |
| K | City map: sights, streets already driven, a marker of your own; a click on the small map opens it too |
| J | Next sight: Porta Nigra, Hauptmarkt, cathedral, Hauptbahnhof, Kornmarkt, Römerbrücke, Westbahnhof, university |
| F | Photo mode: drag to turn, scroll to zoom, W A S D to move, Q / E for the height, F again to save the picture |
| B | Motion blur on / off |
| P or Esc | Pause screen, and back to the drive; Esc closes the tuning panel first |
| M | Mute |
| Mouse drag | Look around |

Driving to one of the sights earns its stamp and a short fact. After a start or a jump with J, a stamp needs 40 m of driving. The stamps are behind "Sights" on the start and pause screens and stay in the browser.

On phones and tablets the car drives itself forward in easy mode: tap an arrow to set off, steer with the two arrows, hold Brake to stop and keep holding to reverse. It slows for bends, walls and traffic. Menu > Controls switches to manual steering and pedals.

"Settings" on the start and pause screens and in the phone menu keep the volume, camera, motion blur, size of the display, picture, time of day, weather and controls in the browser. M, C and B save too; T and N change only the running drive. With `?perf` all of them are ignored.

PCs get the full graphics, phones a lighter version (`src/quality.js`). `?mobile=1` or `?mobile=0` in the address forces either.

The game speaks English and German. It follows the browser; the list on the start screen or `?lang=de` changes it.

An unfinished drive stays in the browser for a week: the start screen offers to continue it, and its time goes on with the first touch of the controls. So a best time may come from a drive with breaks.

`?from=whatsapp` (any short word) tells the visit counter where a link was shared. `?beat=3:42&start=uni` opens the game with a time to beat; `start` is `porta`, `uni` or `station` (`dom` works in older links). The share buttons at the finish make such links themselves.

**Install and play offline:** from the second visit on the game opens without a connection, and browsers offer to install it. New versions wait for a press on "Update" on the start screen.

**Languages:** English and German. French is written (`src/lang/fr.js`) but not offered yet: first somebody who speaks it at home has to play the game once from start to finish. With `npm run dev` it is in the language menu, or open `?lang=fr`. To release it, move its line in `src/lang.js` from `DRAFTS` to `LANGS`.

**Your car:** eight colours and a number plate of your own (`TR`, one or two letters, up to four digits), in the menu and in the pause window. Both stay in the browser. Combinations with a Nazi meaning are refused.

**Weather and grip:** wet streets leave 86 % of the grip, snow 66 %, cobbles a little less. The grip changes as slowly as the streets get wet, dry or white. Clear weather is the fastest for a best time. It can be switched off in the settings, and is off by default in easy driving on phones. The drive of the day is always dry.

**Drift points:** angle (10 to 60 degrees) × speed (m/s) × 0.5 per second of sliding. A new slide within 2 seconds counts double, then three times, up to five. A hit or a spin loses the slide. Circles on one spot are worth half after 15 s and nothing after 30 s. With changed handling no best drift is kept.

**Best drive:** the next timed run from the same start shows the best one so far as a blue, see-through car, with the difference in seconds beside the time. A switch in the settings hides it. Free drives, drives that were continued later and drives over 20 minutes are not recorded.

**Taxi:** five guests, 400 m to 1.8 km each, the university only as the last ride. The fare is 4 € plus 2 € for each started 100 m of the shortest legal way. The tip starts at half the fare and falls with bumps and with time beyond 30 km/h; being put back on the road costs 3 €.

**Drive of the day:** every day has one destination and one start, the same for everyone and worked out from the date in Trier, without a server. `?day=2027-01-03&beat=2:41` opens the drive of that day; past days can be driven, but do not count for the days in a row.

The whole game can be played with a gamepad. Names as on an Xbox controller:

| Button | While driving | In menus and windows |
| --- | --- | --- |
| Left stick | Steer | Move the choice |
| Right stick | Look around | Scroll |
| RT / LT | Accelerate / brake | Zoom on the map |
| A | Handbrake | Press |
| B | Horn | Back |
| X or RB | Boost | |
| Y | Camera | |
| LB | Lights | |
| View | City map | Close the map |
| Menu | Pause | Go on driving |
| D-pad | Up: photo mode, down: back to the road, left: time of day, right: weather | Move the choice |

In photo mode the left stick moves, the right stick turns, the triggers zoom, A saves the picture and B goes back.

## What is real and what is not

- Streets, one-way directions, lanes, building footprints, storey counts, traffic lights and many trees come from OpenStreetMap (about 0.85 square kilometres, from the Hauptbahnhof to the Westbahnhof). So do shop names, walls, fences, benches, bus stops, tracks and platforms.
- The road up to the university is condensed: two dull stretches of the real 3.7 km are left out. All side roads are closed. The campus buildings stand on their real outlines and heights; their facades are modelled freely after the originals.
- Ground heights come from the state survey's laser scan, so the city side of the Porta Nigra lies lower than the road side.
- The Porta Nigra and its square, the Hauptmarkt with the Petrusbrunnen, the cathedral, the Liebfrauenkirche and the Hauptbahnhof with its square, the Georgsbrunnen, the Römerbrücke, the old cranes and the Westbahnhof are modelled by hand on their mapped outlines, with photos as reference. They are close, not survey-exact.
- Facades, sign designs, parked cars, people, market stalls, lamps and the avenue trees are generated. The train, buses and taxis are generic.
- The Mosel lies at its real level. Its waves, the boat and the woods on the hills are generated.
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
| `kornmarkt.js`, `bridge.js`, `cranes.js`, `westbahnhof.js` | Georgsbrunnen; Römerbrücke and railway flyover; the two river cranes; Westbahnhof and Trier West |
| `campus.js`, `campus-walls.js`, `campus-plan.js`, `mensa.js` | University: buildings and Forum; storeys and windows; car parks and trees; Mensa and Audimax |
| `monument.js`, `lookout.js` | On the Römerbrücke: pillars, crucifix and Saint Nicholas; the balcony with the bronze block and the plaque |
| `arrival.js`, `parking.js`, `finale.js`, `brand.js` | End of the drive: parked or not, the parking space, congratulations, credits and sharing; the Godara emblem |
| `city-map.js`, `map-picture.js`, `driven.js` | The big map; the town from above, for both maps; which streets have been driven |
| `gamepad.js`, `pad-menu.js` | What a gamepad says; moving through windows with it |
| `hints.js`, `routes.js` | Help after a long search; distances along the streets |
| `drift.js` | Points for sliding |
| `offline/` | Keeps the game in the browser, so that it opens without a connection; the button for a new version |
| `plate.js`, `garage.js` | Colours and number plate of the player's car, and the window to choose them |
| `ghost.js` | The best drive from each start, written down and driven again by a see-through car |
| `taxi.js` | Taxi shifts: guests, fares, tips and the states of a ride |
| `goals.js` | The drive of the day: destinations, the rule that picks one, days in a row |
| `resume.js` | The unfinished drive, kept in the browser |
| `sights.js`, `photo.js` | The sights with their stamps and facts; photo mode |
| `river.js`, `landscape.js` | The Mosel with its reflections and the boat; hills, woods and far houses |
| `places.js`, `area.js` | Fixed points and bridges shared with the map tools; the outline of the drivable area |
| `signs.js` | Which wall carries which shop sign |
| `tracks.js`, `spouts.js` | Rails, platforms, masts and trains; fountain water |
| `trier-time.js` | The time in Trier for every clock, and the sky that fits it |
| `lang.js`, `lang/` | Languages: choosing and switching; the texts of each language |
| `border.js` | Police roadblocks at the edge of the map |
| `terrain.js` | Ground heights |
| `decals.js`, `particles.js`, `pigeons.js` | Road wear and poster columns; smoke, spray and sparks; birds |
| `bus.js` | City buses at the station |
| `clouds.js` | Ray-marched clouds |
| `shadows.js`, `reflections.js`, `cull.js` | Reuses the shadows of everything that stands still; the town mirrored in the car; tiles and drawing distance |
| `people.js`, `body.js`, `traffic.js` | Crowd and cafés; the shape of a person; AI cars |
| `player-car.js`, `player-body.js`, `player-paint.js` | The player's car: meshes and wheels; its shape; windows, lamps and grille |
| `cars.js`, `stand.js`, `physics.js`, `tuning.js` | Bodies of the other cars; how cars stand on uneven ground; handling and collisions; handling variables |
| `bollards.js`, `bollard-logic.js` | Retractable bollards: looks and lights; when they open |
| `assist.js`, `touch.js` | Easy mode; on-screen controls |
| `post.js`, `textures.js`, `weather.js`, `quality.js` | Post-processing; generated textures; weather; PC and phone settings |
| `hud.js`, `panel.js`, `telemetry.js` | Dials and map; tuning panel; logging |
| `audio.js`, `voices.js`, `city-sound.js` | Sound, its raw material, and what is heard of the city: passing cars, trains, bells, pigeons, river |
| `settings.js`, `settings-window.js`, `store.js` | What the player has chosen; the window for it; the browser's storage |
| `visits.js`, `progress.js` | Counts visits, starts, finishes and a few steps between them with GoatCounter, without cookies; only on the published site |
| `parts.js`, `util.js` | Geometry and maths helpers |

`npm run perf` is the speed test: it plays the built game in Google Chrome for about two and a half minutes (full drives from the Hauptmarkt to the Hauptbahnhof and to the Westbahnhof, dense crowds, drifts and crashes, rainy nights) and fails if it lags, freezes, throws an error or gets too heavy. `npm run perf -- --only=crowd` runs just the drives with that word in their name. Close other tabs with the game first. Run it before every release.

`npm run format` formats the code with Prettier; `npm run check` only reports. Run `npm run format` and `npm test` before committing.

## Project documents

[Architecture](docs/ARCHITECTURE.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

## Licence

© 2026 Aryaman Godara. All rights reserved. You can read the code and play the game, but not reuse or republish it without permission; see [LICENSE](LICENSE).

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) ([ODbL](https://opendatacommons.org/licenses/odbl/1-0/)). Terrain © [GeoBasis-DE / LVermGeoRP](https://lvermgeo.rlp.de/) ([dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0)), modified. Details are in the [third-party notices](THIRD_PARTY_NOTICES.md).
