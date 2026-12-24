// The mining drones: where they are and how they move. Their shapes are in
// dronemodels.js, their materials in dronelight.js, and scene.js lays the lasers.
//
// Each shape is drawn for all drones at once, so twelve drones cost no more
// draw calls than one.
import * as THREE from '../vendor/three/three.module.js';
import { createModels, fanShape } from './dronemodels.js';
import { LASER, blurMaterial, flameMaterial, hullMaterial, sparkMaterial } from './dronelight.js';

const TAU = Math.PI * 2;
const SIZE = 1.3;
const SALVAGE = ['#d6bf8c', '#b5593b', '#5f9384', '#b9ac98', '#7f878f']; // mismatched hulls

// Once the ring is full, each level gives one drone the next look. Their
// models are in the same order in dronemodels.js.
export const LOOKS = [{ name: 'Salvage' }, { name: 'Plated' }, { name: 'Twin-barrel' }, { name: 'Winged' }, { name: 'Crystal-core' }, { name: 'Relic' }];

/** Which look drone `i` has when the player owns `level` and `max` are drawn. */
export const lookOf = (level, i, max) => Math.min(LOOKS.length - 1, Math.max(0, Math.floor((level - 1 - i) / max)));

const ease = (t) => 1 - (1 - t) ** 3;
const FLIGHT = 0.9; // seconds to fly in or out
/** Where a drone is after `dt`: 0 is off the screen, 1 is in its place. */
export const arrival = (at, dt, here) => Math.min(1, Math.max(0, at + (here ? dt : -dt) / FLIGHT));

export const RECOIL = 1.1; // how fast a shot throws a drone back
/** Pull a drone back to its place after a shot. Short steps, or slow frames would shake it apart. */
export function spring(d, dt) {
  const steps = Math.max(1, Math.ceil(dt * 120));
  for (let i = 0; i < steps; i++) {
    d.push += (-d.recoil * 260 - d.push * 15) * (dt / steps);
    d.recoil = Math.min(0.1, d.recoil + d.push * (dt / steps));
  }
}

