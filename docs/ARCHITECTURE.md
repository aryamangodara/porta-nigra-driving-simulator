# Architecture

How the game fits together and what to watch out for when changing it. For running and playing it, see the [README](../README.md).

## Start-up and frame loop

`src/main.js` is the only file that knows about everything. In order, it

1. creates the renderer and post-processing chain,
2. loads `map.json`, `terrain.bin` and `people.bin` from `public/data`,
3. builds the static scene (city, gate, squares, cathedral, station, details, police border),
4. merges every builder's collision shapes into one `Colliders` grid,
5. creates the moving things (car, traffic, people, pigeons, particles),
6. runs `frame()`.

`frame()` reads input, calls `advance(dt, input)` and then updates camera, lights, weather, HUD and post-processing. `advance()` steps physics at a fixed 120 Hz and everything else once per frame. It has no rendering in it, so it can be called in a loop to simulate minutes of driving quickly.

## Conventions

- **Units:** metres, seconds, radians. SI in physics.
- **World axes:** origin at the Porta Nigra (49.759657 N, 6.644012 E), +x east, +z south, +y up. Heading `psi` is 0 facing +x and grows towards +z.
- **Gate frame:** `porta.js` uses local `u` (along the gate) and `v` (towards the city). Convert with `toWorld(u, v)`.
- **Surface codes** returned by `surf(x, z)`: 0 outside, 1 road, 2 cobbles, 3 pavement, 4 grass, 5 building, 6 yard, 7 river. `physics.js` maps them to grip and drag.
- **Kerb:** everything except the road is `KERB` (0.11 m) above it.
- **Colliders:** walls are `[x0, z0, x1, z1]`, poles are `[x, z, radius]`.
- **Randomness:** builders use the seeded `rng()` from `util.js`, so the city is the same on every load. Do not use `Math.random()` in a builder.

## Builder contract

A static part is a function `buildX(scene, …)` that adds its own meshes and returns what other code needs, using these names where they apply:

| Field | Meaning |
| --- | --- |
| `colliders`, `poles` | Collision shapes, merged in `main.js` |
| `setNight(k)` | Called on time-of-day changes, 0 day to 1 night |
| `update(dt, …)` | Called every frame |
| `cull(x, z)` | Called now and then to hide what is far from the camera |

To add a landmark: write `src/<name>.js` with such a function, call it in `main.js` next to `buildDom`, add its colliders and poles to **both** lists there (`firstCol`, used to place cafés and decals, and `colliders`, used by the car), and add it to the `setNight` loop. If OpenStreetMap already has the building, put its id into `OWN` in `tools/build-map.mjs` and rebuild the map, so that the generic building is not drawn on top.

## Terrain

This is the part most likely to surprise you.

The game is laid out and simulated on a **flat plan**. `terrain.js` patches the Three.js shader chunks so that the GPU lifts every vertex by the ground height below it. Consequences:

- `loadTerrain()` must finish **before the first material is compiled**.
- Long, thin geometry needs intermediate vertices, or it cuts through or floats over slopes. Ground is tessellated in `flatMesh()`.
- Things that must stay level (buildings, the gate, the cathedral) add `height(x, z)` themselves and are marked with `rigid(root)`, which turns the lifting off.
- Vehicles are `rigid` too. `placed()` and `stance()` in `cars.js` measure the ground under the four wheels (`stand.js`) and tilt the whole body, so it never bends.
- The light of the street lamps lies on the ground as sheets (`pools` in `props.js`) that are blended in right after the ground. At night, meshes under `userData.moves` or `userData.stands` are drawn after them (`overLight()` in `main.js`); without that, the light covers wheels and feet.
- Hand-written `ShaderMaterial`s are lifted only if they include the height function (see `particles.js`).
- Lights and cameras are not meshes: add `height(x, z)` to their y.
- `growBounds(scene)` runs once after building, because culling volumes are computed on the flat plan.
- The upgrade risk is here: if a Three.js update changes `project_vertex` or `worldpos_vertex`, the console says "vertex shader changed, terrain off".

The car does not climb geometry; `car.slope` only applies gravity along the slope.

### Bridges

The height map holds one height per place, and on a bridge that is the road. `places.js` lists the bridges in `DECKS` and gives each a frame of its own (`deckFrame`). What lies below, within `UNDER` metres of the deck, is drawn by `bridge.js` at true heights, and `heightUnder()` gives the ground there. The rails below the flyover use it.

