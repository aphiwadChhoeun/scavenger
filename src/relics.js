// The artifacts that circle the gem while their relic is equipped. Their
// sparks and lightning are in scene.js.
import * as THREE from '../vendor/three/three.module.js';
import { RELICS } from './config.js';

const TAU = Math.PI * 2;
const RADIUS = 1.14; // just outside the gem, inside the drones
const TRAIL = 1.25; // radians
const SIZE = 0.15;

function extrude(points, depth) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 1 })
    .translate(0, 0, -depth / 2);
}

/** Each model is about one unit in radius. Returns [geometry, isBright] pairs. */
const MODELS = {
  twin: () => [-1, 1].map((side) => [
    new THREE.OctahedronGeometry(0.62).scale(0.6, 1.5, 0.6).rotateZ(side * -0.3).translate(side * 0.42, side * 0.12, 0), side > 0]),
  storm: () => [[extrude([[0.25, 1], [-0.6, -0.12], [-0.08, -0.12], [-0.25, -1], [0.6, 0.2], [0.08, 0.2]], 0.2), true]],
  hive: () => [[0, 0], ...Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * TAU) * 0.62, Math.sin((i / 6) * TAU) * 0.62])]
    .map(([x, y], i) => [new THREE.CylinderGeometry(0.31, 0.31, i ? 0.35 : 0.6, 6).rotateX(Math.PI / 2).translate(x, y, 0), i === 0]),
  glass: () => [
    [new THREE.CylinderGeometry(0.1, 0.13, 1.5, 6).translate(0, -0.35, 0).rotateZ(-0.5), false],
    [extrude([[-0.65, 0.1], [-0.65, 0.65], [-0.45, 0.75], [0.45, 0.75], [0.65, 0.65], [0.65, 0.1], [0.45, 0], [-0.45, 0]], 0.4).translate(0, 0.15, 0).rotateZ(-0.5), true],
  ],
  echo: () => [
    [new THREE.IcosahedronGeometry(0.3), true],
    [new THREE.TorusGeometry(0.62, 0.07, 6, 28).rotateX(1.1), false],
    [new THREE.TorusGeometry(0.92, 0.06, 6, 32).rotateY(1), false],
  ],
};

function glowTexture() {
  const image = document.createElement('canvas');
  image.width = image.height = 64;
  const ctx = image.getContext('2d');
  const fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
  fade.addColorStop(0.3, 'rgba(255, 255, 255, 0.3)');
  fade.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(image);
}

/** An arc along the orbit that ends at the artifact and fades out behind it. */
function trailGeometry() {
  const geometry = new THREE.TorusGeometry(RADIUS, 0.013, 5, 48, TRAIL).rotateZ(-TRAIL);
  const at = geometry.attributes.position;
  const colors = [];
  for (let i = 0; i < at.count; i++) {
    const behind = -Math.atan2(at.getY(i), at.getX(i)) / TRAIL;
    const light = Math.max(0, 1 - behind) ** 2;
    colors.push(light, light, light);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

export function createRelics() {
  const group = new THREE.Group();
  // Low in front of the gem, high behind it, and leaning a little.
  const orbit = new THREE.Group();
  orbit.rotation.set(-1.05, 0, -0.22, 'ZXY');
  group.add(orbit);
  orbit.updateMatrixWorld();

  const texture = glowTexture();
  const arc = trailGeometry();
  const additive = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false };
  const relics = Object.fromEntries(RELICS.map(({ id, hue }) => {
    const color = new THREE.Color().setHSL(hue / 360, 0.85, 0.62);
    const materials = [false, true].map((bright) => new THREE.MeshStandardMaterial({
      color: new THREE.Color().setHSL(hue / 360, bright ? 0.7 : 0.45, bright ? 0.75 : 0.45),
      emissive: color, metalness: 0.35, roughness: 0.25, flatShading: true,
    }));
    const body = new THREE.Group();
    for (const [geometry, bright] of MODELS[id]()) body.add(new THREE.Mesh(geometry, materials[Number(bright)]));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, color, ...additive }));
    const trail = new THREE.Mesh(arc, new THREE.MeshBasicMaterial({ color, vertexColors: true, ...additive }));
    group.add(body, halo);
    orbit.add(trail);
    return [id, { body, halo, trail, color, materials, shown: 0, angle: null, kick: 0, wanted: false }];
  }));
  let last = 0;

  /**
   * Place the artifacts. `power(id)` is how brightly each should burn, 0 to 1.
   * Returns the ones that were just equipped.
   */
  function pose(equipped, time, power, calm) {
    const dt = Math.min(Math.max(time - last, 0), 0.1);
    last = time;
    const added = [];
    for (const [id, r] of Object.entries(relics)) {
      const slot = equipped.indexOf(id);
      if (slot >= 0) {
        const goal = (slot / equipped.length) * TAU;
        if (!r.wanted) {
          added.push(id);
          if (r.shown < 0.01) r.angle = goal;
        }
        // Slide round to make room when another relic comes or goes.
        const gap = Math.atan2(Math.sin(goal - r.angle), Math.cos(goal - r.angle));
        r.angle += gap * (1 - Math.exp(-dt * 4));
      }
      r.wanted = slot >= 0;
      r.shown += (Number(r.wanted) - r.shown) * (1 - Math.exp(-dt * 7));
      r.kick *= Math.exp(-dt * 5);
      const visible = r.shown > 0.01;
      r.body.visible = r.halo.visible = r.trail.visible = visible;
      if (!visible) continue;

      const a = (r.angle ?? 0) + time * (calm ? 0.12 : 0.55);
      const light = 0.35 + 0.65 * power(id) + r.kick * 1.2;
      r.body.position.set(Math.cos(a) * RADIUS, Math.sin(a) * RADIUS, 0).applyMatrix4(orbit.matrix);
      // Swing rather than spin, so the shape can always be recognised.
      r.body.rotation.set(0.15, Math.sin(time * 1.1 + r.angle) * (calm ? 0.2 : 0.75), Math.sin(time * 0.8 + r.angle) * 0.12);
      r.body.scale.setScalar(SIZE * r.shown * (1 + r.kick * (calm ? 0.1 : 0.4)));
      for (const m of r.materials) m.emissiveIntensity = 0.2 + 0.45 * light;
      r.halo.position.copy(r.body.position);
      r.halo.scale.setScalar(r.shown * (0.5 + 0.16 * light));
      r.halo.material.opacity = Math.min(1, 0.7 * light);
      r.trail.rotation.z = a;
      r.trail.material.color.copy(r.color).multiplyScalar(light * r.shown);
    }
    return added;
  }

  return {
    group,
    pose,
    /** Forget everything shown so far, so the next pose starts clean. */
    reset() {
      last = 0;
      for (const r of Object.values(relics)) Object.assign(r, { shown: 0, kick: 0, wanted: false });
    },
    kick(id) { if (relics[id].wanted) relics[id].kick = 1; },
    /** The middle of an artifact, in the world. */
    center: (id) => relics[id].body.position.clone(),
  };
}
