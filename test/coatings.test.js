// Coatings: one gem's taste on another gem.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COATINGS, GEMS } from '../src/config.js';
import * as g from '../src/game.js';
import { coatStrengthAt, coatingOf, nextUnlock, rulesOf, tasteOf } from '../src/tastes.js';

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
  assert.equal(mixed.text, tasteOf(5).text);
});
test('a coating does nothing on its own gem', () => {
  GEMS.forEach((_, gem) => assert.deepEqual(rulesOf(gem, 3, gem, 2), tasteOf(gem, 3)));
});
test('Glacier multiplies what a gem does to drones', () => {
  assert.ok(Math.abs(rulesOf(7, 1, 6, 1).drone - 0.25 * 1.4) < 1e-9);
  assert.equal(rulesOf(0, 1, 6, 2).drone, 1.6);
});
test('Ember thaws taps on Glacier Core only', () => {
  assert.equal(rulesOf(6, 1, 9, 1).tap, 0.6);
  assert.equal(rulesOf(6, 1, 9, 2).tap, 1);
  assert.equal(rulesOf(0, 1, 9, 2).tap, undefined);
});
test('moss from a coating does not soften taps', () => assert.equal(rulesOf(0, 1, 4, 1).soften, 0));

/** At level 60 of a gem, too tough to break, wearing the coating from gem `coat`. */
function coated(gem, coat, best = 0, coatBest = 10) {
  const s = g.newState();
  s.open = GEMS.length;
  s.gems[gem].best = best;
  if (coat !== gem) s.gems[coat].best = coatBest;
  s.gem = gem;
  s.gems[gem].level = 60;
  s.hp = g.maxHp(s);
  s.coat = { gem: coat, seconds: 600 };
  return s;
}

