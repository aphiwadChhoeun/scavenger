// Plays the game with a simple player who weighs up which gem to mine, and
// reports when gems open and where the time goes.
import { pathToFileURL } from 'node:url';
import * as g from '../src/game.js';
import { BREAK_BONUS, CRYSTAL_COST, CRYSTAL_LEVEL, FRACTURES, FRACTURE_BONUS, GEMS, OPEN_LEVEL, UPGRADES } from '../src/config.js';
import { seededRandom } from '../src/gems.js';
import { expectedGain } from '../src/tastes.js';

const STEP = 0.25;
const PLAYER = { tapsPerSecond: 4, weakShare: 0.3 };
const SHOP_SECONDS = 3, CHOOSE_SECONDS = 10;
const PUSH_SECONDS = 90; // finish the newest gem's level if it is this close
const NIGHT_SHIFT_SECONDS = 120; // it does nothing in play, so buy it when it is this cheap
const RUNAWAY = 1e60;
const BONUS = FRACTURES.length * FRACTURE_BONUS + BREAK_BONUS;

/** Damage a second from taps and from drones, holding half of the maximum combo. A gem's taste counts if one is given. */
function power(s, player, gem = null) {
  const stats = g.derive({ ...s, combo: Math.round(g.derive(s).comboMax / 2) });
  const taps = player.tapsPerSecond * stats.tapDamage * stats.comboBonus * (1 - player.weakShare + player.weakShare * stats.crit);
  if (gem === null) return { taps, drones: stats.dps, stats };
  const taste = g.gemTrait(s, gem);
  const gain = expectedGain(taste, { taps: player.tapsPerSecond, weakShare: player.weakShare, crit: stats.crit, comboShare: 0.5 });
  return { taps: taps * gain, drones: stats.dps * (taste.drone ?? 1), stats };
}

/** One tap by a player who clears moss with spare taps, hits petals in order and aims inside holes. */
function playTap(s, weak, random) {
  const taste = g.gemTrait(s);
  if (!weak) return g.tap(s, { moss: s.taste.moss[0]?.id ?? null });
  const next = [0, 1, 2, 3, 4].find((petal) => !s.taste.petals[petal]);
  return g.tap(s, { weak, point: taste.petals ? next : 0, hole: s.fracture > 0 && random() < (taste.near ?? 0) });
}

/** Play the taps due by `seconds`. Returns how many have been made and what happened. */
function playTaps(s, player, made, seconds, random) {
  const events = [];
  for (; made < seconds * player.tapsPerSecond; made++) {
    const weak = Math.floor((made + 1) * player.weakShare) > Math.floor(made * player.weakShare);
    events.push(...playTap(s, weak, random));
  }
  return { made, events };
}

/** How much more damage a player does because of a gem's taste, on one too tough to break. */
export function tasteGain({ gem, best, player, upgrades, seconds = 1200 }) {
  const total = () => {
    const s = g.newState();
    const aim = seededRandom(2);
    Object.assign(s.upgrades, upgrades);
    s.open = GEMS.length;
    s.gem = gem;
    s.gems[gem] = { ...s.gems[gem], best, level: 80 };
    s.hp = g.maxHp(s);
    let damage = 0, made = 0;
    for (let step = 0; step < seconds / STEP; step++) {
      s.fracture = Math.floor((4 * step * STEP) / seconds); // as if it wore down steadily
      const taps = playTaps(s, player, made, (step + 1) * STEP, aim);
      made = taps.made;
      for (const event of [...taps.events, ...g.tick(s, STEP, () => 1)]) damage += event.damage ?? 0;
    }
    return damage;
  };
  const tasted = total();
  const { trait } = GEMS[gem];
  try {
    delete GEMS[gem].trait;
    return tasted / total();
  } finally {
    GEMS[gem].trait = trait;
  }
}

/** How well off the player is, on a log scale, so upgrades can be compared. */
function worth(s, player, away) {
  const { taps, drones, stats } = power(s, player);
  return Math.log(taps + drones * (away ? stats.awayShare : 1)) + Math.log(stats.richness * (1 + BONUS * stats.bonusRate));
}

/** What the next `count` levels of an upgrade cost, in shards still to mine. */
function missingFor(s, upgrade, count) {
  const { shard, crystal } = s.gems[upgrade.gem];
  let shards = -shard, crystals = -crystal;
  for (let i = 0; i < count; i++) {
    const { currency, amount } = g.upgradeCost(upgrade, s.upgrades[upgrade.id] + i);
    if (currency === 'crystal') crystals += amount;
    else shards += amount;
  }
  return Math.max(1, shards + Math.max(0, crystals) * CRYSTAL_COST);
}

/**
 * Each open gem's upgrade: what it is worth for each shard and each second. The
 * player looks at the next level and at the next crystal level, a bigger jump.
 */
