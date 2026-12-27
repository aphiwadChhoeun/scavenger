// Game rules only: no DOM, no canvas, no clock. Actions change `state` and
// return events describing what happened, which the scene and UI react to.
import {
  HEALTH, PAY_GROWTH, OPEN_LEVEL, INGOT_COST, INGOT_LEVEL, DRONE_DAMAGE, AWAY, FRACTURES, FRACTURE_BONUS, BREAK_BONUS, RESPAWN_SECONDS, COMBO,
  BASE_CRIT, OFFLINE, UPGRADES, GEMS, COAT, HUNT, MASTERY, RELICS, RELIC_RULES, RELIC_SLOTS,
} from './config.js';
import { coatStrengthAt, expectedGain, freshTaste, rulesOf, strengthAt, tasteOf, tideAt } from './tastes.js';

const SAVE_VERSION = 2;

// Gems are positions in GEMS, from 0. Levels start at 1.
export const levelHp = (gem, level) => Math.round(HEALTH.base * HEALTH.gemGrowth ** gem * HEALTH.levelGrowth ** (level - 1));
export const levelPay = (level) => PAY_GROWTH ** (level - 1);
/** The highest level of a gem the player can mine: one above the best they have broken. */
export const topLevel = (state, gem) => state.gems[gem].best + 1;
/** The current gem's full health. A gem hiding a find may have more than usual. */
export const maxHp = (state) => state.held ?? levelHp(state.gem, state.gems[state.gem].level);

const PLAIN = Object.freeze({});
/** The rules of a gem's taste, as strong as the best level broken makes it. */
export const gemTrait = (state, gem = state.gem) => tasteOf(gem, strengthAt(state.gems[gem].best)) ?? PLAIN;

/** Everything that changes how a gem plays now: its own taste and the player's coating. */
export function rules(state, gem = state.gem) {
  const coatStrength = state.coat ? coatStrengthAt(state.gems[state.coat.gem].best) : 0;
  return rulesOf(gem, strengthAt(state.gems[gem].best), coatStrength ? state.coat.gem : null, coatStrength);
}

export function newState(now = 0) {
  return {
    version: SAVE_VERSION,
    gem: 0, // the one being mined
    open: 1, // how many gems are open, in order
    // `best` is the highest level broken, or 0.
    gems: GEMS.map(() => ({ level: 1, best: 0, shard: 0, ingot: 0 })),
    drones: null, // the gem they were sent to, or null while they follow the player
    hp: levelHp(0, 1),
    fracture: 0,
    respawn: 0,
    reveal: false, // whether that wait is for a find being shown
    fuse: null, // seconds left to break a Volatile gem, or null before its first damage
    tapped: false, // whether the player has hit this gem
    combo: 0,
    comboTimer: 0,
    droneTimer: 0,
    upgrades: Object.fromEntries(UPGRADES.map((u) => [u.id, 0])),
    finds: GEMS.map(() => null), // the rare find from each gem, once found
    hiding: GEMS.map(() => false), // gems whose next copy holds a find
    sinceRoll: 0, // hunting time since the last roll
    sinceFind: 0, // hunting time since a find last went into hiding
    held: null, // raised health of a gem hiding a find
    idle: HUNT.idleSeconds, // since the last tap; the hunt waits for the first one
    relics: Object.fromEntries(RELICS.map((r) => [r.id, false])), // owned
    equipped: [],
    coat: null, // the coating in use, as { gem, seconds }: where it is from and how long it lasts
    sinceDamage: COAT.pause, // seconds since the gem was last hurt; not saved
    taste: freshTaste(),
    toldMastery: true, // false for a save from before mastery, until its player is told
    taps: 0, // since the last Storm Chisel strike
    broken: 0,
    muted: false,
    lastSeen: now,
  };
}

/** What a level is worth, as each ingot level counts for several. */
export const effective = (level) => level + (INGOT_LEVEL.counts - 1) * Math.floor(level / INGOT_LEVEL.every);

const has = (state, relic) => state.equipped.includes(relic);

