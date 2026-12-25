# Gem Coatings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A gem at mastery 10 sells a coating, paid for in its crystals, that gives the player's mining that gem's taste on any other gem. This is part 2 of the design.

**Architecture:** `tastes.js` merges a gem's own taste with the active coating into one rules object, so `game.js` and `scene.js` keep working from a single set of rules. `game.js` sells the coating and wears it down. The scene draws a borrowed taste with the effects that exist already, in the source gem's colour.

**Tech Stack:** Browser JavaScript modules, vendored three.js 0.188.0, Node's built-in test runner. Nothing to install, no build step.

**Spec:** [2026-12-24-gem-mastery-coatings-design.md](../specs/2026-12-24-gem-mastery-coatings-design.md), sections "Coatings", "What the player sees", "Saves" and "Balance"

## Global Constraints

- `game.js`, `tastes.js` and `targets.js` have no browser code and no clock. All balance numbers go in `config.js`.
- `scene.js` and `ui.js` never change game state. Changes go through `main.js`.
- `SAVE_VERSION` stays 2 and progress is kept. A new saved field goes in both `newState()` and `deserialize()`.
- One coating at a time. It carries only the helpful side of a taste. First version at mastery 10, improved at 20.
- One coat lasts 10 minutes. Buying the same one adds 10, up to 60. Buying another replaces it and loses the time left, after a second press.
- It wears only if the gem has taken damage in the last 3 seconds. It never wears while the game is closed.
- On its own gem it does nothing and does not wear.
- Pay while away ignores coatings.
- Only unlocked coatings are listed. Locked gems stay hidden.
- Amber is for weak points only. Reduced motion keeps the information and drops the movement.
- Work on a new branch, `coatings`, cut from `gem-tastes`. Do not touch `main`. Do not push.

## What differs from the design

The design leaves final numbers to the builder. Working its numbers through `expectedGain()` for four kinds of player gave these changes. Task 4 settles the values.

| Item | Design | Start with | Why |
| --- | --- | --- | --- |
| Sapphire high water | 1.65 / 1.95 | 1.45 / 1.65 | It never drops below normal, so it gave every player 32% and beat everything for careful ones |
| Peridot burst | 2.6 / 3.1 | 2 / 2.5 | Up to 63% for a fast player, far above the rest |
| Violet duration | 3 / 3.5 s | 2.5 / 3 s | Up to 71% for a fast player |
| Rose or Verdigris with the other | Both rules just apply | A flower puts one petal in a hole if it can, and its burst then gets the hole's bonus | A flower replaces the weak points that open in holes, so Rose on a mastered Verdigris Geode made the player 6% slower |

Two targets are added, because the design's "no single one is best" still allows a coating nobody would buy:

- No coating makes any gem slower for any simulated player (gain at least 0.99).
- Every coating comes within 0.1 of the best gain for at least one gem and player.

## Review Focus

1. A coating that runs out during a flower, a wind-up or a Volatile countdown: the gem's own progress is kept, the borrowed part goes, and no number becomes `NaN` (test in Task 3).
2. A gap between frames of up to 59 s, or a closed tab: the coating wears only while damage was being dealt (test in Task 3).
3. A save with a missing, broken or no longer earned coating loads without it and keeps everything else (test in Task 3).
4. A coating bought, replaced or run out while the gem is hidden behind Exchange: the gem looks and plays right on return (check in Task 5).
5. A double-click on a different coating must not skip the second-press question (check in Task 6).

## Files

| File | Change |
| --- | --- |
| `src/config.js` | `COATINGS`, `COAT`, `MASTERY.coat`; renamed burst fields |
| `src/tastes.js` | `coatingOf`, `rulesOf`, `coatStrengthAt`; mastery steps 10 and 20; gain of mixed rules |
| `src/game.js` | `rules(state, gem)`; price, purchase, wear, save |
| `src/targets.js` | A flower may put a petal in a hole |
| `src/scene.js` | Follows a change of rules on the same gem; borrowed colours |
| `src/ui.js`, `src/main.js`, `src/audio.js`, `index.html`, `style.css` | Workshop section, label, track, messages, sound |
| `tools/simulate.js` | Plays mixed rules; `coatGain()`; steady buying |
| `test/coatings.test.js` | New |

---

### Task 1: Coatings as data, and one merged set of rules

**Files:** Create `test/coatings.test.js`. Modify `src/config.js`, `src/tastes.js`, `src/game.js`, `test/tastes.test.js`.

