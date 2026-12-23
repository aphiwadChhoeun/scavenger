// The converter machine: a burning core inside three spinning rings, fed by a
// glass funnel. This is the model and how it moves; exchange.js lights it and
// decides when.
import * as THREE from '../vendor/three/three.module.js';
import { Assembly, block, coreMaterial, createMetals, glassMaterial, hoop, lampMaterial, liquidMaterial, pipe, plate, shaftMaterial, turned } from './parts.js';

const TAU = Math.PI * 2;
export const FLOOR = -2.15;
export const CORE = new THREE.Vector3(0, 0.12, 0);
export const RING_REACH = 1.62; // of the largest ring

const lerp = (a, b, t) => a + (b - a) * t;
const rand = (min, max) => min + Math.random() * (max - min);

function buildFrame(metals, lamp, vents) {
  const { iron, brass, gold, black, copper, steel } = metals;
  const frame = new Assembly();

  // Plinth
  frame.add(turned([[0, 0], [1.75, 0], [1.75, 0.14], [1.6, 0.2], [1.6, 0.3], [1.18, 0.42], [1.18, 0.52], [0.95, 0.6], [0.72, 0.62], [0, 0.62]], { seg: 96 }), iron, [0, FLOOR, 0]);
  frame.add(hoop(1.2, 1.63, 0.05), brass, [0, FLOOR + 0.3, 0]);
  frame.add(hoop(1.6, 1.78, 0.06), brass, [0, FLOOR + 0.05, 0]);
  frame.add(hoop(1.08, 1.2, 0.035), lamp, [0, FLOOR + 0.47, 0]);
  frame.bolts(28, 1.5, FLOOR + 0.325, gold).bolts(20, 0.84, FLOOR + 0.615, gold);
  const slot = block(0.16, 0.045, 0.04, 0.008);
  for (let i = 0; i < 32; i++) {
    const a = i / 32 * TAU;
    frame.add(slot, i % 2 ? vents : black, [Math.sin(a) * 1.605, FLOOR + 0.245, Math.cos(a) * 1.605], [0, a, 0]);
  }
  // The lower piston's housing
  frame.add(turned([[0, 0], [0.5, 0], [0.42, 0.1], [0.3, 0.16], [0.26, 0.42], [0.2, 0.48], [0.09, 0.48]]), steel, [0, FLOOR + 0.62, 0]);
  for (let i = 0; i < 3; i++) frame.add(hoop(0.26, 0.31, 0.035), brass, [0, FLOOR + 0.84 + i * 0.075, 0]);

  for (const side of [-1, 1]) {
    // A curved arm that holds the outer ring
    const arc = (radius, from, to, steps, z) => Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      const a = lerp(from, to, t);
      const r = typeof radius === 'function' ? radius(t) : radius;
      return [side * Math.cos(a) * r, CORE.y + Math.sin(a) * r, z];
    });
    const inner = arc(1.72, -1.18, 0.02, 26, 0), outer = arc((t) => lerp(2.14, 1.92, t), -1.18, 0.02, 26, 0);
    frame.add(plate([...inner, ...outer.reverse()], 0.26, 0.03), iron);
    for (const z of [-0.17, 0.17]) frame.add(pipe(arc(1.775, -1.1, 0, 13, z), 0.022), brass);
    frame.add(pipe(arc(1.89, -1.1, 0, 13, 0.165), 0.022), lamp);
    const outwards = [0, 0, -side * Math.PI / 2];
    frame.add(turned([[0, -0.2], [0.24, -0.2], [0.24, -0.08], [0.3, -0.06], [0.3, 0.1], [0.2, 0.16], [0.1, 0.16], [0.1, 0.26], [0, 0.26]], { seg: 48 }), brass, [side * 1.86, CORE.y, 0], outwards);
    frame.add(turned([[0, 0], [0.12, 0], [0.09, 0.05], [0, 0.06]], { seg: 32 }), lamp, [side * 2.1, CORE.y, 0], outwards);

    // Pipes, and stays up to the funnel
    frame.add(pipe([[side * 1.3, FLOOR + 0.3, 0.62], [side * 1.35, FLOOR + 0.75, 0.62], [side * 1.62, FLOOR + 1, 0.42], [side * 1.66, FLOOR + 1.35, 0.2]]), copper);
    frame.add(pipe([[side * 1.05, FLOOR + 0.4, 0.8], [side * 1.08, FLOOR + 0.62, 0.8], [side * 1.36, FLOOR + 0.78, 0.6], [side * 1.52, FLOOR + 1.2, 0.2]], 0.034), brass);
    frame.add(pipe([[side * 1.98, CORE.y + 0.1, -0.1], [side * 2, 0.95, -0.16], [side * 1.55, 1.62, -0.2], [side * 0.6, 1.72, -0.12], [side * 0.24, 1.55, 0]], 0.045), iron);

    // Stand and caps of the gauge
    frame.add(turned([[0, 0], [0.3, 0], [0.3, 0.1], [0.2, 0.16], [0.14, 0.34], [0, 0.34]], { seg: 48 }), iron, [side * 2.3, FLOOR, 0.25]);
    frame.add(pipe([[side * 2.3, FLOOR + 0.12, 0.25], [side * 2, FLOOR + 0.1, 0.32], [side * 1.6, FLOOR + 0.12, 0.3]], 0.06), copper);
    const cap = turned([[0, -0.07], [0.2, -0.07], [0.2, 0.03], [0.16, 0.07], [0, 0.07]], { seg: 40 });
    frame.add(cap, brass, [side * 2.3, -0.15, 0.25]).add(cap, brass, [side * 2.3, -1.75, 0.25], [Math.PI, 0, 0]);
    for (let i = -1; i <= 1; i++) frame.add(hoop(0.153, 0.171, 0.025, { seg: 40, chamfer: 0.005 }), gold, [side * 2.3, -0.95 + i * 0.4, 0.25]);
  }

  // Funnel rim, collar and ribs
  frame.add(hoop(0.97, 1.09, 0.09), brass, [0, 2.38, 0]).bolts(24, 1.09, 2.38, gold, { facing: 0, scale: 0.7 });
  frame.add(hoop(0.955, 0.985, 0.03, { chamfer: 0.004 }), lamp, [0, 2.38, 0]);
  frame.add(turned([[0.1, 0], [0.24, 0], [0.3, 0.08], [0.24, 0.2], [0.16, 0.22], [0.1, 0.22]]), brass, [0, 1.42, 0]);
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * TAU + 0.52;
    frame.add(pipe([[1.05, 2.36], [0.78, 1.98], [0.4, 1.72], [0.22, 1.54]].map(([r, y]) => [Math.cos(a) * r, y, Math.sin(a) * r]), 0.025), brass);
  }
  return frame.build();
}

