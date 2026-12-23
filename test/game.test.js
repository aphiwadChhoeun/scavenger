import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../src/game.js';
import { UPGRADES } from '../src/config.js';
import { formatNumber } from '../src/format.js';

const types = (events) => events.map((e) => e.type);

test('a tap damages the gem and pays shards', () => {
  const s = g.newState();
  const [hit] = g.tap(s);
  assert.equal(s.hp, g.stageHp(1) - 1);
  assert.equal(s.wallet.shard, 1);
  assert.equal(hit.weak, false);
});

test('weak points crit and build a combo that expires', () => {
  const s = g.newState();
  const [hit] = g.tap(s, { weak: true });
  assert.ok(hit.damage > 4);
  assert.equal(s.combo, 1);
  g.tick(s, 1);
  assert.equal(s.combo, 1);
  g.tick(s, 10);
  assert.equal(s.combo, 0);
});

test('combo stops at its maximum', () => {
  const s = g.newState();
  s.stage = s.unlocked = 20;
  s.hp = g.stageHp(20);
  for (let i = 0; i < 100; i++) g.tap(s, { weak: true });
  assert.equal(s.combo, g.derive(s).comboMax);
});

test('each fracture fires once', () => {
  const s = g.newState();
  const levels = [];
  while (s.respawn === 0) levels.push(...g.tap(s).filter((e) => e.type === 'fracture').map((e) => e.level));
  assert.deepEqual(levels, [1, 2, 3]);
});

test('breaking unlocks the next stage once, blocks taps, then respawns', () => {
  const s = g.newState();
  s.upgrades.chisel = 100;
  const events = g.tap(s);
  assert.deepEqual(types(events), ['tap', 'break', 'essence']);
  assert.equal(s.unlocked, 2);
  assert.equal(s.stage, 1);
  assert.deepEqual(g.tap(s), []);
  assert.deepEqual(types(g.tick(s, 5)), ['spawn']);
  assert.equal(s.hp, g.stageHp(1));
  g.tap(s);
  assert.equal(s.unlocked, 2, 'replaying an old stage unlocks nothing');
});

test('only unlocked stages can be visited', () => {
  const s = g.newState();
  s.unlocked = 3;
  assert.equal(g.goToStage(s, 4), false);
  assert.equal(g.goToStage(s, 3), true);
  assert.equal(s.hp, g.stageHp(3));
  assert.equal(g.goToStage(s, 1), true);
});

test('buying and converting never overspend', () => {
  const s = g.newState();
  assert.equal(g.buy(s, 'chisel'), false);
  s.wallet.shard = 250;
  assert.equal(g.convert(s, 'crystal', 3), false);
  assert.equal(g.convert(s, 'crystal', 0), false);
  assert.equal(g.convert(s, 'crystal', 2), true);
  assert.deepEqual([s.wallet.shard, s.wallet.crystal], [50, 2]);
  const price = g.upgradeCost(UPGRADES.find((u) => u.id === 'drone'), 0);
  s.wallet.crystal = price - 1;
  assert.equal(g.buy(s, 'drone'), false);
  s.wallet.crystal = price;
  assert.equal(g.buy(s, 'drone'), true);
  assert.equal(s.wallet.crystal, 0);
});

test('drones mine without taps', () => {
  const s = g.newState();
  s.upgrades.drone = 2;
  assert.deepEqual(types(g.tick(s, 1)), ['drone']);
  assert.equal(s.hp, g.stageHp(1) - 6);
});

test('offline pay needs drones and respects the cap', () => {
  const s = g.newState();
  assert.equal(g.collectOffline(s, 3600), null);
  s.upgrades.drone = 1;
  assert.equal(g.collectOffline(s, 10), null);
  assert.equal(g.collectOffline(s, NaN), null);
  const day = g.collectOffline(s, 86400);
  assert.equal(day.seconds, 7200);
  assert.equal(day.capped, true);
  assert.equal(s.wallet.shard, day.shards);
});

test('saves round-trip and bad saves are repaired or rejected', () => {
  const s = g.newState();
  s.upgrades.chisel = 4;
  s.wallet.prism = 7;
  g.tap(s);
  const loaded = g.deserialize(g.serialize(s, 123));
  assert.equal(loaded.lastSeen, 123);
  assert.equal(loaded.hp, s.hp);
  assert.deepEqual(loaded.upgrades, s.upgrades);
  assert.deepEqual(loaded.wallet, s.wallet);

  assert.equal(g.deserialize('nope'), null);
  assert.equal(g.deserialize('{"version":99}'), null);
  const odd = g.deserialize('{"version":1,"stage":9,"unlocked":2,"wallet":{"shard":-5},"hp":0}');
  assert.deepEqual([odd.stage, odd.wallet.shard, odd.hp], [2, 0, g.stageHp(2)]);
});

test('numbers are shortened and never rounded up', () => {
  const cases = [[0, '0'], [999.9, '999'], [1000, '1.00K'], [12345, '12.3K'], [999999, '999K'], [1e15, '1.00aa']];
  for (const [value, text] of cases) assert.equal(formatNumber(value), text);
});
