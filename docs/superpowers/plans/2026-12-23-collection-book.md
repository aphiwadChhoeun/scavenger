# Collection Book Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rare stones with lost objects inside hide in normal gems by luck, break free in a five-second reveal, and are kept in a ten-space drawer.

**Architecture:** `game.js` owns the hunt clock, the roll, the toughened gem and the find record. `scene.js` shows the leak and the reveal by reading state. A new `drawer.js` owns the full-screen collection and its own small renderer. The stone is the existing crystal shader with an optional block that draws an object from a mask texture.

**Tech Stack:** Plain JavaScript modules, vendored three.js 0.188, `node --test`. No build step.

**Spec:** [2026-12-23-collection-book-design.md](../specs/2026-12-23-collection-book-design.md)

**Visual reference:** `.superpowers/brainstorm/collection/rare-gems.html` ("Something inside", break B, drawer A). Reuse its ideas, not its code structure.

## Global Constraints

- Work on a new branch `collection-book`, cut from `gem-traits`. Do not push.
- Do not raise `SAVE_VERSION`. Every new saved field goes in both `newState()` and `deserialize()`.
- `game.js` has no clock, DOM or canvas. `scene.js`, `ui.js` and `drawer.js` never change state.
- All odds and thresholds live in `config.js`.
- No new dependency, install or build step.
- Ordinary gems must look and perform as they do now.
- No rewards for finds: no damage, income or currency.
- Amber (hues 25-60) stays reserved for weak points, combos and the main action.
- Reduced motion: no flash, shake or turning rays.

## Review Focus

1. The player changes stage in the middle of a reveal: the find is kept and the new gem arrives normally. (Task 2)
2. A drone breaks a hiding gem while the drawer is open: the reveal waits and plays in full on closing. (Task 5)
3. A save with damaged find data, or from before this feature, loads without losing other progress. (Task 2)
4. The player leaves a hiding gem unknowingly: other gems can still roll, and both finds survive. (Task 1)
5. The tab is hidden during a reveal: it carries on or ends cleanly, and the find is kept. (Task 4)

## Files

| File | Responsibility |
| --- | --- |
| `src/config.js` | `HUNT` numbers |
| `src/game.js` | Hunt clock, roll, toughened health, find record, reveal timing, saving |
| `src/objects.js` (new) | The ten objects: names and mask drawings |
| `src/stone.js` (new) | Builds a stone: gem solids plus the object inside |
| `src/crystal.js` | Optional object block in the crystal shader |
| `src/scene.js`, `src/audio.js` | Leak and reveal |
| `src/drawer.js` (new) | The collection screen |
| `src/ui.js`, `src/main.js`, `index.html`, `style.css` | Collection button and wiring |
| `test/hunt.test.js`, `test/objects.test.js` (new) | Tests |

---

### Task 1: Luck and the gem that holds

**Files:** Modify `src/config.js`, `src/game.js`, `src/ui.js` (lines 219, 242), `src/scene.js` (lines 267, 630). Create `test/hunt.test.js`.

**Interfaces produced:**
- `HUNT = { first: { average: 300, limit: 600 }, later: { average: 900, limit: 1800 }, idleSeconds: 60, holdSeconds: 18, tapsPerSecond: 4, weakShare: 0.3, revealSeconds: 5, skipAfter: 1.5, flySeconds: 0.7 }` (all seconds)
- State: `finds: (null | object)[]` and `hiding: boolean[]`, one per gem; `sinceRoll`, `sinceFind` (seconds); `held: number | null`; `idle` (starts at `HUNT.idleSeconds`, so the clock waits for a first tap)
- `maxHp(state): number` is `state.held ?? stageHp(state.stage)`
- `strength(state, stage = state.stage): number`, damage per second
- `goToStage(state, stage, random = Math.random): boolean`
- Event `{ type: 'leak' }` on the first damage to a hiding gem