function buildRing(inner, outer, height, material, trim, nodes, bolts, lamp, dark) {
  const ring = new Assembly();
  const middle = (inner + outer) / 2;
  ring.add(hoop(inner, outer, height, { seg: 128 }), material);
  ring.add(hoop(inner - 0.006, inner + 0.03, height * 0.32, { seg: 128, chamfer: 0.004 }), lamp);
  ring.add(hoop(outer - 0.03, outer + 0.006, height * 0.22, { seg: 128, chamfer: 0.004 }), dark);
  for (const facing of [1, -1]) ring.bolts(bolts, middle, facing * (height / 2 - 0.004), trim, { facing, scale: 0.8 });
  const light = turned([[0, 0], [0.05, 0], [0.035, 0.03], [0, 0.035]], { seg: 20, chamfer: 0.004 });
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * TAU;
    const at = [Math.cos(a) * middle, 0, Math.sin(a) * middle];
    ring.add(block(outer - inner + 0.09, height + 0.07, 0.24), nodes, at, [0, -a, 0]);
    ring.add(light, lamp, [at[0], height / 2 + 0.03, at[2]]).add(light, lamp, [at[0], -height / 2 - 0.03, at[2]], [Math.PI, 0, 0]);
  }
  return ring.build();
}

function buildJaw({ gold, chrome, black }, lamp) {
  const jaw = new Assembly();
  jaw.add(turned([[0, 0.05], [0.13, 0], [0.3, 0.07], [0.36, 0.17], [0.3, 0.24], [0.16, 0.3], [0.16, 0.36], [0, 0.36]]), gold);
  jaw.add(hoop(0.335, 0.375, 0.03, { chamfer: 0.004 }), lamp, [0, 0.17, 0]);
  jaw.add(new THREE.CylinderGeometry(0.085, 0.085, 1.1, 32), chrome, [0, 0.9, 0]);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU;
    jaw.add(block(0.05, 0.2, 0.09, 0.01), black, [Math.sin(a) * 0.27, 0.27, Math.cos(a) * 0.27], [0, a, 0]);
  }
  return jaw.build();
}

