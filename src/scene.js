// Draws the gem, its cavern and everything that flies off it. Holds visual
// state only; the numbers come from game.js events.
//
// Two canvases: three.js draws the world on `canvas`, and flat effects
// (numbers, rings, the weak point) go on `overlay` above it. World
// units are gem radii, with the gem at the origin, so a point on the z = 0
// plane maps straight to the screen.
import * as THREE from '../vendor/three/three.module.js';
import { FRACTURES, GEMS, HUNT, RELICS, RELIC_RULES } from './config.js';
import { derive, dronesAt, maxHp, rules } from './game.js';
import { MOSS_GAP, flowerSpots, holePoint, holeSpots, mossSpot } from './targets.js';
import { lookAt, tasteOf, tideAt } from './tastes.js';
import { createLooks } from './looks.js';
import { formatNumber } from './format.js';
import { CRACK_BURSTS, buildGem, breakUp, centerOf, frontHit, growCracks, leakHue, moveSolid } from './gems.js';
import { createCracks, crystalMesh, dispose, weakLights } from './crystal.js';
import { createDrones } from './drones.js';
import { beamMaterial } from './dronelight.js';
import { createRelics } from './relics.js';
import { OBJECTS } from './objects.js';
import { createStone } from './stone.js';
import { createQuality } from './quality.js';
import { createBloom } from './bloom.js';
import { LAKE, createCavern } from './cavern.js';
import { evenOut } from './cavelight.js';
import { createSmoke, createSparks } from './particles.js';

const TAU = Math.PI * 2;
const CAMERA_DISTANCE = 5.5;
const MAX_SPARKS = 300;
const MAX_SHARDS = 240;
const MAX_DEBRIS = 40;
const MAX_LABELS = 24;
const MAX_DRONES = 12;
const WEAK_LIFETIME = 3.2;
const DEBRIS_LIFETIME = 1.5;
const BEAM_LIFETIME = 0.16; // then the spot it hit cools down
const BEAM_COOLDOWN = 0.45;
const BEAM_HUE = 203;
const AMBER = new THREE.Color('#ff9a2e');
const BURSTS = 5; // of sparks at once
// From best to cheapest
const STEPS = [
  { scale: 1, reflect: true, glow: true }, { scale: 0.75, reflect: true, glow: true }, { scale: 0.56, reflect: true, glow: true },
  { scale: 0.56, reflect: false, glow: true }, { scale: 0.42, reflect: false, glow: false },
];
const RESIST_COLOR = '#93a5a8'; // damage numbers for hits the gem's trait weakened
const RELIC_HUES = Object.fromEntries(RELICS.map((relic) => [relic.id, relic.hue]));
const BOLT_LIFETIME = 0.28;

const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const hsl = (h, s, l, a = 1) => `hsla(${h}, ${s}%, ${l}%, ${a})`;

function tracePath(ctx, points, close) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (close) ctx.closePath();
}

const STONE_SIZE = 0.62; // of the gem it came out of
const smooth = (t) => t * t * (3 - 2 * t);

/** A lightning path between two screen points. */
function jagged(from, to) {
  const steps = 9;
  const dx = to.x - from.x, dy = to.y - from.y;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const off = i % steps ? rand(-0.13, 0.13) : 0; // the ends stay put
    return [from.x + dx * t - dy * off, from.y + dy * t + dx * off];
  });
}

function prune(list, keep, drop) {
  let n = 0;
  for (const item of list) {
    if (keep(item)) list[n++] = item;
    else drop?.(item);
  }
  list.length = n;
}

function createDust() {
  const spots = Array.from({ length: 70 }, () => [rand(-3, 3), rand(-3, 3), rand(-3, 1.5)]).flat();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
  const dust = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 0.018, transparent: true, opacity: 0.35, depthWrite: false }));
  dust.frustumCulled = false;
  return dust;
}

