import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOKS, arrival, lookOf } from '../src/drones.js';

const MAX = 12;
const fleet = (level) => Array.from({ length: Math.min(level, MAX) }, (_, i) => lookOf(level, i, MAX));

test('drones keep the first look until the ring is full', () => {
  for (let level = 1; level <= MAX; level++) assert.ok(fleet(level).every((look) => look === 0));
});

test('each level after that changes exactly one drone, until the last look', () => {
  for (let level = MAX; level < MAX * LOOKS.length; level++) {
    const before = fleet(level), after = fleet(level + 1);
    const steps = after.map((look, i) => look - before[i]);
    assert.equal(steps.filter((s) => s === 1).length, 1, `level ${level + 1}`);
    assert.equal(steps.filter((s) => s === 0).length, MAX - 1, `level ${level + 1}`);
  }
});

test('the whole fleet matches at every 12th level, and stays at the last look', () => {
  LOOKS.forEach((_, look) => assert.deepEqual(fleet(MAX * (look + 1)), Array(MAX).fill(look)));
  assert.deepEqual(fleet(500), Array(MAX).fill(LOOKS.length - 1));
});

test('drones leave and return within a second, and never overshoot', () => {
  let at = 1;
  for (let i = 0; i < 60; i++) at = arrival(at, 1 / 60, false);
  assert.equal(at, 0);
  for (let i = 0; i < 60; i++) at = arrival(at, 1 / 60, true);
  assert.equal(at, 1);
  assert.equal(arrival(0.5, 0, false), 0.5);
});