**Decisions:**
- `holdSeconds` is 18. Simulated over relic sets on stages 1, 7 and 8, 25 made a no-relic player take 38-42 s. 18 gives about 16-30 s for that player, 12-24 s for a good aimer, and 14-43 s for someone watching with Hive Core and Echo Engine. A player who rarely taps and has no relics still takes 1-3 minutes.
- `strength` uses a combo of `round(comboMax / 2)`, or no combo bonus with Glass Hammer:
  `taps = tapsPerSecond x tapDamage x comboBonus x ((1 - weakShare) + weakShare x crit) x trait tap`;
  Storm Chisel adds `tapsPerSecond / stormTaps x tapDamage x comboBonus x crit x trait tap`;
  then add `dps x trait drone`. Missing trait values count as 1.
- An arrival is a respawn or a successful `goToStage`. Loading a save is not one. On arrival, if the gem has no find and is not hiding: roll, set `sinceRoll = 0`, and on a win set `hiding[gem] = true` and `sinceFind = 0`.
- `chance = 1 - exp(-sinceRoll / average)`, or 1 when `sinceFind >= limit`. Use `HUNT.first` while there are no finds and nothing is hiding.
- After the roll, if the gem is hiding, `held = round(strength x holdSeconds)` when that exceeds `stageHp`; otherwise `held = null`.
- `tick` adds `dt` to both clocks, including during a normal respawn, when `idle < idleSeconds` and this gem has no find and is not hiding. `tap` sets `idle = 0` even during a respawn.

- [ ] **Step 1: Create the branch:** `git switch -c collection-book`

- [ ] **Step 2: Write the failing tests** in `test/hunt.test.js`

```js
const never = () => 0.999, always = () => 0;
const found = { stage: 1, broken: 1, date: 0, seen: true };
/** A player with one find already, about to arrive at `stage`. */
function hunter({ since = 0, total = since, upgrades = {} } = {}) {
  const s = g.newState();
  Object.assign(s.upgrades, upgrades);
  s.unlocked = 40;
  s.stage = 9;
  s.finds[9] = found; // Ember Crown
  s.sinceRoll = since;
  s.sinceFind = total;
  return s;
}

test('the chance grows with time since the last roll', () => {
  const lucky = hunter({ since: 900 });           // 1 - 1/e = 0.632
  g.goToStage(lucky, 1, () => 0.63);
  assert.equal(lucky.hiding[0], true);
  assert.deepEqual([lucky.sinceRoll, lucky.sinceFind], [0, 0]);
  const unlucky = hunter({ since: 900 });
  g.goToStage(unlucky, 1, () => 0.64);
  assert.equal(unlucky.hiding[0], false);
  assert.deepEqual([unlucky.sinceRoll, unlucky.sinceFind], [0, 900]);
});
test('the first find comes sooner', () => {
  const s = hunter({ since: 300 });
  s.finds[9] = null;
  g.goToStage(s, 1, () => 0.63);
  assert.equal(s.hiding[0], true);
});
test('a find is guaranteed after 30 minutes', () => {
  const s = hunter({ since: 1, total: 1800 });
  g.goToStage(s, 1, never);
  assert.equal(s.hiding[0], true);
});
test('gems already found never hide another', () => {
  const s = hunter({ since: 1, total: 1800 });
  g.goToStage(s, 10, always);
  assert.equal(s.hiding[9], false);
  assert.equal(s.sinceFind, 1800);
});
test('the clock needs recent taps and a missing gem', () => {
  const s = hunter();
  g.goToStage(s, 1, never);
  g.tick(s, 1, never);
  assert.equal(s.sinceRoll, 0);                    // no tap yet
  g.tap(s, { random: never });
  for (let i = 0; i < 100; i++) g.tick(s, 1, never);
  assert.ok(s.sinceRoll >= 59 && s.sinceRoll <= 61);
  g.goToStage(s, 10, never);
  g.tap(s, { random: never });
  const before = s.sinceRoll;
  g.tick(s, 1, never);
  assert.equal(s.sinceRoll, before);
});
test('a hiding gem holds for about 18 seconds of strength', () => {
  const s = hunter({ total: 1800, upgrades: { chisel: 20 } });
  g.goToStage(s, 1, never);
  assert.equal(s.held, 14479);
  assert.equal(g.maxHp(s), 14479);
  assert.equal(s.hp, 14479);
  g.goToStage(s, 30, never);
  assert.equal(g.maxHp(s), g.stageHp(30));
});
test('a gem that is already tough enough keeps its health', () => {
  const s = hunter({ total: 1800 });
  g.goToStage(s, 1, never);
  assert.equal(s.held, null);
  assert.equal(s.hp, 300);
});
test('fractures follow the raised health', () => {
  const s = hunter({ total: 1800, upgrades: { chisel: 20 } });
  g.goToStage(s, 1, never);
  s.hp = 14479 * 0.75 + 1;
  assert.ok(g.tap(s, { random: never }).some((e) => e.type === 'fracture' && e.level === 1));
});
test('leaving a hiding gem keeps its find, and another gem can hide one too', () => {
  const s = hunter({ total: 1800 });
  g.goToStage(s, 1, never);
  s.sinceFind = 1800;
  g.goToStage(s, 2, never);
  assert.deepEqual(s.hiding.slice(0, 2), [true, true]);
  g.goToStage(s, 11, never);
  assert.equal(s.hiding[0], true);
});
test('the first damage to a hiding gem leaks once', () => {
  const s = hunter({ total: 1800 });
  g.goToStage(s, 1, never);
  assert.ok(g.tap(s, { random: never }).some((e) => e.type === 'leak'));
  assert.ok(!g.tap(s, { random: never }).some((e) => e.type === 'leak'));
});
```

