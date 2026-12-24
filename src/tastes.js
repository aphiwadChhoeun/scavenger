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

/**
 * How much more damage a player's taps do here than on a gem without a taste,
 * on average. `crit` is what a weak point multiplies by, and `comboShare` how
 * full the combo usually is. Used to size gems and to simulate, never to deal
 * damage. Tastes that a gem lacks leave it at 1.
 */
export function expectedGain(taste, { taps, weakShare, crit, comboShare }) {
  if (!taste || taps <= 0) return 1;
  const weak = taps * weakShare;
  const base = taps - weak + weak * crit; // damage a second, in plain taps
  const share = (weak * crit) / base; // how much of it comes from weak points
  let gain = (taste.tap ?? 1) * tideAt(taste, taste.cycle / 4); // a quarter in is the average
  if (taste.hole) gain *= 1 + share * 0.75 * taste.near * (taste.hole - 1); // no hole before the first fracture
  if (taste.stick) gain *= 1 + share * (taste.stick.reduce((a, b) => a + b, 0) / taste.stick.length - 1);
  if (taste.rust) gain *= 1 + (taste.rust * comboShare * crit) / base;
  if (taste.soften) { // about one patch at a time
    const spare = Math.max(0, 1 - taste.clear / taste.every / taps);
    gain *= (1 - taste.soften) * (spare + (taste.burst * crit) / taste.every / base);
  }
  if (taste.petals) gain *= 1 + (0.8 * share * taste.burst) / taste.petals; // some petals fade first
  if (taste.echo) gain *= 1 + share * taste.echo;
  if (taste.winds && weak > 0) {
    const fill = taste.winds / weak;
    const rush = crit * (weak * taste.trueHit + Math.min(taps - weak, taste.rate));
    gain *= (fill * base + taste.rush * rush) / ((fill + taste.rush) * base);
  }
  return gain;
}
