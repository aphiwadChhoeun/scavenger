// The shapes of the six drones. No browser code; drones.js places them.
//
// Drones are small on screen, so each has its own outline. They face +z, with
// +y towards the player.
import * as THREE from '../vendor/three/three.module.js';
import { hoop, pipe } from './parts.js';

const TAU = Math.PI * 2;

// What a surface is made of: colour, roughness, metalness, and whether the paint can chip.
const paint = (color, rough = 0.5, metal = 0.25, chips = 0.6) => ({ color, rough, metal, chips });
const bare = (color, rough = 0.35, metal = 0.85) => ({ color, rough, metal, chips: 0 });
const DARK = bare('#363c40', 0.45, 0.7), STEEL = bare('#8d979b', 0.32), BLACK = bare('#15191c', 0.6, 0.4);
const LAMP = 1, CHARGE = 2, CRYSTAL = 4; // surfaces that glow, and what drives them

// ---- Building shapes ----

const mirrored = (geometry) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const p = g.attributes.position.array;
  for (let i = 0; i < p.length; i += 9) {
    for (let k = 0; k < 9; k += 3) p[i + k] *= -1;
    for (let k = 0; k < 3; k++) [p[i + 3 + k], p[i + 6 + k]] = [p[i + 6 + k], p[i + 3 + k]];
  }
  return g;
};

/** Joins parts into one mesh. It also works out how far each point is from a
 *  hard edge, which is what the shader draws worn edges and panel lines from. */
class Kit {
  position = []; color = []; surface = []; edge = []; middle = [];

  add(geometry, { color, rough, metal, chips }, { glow = 0, tint = 0 } = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const p = g.attributes.position.array;
    const c = new THREE.Color(color);
    const at = (i) => new THREE.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
    const key = (v) => `${Math.round(v.x * 1e4)},${Math.round(v.y * 1e4)},${Math.round(v.z * 1e4)}`;
    const faces = [], sides = new Map();
    for (let i = 0; i < p.length / 3; i += 3) {
      const v = [at(i), at(i + 1), at(i + 2)];
      const cross = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]));
      const twice = cross.length();
      if (twice < 1e-10) continue;
      const face = { v, normal: cross.divideScalar(twice), twice, names: [] };
      for (let k = 0; k < 3; k++) {
        const name = [key(v[(k + 1) % 3]), key(v[(k + 2) % 3])].sort().join('|'); // the side opposite corner k
        face.names.push(name);
        if (!sides.has(name)) sides.set(name, []);
        sides.get(name).push(face.normal);
      }
      faces.push(face);
    }
    const middle = new THREE.Box3().setFromBufferAttribute(g.attributes.position).getCenter(new THREE.Vector3());
    for (const { v, twice, names } of faces) {
      const hard = names.map((name) => { const n = sides.get(name); return n.length < 2 || n.some((m) => m.dot(n[0]) < 0.86); });
      v.forEach((corner, k) => {
        this.position.push(corner.x, corner.y, corner.z);
        this.color.push(c.r, c.g, c.b);
        this.surface.push(rough, metal, glow, chips + tint * 2);
        this.middle.push(middle.x, middle.y, middle.z);
        for (let s = 0; s < 3; s++) {
          this.edge.push(!hard[s] ? 1 : s === k ? twice / v[(s + 1) % 3].distanceTo(v[(s + 2) % 3]) : 0);
        }
      });
    }
    return this;
  }

  both(geometry, material, options) { return this.add(geometry, material, options).add(mirrored(geometry), material, options); }

  build() {
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['color', 3], ['surface', 4], ['edge', 3], ['middle', 3]]) {
      g.setAttribute(name, new THREE.Float32BufferAttribute(this[name], size));
    }
    g.computeVertexNormals();
    return g;
  }
}

/** A faceted body through rings of [z, half width, height above, depth below, lift]. */
function loft(rings, x = 0) {
  const around = ([z, w, t, b = t, y = 0]) => [[1, 0], [0.74, 0.66], [0.3, 1], [-0.3, 1], [-0.74, 0.66], [-1, 0], [-0.55, -1], [0.55, -1]]
    .map(([u, v]) => [x + u * w, y + v * (v > 0 ? t : b), z]);
  const c = rings.map(around), n = 8, out = [];
  for (let r = 0; r < c.length - 1; r++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    out.push(c[r][i], c[r][j], c[r + 1][j], c[r][i], c[r + 1][j], c[r + 1][i]);
  }
  const a = c[0], z = c[c.length - 1];
  for (let i = 1; i < n - 1; i++) out.push(a[0], a[i + 1], a[i], z[0], z[i], z[i + 1]);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out.flat(), 3));
}

