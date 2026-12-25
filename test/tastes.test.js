import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../src/game.js';
import { GEMS } from '../src/config.js';
import { expectedGain, freshTaste, lookAt, nextUnlock, strengthAt, tasteOf, tideAt } from '../src/tastes.js';

test('mastery follows the best level broken', () => {
  assert.deepEqual([0, 4, 5, 14, 15, 40].map(strengthAt), [1, 1, 2, 2, 3, 3]);
  assert.deepEqual([0, 5, 15, 19, 20, 40].map(lookAt), [0, 1, 2, 2, 3, 3]);
  assert.deepEqual([0, 5, 15, 20].map(nextUnlock), [5, 10, 20, null]);
});
test('every gem has its own taste, with finished text', () => {
  assert.equal(new Set(GEMS.map((gem) => gem.trait)).size, 10);
  for (let gem = 0; gem < 10; gem++) for (const s of [1, 2, 3]) assert.doesNotMatch(tasteOf(gem, s).text, /[{}]|undefined/);
});
test('the text names the second strike once Mirrored has one', () => {
  assert.doesNotMatch(tasteOf(7, 1).text, /twice/);
  assert.match(tasteOf(7, 2).text, /twice/);
});
test('a taste keeps its strength at lower levels', () => {
  const s = g.newState();
  s.gems[0] = { ...s.gems[0], best: 15, level: 1 };
  assert.equal(g.gemTrait(s).hole, 2);
});
test('taste progress is not saved, and older saves load', () => {
  const s = g.newState();
  s.taste.wind = 12;
  s.taste.petals = [true, true];
  assert.deepEqual(g.deserialize(g.serialize(s, 0)).taste, freshTaste());
  const { taste, toldMastery, ...old } = s;
  const loaded = g.deserialize(JSON.stringify(old));
  assert.deepEqual(loaded.taste, freshTaste());
  assert.equal(loaded.toldMastery, false);
  assert.equal(g.newState().toldMastery, true);
  assert.equal(g.deserialize(g.serialize(s, 0)).toldMastery, true);
});

const near = (a, b) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
/** A player at a gem too tough to break, with every gem open and this gem's best level at `best`. */
function at(gem, best = 0) {
  const s = g.newState();
  s.open = 10;
  s.gems[gem] = { ...s.gems[gem], best, level: 40 };
  if (gem === 0) s.hp = g.maxHp(s);
  else g.goToGem(s, gem, () => 1);
  return s;
}
const hit = (s, aim) => g.tap(s, aim)[0].damage;

