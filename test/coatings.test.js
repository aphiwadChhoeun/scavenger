// Coatings: one gem's taste on another gem.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COATINGS, GEMS } from '../src/config.js';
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
