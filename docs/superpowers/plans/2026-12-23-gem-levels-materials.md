# Gem Levels and Materials (Part 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the stage ladder and shared currencies with ten gems that each have their own levels, shards, crystals and upgrade, and let drones mine a second gem.

**Architecture:** `game.js` keeps all rules and gets a new state shape: a list of ten gem records plus which gem is being mined and where the drones are. The simulator becomes a function that a balance test can call. The page changes only after the rules pass.

**Tech Stack:** Plain JavaScript modules, three.js (in `vendor/`), Node's built-in test runner. Nothing to install.

**Spec:** [2026-12-23-gem-levels-materials-design.md](../specs/2026-12-23-gem-levels-materials-design.md). Read it with `HANDOFF.md` before starting.

## Global Constraints

- Code is in `/Users/achhoeun/src/dev/scavenger`. Work on a branch, `gem-levels`, not on `main`.
- No install or build step. `game.js` has no browser code and no clock. Balance numbers live in `config.js`.
- `scene.js`, `exchange.js` and `ui.js` never change game state; player actions go through `main.js`.
- Every saved field goes in both `newState()` and `deserialize()`.
- Relic effects, trait rules, combo, fractures and the rare-find odds do not change.
- Part 2 is out of scope. Do not mention milestones on screen.
- On screen say "level" and "gem", never "stage". Respect reduced motion.
- Update existing tests rather than deleting them, unless their rule is gone. Only the four essence-drop tests are deleted. "Every essence is used by a relic" becomes "every gem is used by exactly one relic".
- The game page is broken between Task 1 and the end of Task 5. That is expected; `npm test` must pass after every task.

## Review Focus

1. **The old save cannot be backed up** (storage full or blocked): the game runs, but never overwrites the old save. Task 5.
2. **The game closes just after a break:** the next level is there on return, not the one already broken. Task 1.
3. **A crystal level with plenty of shards but no crystals:** buying is refused, nothing is taken, and the row says crystals are needed. Tasks 2 and 5.
4. **Drones sent to a gem whose level 1 was never broken:** they earn at level 1 pay, not zero. Task 3.
5. **A damaged save** with the player or drones at a locked gem, or a level above the reachable one: it loads repaired. Tasks 1 and 3.

## Files

| File | Change |
| --- | --- |
| `src/config.js` | New health, pay, price and drone numbers; upgrades name a gem; relic prices in crystals. `CURRENCIES`, `RECIPES`, `STAGE`, `DROPS` go |
| `src/game.js` | New state and rules |
| `tools/simulate.js` | A gem-choosing player, exported as a function |
| `test/balance.test.js` | New: the spec's balance targets |
| `test/game.test.js`, `relics`, `traits`, `hunt` | Moved to the new state |
| `src/ui.js`, `index.html`, `style.css`, `src/main.js`, `src/drawer.js` | New screens and actions |
| `src/scene.js`, `src/drones.js`, `src/audio.js` | Gem instead of stage; no essence; drones leave and return |
| `src/exchange.js` | The machine takes the picked gem's colour and shape |
| `docs/GDD.md`, `HANDOFF.md`, `README.md` | Updated |

---

### Task 1: Gems, levels, own materials and saves

**Files:** Modify `src/config.js`, `src/game.js`. Test: `test/game.test.js`, `test/traits.test.js`, `test/hunt.test.js`, `test/relics.test.js`.

