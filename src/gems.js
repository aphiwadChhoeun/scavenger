// The shape of every gem, as plain geometry: no three.js and no browser code.
//
// A gem is a list of convex solids. A solid is a list of faces, each with an
// outward normal `n`, a distance `d` (points inside have n.p <= d) and its
// corners. Keeping solids convex makes cutting, shattering and tracing light
// through them simple.
import { GEMS } from './config.js';

const TAU = Math.PI * 2;
const EPS = 1e-6;
export const MAX_FACES = 56; // the crystal shader has room for this many
export const CUTS = 3; // one per fracture

/** The colour that shows in the cracks of a gem hiding a find. Never amber. */
export const leakHue = (hue) => (hue + 110) % 360;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => mul(a, 1 / Math.hypot(...a));
const plane = (n, through) => { const u = unit(n); return { n: u, d: dot(u, through) }; };

export function seededRandom(seed) {
  let a = seed * 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Convex solids ----

/** A face from loose corners, ordered counter-clockwise seen from outside. */
function face({ n, d }, points) {
  const corners = [];
  for (const p of points) if (!corners.some((q) => Math.hypot(...add(p, q, -1)) < 1e-5)) corners.push(p);
  if (corners.length < 3) return null;
  const middle = mul(corners.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / corners.length);
  const u = unit(cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n));
  const v = cross(n, u);
  const angle = (p) => { const r = add(p, middle, -1); return Math.atan2(dot(r, v), dot(r, u)); };
  return { n, d, corners: corners.sort((a, b) => angle(a) - angle(b)) };
}

/** The part of a solid behind a plane, or null if nothing is left. */
export function clip(solid, cut) {
  const rim = [];
  const kept = [];
  let outside = false;
  let inside = false;
  for (const f of solid) {
    const corners = [];
    f.corners.forEach((a, i) => {
      const b = f.corners[(i + 1) % f.corners.length];
      const da = dot(cut.n, a) - cut.d;
      const db = dot(cut.n, b) - cut.d;
      if (da > EPS) outside = true;
      if (da < -EPS) inside = true;
      if (da <= EPS) corners.push(a);
      if (Math.abs(da) <= EPS) rim.push(a);
      if ((da > EPS && db < -EPS) || (da < -EPS && db > EPS)) {
        const p = add(a, add(b, a, -1), da / (da - db));
        corners.push(p);
        rim.push(p);
      }
    });
    const rest = face(f, corners);
    if (rest) kept.push(rest);
  }
  if (!inside) return null;
  if (!outside) return solid;
  const cap = face(cut, rim);
  if (cap) kept.push(cap);
  return kept.length >= 4 ? kept : null;
}

const flip = (p) => ({ n: mul(p.n, -1), d: -p.d });

function solidFrom(planes) {
  const S = 4;
  const corners = [];
  for (const x of [-S, S]) for (const y of [-S, S]) for (const z of [-S, S]) corners.push([x, y, z]);
  let solid = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
    .map((n) => face({ n, d: S }, corners.filter((c) => dot(c, n) > 0)));
  for (const p of planes) solid = solid && clip(solid, p);
  return solid;
}

const cornersOf = (solids) => solids.flatMap((s) => s.flatMap((f) => f.corners));

export function centerOf(solid) {
  const all = cornersOf([solid]);
  return mul(all.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / all.length);
}

export function moveSolid(solid, by, scale = 1) {
  return solid.map((f) => ({ n: f.n, d: (f.d + dot(f.n, by)) * scale, corners: f.corners.map((c) => mul(add(c, by), scale)) }));
}

/** Cut a set of solids into about `count` random pieces. */
export function breakUp(solids, count, rng = Math.random) {
  const pieces = [...solids];
  const size = (s) => {
    const c = centerOf(s);
    return Math.max(...cornersOf([s]).map((p) => Math.hypot(...add(p, c, -1))));
  };
  for (let tries = 0; pieces.length < count && tries < count * 3; tries++) {
    pieces.sort((a, b) => size(b) - size(a));
    const biggest = pieces[0];
    const cut = plane([rng() - 0.5, rng() - 0.5, rng() - 0.5], centerOf(biggest));
    const halves = [clip(biggest, cut), clip(biggest, flip(cut))].filter(Boolean);
    if (halves.length === 2) pieces.splice(0, 1, ...halves);
  }
  return pieces;
}