/** Everything computed from upgrade levels and equipped relics. */
export function derive(state) {
  const u = state.upgrades;
  // Chisel and Drone double at ingot levels; the rest count them as several.
  const doubled = (level) => 2 ** Math.floor(level / INGOT_LEVEL.every);
  const all = 1.25 ** effective(u.resonance);
  const comboBonus = 1 + COMBO.perStack * state.combo;
  const droneDamage = DRONE_DAMAGE * u.drone * doubled(u.drone) * all
    * (has(state, 'hive') ? comboBonus : 1)
    * (has(state, 'echo') ? RELIC_RULES.echoDrones : 1);
  const droneRate = 1.15 ** effective(u.overclock);
  const richness = 1 + 0.25 * effective(u.veins);
  return {
    tapDamage: (1 + u.chisel) * doubled(u.chisel) * all
      * (has(state, 'hive') ? RELIC_RULES.hiveTap : 1),
    crit: (BASE_CRIT + effective(u.lens))
      * (has(state, 'twin') ? RELIC_RULES.twinCrit : 1)
      * (has(state, 'glass') ? RELIC_RULES.glassCrit : 1),
    weakPoints: has(state, 'twin') ? 2 : 1,
    comboMax: COMBO.baseMax + 5 * effective(u.rhythm),
    comboWindow: COMBO.baseWindow + 0.05 * Math.min(u.rhythm, 25),
    comboBonus,
    droneDamage, // one volley from every drone
    droneRate, // volleys per second
    dps: droneDamage * droneRate,
    richness, // shards per point of damage at level 1
    shardRate: levelPay(state.gems[state.gem].level) * richness,
    bonusRate: 1 + 0.2 * effective(u.shatter), // for fractures and breaks
    awayShare: 1 - (1 - AWAY.share) * AWAY.gap ** effective(u.haul),
    offlineSeconds: (OFFLINE.baseHours + 2 * effective(u.nightshift)) * 3600,
  };
}

/**
 * Damage per second from a typical player with these upgrades and relics,
 * holding half of the maximum combo. Used to size gems, not to deal damage.
 */
export function strength(state, gem = state.gem) {
  const glass = has(state, 'glass'); // its combo rarely lasts
  const combo = glass ? 0 : Math.round(derive(state).comboMax / 2);
  const stats = derive({ ...state, combo });
  const trait = rules(state, gem);
  const gain = expectedGain(trait, { taps: HUNT.tapsPerSecond, weakShare: HUNT.weakShare, crit: stats.crit, comboShare: glass ? 0 : 0.5 });
  const tap = stats.tapDamage * stats.comboBonus * gain;
  const perTap = (1 - HUNT.weakShare) + HUNT.weakShare * stats.crit
    + (has(state, 'storm') ? stats.crit / RELIC_RULES.stormTaps : 0);
  return HUNT.tapsPerSecond * tap * perTap + (dronesAt(state, gem) ? stats.dps * (trait.drone ?? 1) : 0);
}

function dealDamage(state, damage, stats) {
  const fullHp = maxHp(state);
  const trait = rules(state);
  if (trait?.seconds && state.fuse === null) state.fuse = trait.seconds;
  state.sinceDamage = 0;
  const untouched = state.hp === fullHp;
  const dealt = Math.min(damage, state.hp);
  state.hp -= dealt;
  let shards = dealt * stats.shardRate;
  const events = [];
  if (untouched && state.hiding[state.gem]) events.push({ type: 'leak' });

  while (state.fracture < FRACTURES.length && state.hp <= fullHp * FRACTURES[state.fracture]) {
    state.fracture += 1;
    const bonus = fullHp * FRACTURE_BONUS * stats.shardRate * stats.bonusRate;
    shards += bonus;
    if (state.hp > 0) events.push({ type: 'fracture', level: state.fracture, shards: bonus });
  }
  if (state.hp <= 0) {
    const quick = Boolean(trait.seconds) && state.fuse > 0 && state.tapped;
    const bonus = fullHp * BREAK_BONUS * stats.shardRate * stats.bonusRate * (quick ? trait.breakBonus : 1);
    shards += bonus;
    state.broken += 1;
    state.respawn = RESPAWN_SECONDS;
    const { level } = state.gems[state.gem];
    events.push({ type: 'break', shards: bonus, quick, ...climb(state) });
    events.push(...recordFind(state, level));
  }
  state.gems[state.gem].shard += shards;
  return { shards, events };
}

