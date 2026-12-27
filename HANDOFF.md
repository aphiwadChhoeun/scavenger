# Handoff

As of 2026-12-24, version 0.1. For whoever picks this up next, person or agent.

## Where things stand

The core loop is playable: tapping, weak points, combos, fractures, drones that can mine a second gem, ten gems with their own levels, shards, ingots and upgrade, a taste for every gem that grows with mastery, ten coatings that carry a taste to other gems, five relics, a collection of ten rare finds, saving and pay while away. The Refinery tab shows a machine that turns shards into ingots. The gem hangs in a cavern that its light reveals.

**Next up:** nothing is planned. [The mastery design](docs/superpowers/specs/2026-12-24-gem-mastery-coatings-design.md) is built, both parts, but no person has played the coatings. Ask the owner how tastes and coatings feel before adding more; GDD section 9 lists what may follow. The owner keeps copies of the GDD and the gem levels design at `/Users/achhoeun/src/agent/docs/specs/`; those copies were not updated for tastes or coatings.

The design document is [docs/GDD.md](docs/GDD.md). It covers what the game should be; this file covers the code. The owner keeps a copy at `/Users/achhoeun/src/agent/docs/specs/2026-12-22-scavenger-gdd.md`, so update both together.

## Run it

| Command | What it does |
| --- | --- |
| `npm start` | Serves the game at http://localhost:5180 |
| `npm test` | Rules tests, using Node's built-in runner |
| `npm run simulate` | Prints when each gem opens and how long is spent on it, for a simple player. Add minutes with `-- 120` |

There is nothing to install and no build step. Opening `index.html` directly does not work, because browsers block JavaScript modules on `file://`.

Add `?debug` to the URL to get `window.scavenger`. For example, `scavenger.state.gems[0].shard = 1e6` gives you a million Verdigris shards.

## How it fits together

    input or time -> main.js -> game.js changes state, returns events
                                   |-> scene.js animates them
                                   |-> audio.js plays them
                     every frame -> scene.js and ui.js read the state

