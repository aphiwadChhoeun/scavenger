// Particles for the converter machine. Sparks, smoke and motes are worked out
// on the GPU from a seed and an age, so a burst costs nothing to start.
import * as THREE from '../vendor/three/three.module.js';
import { NOISE, lampMaterial } from './parts.js';

const lerp = (a, b, t) => a + (b - a) * t;
const rand = (min, max) => min + Math.random() * (max - min);
const OVER = 99; // an age by which any burst has finished

function seeded(count, copies = 1) {
  const seeds = new Float32Array(count * copies * 4);
  for (let i = 0; i < count; i++) {
    const seed = [Math.random(), Math.random(), Math.random(), Math.random()];
    for (let j = 0; j < copies; j++) seeds.set(seed, (i * copies + j) * 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * copies * 3), 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 4));
  return geometry;
}

/** A burst that is started again by each hit. */
function burst(object) {
  const u = object.material.uniforms;
  object.frustumCulled = false;
  object.visible = false;
  return {
    object, uniforms: u,
    start(origin, color, power) {
      u.age.value = 0;
      u.origin.value.copy(origin);
      u.color.value.copy(color);
      u.power.value = power;
      object.visible = true;
    },
    stop() { u.age.value = OVER; object.visible = false; },
    update(dt) {
      u.age.value += dt;
      if (u.age.value > 3) object.visible = false;
    },
  };
}

/** Streaks thrown out from a point, which bounce once off the floor. */
export function createSparks(floor, count = 800) {
  const geometry = seeded(count, 2);
  geometry.setAttribute('tail', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [0, 1]).flat(), 1));
  const ground = floor.toFixed(2);
  return burst(new THREE.LineSegments(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { age: { value: OVER }, power: { value: 1 }, origin: { value: new THREE.Vector3() }, color: { value: new THREE.Color() } },
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      attribute float tail;
      uniform float age;
      uniform float power;
      uniform vec3 origin;
      varying float vLight;
      void main() {
        float life = 0.35 + seed.w * 1.1;
        float t = max(0.0, age - tail * 0.028);
        float a = seed.x * 6.2832;
        vec3 v = normalize(vec3(cos(a), seed.y * 2.0 - 0.7, sin(a))) * (1.0 + seed.z * seed.z * 6.5) * (0.45 + power * 0.65);
        vec3 p = origin + v * (1.0 - exp(-t * 2.2)) / 2.2 - vec3(0.0, 2.6 * t * t, 0.0);
        if (p.y < ${ground}) p.y = ${ground} + (${ground} - p.y) * 0.25;
        vLight = step(age, life) * step(seed.w * seed.x, power) * (1.0 - age / life);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      varying float vLight;
      void main() {
        if (vLight <= 0.0) discard;
        gl_FragColor = vec4((color * 3.5 + 0.9 * vLight) * vLight * 2.0, 1.0);
      }
    `,
  })));
}

/** Smoke that rolls out from a point. `pixels` is the height of the picture. */
export function createSmoke(count = 32) {
  return burst(new THREE.Points(seeded(count), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { age: { value: OVER }, power: { value: 1 }, origin: { value: new THREE.Vector3() }, color: { value: new THREE.Color() }, pixels: { value: 800 } },
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform float age;
      uniform float power;
      uniform float pixels;
      uniform vec3 origin;
      varying float vFade;
      varying float vTurn;
      void main() {
        float life = 1.1 + seed.w * 1.4;
        float spread = 1.0 - exp(-age * 2.4);
        float a = seed.x * 6.2832;
        vec3 p = origin + vec3(cos(a), 0.0, sin(a)) * spread * (0.6 + seed.y * 1.3) + vec3(0.0, (0.1 + seed.z * 0.7) * spread * 0.8 + age * 0.12, 0.0);
        vFade = max(0.0, 1.0 - age / life) * smoothstep(0.0, 0.08, age) * power;
        vTurn = seed.z * 6.28 + age * (seed.x - 0.5);
        vec4 at = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (0.35 + spread * 0.9) * pixels / -at.z * 1.5;
        gl_Position = projectionMatrix * at;
      }
    `,
    fragmentShader: NOISE + /* glsl */ `
      uniform vec3 color;
      varying float vFade;
      varying float vTurn;
      void main() {
        if (vFade <= 0.0) discard;
        vec2 p = gl_PointCoord - 0.5;
        float edge = smoothstep(1.0, 0.1, length(p) * 2.0);
        p = mat2(cos(vTurn), -sin(vTurn), sin(vTurn), cos(vTurn)) * p;
        gl_FragColor = vec4(mix(vec3(0.06, 0.07, 0.07), color, 0.35), edge * smoothstep(0.25, 0.75, fbm(vec3(p * 5.0, vTurn))) * vFade * 0.3);
      }
    `,
  })));
}