/**
 * A first break brings the next level, and may open the next gem. The level
 * changes now, not when the gem arrives, so closing the game cannot lose it.
 */
function climb(state) {
  const mined = state.gems[state.gem];
  if (mined.level <= mined.best) return { newLevel: false, opened: null, mastery: null };
  mined.best = mined.level;
  mined.level += 1;
  const opens = state.gem === state.open - 1 && mined.best >= OPEN_LEVEL && state.open < GEMS.length;
  if (opens) state.open += 1;
  const mastery = MASTERY.steps.includes(mined.best) ? mined.best : null;
  return { newLevel: true, opened: opens ? state.open - 1 : null, mastery };
}

/** The find is safe from here on; `main.js` adds the date. */
function recordFind(state, level) {
  const { gem } = state;
  if (!state.hiding[gem]) return [];
  state.hiding[gem] = false;
  state.finds[gem] = { level, broken: state.broken, date: null, seen: false };
  state.reveal = true;
  state.respawn = HUNT.revealSeconds;
  return [{ type: 'find', gem }];
}

function addCombo(state, count) {
  const { comboMax, comboWindow } = derive(state);
  state.combo = Math.min(state.combo + count, comboMax);
  state.comboTimer = comboWindow;
}

/**
 * The player taps. `point` is which weak point was hit, or which petal on a
 * Blooming gem. `hole` says whether the tap was inside one, and `moss` is the id
 * of the patch it hit. `blind` marks a keyboard tap, which goes to the oldest
 * patch, because it cannot aim.
 */
export function tap(state, { weak = false, point = 0, hole = false, moss = null, blind = false } = {}) {
  const paused = state.idle >= HUNT.skipPause; // or else the player is still mining
  state.idle = 0;
  if (state.reveal && paused && HUNT.revealSeconds - state.respawn >= HUNT.skipAfter) {
    state.respawn = Math.min(state.respawn, HUNT.flySeconds);
  }
  if (state.respawn > 0) return [];
  state.tapped = true;
  const { taste } = state;
  const rushing = taste.rush > 0;
  const rushed = !weak && rushing && taste.budget >= 1;
  if (rushed) taste.budget -= 1;
  const patch = weak ? null : blind ? taste.moss[0] : taste.moss.find(({ id }) => id === moss);
  if (!weak && !rushing && !patch && has(state, 'glass')) state.combo = 0;
  const events = strike(state, weak || rushed ? 'weak' : 'normal', { point: weak ? point : null, hole, rushed, moss: patch?.id });
  if (patch) events.push(...scrape(state, patch));
  if (has(state, 'storm')) {
    state.taps += 1;
    // If the tap broke the gem, the lightning waits for the next one.
    if (state.taps >= RELIC_RULES.stormTaps && state.respawn <= 0) {
      state.taps = 0;
      events.push(...strike(state, 'lightning'));
    }
  }
  return events;
}

/** What the gem makes of everything the player does to it. */
function tapScale(state) {
  const trait = rules(state), { tide, moss } = state.taste;
  return (trait.tap ?? 1) * tideAt(trait, tide) * (1 - (trait.soften ?? 0) * moss.length);
}

/**
 * One hit by the player. Lightning counts as hitting the weak point. `point` is
 * the real weak point under the finger, if any.
 */