- `game.js` has no browser code, which is what lets the tests and simulator run it.
- `scene.js` and `ui.js` never change game state. Player actions go through `main.js`.
- The weak point's position lives in `scene.js`. The rules are only told whether a tap hit it.
- All balance numbers are in `config.js`.
- A gem is a position in `GEMS`, 0 to 9. `state.gem` is the one being mined, `state.open` counts the open ones, and `state.gems[i]` holds each one's `level`, `best` broken level, `shard` and `ingot`. Older saves call ingots `crystal`, and `deserialize()` still reads that. Upgrade `i` is paid for by gem `i`.
- `state.drones` is the gem they were sent to, or `null` while they follow the player. Ask `dronesAt(state, gem)` whether they are fighting there. `awayRate()` is what they earn elsewhere, open or closed.
- `upgradeCost()` returns a currency and an amount: every 10th level costs ingots. `effective()` turns a level into what it is worth, since those count for more.
- `storage.js` opens the save. It copies a version 1 save to `scavenger-save-v1` before starting a new game, and turns saving off if that copy fails.
- Relic effects are in `derive()`, `tap()` and `tick()` in `game.js`. `tick()` takes an optional `random` function, so tests can control rare finds.
- A gem's taste is its `trait` in the code. The numbers are `TRAITS` in `config.js`; a list holds one value for each strength. `gemTrait(state, gem)` in `game.js` returns the values for that gem's mastery, which comes from `best`. Pay while away ignores tastes. The Volatile timer is `state.fuse`; a damaged gem loads with it spent, so reloading cannot restart it.
- A coating is `state.coat`, `{ gem, seconds }` or `null`. `rules(state)` in `game.js` merges the gem's own taste with it, through `rulesOf()` in `tastes.js`; play and the scene read only that. `gemTrait()` is the gem's own taste alone, for labels. The merged objects are shared and frozen, so don't change them.
- `tick()` runs `wear()` before mining. A coating wears only while `state.sinceDamage` is under `COAT.pause`. When it runs out, `setCoat()` drops what the coating had built up and keeps the gem's own progress, and a `dry` event is returned.
- What a player builds up on a gem (moss, petals, winding, the tide) is `state.taste`, from `freshTaste()`. It is not saved, on purpose. `strike()`, `scrape()` and `runTaste()` in `game.js` change it.
- `scene.js` places targets and reports what a tap hit through `hitTest()`; the rules decide what that means. `scene.update()` returns weak points that faded, and `main.js` passes them to `game.lapse()`. `match()` in `scene.js` follows the state rather than events, so moss that grew behind the Refinery is there on return.
- Damage events carry `scale`, which `scene.js` and `audio.js` use to dull weakened hits. Hits also carry `step`: how far along a flower, a sticky point or the winding is.
- `expectedGain()` in `tastes.js` estimates what a taste is worth, to size gems and for the simulator. Update it when a taste changes.
- Mastery looks: the veins are in the crystal shader, the rest in `looks.js`. A new look waits for the next copy.
- The gem is a set of convex solids built in `gems.js`. `crystal.js` traces light through each one, using its faces as shader inputs. A solid can have at most `MAX_FACES` faces; the tests check this.
- Drones are drawn as instanced parts in `drones.js`; `scene.js` places their lasers. At most 12 are shown. After that, each level gives one drone the next of six looks, until level 72. `LOOKS` names them, and `createModels()` in `dronemodels.js` has their shapes in the same order: a body, parts that move, fans, flames and where the laser leaves. Looks come from the drone level, so nothing extra is saved. `arrival()` moves them in and out when they are sent away.
- All solid drone parts share one shader in `dronelight.js`. `Kit` in `dronemodels.js` works out how far each point is from a hard edge, and the shader draws worn edges and panel lines from that, so there are no textures. `drones.light()` is told the gem's light each frame.
- Equipped relics circle the gem as artifacts, modelled in `relics.js`. How brightly each burns comes from `power()` in `scene.js`: Storm Chisel brightens as it charges, and Echo Engine dims without a combo. Each relic's `hue` in `config.js` colours its artifact and its card.
- Cracks are paths from `growCracks()` in `gems.js`, revealed as health falls. `scene.js` starts each new burst where the player hit; those spots are not saved, so a reload redraws the cracks in their usual places.
- Rare finds: the numbers are `HUNT` in `config.js`. `arrive()` in `game.js` rolls when a gem appears, using hunting time, and `hiding` marks gems holding a find. Such a gem may have extra health, so use `maxHp(state)`, not `levelHp()`, for the current gem. `strength()` sizes it.
- Breaking one returns a `find` event and sets `state.reveal`. The wait for the next gem, `respawn`, then times the whole reveal in `scene.js`.
- A stone is `createStone()` in `stone.js`: the gem's solids, drawn by the crystal shader with `OBJECT` defined. The object is a flat drawing from `objects.js` used as a mask. It is bent much less than real light would be, so it can be recognised.
- `drawer.js` is the collection screen. It has its own small WebGL canvas, copied into each space. If drones free a find while it is open, `main.js` holds those events and stops the game until it closes, so the reveal is never missed.
- `main.js` holds the `view`: the gem (`scene.js`) or the refinery machine (`refinery.js`). They share one renderer and only one is drawn. While the machine is in view, gem events are not played, and `scene.resume()` tidies the gem up on return.
- The machine only shows orders; `game.refine()` has already moved the material. `refining.js` times the blows and joins repeated clicks. `reactor.js` is the model: an `Assembly` joins its parts into one mesh per material, so add parts there rather than as separate meshes.
- The machine's picture goes through `bloom.js`, in linear colour. It uses a compact format and FXAA because 4x MSAA doubled the frame time on integrated graphics. The floor reflection is the machine drawn again upside down.
- If a find is freed while the machine is in view, the game waits, as it does behind the drawer. `unseen` in `main.js` holds the events.
- The cave is `cavern.js`. `strike()` in `scene.js` tells it about each hit, and `HITS` in `cavelight.js` sets how strongly it answers. Drones are left out on purpose, so volleys stay calm.
- Everything the lake reflects is in `root`; what hangs in the air is in `floating`, whose reflection is raised by `LIFT` so the gem's stays on the screen. The lake is `root` drawn again upside down.
- Yellow and green look much brighter than blue, so `evenOut()` turns their light down. Without it the weak point is lost on Amber Heart and Brass Idol.
- The gem's picture goes through `bloom.js` too. `crystalMesh(..., true)` keeps highlights brighter than white for it; the Refinery and the drawer do not use that.
- The camera does not move, because taps are matched to the gem's place on the screen.
- `audio.js` plays each event from `SOUNDS`, or `playTap()` for taps, through one compressor so busy moments don't distort. `VOICES` holds how each gem sounds, in the order of `GEMS`. Notes are all from A major because they ring on in the echo together; keep new ones in it.
- Two canvases are stacked: `#scene` is three.js and takes the taps, `#effects` is 2D and sits on top.
- three.js 0.188.0 is copied into `vendor/three`. To update it, replace `three.module.js`, `three.core.js` and `LICENSE` from the npm package.

