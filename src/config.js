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
  { id: 'chisel', name: 'Chisel', gem: 0, base: 24, growth: 1.32, text: '+1 tap damage. Doubles every 10 levels.' },
  { id: 'drone', name: 'Drone', gem: 1, base: 100, growth: 1.42, text: 'Adds or upgrades a drone that mines for you. Drone damage doubles every 10 levels.' },
  { id: 'lens', name: 'Fault lens', gem: 2, base: 260, growth: 1.56, text: '+1x damage when you hit a weak point.' },
  { id: 'rhythm', name: 'Rhythm', gem: 3, base: 235, growth: 1.49, text: '+5 maximum combo. Combos also last a little longer, up to level 25.' },
  { id: 'resonance', name: 'Resonance', gem: 4, base: 215, growth: 6, text: 'All damage x1.25.' },
  { id: 'veins', name: 'Rich veins', gem: 5, base: 810, growth: 4.1, text: '+25% shards from everything.' },
  { id: 'overclock', name: 'Overclock', gem: 6, base: 570, growth: 1.85, text: 'Drones fire 15% faster.' },
  { id: 'nightshift', name: 'Night shift', gem: 7, base: 160, growth: 2, text: 'Drones keep working 2 more hours while the game is closed.' },
  { id: 'haul', name: 'Long haul', gem: 8, base: 94, growth: 1.6, text: 'Drones away from you earn more. Each level closes a tenth of the gap to full pay.' },
  { id: 'shatter', name: 'Shatter', gem: 9, base: 59, growth: 1.8, text: '+20% shards from fractures and breaks.' },
];

// Breaking these levels of a gem improves it for good, whichever level is mined.
// `steps` is all of them.
export const MASTERY = { stronger: [5, 15], looks: [5, 15, 20], coat: [10, 20], steps: [5, 10, 15, 20] };

// Every gem has a taste, which the code calls its trait. A list holds one value
// for each strength. `tap` and `drone` multiply damage from each. A "weak hit"
// is the damage of one hit on a weak point. Pay while away ignores tastes.
// `npm test` checks what each new taste is worth to a simulated player.
export const TRAITS = {
  // `near` is the share of new weak points that open inside a hole.
  hollow: { name: 'Hollow', hole: [1.5, 1.75, 2], near: 0.7, text: 'Each fracture leaves a hole. Taps inside one deal x{hole}.' },
  sticky: { name: 'Sticky', stick: [[1, 1.25, 1.5], [1, 1.4, 1.8], [1, 1.5, 2]], text: 'A weak point stays for three hits, each stronger.' },
  // The tide takes `cycle` seconds to rise and fall.
  tidal: { name: 'Tidal', cycle: 8, low: 0.7, high: [1.65, 1.95, 2.25], text: 'Taps deal up to x{high} at high water, and less at low.' },
  // Weak hits a second from rust, at full combo.
  corroding: { name: 'Corroding', rust: [0.5, 0.7, 0.9], text: 'While your combo lives, rust eats the gem.' },
  // A patch grows every `every` seconds and takes `clear` taps. Bursts are in weak hits.
  overgrown: { name: 'Overgrown', every: 4, most: 3, soften: 0.15, clear: 2, mossBurst: [2.6, 3.1, 3.6], text: 'Moss softens taps. Tap it away for a burst.' },
  blooming: { name: 'Blooming', petals: 5, petalBurst: [1.5, 2, 2.5], text: 'Hit five petals in a row for a burst.' },
  // `rate` is how many taps a second can count as weak points during the rush.
  wound: { name: 'Wound up', winds: 20, rush: [3, 3.5, 4], trueHit: 1.5, rate: 6, text: '{winds} weak points wind it up. Then every tap hits like one for {rush} s.' },
  frozen: { name: 'Frozen', tap: 0.35, drone: [2, 2.3, 2.6], text: 'Taps deal about a third. Drones deal x{drone}.' },
  mirrored: { name: 'Mirrored', drone: 0.25, echo: [0, 0.25, 0.5], text: ['Drones deal a quarter.', 'Drones deal a quarter. Weak points strike twice.', 'Drones deal a quarter. Weak points strike twice.'] },
  volatile: { name: 'Volatile', seconds: 15, breakBonus: [3, 3.5, 4], text: 'Tap it and break it within {seconds} s for x{breakBonus} break bonus.' },
};

// A coating lasts `seconds` of mining, up to `most`. It stops wearing `pause`
// seconds after the gem last took damage. It costs `minutes` of the player's
// income from the gem it comes from.
export const COAT = { seconds: 600, most: 3600, pause: 3, minutes: 1 };

// What each gem's taste does when it coats another gem: only the helpful side.
// In the order of GEMS. A list holds the first value and the improved one.
export const COATINGS = [
  { name: 'Verdigris', hole: [1.5, 1.75], near: 0.7, text: 'Fractures leave holes. Taps inside one deal x{hole}.' },
  { name: 'Amber', stick: [[1, 1.25, 1.5], [1, 1.4, 1.8]], text: 'Weak points stay for three hits, each stronger.' },
  { name: 'Sapphire', cycle: 8, low: 1, high: [1.45, 1.65], text: 'A tide lifts your taps, up to x{high}.' },
  { name: 'Garnet', rust: [0.5, 0.7], text: 'While your combo lives, rust eats the gem.' },
  { name: 'Peridot', every: 4, most: 3, soften: 0, clear: 2, mossBurst: [2, 2.5], text: 'Harmless moss grows. Tap it away for a burst.' },
  { name: 'Rose', petals: 5, petalBurst: [1.8, 2.3], text: 'Weak points open as flowers. Hit all five petals for a burst.' },
  { name: 'Glacier', drone: [1.4, 1.6], text: 'Drones beside you deal x{drone}.' },
  { name: 'Brass', echo: [0.25, 0.4], text: 'Weak points strike twice, the second time weaker.' },
  { name: 'Violet', winds: 20, rush: [2.5, 3], trueHit: 1.5, rate: 5, text: '{winds} weak points wind a charge. Then every tap hits like one for {rush} s.' },
  // `thaw` raises a gem's own tap damage to at least this.
  { name: 'Ember', seconds: 15, breakBonus: [2, 2.5], thaw: [0.6, 1], text: 'Tap a gem and break it within {seconds} s for x{breakBonus} break bonus. Taps thaw Glacier Core.' },
];

export const GEMS = [
  { name: 'Verdigris Geode', hue: 168, trait: 'hollow' },
  { name: 'Amber Heart', hue: 36, trait: 'sticky' },
  { name: 'Drowned Sapphire', hue: 208, trait: 'tidal' },
  { name: 'Rust Garnet', hue: 8, trait: 'corroding' },
  { name: 'Moss Peridot', hue: 88, trait: 'overgrown' },
  { name: 'Rose Relic', hue: 338, trait: 'blooming' },
  { name: 'Glacier Core', hue: 190, trait: 'frozen' },
  { name: 'Brass Idol', hue: 48, trait: 'mirrored' },
  { name: 'Violet Engine', hue: 268, trait: 'wound' },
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