function strike(state, kind, { point = null, hole = false, rushed = false, moss = null } = {}) {
  const trait = rules(state), { taste } = state;
  const weak = kind !== 'normal';
  if (weak) addCombo(state, 1);
  const stats = derive(state);
  // A flower with a petal in a hole counts as inside it from then on.
  const inside = trait.hole > 1 && (hole || (point !== null && taste.inHole));
  let aim = inside ? trait.hole : 1;
  let held = false;
  let step = null; // how far this hit takes the player towards something
  let petals = 0; // how many are done, if this hit finished one
  if (point !== null && trait.stick) {
    const hits = taste.stick[point] ?? 0;
    step = { kind: 'stick', count: hits + 1 };
    aim *= trait.stick[hits];
    taste.stick[point] = (hits + 1) % trait.stick.length;
    held = taste.stick[point] > 0;
  }
  if (point !== null && taste.rush > 0) aim *= trait.trueHit ?? 1;
  if (point !== null && trait.petals) {
    taste.inHole ||= inside;
    if (!held) { // a sticky petal takes several hits
      taste.petals[point] = true;
      petals = taste.petals.filter(Boolean).length;
      step ??= { kind: 'petal', count: petals };
    }
  }
  const winding = weak && trait.winds && taste.rush <= 0;
  if (winding) step ??= { kind: 'wind', count: taste.wind + 1 };
  const scale = tapScale(state);
  const damage = stats.tapDamage * stats.comboBonus * (weak ? stats.crit : 1) * aim * scale;
  const { shards, events } = dealDamage(state, damage, stats);
  const type = kind === 'lightning' ? 'lightning' : 'tap';
  const result = [{ type, weak, damage, scale, shards, combo: state.combo, point, held, rushed, hole: inside, moss, step }, ...events];
  if (!weak) return result;
  if (winding) result.push(...wind(taste, trait));
  if (trait.echo) result.push(...extra(state, 'echo', damage * trait.echo));
  if (petals > 0) result.push(...bloom(state, point, petals >= trait.petals));
  return result;
}

/**
 * A petal is done. The last one sets off the flower's burst. Sticky petals take
 * several hits, so each gives its share at once, or quick gems would never see one.
 */
function bloom(state, petal, done) {
  const { petals, petalBurst, stick, hole } = rules(state), { taste } = state;
  const strength = petalBurst * (taste.inHole ? hole : 1);
  if (done) Object.assign(taste, { petals: [], inHole: false });
  if (stick) return extra(state, 'burst', (weakHit(state) * strength * stick.length) / petals, { from: 'petal', id: petal, done });
  return done ? extra(state, 'burst', weakHit(state) * strength, { from: 'petals', id: null }) : [];
}

function wind(taste, { winds, rush }) {
  taste.wind += 1;
  if (taste.wind < winds) return [];
  Object.assign(taste, { wind: 0, rush, budget: RUSH_BUDGET });
  return [{ type: 'wound', seconds: rush }];
}
const RUSH_BUDGET = 2; // most taps that can be saved up

/** Damage that follows from a hit but is not one. A gem that is already broken takes none. */
function extra(state, type, damage, details = {}) {
  if (state.respawn > 0) return [];
  const { shards, events } = dealDamage(state, damage, derive(state));
  return [{ type, damage, scale: tapScale(state), shards, ...details }, ...events];
}

/** The damage of one hit on a weak point now. */
function weakHit(state) {
  const { tapDamage, comboBonus, crit } = derive(state);
  return tapDamage * comboBonus * crit * tapScale(state);
}


/** A tap on moss wears it away. */
function scrape(state, patch) {
  patch.hits += 1;
  if (patch.hits < rules(state).clear) return [];
  state.taste.moss = state.taste.moss.filter((other) => other !== patch);
  return extra(state, 'burst', weakHit(state) * rules(state).mossBurst, { from: 'moss', id: patch.id });
}

/** A weak point faded before it was hit. */
export function lapse(state, point) {
  const { taste } = state;
  if (rules(state).petals) Object.assign(taste, NO_HITS());
  else if (point in taste.stick) taste.stick[point] = 0;
}

const NO_HITS = () => ({ stick: [0, 0, 0, 0, 0], petals: [], inHole: false });

const STEP = 0.1;

/** Advance time by a small step (a frame, not hours: see collectOffline). */
export const tick = (state, dt, random = Math.random) => [...wear(state, dt), ...mine(state, dt, random)];

/** A coating wears while its gem is being mined, unless the gem is the one it came from. */
function wear(state, dt) {
  const mining = state.sinceDamage < COAT.pause;
  state.sinceDamage += dt;
  if (!state.coat || !mining || state.coat.gem === state.gem) return [];
  state.coat.seconds -= dt;
  if (state.coat.seconds > 0) return [];
  const { gem } = state.coat;
  setCoat(state, null);
  return [{ type: 'dry', gem }];
}