**Interfaces:**
- Produces, in `config.js`: `HEALTH = { base: 300, gemGrowth: 7, levelGrowth: 3 }`, `PAY_GROWTH = 1.25`, `OPEN_LEVEL = 3`, `CRYSTAL_COST = 100`. Each `UPGRADES` entry has `gem` (index in `GEMS`) in place of `currency`.
- Produces, in `game.js` (gems are indexes 0-9, levels start at 1):
  - State: `gem: 0`, `open: 1` (how many gems are open), `gems: [{ level: 1, best: 0, shard: 0, crystal: 0 }, ...]` (ten), `drones: null`. These replace `stage`, `unlocked`, `wallet`, `essence` and `dry`. `version` is 2.
  - `levelHp(gem, level)`, `levelPay(level)`, `topLevel(state, gem)` = `best + 1`
  - `gemTrait(gem, level)`: the level is accepted for part 2 and not used yet
  - `goToGem(state, gem, random)` and `goToLevel(state, level, random)` return booleans
  - `maxConvert(state, gem)`, `convert(state, gem, count)`
  - `strength(state, gem = state.gem, level = state.gems[gem].level)`, `huntLevel(state, gem)` (replaces `huntStage`)
  - `freshFromOld(text, now)`: a new state for a readable version 1 save, else null
  - The `break` event: `{ type: 'break', shards, quick, newLevel: boolean, opened: gemIndex | null }`
  - Finds are `{ level, broken, date, seen }`

- [ ] **Step 1: Write the failing tests** in `test/game.test.js`

```js
const breakIt = (s) => { s.hp = 1; const events = g.tap(s, { random: () => 0.999 }); return events.find((e) => e.type === 'break'); };
const next = (s) => g.tick(s, 5, () => 0.999);

test('health and pay grow with gem and level', () => {
  assert.deepEqual([g.levelHp(0, 1), g.levelHp(1, 1), g.levelHp(0, 3)], [300, 2100, 2700]);
  assert.deepEqual([g.levelPay(1), g.levelPay(3)], [1, 1.5625]);
});

test('damage pays only the gem being mined', () => {
  const s = g.newState();
  s.open = 2;
  g.goToGem(s, 1);
  g.tap(s);
  assert.deepEqual([s.gems[0].shard, s.gems[1].shard], [0, 1]);
});

test('a first break brings the next level, a replay does not', () => {
  const s = g.newState();
  assert.equal(breakIt(s).newLevel, true);
  assert.deepEqual([s.gems[0].level, s.gems[0].best], [2, 1]);
  next(s);
  assert.equal(s.hp, g.levelHp(0, 2));
  assert.equal(g.goToLevel(s, 1), true);
  assert.equal(breakIt(s).newLevel, false);
  next(s);
  assert.deepEqual([s.gems[0].level, s.gems[0].best], [1, 1]);
});

test('breaking level 3 of the newest gem opens the next, once', () => {
  const s = g.newState();
  const opened = [1, 2, 3, 4].map(() => { const e = breakIt(s); next(s); return e.opened; });
  assert.deepEqual(opened, [null, null, 1, null]);
  assert.deepEqual([s.open, s.gem], [2, 0]);
});

test('the tenth gem opens nothing', () => {
  const s = g.newState();
  s.open = 10;
  g.goToGem(s, 9);
  Object.assign(s.gems[9], { level: 3, best: 2 });
  assert.equal(breakIt(s).opened, null);
  assert.equal(s.open, 10);
});

test('only open gems and reached levels can be visited, and each gem keeps its level', () => {
  const s = g.newState();
  s.open = 2;
  Object.assign(s.gems[0], { level: 4, best: 5 });
  assert.equal(g.goToGem(s, 2), false);
  assert.equal(g.goToGem(s, 1), true);
  assert.equal(g.goToLevel(s, 2), false);
  assert.equal(g.goToGem(s, 0), true);
  assert.equal(s.hp, g.levelHp(0, 4));
  assert.equal(g.goToLevel(s, 6), true);
  assert.equal(g.goToLevel(s, 7), false);
  assert.equal(g.goToLevel(s, 0), false);
});

test('crystals are made from the same gem only', () => {
  const s = g.newState();
  s.gems[1].shard = 250;
  assert.equal(g.convert(s, 0, 1), false);
  for (const count of [3, 0, 1.5]) assert.equal(g.convert(s, 1, count), false);
  assert.equal(g.convert(s, 1, 2), true);
  assert.deepEqual([s.gems[1].shard, s.gems[1].crystal, s.gems[0].crystal], [50, 2, 0]);
});

test('closing the game just after a break returns at the next level', () => {
  const s = g.newState();
  breakIt(s);
  const loaded = g.deserialize(g.serialize(s, 1));
  assert.deepEqual([loaded.gems[0].level, loaded.hp], [2, g.levelHp(0, 2)]);
});

test('a damaged save is repaired', () => {
  const raw = { ...g.newState(), open: 2, gem: 7, gems: [{ level: 9, best: 2, shard: -5, crystal: 'x' }, null] };
  const s = g.deserialize(JSON.stringify(raw));
  assert.deepEqual([s.open, s.gem, s.gems.length], [2, 1, 10]);
  assert.deepEqual(s.gems[0], { level: 3, best: 2, shard: 0, crystal: 0 });
  assert.deepEqual(s.gems[1], { level: 1, best: 0, shard: 0, crystal: 0 });
});

test('an old save starts fresh and keeps only the sound setting', () => {
  const old = '{"version":1,"stage":9,"unlocked":9,"muted":true,"wallet":{"shard":5}}';
  assert.equal(g.deserialize(old), null);
  assert.deepEqual(g.freshFromOld(old, 7), { ...g.newState(7), muted: true });
  assert.equal(g.freshFromOld('nope', 7), null);
  assert.equal(g.freshFromOld(g.serialize(g.newState(), 1), 7), null);
});
```

