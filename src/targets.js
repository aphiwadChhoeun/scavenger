// Where a taste's targets go on a gem. No browser code. A spot is a point on the
// front of the gem, in its own space.
import { centerOf, frontHit } from './gems.js';

const TAU = Math.PI * 2;
export const PETAL_GAP = 0.3; // least distance between petals
export const MOSS_GAP = 0.35; // and between moss and anything else
const REACH = 0.6; // farther out than this, a target would hang over the gem's edge

function spotAt(solids, x, y) {
  const hit = frontHit(solids, x, y);
  return hit && hit.normal[2] > 0 ? { point: hit.point } : null;
}

/** The nearest spot to (x, y) on the way in to the middle. */
function inward(solids, x, y) {
  const far = Math.hypot(x, y) || 1;
  for (let r = Math.min(far, REACH); r > 0; r -= 0.08) {
    const spot = spotAt(solids, (x / far) * r, (y / far) * r);
    if (spot) return spot;
  }
  return spotAt(solids, 0, 0) ?? { point: [0, 0, 0.5] };
}

/** One hole for each piece that has broken off, as near to it as there is gem left. */
export function holeSpots(gem, level) {
  return gem.chunks.slice(0, level).map((pieces) => {
    const centers = pieces.map(centerOf);
    const mean = (axis) => centers.reduce((sum, c) => sum + c[axis], 0) / (centers.length || 1);
    return inward(gem.levels[level], mean(0), mean(1));
  });
}

/**
 * A place for a weak point inside one of the holes, or null. It may share a hole
 * with `from`, the point it replaces, but not close enough to hit with the same
 * aim. It keeps clear of the `others` on the gem.
 */
export function holePoint(solids, holes, from, others, random) {
  const gap = (a, b) => Math.hypot(a.point[0] - b.point[0], a.point[1] - b.point[1]);
  const free = holes.filter((hole) => others.every((other) => gap(hole, other) >= 0.4));
  for (let tries = 0; free.length && tries < 60; tries++) {
    const { point: [x, y] } = free[Math.floor(random() * free.length)];
    const angle = random() * TAU, r = 0.11 + random() * 0.03; // off the middle, so there is always room on the far side
    const spot = spotAt(solids, x + Math.cos(angle) * r, y + Math.sin(angle) * r);
    if (spot && (!from || gap(spot, from) >= 0.2)) return spot;
  }
  return null;
}

/** Five petals in a ring, somewhere the whole ring fits. The first is in a hole if there is one. */
export function flowerSpots(solids, random, holes = []) {
  const ring = (cx, cy, turn) => {
    const petals = Array.from({ length: 5 }, (_, i) => {
      const angle = turn + (i * TAU) / 5;
      return spotAt(solids, cx + Math.cos(angle) * PETAL_GAP, cy + Math.sin(angle) * PETAL_GAP);
    });
    return petals.every(Boolean) ? petals : null;
  };
  for (let tries = 0; holes.length && tries < 120; tries++) {
    const { point: [x, y] } = holes[Math.floor(random() * holes.length)];
    const turn = random() * TAU, off = random() * TAU, far = random() * 0.14;
    const petals = ring(x + Math.cos(off) * far - Math.cos(turn) * PETAL_GAP, y + Math.sin(off) * far - Math.sin(turn) * PETAL_GAP, turn);
    if (petals) return petals;
  }
  for (let tries = 0; tries < 120; tries++) {
    const spread = tries < 60 ? 0.35 : 0.15; // near the middle if it is hard to place
    const petals = ring((random() - 0.5) * 2 * spread, (random() - 0.5) * 2 * spread, random() * TAU);
    if (petals) return petals;
  }
  return Array.from({ length: 5 }, (_, i) => inward(solids, Math.cos((i * TAU) / 5) * PETAL_GAP, Math.sin((i * TAU) / 5) * PETAL_GAP));
}

/** A place for moss, away from the spots in `avoid` if there is room. */
export function mossSpot(solids, avoid, random) {
  let best = null, most = -1;
  for (let tries = 0; tries < 60; tries++) {
    const angle = random() * TAU, r = 0.12 + random() * 0.6;
    const spot = spotAt(solids, Math.cos(angle) * r, Math.sin(angle) * r);
    if (!spot) continue;
    const room = Math.min(...avoid.map(({ point }) => Math.hypot(point[0] - spot.point[0], point[1] - spot.point[1])), 9);
    if (room >= MOSS_GAP) return spot;
    if (room > most) { best = spot; most = room; }
  }
  return best ?? inward(solids, 0.01, 0);
}

/** Where small crystals grow, which way they point and how long they are. */
export function growthSpots(solids, count, random) {
  const growths = [];
  for (let tries = 0; tries < 600 && growths.length < count; tries++) {
    const angle = random() * TAU, r = 0.3 + random() * 0.6;
    const hit = frontHit(solids, Math.cos(angle) * r, Math.sin(angle) * r);
    if (!hit || hit.normal[2] < 0.15) continue;
    const { point, normal } = hit, size = 0.17 + random() * 0.13;
    if (!frontHit(solids, point[0] + normal[0] * size, point[1] + normal[1] * size)) continue;
    if (growths.some((other) => Math.hypot(other.point[0] - point[0], other.point[1] - point[1]) < 0.2)) continue;
    growths.push({ point, normal, size });
  }
  return growths;
}