/** An open curved shell through rows of [x, y, z] points. */
function shell(rows) {
  const out = [];
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < rows[r].length - 1; i++) {
    out.push(rows[r][i], rows[r + 1][i], rows[r + 1][i + 1], rows[r][i], rows[r + 1][i + 1], rows[r][i + 1]);
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out.flat(), 3));
}

/** A shape cut from thick plate, seen from above as [x, z] corners. */
function slab(points, thick, y = 0, { bevel = 0.003, hole, bend } = {}) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)));
  if (hole) shape.holes.push(new THREE.Path(Array.from({ length: 18 }, (_, i) => new THREE.Vector2(hole[0] + Math.cos(i / 18 * TAU) * hole[2], hole[1] + Math.sin(i / 18 * TAU) * hole[2]))));
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, bevelOffset: -bevel })
    .rotateX(Math.PI / 2).translate(0, y + thick / 2 - bevel, 0);
  if (bend) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + bend(p.getX(i), p.getZ(i)));
  }
  return g;
}

const box = (w, h, d, x, y, z, turn = 0) => new THREE.BoxGeometry(w, h, d).rotateY(turn).translate(x, y, z);
const tube = (front, back, length, x, y, z, seg = 12) => new THREE.CylinderGeometry(front, back, length, seg).rotateX(Math.PI / 2).translate(x, y, z);
const ringZ = (r, thick, x, y, z) => new THREE.TorusGeometry(r, thick, 6, 16).translate(x, y, z);
const duct = (r, x, y, z, wall = 0.009, height = 0.02) => hoop(r, r + wall, height, { chamfer: 0.003, seg: 28 }).translate(x, y, z);
const ball = (r, x, y, z) => new THREE.IcosahedronGeometry(r, 2).translate(x, y, z);
const gem = (r, front, back) => {
  const a = new THREE.CylinderGeometry(0, r, front, 6, 1, true).translate(0, front / 2, 0);
  const b = new THREE.CylinderGeometry(r, 0, back, 6, 1, true).translate(0, -back / 2, 0);
  return [a, b].map((g) => g.rotateX(Math.PI / 2));
};

// ---- The six drones ----
// fans: [x, y, z, radius]. flames: [x, y, z, radius, length]. tips: where the laser leaves.

function salvage() {
  const k = new Kit(), rust = paint('#a8401f', 0.75, 0.3, 1), teal = paint('#2f8573', 0.6, 0.2, 1), hull = paint('#ffffff', 0.62, 0.2, 1);
  k.add(loft([[-0.078, 0.028, 0.02, 0.018], [-0.05, 0.043, 0.034, 0.026], [0.02, 0.045, 0.037, 0.026], [0.054, 0.036, 0.027, 0.022], [0.07, 0.022, 0.014, 0.014]]), hull, { tint: 1 });
  k.add(box(0.046, 0.006, 0.052, 0.014, 0.039, -0.012, 0.22), rust);
  k.add(box(0.026, 0.006, 0.03, -0.022, 0.036, 0.016, -0.3), teal);
  // One good fan, and a smaller one from something else
  k.add(duct(0.05, -0.108, 0.006, -0.012, 0.01, 0.024), rust);
  k.add(box(0.05, 0.01, 0.018, -0.062, 0, -0.012), DARK);
  k.add(slab([[-0.17, -0.035], [-0.152, -0.056], [-0.124, -0.072], [-0.13, -0.086], [-0.166, -0.07], [-0.186, -0.04]], 0.02, 0.008), teal);
  k.add(duct(0.032, 0.108, 0.01, 0.022, 0.007, 0.018), STEEL);
  k.add(pipe([[0.03, 0.006, 0.04], [0.06, 0.012, 0.042], [0.082, 0.01, 0.034]], 0.005, 8), DARK);
  k.add(pipe([[0.03, 0.006, -0.01], [0.06, 0.012, -0.004], [0.08, 0.01, 0.008]], 0.005, 8), DARK);
  // Fuel tank strapped across the tail, feeding the good fan
  k.add(new THREE.CylinderGeometry(0.021, 0.021, 0.1, 14).rotateZ(Math.PI / 2).translate(0.014, 0.016, -0.092), bare('#b7764a', 0.4, 0.8));
  for (const x of [-0.018, 0.044]) k.add(new THREE.TorusGeometry(0.0215, 0.004, 6, 16).rotateY(Math.PI / 2).translate(x, 0.016, -0.092), DARK);
  k.add(pipe([[-0.036, 0.022, -0.092], [-0.066, 0.034, -0.09], [-0.09, 0.024, -0.068]], 0.0045, 12), bare('#c98a58', 0.35));
  k.add(pipe([[0.034, 0.03, -0.05], [0.042, 0.06, -0.07], [0.046, 0.09, -0.1]], 0.002, 8), STEEL);
  k.add(ball(0.006, 0.046, 0.092, -0.102), DARK, { glow: LAMP });
  // A crooked barrel and one big eye
  k.add(tube(0.0095, 0.013, 0.07, 0.02, -0.002, 0.094), DARK);
  k.add(ringZ(0.0135, 0.004, 0.02, -0.002, 0.118), STEEL);
  k.add(ringZ(0.0145, 0.004, -0.016, 0.016, 0.066), STEEL);
  k.add(ball(0.0125, -0.016, 0.016, 0.066), DARK, { glow: LAMP });
  for (const x of [-0.02, 0.022]) k.add(tube(0.012, 0.015, 0.03, x, -0.01, -0.084), DARK);
  return { body: k.build(), fans: [[-0.108, 0.006, -0.012, 0.049], [0.108, 0.01, 0.022, 0.031]], flames: [[-0.02, -0.01, -0.1, 0.012, 0.085], [0.022, -0.01, -0.1, 0.009, 0.05]], tips: [[0.02, -0.002, 0.135]] };
}