function mine(state, dt, random) {
  runHunt(state, dt);
  const { cycle } = rules(state);
  const water = state.taste.tide;
  if (cycle) state.taste.tide = (water + dt) % cycle;
  const beside = dronesAt(state, state.gem);
  if (!beside) state.gems[state.drones].shard += awayRate(state, state.drones) * dt;
  if (state.combo > 0 && !state.reveal) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 0;
  }
  if (state.respawn > 0) {
    state.respawn -= dt;
    if (state.respawn > 0) return [];
    arrive(state, random);
    return [{ type: 'spawn' }];
  }
  if (state.fuse > 0) state.fuse = Math.max(0, state.fuse - dt);
  const grown = runTaste(state, dt);
  if (water < cycle / 2 && water + dt >= cycle / 2) grown.push({ type: 'tide' }); // high water
  if (state.respawn > 0) return grown; // rust broke it
  const { droneDamage, droneRate } = derive(state);
  if (!beside || !droneDamage || (has(state, 'echo') && state.combo === 0)) return grown;
  state.droneTimer += dt * droneRate;
  if (state.droneTimer < 1) return grown;
  const volleys = Math.floor(state.droneTimer);
  state.droneTimer -= volleys;
  if (has(state, 'hive')) addCombo(state, volleys);
  const stats = derive(state);
  const scale = rules(state).drone ?? 1;
  const damage = stats.droneDamage * volleys * scale;
  const { shards, events } = dealDamage(state, damage, stats);
  return [...grown, { type: 'drone', damage, scale, shards }, ...events];
}

const RUST_STEP = 0.5; // rust deals its damage in lumps this many seconds apart

/** What the gem's taste does by itself. */
function runTaste(state, dt) {
  const trait = rules(state), { taste } = state;
  const events = [];
  if (taste.rush > 0) {
    taste.rush = Math.max(0, taste.rush - dt);
    taste.budget = Math.min(RUSH_BUDGET, taste.budget + trait.rate * dt);
  }
  if (trait.every) {
    taste.mossTimer += dt;
    while (taste.moss.length < trait.most && taste.mossTimer >= trait.every) {
      taste.mossTimer -= trait.every;
      taste.moss.push({ id: ++taste.mossId, hits: 0 });
      events.push({ type: 'moss', id: taste.mossId });
    }
    if (taste.moss.length >= trait.most) taste.mossTimer = 0;
  }
  if (trait.rust) {
    taste.rustTimer = state.combo > 0 ? taste.rustTimer + dt : 0;
    const lumps = Math.floor(taste.rustTimer / RUST_STEP);
    if (lumps > 0) {
      taste.rustTimer -= lumps * RUST_STEP;
      const full = state.combo / derive(state).comboMax;
      events.push(...extra(state, 'rust', lumps * RUST_STEP * trait.rust * full * weakHit(state)));
    }
  }
  return events;
}

/**
 * Catch up in small steps, so a gap cannot skip a respawn. A reveal takes one
 * step a call and drops the rest, so a hidden tab cannot use it up unseen.
 */
export function advance(state, seconds, onEvents, random = Math.random) {
  for (let left = seconds; left > 0; left -= STEP) {
    onEvents(tick(state, Math.min(left, STEP), random));
    if (state.reveal) return;
  }
}

/** Change the coating, and drop what the player had built up under rules that have gone. */
function setCoat(state, next) {
  const { seconds: timed, petals } = rules(state);
  state.coat = next;
  const trait = rules(state), { taste } = state;
  if (!trait.every) Object.assign(taste, { moss: [], mossTimer: 0 });
  if (trait.petals !== petals) Object.assign(taste, NO_HITS()); // sticky hits belonged to petals, or will
  if (!trait.stick) taste.stick = NO_HITS().stick;
  if (!trait.hole) taste.inHole = false; // or the flower would pay a bonus that no longer exists
  if (!trait.winds) Object.assign(taste, { wind: 0, rush: 0, budget: 0 });
  if (!trait.rust) taste.rustTimer = 0;
  if (!trait.cycle) taste.tide = 0;
  if (!trait.seconds) state.fuse = null;
  else if (!timed && state.hp < maxHp(state)) state.fuse = 0; // too late for a bonus on this one
}

