import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../src/game.js';
import { GEMS } from '../src/config.js';
import { freshTaste, lookAt, nextUnlock, strengthAt, tasteOf } from '../src/tastes.js';

test('mastery follows the best level broken', () => {
  assert.deepEqual([0, 4, 5, 14, 15, 40].map(strengthAt), [1, 1, 2, 2, 3, 3]);
  assert.deepEqual([0, 5, 15, 19, 20, 40].map(lookAt), [0, 1, 2, 2, 3, 3]);
  assert.deepEqual([0, 5, 15, 20].map(nextUnlock), [5, 15, 20, null]);
});
test('every gem has its own taste, with finished text', () => {
  assert.equal(new Set(GEMS.map((gem) => gem.trait)).size, 10);
  for (let gem = 0; gem < 10; gem++) for (const s of [1, 2, 3]) assert.doesNotMatch(tasteOf(gem, s).text, /[{}]|undefined/);
});
test('the text names the second strike once Mirrored has one', () => {
  assert.doesNotMatch(tasteOf(7, 1).text, /twice/);
  assert.match(tasteOf(7, 2).text, /twice/);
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
  assert.equal(g.deserialize(g.serialize(s, 0)).toldMastery, true);
});
