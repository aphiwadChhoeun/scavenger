// Game rules only: no DOM, no canvas, no clock. Actions change `state` and
// return events describing what happened, which the scene and UI react to.
import {
  STAGE, FRACTURES, FRACTURE_BONUS, BREAK_BONUS, RESPAWN_SECONDS, COMBO, BASE_CRIT,
  OFFLINE, CURRENCIES, RECIPES, UPGRADES, GEMS,
} from './config.js';

const SAVE_VERSION = 1;

export const stageHp = (stage) => Math.round(STAGE.baseHp * STAGE.hpGrowth ** (stage - 1));
export const stageYield = (stage) => STAGE.yieldGrowth ** (stage - 1);

export function gemInfo(stage) {
  const gem = GEMS[(stage - 1) % GEMS.length];
  const lap = Math.floor((stage - 1) / GEMS.length);
  return { ...gem, name: lap ? `${gem.name} +${lap}` : gem.name };
}

export function newState(now = 0) {
  return {
    version: SAVE_VERSION,
    stage: 1,
    unlocked: 1,
    hp: stageHp(1),
    fracture: 0,
    respawn: 0,
    combo: 0,
    comboTimer: 0,
    droneTimer: 0,
    wallet: Object.fromEntries(Object.keys(CURRENCIES).map((id) => [id, 0])),
    upgrades: Object.fromEntries(UPGRADES.map((u) => [u.id, 0])),
    broken: 0,
    muted: false,
    lastSeen: now,
  };
}

/** Everything computed from upgrade levels. */
export function derive(state) {
  const u = state.upgrades;
  const all = 1.5 ** u.resonance;
  const droneDamage = 3 * 2 ** Math.floor(u.drone / 10) * u.drone * all;
  const droneRate = 1.15 ** u.overclock;
  return {
    tapDamage: (1 + u.chisel) * 2 ** Math.floor(u.chisel / 10) * all,
    crit: BASE_CRIT + u.lens,
    comboMax: COMBO.baseMax + 5 * u.rhythm,
    comboWindow: COMBO.baseWindow + 0.05 * u.rhythm,
    comboBonus: 1 + COMBO.perStack * state.combo,
    droneDamage, // one volley from every drone
    droneRate, // volleys per second
    dps: droneDamage * droneRate,
    shardRate: stageYield(state.stage) * (1 + 0.25 * u.veins),
    offlineSeconds: (OFFLINE.baseHours + 2 * u.nightshift) * 3600,
  };
}

function dealDamage(state, damage, stats) {
  const maxHp = stageHp(state.stage);
  const dealt = Math.min(damage, state.hp);
  state.hp -= dealt;
  let shards = dealt * stats.shardRate;
  const events = [];

  while (state.fracture < FRACTURES.length && state.hp <= maxHp * FRACTURES[state.fracture]) {
    state.fracture += 1;
    const bonus = maxHp * FRACTURE_BONUS * stats.shardRate;
    shards += bonus;
    if (state.hp > 0) events.push({ type: 'fracture', level: state.fracture, shards: bonus });
  }
  if (state.hp <= 0) {
    const bonus = maxHp * BREAK_BONUS * stats.shardRate;
    shards += bonus;
    state.broken += 1;
    state.respawn = RESPAWN_SECONDS;
    const unlockedNext = state.stage === state.unlocked;
    if (unlockedNext) state.unlocked += 1;
    events.push({ type: 'break', shards: bonus, unlockedNext });
  }
  state.wallet.shard += shards;
  return { shards, events };
}

export function tap(state, { weak = false } = {}) {
  if (state.respawn > 0) return [];
  if (weak) {
    const { comboMax, comboWindow } = derive(state);
    state.combo = Math.min(state.combo + 1, comboMax);
    state.comboTimer = comboWindow;
  }
  const stats = derive(state);
  const damage = stats.tapDamage * stats.comboBonus * (weak ? stats.crit : 1);
  const { shards, events } = dealDamage(state, damage, stats);
  return [{ type: 'tap', weak, damage, shards, combo: state.combo }, ...events];
}