**Interfaces:**
- Produces, in `config.js`:
  - `MASTERY = { stronger: [5, 15], looks: [5, 15, 20], coat: [10, 20], steps: [5, 10, 15, 20] }`
  - `COAT = { seconds: 600, most: 3600, pause: 3, minutes: 1 }`
  - `COATINGS`, one per gem in `GEMS` order. A list holds the first and the improved value.
  - In `TRAITS`, `overgrown.burst` becomes `mossBurst` and `blooming.burst` becomes `petalBurst`, so one object can hold both.
- Produces, in `tastes.js`:
  - `coatStrengthAt(best: number): 0 | 1 | 2`
  - `nextUnlock(best): 5 | 10 | 15 | 20 | null` (it gains 10)
  - `coatingOf(gem: number, strength: 1 | 2): object`, filled in and frozen as `tasteOf()` does
  - `rulesOf(gem, strength, coat: number | null = null, coatStrength = 1): object`

```js
export const COATINGS = [
  { name: 'Verdigris', hole: [1.5, 1.75], near: 0.7, text: 'Fractures leave holes. Taps inside one deal x{hole}.' },
  { name: 'Amber', stick: [[1, 1.25, 1.5], [1, 1.4, 1.8]], text: 'Weak points stay for three hits, each stronger.' },
  { name: 'Sapphire', cycle: 8, low: 1, high: [1.45, 1.65], text: 'A tide lifts your taps, up to x{high}.' },
  { name: 'Garnet', rust: [0.5, 0.7], text: 'While your combo lives, rust eats the gem.' },
  { name: 'Peridot', every: 4, most: 3, soften: 0, clear: 2, mossBurst: [2, 2.5], text: 'Harmless moss grows. Tap it away for a burst.' },
  { name: 'Rose', petals: 5, petalBurst: [1.5, 2], text: 'Weak points open as flowers. Hit all five petals for a burst.' },
  { name: 'Glacier', drone: [1.4, 1.6], text: 'Drones beside you deal x{drone}.' },
  { name: 'Brass', echo: [0.25, 0.4], text: 'Weak points strike twice, the second time weaker.' },
  { name: 'Violet', winds: 20, rush: [2.5, 3], trueHit: 1.5, rate: 6, text: '{winds} weak points wind a charge. Then every tap hits like one for {rush} s.' },
  { name: 'Ember', seconds: 15, breakBonus: [2, 2.5], thaw: [0.7, 1], text: 'Tap a gem and break it within {seconds} s for x{breakBonus} break bonus. Taps thaw Glacier Core.' },
];
```

- [ ] **Step 1: Write the failing tests** in `test/coatings.test.js`:

```js
test('mastery 10 gives a coating and 20 improves it', () => {
  assert.deepEqual([9, 10, 19, 20, 40].map(coatStrengthAt), [0, 1, 1, 2, 2]);
  assert.deepEqual([0, 5, 9, 10, 15, 20].map(nextUnlock), [5, 10, 10, 15, 20, null]);
});
test('every gem has a coating with finished text', () => {
  assert.equal(COATINGS.length, GEMS.length);
  GEMS.forEach((_, gem) => [1, 2].forEach((s) => assert.doesNotMatch(coatingOf(gem, s).text, /[{}]|undefined/)));
});
test('a coating adds its rule and keeps the gem its own name and text', () => {
  const mixed = rulesOf(5, 1, 1, 1); // Rose Relic with Amber
  assert.deepEqual([mixed.name, mixed.petals, mixed.stick], ['Blooming', 5, [1, 1.25, 1.5]]);
});
test('a coating does nothing on its own gem', () => {
  GEMS.forEach((_, gem) => assert.deepEqual(rulesOf(gem, 3, gem, 2), tasteOf(gem, 3)));
});
test('Glacier multiplies what a gem does to drones', () => {
  assert.ok(Math.abs(rulesOf(7, 1, 6, 1).drone - 0.25 * 1.4) < 1e-9);
  assert.equal(rulesOf(0, 1, 6, 2).drone, 1.6);
});
test('Ember thaws taps on Glacier Core only', () => {
  assert.equal(rulesOf(6, 1, 9, 1).tap, 0.7);
  assert.equal(rulesOf(6, 1, 9, 2).tap, 1);
  assert.equal(rulesOf(0, 1, 9, 2).tap, undefined);
});
test('moss from a coating does not soften taps', () => assert.equal(rulesOf(0, 1, 4, 1).soften, 0));
```

