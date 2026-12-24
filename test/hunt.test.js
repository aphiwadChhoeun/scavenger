import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../src/game.js';
import { formatOrdinal } from '../src/format.js';

const never = () => 0.999, always = () => 0;
const found = { level: 1, broken: 1, date: 0, seen: true };
/** A player with one find already, mining a gem that still hides one. */
function hunter({ since = 0, total = since, upgrades = {} } = {}) {
  const s = g.newState();
  Object.assign(s.upgrades, upgrades);
  s.open = 10;
  s.gem = 8;
  s.finds[9] = found; // Ember Crown
  s.sinceRoll = since;
  s.sinceFind = total;
  return s;
}

test('the chance grows with time since the last roll', () => {
  const lucky = hunter({ since: 900 });           // 1 - 1/e = 0.632
  g.goToGem(lucky, 0, () => 0.63);
  assert.equal(lucky.hiding[0], true);
  assert.deepEqual([lucky.sinceRoll, lucky.sinceFind], [0, 0]);
  const unlucky = hunter({ since: 900 });
  g.goToGem(unlucky, 0, () => 0.64);
  assert.equal(unlucky.hiding[0], false);
  assert.deepEqual([unlucky.sinceRoll, unlucky.sinceFind], [0, 900]);
});

test('the first find comes sooner', () => {
  const s = hunter({ since: 300 });
  s.finds[9] = null;
  g.goToGem(s, 0, () => 0.63);
  assert.equal(s.hiding[0], true);
});

test('a find is guaranteed after 30 minutes', () => {
  const s = hunter({ since: 1, total: 1800 });
  g.goToGem(s, 0, never);
  assert.equal(s.hiding[0], true);
});

test('gems already found never hide another', () => {
  const s = hunter({ since: 1, total: 1800 });
  g.goToGem(s, 9, always);
  assert.equal(s.hiding[9], false);
  assert.equal(s.sinceFind, 1800);
});

test('the clock needs recent taps and a missing gem', () => {
  const s = hunter();
  g.goToGem(s, 0, never);
  g.tick(s, 1, never);
  assert.equal(s.sinceRoll, 0);                    // no tap yet
  g.tap(s, { random: never });
  for (let i = 0; i < 100; i++) g.tick(s, 1, never);
  assert.ok(s.sinceRoll >= 59 && s.sinceRoll <= 61);
  g.goToGem(s, 9, never);
  g.tap(s, { random: never });
  const before = s.sinceRoll;
  g.tick(s, 1, never);
  assert.equal(s.sinceRoll, before);
});

test('a hiding gem holds for about 18 seconds of strength', () => {
  const s = hunter({ total: 1800, upgrades: { chisel: 20 } });
  g.goToGem(s, 0, never);
  assert.equal(s.held, 16879);
  assert.equal(g.maxHp(s), 16879);
  assert.equal(s.hp, 16879);
  g.goToGem(s, 9, never);
  assert.equal(g.maxHp(s), g.levelHp(9, 1));
});

test('a gem that is already tough enough keeps its health', () => {
  const s = hunter({ total: 1800 });
  g.goToGem(s, 0, never);
  assert.equal(s.held, null);
  assert.equal(s.hp, 300);
});

test('fractures follow the raised health', () => {
  const s = hunter({ total: 1800, upgrades: { chisel: 20 } });
  g.goToGem(s, 0, never);
  s.hp = 16879 * 0.75 + 1;
  assert.ok(g.tap(s, { random: never }).some((e) => e.type === 'fracture' && e.level === 1));
});

test('leaving a hiding gem keeps its find, and another gem can hide one too', () => {
  const s = hunter({ total: 1800 });
  g.goToGem(s, 0, never);
  s.sinceFind = 1800;
  g.goToGem(s, 1, never);
  assert.deepEqual(s.hiding.slice(0, 2), [true, true]);
  g.goToGem(s, 0, never);
  assert.equal(s.hiding[0], true);
});

test('the first damage to a hiding gem leaks once', () => {
  const s = hunter({ total: 1800 });
  g.goToGem(s, 0, never);
  assert.ok(g.tap(s, { random: never }).some((e) => e.type === 'leak'));
  assert.ok(!g.tap(s, { random: never }).some((e) => e.type === 'leak'));
});

function hiding(level = 1) {
  const s = hunter({ total: 1800 });
  Object.assign(s.gems[0], { level, best: level });
  g.goToGem(s, 0, never);
  return s;
}
const finish = (s) => { s.hp = 1; return g.tap(s, { random: never }); };

test('breaking a hiding gem records the find and starts the reveal', () => {
  const s = hiding(4);
  const types = finish(s).map((e) => e.type);
  assert.ok(types.indexOf('find') > types.indexOf('break'));
  assert.deepEqual(s.finds[0], { level: 4, broken: 1, date: null, seen: false });
  assert.deepEqual([s.hiding[0], s.reveal, s.respawn], [false, true, 5]);
});

