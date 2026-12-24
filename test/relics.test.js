import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../src/game.js';
import { GEMS, RELICS, RELIC_SLOTS } from '../src/config.js';

const types = (events) => events.map((e) => e.type);

function equipped(...ids) {
  const s = g.newState();
  for (const id of ids) s.relics[id] = true;
  s.equipped = ids;
  s.open = 10;
  s.gem = 9;
  Object.assign(s.gems[9], { level: 5, best: 4 }); // too tough to break by accident
  s.hp = g.levelHp(9, 5);
  return s;
}

test.skip('every relic costs some of each mined currency', () => {
  for (const { id, price } of RELICS) {
    assert.deepEqual(Object.keys(price), Object.keys({}), id);
    assert.ok(Object.values(price).every((cost) => Number.isInteger(cost) && cost > 0), id);
  }
});

test.skip('crafting takes the exact price once and fills a free slot', () => {
  const s = g.newState();
  const relic = RELICS[0];
  assert.equal(g.craft(s, relic.id), false);
  for (const i of relic.gems) s.essence[i] = relic.essence;
  for (const currency of Object.keys({})) {
    s.wallet = { ...relic.price, [currency]: relic.price[currency] - 1 };
    const before = structuredClone(s);
    assert.equal(g.craft(s, relic.id), false, `one ${currency} short`);
    assert.deepEqual(s, before, 'a refused craft takes nothing');
  }
  s.wallet = { ...relic.price };
  assert.equal(g.craft(s, relic.id), true);
  assert.deepEqual(s.wallet, { shard: 0, crystal: 0, prism: 0 });
  assert.ok(relic.gems.every((i) => s.essence[i] === 0));
  assert.deepEqual(s.equipped, [relic.id]);

  for (const i of relic.gems) s.essence[i] = 99;
  s.wallet = { ...relic.price };
  assert.equal(g.craft(s, relic.id), false, 'already owned');
  assert.equal(g.craft(s, 'nonsense'), false);
});

test('only owned relics can be equipped, up to the slot limit', () => {
  const s = g.newState();
  assert.equal(g.toggleRelic(s, 'twin'), false);
  for (const r of RELICS) s.relics[r.id] = true;
  const results = RELICS.map((r) => g.toggleRelic(s, r.id));
  assert.equal(results.filter(Boolean).length, RELIC_SLOTS);
  assert.equal(g.toggleRelic(s, RELICS[0].id), true);
  assert.equal(s.equipped.length, RELIC_SLOTS - 1);
});

test('Twin Fault gives two weaker weak points', () => {
  const plain = g.derive(equipped());
  const twin = g.derive(equipped('twin'));
  assert.deepEqual([plain.weakPoints, twin.weakPoints], [1, 2]);
  assert.ok(twin.crit < plain.crit && twin.crit * 2 > plain.crit);
});

test('Storm Chisel strikes on every 10th tap and builds combo', () => {
  const s = equipped('storm');
  const strikes = [];
  for (let i = 1; i <= 20; i++) if (types(g.tap(s)).includes('lightning')) strikes.push(i);
  assert.deepEqual(strikes, [10, 20]);
  assert.equal(s.combo, 2);
});

test('Storm Chisel never strikes a gem the tap has just broken', () => {
  const s = equipped('storm');
  for (let i = 0; i < 9; i++) g.tap(s);
  s.hp = 1;
  assert.ok(!types(g.tap(s)).includes('lightning'));
  g.tick(s, 5);
  assert.ok(types(g.tap(s)).includes('lightning'), 'the strike is kept for the next gem');
});

test('lightning can break the gem', () => {
  const s = equipped('storm');
  for (let i = 0; i < 9; i++) g.tap(s);
  s.hp = 2;
  s.fracture = 3;
  assert.deepEqual(types(g.tap(s)).slice(0, 3), ['tap', 'lightning', 'break']);
});

test('Hive Core lets drones build and use combo, and halves taps', () => {
  const s = equipped('hive');
  s.upgrades.drone = 1;
  assert.equal(g.derive(s).tapDamage, 0.5);
  const first = g.tick(s, 1)[0].damage;
  const second = g.tick(s, 1)[0].damage;
  assert.equal(s.combo, 2);
  assert.ok(second > first);
});

test('Glass Hammer triples weak points, but a normal tap ends the combo', () => {
  const s = equipped('glass');
  assert.equal(g.derive(s).crit, g.derive(equipped()).crit * 3);
  g.tap(s, { weak: true });
  g.tap(s, { weak: true });
  assert.equal(s.combo, 2);
  assert.equal(g.tap(s)[0].damage, 1, 'the ending tap gets no bonus');
  assert.equal(s.combo, 0);
});

test('Echo Engine drones triple but wait for a combo', () => {
  const s = equipped('echo');
  s.upgrades.drone = 1;
  assert.deepEqual(g.tick(s, 1), []);
  g.tap(s, { weak: true });
  assert.equal(g.tick(s, 1)[0].damage, 9);
});

test('relics do not change pay while away', () => {
  const pay = (...ids) => {
    const s = equipped(...ids);
    s.upgrades.drone = 5;
    s.combo = 10;
    return g.collectOffline(s, 3600).shards;
  };
  assert.equal(pay('echo', 'hive'), pay());
});

test('relics survive a save, and old or damaged saves load', () => {
  const s = equipped('twin', 'storm');
  const loaded = g.deserialize(g.serialize(s, 1));
  for (const key of ['relics', 'equipped']) assert.deepEqual(loaded[key], s[key]);

  const old = JSON.parse(g.serialize(g.newState(), 1));
  for (const key of ['relics', 'equipped', 'taps']) delete old[key];
  const fresh = g.newState(1);
  const upgraded = g.deserialize(JSON.stringify(old));
  for (const key of ['relics', 'equipped']) assert.deepEqual(upgraded[key], fresh[key]);

  const odd = g.deserialize(JSON.stringify({ ...old, relics: { twin: true, hive: 'yes' },
    equipped: ['twin', 'twin', 'hive', 'nonsense'] }));
  assert.equal(odd.relics.hive, false);
  assert.deepEqual(odd.equipped, ['twin']);
});
