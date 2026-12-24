import test from 'node:test';
import assert from 'node:assert/strict';
import { HITS, answer, caveLevel, evenOut } from '../src/cavelight.js';

const RISING = ['tap', 'weak', 'burst', 'fracture', 'break'];

test('bigger events change the cave more', () => {
  for (const effect of ['light', 'ripple', 'sparks']) {
    const sizes = RISING.map((type) => HITS[type][effect]);
    sizes.slice(1).forEach((size, i) => assert.ok(size > sizes[i], `${effect}: ${sizes}`));
  }
});

test('drones and unknown events leave the cave alone', () => {
  assert.equal(answer('drone'), null);
  assert.equal(answer('unknown'), null);
});

test('reduced motion has no flashes, shockwaves or falling stones', () => {
  for (const type of RISING) {
    const { light, wave, stones, ripple } = answer(type, true);
    assert.deepEqual([light, wave, stones], [0, 0, 0]);
    assert.ok(ripple > 0 && ripple < HITS[type].ripple);
  }
});

test('the cave brightens as the gem weakens, and goes dark when it breaks', () => {
  const levels = [0, 0.25, 0.5, 0.75, 1].map((damage) => caveLevel({ damage }));
  levels.slice(1).forEach((level, i) => assert.ok(level > levels[i]));
  assert.ok(caveLevel({ damage: 0, present: false }) < levels[0] / 3);
  assert.ok(caveLevel({ damage: 0, present: false, surge: HITS.break.light }) > levels[4]);
});

test('yellow light is turned down and blue is not', () => {
  assert.equal(evenOut({ r: 0, g: 0.1, b: 1 }), 1);
  assert.ok(evenOut({ r: 1, g: 0.6, b: 0 }) < 0.7);
  assert.equal(evenOut({ r: 1, g: 1, b: 1 }), 0.5);
  assert.equal(evenOut({ r: 0, g: 0, b: 0 }), 1);
});
