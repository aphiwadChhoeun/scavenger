// The mining drones: how they look and move. Their lasers are in scene.js.
//
// Every drone is made of the same parts, and each part is drawn for all drones
// at once, so twelve drones cost no more draw calls than one.
import * as THREE from '../vendor/three/three.module.js';

const TAU = Math.PI * 2;
const SIZE = 1.3;
const FAN_X = 0.082, FAN_Z = -0.006;
const TWIN_X = 0.016;
const LASER_COLOR = '#bfe6ff';
const SALVAGE = ['#d8cbb0', '#b5654a', '#6f9c8c', '#c2b8a8', '#8b8f96']; // mismatched panels

// Once the ring is full, each level gives one drone the next look. Parts are
// added by `from` and `until` in createDrones(); these are the paint colours.
export const LOOKS = [
  { name: 'Salvage' }, // painted from SALVAGE
  { name: 'Plated', hull: '#dde2e0', ducts: '#8f9a9c', plates: '#c3cbca' },
  { name: 'Twin-barrel', hull: '#7f9aa8', ducts: '#56666f', plates: '#a9bcc5' },
  { name: 'Winged', hull: '#39444d', ducts: '#2b333a', plates: '#5d6c78' },
  { name: 'Crystal-core', hull: '#4a4668', ducts: '#34324a', plates: '#7a78a0' },
  { name: 'Relic', hull: '#ece6d8', ducts: '#4b4a50', plates: '#d8d0bd' },
];

/** Which look drone `i` has when the player owns `level` and `max` are drawn. */
export const lookOf = (level, i, max) => Math.min(LOOKS.length - 1, Math.max(0, Math.floor((level - 1 - i) / max)));

const PAINTED = ['hull', 'ducts', 'plates']; // parts whose colour depends on the look

const ease = (t) => 1 - (1 - t) ** 3;
const FLIGHT = 0.9; // seconds to fly in or out
/** Where a drone is after `dt`: 0 is off the screen, 1 is in its place. */
export const arrival = (at, dt, here) => Math.min(1, Math.max(0, at + (here ? dt : -dt) / FLIGHT));

/** A small lit room, so metal has something to reflect. */
function createReflections(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color('#1c2626');
  const lamp = (color, power, position, size) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) }));
    mesh.position.set(...position);
    room.add(mesh);
  };
  lamp('#fff2dc', 9, [-3, 4, 3], [3, 0.2, 3]);
  lamp('#cfe8ff', 5, [4, 1, 2], [0.2, 3, 2]);
  lamp('#ffffff', 3, [0, 1, 5], [4, 0.6, 0.2]);
  const maker = new THREE.PMREMGenerator(renderer);
  const { texture } = maker.fromScene(room, 0.03);
  maker.dispose();
  room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return texture;
}

// Shapes face +z (towards the gem) with +y up (towards the player).
function hullShape() {
  // [z, half width, height] along the body: tail, shoulders, cheeks, nose.
  const rings = [[-0.085, 0.018, 0.016], [-0.06, 0.036, 0.03], [0, 0.044, 0.036], [0.045, 0.03, 0.026], [0.075, 0.013, 0.012]];
  const around = (z, w, h) => [[w, 0], [w * 0.62, h], [-w * 0.62, h], [-w, 0], [-w * 0.55, -h * 0.8], [w * 0.55, -h * 0.8]].map(([x, y]) => [x, y, z]);
  const corners = rings.map((r) => around(...r));
  const triangles = [];
  for (let r = 0; r < corners.length - 1; r++) {
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6;
      const [a, b, c, d] = [corners[r][i], corners[r][j], corners[r + 1][j], corners[r + 1][i]];
      triangles.push(a, b, c, a, c, d);
    }
  }
  const first = corners[0], last = corners[corners.length - 1];
  for (let i = 1; i < 5; i++) triangles.push(first[0], first[i + 1], first[i], last[0], last[i], last[i + 1]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(triangles.flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Join simple shapes into one, so they can be drawn together. */
function join(...shapes) {
  const position = [], normal = [];
  for (const shape of shapes) {
    const flat = shape.index ? shape.toNonIndexed() : shape;
    position.push(...flat.attributes.position.array);
    normal.push(...flat.attributes.normal.array);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  return geometry;
}

const box = (w, h, d, x, y, z, turn = 0) => new THREE.BoxGeometry(w, h, d).rotateY(turn).translate(x, y, z);
const both = (make) => [make(1), make(-1)];

/** A thin wing swept back under one fan. `side` is 1 or -1. */
function wingShape(side) {
  const outline = [[0.03, 0.02], [0.185, -0.085], [0.19, -0.125], [0.03, -0.07]]; // x, z
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(side * x, z)));
  return new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, -0.009, 0);
}

