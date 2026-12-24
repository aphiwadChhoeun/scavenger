// Opens the player's save. Saves from before gems had levels cannot be carried
// over, so they are copied aside before a new game takes their place.
import { deserialize, freshFromOld, newState } from './game.js';

export const SAVE_KEY = 'scavenger-save';
export const BACKUP_KEY = 'scavenger-save-v1';

/**
 * `replaced` is true when an old save gave way to a new game. When `canSave` is
 * false, that old save has no copy, so it must not be written over.
 */
export function openSave(storage, now) {
  let text = null;
  try { text = storage.getItem(SAVE_KEY); } catch { /* blocked, so there is nothing to load */ }
  const saved = deserialize(text);
  if (saved) return { state: saved, replaced: false, canSave: true };
  const fresh = freshFromOld(text, now);
  if (!fresh) return { state: newState(now), replaced: false, canSave: true };
  let canSave = true;
  try {
    if (storage.getItem(BACKUP_KEY) === null) storage.setItem(BACKUP_KEY, text);
  } catch { canSave = false; }
  return { state: fresh, replaced: true, canSave };
}