/** The front of the gem straight behind (x, y), or null where there is no gem. */
export function frontHit(solids, x, y) {
  let best = null;
  for (const solid of solids) {
    let near = Infinity, far = -Infinity, n = null;
    for (const f of solid) {
      const room = f.d - f.n[0] * x - f.n[1] * y;
      if (Math.abs(f.n[2]) < 1e-9) {
        if (room < 0) { near = -Infinity; break; }
      } else if (f.n[2] > 0) {
        if (room / f.n[2] < near) { near = room / f.n[2]; n = f.n; }
      } else far = Math.max(far, room / f.n[2]);
    }
    if (n && near > far && (!best || near > best.point[2])) best = { point: [x, y, near], normal: n };
  }
  return best;
}

// ---- Building blocks. The player looks down the z axis; y is up. ----

function outline(sides, rx, ry = rx, turn = 0) {
  return Array.from({ length: sides }, (_, i) => {
    const a = ((i + 0.5) / sides) * TAU + turn;
    return [Math.cos(a) * rx, Math.sin(a) * ry];
  });
}

/**
 * A cut stone from a convex counter-clockwise outline. Each ring of facets
 * passes through `reach` (share of the way out from the middle) at height `z`
 * and leans towards the player by `lean` radians. Rings sit on the outline's
 * edges, or on its corners with `corner`.
 */
function cutStone(points, { rings, front, back, at = 0 }) {
  const mid = mul(points.reduce((s, p) => [s[0] + p[0], s[1] + p[1]], [0, 0]).concat(0), 1 / points.length);
  const local = points.map(([x, y]) => [x - mid[0], y - mid[1]]);
  const edges = local.map((a, i) => {
    const b = local[(i + 1) % local.length];
    const n = unit([b[1] - a[1], a[0] - b[0], 0]);
    return { n, reach: dot(n, [...a, 0]) };
  });
  const corners = local.map((p, i) => {
    const n = unit(add(edges[i].n, edges[(i + local.length - 1) % local.length].n));
    return { n, reach: dot(n, [...p, 0]) };
  });
  const planes = edges.map(({ n, reach }) => ({ n, d: reach }));
  planes.push({ n: [0, 0, 1], d: front }, { n: [0, 0, -1], d: back });
  for (const { reach, z, lean, corner } of rings) {
    for (const side of corner ? corners : edges) {
      const n = add(mul(side.n, Math.cos(lean)), [0, 0, Math.sin(lean)]);
      planes.push(plane(n, add(mul(side.n, side.reach * reach), [0, 0, z])));
    }
  }
  return moveSolid(solidFrom(planes), [mid[0], mid[1], at]);
}

/** A cast bar: longest across, with sloping sides and bevelled edges. Every gem's ingot has this shape. */
export function buildIngot() {
  const bar = { x: 1.15, y: 0.36, z: 0.52 }; // half its size at the base
  const planes = [{ n: [0, 1, 0], d: bar.y }, { n: [0, -1, 0], d: bar.y }];
  for (const side of [-1, 1]) {
    const end = [side, 0.32, 0], flank = [0, 0.32, side];
    const foot = [side * bar.x, -bar.y, side * bar.z];
    planes.push(plane(end, foot), plane(flank, foot));
    // Bevels along the top, then down the corners.
    planes.push(plane([side, 1.1, 0], [side * (bar.x - 0.29), bar.y, 0]), plane([0, 1.1, side], [0, bar.y, side * (bar.z - 0.29)]));
    for (const other of [-1, 1]) planes.push(plane([side, 0.45, other], [side * (bar.x - 0.12), -bar.y, other * bar.z]));
  }
  return solidFrom(planes);
}

/** A six-sided crystal growing from `base` along `dir`, pointed at the end. */
function spike(base, dir, length, radius, { tip = 0.35, double = false, turn = 0, sides = 6 } = {}) {
  const u = unit(dir);
  const s = unit(cross(Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u));
  const t = cross(u, s);
  const end = add(base, u, length);
  const planes = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU + turn;
    const side = add(mul(s, Math.cos(a)), mul(t, Math.sin(a)));
    const r = radius * (i % 2 ? 0.93 : 1); // uneven sides look grown, not machined
    planes.push(plane(side, add(base, side, r)));
    const slope = radius / (tip * length);
    planes.push(plane(add(side, u, slope), end));
    if (double) planes.push(plane(add(side, u, -slope), base));
  }
  if (!double) planes.push(plane(mul(u, -1), base));
  return solidFrom(planes);
}