The Römerbrücke is wider than the map tools would make it from its lanes, so `DECKS.roman` also gives its road and cycle lane. `balconyEdge()` is the outline of the balcony. The walkway (`ground.deck`), the height map, the driving surface, the railing and the lamp light all start from it, so after a change there, run both map tools again.

### Edge of the map

The drivable area is a closed outline (`map.outline`), not a rectangle. `area.js` answers how far a point is from its edge and which way leads back in; car, traffic, people, roadblocks and minimap all use it. Beyond it, `landscape.js` draws simplified country and hills.

## Maps

`map-picture.js` paints the town once into `hud.base`; the small map and the big one both use that picture, because phones allow only about 16 million pixels for one. Zoomed in further than the picture is fine, `city-map.js` paints the shapes themselves, only those in view. It draws only after input, as the game stands still behind it. `things()` lists all that lies on top, in the order in which labels may claim their place. The place where the drive ends is in that list only once `signOnMap()` in `main.js` allows it.

`driven.js` cuts the streets for cars into pieces of 25 m. The browser keeps one bit per piece, together with a mark made from the street data: after a map update it starts anew.

## Searching

`routes.js` makes a graph of all ways a car fits through and runs Dijkstra once while loading (about 30 ms on a PC; the console says how long). `hints.js` gets the distance along the streets twice a second and decides what to say. It says "warmer" or "colder", never more. Texts, tests and comments must not name the place where the drive ends.

`goals.js` holds the destinations of the drive of the day. The date, hashed, seeds the random numbers that pick one; the last ten are left out, and the start is at least 600 m away. Changing the order of the list changes past and future days, so add new places only at the end, with the date from which they count (`since`). After a change of the map or the list, `__game.checkGoals()` in the browser console must return `{}`: each space is free, level, off the traffic and reachable. There is one parking space for the normal drive and a second one that moves to the destination (`buildParking(...).move(bay)`); `arrival.bay` is the one that counts.

`ghost.js` writes down ten points per second (6 bytes each) and keeps the best drive of each start under `ghost-<start>`, with a sign of the map: after a change of streets or houses old ghosts are dropped. A new best time without a recording also removes the ghost, so that it is always the best drive. The difference in time is measured at the nearest point of the old way, searched only forward. The ghost car is the player's body with a dotted material (`ghostCar()`); it is no collider and no shadow caster.

`taxi.js` runs a shift: `waiting → in → driving → out`, five times, then `done`. `plan()` draws all five rides at the start, with a second street graph that respects one-way signs, so the fare is that of a law-abiding driver. Stops are the destinations of `goals.js`. During a shift `arrival` stands still and there are no hints; `main.js` asks `shift` which of the two is running.

`resume.js` keeps the drive every five seconds, on pause and when the page is hidden. `unpack()` trusts nothing in the browser's storage.

## Sound

Everything is synthesised: `voices.js` computes the loops while the game loads, `audio.js` plays them. What comes from the city has a volume of its own (`this.city`) and is placed by a stereo panner as seen from the camera. `city-sound.js` decides who is heard: three cars (two on phones), each on a voice that changes its car only when it is silent, or there would be clicks. The bells strike the quarters and hours in the time of Trier; the rhythm is made up, not that of the cathedral.

## Rendering

`post.js` holds the custom passes. `patchShaders()` also changes Three.js shader chunks and must run before materials compile.

- **Alpha channel is data, not opacity.** Opaque pixels write `1 + emission`, which drives bloom; below 1 means standing water. Blended materials work normally.
- **Ambient occlusion pass** also gathers light bounced from nearby surfaces. This is screen-space only: things outside the picture bounce no light.
- **Volumetric light** marches through the sun's shadow map at half resolution. `haze()` in `main.js` sets its density from time and weather.
- **Reflections** in the player's car come from a small cube picture of the town (`reflections.js`). Objects on layer 5 are drawn into it, one side per frame, and only after the car has moved a few metres or the light has changed.
- **The river** (`river.js`) is a planar reflection: the world is drawn once more from below the water with a tilted near plane, half as large. Only objects on layer 6 (`MIRROR`) are drawn, near ones only, and only while water is in view. New things near the bank need `river.show(...)`.
- **Tiles:** `cutUp(scene)` cuts every large still mesh into 170 m tiles after building; the original stays as an empty parent on no layer. `Reach` hides tiles and small things beyond their drawing distance. Set `userData.whole = true` to keep a mesh in one piece and `userData.reach` (metres, or `Infinity`) to choose its distance.
- **Colour grading** is `gradePass()`, applied after ACES tone mapping. The looks are the `LOOK`, `WET` and `SNOW` tables.
- **Resolution** adapts at the start: below 50 fps it is lowered until that stops helping.