- [ ] **Step 2: Move the existing tests to the new state.** In `traits.test.js` and `hunt.test.js`, the helpers set `open = 10` and call `goToGem`; use gem indexes 6 (Frozen), 7 (Mirrored), 9 (Volatile), 8 (plain). "Later laps keep them" becomes "every level keeps them". The hunt-target test becomes: with levels up to 8 reached, `huntLevel` returns the highest level whose `levelHp` is at most `strength(s, gem, level) * 60`, returns 1 when none is, and null for a locked gem. Relic tests that need a tough gem use gem 9 at level 5. Delete the four essence-drop tests; leave the crafting tests to Task 2 with `test.skip`.
- [ ] **Step 3: Run `npm test`.** Expected: FAIL, `g.levelHp is not a function` among others.
- [ ] **Step 4: Implement.** Decisions the tests do not show:
  - On a first break, raise `level` and `best` in `dealDamage` at the moment of the break, after `fullHp`, pay and the find's level have been read. The new gem still arrives after the respawn.
  - `UPGRADES` gem order: chisel 0, drone 1, lens 2, rhythm 3, resonance 4, veins 5, overclock 6, nightshift 7. For now `buy()` takes shards of that gem, keeps existing prices and refuses while the gem is locked. Task 2 replaces the prices.
  - `craft()`, `canCraft()` and `RELICS` prices may stay broken until Task 2.
- [ ] **Step 5: Run `npm test`.** Expected: PASS, with only the crafting tests skipped.
- [ ] **Step 6: Commit** `Give every gem its own levels, shards and crystals`

### Task 2: Upgrades with crystal levels, and relic prices

**Files:** Modify `src/config.js`, `src/game.js`. Test: `test/game.test.js`, `test/relics.test.js`.

**Interfaces:**
- Consumes: Task 1's state and `HEALTH.gemGrowth`.
- Produces: `config.js` `CRYSTAL_LEVEL = { every: 10, price: 2, counts: 3 }`, `DRONE_DAMAGE = 90`; upgrades `haul` (gem 8) and `shatter` (gem 9). `game.js`: `upgradeCost(upgrade, level)` returns `{ currency: 'shard' | 'crystal', amount }`; `effective(level)`; `nextCrystalPrice(state, gem)`; `derive()` also returns `bonusRate` and `awayShare`. `RELICS[i].price` is two crystal amounts, in the order of `gems`.

Base prices are before `x 7^gem`. No upgrade has a `max`.

| id | base | growth | Effect, with n = `effective(level)` |
| --- | --- | --- | --- |
| chisel | 15 | 1.3 | as now, from the raw level |
| drone | 40 | 1.33 | as now with `DRONE_DAMAGE` for 3, from the raw level |
| lens | 60 | 1.55 | +1 crit x n |
| rhythm | 60 | 1.6 | +5 max combo x n; +0.05 s window x min(level, 25) |
| resonance | 150 | 6 | damage x 1.25^n |
| veins | 150 | 5 | +25% shards x n |
| overclock | 60 | 1.8 | drone rate x 1.15^n |
| nightshift | 100 | 2 | +2 hours x n |
| haul | 100 | 2 | `awayShare` = 1 - 0.5 x 0.9^n |
| shatter | 100 | 2 | `bonusRate` = 1 + 0.2 x n, multiplying fracture and break bonuses |

