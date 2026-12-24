import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../src/game.js';
import { DRONE_DAMAGE, GEMS, RELICS, RELIC_SLOTS } from '../src/config.js';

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

test('every gem is used by exactly one relic', () => {
  assert.deepEqual(RELICS.flatMap((r) => r.gems).sort((a, b) => a - b), GEMS.map((_, i) => i));
});

test('every relic costs crystals from both of its gems', () => {
  for (const { id, price } of RELICS) {
    assert.equal(price.length, 2, id);
    assert.ok(price.every((cost) => Number.isInteger(cost) && cost > 0), id);
  }
});

test('crafting takes the exact crystals once and fills a free slot', () => {
  const s = g.newState();
  s.open = 10;
  const relic = RELICS[0];
  const fill = (short) => relic.gems.forEach((gem, i) => Object.assign(s.gems[gem], { shard: 1e12, crystal: relic.price[i] - (i === short ? 1 : 0) }));
  for (const short of [0, 1]) {
    fill(short);
    const before = structuredClone(s);
    assert.equal(g.craft(s, relic.id), false, `one crystal short of gem ${relic.gems[short]}`);
    assert.deepEqual(s, before, 'a refused craft takes nothing');
  }
  fill();
  assert.equal(g.craft(s, relic.id), true);
  assert.ok(relic.gems.every((gem) => s.gems[gem].crystal === 0 && s.gems[gem].shard === 1e12));
  assert.deepEqual(s.equipped, [relic.id]);
  fill();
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

test('Hive Core builds no combo while the drones are away', () => {
  const s = equipped('hive');
  s.upgrades.drone = 1;
  g.sendDrones(s, 0);
  g.tick(s, 1);
  assert.equal(s.combo, 0);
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
  assert.equal(g.tick(s, 1)[0].damage, DRONE_DAMAGE * 3);
});

test('relics do not change pay while away', () => {
  const pay = (...ids) => {
    const s = equipped(...ids);
    s.upgrades.drone = 5;
    s.combo = 10;
    return [g.awayRate(s, 0), g.collectOffline(s, 3600).shards];
  };
  assert.deepEqual(pay('echo', 'hive'), pay());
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

test('a relic is available once both of its gems are open', () => {
  const s = g.newState();
  assert.equal(RELICS.some((relic) => g.relicOpen(s, relic)), false, 'a new game has none');
  for (const relic of RELICS) {
    const later = Math.max(...relic.gems);
    s.open = later;
    assert.equal(g.relicOpen(s, relic), false, `${relic.id} needs its later gem`);
    s.open = later + 1;
    assert.equal(g.relicOpen(s, relic), true, relic.id);
  }
});