function options(s, player, away) {
  const now = worth(s, player, away);
  const { every } = CRYSTAL_LEVEL;
  return UPGRADES.filter(({ gem }) => gem < s.open).map((upgrade) => {
    const { gem, id } = upgrade;
    const level = s.upgrades[id];
    const { taps, drones, stats } = power(s, player, gem);
    const pay = (taps + drones) * stats.richness * g.levelPay(s.gems[gem].level) * (1 + BONUS * stats.bonusRate);
    if (id === 'nightshift') {
      const missing = missingFor(s, upgrade, 1);
      const cheap = missing / pay < NIGHT_SHIFT_SECONDS;
      return { gem, score: cheap ? Infinity : 0, perShard: cheap ? 1 / missing : 0 };
    }
    const plans = [1, every - (level % every)].map((count) => {
      const missing = missingFor(s, upgrade, count);
      const gain = worth({ ...s, upgrades: { ...s.upgrades, [id]: level + count } }, player, away) - now;
      return { gem, score: gain / (missing / pay + 1), perShard: gain / missing };
    });
    return plans[0].score > plans[1].score ? plans[0] : plans[1];
  }).sort((a, b) => b.score - a.score);
}

function choose(s, player, mode) {
  const away = s.drones !== null && s.drones !== s.gem;
  const ranked = options(s, player, away);
  const newest = s.open - 1;
  const { taps, drones, stats } = power(s, player, newest);
  const { level, best } = s.gems[newest];

  const push = best < OPEN_LEVEL && newest < GEMS.length - 1
    && g.levelHp(newest, level) / (taps + drones) < PUSH_SECONDS;
  const target = push ? newest : ranked[0].gem;
  g.goToGem(s, target, () => 1);
  if (g.topLevel(s, target) !== s.gems[target].level) g.goToLevel(s, g.topLevel(s, target), () => 1);

  const other = ranked.find(({ gem }) => gem !== target);
  let send = mode === 'away';
  if (mode === 'smart' && other && !push) {
    const here = ranked.find(({ gem }) => gem === target);
    send = other.perShard * stats.awayShare * g.levelPay(Math.max(1, s.gems[other.gem].best))
      > here.perShard * g.levelPay(s.gems[target].level);
  }
  const goal = send && other ? other.gem : null;
  if (goal !== s.drones) g.sendDrones(s, goal);
}

function shop(s, onBuy) {
  for (let bought = true; bought;) {
    bought = false;
    for (const upgrade of UPGRADES) {
      const { gem, id } = upgrade;
      const { currency, amount } = g.upgradeCost(upgrade, s.upgrades[id]);
      const short = currency === 'crystal' ? amount - s.gems[gem].crystal : 0;
      if (short > 0) g.convert(s, gem, short);
      if (g.buy(s, id)) { bought = true; onBuy(id); }
    }
  }
}

/** `drones` is 'smart', 'with' the player or always 'away'. Times are in minutes. */
export function simulate({ minutes, drones = 'smart', player = PLAYER }) {
  const random = seededRandom(1), aim = seededRandom(2); // the same luck every time, so runs can be compared
  const s = g.newState();
  const opened = [0], time = GEMS.map(() => 0), purchases = [], incomeAtLevel3 = GEMS.map(() => null);
  let taps = 0, away = 0, damage = 0, runaway = false;
  for (let step = 0; step < minutes * 60 / STEP && !runaway; step++) {
    const seconds = step * STEP, minute = seconds / 60;
    if (seconds % CHOOSE_SECONDS === 0) choose(s, player, drones);
    const { gem } = s;
    time[gem] += STEP;
    if (!g.dronesAt(s, gem)) away += STEP;
    const { made, events } = playTaps(s, player, taps, seconds + STEP, aim);
    taps = made;
    events.push(...g.tick(s, STEP, random));
    for (const event of events) {
      if (event.type !== 'break') continue;
      if (event.opened !== null) opened.push(minute);
      if (event.newLevel && s.gems[gem].best === OPEN_LEVEL) {
        const now = power(s, player);
        incomeAtLevel3[gem] = 60 * (now.taps + now.drones) * now.stats.richness * g.levelPay(OPEN_LEVEL) * (1 + BONUS * now.stats.bonusRate);
      }
    }
    if (seconds % SHOP_SECONDS === 0) {
      shop(s, (id) => purchases.push({ minute, id }));
      const now = power(s, player);
      damage = now.taps + now.drones;
      runaway = !(damage < RUNAWAY) || !Number.isFinite(s.hp);
    }
  }
  return {
    opened, share: time.map((seconds) => seconds / (minutes * 60)), purchases, incomeAtLevel3, runaway,
    damage, away: away / (minutes * 60), state: s,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const minutes = Number(process.argv[2] ?? 120), drones = process.argv[3] ?? 'smart';
  const r = simulate({ minutes, drones });
  console.log(`${minutes} minutes, drones ${drones}: away ${Math.round(r.away * 100)}% of the time, ${r.damage.toExponential(1)} damage a second${r.runaway ? '. RUNAWAY' : ''}\n`);
  console.log('gem               opened   time  level  upgrade');
  GEMS.forEach(({ name }, i) => {
    const upgrade = UPGRADES.find(({ gem }) => gem === i);
    console.log(name.padEnd(17), (r.opened[i] === undefined ? '-' : `${r.opened[i].toFixed(1)}m`).padStart(6),
      `${Math.round(r.share[i] * 100)}%`.padStart(6), String(r.state.gems[i].level).padStart(6), ` ${upgrade.name} ${r.state.upgrades[upgrade.id]}`);
  });
}