/** A soft round glow, drawn once because making gradients every frame is slow. */
function createGlow(hue) {
  const image = document.createElement('canvas');
  image.width = image.height = 64;
  const ctx = image.getContext('2d');
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, hsl(hue, 100, 92));
  glow.addColorStop(0.35, hsl(hue, 95, 68, 0.4));
  glow.addColorStop(1, hsl(hue, 90, 55, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  return image;
}

/** The colour of the gem a taste belongs to, wherever it is drawn. */
const tasteHue = (trait) => GEMS.find((gem) => gem.trait === trait).hue;

export function createScene(canvas, overlay) {
  const ctx = overlay.getContext('2d');
  const calmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
  const world = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 30);
  camera.position.z = CAMERA_DISTANCE;

  const bloom = createBloom(renderer);
  const cavern = createCavern();
  const root = new THREE.Group(); // all that the lake reflects
  const floating = new THREE.Group(); // the part of it that hangs in the air
  const dust = createDust();
  const drones = createDrones(renderer, MAX_DRONES);
  const relics = createRelics();
  const holder = new THREE.Group(); // the gem and its cracks
  const cracks = createCracks();
  const looks = createLooks();
  holder.add(cracks.group, looks.group);
  const shardMesh = new THREE.InstancedMesh(
    new THREE.TetrahedronGeometry(1).scale(0.7, 1.25, 0.5),
    new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.25, metalness: 0.1 }),
    MAX_SHARDS,
  );
  shardMesh.frustumCulled = false;
  shardMesh.count = 0;
  const beamMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).rotateX(Math.PI / 2),
    beamMaterial(),
    MAX_DRONES * 2, // each may bounce
  );
  beamMesh.frustumCulled = false;
  beamMesh.renderOrder = 5;
  beamMesh.count = 0;
  const bursts3d = Array.from({ length: BURSTS }, () => createSparks(LAKE, 420));
  const smoke = createSmoke();
  floating.add(holder, shardMesh, drones.group, relics.group, beamMesh);
  root.add(cavern.group, dust, floating, smoke.object, ...bursts3d.map((burst) => burst.object));
  world.add(root, cavern.lake);

  // Uniforms shared by every solid in the gem.
  const look = {
    tint: { value: new THREE.Color() },
    glow: { value: new THREE.Color() },
    heart: { value: new THREE.Vector3(0, 0, -0.1) },
    heat: { value: 0 },
    weak: { value: weakLights() },
    water: { value: new THREE.Vector4() },
    rust: { value: 0 },
    veins: { value: 0 },
  };

  const shards = [];
  const bolts = []; // Storm Chisel lightning
  const sparksList = [];
  const labels = [];
  const rings = [];
  const debris = [];
  const beamGlow = createGlow(BEAM_HUE);
  const shots = []; // drones about to fire
  const beams = [];

  let width = 0, height = 0, cx = 0, cy = 0, R = 1, dpr = 1;
  let wallet = new THREE.Vector3();
  let book = null; // where finds fly to, on screen
  let shown = null; // the find being revealed, and its stone
  let crackHue;
  let gem, hue, gemShown, level;
  let gemMeshes = [];
  let time = 0;
  let even = 1; // evens out how bright each gem's inner light looks
  let squash = 0, shake = 0, flash = 0, flare = 0;
  const rayColor = new THREE.Color(); // of the light leaking past it
  const glowColor = new THREE.Color(); // of the light the gem gives off
  let wave = { x: 0.5, y: 0.5, age: 0, power: 0 }; // a shockwave that bends the view
  let sinceDraw = 0;
  let intro = 0; // seconds of "gem arrives" animation left
  let weaks = []; // a weak point on a flower also has the number of its `petal`
  let trait = {}, taste = null; // the gem's rules with any coating, and what the player has built up on it
  let wanted = 1; // weak points to show at once
  let stage = 0, dressed = false; // the look being worn, and whether it is up to date
  let rusted = 0; // how much rust shows; eases towards the combo
  let rustLumps = 0;
  let flower = null; // the petals' spots, on a Blooming gem
  let holes = []; // on a Hollow gem
  const mossSpots = new Map(); // by the patch's id
  let damage = 0; // what the cracks show; eases towards the real damage
  let damageGoal = 0;
  let fresh = 0; // flash on cracks that have just grown
  let bursts = 0; // crack bursts started so far
  let origins = []; // where each one started, if the player's hit caused it
  const tilt = { x: 0, y: 0, vx: 0, vy: 0 }; // a spring, pushed by hits

  // ---- Moving between the screen and the world ----

  const toWorld = (x, y, z = 0) => new THREE.Vector3((x - cx) / R, (cy - y) / R, z);
  const scratch = new THREE.Vector3();
  function toScreen(point) {
    scratch.copy(point).project(camera);
    return { x: (scratch.x + 1) * width / 2, y: (1 - scratch.y) * height / 2 };
  }
  const weakOnScreen = (weak) => toScreen(new THREE.Vector3(...weak.point).applyMatrix4(holder.matrixWorld));

  function resize(walletPoint) {
    const box = canvas.getBoundingClientRect();
    width = Math.max(1, box.width);
    height = Math.max(1, box.height);
    cx = width / 2;
    cy = height * 0.54; // leaves room for the lake
    R = Math.max(1, Math.min(width * 0.34, height * 0.275));
    // Make one world unit at the gem's depth exactly R pixels.
    camera.aspect = width / height;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(height / R / 2 / CAMERA_DISTANCE));
    camera.setViewOffset(width, height, 0, height / 2 - cy, width, height);
    camera.updateMatrixWorld();
    wallet = toWorld(walletPoint.x, walletPoint.y);
    quality.reset();
    const overlayRatio = Math.min(window.devicePixelRatio || 1, 2);
    overlay.width = Math.round(width * overlayRatio);
    overlay.height = Math.round(height * overlayRatio);
    ctx.setTransform(overlayRatio, 0, 0, overlayRatio, 0, 0);
  }

  const quality = createQuality(STEPS, ({ scale, reflect }) => {
    dpr = Math.min(window.devicePixelRatio || 1, 2) * scale;
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    bloom.resize(size.x, size.y);
    cavern.resize(size.x, size.y, reflect);
    smoke.uniforms.pixels.value = size.y;
  });

  // ---- The gem ----

  /** Show a gem, given its place in GEMS. */
  function setGem(index) {
    gemShown = index;
    gem = buildGem(index + 1);
    hue = GEMS[index].hue;
    look.tint.value.setHSL(hue / 360, 0.8, 0.6);
    look.glow.value.setHSL(((hue + 12) % 360) / 360, 0.9, 0.5);
    glowColor.setHSL(hue / 360, 0.95, 0.5);
    even = evenOut(glowColor);
    cavern.setHue(hue);
    dust.material.color.setHSL(hue / 360, 0.35, 0.75);
    clearCracks();
    setLevel(0);
  }

  const drawCracks = () => cracks.build(gem.levels[level], growCracks(gemShown + 1, origins));

  function clearCracks() {
    damage = damageGoal = fresh = bursts = 0;
    origins = [];
  }

  /** Start the next burst of cracks where the player hit, if it is due. */
  function crackAt(x, y, state) {
    const due = Math.min(CRACK_BURSTS, Math.ceil((1 - state.hp / maxHp(state)) * CRACK_BURSTS));
    fresh = 1;
    if (due <= bursts) return;
    bursts = due;
    const spot = surfaceAt(x, y);
    if (!spot) return;
    origins[due - 1] = [spot[0], spot[1]];
    drawCracks();
  }

  /** The gem's surface under a screen point, in the gem's own space. */
  function surfaceAt(x, y) {
    const inverse = holder.matrixWorld.clone().invert();
    const eye = camera.position.clone().applyMatrix4(inverse);
    const ray = toWorld(x, y).applyMatrix4(inverse).sub(eye);
    let z = 0.5;
    let hit = null;
    for (let i = 0; i < 4; i++) { // settles quickly, as the ray is nearly straight
      const t = (z - eye.z) / ray.z;
      hit = frontHit(gem.levels[level], eye.x + ray.x * t, eye.y + ray.y * t);
      if (!hit) return null;
      z = hit.point[2];
    }
    return hit.point;
  }

  function setLevel(next) {
    level = next;
    gemMeshes.forEach(dispose);
    gemMeshes = gem.levels[level].map((solid) => crystalMesh(solid, look, null, true));
    holder.add(...gemMeshes);
    drawCracks();
    looks.setLevel(gem.levels[level]);
    openHoles();
    // Move anything whose surface has just gone.
    const gone = ({ point: [x, y, z] }) => {
      const under = frontHit(gem.levels[level], x, y);
      return !under || Math.abs(under.point[2] - z) > 0.02;
    };
    if (flower?.some(gone)) newFlower();
    else if (!flower) weaks.forEach((weak, i) => { if (gone(weak)) moveWeakPoint(i); });
    for (const [id, spot] of mossSpots) if (gone(spot)) mossSpots.delete(id); // `match` finds it a new place
  }

  function openHoles() { holes = trait.hole ? holeSpots(gem, level) : []; }

  const moveWeakPoint = (i) => { weaks[i] = newWeakPoint(weaks[i]); };

  function resetWeakPoints() {
    weaks = [];
    if (trait.petals) { newFlower(); return; }
    flower = null;
    while (weaks.length < wanted) weaks.push(newWeakPoint());
  }

  /** The petals open somewhere else. Which ones have been hit is up to the rules. */
  function newFlower() {
    flower = flowerSpots(gem.levels[level], Math.random, holes);
    weaks = [];
    // Moss under a petal could not be tapped. `match` finds it a new place.
    for (const [id, spot] of mossSpots) if (flower.some((petal) => near(petal, spot) < MOSS_GAP)) mossSpots.delete(id);
    lightPetals();
  }

  /** The next petals to hit are the weak points. */
  function lightPetals() {
    const next = [0, 1, 2, 3, 4].filter((petal) => !taste.petals[petal]).slice(0, wanted);
    if (next.length === weaks.length && next.every((petal, i) => weaks[i].petal === petal)) return;
    weaks = next.map((petal) => weaks.find((weak) => weak.petal === petal)
      ?? { point: flower[petal].point, petal, age: 0, spin: rand(0, TAU) });
  }

  const near = (a, b) => Math.hypot(a.point[0] - b.point[0], a.point[1] - b.point[1]);

  function nearestWeakPoint(x, y) {
    let best = { index: 0, distance: Infinity };
    weaks.forEach((weak, index) => {
      const p = weakOnScreen(weak);
      const distance = Math.hypot(x - p.x, y - p.y);
      if (distance < best.distance) best = { index, distance };
    });
    return best;
  }

  /** A spot facing the player, with solid gem all around it, away from the current ones. */
  function newWeakPoint(from = null) {
    const solids = gem.levels[level];
    let fallback = null;
    if (Math.random() < (trait.near ?? 0)) {
      const spot = holePoint(solids, holes, from, weaks.filter((weak) => weak !== from), Math.random);
      if (spot) return { ...spot, age: 0, spin: rand(0, TAU) };
    }
    for (let tries = 0; tries < 80; tries++) {
      const a = rand(0, TAU);
      const r = rand(0.12, 0.7);
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      const hit = frontHit(solids, x, y);
      if (!hit || hit.normal[2] < 0.2) continue;
      const spot = { point: hit.point, age: 0, spin: rand(0, TAU) };
      if ([...mossSpots.values()].some((moss) => near(spot, moss) < MOSS_GAP)) continue;
      fallback ??= spot;
      if (weaks.some((weak) => near(spot, weak) < 0.4)) continue;
      const around = [[0.09, 0], [-0.09, 0], [0, 0.09], [0, -0.09]].map(([dx, dy]) => frontHit(solids, x + dx, y + dy));
      if (around.some((h) => !h || h.point[2] - hit.point[2] > 0.12)) continue;
      return spot;
    }
    return fallback ?? { point: [0, 0, 0.5], age: 0, spin: 0 };
  }

  const weakRadius = () => Math.max(24, R * 0.15);

  const holeRadius = () => weakRadius() * 1.4;
  const mossRadius = () => weakRadius() * 1.25;

  /** What is under this point: null (missed), or how to tell the rules about the tap. */
  function hitTest(x, y) {
    if (Math.hypot(x - cx, y - cy) > R * 1.08) return null;
    const { index, distance } = nearestWeakPoint(x, y);
    const weak = distance <= weakRadius() * 1.25;
    const reach = (spot) => {
      const p = weakOnScreen(spot);
      return Math.hypot(x - p.x, y - p.y);
    };
    let moss = null, closest = mossRadius();
    for (const [id, spot] of weak ? [] : mossSpots) {
      if (reach(spot) <= closest) { moss = id; closest = reach(spot); }
    }
    return { weak, point: weaks[index]?.petal ?? index, hole: holes.some((hole) => reach(hole) <= holeRadius()), moss };
  }

  // ---- Effects ----

  function sparks(x, y, count, speed, sparkHue = hue) {
    const n = calmQuery.matches ? Math.ceil(count / 4) : count;
    for (let i = 0; i < n; i++) {
      if (sparksList.length >= MAX_SPARKS) sparksList.shift();
      const a = rand(0, TAU);
      const v = speed * rand(0.25, 1);
      sparksList.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: rand(0.25, 0.6), size: rand(1, 2.4), hue: sparkHue });
    }
  }

  let nextBurst = 0;
  /** Light up the cave, ripple the lake and throw sparks for an event at a point on the screen. */
  function strike(type, x, y, { color = glowColor, dull = false } = {}) {
    const at = toWorld(x, y, 0.55);
    const result = cavern.hit(type, at, color, calmQuery.matches);
    bursts3d[nextBurst].start(at, color, result.sparks * (dull ? 0.4 : 1));
    nextBurst = (nextBurst + 1) % BURSTS;
    if (!result.wave) return;
    wave = { x: x / width, y: 1 - y / height, age: 0, power: result.wave };
  }

  // Shards pop out, fall for a moment, then fly to the wallet.
  function throwShards(x, y, count, speed) {
    const n = calmQuery.matches ? Math.ceil(count / 3) : count;
    for (let i = 0; i < n; i++) {
      if (shards.length >= MAX_SHARDS) shards.shift();
      const a = rand(0, Math.PI);
      const v = speed * rand(0.4, 1);
      shards.push({
        at: toWorld(x, y, 0.7),
        v: new THREE.Vector3(Math.cos(a) * v, Math.sin(a) * v, rand(-0.2, 1.4)),
        turn: new THREE.Euler(rand(0, TAU), rand(0, TAU), 0),
        spin: [rand(-9, 9), rand(-9, 9)],
        age: 0, life: rand(0.9, 1.3), size: rand(4, 9) / R,
        color: new THREE.Color().setHSL((((hue + rand(-14, 14)) % 360) + 360) % 360 / 360, 0.7, rand(0.5, 0.75)),
      });
    }
  }

  function throwDebris(solids, speed) {
    // Light crosses less crystal in a small piece, so tint it more strongly.
    const small = {
      ...look,
      tint: { value: look.tint.value.clone().multiply(look.tint.value).multiply(look.tint.value) },
      weak: { value: weakLights() },
      water: { value: new THREE.Vector4() },
      heart: { value: new THREE.Vector3() },
      heat: { value: 0.2 },
    };
    for (const solid of solids) {
      if (debris.length >= MAX_DEBRIS) dispose(debris.shift().mesh);
      const c = centerOf(solid);
      const mesh = crystalMesh(moveSolid(solid, c.map((v) => -v)), small, null, true);
      mesh.position.fromArray(c).applyMatrix4(holder.matrixWorld);
      mesh.quaternion.copy(holder.quaternion);
      root.add(mesh);
      const out = new THREE.Vector3(...c).setZ(Math.max(0, c[2]) * 0.6).normalize();
      debris.push({
        mesh, age: 0,
        v: out.multiplyScalar(speed * rand(0.6, 1.3)).add(new THREE.Vector3(rand(-0.4, 0.4), rand(0.5, 1.4), rand(-0.3, 0.5))),
        axis: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(),
        spin: rand(2, 7),
      });
    }
  }

  function label(x, y, text, size, color, life = 0.8, delay = 0) {
    if (labels.length >= MAX_LABELS) labels.shift();
    labels.push({ x: x + rand(-12, 12), y, text, size, color, life, age: -delay });
  }

  const ring = (x, y, size, life, ringHue = hue) => rings.push({ x, y, size, life, hue: ringHue, age: 0 });

  /** Fire drone `i` at a spot on its side of the gem. */
  function fire(i) {
    if (!holder.visible || !drones.ready(i)) return;
    const from = drones.muzzle(i);
    const side = Math.atan2(from.y, from.x) + rand(-0.35, 0.35);
    // Aim well inside, and closer to the middle if there is a gap there.
    for (let reach = rand(0.5, 0.75); reach > 0.05; reach -= 0.12) {
      const hit = frontHit(gem.levels[level], Math.cos(side) * reach, Math.sin(side) * reach);
      if (!hit) continue;
      const beam = { drone: i, spot: new THREE.Vector3(...hit.point), age: 0 };
      // A mirrored gem throws the beam back out at an angle.
      if (tasteOf(gemShown)?.drone < 1) beam.bounce = side + rand(0.35, 0.8) * (Math.random() < 0.5 ? -1 : 1);
      beams.push(beam);
      drones.kick(i);
      const p = beamTarget(beam);
      sparks(p.x, p.y, 4, R * 1.3, BEAM_HUE);
      return;
    }
  }

  // The spot stays on the gem as it sways.
  const beamTarget = (beam) => toScreen(beam.spot.clone().applyMatrix4(holder.matrixWorld));

  /** React to one game event. `at` is where the player tapped, if they did. */
  function play(event, state, at) {
    match(state);
    const x = at?.x ?? cx + rand(-0.4, 0.4) * R;
    const y = at?.y ?? cy + rand(-0.4, 0.4) * R;
    const resisted = event.scale < 1;
    switch (event.type) {
      case 'tap': {
        squash = Math.min(1, squash + (event.weak ? 0.9 : 0.45));
        const push = (event.weak ? 2.4 : 1.1) * (calmQuery.matches ? 0.3 : 1);
        tilt.vx += ((y - cy) / R) * push;
        tilt.vy += ((x - cx) / R) * push;
        if (at) crackAt(x, y, state);
        if (event.point !== null) {
          const weak = flower ? weaks.find(({ petal }) => petal === event.point) : weaks[event.point];
          if (event.held && weak) weak.age = 0.18; // it stays, with its time renewed
          else if (!flower) moveWeakPoint(event.point);
        }
        if (event.weak) {
          relics.kick('twin');
          relics.kick('glass');
          shake = Math.max(shake, 0.3);
          flare = 1;
          ring(x, y, R * 0.55, 0.35, 45);
          strike('weak', x, y, { color: AMBER, dull: resisted });
          throwShards(x, y, 7, 2.4);
          label(x, y - 18, formatNumber(event.damage), resisted ? 24 : 30, resisted ? RESIST_COLOR : '#ffd98a');

        } else {
          strike('tap', x, y, { color: isHiding(state) ? cracks.uniforms.glow.value : glowColor, dull: resisted });
          throwShards(x, y, resisted ? 1 : 2, 1.8);
          label(x, y - 14, formatNumber(event.damage), resisted ? 16 : 19, resisted ? RESIST_COLOR : '#eef3ee');
        }
        break;
      }
      case 'lightning': {
        // It leaves the weak point where it is, so it never spoils the player's aim.
        const to = weakOnScreen(weaks[0]);
        // It leaps from the Storm Chisel circling the gem.
        relics.kick('storm');
        bolts.push({ path: jagged(toScreen(relics.center('storm')), to), age: 0 });
        flare = 1;
        shake = Math.max(shake, 0.25);
        ring(to.x, to.y, R * 0.45, 0.35, 45);
        strike('weak', to.x, to.y, { color: AMBER, dull: resisted });
        throwShards(to.x, to.y, 5, 2.2);
        label(to.x, to.y - 18, formatNumber(event.damage), resisted ? 21 : 26, resisted ? RESIST_COLOR : '#ffd98a');
        break;
      }
      case 'drone': {
        relics.kick('hive');
        relics.kick('echo');
        const count = Math.min(state.upgrades.drone, MAX_DRONES);
        // A quick ripple around the ring reads better than one flash.
        for (let i = 0; i < count; i++) shots.push({ drone: i, wait: (i / count) * 0.2 });
        throwShards(cx + rand(-0.6, 0.6) * R, cy + R * 0.3, 1, 1.5);
        label(cx + R * 0.5, cy - R * 0.55, formatNumber(event.damage), event.scale > 1 ? 21 : 15, event.scale > 1 ? '#a8e4ff' : resisted ? RESIST_COLOR : '#a9c4bf');
        break;
      }
      case 'burst': {
        const spots = (event.from === 'moss' ? [mossSpots.get(event.id)] : event.from === 'petal' ? [flower?.[event.id]] : flower ?? []).filter(Boolean);
        const big = event.from !== 'petal';
        const from = { x: cx, y: cy };
        if (spots.length) {
          const seen = spots.map(weakOnScreen);
          for (const axis of ['x', 'y']) from[axis] = seen.reduce((sum, p) => sum + p[axis], 0) / seen.length;
        }
        ring(from.x, from.y, R * (big ? 0.8 : 0.5), 0.5);
        strike('burst', from.x, from.y, { dull: resisted && !trait.soften });
        throwShards(from.x, from.y, big ? 14 : 8, 3);
        label(from.x, from.y - 34, formatNumber(event.damage), big ? 34 : 27, hsl(tasteHue(event.from === 'moss' ? 'overgrown' : 'blooming'), 85, 84), 1);
        shake = Math.max(shake, 0.4);
        flare = 1;
        if (event.from === 'petals' || event.done) newFlower();
        break;
      }
      case 'echo':
        ring(x, y, R * 0.8, 0.45);
        label(x + R * 0.2, y + 8, formatNumber(event.damage), 20, '#ffe9bd', 0.7, 0.08);
        break;
      case 'rust':
        rustLumps += 1;
        if (rustLumps % 2) label(cx - R * 0.5, cy + R * 0.35, formatNumber(event.damage), 15, '#e0a088');
        break;
      case 'wound':
        for (const size of [1.3, 1.7]) ring(cx, cy, R * size, 0.6);
        flash = Math.max(flash, 0.3);
        break;
      case 'fracture':
        if (event.level > level) {
          for (let i = level; i < event.level; i++) throwDebris(gem.chunks[i], 1.6);
          setLevel(event.level);
        }
        ring(cx, cy, R * 1.7, 0.5);
        strike('fracture', cx, cy);
        throwShards(cx, cy, 18, 3.2);
        flash = Math.max(flash, 0.4);
        shake = Math.max(shake, 0.6);
        flare = 1;
        break;
      case 'break':
        throwDebris(breakUp(gem.levels[level], calmQuery.matches ? 10 : 20), 2.6);
        ring(cx, cy, R * 2.6, 0.7);
        strike('break', cx, cy);
        if (!calmQuery.matches) smoke.start(new THREE.Vector3(0, LAKE + 0.3, 0), look.glow.value.clone().multiplyScalar(0.3), 0.7);
        throwShards(cx, cy, event.quick ? 80 : 45, 4);
        if (event.quick) {
          ring(cx, cy, R * 1.8, 0.9, 45);
          label(cx, cy + R * 0.5, `Quick break: +${formatNumber(event.shards)} shards`, 26, '#ffd98a', 1.6);
        }
        if (event.mastery !== null) {
          ring(cx, cy, R * 3.4, 1.2);
          ring(cx, cy, R * 1.6, 1);
          throwShards(cx, cy, 35, 5);
        }
        flash = 1;
        shake = 1;
        break;
      case 'leak':
        ring(cx, cy, R * 1.25, 0.9, leakHue(hue));
        sparks(cx, cy, 24, R * 2, leakHue(hue));
        break;
      case 'find':
        endReveal();
        shown = { gem: event.gem, stone: createStone(event.gem) };
        root.add(shown.stone.group);
        ring(cx, cy, R * 3.4, 1.4);
        break;
      case 'spawn':
        arrive();
        break;
    }
  }

  const isHiding = (state) => state.hiding[state.gem];

  function endReveal() {
    shown?.stone.dispose();
    shown = null;
  }

  /** How far a reveal has got: seconds so far, brightness, and the flight to the book. */
  function revealProgress(state) {
    const seconds = HUNT.revealSeconds - state.respawn;
    const flight = smooth(clamp(1 - state.respawn / HUNT.flySeconds, 0, 1));
    return { seconds, flight, light: smooth(clamp((seconds - 0.5) / 0.6, 0, 1)) * (1 - flight) };
  }

  /** The stone hangs where its shell was, lights up, then flies to the book. */
  function poseStone(state) {
    if (!shown) return;
    if (!state.reveal) { endReveal(); return; }
    const calm = calmQuery.matches;
    const { stone } = shown;
    const { seconds, flight, light } = revealProgress(state);
    stone.pose(time, calm);
    stone.light(0.06 + 0.34 * light);
    if (calm) {
      stone.fade(clamp(seconds / 0.6, 0, 1) * (1 - flight));
      stone.group.scale.setScalar(STONE_SIZE);
      return;
    }
    stone.group.scale.setScalar(STONE_SIZE * (1 - 0.88 * flight) * (1 + Math.sin(time * 3) * 0.015));
    stone.group.position.copy(toWorld(book?.x ?? width - 40, book?.y ?? 40)).multiplyScalar(flight);
    stone.group.position.y += Math.sin(flight * Math.PI) * 0.25;
  }

  function arrive() {
    intro = 0.45;
    tilt.x = tilt.y = tilt.vx = tilt.vy = 0;
    clearCracks();
    dressed = false;
    mossSpots.clear();
    setLevel(0);
    resetWeakPoints();
  }

  /**
   * The gem is back in view after the machine used the canvas. `replaced`
   * means the gem was broken meanwhile, so its cracks are out of date.
   */
  function resume(replaced) {
    for (const list of [shards, sparksList, labels, rings, shots, beams, bolts]) list.length = 0;
    prune(debris, () => false, (d) => dispose(d.mesh));
    squash = shake = flash = flare = wave.power = 0;
    cavern.settle();
    smoke.stop();
    for (const burst of bursts3d) burst.stop();
    if (replaced) arrive();
    quality.refresh();
  }

  /** Catch up with the gem, its taste, the coating and the relics. */
  function match(state) {
    const before = trait;
    trait = rules(state);
    taste = state.taste;
    wanted = derive(state).weakPoints; // Twin Fault adds one
    if (state.gem !== gemShown) {
      mossSpots.clear();
      flower = null;
      weaks = [];
      setGem(state.gem);
      dressed = false;
      intro = 0.45;
      tilt.x = tilt.y = tilt.vx = tilt.vy = 0;
    } else if (trait !== before) { // a coating went on or wore off, or mastery grew
      if (Boolean(before.hole) !== Boolean(trait.hole)) openHoles();
      if (flower && !trait.petals) { flower = null; weaks = []; }
    }
    // A new look waits for the next copy, but erased progress shows at once.
    const next = lookAt(state.gems[state.gem].best);
    if (next < stage || (!dressed && state.respawn <= 0)) {
      stage = next;
      dressed = true;
      look.veins.value = stage >= 1 ? 1 : 0;
      looks.setGem(gem, state.gem, stage);
      looks.setLevel(gem.levels[level]);
    }
    if (flower) lightPetals();
    else if (trait.petals || weaks.length !== wanted) resetWeakPoints();
    // Patches can grow while the gem is out of sight, so follow the state, not events.
    for (const { id } of taste.moss) {
      if (!mossSpots.has(id)) mossSpots.set(id, { ...mossSpot(gem.levels[level], [...(flower ?? weaks), ...mossSpots.values()], Math.random), since: time, shape: rand(0, TAU) });
    }
  }

  /** Returns the weak points that faded before the player hit them. */
  function update(dt, elapsed = dt) {
    const lapsed = [];
    time += dt;
    quality.measure(elapsed);
    squash *= Math.exp(-dt * 13);
    shake *= Math.exp(-dt * 7);
    flash *= Math.exp(-dt * 6);
    flare *= Math.exp(-dt * 4);
    fresh *= Math.exp(-dt * 2.2);
    damage += (damageGoal - damage) * (1 - Math.exp(-dt * 9));
    intro = Math.max(0, intro - dt);
    sinceDraw += dt;
    wave.age += dt;
    wave.power *= Math.exp(-dt * 3.2);
    cavern.update(dt);
    smoke.update(dt);
    for (const burst of bursts3d) burst.update(dt);
    weaks.forEach((weak, i) => {
      weak.age += dt;
      if (weak.age <= WEAK_LIFETIME) return;
      lapsed.push(weak.petal ?? i);
      if (!flower) moveWeakPoint(i);
    });
    if (flower && lapsed.length) resetWeakPoints();

    for (const [angle, speed] of [['x', 'vx'], ['y', 'vy']]) {
      tilt[speed] += (-90 * tilt[angle] - 9 * tilt[speed]) * dt;
      tilt[angle] = clamp(tilt[angle] + tilt[speed] * dt, -0.3, 0.3);
    }
    poseGem();

    for (const s of shards) {
      s.age += dt;
      s.turn.x += s.spin[0] * dt;
      s.turn.y += s.spin[1] * dt;
      if (s.age > s.life * 0.5) {
        s.at.lerp(wallet, 1 - Math.exp(-dt * (4 + 22 * (s.age / s.life - 0.5))));
      } else {
        s.v.y -= 4.5 * dt;
        s.at.addScaledVector(s.v, dt);
      }
    }
    for (const s of sparksList) {
      s.age += dt;
      s.vy += 350 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    for (const d of debris) {
      d.age += dt;
      d.v.y -= 5.5 * dt;
      d.mesh.position.addScaledVector(d.v, dt);
      d.mesh.rotateOnWorldAxis(d.axis, d.spin * dt);
      d.mesh.scale.setScalar(clamp((DEBRIS_LIFETIME - d.age) / 0.5, 0.01, 1));
      const { x, y, z } = d.mesh.position;
      if (!d.wet && y < LAKE) {
        d.wet = true;
        cavern.splash(x, z, calmQuery.matches ? 0.15 : 0.6);
        d.v.multiplyScalar(0.35);
      }
      if (y < LAKE - 0.4) d.mesh.visible = false; // or the lake would reflect it
    }
    for (const shot of shots) {
      shot.wait -= dt;
      if (shot.wait <= 0) fire(shot.drone);
    }
    prune(shots, (s) => s.wait > 0);
    for (const list of [labels, rings, beams, bolts]) for (const item of list) item.age += dt;
    prune(shards, (p) => p.age < p.life);
    prune(sparksList, (p) => p.age < p.life);
    prune(debris, (d) => d.age < DEBRIS_LIFETIME, (d) => dispose(d.mesh));
    prune(labels, (l) => l.age < l.life);
    prune(rings, (r) => r.age < r.life);
    prune(bolts, (b) => b.age < BOLT_LIFETIME);
    prune(beams, (b) => b.age < BEAM_LIFETIME + BEAM_COOLDOWN);
    return lapsed;
  }

  function poseGem() {
    const sway = calmQuery.matches ? 0.3 : 1;
    const progress = 1 - intro / 0.45;
    const pop = intro > 0 ? 1 + 2.7 * (progress - 1) ** 3 + 1.7 * (progress - 1) ** 2 : 1;
    const scale = Math.max(0.01, pop * (1 + Math.sin(time * 1.6) * 0.008));
    holder.rotation.set(
      0.1 + Math.sin(time * 0.37) * 0.09 * sway + tilt.x,
      Math.sin(time * 0.5) * 0.3 * sway + tilt.y,
      Math.sin(time * 0.7) * 0.02 * sway,
    );
    holder.scale.set(scale * (1 + squash * 0.045), scale * (1 - squash * 0.06), scale);
    holder.updateMatrixWorld();
  }

  // ---- Drawing ----

  const weakStrength = (weak) => clamp(weak.age / 0.18, 0, 1) * clamp((WEAK_LIFETIME - weak.age) / 0.4, 0, 1);

  function drawWorld(state, showWeak) {
    const heat = state.fracture / FRACTURES.length;
    const pulse = 0.75 + Math.sin(time * (3 + heat * 5)) * 0.25;
    const real = 1 - state.hp / maxHp(state);
    if (real === 0 && bursts > 0) { // progress was erased
      clearCracks();
      drawCracks();
    }
    if (bursts === 0 && real > 0) damage = real; // a loaded game starts cracked
    damageGoal = real;
    bursts = Math.max(bursts, Math.ceil(real * CRACK_BURSTS));
    holder.visible = state.respawn <= 0;
    look.heat.value = (0.22 + damage * 0.5 * pulse + flare * 0.5 + squash * 0.15) * even;
    look.weak.value.forEach((light, i) => {
      if (showWeak && weaks[i]) light.set(...weaks[i].point, weakStrength(weaks[i]) * 0.9);
      else light.w = 0;
    });
    const high = trait.high ?? 1;
    const share = trait.cycle ? (tideAt(trait, taste.tide) - trait.low) / (high - trait.low) : 0;
    look.water.value.set(-0.75 + 1.4 * share, trait.cycle ? 1 : 0, calmQuery.matches ? 0 : 1, time % 1000);
    const corroded = trait.rust ? 0.15 + 0.85 * (state.combo / derive(state).comboMax) : 0;
    rusted += ((state.combo > 0 ? corroded : 0) - rusted) * (1 - Math.exp(-sinceDraw * 2));
    look.rust.value = trait.rust && rusted > 0.01 ? rusted : 0;
    // A gem hiding a find leaks another colour, kept dimmer so it does not turn white.
    const leaking = isHiding(state);
    const nextHue = leaking ? leakHue(hue) : (hue + 20) % 360;
    if (nextHue !== crackHue) {
      crackHue = nextHue;
      cracks.uniforms.glow.value.setHSL(crackHue / 360, 0.95, leaking ? 0.55 : 0.62);
    }
    const heatNow = clamp((damage - 0.45) * 1.3, 0, 0.7) * pulse + flare * 0.15;
    cracks.uniforms.damage.value = damage;
    cracks.uniforms.heat.value = leaking ? 0.25 + heatNow * 0.6 : heatNow;
    cracks.uniforms.fresh.value = leaking ? fresh * 0.6 : fresh;
    poseStone(state);

    // A hiding gem gives nothing away until its cracks can be seen.
    rayColor.copy(glowColor);
    if (leaking) rayColor.lerp(cracks.uniforms.glow.value, smooth(clamp((damage - 0.03) / 0.12, 0, 1)));
    cavern.light({
      dt: sinceDraw, damage, beat: calmQuery.matches ? 1 : pulse, here: holder.visible,
      rayColor,
      extra: shown ? revealProgress(state).light * 0.25 : 0,
    });
    sinceDraw = 0;
    drones.light(rayColor, holder.visible ? (1.2 + damage * 1.6 * (calmQuery.matches ? 1 : pulse)) * even : 0.1);
    dust.rotation.y = time * 0.02;
    dust.position.y = Math.sin(time * 0.1) * 0.2;

    const upgraded = drones.pose(state.upgrades.drone, time, clamp(state.droneTimer, 0, 1), cx / R, calmQuery.matches, dronesAt(state, state.gem));
    for (const i of upgraded) {
      const p = toScreen(drones.center(i));
      ring(p.x, p.y, R * 0.35, 0.5, BEAM_HUE);
      sparks(p.x, p.y, 14, R * 1.6, BEAM_HUE);
    }

    // Storm Chisel brightens as it charges, and Echo Engine sleeps without a combo.
    const power = (id) => {
      if (id === 'storm') return Math.min(1, state.taps / (RELIC_RULES.stormTaps - 1));
      if (id === 'echo') return state.combo > 0 ? 1 : 0;
      return 0.75;
    };
    for (const id of relics.pose(state.equipped, time, power, calmQuery.matches)) {
      relics.kick(id);
      const p = toScreen(relics.center(id));
      ring(p.x, p.y, R * 0.5, 0.6, RELIC_HUES[id]);
      sparks(p.x, p.y, 24, R * 2, RELIC_HUES[id]);
    }

    const pose = drawWorld.pose ??= new THREE.Object3D();
    shards.forEach((s, i) => {
      pose.position.copy(s.at);
      pose.rotation.copy(s.turn);
      pose.scale.setScalar(s.size * (s.age > s.life * 0.8 ? 0.7 : 1));
      pose.updateMatrix();
      shardMesh.setMatrixAt(i, pose.matrix);
      shardMesh.setColorAt(i, s.color);
    });
    shardMesh.count = shards.length;
    shardMesh.instanceMatrix.needsUpdate = true;
    if (shardMesh.instanceColor) shardMesh.instanceColor.needsUpdate = true;
    looks.pose(time, calmQuery.matches);
    placeBeams();
    render();
  }

  function render(show = true) {
    const { glow } = quality.step;
    bloom.uniforms.wave.value.set(wave.x, wave.y, wave.age * 0.9, wave.power);
    bloom.uniforms.split.value = calmQuery.matches ? 0 : 0.001;
    bloom.uniforms.time.value = time % 10;
    cavern.reflect(renderer, world, camera, root, floating);
    renderer.setRenderTarget(bloom.picture);
    renderer.render(world, camera);
    bloom.finish(show, glow);
  }

  const beamPose = new THREE.Object3D(), beamColor = new THREE.Color(), along = new THREE.Vector3(), ahead = new THREE.Vector3(0, 0, 1);
  /** Lay a laser from each drone that is firing, and its bounce off a mirrored gem. */
  function placeBeams() {
    let n = 0;
    const lay = (from, to, thick, light) => {
      along.copy(to).sub(from);
      const length = along.length() || 1;
      beamPose.position.copy(from).addScaledVector(along, 0.5);
      beamPose.quaternion.setFromUnitVectors(ahead, along.divideScalar(length));
      beamPose.scale.set(thick, thick, length);
      beamPose.updateMatrix();
      beamMesh.setMatrixAt(n, beamPose.matrix);
      beamMesh.setColorAt(n++, beamColor.setScalar(light));
    };
    for (const beam of holder.visible ? beams : []) {
      if (beam.age >= BEAM_LIFETIME || n > MAX_DRONES * 2 - 2) continue;
      const power = 1 - (beam.age / BEAM_LIFETIME) ** 2;
      const to = beam.spot.clone().applyMatrix4(holder.matrixWorld);
      lay(drones.muzzle(beam.drone), to, 0.006 + power * 0.007, power);
      if (beam.bounce === undefined) continue;
      const out = new THREE.Vector3(Math.cos(beam.bounce), Math.sin(beam.bounce), 0.2).multiplyScalar(1.1).add(to);
      lay(to, out, 0.008, power * 0.35);
    }
    beamMesh.count = n;
    beamMesh.instanceMatrix.needsUpdate = true;
    if (beamMesh.instanceColor) beamMesh.instanceColor.needsUpdate = true;
  }

  function drawWeakPoint(weak) {
    const { x, y } = weakOnScreen(weak);
    const r = weakRadius();
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = weakStrength(weak);
    // Shade around it first, so it stands out on yellow gems too.
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.5);
    shade.addColorStop(0, 'rgba(30, 14, 2, 0.35)');
    shade.addColorStop(0.65, 'rgba(30, 14, 2, 0.5)');
    shade.addColorStop(1, 'rgba(30, 14, 2, 0)');
    ctx.fillStyle = shade;
    ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.4);
    glow.addColorStop(0, 'rgba(255, 236, 180, 0.9)');
    glow.addColorStop(0.3, 'rgba(255, 190, 90, 0.42)');
    glow.addColorStop(1, 'rgba(255, 160, 60, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);
    ctx.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.rotate(weak.spin);
    tracePath(ctx, [[-r * 0.7, -r * 0.1], [-r * 0.2, r * 0.14], [r * 0.08, -r * 0.2], [r * 0.7, r * 0.12]], false);
    ctx.strokeStyle = '#fffbe9';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    // The ring runs down to show how long the weak point will last. A dark
    // line behind it keeps it readable on pale gems.
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - weak.age / WEAK_LIFETIME));
    ctx.strokeStyle = 'rgba(30, 18, 4, 0.55)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 226, 160, 0.95)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  /** A lit cavity where a piece broke off. */
  function drawHole(hole) {
    const { x, y } = weakOnScreen(hole);
    const r = holeRadius();
    ctx.save();
    ctx.translate(x, y);
    const deep = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    deep.addColorStop(0, hsl(hue, 90, 78, 0.55));
    deep.addColorStop(0.45, hsl(hue, 80, 30, 0.6));
    deep.addColorStop(0.85, 'rgba(4, 10, 10, 0.72)');
    deep.addColorStop(1, 'rgba(4, 10, 10, 0)');
    // A broken edge, the same each time it is drawn.
    const edge = Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * TAU, reach = r * (0.86 + 0.14 * Math.sin(i * 2.4 + hole.point[0] * 9));
      return [Math.cos(a) * reach, Math.sin(a) * reach];
    });
    tracePath(ctx, edge, true);
    ctx.fillStyle = deep;
    ctx.fill();
    ctx.strokeStyle = hsl(tasteHue('hollow'), 85, 82, 0.6);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  /** The petals around the weak point: hit ones are filled, later ones are outlines. */
  function drawFlower() {
    const spots = flower.map(weakOnScreen);
    const mid = { x: spots.reduce((sum, p) => sum + p.x, 0) / 5, y: spots.reduce((sum, p) => sum + p.y, 0) / 5 };
    const r = weakRadius(), petalHue = tasteHue('blooming');
    spots.forEach((p, petal) => {
      if (weaks.some((weak) => weak.petal === petal)) return;
      const hit = taste.petals[petal];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.y - mid.y, p.x - mid.x));
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.quadraticCurveTo(-r * 0.1, -r * 0.95, r * 0.85, 0);
      ctx.quadraticCurveTo(-r * 0.1, r * 0.95, -r, 0);
      ctx.fillStyle = hit ? hsl(petalHue, 90, 80, 0.75) : 'rgba(20, 6, 14, 0.35)';
      ctx.fill();
      ctx.strokeStyle = hsl(petalHue, 90, 88, hit ? 0.95 : 0.55);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    });
  }

  /** A patch of moss, smaller and ragged once it has been tapped. */
  function drawMoss({ id, hits }) {
    const spot = mossSpots.get(id);
    if (!spot) return;
    const { x, y } = weakOnScreen(spot);
    const grown = calmQuery.matches ? 1 : smooth(clamp((time - spot.since) / 0.5, 0, 1));
    const r = mossRadius() * grown * (hits ? 0.78 : 1);
    const blob = (scale, rough) => Array.from({ length: 22 }, (_, i) => {
      const a = (i / 22) * TAU;
      const reach = r * scale * (1 - rough + rough * Math.sin(a * 5 + spot.shape) * Math.cos(a * 3 - spot.shape * 2));
      return [Math.cos(a) * reach, Math.sin(a) * reach];
    });
    ctx.save();
    ctx.translate(x, y);
    ctx.lineJoin = 'round';
    tracePath(ctx, blob(1, hits ? 0.26 : 0.12), true);
    ctx.fillStyle = 'rgba(28, 58, 24, 0.94)';
    ctx.fill();
    ctx.strokeStyle = '#c9e8a4';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#5f9440';
    for (let i = 0; i < (hits ? 7 : 14); i++) { // tufts
      const a = i * 2.4 + spot.shape, reach = r * 0.72 * Math.sqrt((i + 0.5) / 14);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * reach, Math.sin(a) * reach, r * 0.11, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  /** The ring that fills as the engine is wound, then spins and runs down. */
  function drawWinding() {
    const rushing = taste.rush > 0;
    const share = rushing ? taste.rush / trait.rush : taste.wind / trait.winds;
    const r = R * 1.12, start = -Math.PI / 2, ringHue = tasteHue('wound');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.strokeStyle = 'rgba(12, 10, 24, 0.55)';
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r, start, start + TAU * share);
    ctx.strokeStyle = hsl(ringHue, 90, rushing ? 86 : 72, rushing ? 1 : 0.85);
    ctx.lineWidth = 5;
    ctx.stroke();
    // Teeth: one for each weak point needed.
    if (rushing && !calmQuery.matches) ctx.rotate(time * 5);
    for (let i = 0; i < trait.winds; i++) {
      ctx.rotate(TAU / trait.winds);
      ctx.fillStyle = hsl(ringHue, 80, 80, rushing ? 0.95 : 0.4);
      ctx.fillRect(-1.5, -r - (rushing ? 11 : 7), 3, rushing ? 8 : 5);
    }
    ctx.restore();
  }

  /** How many more hits a sticky point will take: a mark for each, below its ring. */
  function drawMarks(weak, index) {
    const { x, y } = weakOnScreen(weak);
    const r = weakRadius();
    const left = trait.stick.length - taste.stick[weak.petal ?? index];
    trait.stick.forEach((_, i) => {
      ctx.beginPath();
      ctx.arc(x + (i - 1) * r * 0.5, y + r * 1.45, r * 0.16, 0, TAU);
      ctx.fillStyle = i < left ? '#ffe2a0' : 'rgba(30, 18, 4, 0.55)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(30, 18, 4, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
  }

  /** The hot spot where a laser lands. */
  function drawBeam(beam) {
    const to = beamTarget(beam);
    const heat = 1 - beam.age / (BEAM_LIFETIME + BEAM_COOLDOWN);
    const spot = (radius, strength) => {
      ctx.globalAlpha = strength;
      ctx.drawImage(beamGlow, to.x - radius, to.y - radius, radius * 2, radius * 2);
      ctx.globalAlpha = 1;
    };
    spot(R * 0.055, heat * heat * 0.9);
    if (beam.age >= BEAM_LIFETIME) return;

    spot(R * 0.13, (1 - (beam.age / BEAM_LIFETIME) ** 2) * 0.7);
  }

  function drawBolt(bolt) {
    const power = 1 - (bolt.age / BOLT_LIFETIME) ** 2;
    ctx.lineJoin = 'round';
    tracePath(ctx, bolt.path, false);
    for (const [line, lightness, alpha] of [[14, 60, 0.18], [6, 72, 0.5], [2.2, 96, 1]]) {
      ctx.lineWidth = line;
      ctx.strokeStyle = hsl(RELIC_HUES.storm, 95, lightness, alpha * power);
      ctx.stroke();
    }
    ctx.lineJoin = 'miter';
  }

  /** Soft rays around the stone, starting outside it, and its name below. */
  function drawReveal(state) {
    const { seconds, flight, light } = revealProgress(state);
    const stoneHue = GEMS[shown.gem].hue;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (!calmQuery.matches) ctx.rotate(time * 0.12);
    const rays = ctx.createRadialGradient(0, 0, R * 0.6, 0, 0, R * 2.2);
    rays.addColorStop(0, hsl(stoneHue, 80, 75, 0));
    rays.addColorStop(0.12, hsl(stoneHue, 80, 75, 0.2 * light));
    rays.addColorStop(1, hsl(stoneHue, 80, 75, 0));
    ctx.fillStyle = rays;
    for (let i = 0; i < 14; i++) {
      ctx.rotate(TAU / 14);
      const spread = R * (i % 2 ? 0.12 : 0.24);
      tracePath(ctx, [[0, 0], [R * 2.2, -spread], [R * 2.2, spread]], true);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = clamp((seconds - 1) / 0.4, 0, 1) * (1 - flight);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    const lines = [
      [GEMS[shown.gem].name, `700 ${Math.round(clamp(R * 0.17, 22, 36))}px "Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", sans-serif`, '#ece7d8', R * 0.95],
      [`${OBJECTS[shown.gem].name}, sealed inside`, `${Math.round(clamp(R * 0.09, 15, 19))}px "Avenir Next", "Segoe UI", Roboto, sans-serif`, hsl(stoneHue, 75, 82), R * 0.95 + clamp(R * 0.14, 20, 30)],
    ];
    for (const [text, font, color, y] of lines) {
      ctx.font = font;
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(12, 18, 18, 0.75)';
      ctx.strokeText(text, 0, y);
      ctx.fillStyle = color;
      ctx.fillText(text, 0, y);
    }
    ctx.restore();
  }

  function drawEffects() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (holder.visible) beams.forEach(drawBeam);
    bolts.forEach(drawBolt);
    ctx.globalAlpha = 1;
    for (const r of rings) {
      const t = r.age / r.life;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.size * (1 - (1 - t) ** 3), 0, TAU);
      ctx.strokeStyle = hsl(r.hue, 80, 75, (1 - t) * 0.8);
      ctx.lineWidth = 1 + 8 * (1 - t);
      ctx.stroke();
    }
    for (const p of sparksList) {
      tracePath(ctx, [[p.x, p.y], [p.x - p.vx * 0.025, p.y - p.vy * 0.025]], false);
      ctx.strokeStyle = hsl(p.hue, 90, 72, 1 - p.age / p.life);
      ctx.lineWidth = p.size;
      ctx.stroke();
    }
    ctx.restore();

    ctx.textAlign = 'center';
    for (const l of labels) {
      if (l.age < 0) continue;
      const t = l.age / l.life;
      ctx.globalAlpha = 1 - t ** 3;
      ctx.font = `700 ${l.size}px "Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", sans-serif`;
      const y = l.y - 58 * (1 - (1 - t) ** 2);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(12, 18, 18, 0.7)';
      ctx.strokeText(l.text, l.x, y);
      ctx.fillStyle = l.color;
      ctx.fillText(l.text, l.x, y);
    }
    ctx.globalAlpha = 1;
  }

  function draw(state) {
    match(state);
    for (const id of mossSpots.keys()) if (!taste.moss.some((patch) => patch.id === id)) mossSpots.delete(id);
    // A reload or a reset can change the damage without an event.
    if (state.respawn <= 0 && state.fracture !== level) setLevel(state.fracture);
    const calm = calmQuery.matches;
    const showWeak = state.respawn <= 0 && intro === 0;

    const dx = calm ? 0 : rand(-1, 1) * shake * 11;
    const dy = calm ? 0 : rand(-1, 1) * shake * 11;
    root.position.set(dx / R, -dy / R, 0);
    drawWorld(state, showWeak);
    root.position.set(0, 0, 0);
    world.updateMatrixWorld();

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(dx, dy);
    if (showWeak) {
      holes.forEach(drawHole);
      taste.moss.forEach(drawMoss);
      if (flower) drawFlower();
      if (trait.winds) drawWinding();
      weaks.forEach(drawWeakPoint);
      if (trait.stick) weaks.forEach(drawMarks);
    }
    if (shown) drawReveal(state);
    drawEffects();
    ctx.restore();
    if (!calm && flash > 0.01) {
      ctx.fillStyle = hsl(hue, 70, 88, flash * 0.25);
      ctx.fillRect(0, 0, width, height);
    }
  }

  setGem(0);
  resetWeakPoints();
  poseGem();

  // Draw one of everything now, so the first break does not stall while the
  // browser compiles shaders. The spare solid keeps the crystal shader alive
  // when all of a gem's own solids are thrown away.
  const spare = crystalMesh(gem.levels[0][0], look, null, true);
  root.add(spare);
  const spareStone = createStone(0); // likewise for the first find
  root.add(spareStone.group);
  drones.pose(MAX_DRONES * 4 + MAX_DRONES / 2, 0, 0, 1.5, false); // two looks that use every material
  relics.pose(RELICS.map((relic) => relic.id), 0.1, () => 1, false);
  shardMesh.setColorAt(0, new THREE.Color());
  beamMesh.setColorAt(0, new THREE.Color());
  shardMesh.count = beamMesh.count = 1;
  const hidden = [smoke, ...bursts3d];
  for (const { object } of hidden) object.visible = true;
  bloom.resize(64, 64);
  cavern.resize(64, 64, true);
  render(false);
  for (const { object } of hidden) object.visible = false;
  spare.removeFromParent();
  spareStone.group.removeFromParent();
  relics.reset();

  return {
    resize, hitTest, play, update, draw, resume, renderer,
    /** The same gem again, whole: the player changed its level. */
    renew: arrive,
    /** Where finds fly to, in the same coordinates as taps. */
    setBookPoint(x, y) { book = { x, y }; },
    get weakPoints() { return weaks.map(weakOnScreen); },
    /** Where each target is on the screen, for checking by hand. */
    get targets() { return { holes: holes.map(weakOnScreen), flower: flower?.map(weakOnScreen) ?? null, moss: [...mossSpots].map(([id, spot]) => ({ id, ...weakOnScreen(spot) })) }; },
    get center() { return { x: cx, y: cy }; },
    get stats() { return { ...quality.step, dpr, calls: renderer.info.render.calls, geometries: renderer.info.memory.geometries, programs: renderer.info.programs.length, debris: debris.length }; },
  };
}
