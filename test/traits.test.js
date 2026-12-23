import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../src/game.js';
import { BREAK_BONUS, GEMS, TRAITS } from '../src/config.js';

const never = () => 0.999;
const FROZEN = 7, MIRRORED = 8, VOLATILE = 10, PLAIN = 9;

/** A player at `stage` who has already unlocked well past it. */
function at(stage, upgrades = {}, relics = []) {
  const s = g.newState();
  Object.assign(s.upgrades, upgrades);
  for (const id of relics) s.relics[id] = true;
  s.equipped = relics;
  s.unlocked = 40;
  g.goToStage(s, stage);
  return s;
}
const near = (a, b) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
const tapDamage = (stage, options) => g.tap(at(stage), { random: never, ...options })[0].damage;
const volley = (stage, relics) => {
  const s = at(stage, { drone: 1 }, relics);
  s.combo = relics ? 1 : 0;
  s.comboTimer = 10;
  return g.tick(s, 1, never)[0].damage;
};
const breakBonus = (s) => {
  s.hp = 1;
  return g.tap(s, { random: never }).find((e) => e.type === 'break');
};

test('three gems have traits, and later laps keep them', () => {
  assert.deepEqual(GEMS.map((gem) => gem.trait).filter(Boolean), ['frozen', 'mirrored', 'volatile']);
  for (const lap of [0, 10, 20]) {
    assert.equal(g.gemTrait(FROZEN + lap), TRAITS.frozen);
    assert.equal(g.gemTrait(MIRRORED + lap), TRAITS.mirrored);
    assert.equal(g.gemTrait(VOLATILE + lap), TRAITS.volatile);
  }
  assert.equal(g.gemTrait(PLAIN), null);
});

test('frozen gems resist taps and lightning, and take double from drones', () => {
  near(tapDamage(FROZEN), tapDamage(PLAIN) * 0.35);
  near(tapDamage(FROZEN, { weak: true }), tapDamage(PLAIN, { weak: true }) * 0.35);
  near(volley(FROZEN), volley(PLAIN) * 2);
  const lightning = (stage) => {
    const s = at(stage, {}, ['storm']);
    s.taps = 9;
    return g.tap(s, { random: never }).find((e) => e.type === 'lightning').damage;
  };
  near(lightning(FROZEN), lightning(PLAIN) * 0.35);
});

test('mirrored gems resist drones only', () => {
  near(tapDamage(MIRRORED), tapDamage(PLAIN));
  near(volley(MIRRORED), volley(PLAIN) * 0.25);
  near(volley(MIRRORED, ['hive', 'echo']), volley(PLAIN, ['hive', 'echo']) * 0.25);
});

test('hits say how the trait changed them', () => {
  assert.equal(g.tap(at(FROZEN))[0].scale, 0.35);
  assert.equal(g.tap(at(PLAIN))[0].scale, 1);
  assert.equal(g.tick(at(MIRRORED, { drone: 1 }), 1)[0].scale, 0.25);
});

test('breaking a volatile gem in time triples the break bonus', () => {
  const s = at(VOLATILE);
  g.tap(s, { random: never });
  assert.equal(s.fuse, 15);
  g.tick(s, 14.9);
  const event = breakBonus(s);
  assert.equal(event.quick, true);
  near(event.shards, g.stageHp(VOLATILE) * BREAK_BONUS * g.stageYield(VOLATILE) * 3);
});

test('a volatile gem broken too late pays the normal bonus', () => {
  const s = at(VOLATILE);
  g.tap(s, { random: never });
  g.tick(s, 15);
  const event = breakBonus(s);
  assert.equal(event.quick, false);
  near(event.shards, g.stageHp(VOLATILE) * BREAK_BONUS * g.stageYield(VOLATILE));
});

test('the timer waits for the first damage, and drones can start it', () => {
  const s = at(VOLATILE);
  g.tick(s, 60);
  assert.equal(s.fuse, null);
  s.upgrades.drone = 1;
  g.tick(s, 1, never);
  assert.equal(s.fuse, 15);
});

test('drones alone never earn the volatile bonus', () => {
  const s = at(VOLATILE, { drone: 1 });
  s.hp = 1;
  assert.equal(g.tick(s, 1, never).find((e) => e.type === 'break').quick, false);
});

test('each volatile gem gets a new timer and needs its own tap', () => {
  const s = at(VOLATILE);
  breakBonus(s);
  g.tick(s, 5);
  assert.equal(s.fuse, null);
  assert.equal(s.tapped, false);
  g.tap(s, { random: never });
  g.goToStage(s, PLAIN);
  g.goToStage(s, VOLATILE);
  assert.equal(s.fuse, null);
});

test('plain gems have no timer', () => {
  const s = at(PLAIN);
  g.tap(s, { random: never });
  assert.equal(s.fuse, null);
  assert.equal(breakBonus(s).quick, false);
});

test('reloading cannot restart the timer on a damaged gem', () => {
  const s = at(VOLATILE);
  g.tap(s, { random: never });
  const damaged = g.deserialize(g.serialize(s, 0));
  assert.equal(damaged.fuse, 0);
  assert.equal(breakBonus(damaged).quick, false);
  assert.equal(g.deserialize(g.serialize(at(VOLATILE), 0)).fuse, null);
});

test('a save from before traits still loads', () => {
  const { fuse, tapped, ...old } = at(FROZEN, { drone: 3 });
  const s = g.deserialize(JSON.stringify(old));
  assert.equal(s.stage, FROZEN);
  assert.equal(s.upgrades.drone, 3);
  assert.equal(s.fuse, null);
});

test('traits do not change pay while away', () => {
  const pay = (stage) => g.collectOffline(at(stage, { drone: 10 }), 3600).shards / g.stageYield(stage);
  assert.ok(Math.abs(pay(FROZEN) - pay(PLAIN)) < 1);
  assert.ok(Math.abs(pay(MIRRORED) - pay(PLAIN)) < 1);
});
