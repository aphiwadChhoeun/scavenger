import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../src/game.js';
import { AWAY, DRONE_DAMAGE, RELICS, UPGRADES } from '../src/config.js';
import { formatNumber } from '../src/format.js';

const types = (events) => events.map((e) => e.type);

test('a tap damages the gem and pays shards', () => {
  const s = g.newState();
  const [hit] = g.tap(s);
  assert.equal(s.hp, 299);
  assert.equal(s.gems[0].shard, 1);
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
  s.open = 10;
  g.goToGem(s, 8);
  for (let i = 0; i < 100; i++) g.tap(s, { weak: true });
  assert.equal(s.combo, g.derive(s).comboMax);
});

test('each fracture fires once', () => {
  const s = g.newState();
  const levels = [];
  while (s.respawn === 0) levels.push(...g.tap(s).filter((e) => e.type === 'fracture').map((e) => e.level));
  assert.deepEqual(levels, [1, 2, 3]);
});

test('drones mine without taps', () => {
  const s = g.newState();
  s.open = 9;
  g.goToGem(s, 8);
  s.upgrades.drone = 2;
  assert.deepEqual(types(g.tick(s, 1)), ['drone']);
  assert.equal(s.hp, g.levelHp(8, 1) - 2 * DRONE_DAMAGE);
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
  assert.equal(s.gems[0].shard, day.shards);
});

test('saves round-trip and bad saves are repaired or rejected', () => {
  const s = g.newState();
  s.upgrades.chisel = 4;
  s.gems[0].ingot = 7;
  g.tap(s);
  const loaded = g.deserialize(g.serialize(s, 123));
  assert.equal(loaded.lastSeen, 123);
  assert.equal(loaded.hp, s.hp);
  assert.deepEqual(loaded.upgrades, s.upgrades);
  assert.deepEqual(loaded.gems, s.gems);

  assert.equal(g.deserialize('nope'), null);
  assert.equal(g.deserialize('{"version":99}'), null);
});

test('numbers are shortened and never rounded up', () => {
  const cases = [[0, '0'], [999.9, '999'], [1000, '1.00K'], [12345, '12.3K'], [999999, '999K'], [1e15, '1.00aa']];
  for (const [value, text] of cases) assert.equal(formatNumber(value), text);
});

const breakIt = (s) => { s.hp = 1; const events = g.tap(s, { random: () => 0.999 }); return events.find((e) => e.type === 'break'); };
const next = (s) => g.tick(s, 5, () => 0.999);

test('health and pay grow with gem and level', () => {
  assert.deepEqual([g.levelHp(0, 1), g.levelHp(1, 1), g.levelHp(0, 3)], [300, 2100, 2700]);
  assert.deepEqual([g.levelPay(1), g.levelPay(3)], [1, 1.5625]);
});

test('damage pays only the gem being mined', () => {
  const s = g.newState();
  s.open = 2;
  g.goToGem(s, 1);
  g.tap(s);
  assert.deepEqual([s.gems[0].shard, s.gems[1].shard], [0, 1]);
});

test('a first break brings the next level, a replay does not', () => {
  const s = g.newState();
  assert.equal(breakIt(s).newLevel, true);
  assert.deepEqual([s.gems[0].level, s.gems[0].best], [2, 1]);
  next(s);
  assert.equal(s.hp, g.levelHp(0, 2));
  assert.equal(g.goToLevel(s, 1), true);
  assert.equal(breakIt(s).newLevel, false);
  next(s);
  assert.deepEqual([s.gems[0].level, s.gems[0].best], [1, 1]);
});

test('breaking level 3 of the newest gem opens the next, once', () => {
  const s = g.newState();
  const opened = [1, 2, 3, 4].map(() => { const e = breakIt(s); next(s); return e.opened; });
  assert.deepEqual(opened, [null, null, 1, null]);
  assert.deepEqual([s.open, s.gem], [2, 0]);
});

test('the tenth gem opens nothing', () => {
  const s = g.newState();
  s.open = 10;
  g.goToGem(s, 9);
  Object.assign(s.gems[9], { level: 3, best: 2 });
  assert.equal(breakIt(s).opened, null);
  assert.equal(s.open, 10);
});

test('only open gems and reached levels can be visited, and each gem keeps its level', () => {
  const s = g.newState();
  s.open = 2;
  Object.assign(s.gems[0], { level: 4, best: 5 });
  assert.equal(g.goToGem(s, 2), false);
  assert.equal(g.goToGem(s, 1), true);
  assert.equal(g.goToLevel(s, 2), false);
  assert.equal(g.goToGem(s, 0), true);
  assert.equal(s.hp, g.levelHp(0, 4));
  assert.equal(g.goToLevel(s, 6), true);
  assert.equal(g.goToLevel(s, 7), false);
  assert.equal(g.goToLevel(s, 0), false);
});