Starting relic prices, tuned in Task 4: twin `[2e5, 2e5]`, storm `[4e4, 4e4]`, hive `[9e6, 9e6]`, glass `[3e6, 3e6]`, echo `[5e7, 5e7]`.

- [ ] **Step 1: Write the failing tests**

```js
const up = (id) => UPGRADES.find((u) => u.id === id);

test('every gem pays for exactly one upgrade', () => {
  assert.deepEqual(UPGRADES.map((u) => u.gem).sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('every 10th level costs crystals, at twice the ordinary price', () => {
  assert.deepEqual(g.upgradeCost(up('chisel'), 0), { currency: 'shard', amount: 15 });
  assert.deepEqual(g.upgradeCost(up('drone'), 0), { currency: 'shard', amount: 280 });
  assert.deepEqual(g.upgradeCost(up('chisel'), 9), { currency: 'crystal', amount: Math.ceil(15 * 1.3 ** 9 * 2 / 100) });
  assert.equal(g.upgradeCost(up('chisel'), 10).currency, 'shard');
});

test('a crystal level counts as three', () => {
  assert.deepEqual([9, 10, 11, 20].map(g.effective), [9, 12, 13, 24]);
});

test('a crystal level is refused without crystals, however many shards are held', () => {
  const s = g.newState();
  s.upgrades.chisel = 9;
  s.gems[0].shard = 1e9;
  const before = structuredClone(s);
  assert.equal(g.buy(s, 'chisel'), false);
  assert.deepEqual(s, before);
  s.gems[0].crystal = g.upgradeCost(up('chisel'), 9).amount;
  assert.equal(g.buy(s, 'chisel'), true);
  assert.deepEqual([s.gems[0].crystal, s.gems[0].shard], [0, 1e9]);
});

test('an upgrade is locked until its gem is open', () => {
  const s = g.newState();
  s.gems[1].shard = 1e6;
  assert.equal(g.buy(s, 'drone'), false);
  s.open = 2;
  assert.equal(g.buy(s, 'drone'), true);
});

test('Shatter raises fracture and break bonuses only', () => {
  const pay = (shatter) => {
    const s = g.newState();
    s.upgrades.shatter = shatter;
    const tap = g.tap(s)[0].shards;
    s.fracture = 3;
    s.hp = 1;
    return [tap, g.tap(s).find((e) => e.type === 'break').shards];
  };
  assert.deepEqual(pay(0), [1, 75]);
  assert.deepEqual(pay(5), [1, 150]);
});

test('Long haul nears full pay but never reaches it', () => {
  const share = (haul) => g.derive({ ...g.newState(), upgrades: { ...g.newState().upgrades, haul } }).awayShare;
  assert.equal(share(0), 0.5);
  assert.ok(Math.abs(share(1) - 0.55) < 1e-9);
  assert.ok(share(100) < 1);
});

test('the next crystal price is the nearest upgrade or relic', () => {
  const s = g.newState();
  assert.equal(g.nextCrystalPrice(s, 0), g.upgradeCost(up('chisel'), 9).amount);
  s.upgrades.chisel = 200;
  assert.equal(g.nextCrystalPrice(s, 0), RELICS.find((r) => r.id === 'twin').price[0]);
  s.relics.twin = true;
  assert.equal(g.nextCrystalPrice(s, 0), g.upgradeCost(up('chisel'), 209).amount);
});
```

  In `relics.test.js`, unskip and rewrite crafting: with one crystal too few of either gem, `craft` returns false and the state is unchanged; with the exact price it returns true, both gems' crystals are 0, shards are untouched and the relic is equipped; a second craft is refused. Also: every price is two positive whole numbers, and every gem is used by exactly one relic. The Echo Engine test expects `DRONE_DAMAGE * 3`.
