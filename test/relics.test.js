import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../src/game.js';
import { CURRENCIES, DROPS, GEMS, RELICS, RELIC_SLOTS } from '../src/config.js';

const never = () => 0.999;
const always = () => 0;
const types = (events) => events.map((e) => e.type);

function equipped(...ids) {
  const s = g.newState();
  for (const id of ids) s.relics[id] = true;
  s.equipped = ids;
  s.stage = s.unlocked = 20; // too tough to break by accident
  s.hp = g.stageHp(20);
  return s;
}

/** Break the current gem in one tap and bring the next one. */
function breakGem(s, random) {
  s.hp = 1;
  const events = g.tap(s, { random });
  g.tick(s, 5, random);
  return events.filter((e) => e.type === 'essence');
}

test('the first break of the newest stage always drops its essence', () => {
  const s = g.newState();
  assert.deepEqual(breakGem(s, never), [{ type: 'essence', gem: 0, total: 1 }]);
  assert.equal(breakGem(s, never).length, 0);
});

test('drops follow the chance, with a guarantee on the 10th dry break', () => {
  const s = g.newState();
  s.unlocked = 5;
  assert.equal(breakGem(s, always).length, 1);
  const drops = Array.from({ length: DROPS.guarantee * 2 }, () => breakGem(s, never).length);
  assert.deepEqual(drops.flatMap((n, i) => (n ? [i + 1] : [])), [10, 20]);
});

test('a dry streak on one gem does not help another', () => {
  const s = g.newState();
  s.unlocked = 5;
  for (let i = 0; i < 9; i++) breakGem(s, never);
  g.goToStage(s, 2);
  assert.equal(breakGem(s, never).length, 0);
  g.goToStage(s, 1);
  assert.equal(breakGem(s, never).length, 1);
});

test('drones can win essence, and later laps drop the same ten', () => {
  const s = g.newState();
  s.stage = 11;
  s.unlocked = 12;
  s.hp = 1;
  s.upgrades.drone = 1;
  assert.deepEqual(types(g.tick(s, 1, always)), ['drone', 'break', 'essence']);
  assert.equal(s.essence[0], 1);
});

test('every essence is used by a relic', () => {
  const used = RELICS.flatMap((r) => r.gems).sort((a, b) => a - b);
  assert.deepEqual(used, GEMS.map((_, i) => i));
});

test('every relic costs some of each mined currency', () => {
  for (const { id, price } of RELICS) {
    assert.deepEqual(Object.keys(price), Object.keys(CURRENCIES), id);
    assert.ok(Object.values(price).every((cost) => Number.isInteger(cost) && cost > 0), id);
  }
});

test('crafting takes the exact price once and fills a free slot', () => {
  const s = g.newState();
  const relic = RELICS[0];
  assert.equal(g.craft(s, relic.id), false);
  for (const i of relic.gems) s.essence[i] = relic.essence;
  for (const currency of Object.keys(CURRENCIES)) {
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

test('relics and essence survive a save, and old or damaged saves load', () => {
  const s = equipped('twin', 'storm');
  s.essence[3] = 4;
  s.dry[3] = 7;
  const loaded = g.deserialize(g.serialize(s, 1));
  for (const key of ['essence', 'dry', 'relics', 'equipped']) assert.deepEqual(loaded[key], s[key]);

  const old = JSON.parse(g.serialize(g.newState(), 1));
  for (const key of ['essence', 'dry', 'relics', 'equipped', 'taps']) delete old[key];
  const fresh = g.newState(1);
  const upgraded = g.deserialize(JSON.stringify(old));
  for (const key of ['essence', 'dry', 'relics', 'equipped']) assert.deepEqual(upgraded[key], fresh[key]);

  const odd = g.deserialize(JSON.stringify({ ...old, essence: [-1, 2.5, 'x'], relics: { twin: true, hive: 'yes' },
    equipped: ['twin', 'twin', 'hive', 'nonsense'] }));
  assert.deepEqual(odd.essence.slice(0, 4), [0, 2, 0, 0]);
  assert.equal(odd.relics.hive, false);
  assert.deepEqual(odd.equipped, ['twin']);
});
