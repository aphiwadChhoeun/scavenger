import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/three.module.js';
import { LOOKS } from '../src/drones.js';
import { createModels } from '../src/dronemodels.js';

const models = createModels();
const drone = { seed: 0, kick: 0 };
const shapes = ({ body, movers }) => [[body, new THREE.Matrix4()], ...movers.map(({ shape, pose }) => [shape, pose(new THREE.Matrix4(), 0, drone)])];

/** The squares a drone covers, seen by the player. */
function outline(model) {
  const cells = new Set(), size = 0.012, corner = [0, 1, 2].map(() => new THREE.Vector3());
  for (const [shape, matrix] of shapes(model)) {
    const p = shape.attributes.position;
    for (let i = 0; i < p.count; i += 3) {
      corner.forEach((c, k) => c.fromBufferAttribute(p, i + k).applyMatrix4(matrix));
      for (let u = 0; u <= 12; u++) for (let v = 0; v <= 12 - u; v++) {
        const at = (axis) => Math.round((corner[0][axis] * u + corner[1][axis] * v + corner[2][axis] * (12 - u - v)) / 12 / size);
        cells.add(`${at('x')},${at('z')}`);
      }
    }
  }
  return cells;
}

test('there is a model for each look, sound and small enough to draw twelve of', () => {
  assert.equal(models.length, LOOKS.length);
  models.forEach((model, i) => {
    let triangles = 0;
    for (const [shape, matrix] of shapes(model)) {
      triangles += shape.attributes.position.count / 3;
      for (const [name, { array }] of Object.entries(shape.attributes)) assert.ok(array.every(Number.isFinite), `${LOOKS[i].name} ${name}`);
      const box = new THREE.Box3().setFromBufferAttribute(shape.attributes.position).applyMatrix4(matrix);
      for (const side of [box.min, box.max]) assert.ok(Math.abs(side.x) < 0.22 && Math.abs(side.z) < 0.23, `${LOOKS[i].name} is too big`);
    }
    assert.ok(triangles < 7000, `${LOOKS[i].name} has ${triangles} triangles`);
    for (const part of ['fans', 'flames', 'tips']) assert.ok(model[part].length <= 2, `${LOOKS[i].name} ${part}`);
  });
});

test('no two looks share an outline', () => {
  const outlines = models.map(outline);
  outlines.forEach((a, i) => outlines.slice(i + 1).forEach((b, n) => {
    const both = [...a].filter((cell) => b.has(cell)).length;
    const share = both / (a.size + b.size - both);
    assert.ok(share < 0.75, `${LOOKS[i].name} and ${LOOKS[i + 1 + n].name} overlap ${share.toFixed(2)}`);
  }));
});

test('lasers leave from the front of the hull', () => {
  models.forEach((model, i) => {
    const { max } = new THREE.Box3().setFromBufferAttribute(model.body.attributes.position);
    for (const tip of model.tips) assert.ok(tip[2] > 0.1 && tip[2] > max.z - 0.03, LOOKS[i].name);
  });
});
