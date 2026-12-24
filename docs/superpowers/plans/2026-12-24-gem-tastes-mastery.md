# Gem Tastes and Mastery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every gem plays differently from its first tap, and breaking levels 5, 15 and 20 deepens that. This is part 1 of the design; coatings are part 2 and get their own plan.

**Architecture:** Taste numbers live in `config.js`. A new `tastes.js` holds the pure sums, and `game.js` applies them and keeps their short-lived state in `state.taste`. A new `targets.js` picks places on the gem, `scene.js` draws them and reports what a tap hit, and `main.js` passes that to the rules.

**Tech Stack:** Browser JavaScript modules, vendored three.js 0.188.0, Node's built-in test runner. Nothing to install, no build step.

**Spec:** [2026-12-24-gem-mastery-coatings-design.md](../specs/2026-12-24-gem-mastery-coatings-design.md)

## Global Constraints

- `game.js`, `tastes.js` and `targets.js` have no browser code and no clock. All balance numbers go in `config.js`.
- `scene.js` and `ui.js` never change game state. Changes go through `main.js`.
- `SAVE_VERSION` stays 2 and progress is kept. A new saved field goes in both `newState()` and `deserialize()`.
- Pay while away ignores tastes. The seven new tastes never weaken drones.
- Mastery comes from `best`: strength 2 from 5, strength 3 from 15, final look from 20.
- Nothing on screen mentions coatings or a level 10 unlock yet.
- Amber is for weak points only. Reduced motion keeps the information and drops the movement.
- The gem's outline, size and place on the screen do not change.
- Work on a branch, `gem-tastes`, not on `main`. Do not push.

## Starting numbers that differ from the design

The design leaves final numbers to the builder, within its targets (15-50% gain at strength 1, at most 75% at strength 3). Working the sums through for 4 taps a second with 30% on weak points gives these changes:

| Taste | Design | Start with | Why |
| --- | --- | --- | --- |
| Overgrown burst | 1 / 1.5 / 2 | 4.2 / 4.8 / 5.4 | Clearing moss costs more taps than the burst repaid, so the gem was slower |
| Corroding rust | 0.25 / 0.35 / 0.5 | 0.6 / 0.9 / 1.2 | A usual half-full combo gave only about 7% |
| Tidal high water | 1.5 / 1.75 / 2 | 1.6 / 1.9 / 2.2 | The average was only 10% above normal |
| Hollow | Holes only | 70% of new weak points open inside a hole, once there is one | Weak hits are most of a player's damage, so a bonus on ordinary taps fades to nothing |

Task 4 settles the final values.

## Review Focus

1. A keyboard-only player on Moss Peridot must be able to clear moss (test in Task 3).
2. A long gap between frames, up to 59 s, must not pile up moss, rust or tide (test in Task 3).
3. A burst or second strike that breaks a gem hiding a find must give one break and one find (test in Task 2).
4. Reloading halfway through a flower or a wind-up must load cleanly, and so must a save from before this change (test in Task 1).
5. A weak point fading just as the gem breaks or the player changes gem must not disturb the next gem (test in Task 2).

## Files

| File | Change |
| --- | --- |
| `src/config.js` | `TRAITS` grows to ten tastes; `MASTERY` |
| `src/tastes.js` | New. Mastery, current taste, tide, estimated gain |
| `src/targets.js` | New. Where holes, petals and moss go |
| `src/game.js` | Applies tastes in `tap()`, `strike()` and `tick()` |
| `src/scene.js`, `src/crystal.js`, `src/audio.js` | Shows and sounds them |
| `src/looks.js` | New. The three mastery looks |
| `src/ui.js`, `src/main.js`, `index.html`, `style.css` | Labels, mastery track, messages, input |
| `tools/simulate.js` | Plays the tastes; measures each one |
| `test/tastes.test.js`, `test/targets.test.js` | New |

---

### Task 1: Mastery and the ten tastes as data

**Files:** Create `src/tastes.js`, `test/tastes.test.js`. Modify `src/config.js`, `src/game.js`, `src/scene.js`, `src/ui.js`, `test/traits.test.js`.

