# Third-party notices

Porta Nigra Drive is by Aryaman Godara ([LICENSE](LICENSE)). It uses the following work by others, under their own licences.

## Data

| Source | Used for | Licence |
| --- | --- | --- |
| © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | Streets, buildings, shops, street furniture. `public/data/map.json` is a derived database. | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| © [GeoBasis-DE / LVermGeoRP](https://lvermgeo.rlp.de/), via [Mapterhorn](https://mapterhorn.com/attribution) | Ground heights. `public/data/terrain.bin` is modified: resampled, smoothed and levelled under landmarks. | [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0) |
| [Open-Meteo](https://open-meteo.com/) | Current weather in Trier, requested live | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

## Animation

`public/data/people.bin` holds eight clips from the [Universal Animation Library](https://opengameart.org/content/universal-animation-library) (Standard version) by [Quaternius](https://quaternius.com/), [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), resampled to 15 frames per second. Credit is not required but gladly given. The library's character model is not used.

## Software in the published game

[Three.js](https://threejs.org/):

```text
The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## Development tools

[Vite](https://vite.dev/) (MIT), [Prettier](https://prettier.io/) (MIT) and [clipper-lib](https://www.npmjs.com/package/clipper-lib) (Boost Software License 1.0) are used to build the project and are not part of the published game.

## Names

Shop and place names come from OpenStreetMap and identify real locations. They belong to their owners. The game is not affiliated with or endorsed by those businesses, the City of Trier, the police or Deutsche Bahn.
