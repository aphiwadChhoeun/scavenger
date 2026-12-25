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
  assert.equal(rulesOf(6, 1, 9, 1).tap, 0.7);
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
