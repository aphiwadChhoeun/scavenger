// Draws the gem and everything that flies off it. Holds visual state only;
// the numbers come from game.js events.
import { FRACTURES } from './config.js';
import { gemInfo, stageHp } from './game.js';
import { formatNumber } from './format.js';

const TAU = Math.PI * 2;
const MAX_PARTICLES = 500;
const MAX_LABELS = 24;
const MAX_DRONES = 12;
const WEAK_LIFETIME = 3.2;

const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const hsl = (h, s, l, a = 1) => `hsla(${h}, ${s}%, ${l}%, ${a})`;

function seededRandom(seed) {
  let a = seed * 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Facets and cracks in gem units, where the gem radius is about 1. */
function buildGem(stage) {
  const rng = seededRandom(stage);
  const sides = 8 + Math.floor(rng() * 4);
  const outer = [];
  const table = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU - Math.PI / 2 + (rng() - 0.5) * 0.18;
    const r = 0.9 + rng() * 0.16;
    outer.push([Math.cos(a) * r * 0.94, Math.sin(a) * r * 1.06]);
    const ta = a + (rng() - 0.5) * 0.2;
    const tr = 0.48 + rng() * 0.12;
    table.push([Math.cos(ta) * tr, Math.sin(ta) * tr - 0.05]);
  }
  const heart = [(rng() - 0.5) * 0.2, (rng() - 0.5) * 0.2 - 0.05];
  const facets = [];
  const facet = (points, lift) => {
    const cx = points.reduce((s, p) => s + p[0], 0) / 3;
    const cy = points.reduce((s, p) => s + p[1], 0) / 3;
    facets.push({ points, cx, cy, angle: Math.atan2(cy, cx), lift: lift + (rng() - 0.5) * 12 });
  };
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    facet([outer[i], outer[j], table[i]], -6);
    facet([table[i], table[j], outer[j]], 2);
    facet([table[i], table[j], heart], 12);
  }

  const cracks = [];
  for (let i = 0; i < 16; i++) {
    let angle = (i * 0.618 + rng() * 0.1) * TAU;
    let x = (rng() - 0.5) * 0.35;
    let y = (rng() - 0.5) * 0.35;
    const line = [[x, y]];
    for (let step = 0; step < 6; step++) {
      angle += (rng() - 0.5) * 1.1;
      x += Math.cos(angle) * 0.19;
      y += Math.sin(angle) * 0.19;
      line.push([x, y]);
    }
    cracks.push(line);
  }
  return { hue: gemInfo(stage).hue, outer, facets, cracks };
}

function tracePath(ctx, points, close) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (close) ctx.closePath();
}