/** Whether a gem's coating is for sale. */
export const coatOpen = (state, gem) => isOpen(state, gem) && coatStrengthAt(state.gems[gem].best) > 0;

/** Ingots for one coat: what the player earns from the gem it is from in about a minute. */
export function coatPrice(state, gem) {
  const plain = { ...state, equipped: [], coat: null, drones: null };
  const { richness, bonusRate } = derive(plain);
  const bonus = 1 + (FRACTURES.length * FRACTURE_BONUS + BREAK_BONUS) * bonusRate;
  const shards = strength(plain, gem) * richness * levelPay(state.gems[gem].best) * bonus * 60 * COAT.minutes;
  return Math.max(1, Number((shards / INGOT_COST).toPrecision(2)));
}

/** Whether one more coat fits in what is left of this one. */
export const coatFits = (state, gem) => state.coat?.gem !== gem || state.coat.seconds + COAT.seconds <= COAT.most;

export const canCoat = (state, gem) => coatOpen(state, gem) && coatFits(state, gem) && state.gems[gem].ingot >= coatPrice(state, gem);

/** Buy a coat. The same coating lasts longer; another one takes its place. */
export function coat(state, gem) {
  if (!canCoat(state, gem)) return false;
  state.gems[gem].ingot -= coatPrice(state, gem);
  if (state.coat?.gem === gem) state.coat.seconds += COAT.seconds;
  else setCoat(state, { gem, seconds: COAT.seconds });
  return true;
}

const isMissing = (state, gem) => !state.finds[gem] && !state.hiding[gem];

/** The clock runs while an active player mines a gem whose find is missing. */
function runHunt(state, dt) {
  if (state.idle < HUNT.idleSeconds && isMissing(state, state.gem)) {
    state.sinceRoll += dt;
    state.sinceFind += dt;
  }
  state.idle += dt;
}

/** A gem appears, and may be hiding a find. */
function arrive(state, random) {
  const { gem } = state;
  if (isMissing(state, gem)) {
    const first = !state.finds.some(Boolean) && !state.hiding.some(Boolean);
    const { average, limit } = first ? HUNT.first : HUNT.later;
    const chance = state.sinceFind >= limit ? 1 : 1 - Math.exp(-state.sinceRoll / average);
    state.sinceRoll = 0;
    if (random() < chance) {
      state.hiding[gem] = true;
      state.sinceFind = 0;
    }
  }
  resetGem(state);
}

/** Without this, a gem the player has outgrown would break before its cracks showed. */
function heldHp(state) {
  if (!state.hiding[state.gem]) return null;
  const hp = Math.round(strength(state) * HUNT.holdSeconds);
  return hp > levelHp(state.gem, state.gems[state.gem].level) ? hp : null;
}

function resetGem(state) {
  state.held = heldHp(state);
  state.hp = maxHp(state);
  state.fracture = 0;
  state.respawn = 0;
  state.reveal = false;
  state.fuse = null;
  state.tapped = false;
  Object.assign(state.taste, NO_HITS(), { moss: [], mossTimer: 0 });
}

const isOpen = (state, gem) => Number.isInteger(gem) && gem >= 0 && gem < state.open;

export function goToGem(state, gem, random = Math.random) {
  if (!isOpen(state, gem) || gem === state.gem) return false;
  state.gem = gem;
  Object.assign(state.taste, { wind: 0, rush: 0, budget: 0 });
  arrive(state, random);
  return true;
}

/** Mine another level of the current gem. */
export function goToLevel(state, level, random = Math.random) {
  const mined = state.gems[state.gem];
  if (!Number.isInteger(level) || level < 1 || level > topLevel(state, state.gem) || level === mined.level) return false;
  mined.level = level;
  arrive(state, random);
  return true;
}

/** Whether the drones fight at this gem when the player is mining it. */
export const dronesAt = (state, gem) => state.drones === null || state.drones === gem;

