# Handoff

As of 2026-12-22, version 0.1. For whoever picks this up next, person or agent.

## Where things stand

The core loop is playable: tapping, weak points, combos, fractures, drones, three currencies, eight upgrades, stages, saving and pay while away.

**Next up:** special drops and relic crafting (GDD section 8). Its details are proposals, so agree them with the owner before building.

The design document is [docs/GDD.md](docs/GDD.md). It covers what the game should be; this file covers the code. The owner keeps a copy at `/Users/achhoeun/src/agent/docs/specs/2026-12-22-scavenger-gdd.md`, so update both together.

## Run it

| Command | What it does |
| --- | --- |
| `npm start` | Serves the game at http://localhost:5180 (needs Python 3) |
| `npm test` | Rules tests, using Node's built-in runner |
| `npm run simulate` | Prints stage times for a simple player. Add minutes with `-- 120` |

There is nothing to install and no build step. Opening `index.html` directly does not work, because browsers block JavaScript modules on `file://`.

Add `?debug` to the URL to get `window.scavenger`. For example, `scavenger.state.wallet.shard = 1e6` gives you a million shards.

## How it fits together

    input or time -> main.js -> game.js changes state, returns events
                                   |-> scene.js animates them
                                   |-> audio.js plays them
                     every frame -> scene.js and ui.js read the state

- `game.js` has no browser code, which is what lets the tests and simulator run it.
- `scene.js` and `ui.js` never change game state. Player actions go through `main.js`.
- The weak point's position lives in `scene.js`. The rules are only told whether a tap hit it.
- All balance numbers are in `config.js`.

## Common changes

- **Balance or a new gem:** edit `config.js`, then run the simulator. New gems need only a name and hue.
- **New upgrade:** add it to `UPGRADES`, then use its level in `derive()` in `game.js`. Its row and save field appear automatically.
- **New event:** return it from `game.js`, then handle it in `play()` in `scene.js` and `audio.js`.
- **New saved field:** add it to `newState()` *and* `deserialize()`. Anything `deserialize()` does not copy is lost on reload.

## Watch out for

- **Changing `SAVE_VERSION` erases players' progress.** There is no migration: a save from another version is rejected, then overwritten at startup. Write a migration before raising it. New fields with a safe default don't need a new version.
- **The economy can run away to infinity.** Read the comment above `UPGRADES` before changing damage or costs. The simulator stops at stage 100 if it happens.
- **Numbers overflow** at around stage 510, where gem health exceeds what JavaScript can store. Normal play is nowhere near this.
- **Two open tabs overwrite each other's saves.** The last one to save wins.
- **Pay while away trusts the device clock,** so it can be cheated. That's fine for a single-player game.
- **Hidden tabs report very low frame rates,** because browsers slow them down. Measure performance in a visible tab.

## What has been checked

- 11 rules tests pass.
- In the desktop app's built-in browser: tapping, breaking, buying, converting, stage changes, reloading, pay while away and a phone-sized layout, with no console errors.
- Drawing took a median of about 0.4 ms per frame under heavy effects.

**Not checked:** how the sound sounds, real phones, Safari and Firefox, reduced-motion mode, the Erase progress button, and pacing with real players. `scene.js`, `ui.js`, `audio.js` and `main.js` have no automated tests.