/** Advance time by a small step (a frame, not hours: see collectOffline). */
export function tick(state, dt) {
  if (state.combo > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 0;
  }
  if (state.respawn > 0) {
    state.respawn -= dt;
    if (state.respawn > 0) return [];
    resetGem(state);
    return [{ type: 'spawn' }];
  }
  const stats = derive(state);
  if (!stats.droneDamage) return [];
  state.droneTimer += dt * stats.droneRate;
  if (state.droneTimer < 1) return [];
  const volleys = Math.floor(state.droneTimer);
  state.droneTimer -= volleys;
  const damage = stats.droneDamage * volleys;
  const { shards, events } = dealDamage(state, damage, stats);
  return [{ type: 'drone', damage, shards }, ...events];
}

function resetGem(state) {
  state.hp = stageHp(state.stage);
  state.fracture = 0;
  state.respawn = 0;
}

export function goToStage(state, stage) {
  if (!Number.isInteger(stage) || stage < 1 || stage > state.unlocked || stage === state.stage) return false;
  state.stage = stage;
  resetGem(state);
  return true;
}

export const upgradeCost = (upgrade, level) => Math.ceil(upgrade.base * upgrade.growth ** level);

export function buy(state, id) {
  const upgrade = UPGRADES.find((u) => u.id === id);
  const level = state.upgrades[id];
  if (!upgrade || level >= upgrade.max) return false;
  const cost = upgradeCost(upgrade, level);
  if (state.wallet[upgrade.currency] < cost) return false;
  state.wallet[upgrade.currency] -= cost;
  state.upgrades[id] += 1;
  return true;
}

export const maxConvert = (state, recipe) => Math.floor(state.wallet[recipe.from] / recipe.cost);

export function convert(state, recipeId, count) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe || !Number.isInteger(count) || count < 1 || count > maxConvert(state, recipe)) return false;
  state.wallet[recipe.from] -= count * recipe.cost;
  state.wallet[recipe.to] += count;
  return true;
}

/** Pay for time away. Drones earn shards but do not break the gem. */
export function collectOffline(state, seconds) {
  if (!(seconds >= OFFLINE.minSeconds)) return null;
  const stats = derive(state);
  const counted = Math.min(seconds, stats.offlineSeconds);
  const shards = Math.floor(stats.dps * counted * OFFLINE.efficiency * stats.shardRate);
  if (shards <= 0) return null;
  state.wallet.shard += shards;
  return { shards, seconds: counted, capped: seconds > counted };
}

export function serialize(state, now) {
  return JSON.stringify({ ...state, lastSeen: now });
}

/** Rebuild a valid state from a save. Returns null if it is unusable. */
export function deserialize(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { return null; }
  if (!raw || raw.version !== SAVE_VERSION) return null;

  const amount = (value, fallback = 0) => (Number.isFinite(value) && value >= 0 ? value : fallback);
  const state = newState(amount(raw.lastSeen));
  for (const id of Object.keys(state.wallet)) state.wallet[id] = amount(raw.wallet?.[id]);
  for (const { id, max } of UPGRADES) state.upgrades[id] = Math.min(Math.floor(amount(raw.upgrades?.[id])), max);
  state.unlocked = Math.max(1, Math.floor(amount(raw.unlocked, 1)));
  state.stage = Math.min(state.unlocked, Math.max(1, Math.floor(amount(raw.stage, 1))));
  state.broken = Math.floor(amount(raw.broken));
  state.muted = raw.muted === true;

  const maxHp = stageHp(state.stage);
  state.hp = Math.min(amount(raw.hp), maxHp) || maxHp;
  state.fracture = FRACTURES.filter((f) => state.hp <= maxHp * f).length;
  return state;
}
