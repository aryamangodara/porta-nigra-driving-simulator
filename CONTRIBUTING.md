# Contributing

Bug reports and ideas are welcome as [issues](https://github.com/aryamangodara/porta-nigra-driving-simulator/issues). For code, please open an issue first so we can agree on the approach.

## Working on the code

1. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
2. `npm install`, then `npm run dev`.
3. Every text the player sees needs a translation in `src/lang/`; `npm test` lists what is missing.
4. Before opening a pull request, run `npm run format`, `npm test` and `npm run build`.
5. For visible changes, check PC and phone mode (`?mobile=1`), by day and at night, and add a screenshot.

Merging to `main` publishes the live site.

## Rights

The project is [all rights reserved](LICENSE). You may fork it on GitHub and change your fork in order to propose a pull request here. By submitting a contribution you confirm that it is your own work, and you give Aryaman Godara a permanent, worldwide, royalty-free right to use, change, publish and relicense it as part of this project.

Do not add models, textures, sounds or data unless their licence allows it, and list them in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