test('petals under an Amber coating take three hits each', () => {
  const s = coated(5, 1);
  assert.equal(g.tap(s, { weak: true, point: 0 })[0].held, true);
  g.tap(s, { weak: true, point: 0 });
  assert.equal(Boolean(s.taste.petals[0]), false);
  const [hit] = g.tap(s, { weak: true, point: 0 });
  assert.equal(s.taste.petals[0], true);
  assert.equal(hit.held, false);
});
test('a faded petal starts the whole flower again, with its hits', () => {
  const s = coated(5, 1);
  g.tap(s, { weak: true, point: 2 });
  g.tap(s, { weak: true, point: 4 });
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
test('the next flower starts outside the hole again', () => {
  const s = coated(0, 5);
  const flower = (hole) => [0, 1, 2, 3, 4].flatMap((point) => g.tap(s, { weak: true, point, hole }));
  flower(true);
  s.combo = 0;
  const second = flower(false).find((e) => e.type === 'burst').damage;
  const fresh = coated(0, 5);
  assert.equal(second, [0, 1, 2, 3, 4].flatMap((point) => g.tap(fresh, { weak: true, point })).find((e) => e.type === 'burst').damage);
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
test('drones beside the player gain from Glacier, and those sent away do not', () => {
  const s = coated(0, 6);
  s.upgrades.drone = 5;
  const bare = { ...s, coat: null };
  assert.equal(g.awayRate(s, 1), g.awayRate(bare, 1));
  assert.ok(g.strength(s) > g.strength(bare));
});
test('a coating raises the strength used to size gems', () => {
  const s = coated(0, 2);
  assert.ok(g.strength(s) > g.strength({ ...s, coat: null }));
});
test('a coating from a gem below mastery 10 does nothing', () => {
  assert.deepEqual(g.rules(coated(0, 1, 0, 9)), g.gemTrait(coated(0, 1)));
});

/** Every gem open, with crystals to spare and `best` broken on each. */
function rich(best = 10) {
  const s = g.newState();
  s.open = GEMS.length;
  Object.assign(s.upgrades, { chisel: 20, lens: 5 });
  for (const held of s.gems) Object.assign(held, { best, crystal: 1e15 });
  return s;
}
const run = (s, seconds) => {
  const events = [];
  g.advance(s, seconds, (more) => events.push(...more), () => 1);
  return events;
};
const about = (value, goal) => assert.ok(Math.abs(value - goal) <= 0.21, `${value} is not about ${goal}`);

test("a coating opens at mastery 10 and costs that gem's crystals", () => {
  const s = rich();
  s.gems[1].best = 9;
  assert.equal(g.coatOpen(s, 1), false);
  assert.equal(g.coat(s, 1), false);
  s.gems[1].best = 10;
  const before = s.gems.map(({ crystal }) => crystal), price = g.coatPrice(s, 1);
  assert.equal(g.coat(s, 1), true);
  assert.deepEqual(s.gems.map(({ crystal }, i) => before[i] - crystal), GEMS.map((_, i) => (i === 1 ? price : 0)));
  assert.deepEqual(s.coat, { gem: 1, seconds: 600 });
  s.gems[2].crystal = g.coatPrice(s, 2) - 1;
  assert.equal(g.coat(s, 2), false);
  for (const bad of [99, -1, 1.5, null]) assert.equal(g.coat(s, bad), false);
});
test('the same coating adds 10 minutes, up to 60', () => {
  const s = rich();
  for (let i = 0; i < 6; i++) assert.equal(g.coat(s, 1), true);
  assert.equal(s.coat.seconds, 3600);
  const { crystal } = s.gems[1];
  assert.equal(g.coat(s, 1), false);
  s.coat.seconds = 3001;
  assert.equal(g.coat(s, 1), false);
  assert.equal(s.gems[1].crystal, crystal);
});
test('another coating replaces the first and its time', () => {
  const s = rich();
  for (const gem of [1, 1, 1, 0]) g.coat(s, gem);
  assert.deepEqual(s.coat, { gem: 0, seconds: 600 });
});
test('the price ignores relics, coating, combo and where the drones are', () => {
  const s = rich();
  s.upgrades.drone = 10;
  const price = g.coatPrice(s, 3);
  s.equipped = ['twin', 'glass', 'hive'];
  s.combo = 20;
  s.drones = 5;
  s.coat = { gem: 2, seconds: 600 };
  assert.equal(g.coatPrice(s, 3), price);
});
test('the price has two figures and grows with the player', () => {
  const s = rich();
  const price = g.coatPrice(s, 0);
  assert.equal(Number(price.toPrecision(2)), price);
  s.upgrades.chisel += 10;
  assert.ok(g.coatPrice(s, 0) > price);
});
test('it wears only within 3 s of damage', () => {
  const s = coated(0, 1);
  g.tap(s);
  run(s, 59);
  about(s.coat.seconds, 597);
  const watched = coated(0, 1);
  watched.upgrades.drone = 1;
  run(watched, 5); // the first volley takes a moment
  const { seconds } = watched.coat;
  run(watched, 59);
  about(watched.coat.seconds, seconds - 59);
});
test('it does not wear before the first hit after loading', () => {
  const s = g.deserialize(g.serialize(coated(0, 1), 0));
  run(s, 30);
  assert.equal(s.coat.seconds, 600);
});
test('it does not wear on its own gem or while closed', () => {
  const s = coated(1, 1);
  s.gems[1].best = 10;
  s.upgrades.drone = 1;
  run(s, 60);
  assert.equal(s.coat.seconds, 600);
  const closed = coated(0, 1);
  closed.upgrades.drone = 1;
  g.collectOffline(closed, 3600);
  assert.equal(closed.coat.seconds, 600);
});
test("running out keeps the gem's own progress", () => {
  const s = coated(8, 4); // Violet Engine with Peridot
  for (let i = 0; i < 7; i++) g.tap(s, { weak: true });
  s.taste.moss = [{ id: 1, hits: 1 }];
  s.coat.seconds = 0.05;
  const dry = run(s, 0.2).filter(({ type }) => type === 'dry');
  assert.deepEqual(dry, [{ type: 'dry', gem: 4 }]);
  assert.deepEqual([s.coat, s.taste.moss, s.taste.wind], [null, [], 7]);
});
test('Ember running out mid-countdown leaves no broken numbers', () => {
  const s = coated(0, 9);
  g.tap(s);
  assert.equal(s.fuse, 15);
  s.coat.seconds = 0.05;
  run(s, 0.2);
  s.hp = 1;
  const events = g.tap(s);
  assert.equal(events.find((e) => e.type === 'break').quick, false);
  for (const { shards = 0 } of events) assert.ok(Number.isFinite(shards));
  assert.ok(Number.isFinite(s.gems[0].shard));
});
test('Ember bought on a damaged gem gives no bonus until the next copy', () => {
  const s = rich();
  s.hp = g.maxHp(s) / 2;
  g.coat(s, 9);
  assert.equal(s.fuse, 0);
  const whole = rich();
  g.coat(whole, 9);
  assert.equal(whole.fuse, null);
});
test("adding Ember to Ember Crown leaves the gem's own countdown alone", () => {
  const s = rich();
  g.goToGem(s, 9, () => 1);
  g.tap(s);
  const { fuse } = s;
  assert.ok(fuse > 0);
  g.coat(s, 9);
  assert.equal(s.fuse, fuse);
});
test('replacing a coating clears what the old one left', () => {
  const s = rich();
  g.coat(s, 4);
  s.taste.moss = [{ id: 1, hits: 0 }];
  g.coat(s, 8);
  assert.deepEqual(s.taste.moss, []);
  s.taste.wind = 9;
  g.coat(s, 2);
  assert.equal(s.taste.wind, 0);
});
test('a coating survives a reload, and a bad one is dropped', () => {
  const s = rich();
  g.coat(s, 1);
  s.coat.seconds = 123.4;
  const load = (coat) => g.deserialize(JSON.stringify({ ...JSON.parse(g.serialize(s, 0)), coat }));
  assert.deepEqual(g.deserialize(g.serialize(s, 0)).coat, { gem: 1, seconds: 123.4 });
  for (const bad of [undefined, null, 5, {}, { gem: 99, seconds: 60 }, { gem: 1, seconds: -1 }, { gem: 1, seconds: 'x' }, { gem: 1, seconds: 0 }]) {
    const loaded = load(bad);
    assert.equal(loaded.coat, null);
    assert.equal(loaded.upgrades.chisel, 20);
    assert.equal(loaded.gems[1].best, 10);
  }
  assert.equal(load({ gem: 1, seconds: 1e9 }).coat.seconds, 3600);
  s.gems[1].best = 9;
  assert.equal(g.deserialize(g.serialize(s, 0)).coat, null);
});
test('the next thing crystals can buy may be a coating', () => {
  const s = rich();
  s.gems[0].best = 9;
  const without = g.nextCrystalPrice(s, 0);
  s.gems[0].best = 10;
  assert.equal(g.nextCrystalPrice(s, 0), Math.min(without, g.coatPrice(s, 0)));
});
test('sticky hits on petals do not pass to ordinary weak points', () => {
  const s = rich();
  g.goToGem(s, 1, () => 1);
  g.coat(s, 5);
  g.tap(s, { weak: true, point: 0 });
  g.coat(s, 0);
  assert.deepEqual(s.taste.stick, [0, 0, 0, 0, 0]);
});
test('a flower still bursts while a Violet coating winds', () => {
  const s = coated(5, 8);
  const events = [0, 1, 2, 3, 4].flatMap((point) => g.tap(s, { weak: true, point }));
  assert.equal(events.filter(({ type }) => type === 'burst').length, 1);
  assert.equal(s.taste.wind, 5);
});
test('each sticky petal bursts by itself, for as much in all as the flower gave', () => {
  const s = coated(5, 1);
  const hit = (point) => [1, 2, 3].flatMap(() => g.tap(s, { weak: true, point }));
  const bursts = [0, 1, 2, 3, 4].map((point) => hit(point).filter(({ type }) => type === 'burst'));
  assert.deepEqual(bursts.map((found) => found.map(({ from, id, done }) => ({ from, id, done }))),
    [0, 1, 2, 3, 4].map((id) => [{ from: 'petal', id, done: id === 4 }]));
  assert.deepEqual(s.taste.petals, []);
  const { tapDamage, comboBonus, crit } = g.derive(s);
  assert.ok(Math.abs(bursts[4][0].damage / (tapDamage * comboBonus * crit) - (1.5 * 3) / 5) < 1e-9);
});
test("a petal in a hole gives the rest of its flower the hole's bonus", () => {
  const s = coated(0, 5), plain = coated(0, 5);
  g.tap(s, { weak: true, point: 0, hole: true });
  g.tap(plain, { weak: true, point: 0 });
  const ratio = g.tap(s, { weak: true, point: 1 })[0].damage / g.tap(plain, { weak: true, point: 1 })[0].damage;
  assert.ok(Math.abs(ratio - 1.5) < 1e-9);
  assert.ok(Math.abs(g.tap(s)[0].damage - g.tap(plain)[0].damage) < 1e-9); // an ordinary tap gains nothing
});

/** Hit everything a coating or a taste can build up, in holes too. */
function buildUp(s, petal) {
  g.tap(s, { weak: true, point: petal, hole: true });
  g.tap(s, { moss: s.taste.moss[0]?.id });
  g.tick(s, 0.1, () => 0.5);
}
const finite = (s, name) => {
  for (const [what, n] of [['health', s.hp], ['shards', s.gems[s.gem].shard], ['combo', s.combo]]) assert.ok(Number.isFinite(n), `${name}: ${what} is ${n}`);
};
test('losing or replacing any coating midway on any gem keeps every number real', () => {
  GEMS.forEach((_, gem) => COATINGS.forEach((_, from) => {
    if (from === gem) return;
    for (const to of [null, ...COATINGS.keys()]) {
      if (to === from || to === gem) continue;
      const s = coated(gem, from), name = `${GEMS[gem].name}, ${COATINGS[from].name} to ${COATINGS[to]?.name ?? 'none'}`;
      buildUp(s, 0);
      buildUp(s, 1);
      if (to === null) {
        s.coat.seconds = 0.05;
        g.tick(s, 0.1, () => 0.5);
        assert.equal(s.coat, null, name);
      } else {
        s.gems[to].best = 10;
        s.gems[to].crystal = 1e300;
        assert.equal(g.coat(s, to), true, name);
      }
      for (let i = 0; i < 20; i++) buildUp(s, i % 5);
      finite(s, name);
    }
  }));
});
test('a petal hit in a hole counts for nothing once the hole is gone', () => {
  const burst = (coat) => {
    const s = coated(5, 0);
    g.tap(s, { weak: true, point: 0, hole: Boolean(coat) });
    s.coat.seconds = 0.05;
    g.tick(s, 0.1, () => 0.5);
    let events = [];
    for (const point of [1, 2, 3, 4]) events = g.tap(s, { weak: true, point });
    return events.find((e) => e.type === 'burst').damage;
  };
  assert.equal(burst(true), burst(false));
});