- [ ] **Step 2: Run** `node --test test/coatings.test.js`. Expected: FAIL, `coatStrengthAt` is not exported.

- [ ] **Step 3: Implement.** Share the text-filling part of `tasteOf()` with `coatingOf()`. The merge:

```js
export function rulesOf(gem, strength, coat = null, coatStrength = 1) {
  const own = tasteOf(gem, strength) ?? {};
  if (coat === null || coat === gem) return own;
  const { name, text, id, thaw, drone = 1, ...extra } = coatingOf(coat, coatStrength);
  const mixed = { ...own, ...extra };
  if (drone !== 1) mixed.drone = (own.drone ?? 1) * drone;
  if (thaw && own.tap < 1) mixed.tap = Math.max(own.tap, thaw);
  return Object.freeze(mixed); // cache it by all four arguments, as this runs every frame
}
```

- [ ] **Step 4: Rename the burst fields** in `game.js` and `expectedGain()`: `burst(state, from, id)` reads `mossBurst` when `from` is `'moss'`, otherwise `petalBurst`. Everywhere that asks "does this gem grow moss?" by reading `soften` must read `every` instead, because `soften` is now 0 for a coating (`runTaste()`, `expectedGain()`).

- [ ] **Step 5: Run** `npm test`. Expected: PASS. One edit is allowed in `test/tastes.test.js`: `nextUnlock` now stops at 10 as well. Until Task 6 the Gems tab words that step wrongly, which is fine on the branch.

- [ ] **Step 6: Commit** `Add coatings as data and merge them with a gem's taste`

---

### Task 2: Mining with two tastes at once

**Files:** Modify `src/game.js`, `src/tastes.js`. Test: `test/coatings.test.js`.

**Interfaces:**
- Consumes: `rulesOf`, `coatStrengthAt` (Task 1).
- Produces, in `game.js`:
  - `state.coat: { gem: number, seconds: number } | null`
  - `rules(state, gem = state.gem): object`, the merged rules. `gemTrait()` stays as the gem's own taste, for labels.
  - `taste.stick` is five long, for five petals. `taste.inHole: boolean` says whether any petal of this flower was hit inside a hole.
- `tap`, `tapScale`, `strike`, `scrape`, `burst`, `runTaste`, `tick`, `dealDamage` and `strength` use `rules()`. `awayRate()` and `derive()` do not.

- [ ] **Step 1: Write the failing tests.** `coated(gem, coat, best = 0, coatBest = 10)` opens every gem, sets both gems' `best`, goes to `gem` at level 60 and sets `state.coat = { gem: coat, seconds: 600 }`.

```js
test('petals under an Amber coating take three hits each', () => {
  const s = coated(5, 1);
  g.tap(s, { weak: true, point: 0 }); g.tap(s, { weak: true, point: 0 });
  assert.equal(Boolean(s.taste.petals[0]), false);
  const [hit] = g.tap(s, { weak: true, point: 0 });
  assert.equal(s.taste.petals[0], true);
  assert.equal(hit.held, false);
});
test('a faded petal starts the whole flower again, with its hits', () => {
  const s = coated(5, 1);
  g.tap(s, { weak: true, point: 2 });
  g.lapse(s, 2);
  assert.deepEqual([s.taste.petals, s.taste.stick], [[], [0, 0, 0, 0, 0]]);
});
test('a flower with a petal in a hole bursts into it', () => {
  const total = (hole) => {
    const s = coated(0, 5);
    return [0, 1, 2, 3, 4].flatMap((point) => g.tap(s, { weak: true, point, hole: hole && point === 0 })).find((e) => e.type === 'burst').damage;
  };
  assert.ok(Math.abs(total(true) / total(false) - 1.5) < 1e-9);
});
test('Brass repeats a hit, and a coating is weakened with the tap', () => {
  const s = coated(6, 7); // Glacier Core with Brass
  const [hit, echo] = g.tap(s, { weak: true });
  assert.equal(echo.type, 'echo');
  assert.ok(Math.abs(echo.damage - hit.damage * 0.25) < 1e-6);
});
test('Ember pays its bonus on a gem that is not Volatile', () => {
  const s = coated(0, 9);
  s.hp = 1;
  assert.equal(g.tap(s).find((e) => e.type === 'break').quick, true);
});
test('drones sent away ignore the coating', () => {
  const s = coated(0, 6);
  s.upgrades.drone = 5;
  const bare = { ...s, coat: null };
  assert.equal(g.awayRate(s, 1), g.awayRate(bare, 1));
});
test('a coating raises the strength used to size gems', () => {
  const s = coated(0, 2);
  assert.ok(g.strength(s) > g.strength({ ...s, coat: null }));
});
```

