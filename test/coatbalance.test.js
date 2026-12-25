// What each coating is worth, checked with simulated players.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COATINGS, GEMS } from '../src/config.js';
import { coatIncome, simulate } from '../tools/simulate.js';

const mixed = { tapsPerSecond: 4, weakShare: 0.3 }, watcher = { tapsPerSecond: 0, weakShare: 0 };
const EARLY = { chisel: 10, drone: 0 }, LATE = { chisel: 60, lens: 30, rhythm: 30, drone: 0 };
const careful = { tapsPerSecond: 2, weakShare: 0.8 }, fast = { tapsPerSecond: 8, weakShare: 0.1 };
const KINDS = [['mixed', mixed, [EARLY, LATE]], ['careful', careful, [EARLY, LATE]], ['fast', fast, [EARLY, LATE]], ['watcher', watcher, [{ drone: 20 }]]];
const EMBER = 9, GLACIER = 6;
const gains = [];
for (const [kind, player, kits] of KINDS) {
  for (const [kit, upgrades] of kits.entries()) {
    for (const best of [0, 15]) {
      for (const breakIn of [null, 10]) {
        GEMS.forEach((_, gem) => {
          const setting = { gem, best, player, upgrades, breakIn };
          const bare = coatIncome(setting);
          COATINGS.forEach(({ name }, coat) => {
            if (coat !== gem) gains.push({ kind, kit, best, breakIn, gem, coat, gain: coatIncome({ ...setting, coat }) / bare, label: `${name} on ${GEMS[gem].name}, ${kind} ${kit}, best ${best}, breaks ${breakIn}` });
          });
        });
      }
    }
  }
}
const situation = ({ kind, kit, best, breakIn, gem }) => [kind, kit, best, breakIn, gem].join();
const top = new Map(); // the best coating in each situation
for (const entry of gains) if (!(top.get(situation(entry))?.gain >= entry.gain)) top.set(situation(entry), entry);

test('each first coating is worth having for someone, and none is overwhelming', () => {
  COATINGS.forEach(({ name }, coat) => {
    const mine = gains.filter((entry) => entry.coat === coat && entry.best === 0);
    assert.ok(Math.max(...mine.map(({ gain }) => gain)) >= 1.15, name);
    for (const { gain, gem, label } of mine) assert.ok(gain <= (coat === EMBER && gem === GLACIER ? 2.1 : 1.6), `${label}: ${gain}`);
  });
});
test('no coating slows anyone down', () => {
  for (const { gain, label } of gains) assert.ok(gain >= 0.99, `${label}: ${gain}`);
});
test('no coating is best everywhere', () => {
  const winners = (kind) => new Set([...top.values()].filter((entry) => entry.kind === kind).map(({ coat }) => coat));
  assert.ok(winners('mixed').size >= 2);
  assert.ok(new Set([...top.values()].map(({ coat }) => coat)).size >= 3);
});
test('every coating has a use', () => {
  COATINGS.forEach(({ name }, coat) => {
    assert.ok(gains.some((entry) => entry.coat === coat && entry.gain >= 1.1 && entry.gain >= top.get(situation(entry)).gain - 0.1), name);
  });
});
test('buying coatings steadily pays, but not too much', () => {
  const ratio = (player) => simulate({ minutes: 150, player, coats: true }).opened[9] / simulate({ minutes: 150, player }).opened[9];
  assert.ok(ratio(mixed) >= 0.8 && ratio(mixed) <= 1, `the tenth gem opens at ${ratio(mixed)} of the time`);
  // One run swings by several percent either way, so judge other players together.
  const others = [[3, 0.3], [5, 0.3], [4, 0.2], [2, 0.8], [8, 0.1]].map(([tapsPerSecond, weakShare]) => ratio({ tapsPerSecond, weakShare }));
  const average = others.reduce((sum, x) => sum + x, 0) / others.length;
  assert.ok(average >= 0.8 && average < 1, `on average at ${average} of the time`);
});
test('coatings do not make the economy run away', () => {
  assert.equal(simulate({ minutes: 600, coats: true }).runaway, false);
});