test('a hole multiplies a tap, and adds to a weak point', () => {
  near(hit(at(0), { hole: true }), hit(at(0)) * 1.5);
  near(hit(at(0, 15), { weak: true, hole: true }), hit(at(0, 15), { weak: true }) * 2);
  near(hit(at(1), { hole: true }), hit(at(1))); // only on a Hollow gem
});
test('a sticky point stays for three hits, each stronger', () => {
  const s = at(1);
  const hits = [1, 2, 3, 4].map(() => { s.combo = 0; return g.tap(s, { weak: true })[0]; });
  assert.deepEqual(hits.map((e) => e.held), [true, true, false, true]);
  near(hits[1].damage, hits[0].damage * 1.25);
  near(hits[2].damage, hits[0].damage * 1.5);
  near(hits[3].damage, hits[0].damage);
});
test('with Twin Fault each sticky point counts its own hits', () => {
  const s = at(1);
  g.tap(s, { weak: true, point: 0 });
  g.tap(s, { weak: true, point: 1 });
  assert.deepEqual(s.taste.stick, [1, 1, 0, 0, 0]);
  g.lapse(s, 0);
  assert.deepEqual(s.taste.stick, [0, 1, 0, 0, 0]);
});
test('five petals burst, in any order, and a faded one starts again', () => {
  const s = at(5);
  const petal = (point) => g.tap(s, { weak: true, point }).filter((e) => e.type === 'burst');
  assert.equal([1, 0, 2, 3].flatMap(petal).length, 0);
  g.lapse(s, 4);
  assert.equal([0, 1, 2, 3].flatMap(petal).length, 0);
  assert.equal(petal(4)[0].from, 'petals');
  assert.deepEqual(s.taste.petals, []);
});
test('20 weak points wind the engine, then every tap is one', () => {
  const s = at(8);
  let events = [];
  for (let i = 0; i < 20; i++) events = g.tap(s, { weak: true });
  assert.equal(events.find((e) => e.type === 'wound').seconds, 3);
  g.tick(s, 0.2);
  const [tap] = g.tap(s);
  assert.ok(tap.weak && tap.rushed && tap.point === null);
  assert.equal(s.taste.wind, 0);
  g.tick(s, 3);
  assert.equal(g.tap(s)[0].weak, false);
});
test('a real weak point deals half as much again while wound up', () => {
  const s = at(8), calm = at(8);
  s.taste.rush = 3;
  near(hit(s, { weak: true }), hit(calm, { weak: true }) * 1.5);
});
test('frantic tapping gains nothing more while wound up', () => {
  const s = at(8);
  s.taste.rush = 3;
  let rushed = 0;
  for (let i = 0; i < 20; i++) { g.tick(s, 0.05); rushed += g.tap(s)[0].rushed ? 1 : 0; }
  assert.ok(rushed >= 5 && rushed <= 8, `${rushed}`);
});
test('taps while wound up keep a Glass Hammer combo', () => {
  const s = at(8);
  s.relics.glass = true;
  s.equipped = ['glass'];
  Object.assign(s, { combo: 5, comboTimer: 2 });
  s.taste.rush = 3;
  g.tap(s); // no budget, so an ordinary tap
  assert.equal(s.combo, 5);
});
test('mirrored gems repeat weak hits from strength 2', () => {
  assert.equal(g.tap(at(7), { weak: true }).some((e) => e.type === 'echo'), false);
  const events = g.tap(at(7, 5), { weak: true });
  near(events.find((e) => e.type === 'echo').damage, events[0].damage * 0.25);
});
test('lightning winds the engine and is repeated, but moves no petal or sticky point', () => {
  const strike = (gem, best) => {
    const s = at(gem, best);
    s.relics.storm = true;
    s.equipped = ['storm'];
    s.taps = 9;
    return { s, events: g.tap(s) };
  };
  assert.equal(strike(8).s.taste.wind, 1);
  assert.equal(strike(7, 5).events.filter((e) => e.type === 'echo').length, 1);
  assert.deepEqual(strike(1).s.taste.stick, [0, 0, 0, 0, 0]);
  assert.deepEqual(strike(5).s.taste.petals, []);
});
test('a burst that breaks a hiding gem gives one break and one find', () => {
  const s = at(5);
  s.hiding[5] = true;
  s.taste.petals = [true, true, true, true];
  s.hp = g.tap(structuredClone(s), { weak: true, point: 4 })[0].damage + 1;
  const types = g.tap(s, { weak: true, point: 4 }).map((e) => e.type);
  assert.equal(types.filter((t) => t === 'break').length, 1);
  assert.equal(types.filter((t) => t === 'find').length, 1);
});
test('a late lapse does not disturb the next gem', () => {
  const s = at(5);
  g.goToGem(s, 1);
  g.tap(s, { weak: true });
  g.lapse(s, 4);
  assert.deepEqual(s.taste.stick, [1, 0, 0, 0, 0]);
});
test('winding carries over between copies, but not to another gem', () => {
  const s = at(8);
  for (let i = 0; i < 7; i++) g.tap(s, { weak: true });
  s.hp = 1;
  g.tap(s);
  g.tick(s, 2, () => 1);
  assert.equal(s.taste.wind, 7);
  g.goToGem(s, 1);
  assert.equal(s.taste.wind, 0);
});
test('a break says when it reaches a mastery step', () => {
  const broken = (best, level) => {
    const s = at(0, best);
    s.gems[0].level = level;
    s.hp = 1;
    return g.tap(s).find((e) => e.type === 'break').mastery;
  };
  assert.equal(broken(4, 5), 5);
  assert.equal(broken(5, 6), null);
  assert.equal(broken(9, 10), 10); // its coating
  assert.equal(broken(8, 5), null); // broken before
});

const volley = (s) => g.tick(s, 1, () => 1).find((e) => e.type === 'drone').damage;