/** Fine motes carried along `pathGlsl`, which defines vec3 feedPath(float, vec4). */
export function createMotes(pathGlsl, count = 2600) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { flow: { value: 0 }, energy: { value: 0 }, a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, pixels: { value: 800 } },
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform float flow;
      uniform float energy;
      uniform float pixels;
      uniform vec3 a;
      uniform vec3 b;
      varying vec3 vLight;
      ${pathGlsl}
      void main() {
        float t = fract(seed.x + flow * (0.6 + seed.y * 0.8));
        vec4 at = modelViewMatrix * vec4(feedPath(t, seed), 1.0);
        float shown = smoothstep(seed.w - 0.05, seed.w + 0.05, 0.16 + energy);
        vLight = mix(a, b, smoothstep(0.55, 1.0, t)) * shown * smoothstep(0.0, 0.08, t) * (0.5 + energy * 1.6 + t);
        gl_PointSize = (0.021 + 0.048 * seed.z * seed.z) * pixels / -at.z;
        gl_Position = projectionMatrix * at;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vLight;
      void main() {
        float near = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0);
        gl_FragColor = vec4(vLight * near * near * near * 2.4, 1.0);
      }
    `,
  });
  const object = new THREE.Points(seeded(count), material);
  object.frustumCulled = false;
  return { object, uniforms: material.uniforms };
}

/** Lightning, drawn as ribbons that face the player. */
export function createLightning(max = 7, steps = 16) {
  const data = new Float32Array(max * steps * 18);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(data, 3).setUsage(THREE.DynamicDrawUsage));
  const material = lampMaterial();
  material.side = THREE.DoubleSide;
  material.uniforms.power.value = 4;
  const object = new THREE.Mesh(geometry, material);
  object.frustumCulled = false;
  object.visible = false;
  return {
    object, uniforms: material.uniforms,
    /** `bolts` are pairs of ends. An empty list hides it. */
    draw(bolts, width) {
      let n = 0;
      for (const [from, to] of bolts.slice(0, max)) {
        const path = Array.from({ length: steps + 1 }, (_, i) => {
          const t = i / steps, stray = Math.sin(t * Math.PI) * 0.16; // the ends stay put
          return ['x', 'y', 'z'].map((axis) => lerp(from[axis], to[axis], t) + rand(-stray, stray));
        });
        for (let i = 0; i < steps; i++) {
          const p = path[i], q = path[i + 1];
          const length = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
          const x = -(q[1] - p[1]) / length * width, y = (q[0] - p[0]) / length * width;
          for (const [end, side] of [[p, 1], [p, -1], [q, 1], [q, 1], [p, -1], [q, -1]]) {
            data[n++] = end[0] + x * side;
            data[n++] = end[1] + y * side;
            data[n++] = end[2];
          }
        }
      }
      geometry.setDrawRange(0, n / 3);
      geometry.attributes.position.needsUpdate = true;
      object.visible = n > 0;
    },
  };
}