- [ ] **Step 2: Run** `node --test test/coatings.test.js`. Expected: the seven new tests FAIL.

- [ ] **Step 3: Implement.** In `strike()`, a petal counts as hit only when it is not `held`. `quick` must also require `trait.seconds`. `expectedGain()` for mixed rules: divide the petal burst by `stick.length` when both exist, use a hole share of 0.2 instead of `near` when there are petals (one petal in five), and multiply the petal burst by `1 + 0.75 * (hole - 1)`.

- [ ] **Step 4: Run** `npm test`. Expected: PASS, with no change to the balance tests, because nothing sets a coating in normal play yet.

- [ ] **Step 5: Commit** `Let a coating's taste work beside the gem's own`

---

### Task 3: Buying, wearing off and saving

**Files:** Modify `src/game.js`. Test: `test/coatings.test.js`.

**Interfaces:**
- Produces, in `game.js`:
  - `coatOpen(state, gem): boolean`: the gem is open and its `best` is at least 10
  - `coatPrice(state, gem): number`: crystals of that gem
  - `canCoat(state, gem): boolean`: it is open, paid for, and at least one coat below the 60-minute limit
  - `coat(state, gem): boolean`: buys one coat
  - `state.sinceDamage: number`: seconds since the gem last took damage. Not saved; starts at `COAT.pause`.
  - New event from `tick()`: `{ type: 'dry', gem }` when a coating runs out
  - `nextCrystalPrice()` also considers the gem's coating once it is open

**Price:** one minute of income from the source gem at its best level, using `strength()` on a copy of the state with no relics, no coating and `drones: null`:

```js
const plain = { ...state, equipped: [], coat: null, drones: null };
const { richness, bonusRate } = derive(plain);
const bonus = 1 + (FRACTURES.length * FRACTURE_BONUS + BREAK_BONUS) * bonusRate;
const shards = strength(plain, gem) * richness * levelPay(state.gems[gem].best) * bonus * 60 * COAT.minutes;
return Math.max(1, Number((shards / CRYSTAL_COST).toPrecision(2)));
```

**Tidying:** when the rules change on the same gem (bought, replaced, run out) or the player changes gem, a private `tidy(state)` clears only what the new rules lack: moss and its timer without `every`; petals and `inHole` without `petals`; sticky counts without `stick`; wind, rush and budget without `winds`; rust timer without `rust`; tide without `cycle`; `fuse = null` without `seconds`. If the new rules have `seconds`, the old ones did not and the gem is already damaged, `fuse = 0`, so buying Ember on a nearly broken gem earns nothing.

- [ ] **Step 1: Write the failing tests.** One `test()` each, with these assertions:

| Test name | Asserts |
| --- | --- |
| `a coating opens at mastery 10 and costs that gem's crystals` | `coat()` is false at `best` 9; at 10 with enough crystals it is true, and only that gem's `crystal` falls, by exactly `coatPrice()` |
| `the same coating adds 10 minutes, up to 60` | Six purchases give 3600; the seventh returns false and takes nothing; so does one with 3001 s left |
| `another coating replaces the first and its time` | After Amber ×3 then Verdigris: `{ gem: 0, seconds: 600 }` |
| `the price ignores relics, coating, combo and where the drones are` | Equal `coatPrice()` before and after changing each |
| `the price has two figures and grows with the player` | `Number(p.toPrecision(2)) === p`; larger after Chisel +10 |
| `it wears only within 3 s of damage` | After one tap, `advance(59)` with no drones uses 3 s (±0.2); with drones it uses 59 s (±0.2) |
| `it does not wear on its own gem or while closed` | Unchanged after tapping its own gem for 60 s, and after `collectOffline(state, 3600)` |
| `running out keeps the gem's own progress` | Violet Engine wound to 7 with a Peridot coating and one patch: after it dries, `wind` is 7, `moss` is `[]`, `coat` is null, and one `dry` event was returned |
| `Ember running out mid-countdown leaves no broken numbers` | Verdigris with Ember, damaged, dries, then breaks: `quick` is false and every shard count is finite |
| `Ember bought on a damaged gem gives no bonus until the next copy` | `fuse` is 0 after buying at half health |
| `a coating survives a reload, and a bad one is dropped` | Round trip keeps `{ gem, seconds }`. Dropped for: missing, `gem: 99`, a gem at `best` 9, `seconds: -1`, `seconds: "x"`. `seconds: 1e9` becomes 3600. Upgrades and gems are intact each time |