**Interfaces:**
- Produces, in `config.js`: `MASTERY = { stronger: [5, 15], looks: [5, 15, 20] }`, and `TRAITS` below. Every array is indexed by strength - 1.
- Produces, in `tastes.js`:
  - `strengthAt(best: number): 1 | 2 | 3`
  - `lookAt(best: number): 0 | 1 | 2 | 3`
  - `nextUnlock(best: number): 5 | 15 | 20 | null`
  - `tasteOf(gem: number, strength = 1): object`: the gem's entry with each array replaced by its value at that strength, plus `id`, and `text` as a finished string
  - `freshTaste(): { tide: 0, wind: 0, rush: 0, budget: 0, stick: [0, 0], petals: [], moss: [], mossTimer: 0, mossId: 0, rustTimer: 0 }`
- Produces, in `game.js`: `gemTrait(state, gem = state.gem)`, replacing `gemTrait(gem, level)`. `state.taste` is `freshTaste()` and is not restored from a save. `state.toldMastery: boolean` is saved.

```js
export const TRAITS = {
  hollow: { name: 'Hollow', hole: [1.5, 1.75, 2], near: 0.7, text: 'Each fracture leaves a hole. Taps inside one deal x{hole}.' },
  sticky: { name: 'Sticky', stick: [[1, 1.25, 1.5], [1, 1.4, 1.8], [1, 1.5, 2]], text: 'A weak point stays for three hits, each stronger.' },
  tidal: { name: 'Tidal', cycle: 8, low: 0.7, high: [1.6, 1.9, 2.2], text: 'Taps deal up to x{high} at high water, and less at low.' },
  corroding: { name: 'Corroding', rust: [0.6, 0.9, 1.2], text: 'While your combo lives, rust eats the gem.' },
  overgrown: { name: 'Overgrown', every: 4, most: 3, soften: 0.15, clear: 2, burst: [4.2, 4.8, 5.4], text: 'Moss softens taps. Tap it away for a burst.' },
  blooming: { name: 'Blooming', petals: 5, burst: [1.5, 2, 2.5], text: 'Hit five petals in a row for a burst.' },
  wound: { name: 'Wound up', winds: 20, rush: [3, 3.5, 4], trueHit: 1.5, rate: 6, text: '{winds} weak points wind it up. Then every tap hits like one for {rush} s.' },
  frozen: { name: 'Frozen', tap: 0.35, drone: [2, 2.3, 2.6], text: 'Taps deal about a third. Drones deal x{drone}.' },
  mirrored: { name: 'Mirrored', drone: 0.25, echo: [0, 0.25, 0.5], text: 'Drones deal a quarter.' },
  volatile: { name: 'Volatile', seconds: 15, breakBonus: [3, 3.5, 4], text: 'Tap it and break it within {seconds} s for x{breakBonus} break bonus.' },
};
```

`GEMS[i].trait`, in order: hollow, sticky, tidal, corroding, overgrown, blooming, frozen, mirrored, wound, volatile. When `echo` is above 0, Mirrored's text becomes `Drones deal a quarter. Weak points strike twice.`

- [ ] **Step 1: Write the failing tests** in `test/tastes.test.js`

```js
test('mastery follows the best level broken', () => {
  assert.deepEqual([0, 4, 5, 14, 15, 40].map(strengthAt), [1, 1, 2, 2, 3, 3]);
  assert.deepEqual([0, 5, 15, 19, 20, 40].map(lookAt), [0, 1, 2, 2, 3, 3]);
  assert.deepEqual([0, 5, 15, 20].map(nextUnlock), [5, 15, 20, null]);
});
test('every gem has its own taste, with finished text', () => {
  assert.equal(new Set(GEMS.map((gem) => gem.trait)).size, 10);
  for (let gem = 0; gem < 10; gem++) for (const s of [1, 2, 3]) assert.doesNotMatch(tasteOf(gem, s).text, /[{}]|undefined/);
});
test('a taste keeps its strength at lower levels', () => {
  const s = g.newState();
  s.gems[0] = { ...s.gems[0], best: 15, level: 1 };
  assert.equal(g.gemTrait(s).hole, 2);
});
test('taste progress is not saved, and older saves load', () => {
  const s = g.newState();
  s.taste.wind = 12;
  s.taste.petals = [true, true];
  assert.deepEqual(g.deserialize(g.serialize(s, 0)).taste, freshTaste());
  const { taste, toldMastery, ...old } = s;
  const loaded = g.deserialize(JSON.stringify(old));
  assert.deepEqual(loaded.taste, freshTaste());
  assert.equal(loaded.toldMastery, false);
  assert.equal(g.newState().toldMastery, true);
});
```

