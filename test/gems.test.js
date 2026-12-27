import test from 'node:test';
import assert from 'node:assert/strict';
import { GEMS } from '../src/config.js';
import { MAX_WEAK, weakLights } from '../src/crystal.js';
import { CRACK_BURSTS, buildGem, buildIngot, breakUp, growCracks, frontHit, centerOf, leakHue, seededRandom, MAX_FACES, CUTS } from '../src/gems.js';

const stages = Array.from({ length: GEMS.length * 2 }, (_, i) => i + 1);

// Signed volume from the origin; only right if every face is closed and faces out.
function volume(solid) {
  let v = 0;
  for (const { corners: c } of solid) {
    for (let i = 1; i < c.length - 1; i++) {
      const [a, b, d] = [c[0], c[i], c[i + 1]];
      v += (a[0] * (b[1] * d[2] - b[2] * d[1]) + a[1] * (b[2] * d[0] - b[0] * d[2]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6;
    }
  }
  return v;
}
const total = (solids) => solids.reduce((s, x) => s + volume(x), 0);

function checkSolid(solid, name) {
  assert.ok(solid.length >= 4 && solid.length <= MAX_FACES, `${name} has ${solid.length} faces`);
  assert.ok(volume(solid) > 0, `${name} is inside out or empty`);
  for (const f of solid) {
    assert.ok(Math.abs(Math.hypot(...f.n) - 1) < 1e-9, `${name} has a bad normal`);
    for (const other of solid) for (const p of other.corners) {
      assert.ok(p[0] * f.n[0] + p[1] * f.n[1] + p[2] * f.n[2] <= f.d + 1e-4, `${name} is not convex`);
    }
  }
}

test('every gem is made of closed convex solids that fit the screen', () => {
  for (const stage of stages) {
    const gem = buildGem(stage);
    assert.equal(gem.levels.length, CUTS + 1);
    gem.levels.flat().forEach((s) => checkSolid(s, `stage ${stage}`));
    for (const p of gem.levels[0].flatMap((s) => s.flatMap((f) => f.corners))) {
      assert.ok(Math.hypot(p[0], p[1]) < 1.05 && Math.abs(p[2]) < 1.2, `stage ${stage} is too big`);
    }
  }
});

test('an ingot is a bar, narrower at the top', () => {
  const bar = buildIngot();
  checkSolid(bar, 'ingot');
  const corners = bar.flatMap((f) => f.corners);
  const reach = (points, axis) => Math.max(...points.map((p) => Math.abs(p[axis])));
  const top = reach(corners, 1);
  const level = (y) => corners.filter((p) => Math.abs(p[1] - y) < 1e-6);
  assert.ok(reach(corners, 0) > reach(corners, 2) * 1.8 && reach(corners, 2) > top);
  for (const axis of [0, 2]) assert.ok(reach(level(top), axis) < reach(level(-top), axis));
});

test('each fracture removes a visible chunk but leaves most of the gem', () => {
  for (const stage of stages) {
    const { levels, chunks } = buildGem(stage);
    const whole = total(levels[0]);
    for (let i = 0; i < CUTS; i++) {
      const lost = total(chunks[i]);
      assert.ok(lost > 0, `stage ${stage} loses nothing at fracture ${i + 1}`);
      assert.ok(Math.abs(total(levels[i]) - total(levels[i + 1]) - lost) < 1e-3 * whole);
    }
    assert.ok(total(levels[CUTS]) > whole * 0.5, `stage ${stage} has too little left`);
  }
});

test('the weak point always has surface to sit on', () => {
  for (const stage of stages) {
    for (const solids of buildGem(stage).levels) {
      let hits = 0;
      for (let i = 0; i < 200; i++) {
        const r = 0.15 + 0.5 * (i / 200);
        if (frontHit(solids, Math.cos(i * 2.4) * r, Math.sin(i * 2.4) * r)?.normal[2] > 0.2) hits++;
      }
      assert.ok(hits > 60, `stage ${stage} has only ${hits} of 200 spots`);
    }
  }
});

test('shattering keeps all the material', () => {
  for (const stage of stages) {
    const solids = buildGem(stage).levels[CUTS];
    const pieces = breakUp(solids, 18, seededRandom(stage));
    assert.ok(pieces.length >= 18);
    pieces.forEach((p) => checkSolid(p, `piece of stage ${stage}`));
    assert.ok(Math.abs(total(pieces) - total(solids)) < 1e-3 * total(solids));
    assert.ok(centerOf(pieces[0]).every(Number.isFinite));
  }
});

test('cracks start where asked and stop at older cracks', () => {
  const origin = [0.31, -0.22];
  for (const stage of stages) {
    const bursts = growCracks(stage, [undefined, origin]);
    assert.deepEqual(bursts, growCracks(stage, [undefined, origin]));
    assert.equal(bursts.length, CRACK_BURSTS);
    assert.deepEqual(bursts[1][0].points[0], [...origin, 0]);
    // Moving a later burst must not redraw cracks the player can already see.
    assert.deepEqual(bursts[0], growCracks(stage)[0]);

    const segments = bursts.flat().flatMap(({ points }) => points.slice(1).map((p, i) => [points[i], p]));
    const side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const apart = (p, q) => Math.sign(Math.abs(p) < 1e-9 ? 0 : p) * Math.sign(Math.abs(q) < 1e-9 ? 0 : q) < 0;
    let crossings = 0;
    segments.forEach(([a, b], i) => segments.slice(0, i).forEach(([c, d]) => {
      if (apart(side(a, b, c), side(a, b, d)) && apart(side(c, d, a), side(c, d, b))) crossings++;
    }));
    assert.ok(crossings <= 2, `stage ${stage} has ${crossings} crossings`);
  }
});

test('a hiding gem leaks a colour unlike its own, and never amber', () => {
  for (const { name, hue } of GEMS) {
    const leak = leakHue(hue);
    const apart = Math.abs(((leak - hue + 540) % 360) - 180);
    assert.ok(leak < 25 || leak > 60, `${name} leaks amber`);
    assert.ok(apart >= 60, `${name} leaks its own colour`);
  }
});

test('weak-point lights start off', () => {
  assert.deepEqual(weakLights().map((light) => light.w), Array(MAX_WEAK).fill(0));
});
