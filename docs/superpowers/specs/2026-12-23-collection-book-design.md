# Collection book

- **Status:** approved by the owner and built 2026-12-23, merged into `main`
- **Code:** `/Users/achhoeun/src/dev/scavenger`
- **Parent:** GDD section 9, item 2. This design replaces its "set bonuses" with a hunt.
- **Mockup:** `.superpowers/brainstorm/collection/rare-gems.html` in the code folder (throwaway, ignored by git). Open it at http://localhost:5180/.superpowers/brainstorm/collection/rare-gems.html with `npm start` running. Choose "Something inside", break B and drawer A.

**Why:** a player a few days in should open their collection feeling proud of their rare finds and eager to hunt the missing ones. Most of the care goes into how a find looks, how it breaks free and how it sits in the collection.

**Done when** a player can pick a missing gem, go and mine it, see its cracks leak the wrong colour, watch the find emerge, and see it in its place in the drawer.

Items marked **(call)** are the designer's proposals, not the owner's decisions.

## Decided by the owner
- A rare gem is a stone with a lost object sealed inside.
- It hides inside a normal-looking gem. The cracks leak the wrong colour, the shell bursts, and the smaller stone is left hanging before it flies to the collection.
- The collection is a specimen drawer: ten spaces, finds lit, missing ones shown as gem-shaped hollows.
- Ten finds, one per gem, each with a different object.
- Clicking a find shows its story; clicking a hollow shows how to hunt it.
- No damage or income bonuses.
- Hunting is pure luck. This replaced an earlier choice of clues plus luck, and with it the roll at 50% health.
- Tapping an outgrown gem must not be the best way to hunt. The owner first agreed to a ban on outgrown gems; the hunt below meets the same aim another way.

## Goals, non-goals and anti-goals
- **Goals:** a reveal worth waiting for; gaps that invite a hunt; every reached gem huntable at any time.
- **Not included:** clues or conditions, more drawers, duplicate finds, trading, rewards, sharing, new gem looks such as opal.
- **It has failed if** one stage is a faster hunt than the rest, a hiding gem breaks before its cracks are noticed, a find can be lost, or the object cannot be recognised.

## The hunt (call)

**The player's part:** choose a missing gem, go to any stage that has it, and mine. Luck does the rest.

**Luck runs on time, not on breaks.** While the player mines a gem whose find is missing, a hunt clock runs. Each time a gem arrives, by respawn or by changing stage, the game rolls using the time since the last roll:

    chance = 1 - e^(-minutes since last roll / average)

| | Average | Guaranteed by |
| --- | --- | --- |
| First find ever | 5 min | 10 min |
| Every later find | 15 min | 30 min |

- An outgrown gem that breaks every second gets many tiny chances; a tough one gets a few large ones. They add up to the same, so no stage is a faster hunt and hopping between stages gains nothing.
- With the guarantee, later finds average about 13 minutes and all ten take about 2 hours of hunting.
- The clock and guarantee are shared by all gems, so changing target loses nothing. They restart after each find starts hiding.
- The clock stops on gems already found, during a reveal, while away, and after 60 seconds without a tap. Otherwise a game left open overnight would fill the drawer.
- The guarantee takes effect at the next arrival of a missing gem.

**A hiding gem holds.** It arrives looking normal, but its health is raised to about **18 seconds** of the player's current strength (25 when approved; simulation showed that took ordinary players about 40 seconds), if that is more than its usual health. Otherwise an outgrown gem would shatter in one tap and the leak would never be seen. A gem that should have broken but doesn't is also part of the surprise.
- Strength is estimated from tap damage, drones, relics and the gem's trait, for a player tapping 4 times a second and hitting the weak point on 30% of taps.
- It pays the stage's usual shards per damage, so an old stage still earns less than the newest.
- Health is currently read from `stageHp(state.stage)` in `game.js`, `scene.js` and `ui.js`. All of these must use the current gem's own maximum.

**The leak.** The cracks show the wrong colour from the first one, growing stronger as the gem nears breaking.

**A hiding find is never lost.** "Hiding" is saved for that gem. After a stage change or a reload, the next copy on any stage arrives at full health, still hiding it, with health matched again. More than one gem can be hiding at once, so a player who leaves one unknowingly can still find others.

## Objects (call, please edit)

| Gem | Object | | Gem | Object |
| --- | --- | --- | --- | --- |
| Verdigris Geode | Bell | | Rose Relic | Ring |
| Amber Heart | Moth | | Glacier Core | Pocket watch |
| Drowned Sapphire | Anchor | | Brass Idol | Mask |
| Rust Garnet | Key | | Violet Engine | Gear |
| Moss Peridot | Seedling | | Ember Crown | Lantern |