- [ ] **Step 2:** Run `node --test test/tastes.test.js`. Expected: FAIL, `tastes.js` not found.
- [ ] **Step 3:** Add the data, `tastes.js`, and the state fields. Change every caller of `gemTrait` in `game.js`, `scene.js`, `ui.js` and `tools/simulate.js` to the new signature. In `strength()` and `huntLevel()` the level argument no longer affects the taste.
- [ ] **Step 4:** In `test/traits.test.js`, replace the first test with one that checks the three old gems at `best` 0: Frozen `tap` 0.35 and `drone` 2, Mirrored `drone` 0.25, Volatile `seconds` 15 and `breakBonus` 3. Leave the others as they are.
- [ ] **Step 5:** Run `npm test`. Expected: all pass.
- [ ] **Step 6:** Commit: `Give every gem a taste that grows with mastery`

---

### Task 2: Tastes that change aiming

Hollow, Sticky, Blooming, Wound up, and Mirrored's second strike.

**Files:** Modify `src/game.js`, `test/tastes.test.js`.

**Interfaces:**
- Consumes: `gemTrait(state)`, `state.taste`, from Task 1.
- Produces:
  - `tap(state, { weak = false, point = 0, hole = false, moss = null, blind = false } = {})`. `point` is the weak point's index, or the petal's index (0-4) on a Blooming gem. `blind` marks a keyboard tap.
  - `lapse(state, point: number): void`, called when a weak point fades unhit. It sets `stick[point]` to 0 and empties `petals`. It ignores an index that does not exist.
  - The `tap` event gains `point` (null unless a real weak point was hit), `held` (the point stays), `rushed`, `hole` and `moss`.
  - New events: `{ type: 'echo', damage, scale, shards }`, `{ type: 'burst', from: 'petals' | 'moss', id, damage, scale, shards }`, `{ type: 'wound', seconds }`.
  - The `break` event gains `mastery`: 5, 15 or 20 when that break first reached it, else null.

Rules the tests do not show:
- **One weak hit** is `tapDamage * comboBonus * crit * scale`, worked out at that moment. Bursts use it. They add no combo and no winding, and Mirrored does not repeat them.
- **Nothing more happens to a broken gem.** If a hit breaks it, its second strike or burst is dropped.
- **Lightning** adds combo, winds and is repeated by Mirrored. It leaves `stick` and `petals` alone.
- **Wound up:** `budget` refills at `rate` a second up to 2, and each rushed tap spends 1. A tap with no budget is ordinary, but still does not end a Glass Hammer combo. Real weak points need no budget. `rush` counts down in `tick()` only while a gem is there.
- **Clearing:** `resetGem()` clears `stick`, `petals`, `moss` and `mossTimer`. `goToGem()` also clears `wind`, `rush` and `budget`. The tide always keeps running.

- [ ] **Step 1: Write the failing tests.** `at(gem, best = 0)` returns a state with all gems open, that `best`, level 40 health, and the player there.

