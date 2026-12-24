// All balance numbers live here. Run `npm run simulate` after changing them.

// Health is base x gemGrowth^gem x levelGrowth^(level - 1), counting gems from 0.
export const HEALTH = { base: 300, gemGrowth: 7, levelGrowth: 3 };
export const PAY_GROWTH = 1.25; // shards per point of damage, compounding per level
export const OPEN_LEVEL = 3; // breaking this level of the newest gem opens the next
export const CRYSTAL_COST = 100; // shards of a gem that make one of its crystals

export const FRACTURES = [0.75, 0.5, 0.25]; // health fractions that trigger a burst
export const FRACTURE_BONUS = 0.05; // share of max health paid as bonus shards
export const BREAK_BONUS = 0.25;
export const RESPAWN_SECONDS = 1.1;

export const COMBO = { perStack: 0.02, baseMax: 25, baseWindow: 2.5 };
export const BASE_CRIT = 4;

export const AWAY = { share: 0.7, gap: 0.9 }; // pay from drones away from the player; each level of Long haul shrinks the gap to 1
export const OFFLINE = { baseHours: 2, minSeconds: 60 };

// Every 10th level of an upgrade costs crystals, at `price` times the ordinary
// price. It doubles Chisel and Drone, and counts as this many levels for the rest.
export const CRYSTAL_LEVEL = { every: 10, price: 2, counts: 3 };
export const DRONE_DAMAGE = 80; // per level, before doubling

// Each gem's material buys one upgrade. `gem` is a position in GEMS, and `base`
// is in that gem's shards, before x gemGrowth^gem.
// Income scales with damage, so costs must outgrow power: for each damage
// upgrade take ln(power gain) / ln(cost gain), and add them up along one path,
// taps or drones. Tougher levels also pay more, so multiply the sum by
// 1 + ln(PAY_GROWTH) / ln(HEALTH.levelGrowth), about 1.2. It must stay below 1
// or the economy runs away to infinity.
export const UPGRADES = [
  { id: 'chisel', name: 'Chisel', gem: 0, base: 20, growth: 1.32, text: '+1 tap damage. Doubles every 10 levels.' },
  { id: 'drone', name: 'Drone', gem: 1, base: 45, growth: 1.42, text: 'Adds or upgrades a drone that mines for you. Drone damage doubles every 10 levels.' },
  { id: 'lens', name: 'Fault lens', gem: 2, base: 130, growth: 1.56, text: '+1x damage when you hit a weak point.' },
  { id: 'rhythm', name: 'Rhythm', gem: 3, base: 130, growth: 1.49, text: '+5 maximum combo. Combos also last a little longer, up to level 25.' },
  { id: 'resonance', name: 'Resonance', gem: 4, base: 80, growth: 6, text: 'All damage x1.25.' },
  { id: 'veins', name: 'Rich veins', gem: 5, base: 340, growth: 4.1, text: '+25% shards from everything.' },
  { id: 'overclock', name: 'Overclock', gem: 6, base: 240, growth: 1.85, text: 'Drones fire 15% faster.' },
  { id: 'nightshift', name: 'Night shift', gem: 7, base: 80, growth: 2, text: 'Drones keep working 2 more hours while the game is closed.' },
  { id: 'haul', name: 'Long haul', gem: 8, base: 40, growth: 1.6, text: 'Drones away from you earn more. Each level closes a tenth of the gap to full pay.' },
  { id: 'shatter', name: 'Shatter', gem: 9, base: 30, growth: 1.8, text: '+20% shards from fractures and breaks.' },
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

// Rare finds, one per gem. The chance grows with time spent mining rather than
// with breaks, so no level is a faster hunt than another. Times are in seconds.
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

// Relics change a rule. `gems` are positions in GEMS, and `price` is crystals of
// each: together about 2-8 minutes of income when the later gem first reaches
// OPEN_LEVEL. Hues stay clear of amber, which means weak points. The numbers in
// `RELIC_RULES` are used by game.js.
export const RELIC_RULES = {
  twinCrit: 0.6, stormTaps: 10, hiveTap: 0.5, glassCrit: 3, echoDrones: 3,
};
export const RELICS = [
  { id: 'twin', name: 'Twin Fault', hue: 160, gems: [0, 4],
    price: [240e3, 240e3],
    text: 'Two weak points at once, each dealing 40% less.' },
  { id: 'storm', name: 'Storm Chisel', hue: 268, gems: [2, 3],
    price: [45e3, 45e3],
    text: 'Every 10th tap also sends lightning to the weak point.' },
  { id: 'hive', name: 'Hive Core', hue: 95, gems: [1, 7],
    price: [220e6, 220e6],
    text: 'Drones build combo and gain its bonus. Taps deal half damage.' },
  { id: 'glass', name: 'Glass Hammer', hue: 338, gems: [5, 6],
    price: [55e6, 55e6],
    text: 'Weak points deal triple damage. A normal tap ends the combo.' },
  { id: 'echo', name: 'Echo Engine', hue: 195, gems: [8, 9],
    price: [30e9, 30e9],
    text: 'Drones deal triple damage, but only fire during a combo.' },
];