test('ingots are made from the same gem only', () => {
  const s = g.newState();
  s.open = 2;
  s.gems[1].shard = 250;
  assert.equal(g.refine(s, 0, 1), false);
  for (const count of [3, 0, 1.5]) assert.equal(g.refine(s, 1, count), false);
  assert.equal(g.refine(s, 1, 2), true);
  assert.deepEqual([s.gems[1].shard, s.gems[1].ingot, s.gems[0].ingot], [50, 2, 0]);
});

test('closing the game just after a break returns at the next level', () => {
  const s = g.newState();
  breakIt(s);
  const loaded = g.deserialize(g.serialize(s, 1));
  assert.deepEqual([loaded.gems[0].level, loaded.hp], [2, g.levelHp(0, 2)]);
});

test('a damaged save is repaired', () => {
  const raw = { ...g.newState(), open: 2, gem: 7, gems: [{ level: 9, best: 2, shard: -5, ingot: 'x' }, null] };
  const s = g.deserialize(JSON.stringify(raw));
  assert.deepEqual([s.open, s.gem, s.gems.length], [2, 1, 10]);
  assert.deepEqual(s.gems[0], { level: 3, best: 2, shard: 0, ingot: 0 });
  assert.deepEqual(s.gems[1], { level: 1, best: 0, shard: 0, ingot: 0 });
});

test('an old save starts fresh and keeps only the sound setting', () => {
  const old = '{"version":1,"stage":9,"unlocked":9,"muted":true,"wallet":{"shard":5}}';
  assert.equal(g.deserialize(old), null);
  assert.deepEqual(g.freshFromOld(old, 7), { ...g.newState(7), muted: true });
  assert.equal(g.freshFromOld('nope', 7), null);
  assert.equal(g.freshFromOld(g.serialize(g.newState(), 1), 7), null);
});

test('a break stops taps until the next gem arrives', () => {
  const s = g.newState();
  s.upgrades.chisel = 100;
  assert.deepEqual(types(g.tap(s)), ['tap', 'break']);
  assert.deepEqual(g.tap(s), []);
  assert.deepEqual(types(g.tick(s, 5)), ['spawn']);
});

test('buying never overspends', () => {
  const s = g.newState();
  assert.equal(g.buy(s, 'chisel'), false);
  s.gems[0].shard = 24;
  assert.equal(g.buy(s, 'chisel'), true);
  assert.deepEqual([s.gems[0].shard, s.upgrades.chisel], [0, 1]);
  s.gems[1].shard = 1e6;
  assert.equal(g.buy(s, 'drone'), false, 'its gem is still locked');
});

const up = (id) => UPGRADES.find((u) => u.id === id);