function plated() {
  const k = new Kit(), bone = paint('#bcc4bf', 0.42, 0.25), grey = paint('#5d7072', 0.45, 0.4);
  k.add(loft([[-0.095, 0.03, 0.012, 0.014], [-0.05, 0.075, 0.016, 0.022], [0.03, 0.075, 0.016, 0.022], [0.07, 0.04, 0.012, 0.014]]), DARK);
  k.both(duct(0.037, 0.126, -0.004, -0.052, 0.01, 0.024), grey);
  k.both(box(0.05, 0.012, 0.02, 0.085, -0.004, -0.04), DARK);
  // Wing cases, with light showing down the split between them
  k.both(shell([
    [[0.004, 0.016, -0.112], [0.024, 0.014, -0.108], [0.04, 0.004, -0.1]],
    [[0.006, 0.044, -0.075], [0.045, 0.038, -0.07], [0.08, 0.008, -0.062]],
    [[0.006, 0.056, -0.025], [0.056, 0.048, -0.022], [0.104, 0.008, -0.018]],
    [[0.006, 0.054, 0.02], [0.054, 0.046, 0.02], [0.1, 0.01, 0.016]],
  ].reverse()), bone);
  k.both(shell([
    [[0.034, 0.05, -0.06], [0.056, 0.042, -0.058]],
    [[0.04, 0.0585, -0.022], [0.066, 0.049, -0.02]],
    [[0.036, 0.057, 0.012], [0.06, 0.048, 0.012]],
  ].reverse()), grey);
  k.add(box(0.012, 0.006, 0.12, 0, 0.038, -0.03), DARK, { glow: CHARGE });
  // Head shield, jaws and a short, heavy barrel
  k.add(loft([[0.024, 0.098, 0.05, 0.008], [0.05, 0.084, 0.042, 0.01], [0.076, 0.046, 0.024, 0.01]]), bone);
  k.add(loft([[0.02, 0.05, 0.058, 0], [0.05, 0.04, 0.049, 0], [0.066, 0.022, 0.034, 0]]), grey);
  k.both(slab([[0.034, 0.066], [0.066, 0.07], [0.07, 0.1], [0.05, 0.132], [0.034, 0.142], [0.046, 0.112], [0.042, 0.09]], 0.018, 0.002), grey);
  k.add(tube(0.015, 0.02, 0.045, 0, 0.004, 0.092), DARK);
  k.add(ringZ(0.0165, 0.005, 0, 0.004, 0.112), STEEL);
  k.both(box(0.022, 0.005, 0.007, 0.052, 0.034, 0.064, 0.5), DARK, { glow: LAMP });
  k.both(tube(0.015, 0.019, 0.03, 0.04, 0, -0.096), DARK);
  return { body: k.build(), fans: [[0.126, -0.004, -0.052, 0.036], [-0.126, -0.004, -0.052, 0.036]], flames: [[0.04, 0, -0.112, 0.014, 0.07], [-0.04, 0, -0.112, 0.014, 0.07]], tips: [[0, 0.004, 0.124]] };
}

