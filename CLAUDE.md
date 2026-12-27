# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Scavenger is a browser clicker about cracking giant gems: plain JavaScript modules, no dependencies to install, no build step, no linter. three.js is copied into `vendor/`; don't edit it.

For any game-development task, load the `router` skill first and follow the skill it points to.

## Commands

```
npm start                                     # serves http://localhost:5180
npm test                                      # all tests, about 10 seconds
node --test test/game.test.js                 # one file
node --test --test-name-pattern="ingot"       # tests whose name matches
npm run simulate -- 120                       # when each gem opens for a simple player, over 120 minutes
```

`?debug` in the URL gives `window.scavenger` in the console: `state`, `scene`, `refinery` and `game`.

## Where to read more

- `HANDOFF.md`: how each part works, steps for common changes (new relic, taste, coating, upgrade, event), and known traps. Read the matching entry before changing a system.
- `docs/GDD.md`: what the game should be, with every rule and number the player sees.
- `README.md`: what each source file does.
- `docs/superpowers/specs/` and `plans/`: dated records of past decisions. Don't update old ones to match new names or numbers.

When a change makes `HANDOFF.md`, `docs/GDD.md` or the `README.md` file table wrong, fix them in the same change.

## Architecture

```
input or time -> main.js -> game.js changes state, returns events
                               |-> scene.js animates them
                               |-> audio.js plays them
                 every frame -> scene.js and ui.js read the state
```

- **Only `game.js` changes what happens in play.** `main.js` sets a few settings, such as sound. `scene.js`, `refinery.js` and `ui.js` read it, and player actions go through `main.js`.
- **The rules run without a browser.** `game.js`, `config.js`, `tastes.js`, `targets.js`, `gems.js`, `refining.js` and `cavelight.js` must not touch the DOM or three.js, because the tests and simulator import them.
- **Balance numbers live in `config.js`.**
- **A gem is its position in `GEMS`,** 0 to 9. Upgrades, coatings, models and hidden objects are matched to gems by that position.
- **Events are for effects, state is for what is there.** Events are not played while the Refinery is showing, so anything lasting on the gem must be drawn from state.
- **Two views share one renderer:** the gem (`scene.js`) and the machine (`refinery.js`). Only one is drawn at a time.

## Easy to break

- **Saves.** Raising `SAVE_VERSION` erases players' progress. A new saved field goes in both `newState()` and `deserialize()`, with a safe default. A renamed field must still load under its old name, as `ingot` does from `crystal`.
- **Balance.** Damage and costs can run away to infinity. After changing either, run `npm test` and the simulator, and read the comment above `UPGRADES`.
- **The look and the page have no automated tests.** Check changes to `scene.js`, `refinery.js`, `ui.js`, `audio.js` or `main.js` in the browser, including a phone-sized layout and reduced motion.
- **The owner's save** is in the browser's storage for `localhost:5180`. Test with another port or browser profile.
- **Hidden tabs run slowly,** so animation and frame rates there mean nothing.

## Words

- Gems are mined for **shards**, and 100 shards refine into 1 **ingot** on the **Refinery** tab. "Crystal" only describes how a gem looks; it is not a material.
- A gem's **taste** is called `trait` in much of the code.
- Amber is kept for weak points, combos and the main action. Don't use it for other effects.
- Text the player reads is short and plain. Comments explain why, in full sentences.