test('every gem pays for exactly one upgrade', () => {
  assert.deepEqual(UPGRADES.map((u) => u.gem).sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('every 10th level costs ingots, at twice the ordinary price', () => {
  assert.deepEqual(g.upgradeCost(up('chisel'), 0), { currency: 'shard', amount: 24 });
  assert.deepEqual(g.upgradeCost(up('drone'), 0), { currency: 'shard', amount: 700 });
  assert.deepEqual(g.upgradeCost(up('chisel'), 9), { currency: 'ingot', amount: Math.ceil(24 * 1.32 ** 9 * 2 / 100) });
  assert.equal(g.upgradeCost(up('chisel'), 10).currency, 'shard');
});

test('an ingot level counts as three', () => {
  assert.deepEqual([9, 10, 11, 20].map(g.effective), [9, 12, 13, 24]);
});

test('an ingot level is refused without ingots, however many shards are held', () => {
  const s = g.newState();
  s.upgrades.chisel = 9;
  s.gems[0].shard = 1e9;
  const before = structuredClone(s);
  assert.equal(g.buy(s, 'chisel'), false);
  assert.deepEqual(s, before);
  s.gems[0].ingot = g.upgradeCost(up('chisel'), 9).amount;
  assert.equal(g.buy(s, 'chisel'), true);
  assert.deepEqual([s.gems[0].ingot, s.gems[0].shard], [0, 1e9]);
});

test('an upgrade is locked until its gem is open', () => {
  const s = g.newState();
  s.gems[1].shard = 1e6;
  assert.equal(g.buy(s, 'drone'), false);
  s.open = 2;
  assert.equal(g.buy(s, 'drone'), true);
});

test('Shatter raises fracture and break bonuses only', () => {
  const pay = (shatter) => {
    const s = g.newState();
    s.upgrades.shatter = shatter;
    const tap = g.tap(s)[0].shards;
    s.fracture = 3;
    s.hp = 1;
    return [tap, g.tap(s).find((e) => e.type === 'break').shards];
  };
  assert.deepEqual(pay(0), [1, 75]);
  assert.deepEqual(pay(5), [1, 150]);
});

test('Long haul nears full pay but never reaches it', () => {
  const share = (haul) => g.derive({ ...g.newState(), upgrades: { ...g.newState().upgrades, haul } }).awayShare;
  assert.equal(share(0), AWAY.share);
  assert.ok(Math.abs(share(1) - (AWAY.share + (1 - AWAY.share) / 10)) < 1e-9);
  assert.ok(share(100) < 1);
});

test('the next ingot price is the nearest upgrade or relic', () => {
  const s = g.newState();
  assert.equal(g.nextIngotPrice(s, 0), g.upgradeCost(up('chisel'), 9).amount);
  s.upgrades.chisel = 200;
  assert.equal(g.nextIngotPrice(s, 0), RELICS.find((r) => r.id === 'twin').price[0]);
  s.relics.twin = true;
  assert.equal(g.nextIngotPrice(s, 0), g.upgradeCost(up('chisel'), 209).amount);
});

const AWAY_PAY = DRONE_DAMAGE * AWAY.share; // one drone, a second, at level 1
function withDrones(at) {
  const s = g.newState();
  s.open = 3;
  s.upgrades.drone = 1;
  g.sendDrones(s, at);
  return s;
}

test('drones sent away earn that gem\'s shards and leave both gems whole', () => {
  const s = withDrones(1); // level 1 of gem 1 was never broken
  assert.deepEqual(g.tick(s, 1), []);
  assert.deepEqual([s.gems[1].shard, s.gems[0].shard, s.hp], [AWAY_PAY, 0, 300]);
  assert.deepEqual(s.gems[1].best, 0);
});

test('away pay follows the best level broken, not the level chosen', () => {
  const s = withDrones(1);
  Object.assign(s.gems[1], { level: 1, best: 3 });
  assert.equal(g.awayRate(s, 1), AWAY_PAY * g.levelPay(3));
});

test('drones fight beside a player who joins them, and stay when they leave', () => {
  const s = withDrones(1);
  g.goToGem(s, 1);
  assert.equal(g.tick(s, 1)[0].type, 'drone');
  g.goToGem(s, 2);
  assert.deepEqual(g.tick(s, 1), []);
  assert.equal(s.drones, 1);
});

test('drones with the player follow them', () => {
  const s = withDrones(null);
  g.goToGem(s, 2);
  assert.equal(g.tick(s, 1)[0].type, 'drone');
});

test('away drones keep earning while the next gem arrives', () => {
  const s = withDrones(1);
  s.respawn = 1.1;
  g.tick(s, 0.1);
  assert.ok(s.gems[1].shard > 0);
});

test('drones can only go to an open gem, and that survives a save', () => {
  const s = withDrones(1);
  for (const gem of [3, -1, 1.5]) assert.equal(g.sendDrones(s, gem), false);
  assert.equal(g.deserialize(g.serialize(s, 1)).drones, 1);
  assert.equal(g.deserialize(JSON.stringify({ ...s, drones: 8 })).drones, null);
  assert.equal(g.sendDrones(s, null), true);
});

test('pay while closed goes to the drones\' gem, or else the player\'s', () => {
  for (const [at, gem] of [[1, 1], [null, 0]]) {
    const s = withDrones(at);
    const pay = g.collectOffline(s, 3600);
    assert.deepEqual([pay.gem, pay.shards], [gem, AWAY_PAY * 3600]);
    assert.equal(s.gems[gem].shard, pay.shards);
  }
});

test('crystals from before the refinery load as ingots', () => {
  const load = (held) => g.deserialize(JSON.stringify({ ...g.newState(), gems: [{ level: 1, best: 0, shard: 5, ...held }] })).gems[0];
  assert.deepEqual(load({ crystal: 31 }), { level: 1, best: 0, shard: 5, ingot: 31 });
  assert.equal(load({ ingot: 0, crystal: 9 }).ingot, 0, 'spent ingots do not come back');
  assert.equal(load({ ingot: 12 }).ingot, 12);
});