## Common changes

- **Balance or a new gem:** edit `config.js`, then run the simulator. A new gem also needs a model: add a function to `MODELS` in `gems.js`, in the same order as `GEMS`, and a voice in `VOICES` in `audio.js`.
- **New upgrade:** add it to `UPGRADES`, then use its level in `derive()` in `game.js`. Its row and save field appear automatically. The interface expects one upgrade for each gem.
- **New relic:** add it to `RELICS` with two `gems` and a `price` in ingots of each, put its numbers in `RELIC_RULES`, then check for it with `has()` in `game.js`. It also needs a model in `relics.js` and an icon in `ICONS` in `ui.js`. Its card and save field appear automatically. More than two weak points also needs `MAX_WEAK` raised in `crystal.js`.
- **New drone look:** add it to `LOOKS` and add its model to `createModels()`. The tests check its size and that its outline differs from the others.
- **New taste:** add it to `TRAITS` and name it on a gem in `GEMS`. `tap`, `drone`, or `seconds` with `breakBonus` work without other changes, and so does its label. Anything new also needs `expectedGain()`, the player in `simulate.js` and the taste tests in `balance.test.js`.
- **Change or add a coating:** `COATINGS` in `config.js`, one for each gem in the same order. A list holds the first and improved values. The fields are the same ones tastes use, so `rulesOf()` decides how each combines with a gem's own. Then run `test/coatbalance.test.js`: no coating may slow any gem down, or be best everywhere. It tests first coatings without relics.
- **Another object:** change its drawing in `objects.js`, in the same order as `GEMS`. Then check that someone who has not been told can name it.
- **See a find now:** open `?debug`, run `scavenger.state.sinceFind = 1e4`, then change to a gem whose find is missing.
- **New event:** return it from `game.js`, then handle it in `play()` in `scene.js` and add its sound to `SOUNDS` in `audio.js`.
- **New saved field:** add it to `newState()` *and* `deserialize()`. Anything `deserialize()` does not copy is lost on reload.

## Watch out for

- **Changing `SAVE_VERSION` erases players' progress.** There is no migration. `storage.js` backs up a version 1 save and starts again, because the owner chose that for gem levels. Before raising it, decide what happens to version 2 saves and extend `storage.js`. New fields with a safe default don't need a new version.
- **The economy can run away to infinity.** Read the comment above `UPGRADES` before changing damage or costs. The balance tests fail if it happens within ten hours.
- **Numbers overflow** where gem health exceeds what JavaScript can store, at about level 600. Normal play is nowhere near this.
- **Two open tabs overwrite each other's saves.** The last one to save wins.
- **Pay while away trusts the device clock,** so it can be cheated. That's fine for a single-player game.
- **The scene lowers its own resolution** when frames are slow, and undoes it if that did not help. `scavenger.scene.stats` and `scavenger.refinery.stats` show the current scale.
- **Hidden tabs report very low frame rates,** because browsers slow them down. Measure performance in a visible tab.

## What has been checked

- 217 tests pass: 36 for the core rules, 37 for coatings, 33 for tastes and mastery, 23 for rare finds, 15 for relics, 13 for the three first traits, 9 for where targets go, 9 for the balance targets, 6 for the balance of coatings, 8 for the gem models, cracks and the ingot, 7 for the timing of refinery orders, 6 for opening saves, 5 for the cave's light, 5 for how drones move, 3 for their models and 2 for the objects.
- Balance, by simulation only: the targets in the gem levels spec, for a mixed player and four others.

Gem levels and materials, in the desktop app's built-in browser with no console errors:

- An old save is backed up and replaced, and is left alone if the backup fails.
- Tapping, opening a gem, changing level and gem, ordinary and ingot upgrades, reloading, crafting a relic and Erase progress.
- Drones sent away, recalled, joined and bought while away, their flight, and the same with reduced motion forced.
- The refinery machine in the colours of all ten gems, orders for two gems, leaving midway, and a find freed behind it.
- The Gems tab, the collection's Mine button and a phone-sized layout.
- The message and shards for a closed game, for drones sent to another gem and past the time limit.
- Ten game-minutes from a new game, played by a script using the page's own buttons and taps, on a clock it drove itself: four gems opened, 77 upgrades, 30 changes of gem and one rare find.
- In about two minutes of real-time play the usual frame took 8.3 ms, or 120 a second. The picture had lowered its resolution to 75% by then, while the pane was being hidden and shown and other work was running, so measure it again on a quiet machine.

