import test from 'node:test';
import assert from 'node:assert/strict';
import { GEMS } from '../src/config.js';
import { OBJECTS } from '../src/objects.js';

test('every gem hides its own object', () => {
  assert.equal(OBJECTS.length, GEMS.length);
  assert.equal(new Set(OBJECTS.map((o) => o.name)).size, GEMS.length);
  for (const { name, size } of OBJECTS) {
    assert.match(name, /^An? [a-z ]+$/);
    assert.ok(size >= 0.2 && size <= 0.5, `${name} is ${size}`);
  }
});

test('every object draws something', () => {
  for (const { name, draw } of OBJECTS) {
    const called = new Set();
    const pen = new Proxy({}, {
      get: (_, method) => () => { called.add(method); },
      set: () => true,
    });
    draw(pen);
    assert.ok(called.has('fill') || called.has('stroke'), `${name} is blank`);
  }
});