```js
test('a hole multiplies a tap, and adds to a weak point', () => {
  near(hit(at(0), { hole: true }), hit(at(0)) * 1.5);
  near(hit(at(0, 15), { weak: true, hole: true }), hit(at(0, 15), { weak: true }) * 2);
  near(hit(at(1), { hole: true }), hit(at(1))); // only on a Hollow gem
});
test('a sticky point stays for three hits, each stronger', () => {
  const s = at(1);
  const hits = [1, 2, 3, 4].map(() => { s.combo = 0; return g.tap(s, { weak: true })[0]; });
  assert.deepEqual(hits.map((e) => e.held), [true, true, false, true]);
  near(hits[1].damage, hits[0].damage * 1.25);
  near(hits[2].damage, hits[0].damage * 1.5);
  near(hits[3].damage, hits[0].damage);
});
test('with Twin Fault each sticky point counts its own hits', () => {
  const s = at(1);
  g.tap(s, { weak: true, point: 0 });
  g.tap(s, { weak: true, point: 1 });
  assert.deepEqual(s.taste.stick, [1, 1]);
  g.lapse(s, 0);
  assert.deepEqual(s.taste.stick, [0, 1]);
});
test('five petals burst, in any order, and a faded one starts again', () => {
  const s = at(5);
  const petal = (point) => g.tap(s, { weak: true, point }).filter((e) => e.type === 'burst');
  assert.equal([1, 0, 2, 3].flatMap(petal).length, 0);
  g.lapse(s, 4);
  assert.equal([0, 1, 2, 3].flatMap(petal).length, 0);
  assert.equal(petal(4)[0].from, 'petals');
  assert.deepEqual(s.taste.petals, []);
});
test('20 weak points wind the engine, then every tap is one', () => {
  const s = at(8);
  let events = [];
  for (let i = 0; i < 20; i++) events = g.tap(s, { weak: true });
  assert.equal(events.find((e) => e.type === 'wound').seconds, 3);
  g.tick(s, 0.2);
  const [tap] = g.tap(s);
  assert.ok(tap.weak && tap.rushed && tap.point === null);
  assert.equal(s.taste.wind, 0);
});
test('frantic tapping gains nothing more while wound up', () => {
  const s = at(8);
  s.taste.rush = 3;
  let rushed = 0;
  for (let i = 0; i < 20; i++) { g.tick(s, 0.05); rushed += g.tap(s)[0].rushed ? 1 : 0; }
  assert.ok(rushed >= 5 && rushed <= 8, `${rushed}`);
});
test('mirrored gems repeat weak hits from strength 2', () => {
  assert.equal(g.tap(at(7), { weak: true }).some((e) => e.type === 'echo'), false);
  const events = g.tap(at(7, 5), { weak: true });
  near(events.find((e) => e.type === 'echo').damage, events[0].damage * 0.25);
});
test('a burst that breaks a hiding gem gives one break and one find', () => {
  const s = at(5);
  s.hiding[5] = true;
  s.taste.petals = [true, true, true, true];
  const tap = structuredClone(s);
  s.hp = g.tap(tap, { weak: true, point: 4 })[0].damage + 1;
  const types = g.tap(s, { weak: true, point: 4 }).map((e) => e.type);
  assert.equal(types.filter((t) => t === 'break').length, 1);
  assert.equal(types.filter((t) => t === 'find').length, 1);
});
test('a late lapse does not disturb the next gem', () => {
  const s = at(5);
  g.goToGem(s, 1);
  g.tap(s, { weak: true });
  g.lapse(s, 4);
  assert.deepEqual(s.taste.stick, [1, 0]);
});
test('a break says when it reaches a mastery step', () => {
  const s = at(0, 4);
  s.gems[0].level = 5;
  s.hp = 1;
  assert.equal(g.tap(s).find((e) => e.type === 'break').mastery, 5);
});
```

- [ ] **Step 2:** Run `node --test test/tastes.test.js`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement in `game.js`.
- [ ] **Step 4:** Run `npm test`. Expected: all pass.
- [ ] **Step 5:** Commit: `Add the tastes that change aiming`

---

### Task 3: Tastes that change over time

Tidal, Corroding and Overgrown.

**Files:** Modify `src/tastes.js`, `src/game.js`, `test/tastes.test.js`.

**Interfaces:**
- Produces `tideAt(taste, seconds): number` in `tastes.js`: `low + (high - low) * (0.5 - 0.5 * cos(2π * seconds / cycle))`, or 1 for a gem with no tide.
- Produces events `{ type: 'moss', id }` when a patch grows and `{ type: 'rust', damage, scale, shards }`.
- `state.taste.moss` is an array of `{ id, hits }`, oldest first. The scene reads it to place patches.

