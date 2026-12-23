// Plays the game with a simple greedy player and prints when each stage falls.
import * as g from '../src/game.js';
import { GEMS, UPGRADES, RECIPES } from '../src/config.js';
import { seededRandom } from '../src/gems.js';

const TAPS_PER_SECOND = 4;
const WEAK_SHARE = 0.3;
const MINUTES = Number(process.argv[2] ?? 60);
const STEP = 1 / TAPS_PER_SECOND;

const random = seededRandom(1); // the same luck every time, so runs can be compared
const s = g.newState();
let taps = 0;
let last = 0;
let purchases = 0;

function shop() {
  for (let bought = true; bought;) {
    bought = false;
    for (const u of UPGRADES) if (u.id !== 'nightshift' && g.buy(s, u.id)) { bought = true; purchases += 1; }
  }
  // Put half of any surplus into the next currency up.
  for (const r of RECIPES) {
    const n = Math.ceil(g.maxConvert(s, r) / 2);
    if (n > 0) g.convert(s, r.id, n);
  }
}

console.log('stage  cleared at  took    tap dmg    drone dps  purchases');
for (let t = 0; t < MINUTES * 60; t += STEP) {
  taps += 1;
  const weak = Math.floor(taps * WEAK_SHARE) > Math.floor((taps - 1) * WEAK_SHARE);
  const before = s.unlocked;
  const events = [...g.tap(s, { weak, random }), ...g.tick(s, STEP, random)];
  for (const { type, gem } of events) {
    if (type === 'find') console.log(`      ${(t / 60).toFixed(1)}m`.padEnd(17), `found the rare ${GEMS[gem].name}`);
  }
  if (s.unlocked > 100) { console.log('Runaway economy: stopped at stage 100.'); break; }
  if (s.unlocked > before) {
    const d = g.derive(s);
    console.log(
      String(before).padStart(5),
      `${(t / 60).toFixed(1)}m`.padStart(11),
      `${Math.round(t - last)}s`.padStart(7),
      d.tapDamage.toExponential(1).padStart(10),
      d.dps.toExponential(1).padStart(11),
      String(purchases).padStart(10),
    );
    last = t;
    g.goToStage(s, s.unlocked, random);
  }
  if (taps % (TAPS_PER_SECOND * 3) === 0) shop();
}
console.log('levels', s.upgrades);