test('the tide runs from low to high and back', () => {
  const taste = tasteOf(2, 1);
  near(tideAt(taste, 0), 0.7);
  near(tideAt(taste, 4), taste.high);
  near(tideAt(taste, 8), 0.7);
  assert.equal(tideAt(tasteOf(0), 4), 1);
});
test('the tide moves taps and leaves drones alone', () => {
  const low = at(2), high = at(2);
  high.taste.tide = 4;
  near(hit(high) / hit(low), tasteOf(2, 1).high / 0.7);
  low.upgrades.drone = high.upgrades.drone = 1;
  near(volley(high), volley(low));
});
test('the tide keeps running between copies', () => {
  const s = at(2);
  s.hp = 1;
  g.tap(s);
  g.tick(s, 0.5);
  near(s.taste.tide, 0.5);
});
test('rust needs a combo, and grows with it', () => {
  const rust = (combo) => {
    const s = at(3);
    Object.assign(s, { combo, comboTimer: 10 });
    return g.tick(s, 0.5).find((e) => e.type === 'rust')?.damage ?? 0;
  };
  assert.equal(rust(0), 0);
  assert.ok(rust(25) > rust(10) && rust(10) > 0);
});
test('rust that breaks the gem stops the drones that step', () => {
  const s = at(3, 0);
  s.upgrades.drone = 1;
  Object.assign(s, { combo: 25, comboTimer: 10, hp: 0.01 });
  const types = g.tick(s, 1).map((e) => e.type);
  assert.equal(types.filter((t) => t === 'break').length, 1);
  assert.equal(types.includes('drone'), false);
});
test('moss grows to three patches and softens taps, not drones', () => {
  const s = at(4);
  const clean = hit(structuredClone(s));
  g.advance(s, 59, () => {});
  assert.equal(s.taste.moss.length, 3);
  near(hit(s), clean * 0.55);
  const drones = at(4), bare = at(4);
  drones.taste.moss = s.taste.moss;
  drones.upgrades.drone = bare.upgrades.drone = 1;
  near(volley(drones), volley(bare));
});
test('two taps clear moss and it bursts', () => {
  const s = at(4);
  g.advance(s, 4.2, () => {});
  const { id } = s.taste.moss[0];
  assert.equal(g.tap(s, { moss: id }).some((e) => e.type === 'burst'), false);
  assert.equal(g.tap(s, { moss: id }).find((e) => e.type === 'burst').id, id);
  assert.equal(s.taste.moss.length, 0);
});
test('keyboard taps clear the oldest moss', () => {
  const s = at(4);
  g.advance(s, 8.4, () => {});
  const [, second] = s.taste.moss;
  g.tap(s, { blind: true });
  g.tap(s, { blind: true });
  assert.equal(s.taste.moss[0].id, second.id);
});
test('clearing moss keeps a Glass Hammer combo', () => {
  const s = at(4);
  s.relics.glass = true;
  s.equipped = ['glass'];
  g.advance(s, 4.2, () => {});
  Object.assign(s, { combo: 5, comboTimer: 2 });
  g.tap(s, { moss: s.taste.moss[0].id });
  assert.equal(s.combo, 5);
});
test('a new copy starts without moss', () => {
  const s = at(4);
  g.advance(s, 9, () => {});
  s.hp = 0.1; // softened taps are weak
  g.tap(s);
  g.tick(s, 2, () => 1);
  assert.deepEqual(s.taste.moss, []);
});
test('a long gap leaves nothing piled up', () => {
  for (let gem = 0; gem < 10; gem++) {
    const s = at(gem);
    Object.assign(s, { combo: 25, comboTimer: 2.5 });
    g.advance(s, 59, () => {});
    assert.ok(Number.isFinite(s.hp) && s.taste.moss.length <= 3 && s.taste.rustTimer < 0.5 && s.taste.tide <= 8);
  }
});

test('the estimated gain is safe for every kind of player', () => {
  for (let gem = 0; gem < 10; gem++) {
    const gain = (taps, weakShare) => expectedGain(tasteOf(gem), { taps, weakShare, crit: 4, comboShare: 0.5 });
    assert.equal(gain(0, 0.3), 1);
    for (const share of [0, 1]) assert.ok(gain(4, share) > 0 && Number.isFinite(gain(4, share)), GEMS[gem].name);
  }
});

test('hits say how far along a flower, a sticky point or the winding is', () => {
  const step = (gem, aims) => { const s = at(gem); return aims.map((point) => g.tap(s, { weak: true, point })[0].step); };
  assert.deepEqual(step(1, [0, 0, 0]), [1, 2, 3].map((count) => ({ kind: 'stick', count })));
  assert.deepEqual(step(5, [0, 1]), [1, 2].map((count) => ({ kind: 'petal', count })));
  assert.deepEqual(step(8, [0, 0]), [1, 2].map((count) => ({ kind: 'wind', count })));
  assert.deepEqual(step(0, [0]), [null]);
});
test('high water is announced once each tide', () => {
  const s = at(2);
  let crests = 0;
  g.advance(s, 24, (events) => { crests += events.filter((e) => e.type === 'tide').length; });
  assert.equal(crests, 3);
});
