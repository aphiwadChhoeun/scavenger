// How a gem changes with mastery: glowing veins, then small crystals growing on
// it, then a crown of floating shards. The veins are drawn by crystal.js.
import * as THREE from '../vendor/three/three.module.js';
import { GEMS } from './config.js';
import { frontHit, seededRandom } from './gems.js';
import { growthSpots } from './targets.js';

const TAU = Math.PI * 2;
const GROWTHS = 11, CROWN = 9;
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

export function createLooks() {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.18, metalness: 0.15, emissiveIntensity: 0.9 });
  // Each stands on its base and points up the y axis, one unit long.
  const spike = new THREE.CylinderGeometry(0.2, 0.26, 0.7, 6).translate(0, 0.35, 0);
  const tip = new THREE.ConeGeometry(0.2, 0.3, 6).translate(0, 0.85, 0);
  const layers = [spike, tip].map((shape) => new THREE.InstancedMesh(shape, material, GROWTHS));
  const crown = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1).scale(0.34, 1, 0.34), material, CROWN);
  for (const mesh of [...layers, crown]) mesh.frustumCulled = false;
  group.add(...layers, crown);

  let growths = [], stage = 0;
  const pose = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), way = new THREE.Vector3();

  /** Leave out any growth whose piece of the gem has broken off. */
  function setLevel(solids) {
    layers.forEach((mesh) => { mesh.visible = stage >= 2; });
    growths.forEach(({ point, normal, size }, i) => {
      const under = frontHit(solids, point[0], point[1]);
      const here = under && Math.abs(under.point[2] - point[2]) < 0.02;
      if (here) {
        pose.position.fromArray(point).addScaledVector(way.fromArray(normal), -0.015);
        pose.quaternion.setFromUnitVectors(up, way);
        pose.scale.set(size * 1.05, size, size * 1.05);
        pose.updateMatrix();
      }
      for (const mesh of layers) mesh.setMatrixAt(i, here ? pose.matrix : HIDDEN);
    });
    for (const mesh of layers) {
      mesh.count = growths.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    group,
    /** Dress a whole gem, given its place in GEMS. `next` is its look, 0 to 3. */
    setGem(gem, index, next) {
      stage = next;
      const { hue } = GEMS[index];
      material.color.setHSL(((hue + 14) % 360) / 360, 0.75, 0.6);
      material.emissive.setHSL(hue / 360, 0.9, 0.3);
      growths = stage >= 2 ? growthSpots(gem.levels[0], GROWTHS, seededRandom(index + 40)) : [];
      crown.visible = stage >= 3;
      setLevel(gem.levels[0]);
    },
    setLevel,
    /** Turn the crown. */
    pose(time, calm) {
      if (!crown.visible) return;
      const turn = calm ? 0 : time * 0.35;
      for (let i = 0; i < CROWN; i++) {
        const a = turn + (i / CROWN) * TAU, tall = i % 2 ? 0.11 : 0.18;
        pose.position.set(Math.cos(a) * 0.5, 0.92 + (calm ? 0 : Math.sin(time * 1.4 + i * 2) * 0.015), Math.sin(a) * 0.5);
        pose.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3);
        pose.scale.setScalar(tall);
        pose.updateMatrix();
        crown.setMatrixAt(i, pose.matrix);
      }
      crown.instanceMatrix.needsUpdate = true;
    },
    dispose() { for (const mesh of [...layers, crown]) mesh.geometry.dispose(); material.dispose(); },
  };
}
