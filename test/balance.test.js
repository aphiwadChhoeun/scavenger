// The balance the design asks for, checked with a simulated player.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CRYSTAL_COST, GEMS, RELICS, UPGRADES } from '../src/config.js';
import { simulate, tasteGain } from '../tools/simulate.js';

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
test('sending drones away stays fair for other kinds of player', () => {
  for (const [tapsPerSecond, weakShare] of [[3, 0.3], [5, 0.3], [4, 0.2], [4, 0.45]]) {
    const damage = (drones) => simulate({ minutes: 120, drones, player: { tapsPerSecond, weakShare } }).damage;
    const ratio = damage('away') / damage('with');
    assert.ok(ratio >= 0.7 && ratio <= 1.4, `${tapsPerSecond} taps, ${weakShare} weak: ${ratio}`);
  }
});
test('the economy does not run away in ten hours', () => {
  assert.equal(simulate({ minutes: 600 }).runaway, false);
});
test('each relic costs 2-8 minutes of income', () => {
  const { incomeAtLevel3 } = simulate({ minutes: 240 }); // the last gem's level 3 falls after two hours
  for (const { id, gems, price } of RELICS) {
    const minutes = (price[0] + price[1]) * CRYSTAL_COST / incomeAtLevel3[Math.max(...gems)];
    assert.ok(minutes >= 2 && minutes <= 8, `${id}: ${minutes}`);
  }
});

const mixed = { tapsPerSecond: 4, weakShare: 0.3 }, watcher = { tapsPerSecond: 0, weakShare: 0 };
const NEW = [0, 1, 2, 3, 4, 5, 8]; // gems whose taste came with mastery
const EARLY = { chisel: 10, drone: 0 }, LATE = { chisel: 60, lens: 30, rhythm: 30, drone: 0 };
test('each new taste helps a mixed player by a fair amount', () => {
  for (const gem of NEW) {
    for (const upgrades of [EARLY, LATE]) {
      const first = tasteGain({ gem, best: 0, player: mixed, upgrades });
      const last = tasteGain({ gem, best: 15, player: mixed, upgrades });
      assert.ok(first >= 1.15 && first <= 1.5, `${GEMS[gem].name} starts at ${first}`);
      assert.ok(last > first && last <= 1.75, `${GEMS[gem].name} ends at ${last}`);
    }
  }
});
test('no new taste slows a player who only watches', () => {
  for (const gem of NEW) assert.ok(tasteGain({ gem, best: 0, player: watcher, upgrades: { drone: 20 } }) >= 0.999, GEMS[gem].name);
});