export function createDrones(renderer, max) {
  const group = new THREE.Group();
  const gemLight = new THREE.Color(0, 0, 0);
  const hull = hullMaterial(renderer, gemLight);
  const models = createModels();
  const each = (count, size) => new THREE.InstancedBufferAttribute(new Float32Array(count * size), size);
  const power = each(max, 4), paint = each(max, 3); // for the hull shader, one entry for each drone
  const fanPower = each(max * 2, 4);

  function add(geometry, material, count) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false; // the drones move far from where the shape is
    group.add(mesh);
    return mesh;
  }
  function solid(geometry, count = max, itsPower = power, itsPaint = paint) {
    geometry.setAttribute('drone', itsPower);
    geometry.setAttribute('paint', itsPaint);
    return add(geometry, hull, count);
  }
  function light(geometry, material) {
    const mesh = add(geometry, material, max * 2);
    mesh.renderOrder = 3;
    for (let i = 0; i < max * 2; i++) mesh.setColorAt(i, LASER);
    return mesh;
  }
  const looks = models.map(({ body, movers }) => [
    { mesh: solid(body) },
    ...movers.map(({ shape, pose }) => ({ mesh: solid(shape), pose })),
  ]);
  const fans = solid(fanShape(), max * 2, fanPower, each(max * 2, 3));
  const blurs = light(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), blurMaterial());
  const flames = light(new THREE.CylinderGeometry(1, 0.15, 1, 14, 4, true).translate(0, -0.5, 0).rotateX(Math.PI / 2), flameMaterial());
  const sparks = light(new THREE.IcosahedronGeometry(1, 2), sparkMaterial());

  const drones = Array.from({ length: max }, (_, i) => ({
    arrived: 0, // 0 off screen, 1 in place
    kick: 0, // glow left from firing
    recoil: 0, push: 0, // how far a shot has thrown it back, and how fast
    look: -1, // index in LOOKS, -1 before it is first drawn
    pop: 0, // parts still flying together after it gets a new look
    barrel: 0, // counts shots, so two guns take turns
    spin: i * 1.3,
    seed: i * 2.4, // keeps drones from moving as one
    matrix: new THREE.Matrix4(),
  }));
  let shown = 0;
  let present = true;
  let last = 0;

  const at = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), scale = new THREE.Vector3();
  const basis = new THREE.Matrix4(), local = new THREE.Matrix4(), glow = new THREE.Color();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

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
    const steady = 1 - charge * charge * 0.8; // they settle to aim
    const ready = charge * charge;
    for (let i = count; i < shown; i++) drones[i].arrived = 0;
    shown = count;
    let fan = 0, flame = 0, spark = 0;

    for (let i = 0; i < count; i++) {
      const d = drones[i];
      const look = lookOf(level, i, max);
      if (look !== d.look) {
        if (look > d.look && d.arrived > 0 && here) {
          d.pop = 1;
          changed.push(i);
        }
        d.look = look;
        paint.setXYZ(i, ...glow.set(SALVAGE[i % SALVAGE.length]).toArray());
        paint.needsUpdate = true;
      }
      // Fly in one after another.
      if (!here || i === 0 || drones[i - 1].arrived > 0.12) d.arrived = arrival(d.arrived, dt, here);
      d.kick *= Math.exp(-dt * 11);
      d.pop *= Math.exp(-dt * 4.2);
      d.spin += dt * (26 + charge * 14);
      spring(d, dt);

      const away = 1 - ease(d.arrived);
      const back = d.recoil * sway;
      const a = time * 0.4 + (i / count) * TAU + Math.sin(time * 0.7 + d.seed) * 0.035 * sway;
      const bob = (Math.sin(time * 1.9 + d.seed) * 0.026 + Math.sin(time * 0.83 + d.seed * 2) * 0.02) * sway;
      const out = 1 + bob + (calm ? 0 : away * 1.3) + back;
      at.set(Math.cos(a) * wide * out, -Math.sin(a) * 1.15 * out, 0.3 * Math.sin(a * 2 + 0.6) + 0.15);

      // Nose at the gem, back towards the player and a little upwards, so the
      // top always shows. Then lean into the orbit and wobble.
      z.copy(at).setZ(at.z * 0.5).negate().normalize();
      y.set(0, 0.5, 1).normalize();
      x.crossVectors(y, z).normalize();
      y.crossVectors(z, x);
      const yaw = Math.sin(time * 0.9 + d.seed * 3) * 0.13 * steady * sway;
      const roll = (0.3 + Math.sin(time * 1.1 + d.seed) * 0.24 * steady + away * 1.2) * sway;
      const pitch = Math.sin(time * 1.4 + d.seed) * 0.09 * steady * sway - back * 3;
      d.matrix.makeBasis(x, y, z)
        .multiply(basis.makeRotationY(yaw))
        .multiply(basis.makeRotationZ(roll))
        .multiply(basis.makeRotationX(pitch))
        .scale(scale.setScalar(SIZE * (d.arrived === 0 ? 0 : calm ? ease(d.arrived) : 1)))
        .setPosition(at);

      power.setXYZW(i, 0.8 + 0.2 * Math.sin(time * 3 + d.seed), Math.max(charge, d.kick), d.seed, calm ? 0 : d.pop * d.pop);
      looks.forEach((parts, n) => {
        for (const { mesh, pose: move } of parts) {
          if (n !== look) mesh.setMatrixAt(i, hidden);
          else mesh.setMatrixAt(i, move ? move(local, time * sway, d).premultiply(d.matrix) : d.matrix);
        }
      });

      const model = models[look];
      for (const [n, [fx, fy, fz, r]] of model.fans.entries()) {
        fanPower.setXYZW(fan, 1, 0, d.seed, 0);
        fans.setMatrixAt(fan, local.makeRotationY(d.spin * (n ? -1 : 1)).scale(scale.set(r, 0.03, r)).setPosition(fx, fy, fz).premultiply(d.matrix));
        blurs.setMatrixAt(fan++, local.makeScale(r, 1, r).setPosition(fx, fy + 0.007, fz).premultiply(d.matrix));
      }
      const flicker = calm ? 1 : 0.85 + 0.15 * Math.sin(time * 33 + d.seed);
      for (const [fx, fy, fz, r, length] of model.flames) {
        const long = length * (flicker + (calm ? 0 : away * 1.5) + d.kick * 0.5 * sway);
        flames.setMatrixAt(flame, local.makeScale(r, r, long).setPosition(fx, fy, fz).premultiply(d.matrix));
        flames.setColorAt(flame++, glow.setScalar(flicker));
      }
      // Energy gathers at every muzzle, and flares at the one that fires.
      for (const [n, tip] of model.tips.entries()) {
        const fired = n === d.barrel % model.tips.length ? d.kick : 0;
        const size = 0.007 + ready * 0.01 + fired * 0.03;
        sparks.setMatrixAt(spark, local.makeScale(size, size, size * (1 + fired)).setPosition(...tip).premultiply(d.matrix));
        sparks.setColorAt(spark++, glow.setScalar(0.2 + ready * 0.8 + fired * 2));
      }
    }

    looks.forEach((parts, n) => {
      const worn = drones.some((d, i) => i < count && d.look === n); // skip empty draw calls
      for (const { mesh } of parts) {
        mesh.count = count;
        mesh.visible = worn;
        mesh.instanceMatrix.needsUpdate = worn;
      }
    });
    for (const [mesh, n] of [[fans, fan], [blurs, fan], [flames, flame], [sparks, spark]]) {
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    power.needsUpdate = fanPower.needsUpdate = true;
    return changed;
  }

  return {
    group,
    pose,
    /** The gem's light, which falls on the side of each drone that faces it. */
    light(color, strength) { gemLight.copy(color).multiplyScalar(strength); },
    kick(i) {
      drones[i].kick = 1;
      drones[i].push = RECOIL;
      drones[i].barrel++;
    },
    ready: (i) => present && i < shown && drones[i].arrived > 0.8,
    /** The tip of a drone's laser, in the world. */
    muzzle(i) {
      const { look, barrel, matrix } = drones[i];
      const { tips } = models[look];
      return new THREE.Vector3(...tips[barrel % tips.length]).applyMatrix4(matrix);
    },
    /** The middle of a drone, in the world. */
    center: (i) => new THREE.Vector3().setFromMatrixPosition(drones[i].matrix),
  };
}