const BRILLIANT = {
  front: 0.42, back: 0.72,
  rings: [
    { reach: 1, z: 0.06, lean: 0.86 },
    { reach: 0.86, z: 0.2, lean: 1.12, corner: true },
    { reach: 1, z: -0.06, lean: -0.8 },
  ],
};
const SMALL = (f) => ({
  front: 0.42 * f, back: 0.5 * f,
  rings: [{ reach: 1, z: 0.12 * f, lean: 0.8 }, { reach: 1, z: -0.12 * f, lean: -0.8 }],
});

// One model per gem, in the same order as GEMS in config.js.
const MODELS = [
  function geode(rng) {
    const solids = [cutStone(outline(9, 0.6), { front: 0.42, back: 0.5, rings: [{ reach: 0.95, z: 0, lean: 0.75 }, { reach: 0.95, z: 0, lean: -0.7 }] })];
    solids.push(spike([0.02, 0.02, -0.1], [0.12, 0.16, 1], 1.0, 0.33, { tip: 0.42, turn: 0.3 }));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + (rng() - 0.5) * 0.25;
      const lift = i % 2 ? 0.75 : 0.22;
      solids.push(spike([0, 0, -0.05], [Math.cos(a), Math.sin(a), lift], (i % 2 ? 0.98 : 1.04) + rng() * 0.14, 0.23 + rng() * 0.06, { turn: rng() }));
    }
    return solids;
  },
  function heart() {
    const side = [[-0.02, 0.5], [-0.02, -1], [0.3, -0.72], [0.72, -0.24], [0.96, 0.16], [1, 0.5], [0.86, 0.78], [0.6, 0.92], [0.34, 0.86], [0.12, 0.7]];
    const cut = { front: 0.44, back: 0.6, rings: [{ reach: 1, z: 0.08, lean: 0.95 }, { reach: 1, z: -0.08, lean: -0.9 }] };
    return [cutStone(side, cut), cutStone(side.map(([x, y]) => [-x, y]).reverse(), cut)];
  },
  function sapphire() {
    return [cutStone(outline(12, 0.92, 1.06), BRILLIANT)];
  },
  function garnet() {
    // A real garnet grows with these 24 kite-shaped faces.
    const planes = [];
    for (const [a, b, c] of [[2, 1, 1], [1, 2, 1], [1, 1, 2]]) {
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) planes.push({ n: unit([a * x, b * y, c * z]), d: 0.9 });
    }
    for (const n of [[1, 1, 0], [1, 0, 1], [0, 1, 1]]) {
      for (const s of [-1, 1]) for (const t of [-1, 1]) planes.push({ n: unit(n[0] ? [s, n[1] * t, n[2] * t] : [0, s, t]), d: 0.945 });
    }
    return [solidFrom(planes)];
  },
  function peridot() {
    const drop = [[0, 1.12]];
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.86 + (i / 10) * Math.PI * 1.28;
      drop.push([Math.cos(a) * 0.76, Math.sin(a) * 0.76 - 0.24]);
    }
    return [cutStone(drop, BRILLIANT)];
  },
  function rose() {
    // A rose cut: a dome of facets with no flat top, each ring turned a little.
    const planes = outline(8, 1).map(([x, y]) => ({ n: unit([x, y, 0]), d: 0.98 }));
    const ring = (count, turn, lean, d) => {
      for (let i = 0; i < count; i++) {
        const a = ((i + turn) / count) * TAU;
        planes.push({ n: [Math.cos(a) * Math.cos(lean), Math.sin(a) * Math.cos(lean), Math.sin(lean)], d });
      }
    };
    ring(8, 0, 0.42, 0.93);
    ring(8, 0.35, 0.8, 0.83);
    ring(6, 0.6, 1.16, 0.75);
    ring(8, 0.2, -0.85, 0.72);
    return [solidFrom(planes)];
  },
  function glacier() {
    return [
      spike([-0.08, -1.12, 0], [0.09, 1, 0.05], 2.26, 0.42, { double: true, tip: 0.24, turn: 0.25 }),
      spike([0.12, -0.98, 0.16], [0.42, 1, 0.12], 1.5, 0.27, { double: true, tip: 0.25, turn: 0.6 }),
      spike([-0.1, -0.95, 0.14], [-0.5, 1, 0.16], 1.34, 0.26, { double: true, tip: 0.28, turn: 0.1 }),
      spike([0.2, -0.86, 0.24], [0.95, 0.75, 0.3], 0.9, 0.2, { double: true, tip: 0.3 }),
      spike([-0.18, -0.86, 0.24], [-1, 0.6, 0.35], 0.82, 0.19, { double: true, tip: 0.3, turn: 0.4 }),
      spike([0.02, -0.98, 0.3], [0.05, 0.9, 0.35], 0.92, 0.22, { double: true, tip: 0.3, turn: 0.2 }),
    ];
  },
  function idol() {
    const block = (points, f, at = 0) => cutStone(points, { ...SMALL(f), at });
    return [
      block([[-0.5, -1.05], [0.5, -1.05], [0.64, -0.92], [0.56, -0.68], [-0.56, -0.68], [-0.64, -0.92]], 1),
      block([[-0.34, -0.74], [0.34, -0.74], [0.74, 0.02], [0.66, 0.2], [-0.66, 0.2], [-0.74, 0.02]], 1.05),
      block(outline(8, 0.42).map(([x, y]) => [x, y + 0.5]), 1.1, 0.06),
      block([[-0.16, 0.78], [0.16, 0.78], [0.34, 1.02], [0, 1.2], [-0.34, 1.02]], 0.7),
      block([[0.62, -0.3], [0.86, -0.2], [0.94, 0.3], [0.8, 0.44], [0.64, 0.3]], 0.75),
      block([[-0.64, 0.3], [-0.8, 0.44], [-0.94, 0.3], [-0.86, -0.2], [-0.62, -0.3]], 0.75),
      cutStone(outline(6, 0.2).map(([x, y]) => [x, y - 0.2]), { ...SMALL(0.6), at: 0.38 }),
    ];
  },
  function engine() {
    const solids = [cutStone(outline(16, 0.78), { front: 0.3, back: 0.4, rings: [{ reach: 1, z: 0.12, lean: 0.95 }, { reach: 1, z: -0.14, lean: -0.9 }] })];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + TAU / 16;
      const c = Math.cos(a), s = Math.sin(a);
      const tooth = [[0.6, -0.19], [0.94, -0.15], [1.04, -0.09], [1.04, 0.09], [0.94, 0.15], [0.6, 0.19]];
      solids.push(cutStone(tooth.map(([x, y]) => [x * c - y * s, x * s + y * c]), SMALL(0.55)));
    }
    solids.push(cutStone(outline(8, 0.42), { front: 0.3, back: 0.3, at: 0.3, rings: [{ reach: 1, z: 0, lean: 0.8 }] }));
    return solids;
  },
  function crown() {
    const solids = [cutStone([[-0.62, -0.92], [0.62, -0.92], [0.76, -0.8], [0.8, -0.46], [-0.8, -0.46], [-0.76, -0.8]], SMALL(1.25))];
    [[-0.95, 1.36, 0], [-0.46, 1.42, 0.1], [0, 1.72, 0.06], [0.46, 1.42, 0.1], [0.95, 1.36, 0]].forEach(([x, length, z], i) => {
      solids.push(spike([x * 0.55, -0.72, z], [x * 0.36, 1, 0], length, i === 2 ? 0.3 : 0.25, { tip: 0.42, turn: 0.2 }));
    });
    solids.push(cutStone(outline(8, 0.24, 0.2).map(([x, y]) => [x, y - 0.68]), { ...SMALL(0.6), at: 0.5 }));
    return solids;
  },
];