test('the reveal holds the combo and the next gem', () => {
  const s = hiding();
  s.combo = 10; s.comboTimer = 2;
  finish(s);
  g.tick(s, 4, never);
  assert.deepEqual([s.combo, s.comboTimer, s.reveal], [10, 2, true]);
  assert.deepEqual(g.tick(s, 1.1, never), [{ type: 'spawn' }]);
  assert.equal(s.reveal, false);
});

test('a tap skips the reveal, but not at once', () => {
  const s = hiding();
  finish(s);
  g.tick(s, 1, never); g.tap(s);
  assert.equal(s.respawn, 4);
  g.tick(s, 1, never); g.tap(s);
  assert.equal(s.respawn, 0.7);
});

test('steady tapping does not cut the reveal short', () => {
  const s = hiding();
  finish(s);
  for (let i = 0; i < 8; i++) { g.tick(s, 0.5, never); g.tap(s); } // 2 taps a second
  assert.equal(s.respawn, 1);
});

test('a tap after a short pause skips the reveal', () => {
  const s = hiding();
  finish(s);
  for (let i = 0; i < 8; i++) { g.tick(s, 0.25, never); g.tap(s); }
  assert.equal(s.respawn, 3);
  g.tick(s, 0.75, never); g.tap(s);
  assert.equal(s.respawn, 0.7);
});

test('changing gem during a reveal keeps the find', () => {
  const s = hiding();
  finish(s);
  g.goToGem(s, 1, never);
  assert.ok(s.finds[0]);
  assert.deepEqual([s.reveal, s.respawn, s.hp], [false, 0, g.levelHp(1, 1)]);
});

test('finds and hiding gems survive a save', () => {
  const s = hiding();
  finish(s);
  s.sinceFind = 1800;
  g.goToGem(s, 1, never);
  s.hp = 5;
  const back = g.deserialize(g.serialize(s, 1));
  assert.deepEqual(back.finds, s.finds);
  assert.equal(back.hiding[1], true);
  assert.equal(back.hp, g.maxHp(back));
});

test('old and damaged saves load with an empty or repaired collection', () => {
  const old = JSON.parse(g.serialize(g.newState(), 1));
  for (const key of ['finds', 'hiding', 'sinceRoll', 'sinceFind']) delete old[key];
  old.gems[0].shard = 77;
  const a = g.deserialize(JSON.stringify(old));
  assert.equal(a.gems[0].shard, 77);
  assert.deepEqual(a.finds, Array(10).fill(null));
  old.finds = [{ level: 'x' }, 5, { level: 2, broken: -1, date: 'no', seen: 1 }];
  old.hiding = 'yes';
  old.sinceRoll = -4;
  const b = g.deserialize(JSON.stringify(old));
  assert.deepEqual(b.finds.slice(0, 3), [null, null, { level: 2, broken: 0, date: null, seen: false }]);
  assert.ok(b.hiding.every((h) => h === false));
  assert.equal(b.sinceRoll, 0);
});

test('hunting goes to the toughest level that breaks within a minute', () => {
  const s = hunter({ upgrades: { chisel: 20 } });  // about 804 damage a second
  Object.assign(s.gems[0], { level: 8, best: 7 });
  assert.equal(g.huntLevel(s, 0), 5);              // 24,300 health; level 6 has 72,900
  s.gems[0].best = 2;
  assert.equal(g.huntLevel(s, 0), 3, 'only levels that can be reached');
  assert.equal(g.huntLevel(s, 9), 1, 'the easiest, when none is quick');
  s.open = 3;
  assert.equal(g.huntLevel(s, 5), null);
});

test('opening the collection marks every find as seen', () => {
  const s = g.newState();
  assert.equal(g.markSeen(s), false);
  s.finds[2] = { level: 3, broken: 4, date: 1, seen: false };
  s.finds[5] = { ...found };
  assert.equal(g.markSeen(s), true);
  assert.deepEqual(s.finds.map((f) => f && f.seen), [null, null, true, null, null, true, null, null, null, null]);
  assert.equal(g.markSeen(s), false);
});

test('break numbers read as 1st, 2nd, 3rd and 11th', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 112, 214, 1023].map(formatOrdinal),
    ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '112th', '214th', '1,023rd']);
});

test('catching up after a gap stops at a reveal, so the player sees it', () => {
  const s = hunter({ since: 1, total: 1800, upgrades: { drone: 20 } });
  g.goToGem(s, 0, never);
  s.hp = 1;                                        // the next volley frees the find
  const seen = [];
  const note = (events) => seen.push(...events.map((event) => event.type));
  g.advance(s, 30, note, never);
  assert.ok(seen.includes('find'));
  assert.ok(!seen.includes('spawn'));
  assert.equal(s.respawn, 5);
  g.advance(s, 30, note, never);                   // hidden again, mid-reveal
  assert.ok(s.respawn > 4.8);
});

test('catching up without a find runs the whole gap', () => {
  const s = hunter();
  g.goToGem(s, 9, never);
  s.respawn = 0.7;
  s.idle = 0;
  const seen = [];
  g.advance(s, 30, (events) => seen.push(...events), never);
  assert.equal(seen[0].type, 'spawn');
  assert.ok(Math.abs(s.idle - 30) < 1e-6);
});
