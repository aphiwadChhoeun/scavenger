// All balance numbers live here. Run `npm run simulate` after changing them.

export const STAGE = {
  baseHp: 300,
  hpGrowth: 4,
  yieldGrowth: 1.2, // shards per point of damage, compounding per stage
};

export const FRACTURES = [0.75, 0.5, 0.25]; // health fractions that trigger a burst
export const FRACTURE_BONUS = 0.05; // share of max health paid as bonus shards
export const BREAK_BONUS = 0.25;
export const RESPAWN_SECONDS = 1.1;

export const COMBO = { perStack: 0.02, baseMax: 25, baseWindow: 2.5 };
export const BASE_CRIT = 4;

export const OFFLINE = { efficiency: 0.5, baseHours: 2, minSeconds: 60 };

export const CURRENCIES = {
  shard: { name: 'Shards', color: '#9fd8cf' },
  crystal: { name: 'Crystals', color: '#f0a94b' },
  prism: { name: 'Prisms', color: '#f27fa5' },
};

export const RECIPES = [
  { id: 'crystal', from: 'shard', to: 'crystal', cost: 100 },
  { id: 'prism', from: 'crystal', to: 'prism', cost: 50 },
];

// Each currency buys a different kind of power, so converting is a choice.
// Income scales with damage, so costs must outgrow power: for each damage
// upgrade take ln(power gain) / ln(cost gain); the sum must stay below 1 or
// the economy runs away to infinity.
export const UPGRADES = [
  { id: 'chisel', name: 'Chisel', currency: 'shard', base: 15, growth: 1.3, max: Infinity,
    text: '+1 tap damage. Doubles every 10 levels.' },
  { id: 'rhythm', name: 'Rhythm', currency: 'shard', base: 150, growth: 1.6, max: 25,
    text: '+5 maximum combo, and combos last a little longer.' },
  { id: 'drone', name: 'Drone', currency: 'crystal', base: 3, growth: 1.33, max: Infinity,
    text: 'Adds or upgrades a drone that mines for you. Drone damage doubles every 10 levels.' },
  { id: 'lens', name: 'Fault lens', currency: 'crystal', base: 6, growth: 1.55, max: 30,
    text: '+1x damage when you hit a weak point.' },
  { id: 'overclock', name: 'Overclock', currency: 'crystal', base: 20, growth: 1.8, max: 15,
    text: 'Drones fire 15% faster.' },
  { id: 'resonance', name: 'Resonance', currency: 'prism', base: 3, growth: 6, max: Infinity,
    text: 'All damage x1.5.' },
  { id: 'veins', name: 'Rich veins', currency: 'prism', base: 3, growth: 5, max: Infinity,
    text: '+25% shards from everything.' },
  { id: 'nightshift', name: 'Night shift', currency: 'prism', base: 2, growth: 2, max: 10,
    text: 'Drones keep working 2 more hours while you are away.' },
];

// A trait lasts for the whole gem. `tap` and `drone` multiply damage from each;
// `seconds` and `breakBonus` reward a quick break. Pay while away ignores them.
export const TRAITS = {
  frozen: { name: 'Frozen', tap: 0.35, drone: 2, text: 'Taps deal about a third. Drones deal double.' },
  mirrored: { name: 'Mirrored', drone: 0.25, text: 'Drones deal a quarter.' },
  volatile: { name: 'Volatile', seconds: 15, breakBonus: 3, text: 'Tap it and break it within 15 s for triple break bonus.' },
};

export const GEMS = [
  { name: 'Verdigris Geode', hue: 168 },
  { name: 'Amber Heart', hue: 36 },
  { name: 'Drowned Sapphire', hue: 208 },
  { name: 'Rust Garnet', hue: 8 },
  { name: 'Moss Peridot', hue: 88 },
  { name: 'Rose Relic', hue: 338 },
  { name: 'Glacier Core', hue: 190, trait: 'frozen' },
  { name: 'Brass Idol', hue: 48, trait: 'mirrored' },
  { name: 'Violet Engine', hue: 268 },
  { name: 'Ember Crown', hue: 20, trait: 'volatile' },
];

// Each gem drops its own essence. The guarantee counts breaks of that gem only.
export const DROPS = { chance: 0.1, guarantee: 10 };

// Rare finds, one per gem. The chance grows with time spent mining rather than
// with breaks, so no stage is a faster hunt than another. Times are in seconds.
export const HUNT = {
  first: { average: 300, limit: 600 }, // the first find ever
  later: { average: 900, limit: 1800 },
  idleSeconds: 60, // the clock stops this long after the last tap
  holdSeconds: 18, // a hiding gem has at least this much health, at the player's strength
  tapsPerSecond: 4, weakShare: 0.3, // the player `strength` assumes
  revealSeconds: 5, flySeconds: 0.7,
  skipAfter: 1.5, skipPause: 0.75, // a tap skips the reveal after this long, and a pause in tapping
};

export const RELIC_SLOTS = 3;

// Relics change a rule. `gems` are positions in GEMS; each relic takes
// `essence` of both, plus `price`: about 2-8 minutes of income when its gems are
// first reached. Hues stay clear of amber, which means weak points. The numbers in `RELIC_RULES` are used by game.js.
export const RELIC_RULES = {
  twinCrit: 0.6, stormTaps: 10, hiveTap: 0.5, glassCrit: 3, echoDrones: 3,
};
export const RELICS = [
  { id: 'twin', name: 'Twin Fault', hue: 160, gems: [0, 4], essence: 8,
    price: { shard: 1e6, crystal: 20e3, prism: 400 },
    text: 'Two weak points at once, each dealing 40% less.' },
  { id: 'storm', name: 'Storm Chisel', hue: 268, gems: [2, 3], essence: 8,
    price: { shard: 1e6, crystal: 2500, prism: 50 },
    text: 'Every 10th tap also sends lightning to the weak point.' },
  { id: 'hive', name: 'Hive Core', hue: 95, gems: [1, 7], essence: 8,
    price: { shard: 100e6, crystal: 5e6, prism: 40e3 },
    text: 'Drones build combo and gain its bonus. Taps deal half damage.' },
  { id: 'glass', name: 'Glass Hammer', hue: 338, gems: [5, 6], essence: 8,
    price: { shard: 50e6, crystal: 500e3, prism: 20e3 },
    text: 'Weak points deal triple damage. A normal tap ends the combo.' },
  { id: 'echo', name: 'Echo Engine', hue: 195, gems: [8, 9], essence: 8,
    price: { shard: 10e9, crystal: 100e6, prism: 4e6 },
    text: 'Drones deal triple damage, but only fire during a combo.' },
];
