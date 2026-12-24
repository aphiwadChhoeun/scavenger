import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../src/game.js';
import { BACKUP_KEY, SAVE_KEY, openSave } from '../src/storage.js';

const OLD = '{"version":1,"stage":9,"unlocked":9,"muted":true,"wallet":{"shard":5}}';
/** Like localStorage. Writing to a key in `full` fails. */
function box(items = {}, full = []) {
  return {
    items,
    getItem: (key) => items[key] ?? null,
    setItem(key, value) { if (full.includes(key)) throw new Error('full'); items[key] = value; },
  };
}

test('no save starts a new game', () => {
  assert.deepEqual(openSave(box(), 5), { state: g.newState(5), replaced: false, canSave: true });
});

test('a current save is loaded', () => {
  const s = g.newState();
  s.gems[0].shard = 12;
  const opened = openSave(box({ [SAVE_KEY]: g.serialize(s, 5) }), 9);
  assert.equal(opened.state.gems[0].shard, 12);
  assert.equal(opened.replaced, false);
});

test('an old save is backed up before a new game replaces it', () => {
  const storage = box({ [SAVE_KEY]: OLD });
  const opened = openSave(storage, 5);
  assert.equal(storage.items[BACKUP_KEY], OLD);
  assert.deepEqual([opened.replaced, opened.canSave, opened.state.muted], [true, true, true]);
});

test('an earlier backup is never replaced', () => {
  const storage = box({ [SAVE_KEY]: OLD, [BACKUP_KEY]: 'first' });
  openSave(storage, 5);
  assert.equal(storage.items[BACKUP_KEY], 'first');
});

test('without a backup, the old save must not be written over', () => {
  const storage = box({ [SAVE_KEY]: OLD }, [BACKUP_KEY]);
  assert.equal(openSave(storage, 5).canSave, false);
  assert.equal(storage.items[SAVE_KEY], OLD);
});

test('blocked storage still gives a game', () => {
  const storage = { getItem() { throw new Error('blocked'); } };
  assert.deepEqual(openSave(storage, 5).state, g.newState(5));
});
