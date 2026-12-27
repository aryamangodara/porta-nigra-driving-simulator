# Changelog

## 1.3.0 (2026-12-27)

### Added

- Police cars and officers at every closed street, including pedestrian streets; nobody else is behind the barriers
- Speed test: `npm run perf`

### Fixed

- Lag and heat: far less geometry and shading work, and at most 60 pictures a second
- Freezes when something came into view for the first time and at nightfall
- A rare endless loop in the particles that froze the game
- People and umbrellas changed colour while driving
- People walked into the standing car

## 1.2.0 (2026-12-27)

### Added

- Retractable bollards: red light while up, green as they sink for an approaching car, up again after it has passed

### Changed

- People have jointed bodies and professionally made animation (Quaternius, CC0): walking, standing, talking, running from the car, sitting in cafés and holding umbrellas. Their shadows move too.
- Police officers move

## 1.1.0 (2026-12-27)

### Added

- Hauptmarkt with the Petrusbrunnen, market cross, St. Gangolf and market stalls
- Trier Cathedral and the Liebfrauenkirche
- Ground heights from laser-scan data
- Walking crowds, cafés, pigeons, awnings, shutters and flower boxes
- Police roadblocks where the map ends
- Easy driving mode for phones
- Volumetric light, screen-space bounce light, road decals, particles and colour grading
- Architecture guide, licence and project documents

### Changed

- Porta Nigra and its square rebuilt in more detail
- Traffic keeps its distance smoothly, gives way, stops for people, passes obstacles and signals
- More real shop names
- Larger gap between PC and phone graphics

## 1.0.0 (2026-12-27)

- Porta Nigra to Hauptbahnhof, with streets and buildings from OpenStreetMap
- Rear-wheel-drive drift handling with adjustable settings and telemetry
- Live Trier weather, three times of day
- Phone and gamepad support
- Automatic publishing on every push to `main`