- [ ] **Step 3: Run** `node --test test/hunt.test.js`. Expected: FAIL (`hiding` undefined).
- [ ] **Step 4: Implement** the interfaces above. Replace every current-gem use of `stageHp(state.stage)` in `game.js`, `scene.js` and `ui.js` with `maxHp(state)`. Leave the Stages list on `stageHp(stage)`.
- [ ] **Step 5: Run** `npm test`. Expected: all pass, including the 48 existing tests.
- [ ] **Step 6: Commit:** `Hide rare finds in gems by time spent mining`

---

### Task 2: Finding, reveal timing and saving

**Files:** Modify `src/game.js`, `test/hunt.test.js`.

**Interfaces**
- Consumes: Task 1 state and `HUNT`
- Produces: find record `{ stage, broken, date: number | null, seen: boolean }`; `state.reveal: boolean`; event `{ type: 'find', gem }`, after `break` in the same list; `huntStage(state, gem): number | null`

**Decisions:**
- On breaking a hiding gem: write the find with `date: null` and `seen: false`, clear `hiding[gem]`, set `reveal = true` and `respawn = revealSeconds`. Pay, essence and unlocks are unchanged. `main.js` fills in the date (Task 4).
- During a reveal the combo timer and hunt clock do not run. Reveal progress is `revealSeconds - respawn`.
- A tap during a reveal does nothing before `skipAfter`. After that it sets `respawn = min(respawn, flySeconds)`.
- `resetGem` clears `reveal`, so changing stage ends a reveal.
- `huntStage` returns the highest unlocked stage with this gem that `strength` breaks within 60 s, else the lowest one, or null if none is unlocked.
- Loading: `finds` entries need a whole `stage >= 1`, otherwise null. `broken` and `date` fall back to 0 and null; `seen` is true only if exactly true. `hiding[i]` is true only if exactly true and there is no find. Clocks use `amount()`. If the current gem is hiding, it loads at full `maxHp` with `held` recomputed, `fracture` 0 and `fuse` null.

- [ ] **Step 1: Write the failing tests**