function gunship() {
  const k = new Kit(), blue = paint('#2f6d93', 0.42, 0.35), pale = paint('#a9c3cf', 0.4, 0.3), navy = paint('#1f3b4f', 0.5, 0.4);
  k.add(loft([[-0.165, 0.007, 0.009, 0.007], [-0.1, 0.014, 0.018, 0.012], [-0.05, 0.03, 0.034, 0.022], [0.02, 0.033, 0.04, 0.026], [0.062, 0.022, 0.026, 0.02], [0.09, 0.008, 0.01, 0.01]]), blue);
  k.add(loft([[-0.055, 0.012, 0.042, 0], [-0.03, 0.02, 0.05, 0], [0.012, 0.018, 0.048, 0], [0.03, 0.01, 0.04, 0]]), pale);
  k.add(loft([[0.03, 0.017, 0.041, 0], [0.05, 0.015, 0.035, 0], [0.074, 0.008, 0.02, 0]]), BLACK, { glow: LAMP });
  // Two long guns, whose coils light up as they charge
  k.both(loft([[-0.065, 0.012, 0.012, 0.012], [-0.05, 0.019, 0.02, 0.018], [0.03, 0.019, 0.02, 0.018], [0.045, 0.013, 0.013, 0.013]], 0.062), navy);
  k.both(box(0.02, 0.005, 0.06, 0.062, 0.021, -0.01), pale);
  k.both(tube(0.0085, 0.0095, 0.12, 0.062, 0, 0.1), DARK);
  for (const z of [0.062, 0.08, 0.098, 0.116]) k.both(ringZ(0.0115, 0.0032, 0.062, 0, z), DARK, { glow: CHARGE });
  k.both(tube(0.014, 0.014, 0.024, 0.062, 0, 0.154, 8), STEEL);
  k.both(box(0.05, 0.012, 0.03, 0.04, 0, -0.01), DARK);
  // Fans on stub wings
  k.both(slab([[0.07, 0.005], [0.12, -0.012], [0.12, -0.05], [0.07, -0.05]], 0.01, 0), blue);
  k.both(duct(0.033, 0.135, 0.002, -0.034, 0.008, 0.022), pale);
  // Tail
  k.both(slab([[0.004, -0.125], [0.056, -0.158], [0.058, -0.176], [0.004, -0.165]], 0.007, 0.004), pale);
  k.add(slab([[0, 0], [0.05, -0.034], [0.05, -0.052], [0, -0.046]], 0.006).rotateZ(Math.PI / 2).translate(0, 0.008, -0.118), blue);
  k.both(tube(0.013, 0.016, 0.05, 0.03, 0.012, -0.072), DARK);
  return { body: k.build(), fans: [[0.135, 0.002, -0.034, 0.032], [-0.135, 0.002, -0.034, 0.032]], flames: [[0.03, 0.012, -0.098, 0.013, 0.09], [-0.03, 0.012, -0.098, 0.013, 0.09]], tips: [[0.062, 0, 0.172], [-0.062, 0, 0.172]] };
}