- [ ] **Step 2: Run** `node --test test/coatings.test.js`. Expected: the new tests FAIL, `g.coat` is not a function.
- [ ] **Step 3: Implement.** Set `sinceDamage = 0` in `dealDamage()`. In `tick()`, count it up and wear the coating before anything else happens in that step.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `Sell coatings and wear them down with mining`

---

### Task 4: Balance

**Files:** Modify `tools/simulate.js`, `src/config.js` (`COATINGS`, `COAT.minutes` only). Test: `test/balance.test.js`.

**Interfaces:**
- Produces, in `tools/simulate.js`:
  - `coatGain({ gem, coat, best, coatBest, player, upgrades, breakIn = null }): number`: shards earned with the coating over shards without. With `breakIn` in seconds, the gem has that much health at the player's strength and breaks repeatedly; otherwise it is too tough to break.
  - `simulate({ ..., coats: false })`: with `coats: true`, whenever less than a minute is left the player buys the coating with the best `expectedGain()` for the gem being mined, converting shards if needed.
- `playTap()` uses `rules()`, hits each petal until it is done, and puts one petal in five inside a hole.

- [ ] **Step 1: Write the failing tests.** Players: mixed (4 taps a second, 30% weak), careful (2, 80%), fast (8, 10%), watcher (0). Upgrades: the existing `EARLY` and `LATE`, and drones at 20 for the watcher.

| Test name | Asserts |
| --- | --- |
| `each first coating is worth having for someone` | For each coating, the best gain over gems and players is at least 1.15, and at most 1.6. Ember is measured with `breakIn: 10`; Ember on Glacier Core may reach 2.1 |
| `no coating slows anyone down` | Every gem × coating × player at own strength 1 and 3: at least 0.99 |
| `no coating is best everywhere` | The best coating differs between at least two gems for the mixed player, and between players |
| `every coating has a use` | Each comes within 0.1 of the best gain for at least one gem and player. Compare every coating both with and without `breakIn: 10`, so Ember gets a fair chance |
| `buying coatings steadily pays, but not too much` | `opened[9]` with `coats: true` is 0.8 to 1.0 times the time without |
| `coatings do not make the economy run away` | `simulate({ minutes: 600, coats: true }).runaway` is false |

- [ ] **Step 2: Run** `node --test test/balance.test.js`. Expected: the new tests FAIL, `coatGain` is not exported.
- [ ] **Step 3: Implement the simulator changes, then tune.** Change only coating numbers. Do not change tastes, upgrade prices or any existing limit: those were settled in part 1. If a target cannot be met, report the closest numbers instead of loosening it.
- [ ] **Step 4: Run** `npm test` and `npm run simulate`. Expected: PASS, and the simulation without coatings is unchanged from part 1 (tenth gem at 107.7 min).
- [ ] **Step 5: Keep it quick.** The whole of `npm test` should stay under about a minute. If the pair-by-pair test is slow, shorten each run, not the list of pairs.
- [ ] **Step 6: Commit** `Balance the coatings`

---

### Task 5: Showing a borrowed taste

**Files:** Modify `src/scene.js`, `src/targets.js`. Test: `test/targets.test.js`.

**Interfaces:**
- Consumes: `rules(state)` (Task 2).
- Produces: `flowerSpots(solids, random, holes = [])`, which puts a petal within 0.15 of a hole's middle whenever a ring that fits allows it.