```js
function hiding(stage = 1) {
  const s = hunter({ total: 1800 });
  g.goToStage(s, stage, never);
  return s;
}
const finish = (s) => { s.hp = 1; return g.tap(s, { random: never }); };

test('breaking a hiding gem records the find and starts the reveal', () => {
  const s = hiding(11);
  const types = finish(s).map((e) => e.type);
  assert.ok(types.indexOf('find') > types.indexOf('break'));
  assert.deepEqual(s.finds[0], { stage: 11, broken: 1, date: null, seen: false });
  assert.deepEqual([s.hiding[0], s.reveal, s.respawn], [false, true, 5]);
});
test('the reveal holds the combo and the next gem', () => {
  const s = hiding();
  s.combo = 10; s.comboTimer = 2;
  finish(s);
  g.tick(s, 4, never);
  assert.deepEqual([s.combo, s.comboTimer, s.reveal], [10, 2, true]);
  assert.deepEqual(g.tick(s, 1.1, never), [{ type: 'spawn' }]);
  assert.equal(s.reveal, false);
});
test('a tap skips the reveal, but not at once', () => {
  const s = hiding();
  finish(s);
  g.tick(s, 1, never); g.tap(s);
  assert.equal(s.respawn, 4);
  g.tick(s, 1, never); g.tap(s);
  assert.equal(s.respawn, 0.7);
});
test('changing stage during a reveal keeps the find', () => {
  const s = hiding();
  finish(s);
  g.goToStage(s, 2, never);
  assert.ok(s.finds[0]);
  assert.deepEqual([s.reveal, s.respawn, s.hp], [false, 0, g.stageHp(2)]);
});
test('finds and hiding gems survive a save', () => {
  const s = hiding();
  finish(s);
  s.sinceFind = 1800;
  g.goToStage(s, 2, never);
  s.hp = 5;
  const back = g.deserialize(g.serialize(s, 1));
  assert.deepEqual(back.finds, s.finds);
  assert.equal(back.hiding[1], true);
  assert.equal(back.hp, g.maxHp(back));
});
test('old and damaged saves load with an empty or repaired collection', () => {
  const old = JSON.parse(g.serialize(g.newState(), 1));
  for (const key of ['finds', 'hiding', 'sinceRoll', 'sinceFind']) delete old[key];
  old.wallet.shard = 77;
  const a = g.deserialize(JSON.stringify(old));
  assert.equal(a.wallet.shard, 77);
  assert.deepEqual(a.finds, Array(10).fill(null));
  old.finds = [{ stage: 'x' }, 5, { stage: 2, broken: -1, date: 'no', seen: 1 }];
  old.hiding = 'yes';
  old.sinceRoll = -4;
  const b = g.deserialize(JSON.stringify(old));
  assert.deepEqual(b.finds.slice(0, 3), [null, null, { stage: 2, broken: 0, date: null, seen: false }]);
  assert.ok(b.hiding.every((h) => h === false));
  assert.equal(b.sinceRoll, 0);
});
test('hunting goes to the toughest copy that breaks within a minute', () => {
  const s = hunter({ upgrades: { chisel: 20 } });  // about 804 damage a second
  assert.equal(g.huntStage(s, 0), 1);
  s.upgrades.chisel = 130;                       // about 10 million
  assert.equal(g.huntStage(s, 0), 11);
  s.unlocked = 3;
  assert.equal(g.huntStage(s, 5), null);
});
```

- [ ] **Step 2: Run** `node --test test/hunt.test.js`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the decisions above.
- [ ] **Step 4: Run** `npm test`. Expected: all pass.
- [ ] **Step 5: Commit:** `Record finds and time their reveal`

---

### Task 3: The stones and their objects

**Files:** Create `src/objects.js`, `src/stone.js`, `test/objects.test.js`. Modify `src/crystal.js`.

**Interfaces produced:**
- `OBJECTS`: ten `{ name, draw(ctx), tilt: [x, y], size }` in `GEMS` order. `name` includes its article: A bell, A moth, An anchor, A key, A seedling, A ring, A pocket watch, A mask, A gear, A lantern.
- `createStone(gem: number): { group: THREE.Group, pose(time: number, calm: boolean): void, light(value: number): void, dispose(): void }`
- `crystalMesh(solid, shared, object = null)`, where `object` holds the extra uniforms