- [ ] **Step 2: Run `npm test`.** Expected: FAIL on the new tests.
- [ ] **Step 3: Implement.** Rewrite the comment above `UPGRADES`: costs must still outgrow power, each path's sum is multiplied by `1 + ln(PAY_GROWTH) / ln(HEALTH.levelGrowth)`, about 1.2, and must stay below 1.
- [ ] **Step 4: Run `npm test`.** Expected: PASS, none skipped.
- [ ] **Step 5: Commit** `Charge each gem's own material for upgrades and relics`

### Task 3: Drones away, and pay while closed

**Files:** Modify `src/config.js`, `src/game.js`. Test: `test/game.test.js`, `test/relics.test.js`, `test/traits.test.js`.

**Interfaces:**
- Consumes: `derive().awayShare`, `derive().dps`, `levelPay`.
- Produces: `sendDrones(state, gem | null)` returns a boolean; `dronesAt(state, gem)`: do drones fight there when the player is on that gem; `awayRate(state, gem)`: shards per second; `collectOffline(state, seconds)` returns `{ gem, shards, seconds, capped }` or null. `state.drones` is a gem index, or null for "with the player". `OFFLINE.efficiency` is removed.

- [ ] **Step 1: Write the failing tests**

```js
function withDrones(at) {
  const s = g.newState();
  s.open = 3;
  s.upgrades.drone = 1;
  g.sendDrones(s, at);
  return s;
}

test('drones sent away earn that gem\'s shards and leave both gems whole', () => {
  const s = withDrones(1); // level 1 of gem 1 was never broken
  assert.deepEqual(g.tick(s, 1), []);
  assert.deepEqual([s.gems[1].shard, s.gems[0].shard, s.hp], [45, 0, 300]);
  assert.deepEqual(s.gems[1].best, 0);
});

test('away pay follows the best level broken, not the level chosen', () => {
  const s = withDrones(1);
  Object.assign(s.gems[1], { level: 1, best: 3 });
  assert.equal(g.awayRate(s, 1), 45 * g.levelPay(3));
});

test('drones fight beside a player who joins them, and stay when they leave', () => {
  const s = withDrones(1);
  g.goToGem(s, 1);
  assert.equal(g.tick(s, 1)[0].type, 'drone');
  g.goToGem(s, 2);
  assert.deepEqual(g.tick(s, 1), []);
  assert.equal(s.drones, 1);
});

test('drones with the player follow them', () => {
  const s = withDrones(null);
  g.goToGem(s, 2);
  assert.equal(g.tick(s, 1)[0].type, 'drone');
});

test('away drones keep earning while the next gem arrives', () => {
  const s = withDrones(1);
  s.respawn = 1.1;
  g.tick(s, 0.1);
  assert.ok(s.gems[1].shard > 0);
});

test('drones can only go to an open gem, and that survives a save', () => {
  const s = withDrones(1);
  for (const gem of [3, -1, 1.5]) assert.equal(g.sendDrones(s, gem), false);
  assert.equal(g.deserialize(g.serialize(s, 1)).drones, 1);
  assert.equal(g.deserialize(JSON.stringify({ ...s, drones: 8 })).drones, null);
  assert.equal(g.sendDrones(s, null), true);
});

test('pay while closed goes to the drones\' gem, or else the player\'s', () => {
  for (const [at, gem] of [[1, 1], [null, 0]]) {
    const s = withDrones(at);
    const pay = g.collectOffline(s, 3600);
    assert.deepEqual([pay.gem, pay.shards], [gem, 45 * 3600]);
    assert.equal(s.gems[gem].shard, pay.shards);
  }
});
```

  Extend the existing "do not change pay while away" tests for relics and traits to compare `awayRate` as well. Add to `relics.test.js`: with Hive Core equipped and drones away, `tick` leaves `combo` at 0.