export function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const calmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const particles = [];
  const labels = [];
  const rings = [];
  const debris = [];
  const beams = [];
  const dust = Array.from({ length: 36 }, () => ({ x: Math.random(), y: Math.random(), z: rand(0.3, 1) }));

  let width = 0, height = 0, cx = 0, cy = 0, R = 1;
  let wallet = { x: 0, y: 0 };
  let gem = buildGem(1);
  let gemStage = 1;
  let time = 0;
  let squash = 0, shake = 0, flash = 0, flare = 0;
  let intro = 0; // seconds of "gem arrives" animation left
  let weak = newWeakPoint();

  function newWeakPoint(from) {
    let point;
    do {
      const a = rand(0, TAU);
      const r = rand(0.15, 0.68);
      point = { x: Math.cos(a) * r, y: Math.sin(a) * r, age: 0, spin: rand(0, TAU) };
    } while (from && Math.hypot(point.x - from.x, point.y - from.y) < 0.4);
    return point;
  }

  function resize(walletPoint) {
    const box = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = box.width;
    height = box.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = width / 2;
    cy = height * 0.56;
    R = Math.min(width * 0.34, height * 0.29);
    wallet = walletPoint;
  }

  const weakRadius = () => Math.max(24, R * 0.15);
  const toScreen = (p) => ({ x: cx + p.x * R, y: cy + p.y * R });

  /** What is under this point: null (missed), or whether it is the weak point. */
  function hitTest(x, y) {
    if (Math.hypot(x - cx, y - cy) > R * 1.08) return null;
    const w = toScreen(weak);
    return { weak: Math.hypot(x - w.x, y - w.y) <= weakRadius() * 1.25 };
  }

  function addParticle(p) {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    particles.push({ age: 0, spin: rand(-9, 9), rot: rand(0, TAU), ...p });
  }

  function sparks(x, y, count, speed, hue = gem.hue) {
    const n = calmQuery.matches ? Math.ceil(count / 4) : count;
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const v = speed * rand(0.25, 1);
      addParticle({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.25, 0.6), size: rand(1, 2.4), hue });
    }
  }

  // Shards pop out, fall for a moment, then fly to the wallet.
  function shards(x, y, count, speed) {
    const n = calmQuery.matches ? Math.ceil(count / 3) : count;
    for (let i = 0; i < n; i++) {
      const a = rand(-Math.PI, 0);
      const v = speed * rand(0.4, 1);
      addParticle({
        kind: 'shard', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: rand(0.9, 1.3), size: rand(4, 9), hue: gem.hue + rand(-14, 14), light: rand(55, 80),
      });
    }
  }

  function label(x, y, text, size, color) {
    if (labels.length >= MAX_LABELS) labels.shift();
    labels.push({ x: x + rand(-12, 12), y, text, size, color, age: 0 });
  }

  function dronePosition(i, count) {
    const a = time * 0.45 + (i / count) * TAU;
    const wobble = Math.sin(time * 2 + i * 1.7) * 0.04;
    return { x: cx + Math.cos(a) * R * (1.32 + wobble), y: cy + Math.sin(a) * R * (1.16 + wobble), a };
  }

  function shatter() {
    for (const f of gem.facets) {
      const a = f.angle + rand(-0.3, 0.3);
      const v = R * rand(1.6, 4.2);
      debris.push({
        points: f.points.map(([x, y]) => [(x - f.cx) * R, (y - f.cy) * R]),
        x: cx + f.cx * R, y: cy + f.cy * R, vx: Math.cos(a) * v, vy: Math.sin(a) * v - R,
        rot: 0, spin: rand(-6, 6), age: 0, light: 45 + f.lift + rand(0, 20), hue: gem.hue,
      });
    }
    rings.push({ age: 0, life: 0.7, size: R * 2.6, x: cx, y: cy, hue: gem.hue });
    sparks(cx, cy, 90, R * 5);
    shards(cx, cy, 45, R * 4);
    flash = 1;
    shake = 1;
  }

  /** React to one game event. `at` is where the player tapped, if they did. */
  function play(event, state, at) {
    matchStage(state.stage);
    const x = at?.x ?? cx + rand(-0.4, 0.4) * R;
    const y = at?.y ?? cy + rand(-0.4, 0.4) * R;
    switch (event.type) {
      case 'tap':
        squash = Math.min(1, squash + (event.weak ? 0.9 : 0.45));
        if (event.weak) {
          shake = Math.max(shake, 0.3);
          flare = 1;
          rings.push({ age: 0, life: 0.35, size: R * 0.55, x, y, hue: 45 });
          sparks(x, y, 26, R * 3, 45);
          shards(x, y, 7, R * 2.4);
          label(x, y - 18, formatNumber(event.damage), 30, '#ffd98a');
          weak = newWeakPoint(weak);
        } else {
          sparks(x, y, 7, R * 1.7);
          shards(x, y, 2, R * 1.8);
          label(x, y - 14, formatNumber(event.damage), 19, '#eef3ee');
        }
        break;
      case 'drone': {
        const count = Math.min(state.upgrades.drone, MAX_DRONES);
        for (let i = 0; i < count; i++) {
          const from = dronePosition(i, count);
          const tx = cx + Math.cos(from.a) * R * 0.7 + rand(-8, 8);
          const ty = cy + Math.sin(from.a) * R * 0.7 + rand(-8, 8);
          beams.push({ x1: from.x, y1: from.y, x2: tx, y2: ty, age: 0 });
          sparks(tx, ty, 2, R);
        }
        shards(cx + rand(-0.6, 0.6) * R, cy + R * 0.3, 1, R * 1.5);
        label(cx + R * 0.85, cy - R * 0.75, formatNumber(event.damage), 15, '#a9c4bf');
        break;
      }
      case 'fracture':
        rings.push({ age: 0, life: 0.5, size: R * 1.7, x: cx, y: cy, hue: gem.hue });
        sparks(cx, cy, 40, R * 4);
        shards(cx, cy, 18, R * 3.2);
        flash = Math.max(flash, 0.4);
        shake = Math.max(shake, 0.6);
        flare = 1;
        break;
      case 'break':
        shatter();
        break;
      case 'spawn':
        arrive();
        break;
    }
  }

  function arrive() {
    intro = 0.45;
    weak = newWeakPoint();
  }

  function update(dt) {
    time += dt;
    squash *= Math.exp(-dt * 13);
    shake *= Math.exp(-dt * 7);
    flash *= Math.exp(-dt * 6);
    flare *= Math.exp(-dt * 4);
    intro = Math.max(0, intro - dt);
    weak.age += dt;
    if (weak.age > WEAK_LIFETIME) weak = newWeakPoint(weak);

    for (const p of particles) {
      p.age += dt;
      p.rot += p.spin * dt;
      const homing = p.kind === 'shard' && p.age > p.life * 0.5;
      if (homing) {
        const pull = 1 - Math.exp(-dt * (4 + 22 * (p.age / p.life - 0.5)));
        p.x += (wallet.x - p.x) * pull;
        p.y += (wallet.y - p.y) * pull;
      } else {
        p.vy += (p.kind === 'shard' ? 900 : 350) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }
    for (const d of debris) {
      d.age += dt;
      d.vy += 1100 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.rot += d.spin * dt;
    }
    for (const list of [labels, rings, beams]) for (const item of list) item.age += dt;
    prune(particles, (p) => p.age < p.life);
    prune(debris, (d) => d.age < 1.4);
    prune(labels, (l) => l.age < 0.8);
    prune(rings, (r) => r.age < r.life);
    prune(beams, (b) => b.age < 0.14);
  }

  function prune(list, keep) {
    let n = 0;
    for (const item of list) if (keep(item)) list[n++] = item;
    list.length = n;
  }

  function drawBackdrop() {
    ctx.clearRect(0, 0, width, height);
    const glow = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 2.4);
    glow.addColorStop(0, hsl(gem.hue, 60, 45, 0.3 + flare * 0.15));
    glow.addColorStop(1, hsl(gem.hue, 60, 30, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = hsl(gem.hue, 35, 75, 0.28);
    for (const d of dust) {
      const y = (((d.y - time * 0.012 * d.z) % 1) + 1) % 1;
      const x = d.x + Math.sin(time * 0.3 + d.y * 9) * 0.01;
      ctx.fillRect(x * width, y * height, d.z * 2, d.z * 2);
    }
  }

  function drawGem(state) {
    const damage = 1 - state.hp / stageHp(state.stage);
    const progress = 1 - intro / 0.45;
    const pop = intro > 0 ? 1 + 2.7 * (progress - 1) ** 3 + 1.7 * (progress - 1) ** 2 : 1;
    const breathe = 1 + Math.sin(time * 1.6) * 0.008;
    const scale = Math.max(0.01, R * pop * breathe);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.sin(time * 0.7) * 0.02);
    ctx.scale(scale * (1 + squash * 0.045), scale * (1 - squash * 0.06));

    const light = time * 0.35;
    ctx.lineWidth = 0.008;
    ctx.lineJoin = 'round';
    for (const f of gem.facets) {
      const facing = Math.cos(f.angle - light + Math.PI) * 9 + Math.cos(f.angle + 2.2) * 15;
      const l = clamp(43 + f.lift + facing + squash * 7 + flare * 8, 12, 90);
      tracePath(ctx, f.points, true);
      ctx.fillStyle = hsl(gem.hue + f.lift * 0.6, 58, l);
      ctx.fill();
      ctx.strokeStyle = hsl(gem.hue, 70, l + 12, 0.55);
      ctx.stroke();
    }

    // Cracks: clipped to the gem, more of them and brighter as it weakens.
    ctx.save();
    tracePath(ctx, gem.outer, true);
    ctx.clip();
    const visible = damage * gem.cracks.length;
    const heat = state.fracture / FRACTURES.length;
    const pulse = 0.75 + Math.sin(time * (3 + heat * 5)) * 0.25;
    gem.cracks.forEach((line, i) => {
      const growth = clamp(visible - i, 0, 1);
      if (!growth) return;
      const points = line.slice(0, 1 + Math.ceil(growth * (line.length - 1)));
      tracePath(ctx, points, false);
      ctx.strokeStyle = hsl(gem.hue, 60, 8, 0.75);
      ctx.lineWidth = 0.035;
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = hsl(gem.hue + 20, 95, 72, (0.25 + heat * 0.7) * pulse);
      ctx.lineWidth = 0.014 + heat * 0.012;
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    });
    ctx.restore();

    tracePath(ctx, gem.outer, true);
    ctx.strokeStyle = hsl(gem.hue, 80, 82, 0.75);
    ctx.lineWidth = 0.014;
    ctx.stroke();
    ctx.restore();
  }

  function drawWeakPoint() {
    const { x, y } = toScreen(weak);
    const appear = clamp(weak.age / 0.18, 0, 1) * clamp((WEAK_LIFETIME - weak.age) / 0.4, 0, 1);
    const r = weakRadius();
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = appear;
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.5);
    glow.addColorStop(0, 'rgba(255, 236, 180, 0.95)');
    glow.addColorStop(0.3, 'rgba(255, 190, 90, 0.5)');
    glow.addColorStop(1, 'rgba(255, 160, 60, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);
    ctx.globalCompositeOperation = 'source-over';

    ctx.rotate(weak.spin);
    tracePath(ctx, [[-r * 0.7, -r * 0.1], [-r * 0.2, r * 0.14], [r * 0.08, -r * 0.2], [r * 0.7, r * 0.12]], false);
    ctx.strokeStyle = '#fffbe9';
    ctx.lineWidth = 3;
    ctx.stroke();

    // The ring closes in to show how long the weak point will last.
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU * (1 - weak.age / WEAK_LIFETIME));
    ctx.strokeStyle = 'rgba(255, 226, 160, 0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function drawDrones(state) {
    const count = Math.min(state.upgrades.drone, MAX_DRONES);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of beams) {
      ctx.globalAlpha = 1 - b.age / 0.14;
      tracePath(ctx, [[b.x1, b.y1], [b.x2, b.y2]], false);
      ctx.strokeStyle = '#ffb867';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
    for (let i = 0; i < count; i++) {
      const d = dronePosition(i, count);
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.a + Math.PI);
      tracePath(ctx, [[10, 0], [-3, -7], [-8, -4], [-8, 4], [-3, 7]], true);
      ctx.fillStyle = '#c9b48f';
      ctx.fill();
      ctx.fillStyle = '#2a2520';
      ctx.fillRect(-6, -2, 5, 4);
      ctx.fillStyle = '#ffb867';
      ctx.fillRect(4, -1.5, 4, 3);
      ctx.restore();
    }
  }

  function drawEffects() {
    for (const d of debris) {
      ctx.save();
      ctx.globalAlpha = clamp((1.4 - d.age) / 0.6, 0, 1);
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      tracePath(ctx, d.points, true);
      ctx.fillStyle = hsl(d.hue, 58, d.light);
      ctx.fill();
      ctx.strokeStyle = hsl(d.hue, 80, 82, 0.7);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const r of rings) {
      const t = r.age / r.life;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.size * (1 - (1 - t) ** 3), 0, TAU);
      ctx.strokeStyle = hsl(r.hue, 80, 75, (1 - t) * 0.8);
      ctx.lineWidth = 1 + 8 * (1 - t);
      ctx.stroke();
    }
    for (const p of particles) {
      if (p.kind !== 'spark') continue;
      const fade = 1 - p.age / p.life;
      tracePath(ctx, [[p.x, p.y], [p.x - p.vx * 0.025, p.y - p.vy * 0.025]], false);
      ctx.strokeStyle = hsl(p.hue, 90, 72, fade);
      ctx.lineWidth = p.size;
      ctx.stroke();
    }
    ctx.restore();

    for (const p of particles) {
      if (p.kind !== 'shard') continue;
      const s = p.size * (p.age > p.life * 0.8 ? 0.7 : 1);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      tracePath(ctx, [[0, -s], [s * 0.6, s * 0.3], [-s * 0.4, s * 0.7]], true);
      ctx.fillStyle = hsl(p.hue, 65, p.light);
      ctx.fill();
      ctx.restore();
    }

    ctx.textAlign = 'center';
    for (const l of labels) {
      const t = l.age / 0.8;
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

  function matchStage(stage) {
    if (stage === gemStage) return;
    gemStage = stage;
    gem = buildGem(stage);
    arrive();
  }

  function draw(state) {
    matchStage(state.stage);
    const calm = calmQuery.matches;
    drawBackdrop();
    ctx.save();
    if (!calm) ctx.translate(rand(-1, 1) * shake * 11, rand(-1, 1) * shake * 11);
    if (state.respawn <= 0) {
      drawGem(state);
      if (intro === 0) drawWeakPoint();
    }
    drawDrones(state);
    drawEffects();
    ctx.restore();
    if (!calm && flash > 0.01) {
      ctx.fillStyle = hsl(gem.hue, 70, 88, flash * 0.55);
      ctx.fillRect(0, 0, width, height);
    }
  }

  return {
    resize, hitTest, play, update, draw,
    get weakPoint() { return toScreen(weak); },
    get center() { return { x: cx, y: cy }; },
  };
}