The Refinery and ingots, in the same browser with no console errors: an old save turning crystals into ingots, 1, 10 and Max on four gems, the text on all four tabs, a phone-sized layout and reduced motion. The machine was driven by a script on its own clock, not watched at full speed.

Gem tastes and mastery, in the same browser with no console errors, on a clock driven by a script because the pane was hidden:

- Every taste on its gem, with taps at the places drawn, Twin Fault on Amber Heart and Rose Relic, and a petal left to fade.
- All ten gems at mastery 20, most at 5 and 15, the mastery message, the one-time message for an older save, reduced motion and a phone-sized layout.
- All ten gems with three relics and twelve drones, the Refinery opened midway, and a break. Rare finds on Moss Peridot and Rose Relic. Clearing moss with the keyboard.
- Ten game-minutes from a new game with random aim: four gems opened and no errors.
- A frame took about 6.6 ms with twelve drones, the same with and without the mastery looks.

Not checked for tastes: play by a person or in real time, how the new sounds sound, and frame rate in a visible window.

Coatings, in the same browser with no console errors, on the same kind of scripted clock:

- All 90 pairs of gem and coating: the scene draws what the rules say. Four pairs were looked at closely.
- The Workshop rows: hidden, buying, adding time, full, too few ingots, and asking before replacing, including a double-click. Buying with the keyboard, and a phone-sized layout.
- A coating bought, replaced and run out behind the Refinery; holes appearing for one bought midway through a gem; and a reload with one active.
- A new game played by a script up to its first coating.
- With twelve drones on Violet Engine, a frame took the same time with and without the Peridot coating.

Not checked for coatings: play by a person or in real time, their sounds, and frame rate in a visible window.

Drones, in the same browser with no console errors: all six looks and mixed fleets, seven of the ten gems, firing, the bounce off Brass Idol, sent away, recalled and upgraded, forced reduced motion, a phone-sized layout, and the Refinery and back. On integrated AMD graphics at about 1000 x 750 a frame with twelve took 6.3 to 7.4 ms, 0.5 to 1.2 ms more than the old drones and about 2 to 3 ms more than none.

Checked before gem levels, and only partly repeated since:

- Relics: full slots, two weak points, lightning. Echo Engine and the combined balance were checked by tests and simulation only.
- Gem traits, in the same browser: all three gems, a quick break, a missed timer, reloading and a phone-sized layout.
- Rare finds, in the same browser: the leak, the reveal and skipping it, changing gem midway, forced reduced motion, a find freed behind the open drawer, reloading then, 0 to 10 finds, keyboard use, a phone-sized layout and Erase progress. It ran at 120 frames a second, in the reveal and in the drawer with all ten.
- A fresh reader shown only a picture named all ten objects, though it called the moth a butterfly first. The mask, lantern, gear and seedling were the least certain.
- The cavern, in the same browser: all ten gems, taps, weak points, fractures and breaks, all five relics, the first and last drone looks, a rare find from leak to reveal, leaving for the Refinery mid-break, forced reduced motion, a phone-sized and a very wide layout, and the lowest picture quality. It held 120 frames a second on an M3 Pro at 1226 x 1598 with fast tapping and breaks: 9.4 ms was the slowest frame, and drawing took about 4 ms.
- The refinery machine, in the same browser: all three order sizes, quick clicks, leaving midway, a find freed behind it and behind the drawer on top of it, leaving midway through a reveal, forced reduced motion, keyboard tabs and a phone-sized layout. It ran at a steady 60 frames a second at 1360 x 820 on integrated AMD graphics, taking about 13 ms a frame.

**Not checked:** gem levels played by a person, or in real time for more than about two minutes, the cavern's speed on integrated AMD graphics (before it, this view took about 2 ms there), how the sound sounds, real phones (the 3D gem makes this matter more), Safari and Firefox, reduced-motion mode outside the rare finds, and pacing with real players. `scene.js`, `refinery.js`, `ui.js`, `audio.js` and `main.js` have no automated tests.