/** Send every drone to an open gem, or call them back with null. */
export function sendDrones(state, gem) {
  if (gem !== null && !isOpen(state, gem)) return false;
  state.drones = gem;
  state.droneTimer = 0;
  return true;
}

/**
 * Shards a second from drones the player is not with. They dig at the best
 * level broken, without damaging the gem. Relics, combo and traits are about
 * how you play, so they do not count.
 */
export function awayRate(state, gem) {
  const { dps, awayShare, richness } = derive({ ...state, equipped: [], combo: 0 });
  return dps * awayShare * richness * levelPay(Math.max(1, state.gems[gem].best));
}

/**
 * Where to hunt a gem: the toughest level the player breaks within a minute, or
 * else the easiest. Null if the gem is locked.
 */
export function huntLevel(state, gem) {
  if (!isOpen(state, gem)) return null;
  let best = 1;
  for (let level = 2; level <= topLevel(state, gem); level++) {
    if (levelHp(gem, level) <= strength(state, gem) * 60) best = level;
  }
  return best;
}

/** The price of the next level, in shards or ingots of the upgrade's gem. */
export function upgradeCost(upgrade, level) {
  const amount = upgrade.base * HEALTH.gemGrowth ** upgrade.gem * upgrade.growth ** level;
  return (level + 1) % INGOT_LEVEL.every === 0
    ? { currency: 'ingot', amount: Math.ceil(amount * INGOT_LEVEL.price / INGOT_COST) }
    : { currency: 'shard', amount: Math.ceil(amount) };
}

export function buy(state, id) {
  const upgrade = UPGRADES.find((u) => u.id === id);
  if (!upgrade || !isOpen(state, upgrade.gem)) return false;
  const { currency, amount } = upgradeCost(upgrade, state.upgrades[id]);
  const held = state.gems[upgrade.gem];
  if (held[currency] < amount) return false;
  held[currency] -= amount;
  state.upgrades[id] += 1;
  return true;
}

/** The fewest ingots of a gem that will buy something: an ingot level, a relic or a coat. */
export function nextIngotPrice(state, gem) {
  const upgrade = UPGRADES.find((u) => u.gem === gem);
  const { every } = INGOT_LEVEL;
  const level = Math.floor(state.upgrades[upgrade.id] / every) * every + every - 1;
  const relic = RELICS.find((r) => r.gems.includes(gem));
  const forRelic = state.relics[relic.id] ? Infinity : relic.price[relic.gems.indexOf(gem)];
  return Math.min(upgradeCost(upgrade, level).amount, forRelic, coatOpen(state, gem) ? coatPrice(state, gem) : Infinity);
}

export const maxRefine = (state, gem) => Math.floor(state.gems[gem].shard / INGOT_COST);

/** Refine a gem's shards into ingots of the same gem. */
export function refine(state, gem, count) {
  if (!isOpen(state, gem) || !Number.isInteger(count) || count < 1 || count > maxRefine(state, gem)) return false;
  state.gems[gem].shard -= count * INGOT_COST;
  state.gems[gem].ingot += count;
  return true;
}

/** Whether a relic can be seen yet: both of its gems are open. */
export const relicOpen = (state, relic) => relic.gems.every((gem) => isOpen(state, gem));

export function canCraft(state, relic) {
  return !state.relics[relic.id] && relicOpen(state, relic)
    && relic.gems.every((gem, i) => state.gems[gem].ingot >= relic.price[i]);
}

/** Make a relic, and equip it if a slot is free. */
export function craft(state, id) {
  const relic = RELICS.find((r) => r.id === id);
  if (!relic || !canCraft(state, relic)) return false;
  relic.gems.forEach((gem, i) => { state.gems[gem].ingot -= relic.price[i]; });
  state.relics[id] = true;
  toggleRelic(state, id);
  return true;
}

/** Equip a relic, or take it off. Swapping is free. */
export function toggleRelic(state, id) {
  if (has(state, id)) {
    state.equipped = state.equipped.filter((other) => other !== id);
    return true;
  }
  if (state.relics[id] !== true || state.equipped.length >= RELIC_SLOTS) return false;
  state.equipped = [...state.equipped, id];
  return true;
}

