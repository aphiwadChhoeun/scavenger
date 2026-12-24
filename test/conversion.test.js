import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, gaugeLevel, start } from '../src/conversion.js';

// Orders are named by what they make; two gems' crystals are two kinds.
const crystal = (count, size) => ({ from: 'shard', to: 'crystal', count, size });
const other = (count, size) => ({ from: 'shard', to: 'other', count, size });

/** Run until the machine is idle, and list what it hit. */
function play(run, step = 1 / 60) {
  const hits = [];
  for (let t = 0; run && t < 20; t += step) {
    const result = advance(run, step);
    hits.push(...result.hits.map((hit) => ({ ...hit, at: t })));
    run = result.run;
  }
  assert.equal(run, null, 'it never went idle');
  return hits;
}
const finals = (hits) => hits.filter((hit) => hit.final);

test('bigger orders get more blows before one final strike', () => {
  for (const [size, blows] of [['pulse', 0], ['surge', 2], ['overload', 5]]) {
    const hits = play(start(null, crystal(3, size)));
    assert.equal(hits.length, blows + 1, size);
    assert.equal(finals(hits).length, 1);
    assert.ok(hits.at(-1).final, 'the strike comes last');
  }
});

test('a slow frame cannot skip a hit', () => {
  assert.equal(play(start(null, crystal(3, 'overload')), 1.5).length, 6);
});

test('a repeat click adds to the order without delaying it', () => {
  const alone = finals(play(start(null, crystal(1, 'pulse'))))[0];
  let run = start(null, crystal(1, 'pulse'));
  run = advance(run, 0.5).run;
  run = start(run, crystal(10, 'surge'));
  const [strike] = finals(play(run));
  assert.equal(strike.count, 11);
  assert.equal(strike.size, 'surge');
  assert.ok(strike.at + 0.5 <= alone.at + 0.05);
});

test('an order for another gem waits its turn', () => {
  let run = start(null, crystal(2, 'pulse'));
  run = start(run, other(1, 'pulse'));
  run = start(run, other(1, 'surge'));
  run = start(run, crystal(3, 'pulse'));
  assert.deepEqual(finals(play(run)).map((hit) => [hit.to, hit.count]), [['crystal', 5], ['other', 2]]);
});

test('a click after the strike starts again', () => {
  let run = start(null, crystal(1, 'pulse'));
  while (!run.struck) run = advance(run, 1 / 60).run;
  run = start(run, crystal(4, 'pulse'));
  assert.deepEqual(finals(play(run)).map((hit) => hit.count), [4]);
});

test('the jaws stay within reach and end open', () => {
  let run = start(null, crystal(9, 'overload'));
  let most = 0;
  let last;
  while (run) {
    assert.ok(run.press >= -0.25 && run.press <= 1, String(run.press));
    assert.ok(run.charge >= 0 && run.charge <= 1);
    most = Math.max(most, run.press);
    last = run.press;
    run = advance(run, 1 / 240).run;
  }
  assert.ok(most > 0.95);
  assert.ok(Math.abs(last) < 0.01);
});

test('gauges rise with what is held and never overflow', () => {
  assert.equal(gaugeLevel(0, 100), 0);
  const levels = [50, 100, 1e3, 1e5, 1e9, 1e300, Infinity].map((held) => gaugeLevel(held, 100));
  levels.forEach((level, i) => assert.ok(level > 0 && level <= 0.94 && level >= (levels[i - 1] ?? 0)));
});
