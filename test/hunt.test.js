import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../src/game.js';

const never = () => 0.999, always = () => 0;
const found = { stage: 1, broken: 1, date: 0, seen: true };
/** A player with one find already, about to arrive at `stage`. */
function hunter({ since = 0, total = since, upgrades = {} } = {}) {
  const s = g.newState();
  Object.assign(s.upgrades, upgrades);
  s.unlocked = 40;
  s.stage = 9;
  s.finds[9] = found; // Ember Crown
  s.sinceRoll = since;
  s.sinceFind = total;
  return s;
}

test('the chance grows with time since the last roll', () => {
  const lucky = hunter({ since: 900 });           // 1 - 1/e = 0.632
  g.goToStage(lucky, 1, () => 0.63);
  assert.equal(lucky.hiding[0], true);
  assert.deepEqual([lucky.sinceRoll, lucky.sinceFind], [0, 0]);
  const unlucky = hunter({ since: 900 });
  g.goToStage(unlucky, 1, () => 0.64);
  assert.equal(unlucky.hiding[0], false);
  assert.deepEqual([unlucky.sinceRoll, unlucky.sinceFind], [0, 900]);
});

test('the first find comes sooner', () => {
  const s = hunter({ since: 300 });
  s.finds[9] = null;
  g.goToStage(s, 1, () => 0.63);
  assert.equal(s.hiding[0], true);
});

test('a find is guaranteed after 30 minutes', () => {
  const s = hunter({ since: 1, total: 1800 });
  g.goToStage(s, 1, never);
  assert.equal(s.hiding[0], true);
});

test('gems already found never hide another', () => {
  const s = hunter({ since: 1, total: 1800 });
  g.goToStage(s, 10, always);
  assert.equal(s.hiding[9], false);
  assert.equal(s.sinceFind, 1800);
});

test('the clock needs recent taps and a missing gem', () => {
  const s = hunter();
  g.goToStage(s, 1, never);
  g.tick(s, 1, never);
  assert.equal(s.sinceRoll, 0);                    // no tap yet
  g.tap(s, { random: never });
  for (let i = 0; i < 100; i++) g.tick(s, 1, never);
  assert.ok(s.sinceRoll >= 59 && s.sinceRoll <= 61);
  g.goToStage(s, 10, never);
  g.tap(s, { random: never });
  const before = s.sinceRoll;
  g.tick(s, 1, never);
  assert.equal(s.sinceRoll, before);
});

test('a hiding gem holds for about 18 seconds of strength', () => {
  const s = hunter({ total: 1800, upgrades: { chisel: 20 } });
  g.goToStage(s, 1, never);
  assert.equal(s.held, 14479);
  assert.equal(g.maxHp(s), 14479);
  assert.equal(s.hp, 14479);
  g.goToStage(s, 30, never);
  assert.equal(g.maxHp(s), g.stageHp(30));
});

test('a gem that is already tough enough keeps its health', () => {
  const s = hunter({ total: 1800 });
  g.goToStage(s, 1, never);
  assert.equal(s.held, null);
  assert.equal(s.hp, 300);
});

test('fractures follow the raised health', () => {
  const s = hunter({ total: 1800, upgrades: { chisel: 20 } });
  g.goToStage(s, 1, never);
  s.hp = 14479 * 0.75 + 1;
  assert.ok(g.tap(s, { random: never }).some((e) => e.type === 'fracture' && e.level === 1));
});

test('leaving a hiding gem keeps its find, and another gem can hide one too', () => {
  const s = hunter({ total: 1800 });
  g.goToStage(s, 1, never);
  s.sinceFind = 1800;
  g.goToStage(s, 2, never);
  assert.deepEqual(s.hiding.slice(0, 2), [true, true]);
  g.goToStage(s, 11, never);
  assert.equal(s.hiding[0], true);
});

test('the first damage to a hiding gem leaks once', () => {
  const s = hunter({ total: 1800 });
  g.goToStage(s, 1, never);
  assert.ok(g.tap(s, { random: never }).some((e) => e.type === 'leak'));
  assert.ok(!g.tap(s, { random: never }).some((e) => e.type === 'leak'));
});
