# Features

As of version 1.28.0.

## The city

- Trier from the Hauptbahnhof to the Westbahnhof, about 0.85 km², and a road up to the university
- 2,192 buildings on their real footprints
- Real streets, one-way rules, traffic lights and shop names
- Real ground heights from the state's laser scan
- Ten sights: Porta Nigra, Hauptmarkt, cathedral, Hauptbahnhof, Georgsbrunnen, Karl-Marx-Haus, Zollkran, Römerbrücke, Westbahnhof, University of Trier
- You can drive through the Porta Nigra

## The goal

- Find the developer's home and park there
- The game keeps the place secret, so you explore
- A parking sign appears on the small map when you are close
- Three starting places: Porta Nigra, University, Hauptbahnhof
- The goal and your time stay in view
- Drive of the day: a new destination every day, the same for everyone, with days in a row
- Your own car: eight colours and your own Trier number plate
- Rain and snow change the grip, if you like
- Drift points with a multiplier for slides in a row
- Race against your own best drive, shown as a see-through car
- Taxi shifts: five guests with their own wishes, fares by the street distance, tips for gentle and quick driving

## Playing against friends

- A best time for each starting place
- Challenge links that open the game with a time to beat
- The end screen says whether you won
- Share to WhatsApp, X, Facebook, Instagram and LinkedIn, or with the phone's own menu
- A picture of your drive with time, distance and top speed

## Weather and light

- Starts with Trier's weather and time of day right now
- Seven kinds of weather, including thunderstorm, valley fog and snow
- Day, golden hour and night
- Clocks that show the real time in Trier
- The Mosel mirrors the bridge, the hills and the town lights

## Life in the streets

- Up to 150 people on a PC, who jump out of the way
- Traffic that obeys signals and stops for people
- City buses modelled on the Stadtwerke Trier ones
- Trains, an excursion boat, pigeons and cafés
- Bollards that sink as you approach
- Police roadblocks where the map ends

## Driving

- Rear-wheel drive with drifting, handbrake and boost
- Boost fills while you drift
- Four cameras (chase, far, bonnet, bumper) and free look
- Twelve handling sliders with live telemetry and CSV export
- Drive into the Mosel and the car floats, sinks and gets fished out

## Easy to start

- Best on a PC, also works on phones
- Runs in the browser with no install and no account
- About 1.3 MB on the first load
- Can be installed, and opens without a connection from the second visit on
- German and English
- Keyboard, gamepad and touch
- On phones the car drives itself and you steer
- Pause screen with Resume, Restart, Controls and Main menu

## Fair and private

- Free, with no ads
- Visits are counted without cookies
- All map, terrain and weather credits on the start screen
- 65 automated tests

## Where the numbers come from

| Number | Source |
| --- | --- |
| 0.85 km² | README, section on the map |
| 2,192 buildings | `buildings` in `public/data/map.json` |
| Seven kinds of weather | `src/weather.js` |
| 150 people on a PC, 26 on a phone | `people` in `src/quality.js` |
| Four cameras | `CAMS` in `src/main.js` |
| Twelve sliders | `SPEC` in `src/tuning.js` |
| 65 tests | `npm test` |
| 1.3 MB first load | Page, script, styles, start picture and the three map files on the live site, compressed, measured on 27 December 2026 |