Rules the tests do not show:
- `scale` for taps, lightning, rust and bursts is `tap * tide * (1 - soften * patches)`. Drones use only `drone`.
- Rust is dealt every 0.5 s: `0.5 * rust * (combo / comboMax)` weak hits. If it breaks the gem, drones do not fire in that step.
- A tap on moss is not a weak hit and does not end a Glass Hammer combo. Its second hit clears the patch, then the burst uses the softening that is left.

- [ ] **Step 1: Write the failing tests**

```js
test('the tide runs from low to high and back', () => {
  const taste = tasteOf(2, 1);
  near(tideAt(taste, 0), 0.7); near(tideAt(taste, 4), 1.6); near(tideAt(taste, 8), 0.7);
});
test('the tide moves taps and leaves drones alone', () => {
  const low = at(2), high = at(2);
  high.taste.tide = 4;
  near(hit(high) / hit(low), 1.6 / 0.7);
  low.upgrades.drone = high.upgrades.drone = 1;
  near(volley(high), volley(low));
});
test('rust needs a combo, and grows with it', () => {
  const rust = (combo) => {
    const s = at(3);
    Object.assign(s, { combo, comboTimer: 10 });
    return g.tick(s, 0.5).find((e) => e.type === 'rust')?.damage ?? 0;
  };
  assert.equal(rust(0), 0);
  assert.ok(rust(25) > rust(10));
});
test('moss grows to three patches and softens taps, not drones', () => {
  const s = at(4);
  const clean = hit(structuredClone(s));
  g.advance(s, 59, () => {});
  assert.equal(s.taste.moss.length, 3);
  near(hit(s), clean * 0.55);
});
test('two taps clear moss and it bursts', () => {
  const s = at(4);
  g.advance(s, 4.2, () => {});
  const { id } = s.taste.moss[0];
  assert.equal(g.tap(s, { moss: id }).some((e) => e.type === 'burst'), false);
  assert.equal(g.tap(s, { moss: id }).find((e) => e.type === 'burst').id, id);
  assert.equal(s.taste.moss.length, 0);
});
test('keyboard taps clear the oldest moss', () => {
  const s = at(4);
  g.advance(s, 8.4, () => {});
  const [, second] = s.taste.moss;
  g.tap(s, { blind: true });
  g.tap(s, { blind: true });
  assert.equal(s.taste.moss[0].id, second.id);
});
test('clearing moss keeps a Glass Hammer combo', () => {
  const s = at(4);
  s.relics.glass = true; s.equipped = ['glass'];
  g.advance(s, 4.2, () => {});
  Object.assign(s, { combo: 5, comboTimer: 2 });
  g.tap(s, { moss: s.taste.moss[0].id });
  assert.equal(s.combo, 5);
});
test('a long gap leaves nothing piled up', () => {
  for (let gem = 0; gem < 10; gem++) {
    const s = at(gem);
    Object.assign(s, { combo: 25, comboTimer: 2.5 });
    g.advance(s, 59, () => {});
    assert.ok(Number.isFinite(s.hp) && s.taste.moss.length <= 3 && s.taste.rustTimer < 0.5);
  }
});
```

- [ ] **Step 2:** Run `node --test test/tastes.test.js`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. `tick()` returns early in several places today; restructure it so time-based tastes run even with no drones.
- [ ] **Step 4:** Run `npm test`. Expected: all pass. Tests that tap on Drowned Sapphire may need the tide set first; do not loosen their assertions.
- [ ] **Step 5:** Commit: `Add the tide, rust and moss`

---

### Task 4: Estimates, simulation and final numbers

**Files:** Modify `src/tastes.js`, `src/game.js`, `src/config.js`, `tools/simulate.js`, `test/balance.test.js`, `test/tastes.test.js`.

**Interfaces:**
- Produces `expectedGain(taste, { taps, weakShare, crit, comboShare }): number` in `tastes.js`: the average multiplier on a player's tap damage. It is 1 when `taps` is 0. `strength()` uses it with `HUNT`'s player and a `comboShare` of 0.5, or 0 with Glass Hammer. The simulator's `power()` uses it for each gem it weighs up.
- Produces `tasteGain({ gem, best, player, upgrades, seconds = 1200 }): number` in `simulate.js`: total damage with the taste, divided by total damage without it, on a gem too tough to break. It removes `GEMS[gem].trait` for the second run and restores it in `finally`.