export function createReactor() {
  const metals = createMetals();
  const lamp = lampMaterial(), vents = lampMaterial();
  const group = new THREE.Group();
  group.add(buildFrame(metals, lamp, vents));

  const { brass, steel, gold, iron, black } = metals;
  const rings = [
    buildRing(1.44, 1.6, 0.17, brass, black, iron, 40, lamp, black),
    buildRing(1.17, 1.32, 0.15, steel, gold, brass, 32, lamp, lamp),
    buildRing(0.92, 1.05, 0.13, gold, black, iron, 24, lamp, black),
  ];
  const jaws = [buildJaw(metals, lamp), buildJaw(metals, lamp)];
  jaws[1].rotation.x = Math.PI;
  rings.forEach((ring) => ring.position.copy(CORE));
  group.add(...rings, ...jaws);

  const fire = coreMaterial();
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.4, 48, 32), fire);
  const bubble = glassMaterial(0.8);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.66, 48, 32), bubble);
  core.position.copy(CORE);
  shell.position.copy(CORE);

  const clear = glassMaterial();
  const funnel = new THREE.Mesh(new THREE.LatheGeometry([[0.13, 1.62], [0.2, 1.74], [0.42, 1.92], [0.78, 2.12], [1, 2.36]].map(([x, y]) => new THREE.Vector2(x, y)), 72), clear);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.5, 1.3, 40, 1, true), shaftMaterial());
  shaft.position.y = 0.95;
  shaft.rotation.x = Math.PI;
  group.add(core, shell, funnel, shaft);

  const gauges = [-1, 1].map((side) => {
    const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.108, 1.5, 32, 1, true), liquidMaterial(1.5));
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1.5, 40, 1, true), clear);
    for (const part of [liquid, tube]) part.position.set(side * 2.3, -0.95, 0.25);
    group.add(liquid, tube);
    return liquid.material.uniforms;
  });

  return {
    group,
    gauges, // shards on the left, crystals on the right
    /** Colours: `a` going in, `b` coming out, `glow` the mix of the two. */
    light({ a, b, glow, energy, kick, time, spin }) {
      lamp.uniforms.color.value.copy(glow);
      lamp.uniforms.power.value = 0.75 + energy * 2.4 + kick * 1.5;
      vents.uniforms.color.value.copy(glow);
      vents.uniforms.power.value = 0.25 + energy * 2;
      fire.uniforms.a.value.copy(a).lerp(b, 0.35);
      fire.uniforms.b.value.copy(b);
      fire.uniforms.time.value = time * 0.6 + spin * 0.35;
      fire.uniforms.energy.value = energy;
      shaft.material.uniforms.color.value.copy(glow);
      shaft.material.uniforms.time.value = time;
      shaft.material.uniforms.power.value = 0.16 + energy * 0.9;
      bubble.uniforms.inner.value.copy(glow).multiplyScalar(0.3 + energy * 1.8);
    },
    /** `press` shuts the jaws, `spin` turns the rings, `present` sizes the core. */
    pose({ press, spin, energy, present, time }) {
      rings[0].rotation.set(Math.PI / 2 - 0.35 + Math.sin(spin * 0.31) * 0.25 + spin * 0.22, 0, 0);
      rings[1].rotation.set(0.5 + spin * 0.31, spin * 0.1, Math.PI / 2 + spin * 0.37);
      rings[2].rotation.set(spin * 0.55, spin * 0.2, 0.6 - spin * 0.43);
      const gap = lerp(0.52, 0.02, press);
      jaws[0].position.set(0, CORE.y + gap, 0);
      jaws[1].position.set(0, CORE.y - gap, 0);
      core.scale.setScalar(Math.max(0.05, (0.92 + energy * 0.22 + Math.sin(time * 3) * 0.02) * present));
      core.rotation.y = spin * 0.4;
    },
    /** Two ends for a bolt of lightning, from the core to a ring. */
    arc() {
      const a = rand(0, TAU), rise = rand(-1, 1), reach = rand(0.98, 1.45);
      return [
        new THREE.Vector3(Math.cos(a) * 0.4, CORE.y + rise * 0.3, Math.sin(a) * 0.4),
        new THREE.Vector3(Math.cos(a) * reach, CORE.y + rise * reach * 0.7, Math.sin(a) * reach),
      ];
    },
  };
}

// The way a shard goes: around the funnel, then straight down to the core.
// `t` runs from 0 to 1. Written twice, as fine motes are moved on the GPU.
const NECK = 0.62;
export function feedPath(t, [, turn, near, high], out) {
  const swirl = Math.min(1, t / NECK);
  const a = turn * TAU + swirl * swirl * 13;
  let r = lerp(0.9 - near * 0.15, 0.08, swirl ** 0.7);
  let y = lerp(2.7 + high * 0.3, 1.64, swirl);
  if (t > NECK) {
    y = lerp(1.64, 0.5, ((t - NECK) / (1 - NECK)) ** 2);
    r = 0.05;
  }
  return out.set(Math.cos(a) * r, y, Math.sin(a) * r);
}
export const FEED_GLSL = /* glsl */ `
  vec3 feedPath(float t, vec4 seed) {
    float swirl = min(1.0, t / ${NECK});
    float a = seed.y * 6.2832 + swirl * swirl * 13.0;
    float r = mix(0.92 - seed.z * 0.12, 0.07, pow(swirl, 0.7));
    float y = mix(2.45 + seed.w * 0.3, 1.6, swirl);
    if (t > ${NECK}) {
      float fall = (t - ${NECK}) / ${(1 - NECK).toFixed(2)};
      y = mix(1.6, 0.45, fall * fall);
      r = 0.05 + 0.05 * seed.z;
    }
    return vec3(cos(a) * r, y, sin(a) * r);
  }
`;
