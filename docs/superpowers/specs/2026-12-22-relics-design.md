# Special drops and relics

**Why:** old stages give no reason to return, and every player ends up with the same setup. Approved by the owner on 2026-12-22, choosing the "quick errand" pace.

**Done when** a player can choose between at least two setups that feel different, and has a reason to revisit an old stage.

## Essence
- Each of the 10 gems drops its own essence, one at a time. Later laps (stage 11 and up) drop the same ten.
- 10% per break, guaranteed on the 10th break without one. The first break of the newest stage always drops one.
- The dry streak is counted per gem, so it cannot be built up on an easy gem and spent on a hard one.
- Drone breaks count.

## Relics
Crafted once from 8 each of two essences plus prisms, then kept. Three slots, free swaps. A new relic goes into a free slot by itself.

| Relic | Essences | Prisms | Rule |
| --- | --- | --- | --- |
| Twin Fault | Geode, Peridot | 5 | Two weak points at once; each deals 60% |
| Storm Chisel | Sapphire, Garnet | 5 | Every 10th tap also strikes the weak point |
| Hive Core | Amber, Brass Idol | 15 | Volleys build combo and use its bonus; taps deal half |
| Glass Hammer | Rose, Glacier | 15 | Weak points deal triple; a normal tap ends the combo |
| Echo Engine | Violet Engine, Ember Crown | 40 | Drones deal triple, but fire only during a combo |

Builder's calls: lightning counts as a weak-point hit (it builds combo) but does not move the weak point, so it never spoils the player's aim. Relics do not affect pay while away; otherwise Echo Engine would cancel it.

## Approaches
- *Any break can drop essence, 8 per relic (chosen):* trying setups comes quickly.
- *Only gems hit on a weak point drop, about 20 per relic:* old stages last longer, but it risks being a grind.

## Must not
Erase or reject existing saves, add an install step, or let the economy run away.

## Build steps
1. `config.js`, `game.js`, `test/relics.test.js`: drops, `craft`, `toggleRelic`, relic effects in `derive`, `tap` and `tick`, saving.
2. `scene.js`, `crystal.js`, `audio.js`: a list of weak points, lightning, essence drop.
3. `index.html`, `ui.js`, `main.js`, `style.css`: Relics tab.
4. Compare setups by simulation, play in the browser, update the GDD and handoff.