## The reveal

About 5 seconds, as in mockup break B:

1. The shell bursts at normal speed. The stone hangs in the middle at about 60% size, dim at first, then lit, with soft rays behind it.
2. Its name and object appear: "Drowned Sapphire. An anchor, sealed inside."
3. It flies to the Collection button, which lights up.

Rules around it (call):
- The find is recorded at the moment of the break, so closing the game cannot lose it.
- The next gem waits for the reveal. Nothing takes damage and the combo is held, not run down.
- After 1.5 s, a tap skips to the end, but only after 0.75 s without tapping, so steady mining does not cut the reveal short.
- Pay, essence and stage unlocks are granted as usual. The essence animation is left out and any unlock message waits until the reveal ends.
- A break with no player present, such as by drones, reveals in the same way. The Collection button keeps a "new" dot until the drawer is opened.
- Sound: a low tone when the first crack leaks, and a rising chord for the reveal.
- Reduced motion: no flash, shake or turning rays. The stone fades in, holds, and fades to the button.

## The stone

- The same gem model and colour as its normal version, but clearer, so the object can be seen.
- The object is drawn inside the crystal shader, so the facets bend it. It is a dark brass silhouette with some thickness, turning slowly.
- **Someone who has not been told must be able to name each object** from the large view in the drawer. In the mockup the key in Rust Garnet failed this. Adjust size, tilt and clarity per gem until each passes; swap an object whose shape does not work.
- Ordinary gems must look and perform as they do now, so the stone gets its own shader variant.

## The drawer

```
+-- Collection ------------------------ 4 of 10 --- Close --+
| [geode*] [      ] [sapph*] [garnet*] [      ]             |
| [      ] [      ] [      ] [violet*] [Stage 10]           |
|-----------------------------------------------------------|
|  (large turning stone)   Drowned Sapphire                 |
|                          An anchor, sealed inside         |
|                          Found on stage 13, 14 December   |
|                          The 214th gem you broke          |
+-----------------------------------------------------------+
```

- Opens over the whole screen from a **Collection** button in the top bar, which shows the count.
- **Found:** the live stone, lit in its own colour.
- **Missing:** a carved hollow in the gem's shape. Selecting it shows the name, the stages that have it, and a button that goes to one of them. (call)
- **Stage not reached yet:** an empty space saying which stage to reach, with no shape. (call)
- **All ten:** a small brass plate with the date it was completed. Nothing else. (call)
- On phones the grid narrows and scrolls, and the details stay readable below it.
- Works by keyboard: focus moves into the drawer, Escape closes it, and focus returns to the button.
- The game keeps running while it is open. The mine behind it need not be drawn. If a find breaks free meanwhile, it is recorded, but its reveal waits until the drawer closes, so the moment is never missed. The drawer says that something has surfaced, and the next gem waits too. (call)

## Constraints
- Do not raise `SAVE_VERSION`. New fields need safe defaults in both `newState()` and `deserialize()`.
- Saved: finds (stage, break number, date, seen), which gems are hiding, and the hunt clock. A damaged hiding gem loads at full health.
- `game.js` stays free of clock and browser code; the date comes from `main.js`.
- All odds and thresholds go in `config.js`.
- No install or build step.
- "Erase progress" also erases the collection.

## Approaches
- *Luck by time (recommended):* every reached gem can be hunted at any time and no stage is faster. It needs hiding gems to be toughened so the leak is seen.
- *Luck per break, tough gems only:* simplest to explain, but simulation showed only two or three of the ten gems are the right toughness at any moment. Health grows 4x per stage and a gem returns only every ten stages.
- *Luck per break, any gem:* the best hunt becomes tapping stage 1, where a gem falls every second or so.
- *Clue plus luck, decided halfway (chosen, then dropped by the owner):* richer play, but it had the same toughness problem and needed ten workable clues.

## Checks
- **Rules tests:** odds and guarantee with a fixed `random`; when the clock stops; no rolls on found gems; matched health and its pay; a hiding find surviving a stage change and a reload; old saves loading.
- **Simulation:** hunting takes about the same time on an outgrown stage and a current one; hiding gems take roughly 12-45 seconds for tapping and drone-heavy players, with and without relics; stage pacing barely changes.
- **Browser:** leak, reveal, skip, drawer, phone size, keyboard and reduced motion, with no console errors.
- **Speed:** the drawer with ten finds, on a real phone if one is available. If it is slow, only the selected stone needs to turn.

## Left to the builder
Exact visuals, timing, sounds and layout within the mockup's direction; object shapes; code structure; small number changes the simulation calls for.

## After building
Update both GDD copies and `HANDOFF.md`.