/** Centre the model and scale it so it reaches about 1 from the middle. */
function fit(solids) {
  const all = cornersOf(solids);
  const middle = (axis) => (Math.min(...all.map((p) => p[axis])) + Math.max(...all.map((p) => p[axis]))) / 2;
  const by = [-middle(0), -middle(1), -middle(2)];
  const reach = Math.max(...all.map((p) => Math.hypot(p[0] + by[0], p[1] + by[1])));
  return solids.map((s) => moveSolid(s, by, 1.04 / reach));
}

/**
 * The model for a stage. `levels[n]` is the gem after n fractures, and
 * `chunks[n]` is what falls off at fracture n + 1.
 */
export function buildGem(stage) {
  const rng = seededRandom(stage);
  const whole = fit(MODELS[(stage - 1) % GEMS.length](rng));
  const levels = [whole];
  const chunks = [];
  const start = rng() * TAU;
  for (let i = 0; i < CUTS; i++) {
    const a = start + i * 2.2 + rng() * 0.4;
    const n = unit([Math.cos(a), Math.sin(a), 0.45]);
    const reach = Math.max(...cornersOf(whole).map((p) => dot(p, n)));
    const cut = { n, d: reach * (0.84 - rng() * 0.06) };
    chunks.push(levels[i].map((s) => clip(s, flip(cut))).filter(Boolean));
    levels.push(levels[i].map((s) => clip(s, cut)).filter(Boolean));
  }
  return { levels, chunks };
}

