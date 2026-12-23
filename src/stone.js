// A rare find: a clearer copy of a gem with a lost object sealed inside.
import * as THREE from '../vendor/three/three.module.js';
import { GEMS } from './config.js';
import { MAX_WEAK, crystalMesh, dispose } from './crystal.js';
import { buildGem } from './gems.js';
import { OBJECTS } from './objects.js';

const masks = []; // drawn once each, then shared by every copy of a stone

function maskFor(gem) {
  if (masks[gem]) return masks[gem];
  const image = document.createElement('canvas');
  image.width = image.height = 256;
  const ctx = image.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 256, 256);
  OBJECTS[gem].draw(ctx);
  const texture = new THREE.CanvasTexture(image);
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return (masks[gem] = texture);
}

export function createStone(gem) {
  const { hue } = GEMS[gem];
  const { size, at, tilt } = OBJECTS[gem];
  const look = {
    tint: { value: new THREE.Color().setHSL(hue / 360, 0.8, 0.6) },
    glow: { value: new THREE.Color().setHSL(((hue + 12) % 360) / 360, 0.9, 0.5) },
    heart: { value: new THREE.Vector3(0, 0, -0.1) },
    heat: { value: 0.12 },
    weak: { value: Array.from({ length: MAX_WEAK }, () => new THREE.Vector4(0, 0, 0, 0)) },
  };
  const object = {
    objectMask: { value: maskFor(gem) },
    objectTurn: { value: new THREE.Matrix3() },
    objectAt: { value: new THREE.Vector3(...at) },
    objectSize: { value: size },
    fade: { value: 1 },
  };
  const group = new THREE.Group();
  group.add(...buildGem(gem + 1).levels[0].map((solid) => crystalMesh(solid, look, object)));

  const angle = new THREE.Euler();
  const turned = new THREE.Matrix4();
  return {
    group,
    /** Turn the stone and, more slowly, the object. It never faces far away. */
    pose(time, calm = false) {
      const sway = calm ? 0 : 1;
      group.rotation.set(0.08 + Math.sin(time * 0.5) * 0.08 * sway, Math.sin(time * 0.7) * 0.4 * sway, 0);
      angle.set(tilt[0] + Math.sin(time * 0.43) * 0.12 * sway, tilt[1] + Math.sin(time * 0.31) * 0.3 * sway, 0);
      object.objectTurn.value.setFromMatrix4(turned.makeRotationFromEuler(angle));
    },
    /** How brightly it glows from inside. */
    light(value) { look.heat.value = value; },
    fade(value) {
      object.fade.value = value;
      for (const { material } of group.children) material.transparent = value < 1;
    },
    dispose() {
      [...group.children].forEach(dispose);
      group.removeFromParent();
    },
  };
}
