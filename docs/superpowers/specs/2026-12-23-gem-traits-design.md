# Gem traits

- **Status:** built 2026-12-23, approved by the owner
- **Code:** `/Users/achhoeun/src/dev/scavenger`
- **Parent:** GDD section 9, item 1

**Why:** every gem plays the same, so one relic setup works everywhere. Traits should make relic choice matter.

**Done when** the best setup differs between a Frozen and a Mirrored gem, and the player can see a gem's trait before going to its stage.

## Decided by the owner
- Each gem always has the same trait.
- Traits are simple resistances that last for the whole gem.

## Traits

| Gem | Trait | Rule | Card text |
| --- | --- | --- | --- |
| Glacier Core (7, 17, ...) | Frozen | Taps and lightning x0.35, drones x2 | Taps deal about a third. Drones deal double. |
| Brass Idol (8, 18, ...) | Mirrored | Drones x0.25 | Drones deal a quarter. |
| Ember Crown (10, 20, ...) | Volatile | Break bonus x3 if broken within 15 s | Tap it and break it within 15 s for triple break bonus. |

The other seven gems have no trait.

**Volatile timer.** Starts at the first damage from any source. The bonus also needs at least one tap on that gem. If only taps started the timer, a player could let drones do most of the work and then tap at the end. Changing stage resets it. It is not saved: a damaged gem loaded from a save counts as out of time.

Traits do not change combo, essence drops, fracture bonuses or pay while away.

## What the player sees
- The trait's name beside the gem's name, with its rule in one line below.
- The trait's name in the Stages list, so a setup can be planned first.
- On Volatile gems, a draining timer bar by the health bar, and a message when the bonus is earned.
- Weakened hits look and sound duller: pale chips on Frozen, lasers glancing off Mirrored. Reduced-motion mode is respected.

## Evidence
From a scratch copy of the simulator (4 taps a second, 30% on weak points). Minutes spent on the stage:

| Setup from stage 11 | 17 today | 17 Frozen | 18 today | 18 Mirrored |
| --- | --- | --- | --- | --- |
| No relics | 9 | 24 | 18 | 18 |
| Hive Core + Echo Engine | 13 | **16** | 24 | 32 |
| Storm Chisel + Twin Fault | 11 | 29 | 22 | **22** |

- Taps at x0.25 without the drone boost made stage 17 take 28-42 minutes, so it was softened.
- First visits: stage 7 goes from 24 s to 54 s.
- "No relics" does best on 18 because this simulated player taps too fast to suit Hive Core and aims too little for Twin Fault.
- Volatile, simulated on stage 10: the first break misses the 15 s, and nearly every later break earns it. It adds at most 36% to one gem's total pay, a fixed multiple, so it cannot compound.

## Approaches
- *Simple resistances (chosen):* the clearest push on relic choice, and easy to test.
- *Breakable shells:* more to do in the moment, but more visuals, saved state and tuning, and any mixed setup gets through.

## Must not
Erase or reject existing saves, add an install step, let the economy run away, or make a stage impassable without relics.

## Left to the builder
Exact visuals and sounds, and small number changes if the final simulation disagrees with the table.

## Build outline
1. `config.js`, `game.js`, tests: trait data, damage multipliers, Volatile timer.
2. `index.html`, `ui.js`, `style.css`: trait label, Stages list, timer bar.
3. `scene.js`, `audio.js`: weakened hits and the Volatile bonus.
4. Simulate, play in the browser, update both GDD copies and the handoff.