**Decisions:**
- `draw` paints a 256 x 256 canvas, using the red channel for the shape and green for brightness, so details such as watch hands read as engraving. `objects.js` must not touch the DOM when imported.
- The shader block sits inside `#ifdef OBJECT`, just before `through *= pow(tint, ...)`. Ordinary gems do not define it, so their program is unchanged. The block crosses seven thin slabs around the heart, samples with `textureLod`, takes the nearest hit, shades it dark brass and stops the ray.
- Stones use weaker tinting so the object shows: start from the mockup's `len * 0.55 + 0.12`.
- `pose` turns the object slowly and keeps it within about 35 degrees of facing the player.
- Set all `weak` light strengths to 0. A new `THREE.Vector4()` has `w = 1`, which switches a light on.

- [ ] **Step 1: Write the failing test:** `OBJECTS.length === GEMS.length`; names are unique and match `/^An? /`; every `size` is 0.2-0.5; each `draw` calls at least one of `fill` or `stroke` on a stub context (a `Proxy` that records method names).
- [ ] **Step 2: Run** `node --test test/objects.test.js`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** the three files.
- [ ] **Step 4: Run** `npm test`. Expected: all pass.
- [ ] **Step 5: Look at all ten** at 320 px on a temporary page in `.superpowers/brainstorm/collection/`. Take a screenshot, then have a fresh subagent that has seen neither the spec nor this plan name each object. Adjust size, tilt or drawing until it names all ten, and record the result for Task 6.
- [ ] **Step 6: Commit:** `Add stones with lost objects inside`

---

### Task 4: The leak and the reveal

**Files:** Modify `src/scene.js`, `src/audio.js`, `src/main.js`.

**Interfaces**
- Consumes: `createStone`, `OBJECTS`, `state.hiding`, `state.reveal`, `state.respawn`, events `leak` and `find`
- Produces: `scene.setBookPoint(x, y)`, in mine coordinates, as the place the stone flies to; `leakHue(hue) = (hue + 110) % 360`, exported from `gems.js`

**Decisions:**
- While `hiding[gem]`, cracks use `leakHue`, and their heat is multiplied by 0.6 so the colour does not wash out to white.
- On `find`, the scene creates the stone. Timing follows state: it hangs at 0.62 scale, lights up from 0.5 s to 1.1 s, shows its name from 1 s, and flies during the last `flySeconds`. When `state.reveal` turns false for any reason, the stone is disposed.
- During a reveal, `essence` plays no animation or sound. An unlock message waits in `main.js` until `spawn` or a stage change.
- `main.js` handles `find` by setting `finds[gem].date = Date.now()` and saving at once.
- Reduced motion: the stone fades in and out in place, with still rays and no flash.
- Sound: `leak` is a low tone (110 Hz sliding to 82 Hz, 0.9 s). `find` is a rising chord starting 0.5 s after the break.