- [ ] **Step 2: Run `npm test`.** Expected: FAIL, `g.sendDrones is not a function`.
- [ ] **Step 3: Implement.** `awayRate` uses `derive()` with no relics and no combo. `tick()` pays away drones before the respawn check. `strength()` counts drones only where `dronesAt()` is true. Sending or recalling sets `droneTimer` to 0.
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `Let drones mine a second gem`

### Task 4: Simulator and balance

**Files:** Rewrite `tools/simulate.js`. Create `test/balance.test.js`. Modify numbers in `src/config.js`.

**Interfaces:**
- Produces: `simulate({ minutes, drones = 'smart' })`, where `drones` is `'smart' | 'with' | 'away'`, returning `{ opened: number[] (minutes), share: number[] (0-1 per gem), purchases: [{ minute, id }], damage, incomeAtLevel3: number[] (shards a minute per gem), runaway: boolean }`. Run directly, it prints a table of these.

**The simulated player:** 4 taps a second, 30% on weak points, seed 1, no relics. Shops every 3 seconds, converting only what a crystal level needs. Every 10 seconds:
- For each open gem, score its upgrade as (gain in `ln(damage x pay)`) / (seconds to afford it there). Long haul's gain counts only while drones are away.
- Night shift counts as worth buying whenever its price is under 2 minutes of income.
- If the newest gem's current level would break within 90 seconds, mine that. Otherwise mine the best score.
- `smart` sends the drones to the second-best gem when that scores higher than their damage does here.

- [ ] **Step 1: Write the failing tests** in `test/balance.test.js`, one per target:

```js
const two = simulate({ minutes: 120 });

test('gems open at the intended pace', () => {
  assert.ok(two.opened[2] <= 3, `third gem at ${two.opened[2]}`);
  assert.ok(two.opened[9] >= 90 && two.opened[9] <= 150, `tenth gem at ${two.opened[9]}`);
});
test('no gem takes more than 30% of the time', () => {
  assert.ok(Math.max(...two.share) <= 0.3, two.share.map((x) => x.toFixed(2)).join(' '));
});
test('every gem stays worth buying from', () => {
  for (const { id, gem } of UPGRADES) {
    for (let from = two.opened[gem] + 30; from + 30 <= 120; from += 30) {
      assert.ok(two.purchases.some((p) => p.id === id && p.minute >= from && p.minute < from + 30), `${id} after ${from}`);
    }
  }
});
test('sending drones away is a fair choice', () => {
  const ratio = simulate({ minutes: 120, drones: 'away' }).damage / simulate({ minutes: 120, drones: 'with' }).damage;
  assert.ok(ratio >= 0.75 && ratio <= 1.25, `ratio ${ratio}`);
});
test('the economy does not run away in ten hours', () => {
  assert.equal(simulate({ minutes: 600 }).runaway, false);
});
test('each relic costs 2-8 minutes of income', () => {
  for (const { id, gems, price } of RELICS) {
    const minutes = (price[0] + price[1]) * CRYSTAL_COST / two.incomeAtLevel3[Math.max(...gems)];
    assert.ok(minutes >= 2 && minutes <= 8, `${id}: ${minutes}`);
  }
});
```

  `damage` is damage per second at the end. `runaway` is damage above 1e60 or any number that is not finite. If the tenth gem's level 3 falls after 120 minutes, read `incomeAtLevel3` from a longer run.
- [ ] **Step 2: Run `node --test test/balance.test.js`.** Expected: FAIL, first on the missing export, then on targets.
- [ ] **Step 3: Write the simulator, then tune `config.js` until all pass.** The spec's model predicts the hard part: Amber and Glacier get almost no time because taps outgrow drones. Change one number at a time, in this order: `DRONE_DAMAGE`, drone price growth, Overclock's price, Resonance's price. Leave `PAY_GROWTH` at or below 1.3; above that, one side's gems became worthless. Update pinned prices in earlier tests if a base changes.
- [ ] **Step 4: If a target still fails after a genuine attempt, stop and report** the closest numbers. Do not loosen a target or skip a test; the owner decides.
- [ ] **Step 5: Run `npm test` and `npm run simulate`.** Expected: PASS, and a readable table. Keep the whole suite under about 20 seconds.
- [ ] **Step 6: Commit** `Balance the ten gems against each other`

