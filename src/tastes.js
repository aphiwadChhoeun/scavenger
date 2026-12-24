// What each gem's taste is worth, and how mastery changes it. No browser code.
import { GEMS, MASTERY, TRAITS } from './config.js';

const reached = (steps, best) => steps.filter((step) => best >= step).length;

/** How strong a gem's taste is, 1 to 3, from the best level broken. */
export const strengthAt = (best) => 1 + reached(MASTERY.stronger, best);
/** Which look a gem has, 0 to 3. */
export const lookAt = (best) => reached(MASTERY.looks, best);
/** The next level that improves a gem, or null once it is mastered. */
export const nextUnlock = (best) => MASTERY.looks.find((step) => best < step) ?? null;

const known = new Map();
/** A gem's taste at one strength, with its text filled in. Null if it has none. */
export function tasteOf(gem, strength = 1) {
  const id = GEMS[gem].trait;
  if (!id) return null;
  const key = `${id} ${strength}`;
  if (!known.has(key)) {
    const taste = { id };
    for (const [name, value] of Object.entries(TRAITS[id])) taste[name] = Array.isArray(value) ? value[strength - 1] : value;
    taste.text = taste.text.replace(/\{(\w+)\}/g, (_, name) => taste[name]);
    known.set(key, Object.freeze(taste));
  }
  return known.get(key);
}

/** What the player has built up on this gem. It is not saved. */
export const freshTaste = () => ({
  tide: 0, // seconds into the tide, which starts low
  wind: 0, // weak points hit towards winding the engine
  rush: 0, // seconds left of every tap being a weak point
  budget: 0, // taps that can still count during the rush
  stick: [0, 0], // hits taken by each weak point that is staying put
  petals: [], // which petals of the flower have been hit
  moss: [], // patches as { id, hits }, oldest first
  mossTimer: 0,
  mossId: 0, // the last patch's
  rustTimer: 0,
});

/** What the tide multiplies the player's damage by, or 1 for a gem without one. */
export const tideAt = ({ cycle, low, high }, seconds) => (cycle
  ? low + (high - low) * (0.5 - 0.5 * Math.cos((2 * Math.PI * seconds) / cycle))
  : 1);