## PC and phone

`quality.js` is the only place for the split. `LOW` is true on phones and tablets, and `Q` has the settings for the current tier. Force either with `?mobile=1` or `?mobile=0`. Phones get no ambient occlusion, bounce light or volumetric light, and fewer people, decals and particles. Prefer a new field in `Q` over an `if (LOW)` elsewhere.

## Driving, traffic and people

- `physics.js` is a planar rigid body with four ray-cast spring and damper struts. It has no Three.js in it and is covered by tests.
- `assist.js` is easy mode for phones. It outputs the same pedal and steering values as a keyboard would, so physics does not know about it. It also has no Three.js in it.
- `traffic.js` follows the one-way street graph. Cars keep distance with the Intelligent Driver Model, obey signals, give way at uncontrolled junctions, stop for people and go round a blocked lane.
- `bollard-logic.js` decides when a row of bollards sinks. It shares its `[x, z, radius]` entries with `Colliders` and sets the radius negative while the posts are down, so nothing has to be rebuilt.
- `people.js` keeps a fixed number of walkers around the player and moves them when they fall too far behind. Animation clips are stored in a small texture (`people.bin`, one row per frame, two texels per bone), and the vertex shader reads and blends them, so one draw call moves the whole crowd. `body.js` builds the bodies to fit that skeleton. A vertex follows one bone or, near a joint, two; the fourth value of `aBone` says what it is (skin, sleeve, hair, shoe...), and the vertex shader colours it from the person's own colours and hides hairstyles and rucksacks they do not have. Beyond 16 m people get a light body of about 800 triangles. `loadPeople()` must finish before `body()` is called. The clips are keyframed by an animator, not motion capture.

- People fade out close to the camera with a dot pattern in their shader (`fade()` in `people.js`), because the alpha channel is not opacity. `CLOSE` holds the two distances; `main.js` sets them for each camera.
- `sights.js` holds the sights: place, radius, fact and stamp. It has no Three.js in it and is covered by tests.
- The campus: `campus-plan.js` decides without Three.js where cars and trees stand, `campus-walls.js` raises storeys, windows and columns from an outline, `campus.js` holds the houses (`HOUSES`, `STYLES`) and most of the Forum, `mensa.js` the roof, tower and entrances of Mensa and Audimax and the furniture in front. The laser scan has a mound where the Forum is a level deck, so `build-terrain.mjs` levels it. Nothing solid may stand on the way over the Forum (`nearWay()`).
- `uphill()` and `onCampus()` in `places.js` tell the road up and the campus from the city. The city's rules for decals, lamps and barriers do not apply there.
- `photo.js` is the camera of photo mode. While `photo.on`, `frame()` skips `advance()` and only lets the crowd know where the camera looks. `takePhoto()` draws one finer picture, saves it and goes back to the size of the running game.

## Data

`public/data` holds generated files; do not edit them by hand. To rebuild the map and terrain, you need `curl` and `dwebp` (from the WebP tools).

```bash
curl --data-urlencode data@tools/osm-query.overpassql https://overpass-api.de/api/interpreter -o osm.json
```

The road to the university and its campus come from a second query:

```bash
curl --data-urlencode data@tools/osm-university.overpassql https://overpass-api.de/api/interpreter -o university.json
```

```bash
npm run map -- osm.json university.json public/data/map.json
```

The real road is 3.7 km long. `tools/condense.mjs` leaves out two dull stretches (`CUTS`) and moves everything behind them up, for the map and for the heights alike.

The terrain needs the zoom 16 tiles that cover the map, each saved as `dem/16_<x>_<y>.webp` from `https://tiles.mapterhorn.com/16/<x>/<y>.webp` (x 33973 to 33979, y 22293 to 22296, and those along the road to the university; the tool names every tile that is missing) and converted to PPM:

```bash
for f in dem/*.webp; do dwebp "$f" -ppm -o "${f%.webp}.ppm"; done
```

```bash
npm run terrain -- dem public/data/map.json public/data/terrain.bin
```