### Task 5: The playable page

**Files:** Modify `index.html`, `style.css`, `src/ui.js`, `src/main.js`, `src/drawer.js`, `src/scene.js`, `src/audio.js`, and the imports in `src/exchange.js`.

**Interfaces:**
- Consumes: everything `game.js` produces in Tasks 1-3.
- Produces: `main.js` actions `buy(id)`, `convert(gem, count)`, `craft(id)`, `toggleRelic(id)`, `goToGem(gem)`, `changeLevel(by)`, `sendDrones(gem | null)`, `pickGem(gem)`. `ui.walletCells` is `{ shard, crystal }`. `scene.renew()` shows a fresh gem when only the level changed. `exchange.convert(gem, count, size)`.

- [ ] **Step 1: Gem instead of stage in `scene.js`.** `matchStage` compares `state.gem`; models and cracks keep using `gem + 1`. Remove the essence drop (`drops`, `drawDrop`, its event and its sound in `audio.js`).
- [ ] **Step 2: Level changes.** `goToLevel` keeps the same model, so `main.js` calls `scene.renew()` after it, or sets `replaced` while the machine is in view.
- [ ] **Step 3: Wallet, header and Workshop,** following the spec's sketch.
  - Wallet: the current gem's shards and crystals in its hue. On the Exchange tab, those of the picked gem.
  - Header: "Level 7" between arrows, which change level. The up arrow lights when a higher level is available.
  - Workshop: one row per upgrade in gem order, tinted by hue, showing level, effect, price and held / needed. A crystal level shows its price in crystals, and "Make crystals on the Exchange tab" when they are short. A locked row says "Break Drowned Sapphire level 3 to open Rust Garnet". A row for another open gem has a Go button.
- [ ] **Step 4: Gems tab** (replaces Stages; ids `tab-gems`, `gems`). Ten fixed rows: name, level, trait, upgrade, shards, crystals, then "You are here" or Go, and Send drones or Recall. Drone buttons are hidden until the first drone is bought. Locked rows say what opens them. Erase progress stays at the bottom.
- [ ] **Step 5: Drones away on the main view:** "Drones: at Amber Heart" with a Recall button. Hive Core and Echo Engine cards add "Needs the drones with you" while they are away.
- [ ] **Step 6: Relics tab.** Remove the essence tally and its note. Prices list both gems' crystals as held / needed.
- [ ] **Step 7: Exchange tab.** A row of open gems to pick from, starting on the current gem each time the tab opens, then Make 1, 10 and Max. The machine may keep its old colours until Task 6.
- [ ] **Step 8: Drawer.** Use `state.gem`, `state.open` and `huntLevel`. Finds read "Found at level 4". Missing gems read "Mine this gem at any level". The button goes to the gem, then the level.
- [ ] **Step 9: Messages.** When a gem opens: "Rust Garnet is open. Its shards improve Rhythm." Pay while closed: "Your drones mined 12.4K Amber Heart shards in 2 hours."
- [ ] **Step 10: Old saves in `main.js`.** If `deserialize` returns null and `freshFromOld` does not: copy the text to `scavenger-save-v1` unless that key exists, then start and show "Scavenger has changed: every gem now has its own levels and materials, so a new game has begun." If the copy fails, never write `scavenger-save` this session, and show the existing "blocking saves" message.
- [ ] **Step 11: Check in the browser** with `preview_start` (name `scavenger`), at desktop and phone sizes, with no console errors:
  - Break Verdigris to level 3; Amber opens, is announced, and can be visited.
  - Step a level down and up: full health and clean cracks each time.
  - Buy a shard level and a crystal level; try a crystal level with none.
  - Send drones, recall them, join them; reload and find them where they were.
  - Put a version 1 save in storage and reload: the backup exists, the message shows once, and sound stays off if it was off. Repeat with `localStorage.setItem` failing for the backup key: `scavenger-save` still holds the old text a minute later.
  - `?debug`: force a find, watch the reveal, then use the drawer's Go button.
