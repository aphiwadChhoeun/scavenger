import test from 'node:test';
import assert from 'node:assert/strict';
import { GEMS } from '../src/config.js';
import { buildGem, frontHit, seededRandom } from '../src/gems.js';
import { FLOWER_IN_HOLE } from '../src/tastes.js';
import { flowerSpots, growthSpots, holePoint, holeSpots, mossSpot } from '../src/targets.js';

const gems = GEMS.map((_, i) => buildGem(i + 1));
const gap = (a, b) => Math.hypot(a.point[0] - b.point[0], a.point[1] - b.point[1]);
const onSurface = (solids, { point }) => {
  const hit = frontHit(solids, point[0], point[1]);
  assert.ok(hit && Math.abs(hit.point[2] - point[2]) < 1e-6 && hit.normal[2] > 0);
};

test('each fracture leaves one hole, on the surface', () => {
  for (const gem of gems) {
    for (let level = 0; level <= 3; level++) {
      const holes = holeSpots(gem, level);
      assert.equal(holes.length, level);
      holes.forEach((hole) => onSurface(gem.levels[level], hole));
    }
  }
});
test('a flower has five petals with room between them, on every gem and level', () => {
  gems.forEach((gem, i) => gem.levels.forEach((solids, level) => {
    for (let seed = 1; seed <= 20; seed++) {
      const petals = flowerSpots(solids, seededRandom(seed));
      assert.equal(petals.length, 5);
      petals.forEach((petal, n) => {
        onSurface(solids, petal);
        petals.slice(n + 1).forEach((other) => assert.ok(gap(petal, other) >= 0.3, `${GEMS[i].name} ${level}`));
      });
    }
  }));
});
test('moss keeps clear of what is already there', () => {
  for (const gem of gems) {
    const avoid = [{ point: [0.3, 0.2, 0] }, { point: [-0.3, -0.2, 0] }];
    const moss = mossSpot(gem.levels[0], avoid, seededRandom(1));
    onSurface(gem.levels[0], moss);
    avoid.forEach((spot) => assert.ok(gap(spot, moss) >= 0.35));
  }
});
test('the same luck gives the same places', () => {
  const solids = gems[5].levels[0];
  assert.deepEqual(flowerSpots(solids, seededRandom(1)), flowerSpots(solids, seededRandom(1)));
  assert.deepEqual(mossSpot(solids, [], seededRandom(1)), mossSpot(solids, [], seededRandom(1)));
});
test('holes stay well inside the outline', () => {
  for (const gem of gems) for (const { point } of holeSpots(gem, 3)) assert.ok(Math.hypot(point[0], point[1]) <= 0.6 + 1e-9);
});
test('growths sit on the gem and stay inside its outline', () => {
  gems.forEach((gem, i) => {
    const growths = growthSpots(gem.levels[0], 10, seededRandom(i + 1));
    assert.ok(growths.length >= 8 && growths.length <= 12, `${GEMS[i].name}: ${growths.length}`);
    for (const { point, normal, size } of growths) {
      onSurface(gem.levels[0], { point });
      assert.ok(frontHit(gem.levels[0], point[0] + normal[0] * size, point[1] + normal[1] * size), GEMS[i].name);
    }
  });
});
test('a weak point can follow another in the same hole, far enough away to need new aim', () => {
  const random = seededRandom(3);
  for (const gem of gems) {
    for (let level = 1; level <= 3; level++) {
      const holes = holeSpots(gem, level);
      let from = null;
      for (let move = 0; move < 100; move++) {
        const next = holePoint(gem.levels[level], holes, from, [], random);
        assert.ok(next, `level ${level}, move ${move}`);
        onSurface(gem.levels[level], next);
        assert.ok(holes.some((hole) => gap(hole, next) <= 0.15));
        if (from) assert.ok(gap(from, next) >= 0.2);
        from = next;
      }
    }
  }
});
test('two weak points do not crowd into one hole', () => {
  const holes = holeSpots(gems[0], 1);
  assert.equal(holePoint(gems[0].levels[1], holes, null, [holes[0]], seededRandom(1)), null);
});
test('the first petal of most flowers is in a hole when there is one', () => {
  gems.forEach((gem, i) => {
    for (let level = 1; level <= 3; level++) {
      const holes = holeSpots(gem, level), random = seededRandom(level);
      let inside = 0;
      for (let n = 0; n < 40; n++) {
        const petals = flowerSpots(gem.levels[level], random, holes);
        petals.forEach((petal, a) => {
          onSurface(gem.levels[level], petal);
          petals.slice(a + 1).forEach((other) => assert.ok(gap(petal, other) >= 0.3));
        });
        if (holes.some((hole) => gap(hole, petals[0]) <= 0.15)) inside += 1;
      }
      assert.ok(inside / 40 >= FLOWER_IN_HOLE, `${GEMS[i].name} ${level}: ${inside} of 40`);
    }
  });
});