With `base = taps * (1 - weakShare + weakShare * crit)` and `w = taps * weakShare`:

| Taste | Expected gain |
| --- | --- |
| Hollow | `1 + w * crit * 0.75 * near * (hole - 1) / base` |
| Sticky | `1 + w * crit * (mean(stick) - 1) / base` |
| Tidal | `(low + high) / 2` |
| Corroding | `1 + rust * comboShare * crit / base` |
| Overgrown | `(1 - soften) * (base * max(0, 1 - clear / every / taps) + burst * crit / every) / base` |
| Blooming | `1 + 0.8 * w * crit * burst / petals / base` |
| Wound up | `(fill * base + rush * crit * (w * trueHit + min(taps - w, rate))) / ((fill + rush) * base)`, where `fill = winds / w`; 1 if `w` is 0 |
| Frozen, Mirrored | `tap`, and `1 + w * crit * echo / base` |

The simulated player taps the oldest moss with its next ordinary tap, hits petals in order, and lands a `near` share of its weak hits in a hole once there is one.

- [ ] **Step 1: Write the failing tests** in `test/balance.test.js`

```js
const mixed = { tapsPerSecond: 4, weakShare: 0.3 }, watcher = { tapsPerSecond: 0, weakShare: 0 };
const NEW = [0, 1, 2, 3, 4, 5, 8];
const EARLY = { chisel: 10, drone: 0 }, LATE = { chisel: 60, lens: 30, rhythm: 30, drone: 0 };
test('each new taste helps a mixed player by a fair amount', () => {
  for (const gem of NEW) for (const upgrades of [EARLY, LATE]) {
    const first = tasteGain({ gem, best: 0, player: mixed, upgrades });
    const last = tasteGain({ gem, best: 15, player: mixed, upgrades });
    assert.ok(first >= 1.15 && first <= 1.5, `${GEMS[gem].name} starts at ${first}`);
    assert.ok(last > first && last <= 1.75, `${GEMS[gem].name} ends at ${last}`);
  }
});
test('no new taste slows a player who only watches', () => {
  for (const gem of NEW) assert.ok(tasteGain({ gem, best: 0, player: watcher, upgrades: { drone: 20 } }) >= 0.999);
});
```

And in `test/tastes.test.js`: `expectedGain` is 1 for all ten tastes with `taps: 0`, and finite for `weakShare` 0 and 1.

- [ ] **Step 2:** Run `node --test test/balance.test.js`. Expected: FAIL, `tasteGain` is not exported.
- [ ] **Step 3:** Implement both functions and teach the simulated player the tastes.
- [ ] **Step 4: Tune.** Run `npm test` and `npm run simulate`. Change taste numbers first, then `UPGRADES` prices, until the new tests and every existing balance test pass. Do not change a test's limits. If they cannot all be met, stop and report which conflict.
- [ ] **Step 5:** Write the final numbers into the design's tables.
- [ ] **Step 6:** Commit: `Balance the gem tastes`

---

### Task 5: Targets on the gem

Holes, sticky points, petals and moss, on screen and under the finger.

**Files:** Create `src/targets.js`, `test/targets.test.js`. Modify `src/scene.js`, `src/main.js`.

**Interfaces:**
- Produces, in `targets.js`. A spot is `{ point: [x, y, z] }` in the gem's own space, and `gem` is what `buildGem()` returns:
  - `holeSpots(gem, level): spot[]`: one for each fracture so far. Start at the middle of `gem.chunks[i]` and step 0.08 at a time towards the centre until `frontHit` finds a surface facing the player.
  - `flowerSpots(solids, random): spot[]`: five, evenly around a circle of radius 0.3 that fits on the gem, at least 0.3 apart
  - `mossSpot(solids, avoid: spot[], random): spot`: at least 0.35 from everything in `avoid` when there is room