// ---- Cracks ----

export const CRACK_BURSTS = 9; // how many places crack between full health and none

/** Where segment a-b first meets one of these segments, as a share of a-b. */
function meets(a, b, segments) {
  let first = null;
  for (const [c, d] of segments) {
    const rx = b[0] - a[0], ry = b[1] - a[1];
    const sx = d[0] - c[0], sy = d[1] - c[1];
    const area = rx * sy - ry * sx;
    if (Math.abs(area) < 1e-9) continue;
    const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / area;
    const u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / area;
    if (t > 1e-6 && t <= 1 && u >= 0 && u <= 1 && (first === null || t < first)) first = t;
  }
  return first;
}

/**
 * Crack paths, seen from the front, in the order they appear. Each burst starts
 * at a point (`origins[i]` if given) and spreads as angular, branching lines.
 * Like real fractures, a line stops when it runs into an older one.
 *
 * A line has `points` as [x, y, distance from the start of the burst], a
 * `width` from 0 to 1, and a `lean`: which way it slants under the surface.
 */
export function growCracks(seed, origins = []) {
  const older = [];
  const bursts = [];
  for (let i = 0; i < CRACK_BURSTS; i++) {
    const rng = seededRandom(seed * 131 + i * 17 + 1);
    const a = (i * 0.618 + rng() * 0.15) * TAU;
    const r = i ? 0.25 + rng() * 0.45 : rng() * 0.25;
    const usual = [Math.cos(a) * r, Math.sin(a) * r];
    const start = origins[i] ?? usual;
    const lines = [];
    const arms = i === 0 ? 5 : 3 + Math.floor(rng() * 2);
    const queue = [];
    const turn = rng() * TAU;
    for (let k = 0; k < arms; k++) {
      queue.push({
        from: [...start, 0], angle: turn + ((k + (rng() - 0.5) * 0.7) / arms) * TAU,
        length: (i === 0 ? 0.5 : 0.35) + rng() * 0.55, width: 0.7 + rng() * 0.3, depth: 0,
      });
    }
    // Widest first, so the main lines are never cut short by their own twigs.
    while (queue.length) {
      const { from, angle, length, width, depth } = queue.shift();
      const points = [from];
      const mine = [];
      let heading = angle;
      let left = length;
      let stopped = false;
      while (left > 0 && !stopped) {
        const step = Math.min(left, 0.05 + rng() * 0.13);
        // Mostly straight, now and then a sharp kink, always near the first heading.
        heading += (rng() - 0.5) * (rng() < 0.25 ? 1.7 : 0.5) + (angle - heading) * 0.35;
        const at = points[points.length - 1];
        let next = [at[0] + Math.cos(heading) * step, at[1] + Math.sin(heading) * step];
        const hit = meets(at, next, older);
        if (hit !== null) {
          next = [at[0] + (next[0] - at[0]) * hit, at[1] + (next[1] - at[1]) * hit];
          stopped = true;
        }
        if (Math.hypot(...next) > 1.1) stopped = true;
        const travelled = Math.hypot(next[0] - at[0], next[1] - at[1]);
        points.push([...next, at[2] + travelled]);
        mine.push([at, next]);
        left -= step;
        if (!stopped && depth < 2 && left > 0.1 && rng() < 0.42) {
          const side = rng() < 0.5 ? -1 : 1;
          queue.push({
            from: points[points.length - 1], angle: heading + side * (0.55 + rng() * 0.6),
            length: left * (0.35 + rng() * 0.4), width: width * (1 - 0.5 * (1 - left / length)) * 0.55, depth: depth + 1,
          });
        }
      }
      older.push(...mine);
      lines.push({ points, width, stopped, lean: (rng() < 0.5 ? -1 : 1) * (0.5 + rng() * 0.9) });
    }
    bursts.push(lines);
  }
  return bursts;
}