- [ ] **Step 12: Run `npm test`, then commit** `Show gems, levels and materials on the page`

### Task 6: The machine takes the gem's colour and shape

**Files:** Modify `src/exchange.js`, `src/audio.js`, `test/conversion.test.js` (names only).

**Interfaces:**
- Consumes: `pickGem`, `nextCrystalPrice`, `exchange.convert(gem, count, size)`.
- Produces: `exchange.setGem(gem)`; `onLand(gem)`. In `conversion.js` orders, `from` and `to` are both the gem index, so orders for the same gem still join and others wait.

- [ ] **Step 1: Colours.** Replace `LIGHTS` with two colours per gem from its hue: shards duller and darker, crystals bright and saturated. An idle machine eases to the picked gem's colours.
- [ ] **Step 2: Shapes.** Build a gem's product models on first use, from `buildGem(gem + 1)`, and keep them. `prepare()` builds one, so shaders are ready.
- [ ] **Step 3: Flight and gauges.** Crystals fly to the crystal wallet cell. If the player has picked another gem meanwhile, they still fly there but the total does not hop. The left gauge compares shards with `CRYSTAL_COST`, the right compares crystals with `nextCrystalPrice`.
- [ ] **Step 4: Check in the browser:** all ten gems, the three order sizes, switching gem mid-order, leaving mid-order, reduced motion, and a find freed while on this tab. Amber Heart and Brass Idol must stay readable.
- [ ] **Step 5: Run `npm test`, then commit** `Tint the converter machine by gem`

### Task 7: Drones fly off and back

**Files:** Modify `src/drones.js`, `src/scene.js`. Test: `test/drones.test.js`.

**Interfaces:**
- Consumes: `dronesAt(state, state.gem)`.
- Produces: `drones.pose(level, time, charge, edge, calm, here = true)`. `arrival(arrived, dt, here)` returns the next 0-1 position, exported for the test.

- [ ] **Step 1: Write the failing test**

```js
test('drones leave and return within a second, and never overshoot', () => {
  let at = 1;
  for (let i = 0; i < 60; i++) at = arrival(at, 1 / 60, false);
  assert.equal(at, 0);
  for (let i = 0; i < 60; i++) at = arrival(at, 1 / 60, true);
  assert.equal(at, 1);
  assert.equal(arrival(0.5, 0, false), 0.5);
});
```

- [ ] **Step 2: Run it.** Expected: FAIL, `arrival` is not exported.
- [ ] **Step 3: Implement.** Leaving drones follow the arrival path backwards and stay drawn until they are gone. With reduced motion they shrink and grow in place. Coming back is not a new look, so it must not trigger the upgrade pop.
- [ ] **Step 4: Check in the browser:** send, recall, join by changing gem, buying a drone while they are away, reduced motion.
- [ ] **Step 5: Run `npm test`, then commit** `Fly the drones off to the gem they mine`

### Task 8: Documents and a last full check

**Files:** Modify `docs/GDD.md`, its copy `/Users/achhoeun/src/agent/docs/specs/2026-12-22-scavenger-gdd.md`, `HANDOFF.md`, `README.md`, and the spec's status line.

- [ ] **Step 1: GDD.** Rewrite sections 3 to 8 and 10 where they mention stages, currencies, essence or old numbers, using the final `config.js` values and `npm run simulate` output. Add part 2 to section 9. Keep both copies identical; `diff` must print nothing.
- [ ] **Step 2: HANDOFF.** Update how it fits together, common changes, the save-version warning, the test counts, and what has and has not been checked.
- [ ] **Step 3: Search for leftovers:** `grep -rniE "essence|prism|RECIPES|CURRENCIES|stage" src index.html tools test`. Expected: only `stage` used for the exchange's 3D scene and in `buildGem`'s parameter.
- [ ] **Step 4: Play from a new game for ten minutes** in the visible browser. Watch the console, and check the frame rate against the figures in `HANDOFF.md`. Record what was not checked.
- [ ] **Step 5: Mark the spec "Part 1 built", run `npm test`, and commit** `Document gem levels and materials`