- `scene.hitTest(x, y)` returns null or `{ weak, point, hole, moss }`, ready for `tap()`. A weak point wins over moss.
- `scene.update(dt, elapsed)` returns the indexes of weak points that faded unhit. `main.js` calls `game.lapse()` for each.
- Keyboard taps in `main.js` become `game.tap(state, { blind: true })`.

- [ ] **Step 1: Write the failing tests** for all ten gems with `seededRandom(1)`: `holeSpots` returns 0, 1, 2 and 3 spots at levels 0-3, each on a surface with `normal[2] > 0`; `flowerSpots` returns five on the surface, at least 0.3 apart; `mossSpot` keeps 0.35 from two given spots at level 0; the same seed gives the same places.
- [ ] **Step 2:** Run `node --test test/targets.test.js`. Expected: FAIL, `targets.js` not found.
- [ ] **Step 3:** Implement `targets.js`. Run the tests again. Expected: PASS.
- [ ] **Step 4:** Wire the scene.
  - Move a weak point only when `event.point !== null && !event.held`. A held point restarts its age.
  - On a Blooming gem, lit weak points are the first unhit petals, one or two with Twin Fault, fewer when fewer are left. Other petals are drawn faintly. A burst or a lapse makes a new flower.
  - New weak points avoid moss. On a Hollow gem with a hole, a new one opens inside a hole with chance `near`.
  - Moss follows `state.taste.moss` by `id`, not events, so patches that grew behind the Exchange tab appear on return.
  - Work holes out from the gem's current fracture, so a reload puts them back.
- [ ] **Step 5:** Draw them: a lit cavity for a hole; three marks on a sticky point's ring that go out one by one; petals around a small centre; moss with a clear edge that thins after one tap. Only weak points are amber.
- [ ] **Step 6:** Check in the browser with `?debug`, on gems 0, 1, 4 and 5: each target can be hit where it is drawn, a faded petal restarts the flower, and there are no console errors. Repeat at 375 x 812 and with Twin Fault equipped.
- [ ] **Step 7:** Run `npm test`. Expected: all pass. Commit: `Show holes, sticky points, petals and moss`

---

### Task 6: Tide, rust, winding, bursts and sound

**Files:** Modify `src/scene.js`, `src/crystal.js`, `src/audio.js`, `src/cavelight.js`, `test/cavelight.test.js`.

**Interfaces:** Consumes `state.taste`, `tideAt()` and the events from Tasks 2 and 3. Produces crystal shader uniforms `water` (height in the gem, -1 to 1, or -2 for none) and `rust` (0 to 1).

- [ ] **Step 1:** Add `burst` to the tests in `test/cavelight.test.js`: it lights the cave more than a weak hit and less than a fracture. Run it. Expected: FAIL. Add it to `HITS`. Expected: PASS.
- [ ] **Step 2:** Tide: a bright water line inside the gem at the height `tideAt()` gives. With reduced motion the line still moves, without ripples.
- [ ] **Step 3:** Rust: colour spreads from the cracks with `combo / comboMax`. It must not look like the leak of a rare find.
- [ ] **Step 4:** Winding: a ring around the gem fills with `wind / winds`. While `rush` is above 0 it spins and drains. With reduced motion it only drains.
- [ ] **Step 5:** Events. `burst`: ring, shards and a damage number at the moss or the flower's centre. `echo`: a smaller number beside the first, 0.08 s later. `rust`: a small number every other time, so numbers do not crowd. `wound`: a flash of the ring.
- [ ] **Step 6:** Sounds, each under 0.6 s and quieter than a weak hit: a rising note for each sticky hit and petal, a chord for a burst, a click for each wind, a whirr for `wound`, a rustle when moss grows or is tapped, and a soft wash at high water. Rust is silent.
- [ ] **Step 7:** Check gems 2, 3, 7 (with `best` 5) and 8 in the browser, then again with reduced motion. No console errors.
- [ ] **Step 8:** Run `npm test`. Expected: all pass. Commit: `Show the tide, rust, winding and bursts`

---

### Task 7: Mastery looks

**Files:** Create `src/looks.js`. Modify `src/crystal.js`, `src/scene.js`.