function manta() {
  const k = new Kit(), coal = paint('#1f2b38', 0.36, 0.5, 0.35), slate = paint('#47607a', 0.36, 0.5, 0.35);
  const droop = (x) => 0.012 - (Math.abs(x) / 0.2) ** 2 * 0.05;
  const lead = [[0.012, 0.104], [0.05, 0.068], [0.1, 0.028], [0.15, -0.024], [0.188, -0.082], [0.2, -0.135]];
  k.both(slab([[0, 0.108], ...lead, [0.172, -0.1], [0.134, -0.074], [0.09, -0.074], [0.05, -0.1], [0, -0.11]], 0.012, 0, { hole: [0.08, -0.022, 0.034], bend: droop }), coal);
  // A lighter second skin near the body, then the spine
  k.both(slab([[0.012, 0.084], [0.04, 0.058], [0.04, 0.012], [0.034, -0.06], [0.012, -0.09]], 0.008, 0.02), slate);
  k.add(loft([[-0.12, 0.005, 0.008, 0.006, 0.008], [-0.06, 0.02, 0.028, 0.014, 0.008], [0.02, 0.023, 0.032, 0.016, 0.008], [0.075, 0.014, 0.018, 0.012, 0.008], [0.112, 0.004, 0.005, 0.005, 0.008]]), coal);
  k.both(duct(0.031, 0.08, 0.006, -0.022, 0.006, 0.016), slate);
  // The leading edge is a strip of light
  k.both(pipe(lead.map(([x, z]) => [x, droop(x) + 0.002, z + 0.001]), 0.0032, 26), DARK, { glow: CHARGE });
  k.both(slab([[0, 0], [0.03, -0.026], [0.034, -0.05], [0, -0.034]], 0.005).rotateZ(1.2).translate(0.186, -0.034, -0.084), slate);
  k.add(tube(0.004, 0.0015, 0.1, 0, 0.006, -0.16, 6), STEEL);
  k.add(box(0.012, 0.004, 0.03, 0, 0.034, 0.045), DARK, { glow: LAMP });
  k.both(tube(0.007, 0.01, 0.06, 0.028, 0.002, 0.09), DARK);
  k.both(tube(0.012, 0.018, 0.03, 0.036, 0.008, -0.09, 6), DARK);
  return { body: k.build(), fans: [[0.08, 0.006, -0.022, 0.03], [-0.08, 0.006, -0.022, 0.03]], flames: [[0.036, 0.008, -0.106, 0.014, 0.1], [-0.036, 0.008, -0.106, 0.014, 0.1]], tips: [[0.028, 0.002, 0.126], [-0.028, 0.002, 0.126]] };
}

function crystalCore() {
  const k = new Kit(), violet = paint('#43308c', 0.32, 0.4, 0.3), lilac = paint('#8f80d6', 0.34, 0.35, 0.3);
  // Two halves of a hull that never touch the crystal between them
  k.both(slab([[0.03, 0.122], [0.062, 0.094], [0.094, 0.034], [0.1, -0.036], [0.078, -0.096], [0.034, -0.142], [0.044, -0.096], [0.062, -0.044], [0.06, 0.02], [0.044, 0.076]], 0.03, 0, { bevel: 0.007 }), violet);
  k.both(slab([[0.062, 0.072], [0.084, 0.026], [0.088, -0.03], [0.072, -0.08], [0.066, -0.04], [0.068, 0.02]], 0.01, 0.018), lilac);
  k.add(slab([[-0.044, -0.098], [0.044, -0.098], [0.03, -0.124], [-0.03, -0.124]], 0.018, -0.004), DARK);
  for (const [z, x, turn] of [[0.052, 0.045, 0.45], [-0.008, 0.052, 0], [-0.062, 0.048, -0.45]]) {
    k.both(box(0.022, 0.007, 0.009, x, 0.006, z, turn), STEEL);
    k.both(ball(0.0055, x - 0.012, 0.006, z), DARK, { glow: CHARGE });
  }
  k.both(tube(0.013, 0.019, 0.034, 0.05, 0, -0.126, 6), DARK);
  const core = new Kit(), glass = { color: '#8fc4f2', rough: 0.08, metal: 0.1, chips: 0 };
  for (const g of gem(0.034, 0.12, 0.08)) core.add(g, glass, { glow: CRYSTAL });
  const shard = new Kit();
  for (const g of gem(0.0125, 0.05, 0.034)) shard.add(g, glass, { glow: CRYSTAL });
  return {
    body: k.build(), fans: [], flames: [[0.05, 0, -0.144, 0.013, 0.08], [-0.05, 0, -0.144, 0.013, 0.08]], tips: [[0, 0.008, 0.14]],
    movers: [
      { shape: core.build(), pose: (m, t, d) => m.makeRotationZ(t * 0.9 + d.seed).setPosition(0, 0.008 + Math.sin(t * 2 + d.seed) * 0.004, 0.004) },
      ...[[1, 0.02, 0.4], [-1, 0.02, 0.4], [1, -0.075, 0.75], [-1, -0.075, 0.75]].map(([side, z, turn], n) => ({
        shape: shard.build(), pose: (m, t, d) => m.makeRotationY(-side * turn * 0.7).setPosition(side * (0.136 + Math.sin(t * 1.7 + n * 1.3 + d.seed) * 0.006 + d.kick * 0.016 - (n > 1) * 0.012), 0.004 * Math.sin(t * 2.3 + n), z),
      })),
    ],
  };
}