- [ ] **Step 1: Write the failing test** in `test/gems.test.js`: for every gem, `leakHue(hue)` is outside 25-60 and at least 60 degrees from the gem's own hue.
- [ ] **Step 2: Run** `node --test test/gems.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement**, then run `npm test`. Expected: all pass.
- [ ] **Step 4: Check in the browser** with `?debug`. Set `scavenger.state.sinceFind = 1800`, change stage, and break the gem. Confirm:
  - the leak colour shows from the first crack, and the health bar matches the raised health
  - the reveal plays in full, and a tap skips it only after 1.5 s
  - changing stage in the middle ends it, and the find is still in `state.finds`
  - hiding the tab for over a minute during a reveal leaves no stuck stone
  - reduced motion behaves as described, and there are no console errors
- [ ] **Step 5: Commit:** `Show the leak and reveal of a rare find`

---

### Task 5: The drawer

**Files:** Create `src/drawer.js`. Modify `index.html`, `style.css`, `src/ui.js`, `src/main.js`, `test/hunt.test.js`.

**Interfaces**
- Consumes: `createStone`, `OBJECTS`, `huntStage`, `buildGem`, find records
- Produces: `createDrawer({ onHunt(stage), onSeen(), onClose() }): { open(state), update(state, dt), setWaiting(boolean), isOpen: boolean }`; `markSeen(state)` in `game.js`

**Decisions:**
- Use a `<dialog>` with `showModal()`, which provides Escape, focus trapping and focus return.
- The Collection button sits beside the sound button, reading "Collection 4/10", with a dot while any find has `seen: false`. Opening calls `markSeen` and saves. `main.js` passes the button's position to `scene.setBookPoint` in `resize()`.
- One renderer, created on first opening and drawn only while open, copies each stone to its space. Hollows are 2D drawings of the model's front faces, drawn once per size.
- Selected find: name, object, "Found on stage 13, 14 December 2026", "The 214th gem you broke" (correct for 1st, 2nd, 3rd and 11th-13th). Leave out the date if it is null.
- Selected hollow: name, "Found on stages 3, 13", and a **Go to stage N** button using `huntStage`. It closes the drawer. If the player is already there, it reads "Keep mining".
- Not reached: "Reach stage N", not selectable.
- All ten: a brass plate with the latest find date.
- While the drawer is open the game ticks but `scene.draw` is skipped. If a batch of events contains `find`, `main.js` stamps and saves it, holds the whole batch, stops ticking, and calls `setWaiting(true)` ("Something has surfaced. Close the drawer to see it."). Closing plays the batch and resumes. That find stays unseen, and its space stays a hollow, until the reveal has played.
- "Erase progress" also clears any held batch.
- At 820 px and narrower: three columns, with the details below and the page scrolling.

- [ ] **Step 1: Write the failing test:** `markSeen` sets `seen` on every find, leaves null entries alone, and returns whether anything changed.
- [ ] **Step 2: Run** `node --test test/hunt.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement**, then run `npm test`. Expected: all pass.
- [ ] **Step 4: Check in the browser** at desktop size and 375 x 812. Confirm:
  - 0, 4 and 10 finds, and a stage not yet reached, each show correctly
  - keyboard only: open, move, select, Escape, and focus returns to the button
  - with drones finishing a hiding gem while the drawer is open, the message appears and the full reveal plays on closing
  - reloading while that message shows keeps the find
  - Erase progress empties the drawer, and the top bar fits on a phone
  - there are no console errors
- [ ] **Step 5: Commit:** `Add the collection drawer`

---

### Task 6: Prove it and hand it over

**Files:** Modify `tools/simulate.js`, `docs/GDD.md`, `/Users/achhoeun/src/agent/docs/specs/2026-12-22-scavenger-gdd.md`, `HANDOFF.md`, and the spec's status.

- [ ] **Step 1: Extend the simulator** to use a seeded `random` and print when each find appears. Run `npm run simulate -- 180` before and after the feature. Expected: each stage up to 15 clears within 10% of its earlier time, or within 30 s if that is larger.
- [ ] **Step 2: Compare hunts** with a scratch script. Start from a 60-minute player and hunt one missing gem on an outgrown stage and on a current one, 200 times each. Expected: average times within 15% of each other, near 13 minutes.
- [ ] **Step 3: Measure hold times** for the four play styles and five relic sets in Task 1's decision. Expected: usual and Hive Core players take 12-45 s. If not, change only `holdSeconds`.
- [ ] **Step 4: Measure speed** in a visible tab with ten finds. If the drawer averages under 40 frames a second, turn only the selected stone. Report real phones as unchecked unless one was used.
- [ ] **Step 5: Update the documents.** GDD: add a Built section for the collection, and remove item 2 from section 9. Handoff: files, `HUNT`, how to force a find with `?debug`, what was and was not checked. Keep both GDD copies identical (`diff` prints nothing).
- [ ] **Step 6: Run** `npm test` one last time, then commit: `Document the collection and check its balance`