export function createDrones(renderer, max) {
  const reflections = createReflections(renderer);
  const metal = (color, roughness, metalness) => new THREE.MeshStandardMaterial({
    color, roughness, metalness, flatShading: true, envMap: reflections, envMapIntensity: 1.1,
  });
  const light = (opacity = 1) => new THREE.MeshBasicMaterial({
    transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });

  const crystalMaterial = metal('#9fd4ff', 0.15, 0.1);
  crystalMaterial.emissive.set('#2f7fc4');
  const darkMetal = metal('#4a4d4e', 0.38, 0.75);

  // name: [shape, material, the looks that have it (all, if left out)]
  const parts = {
    hull: [hullShape(), metal('#ffffff', 0.5, 0.35)],
    ducts: [join(...both((s) => new THREE.TorusGeometry(0.041, 0.0065, 6, 18).rotateX(Math.PI / 2).translate(s * FAN_X, 0.004, FAN_Z))), metal('#ffffff', 0.45, 0.4)],
    frame: [join(
      ...both((s) => box(0.045, 0.008, 0.016, s * 0.05, 0.002, FAN_Z)),
      ...both((s) => new THREE.CylinderGeometry(0.009, 0.009, 0.014, 8).translate(s * FAN_X, 0.004, FAN_Z)),
      ...both((s) => box(0.006, 0.02, 0.036, s * 0.027, 0.018, -0.078, s * 0.35)), // tail fins
      box(0.03, 0.006, 0.05, 0, 0.036, -0.018), // top panel
    ), darkMetal],
    barrel: [join(
      new THREE.CylinderGeometry(0.0085, 0.012, 0.05, 8).rotateX(Math.PI / 2).translate(0, 0, 0.092),
      new THREE.TorusGeometry(0.0125, 0.0035, 5, 10).translate(0, 0, 0.108),
    ), darkMetal, { until: 1 }],
    fanLeft: [box(0.07, 0.003, 0.01, 0, 0, 0), metal('#9aa3a5', 0.4, 0.6)],
    fanRight: [box(0.07, 0.003, 0.01, 0, 0, 0), null],
    blur: [join(...both((s) => new THREE.CircleGeometry(0.037, 18).rotateX(-Math.PI / 2).translate(s * FAN_X, 0.006, FAN_Z))), light(0.13)],
    sensor: [new THREE.SphereGeometry(0.0115, 10, 6).scale(1.25, 0.8, 1).translate(0, 0.031, 0.032), new THREE.MeshBasicMaterial()],
    muzzle: [new THREE.SphereGeometry(0.0095, 8, 6).translate(0, 0, 0.119), new THREE.MeshBasicMaterial(), { until: 1 }],
    engine: [new THREE.ConeGeometry(0.014, 0.07, 8, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.118), light(0.5), { until: 1 }],

    plates: [join(
      ...both((s) => box(0.012, 0.03, 0.055, s * 0.037, 0.014, 0.043, s * -0.3)), // cheeks
      ...both((s) => box(0.012, 0.024, 0.07, s * 0.128, 0.004, FAN_Z)), // fan guards
    ), metal('#ffffff', 0.35, 0.5), { from: 1 }],
    twinBarrel: [join(
      ...both((s) => new THREE.CylinderGeometry(0.008, 0.011, 0.066, 8).rotateX(Math.PI / 2).translate(s * TWIN_X, 0, 0.095)),
      ...both((s) => new THREE.TorusGeometry(0.0115, 0.0035, 5, 10).translate(s * TWIN_X, 0, 0.118)),
      ...both((s) => new THREE.CylinderGeometry(0.017, 0.013, 0.034, 8).rotateX(-Math.PI / 2).translate(s * 0.023, 0, -0.082)), // engine pods
    ), darkMetal, { from: 2 }],
    twinMuzzle: [join(...both((s) => new THREE.SphereGeometry(0.009, 8, 6).translate(s * TWIN_X, 0, 0.129))), new THREE.MeshBasicMaterial(), { from: 2 }],
    twinEngine: [join(...both((s) => new THREE.ConeGeometry(0.016, 0.07, 8, 1, true).rotateX(-Math.PI / 2).translate(s * 0.023, 0, -0.132))), light(0.5), { from: 2 }],
    wings: [join(...both(wingShape)), metal('#596873', 0.4, 0.6), { from: 3 }],
    crystal: [new THREE.OctahedronGeometry(0.024).scale(0.8, 1, 1.35).translate(0, 0.054, -0.02), crystalMaterial, { from: 4 }],
    trim: [join(
      ...both((s) => new THREE.TorusGeometry(0.048, 0.0035, 5, 20).rotateX(Math.PI / 2).translate(s * FAN_X, 0.009, FAN_Z)),
      ...both((s) => box(0.006, 0.006, 0.075, s * 0.152, -0.009, -0.078, s * -0.75)), // wing edges
    ), metal('#d3c69c', 0.28, 0.8), { from: 5 }], // pale: amber belongs to weak points
    halo: [new THREE.TorusGeometry(0.05, 0.0028, 5, 28).rotateX(Math.PI / 2).translate(0, 0.066, -0.02), light(0.8), { from: 5 }],
  };
  parts.fanRight[1] = parts.fanLeft[1];

  const group = new THREE.Group();
  const meshes = {};
  const wears = {}; // wears[part](look): does a drone with that look have it?
  const paint = new THREE.Color();
  for (const [name, [geometry, material, { from = 0, until = Infinity } = {}]] of Object.entries(parts)) {
    const mesh = new THREE.InstancedMesh(geometry, material, max);
    mesh.frustumCulled = false; // the drones move far from where the shape is
    if (material.transparent) mesh.renderOrder = 3;
    if (PAINTED.includes(name) || material.isMeshBasicMaterial) {
      for (let i = 0; i < max; i++) mesh.setColorAt(i, paint.set(LASER_COLOR));
    }
    wears[name] = (look) => look >= from && look <= until;
    meshes[name] = mesh;
    group.add(mesh);
  }
  const bodyParts = Object.keys(parts).filter((name) => !name.startsWith('fan'));

  function repaint(i, look) {
    const colors = look ? LOOKS[look] : { hull: SALVAGE[i % SALVAGE.length], ducts: SALVAGE[(i * 2 + 3) % SALVAGE.length], plates: '#ffffff' };
    for (const name of PAINTED) {
      meshes[name].setColorAt(i, paint.set(colors[name]));
      meshes[name].instanceColor.needsUpdate = true;
    }
  }

  const drones = Array.from({ length: max }, (_, i) => ({
    arrived: 0, // 0 off screen, 1 in place
    kick: 0, // recoil from firing
    look: -1, // index in LOOKS, -1 before it is first drawn
    pop: 0, // swells when it gets a new look
    barrel: 1, // which side fires next, once there are two
    spin: i * 1.3,
    matrix: new THREE.Matrix4(),
  }));
  let shown = 0;
  let present = true;
  let last = 0;

  const at = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3();
  const basis = new THREE.Matrix4(), hidden = new THREE.Matrix4().makeScale(0, 0, 0), local = new THREE.Matrix4(), glow = new THREE.Color();
  const laser = new THREE.Color(LASER_COLOR);

  /**
   * Place the drones for an upgrade `level`. `charge` runs from 0 to 1 between
   * shots, and `edge` is how far the side of the screen is from the gem.
   * When they are not `here`, they fly off, or shrink if motion is reduced.
   * Returns the drones that just changed look in front of the player.
   */
  function pose(level, time, charge, edge, calm, here = true) {
    present = here;
    const gone = !here && drones.every((d) => d.arrived === 0);
    const count = gone ? 0 : Math.min(level, max);
    const changed = [];
    const dt = Math.min(Math.max(time - last, 0), 0.1);
    last = time;
    const sway = calm ? 0.3 : 1;
    const wide = Math.min(1.3, edge / 1.1 - 0.2); // keep tails on the screen
    for (let i = count; i < shown; i++) drones[i].arrived = 0;
    shown = count;

    for (let i = 0; i < count; i++) {
      const d = drones[i];
      const look = lookOf(level, i, max);
      if (look !== d.look) {
        if (look > d.look && d.arrived > 0 && here) {
          d.pop = 1;
          changed.push(i);
        }
        d.look = look;
        repaint(i, look);
      }
      // Fly in one after another.
      if (!here || i === 0 || drones[i - 1].arrived > 0.12) d.arrived = arrival(d.arrived, dt, here);
      d.kick *= Math.exp(-dt * 11);
      d.pop *= Math.exp(-dt * 5);
      d.spin += dt * (26 + charge * 14);

      const a = time * 0.4 + (i / count) * TAU;
      const bob = Math.sin(time * 1.9 + i * 1.7) * 0.03 * sway;
      const out = 1 + bob + (calm ? 0 : (1 - ease(d.arrived)) * 1.3) + d.kick * 0.055;
      at.set(Math.cos(a) * wide * out, -Math.sin(a) * 1.15 * out, 0.3 * Math.sin(a * 2 + 0.6) + 0.15);

      // Nose at the gem, back towards the player and a little upwards, so the
      // fans always show. Then lean into the orbit and wobble.
      z.copy(at).setZ(at.z * 0.5).negate().normalize();
      y.set(0, 0.5, 1).normalize();
      x.crossVectors(y, z).normalize();
      y.crossVectors(z, x);
      const roll = (0.22 + Math.sin(time * 1.3 + i * 2.1) * 0.16) * sway;
      const pitch = Math.sin(time * 1.6 + i) * 0.07 * sway - d.kick * 0.3;
      d.matrix.makeBasis(x, y, z)
        .multiply(basis.makeRotationZ(roll))
        .multiply(basis.makeRotationX(pitch))
        .scale(x.setScalar(SIZE * (d.arrived === 0 ? 0 : calm ? ease(d.arrived) : 1) * (1 + d.pop * (calm ? 0.1 : 0.35))))
        .setPosition(at);

      for (const name of bodyParts) meshes[name].setMatrixAt(i, wears[name](look) ? d.matrix : hidden);
      for (const [mesh, side] of [[meshes.fanLeft, -1], [meshes.fanRight, 1]]) {
        local.makeRotationY(d.spin * side).setPosition(side * FAN_X, 0.006, FAN_Z);
        mesh.setMatrixAt(i, local.premultiply(d.matrix));
      }
      // The nose brightens as the laser charges, and flares when it fires.
      glow.copy(laser).multiplyScalar(0.25 + charge * charge * 0.75 + d.kick * 1.5);
      meshes.muzzle.setColorAt(i, glow);
      meshes.twinMuzzle.setColorAt(i, glow);
      meshes.sensor.setColorAt(i, glow.copy(laser).multiplyScalar(0.75 + 0.25 * Math.sin(time * 3 + i * 2)));
      glow.copy(laser).multiplyScalar(0.55 + 0.2 * Math.sin(time * 31 + i * 5) + (1 - d.arrived));
      meshes.engine.setColorAt(i, glow);
      meshes.twinEngine.setColorAt(i, glow);
      meshes.halo.setColorAt(i, glow.copy(laser).multiplyScalar(0.6 + 0.2 * Math.sin(time * 2 + i)));
    }
    for (const [name, mesh] of Object.entries(meshes)) {
      mesh.count = count;
      mesh.visible = drones.some((d, i) => i < count && wears[name](d.look)); // skip empty draw calls
      mesh.instanceMatrix.needsUpdate = true;
    }
    for (const name of ['muzzle', 'twinMuzzle', 'sensor', 'engine', 'twinEngine', 'halo']) meshes[name].instanceColor.needsUpdate = true;
    return changed;
  }

  return {
    group,
    pose,
    kick(i) {
      drones[i].kick = 1;
      drones[i].barrel *= -1;
    },
    ready: (i) => present && i < shown && drones[i].arrived > 0.8,
    /** The tip of a drone's laser, in the world. */
    muzzle(i) {
      const { look, barrel, matrix } = drones[i];
      const tip = wears.twinBarrel(look) ? new THREE.Vector3(barrel * TWIN_X, 0, 0.135) : new THREE.Vector3(0, 0, 0.125);
      return tip.applyMatrix4(matrix);
    },
    /** The middle of a drone, in the world. */
    center: (i) => new THREE.Vector3().setFromMatrixPosition(drones[i].matrix),
  };
}