/** Pay for time with the game closed, at the gem where the drones were. */
export function collectOffline(state, seconds) {
  if (!(seconds >= OFFLINE.minSeconds)) return null;
  const { offlineSeconds } = derive(state);
  const gem = state.drones ?? state.gem;
  const counted = Math.min(seconds, offlineSeconds);
  const shards = Math.floor(awayRate(state, gem) * counted);
  if (shards <= 0) return null;
  state.gems[gem].shard += shards;
  return { gem, shards, seconds: counted, capped: seconds > counted };
}

export function serialize(state, now) {
  return JSON.stringify({ ...state, lastSeen: now });
}

/** Clear the "new" mark on every find. Returns whether there was one. */
export function markSeen(state) {
  const fresh = state.finds.filter((find) => find && !find.seen);
  for (const find of fresh) find.seen = true;
  return fresh.length > 0;
}

/** The saved coating, unless it is broken or its gem has not earned one. */
function readCoat(state, raw, amount) {
  const seconds = Math.min(COAT.most, amount(raw?.seconds));
  return seconds > 0 && coatOpen(state, raw.gem) ? { gem: raw.gem, seconds } : null;
}

function readFind(raw, amount) {
  if (!Number.isInteger(raw?.level) || raw.level < 1) return null;
  return { level: raw.level, broken: Math.floor(amount(raw.broken)), date: amount(raw.date, null), seen: raw.seen === true };
}

/**
 * A new game for a player whose save is from before gems had levels. Only the
 * sound setting carries over. Null if `text` is not such a save.
 */
export function freshFromOld(text, now) {
  let raw;
  try { raw = JSON.parse(text); } catch { return null; }
  return raw?.version === 1 ? { ...newState(now), muted: raw.muted === true } : null;
}

/**
 * Rebuild a valid state from a save. Returns null if it is unusable. Ingots
 * were called crystals in older saves.
 */
export function deserialize(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { return null; }
  if (!raw || raw.version !== SAVE_VERSION) return null;

  const amount = (value, fallback = 0) => (Number.isFinite(value) && value >= 0 ? value : fallback);
  const whole = (value, most) => Math.min(most, Math.floor(amount(value)));
  const state = newState(amount(raw.lastSeen));
  state.open = Math.max(1, whole(raw.open, GEMS.length));
  state.gem = whole(raw.gem, state.open - 1);
  state.drones = isOpen(state, raw.drones) ? raw.drones : null;
  state.gems = state.gems.map((_, i) => {
    const held = raw.gems?.[i];
    const best = whole(held?.best, Infinity);
    return { level: Math.max(1, whole(held?.level, best + 1)), best, shard: amount(held?.shard), ingot: whole(held?.ingot ?? held?.crystal, Infinity) };
  });
  state.coat = readCoat(state, raw.coat, amount);
  for (const { id } of UPGRADES) state.upgrades[id] = whole(raw.upgrades?.[id], Infinity);
  state.finds = state.finds.map((_, i) => readFind(raw.finds?.[i], amount));
  state.hiding = state.hiding.map((_, i) => raw.hiding?.[i] === true && !state.finds[i]);
  state.sinceRoll = amount(raw.sinceRoll);
  state.sinceFind = amount(raw.sinceFind);
  for (const { id } of RELICS) state.relics[id] = raw.relics?.[id] === true;
  if (Array.isArray(raw.equipped)) {
    state.equipped = RELICS.map((r) => r.id).filter((id) => state.relics[id] && raw.equipped.includes(id)).slice(0, RELIC_SLOTS);
  }
  state.broken = Math.floor(amount(raw.broken));
  state.muted = raw.muted === true;
  state.toldMastery = raw.toldMastery === true;

  resetGem(state);
  if (state.hiding[state.gem]) return state; // starts again at full health
  const fullHp = maxHp(state);
  state.hp = Math.min(amount(raw.hp), fullHp) || fullHp;
  if (state.hp < fullHp) state.fuse = 0; // or reloading would restart a Volatile timer
  state.fracture = FRACTURES.filter((f) => state.hp <= fullHp * f).length;
  return state;
}