function relic() {
  // Pale gold, because amber belongs to weak points.
  const k = new Kit(), ivory = paint('#c6c8c4', 0.34, 0.1, 0.15), gold = bare('#c9c2a4', 0.28, 0.9), ink = paint('#2a2c3c', 0.3, 0.5, 0.15);
  k.add(loft([[-0.12, 0.004, 0.006, 0.006], [-0.06, 0.026, 0.028, 0.02], [0, 0.034, 0.038, 0.024], [0.045, 0.024, 0.026, 0.018], [0.09, 0.009, 0.01, 0.01], [0.17, 0.002, 0.003, 0.003]]), ivory);
  k.add(loft([[-0.05, 0.014, 0.036, 0], [-0.01, 0.02, 0.046, 0], [0.03, 0.012, 0.034, 0]]), gold);
  k.add(ball(0.0125, 0, 0.046, -0.008), DARK, { glow: LAMP });
  // Swept feathers, each ivory over a gold edge
  const feathers = [
    [[0.026, 0.026], [0.07, 0.03], [0.128, -0.004], [0.198, -0.088], [0.12, -0.05], [0.066, -0.028], [0.026, -0.016]],
    [[0.024, -0.02], [0.066, -0.036], [0.112, -0.082], [0.146, -0.16], [0.084, -0.108], [0.044, -0.072], [0.02, -0.05]],
    [[0.014, -0.054], [0.036, -0.08], [0.054, -0.122], [0.058, -0.192], [0.03, -0.136], [0.012, -0.1]],
  ];
  feathers.forEach((points, n) => {
    const cx = points.reduce((s, p) => s + p[0], 0) / points.length, cz = points.reduce((s, p) => s + p[1], 0) / points.length;
    const lift = (x) => 0.004 - n * 0.008 + x * x * 0.7;
    k.both(slab(points, 0.007, 0, { bend: lift }), gold);
    k.both(slab(points.map(([x, z]) => [cx + (x - cx) * 0.86, cz + (z - cz) * 0.74]), 0.007, 0.006, { bend: lift }), n === 1 ? ink : ivory);
  });
  k.add(ringZ(0.014, 0.0035, 0, 0, 0.082), gold);
  k.add(ringZ(0.0095, 0.003, 0, 0, 0.108), gold);
  k.add(ringZ(0.0068, 0.0028, 0, 0, 0.128), DARK, { glow: CHARGE });
  // Rings that turn like an old star-finder
  const outer = new Kit(), inner = new Kit();
  outer.add(hoop(0.085, 0.092, 0.008, { chamfer: 0.002, seg: 48 }), gold);
  for (let i = 0; i < 8; i++) outer.add(box(0.012, 0.012, 0.008, 0.0885, 0, 0).rotateY(i / 8 * TAU), i % 2 ? gold : DARK, { glow: i % 2 ? 0 : LAMP });
  inner.add(hoop(0.058, 0.063, 0.006, { chamfer: 0.0015, seg: 40 }), gold);
  for (let i = 0; i < 4; i++) inner.add(ball(0.0062, 0.0605, 0, 0).rotateY(i / 4 * TAU), DARK, { glow: CHARGE });
  const tip = new THREE.Matrix4();
  return {
    body: k.build(), fans: [], flames: [[0, 0, -0.12, 0.012, 0.11]], tips: [[0, 0, 0.18]],
    movers: [
      { shape: outer.build(), pose: (m, t, d) => m.makeRotationY(t * 0.7 + d.seed).setPosition(0, 0.03, -0.008) },
      { shape: inner.build(), pose: (m, t, d) => m.makeRotationZ(0.5 * Math.sin(t * 0.9 + d.seed)).multiply(tip.makeRotationX(0.42)).multiply(tip.makeRotationY(-t * 1.6)).setPosition(0, 0.034, -0.008) },
    ],
  };
}

// ---- Shared ----

/** A fan of radius 1, scaled to fit each duct. */
export function fanShape() {
  const k = new Kit();
  for (let i = 0; i < 5; i++) k.add(box(0.8, 0.05, 0.22, 0.5, 0, 0).rotateX(0.5).rotateY(i / 5 * TAU), STEEL);
  return k.add(new THREE.CylinderGeometry(0.2, 0.24, 0.3, 10), DARK).build();
}

/** One model for each of LOOKS, in the same order. */
export const createModels = () => [salvage(), plated(), gunship(), manta(), crystalCore(), relic()]
  .map((model) => ({ movers: [], ...model }));