- [ ] **Step 1: Write the failing test** `a flower puts a petal in a hole when there is one`: on every gem with a hole, over 20 seeds at each level, at least 80% of flowers have a petal within 0.15 of a hole, and the existing petal-gap checks still hold. Run it. Expected: FAIL.
- [ ] **Step 2: Implement** it by choosing a hole and an angle first, and falling back to today's search.
- [ ] **Step 3: Follow rule changes on the same gem.** In `match()`, set `trait = rules(state)`. When it is a different object from last time and the gem is the same: work out `holes` again, and reset weak points if flowers have started or stopped. Today both happen only when the gem changes or breaks.
- [ ] **Step 4: Fix two targets that could overlap.** A new flower removes any moss spot closer than `MOSS_GAP` to a petal, so `match()` finds it a new place, and moss avoids all five petals instead of only lit ones.
- [ ] **Step 5: Three marks on a petal.** `drawMarks()` and the `held` case in `play()` find a weak point by petal number when there is a flower.
- [ ] **Step 6: Colour by source.** Holes, petals and the winding ring use the hue of the gem that owns that taste, found by trait name in `GEMS`. On its own gem that is today's colour. Moss and rust have fixed colours, and the water line needs no change.
- [ ] **Step 7: Run** `npm test`. Expected: PASS.
- [ ] **Step 8: Check in the browser.** With `?debug`, set `scavenger.state.coat` on several gems. Look at each of the ten coatings, and at Rose with Amber, Rose with Peridot, Verdigris with Rose, and Violet Engine with Verdigris. Buy, replace and run out a coating while Exchange is showing, then go back. No console errors. Use a separate port or profile, not the owner's save.
- [ ] **Step 9: Commit** `Show a coating's taste on the gem`

---

### Task 6: Workshop section, label, track and messages

**Files:** Modify `src/ui.js`, `src/main.js`, `src/audio.js`, `index.html`, `style.css`.

**Interfaces:**
- Consumes: `coat`, `canCoat`, `coatOpen`, `coatPrice`, `rules`, the `dry` event (Task 3).
- Produces: `actions.coat(gem)` in `main.js`.

- [ ] **Step 1: Coatings section**, below the upgrades in the Workshop. Hidden until `coatOpen()` is true for some gem. One row per unlocked coating: name, text, price in that gem's crystals, button.

| Situation | Button | Extra line |
| --- | --- | --- |
| Can buy | `Coat` | |
| Active | `Add 10 min` | |
| Active, over 50 min left | `Full`, disabled | |
| Another is active | `Coat`, then `Replace Amber?` for 4 s after the first press | |
| Too few crystals, enough shards | Disabled | `Make crystals on the Exchange tab` |
| Glacier is active and drones are away | As above | `Needs the drones with you.` |

  Ignore a second press within 0.4 s of the first, so a double-click cannot replace a coating.
- [ ] **Step 2: Beside the gem.** A second line under the taste's rule: `Amber coating: Weak points stay for three hits, each stronger. 7 min left`. Show seconds in the last minute. On its own gem: `Amber coating: resting on its own gem`. The countdown bar shows whenever `rules(state).seconds` exists, so it also works with Ember.
- [ ] **Step 3: Mastery track.** Four steps: 5, 10, 15, 20. Next-step wording: `Next: break level 10 for the Peridot coating`, and `Next: break level 20 for a better coating and the final look`.
- [ ] **Step 4: Messages** in `main.js`. `climb()` reports `mastery` at every entry of `MASTERY.steps`.
  - Level 10: `Moss Peridot mastery 10: its coating is in the Workshop.`
  - Level 20: `Moss Peridot mastery 20: its coating is better, and it has its final look.`
  - Run out: `The Amber coating has worn off.` It must not replace a message that is already waiting.
- [ ] **Step 5: Sounds.** One for coating a gem and a softer one for running out, in `play()`.
- [ ] **Step 6: Check in the browser**, at full width and 375x812, by mouse and by keyboard: every row in the table above, the double-click case, the time left counting down only while mining, and a reload halfway.
- [ ] **Step 7: Run** `npm test`. Expected: PASS.
- [ ] **Step 8: Commit** `Sell coatings in the Workshop`

---

### Task 7: Play it through and update the documents

**Files:** Modify `docs/GDD.md`, `HANDOFF.md`, `README.md`, and the spec.

- [ ] **Step 1: Play from a new game** with a scripted clock to the first coating, buy it, let it run out, replace one, and reload with one active. Expected: no console errors and the totals add up.
- [ ] **Step 2: Compare frame cost** with and without a coating on the busiest pair (Violet Engine with Peridot, 12 drones). Expected: within 1 ms.
- [ ] **Step 3: Update the documents.** GDD: coatings move from "Later layers" into the rules, with final numbers. Spec: "Part 2 built", with the changes listed at the top of this plan. HANDOFF: how rules merge, how to add a coating, the new test count, and what was not checked. Mention that the owner's own copies need updating.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `Document coatings`