The animation needs `AnimationLibrary_Godot_Standard.glb` from the [Universal Animation Library](https://opengameart.org/content/universal-animation-library) (CC0):

```bash
npm run people -- AnimationLibrary_Godot_Standard.glb public/data/people.bin
```

To use other clips, change `CLIPS` in `tools/build-people.mjs`.

Always rebuild the terrain after the map, because the terrain is levelled under the landmarks. To enlarge the drivable area, change `PLAY` in `tools/build-map.mjs` and the box in the query, and fetch any extra tiles. The police roadblocks follow `PLAY` by themselves.

## Offline and updates

`src/offline/` and the plugin in `vite.config.js`. The build writes `dist/sw.js`, a service worker with the list of all files of the release and a hash of each. `register.js` starts it after loading, only in the built game and never with `?perf`.

- All files of a release go into one cache, or none: `worker.js` compares every file with its hash. Unchanged files are taken from the cache of the release before.
- The page itself comes from the network if that answers within 2 seconds, otherwise from the cache. The script asks for its data with a hash (`map.json?v=…`), so a new script never gets an old map.
- A new version waits. If the page on screen already is the new version, the change is silent. Otherwise "New version ready" appears on the start screen, and only its button changes over. Chrome looks for updates only when the game draws less, so this can take a minute or until the next visit.
- Other hosts, other folders and everything but `GET` are left alone. Caches are named `porta-nigra-drive …`, because other projects share the host.

To try it: `npm run build`, `npm run preview`, open the page twice, then stop the server and load again.

**Emergency exit.** If a broken worker ever reaches players, put this into the site as `sw.js` instead of the built one (replace the source in the plugin) and take out the call of `keepForLater` in `main.js`. Browsers ask for `sw.js` at every visit, past all caches. Leave the file there for some months.

```js
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith('porta-nigra-drive ')) await caches.delete(name);
      await self.registration.unregister();
      for (const page of await self.clients.matchAll({ type: 'window' })) page.navigate(page.url);
    })(),
  ),
);
```

## Languages

The English text in the code is the key. Fixed texts in `index.html` and in the end screen are found and translated by `translate()`; texts made while the game runs go through `t('…', { name: value })`, and through `say(element, () => t('…'))` when they stay on the screen while the language can change. Names of places stay as they are.

To add a language, copy `src/lang/de.js`, translate the right side, add a line to `LANGS` in `src/lang.js` and a flag to `src/flags.js`. When an English text changes, change its key in every language file too: `test/lang.test.mjs` lists texts that are missing or left over.

## Testing and debugging

- `npm test` checks the physics, telemetry, tuning, easy mode, bollards, the outline of the map, every shop name and the sound loops without a browser.
- `npm run perf` (`tools/perf/`) plays the built game in headless Chrome: frame rate, slow frames and freezes on the way from the Hauptmarkt to the Hauptbahnhof and to the Westbahnhof (`route.js` finds the way over drivable ground; the game runs at double speed there, so every street is still drawn), in drifts and crashes, in a crowd of everybody at once and on four self-driven trips; graphics time, triangles and draw calls in seven places, looking four ways; shaders built after loading; clothes that change; people inside the car or behind the police. The limits are in `tools/perf/limits.json`. Raise one only on purpose. Times depend on the computer: the limits were set on an Apple M5.
- `clouds.js` marches rays through a cloud layer 1.3 to 3.3 km up, but never for the picture itself: the whole sky is painted onto a round map (zenith in the middle), one of 64 tiles per picture, and the sky shader fades between the last two maps. New weather is painted in 8 pictures and then faded in. The map holds light and cover, not colour, so one map serves day, dusk and night.
- While loading, `#cover` shows `public/loading.webp`, a picture of the menu's own view, so the game fades in without a jump. Take it again when the Porta Nigra changes. `STEPS` in `main.js` must match the number of `status()` calls.
- `shadows.js` draws the depth of everything that stands still once, copies it into the shadow map for every picture and adds only what moves. The stored part is drawn again when the view has moved 10 m, the sun has moved, or `shadows.dirty` is set. **Set `userData.moves = true` on every new object that moves and casts a shadow**, or its shadow stays behind.
- What keeps the game fast: `weld.js` merges identical vertices after loading, except in buffers marked `DynamicDrawUsage`: mark every buffer that is written to later, or it loses its space; people further than 16 m away get a lighter body; every shader is built during loading, for day and night (a light that changes `visible` rebuilds all of them); the picture is limited to 60 per second and to `Q.pixels`; window frames and roadblocks cast shadows only near the camera; people are drawn only when they can be seen.
- In `npm run dev`, or with `?perf` in the address, `window.__game` exposes the running game, for example `__game.setTime(2)`, `__game.setWeather('rain', true)` or `__game.go(__game.SPOTS.DOM_SPAWN)`.
- Also in development, `window.__cam = [x, y, z, targetX, targetY, targetZ, fov]` gives a free camera; `null` returns to the car.
- There are no automated visual tests. After changing rendering, look at the gate, the Hauptmarkt, the cathedral and the station by day, at night and in rain, on both tiers.