**Interfaces:** Consumes `lookAt(best)`. Produces `createLooks(): { group, setGem(gem, index, stage), setLevel(solids), pose(time, calm), dispose() }`. `group` is added to `holder`.

- [ ] **Step 1:** Stage 1: a crystal shader uniform `veins` (0 or 1) that draws glowing veins in the gem's colour.
- [ ] **Step 2:** Stage 2: 8 to 12 small crystals on the surface, instanced, placed from a seed. Any whose surface breaks away disappears with it. They stay inside the gem's outline as the player sees it, and never cover a weak point.
- [ ] **Step 3:** Stage 3: a crown of floating shards above the gem, instanced. It turns slowly, or stays still with reduced motion.
- [ ] **Step 4:** Each stage includes the ones before it. A new look arrives with the next copy, not at the break.
- [ ] **Step 5:** Check all ten gems at `best` 0, 5, 15 and 20: stages are easy to tell apart, a hiding gem looks like any other, and weak points stay readable on Amber Heart and Brass Idol. Compare frame time with `main` in a visible tab, at stage 3 with 12 drones. It must still hold the screen's refresh rate.
- [ ] **Step 6:** Run `npm test`. Expected: all pass. Commit: `Give gems a new look at mastery 5, 15 and 20`

---

### Task 8: Names, track and messages

**Files:** Modify `src/ui.js`, `src/main.js`, `src/scene.js`, `src/audio.js`, `index.html`, `style.css`.

**Interfaces:** Consumes `gemTrait(state, gem)`, `nextUnlock(best)`, `MASTERY`, the `break` event's `mastery` and `state.toldMastery`.

- [ ] **Step 1:** Beside the gem, show the taste's name and text at its current strength. The Volatile timer still works.
- [ ] **Step 2:** In the Gems tab, each open gem shows its taste, its text and a track of 5, 15 and 20 with reached steps filled. The line below reads:
  - `Next: break level 5 for a stronger Hollow and a new look`, and the same for 15
  - `Next: break level 20 for the final look`
  - `Mastered`
  
  The track has a text label for screen readers. Locked gems stay hidden.
- [ ] **Step 3:** The message when a break reaches a step: `Verdigris Geode mastery 5: Hollow is stronger, and it has a new look.` At 20: `Verdigris Geode mastery 20: its final look.` It uses `news` in `main.js`, so it waits for a reveal, and shows even if Exchange is open.
- [ ] **Step 4:** A mastery break is fuller: a second ring, more shards and three more notes, with the same 1.1 s wait.
- [ ] **Step 5:** On load, if `toldMastery` is false and any `best` is 5 or more, show for 9 s: `Every gem now has its own taste, and yours have mastery from the levels you broke. See the Gems tab.` Then set `toldMastery` and save. If no gem qualifies, set it quietly.
- [ ] **Step 6:** Check in the browser: an existing save shows the message once and keeps its progress; the track at `best` 0, 5, 15 and 20; a phone-sized layout; nothing mentions coatings.
- [ ] **Step 7:** Run `npm test`. Expected: all pass. Commit: `Show tastes and mastery on the page`

---

### Task 9: Whole check and documents

**Files:** Modify `docs/GDD.md`, `HANDOFF.md`, `README.md`, the design.

- [ ] **Step 1:** Play from a new game for at least ten minutes in the browser at normal speed. Then visit all ten gems on a debug save, with each relic equipped once, a rare find on Rose Relic and Moss Peridot, and Exchange opened in the middle of each.
- [ ] **Step 2:** Run `npm test` and `npm run simulate`. Expected: all pass, and the tenth gem opens at 90-150 minutes.
- [ ] **Step 3:** Update GDD sections 4, 5, 9 and 10 with the new rules and measured pacing, the README's file table, and the handoff: the new files, `gemTrait`'s new signature, how to add a taste, what was checked and what was not. Mark part 1 built in the design. The owner's copies under `/Users/achhoeun` are not on this machine, so tell the owner they need updating.
- [ ] **Step 4:** Commit: `Document gem tastes and mastery`
- [ ] **Step 5:** Hand over to the owner to play before part 2 is planned.
