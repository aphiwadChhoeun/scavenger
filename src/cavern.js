// The cave around the gem: rock, a lake that reflects it, small crystals and
// the light between them. Holds visual state only. Units are gem radii, with
// the gem at the origin, as in scene.js.
import * as THREE from '../vendor/three/three.module.js';
import { BRIGHT } from './bloom.js';
import { answer, caveLevel, evenOut } from './cavelight.js';
import { shaftMaterial } from './parts.js';

const TAU = Math.PI * 2;
export const LAKE = -1.42; // height of the water
// Reflections of what floats sit this much higher than they should, or the
// gem's would fall below the bottom of the screen.
const LIFT = 0.5;
const MAX_RIPPLES = 6;
const MAX_STONES = 48;
const RAY_SIZE = 3.1;
const DAYLIGHT = '#a9cfe0';

const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

// ---- Noise, the same on every visit ----

function hash(x, y = 0, z = 0) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Smooth noise from 0 to 1. With `wrap` it repeats after that many units. */
function noise(x, y, z, wrap = 0) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const u = smooth(x - i), v = smooth(y - j), w = smooth(z - k);
  const at = (a, b, c) => (wrap ? hash((i + a) % wrap, (j + b) % wrap, k + c) : hash(i + a, j + b, k + c));
  const row = (b, c) => mix(at(0, b, c), at(1, b, c), u);
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w);
}

function ridges(x, y, z) {
  let sum = 0, size = 0.55;
  for (let i = 0; i < 4; i++) {
    sum += size * (1 - Math.abs(noise(x, y, z) * 2 - 1));
    [x, y, z, size] = [x * 2.1 + 5, y * 2.1 + 3, z * 2.1 + 9, size / 2];
  }
  return sum;
}

/** Repeating noise as a picture. Working it out for every pixel is too slow for integrated graphics. */
function noiseTexture() {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let sum = 0, share = 0.5;
    for (let cells = 8; cells <= 64; cells *= 2) {
      sum += share * noise(x / size * cells, y / size * cells, cells, cells);
      share /= 2;
    }
    data.fill(clamp(sum / 0.94 * 255, 0, 255), (y * size + x) * 4, (y * size + x) * 4 + 4);
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

// ---- Materials ----

function rockMaterial(shared, color, extra) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.05, flatShading: true, ...extra });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = `varying vec3 vRock;\n${shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
      #include <begin_vertex>
      vec4 rock = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        rock = instanceMatrix * rock;
      #endif
      vRock = rock.xyz; // not in the world, so the reflection matches
    `)}`;
    shader.fragmentShader = /* glsl */ `
      varying vec3 vRock;
      uniform sampler2D noiseMap;
      uniform vec3 haze;
    ${shader.fragmentShader
    .replace('#include <color_fragment>', /* glsl */ `
      #include <color_fragment>
      vec3 facing = abs(normalize(cross(dFdx(vRock), dFdy(vRock))));
      facing /= facing.x + facing.y + facing.z;
      float grain = texture2D(noiseMap, vRock.zy * 0.4).r * facing.x + texture2D(noiseMap, vRock.xz * 0.4).r * facing.y
        + texture2D(noiseMap, vRock.xy * 0.4).r * facing.z;
      diffuseColor.rgb *= 0.25 + 1.6 * grain * grain;
      // Damp and dark near the water
      diffuseColor.rgb *= 0.45 + 0.55 * smoothstep(${LAKE.toFixed(2)}, ${(LAKE + 0.22).toFixed(2)}, vRock.y);
    `)
    .replace('#include <roughnessmap_fragment>', /* glsl */ `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(0.45, 0.95, grain);
    `)
    .replace('#include <opaque_fragment>', /* glsl */ `
      outgoingLight = mix(haze, outgoingLight, exp(-max(vViewPosition.z - 4.0, 0.0) * 0.07));
      #include <opaque_fragment>
    `)}`;
  };
  return material;
}

const lakeMaterial = (shared, map) => new THREE.ShaderMaterial({
  uniforms: {
    ...shared, map: { value: map }, size: { value: new THREE.Vector2(1, 1) }, reflecting: { value: 1 },
    ripples: { value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4()) },
  },
  vertexShader: /* glsl */ `
    varying vec3 vPos;
    varying float vFar;
    void main() {
      vPos = (modelMatrix * vec4(position, 1.0)).xyz;
      vec4 at = viewMatrix * vec4(vPos, 1.0);
      vFar = -at.z;
      gl_Position = projectionMatrix * at;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D map;
    uniform sampler2D noiseMap;
    uniform vec2 size;
    uniform float reflecting;
    uniform float time;
    uniform float level;
    uniform vec3 glow;
    uniform vec3 haze;
    uniform vec4 ripples[${MAX_RIPPLES}]; // where (x and z), age and strength
    varying vec3 vPos;
    varying float vFar;
    void main() {
      float swell = texture2D(noiseMap, vPos.xz * vec2(0.22, 0.4) + time * vec2(0.006, 0.011)).r
        + texture2D(noiseMap, vPos.xz * vec2(0.5, 0.9) - time * vec2(0.013, 0.008)).r - 1.0;
      float ring = 0.0;
      for (int i = 0; i < ${MAX_RIPPLES}; i++) {
        float gap = length(vPos.xz - ripples[i].xy) - ripples[i].z * 1.5;
        ring += sin(gap * 24.0) * exp(-gap * gap * 7.0) * ripples[i].w;
      }
      float n = swell * 0.45 + ring;
      vec3 c = haze * 0.5 + glow * 0.004;
      if (reflecting > 0.0) {
        vec2 at = gl_FragCoord.xy / size + vec2(n * 0.008, n * 0.028);
        vec3 seen = texture2D(map, at).rgb * 0.4 + (texture2D(map, at + vec2(0.0, 0.006)).rgb + texture2D(map, at - vec2(0.0, 0.006)).rgb) * 0.3;
        c += min(seen, vec3(4.0)) * 0.72;
      }
      // The gem's light on the water, caught by the ripples
      float d = length(vPos.xz * vec2(1.0, 0.7));
      c += glow * level * (0.035 + 0.16 * max(0.0, ring) + 0.05 * max(0.0, swell)) / (0.35 + d * d);
      gl_FragColor = vec4(mix(haze, c, exp(-max(vFar - 4.0, 0.0) * 0.07)), 1.0);
    }
  `,
});

/** Light leaking past the gem, stronger as it weakens. It fades before it meets the water. */
function createRays(shared) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { ...shared, color: { value: new THREE.Color() }, power: { value: 0 } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D noiseMap;
      uniform vec3 color;
      uniform float power;
      uniform float time;
      varying vec2 vAt;
      void main() {
        float turn = atan(vAt.y, vAt.x) / 6.28318;
        // textureLod, as the angle jumps where the circle closes
        float beams = textureLod(noiseMap, vec2(turn, time * 0.004), 0.0).r * textureLod(noiseMap, vec2(turn * 2.0, 0.4 - time * 0.006), 0.0).r;
        float fade = smoothstep(1.0, 0.15, length(vAt));
        fade *= fade * smoothstep(${LAKE.toFixed(2)}, ${(LAKE + 0.55).toFixed(2)}, vAt.y * ${RAY_SIZE.toFixed(1)});
        gl_FragColor = vec4(color * fade * (0.04 + smoothstep(0.2, 0.5, beams) * power), 1.0);
      }
    `,
  }));
  mesh.scale.setScalar(RAY_SIZE);
  mesh.position.z = -0.5;
  mesh.renderOrder = -1;
  return mesh;
}

// ---- Shapes ----

/** A tunnel running away from the player, closed at the far end. */
function tunnelShape() {
  const around = 96, deep = 58;
  const position = [], index = [];
  for (let j = 0; j <= deep; j++) for (let i = 0; i <= around; i++) {
    const a = (i % around) / around * TAU, c = Math.cos(a), s = Math.sin(a);
    const z = 3.4 - j / deep * 12.2;
    const x = c * 1.7, y = s * 1.7; // walking round a circle hides the seam
    let r = 2.75 + 0.25 * Math.sin(z * 1.1) - 0.05 * z - ridges(x, y, z * 0.55) * 1.25 + noise(x + 9, y, z * 0.4) * 0.8;
    r *= clamp((z + 9.6) / 1.6, 0.001, 1);
    position.push(c * r * 1.12, s * r * 1.05 + 0.25, z);
    if (i === around || j === deep) continue;
    const at = j * (around + 1) + i, next = at + around + 1;
    index.push(at, next, at + 1, at + 1, next, next + 1);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}

function spikeShape() {
  const shape = new THREE.ConeGeometry(1, 1, 9, 7);
  const p = shape.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 0.7 + 0.6 * noise(p.getX(i) * 3 + 9, p.getY(i) * 6 + 9, p.getZ(i) * 3 + 9);
    p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
  }
  shape.computeVertexNormals();
  return shape;
}

/** Spikes hanging from the roof, and rocks standing at the edges of the lake. */
function createSpikes(material) {
  const hanging = 30, count = 46;
  const mesh = new THREE.InstancedMesh(spikeShape(), material, count);
  const pose = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const down = i < hanging;
    const x = (hash(i, 2) - 0.5) * 5.4, z = -hash(i, 1) * 6.5 - (down ? 0.6 : 0.9);
    const thick = 0.1 + hash(i, 3) * 0.2, tall = 0.6 + hash(i, 4) * (down ? 1.3 : 0.6);
    if (down) pose.position.set(x, 2.35 - tall / 2, z);
    else pose.position.set(Math.sign(x) * (1.4 + Math.abs(x) * 0.5), LAKE + tall / 2 - 0.12, z);
    pose.rotation.set(down ? Math.PI : 0, i, 0);
    pose.scale.set(thick, tall, thick);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
  }
  mesh.frustumCulled = false;
  return mesh;
}

// Where small crystals grow: place, direction and size.
const GROWTHS = [
  [[-1.8, LAKE, -0.9], [0.4, 1, 0.3], 0.5], [[1.85, LAKE, -1.3], [-0.4, 1, 0.3], 0.62],
  [[-1.5, LAKE, -3], [0.2, 1, 0], 0.55], [[1.6, LAKE, -3.6], [-0.1, 1, 0], 0.7], [[0.3, LAKE, -6], [0, 1, 0], 0.6],
  [[-2.05, 0.4, -1.5], [1, 0.2, 0.3], 0.42], [[2.1, 0.7, -2], [-1, -0.1, 0.4], 0.46], [[-1.3, 1.95, -2.4], [0.3, -1, 0.2], 0.5],
];

function createGrowths() {
  const each = 6;
  const material = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.12, metalness: 0.2 });
  const group = new THREE.Group();
  const pose = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), way = new THREE.Vector3();
  const shapes = [new THREE.CylinderGeometry(0.55, 0.8, 1, 6).translate(0, 0.5, 0), new THREE.ConeGeometry(0.55, 0.45, 6).translate(0, 1.22, 0)];
  for (const shape of shapes) {
    const mesh = new THREE.InstancedMesh(shape, material, GROWTHS.length * each);
    GROWTHS.forEach(([at, grows, size], g) => {
      for (let i = 0; i < each; i++) {
        const stray = (k) => hash(i * 7 + k, g * 13) - 0.5;
        const long = size * (0.35 + 0.65 * hash(i, g, 5));
        pose.position.set(at[0] + stray(1) * long * 0.9, at[1] + stray(2) * long * 0.4, at[2] + stray(3) * long * 0.9);
        way.set(grows[0] + stray(4) * 0.9, grows[1] + stray(5) * 0.5, grows[2] + stray(6) * 0.9).normalize();
        pose.quaternion.setFromUnitVectors(up, way);
        pose.scale.set(long * 0.2, long * 1.1, long * 0.2);
        pose.updateMatrix();
        mesh.setMatrixAt(g * each + i, pose.matrix);
      }
    });
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return { group, material };
}

/** A shaft of daylight between two points. */
function createShaft(from, to, top, bottom, power) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, a.distanceTo(b), 32, 1, true), shaftMaterial());
  mesh.position.copy(a).lerp(b, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.sub(b).normalize());
  mesh.material.uniforms.color.value.set(DAYLIGHT);
  mesh.material.uniforms.power.value = power;
  return mesh;
}

// ---- The cave ----

/** `group` goes in whatever is reflected, and `lake` beside it. */
export function createCavern() {
  const shared = {
    noiseMap: { value: noiseTexture() }, time: { value: 0 }, level: { value: 0.6 },
    glow: { value: new THREE.Color() }, haze: { value: new THREE.Color() },
  };
  const mirror = new THREE.WebGLRenderTarget(1, 1, BRIGHT);
  const group = new THREE.Group();

  // The lights are in the group too, so that they are reflected with it.
  const heart = new THREE.PointLight('#ffffff', 1, 12, 1.5);
  heart.position.z = 0.15;
  const burst = new THREE.PointLight('#ffffff', 0, 9, 1.5);
  const key = new THREE.DirectionalLight('#c3dcea', 1);
  key.position.set(-2, 4, 4);

  const rock = rockMaterial(shared, '#77716a', { side: THREE.DoubleSide });
  const growths = createGrowths();
  const shafts = [createShaft([0.9, 3.2, -2.6], [-0.5, -1.7, -2.2], 0.25, 0.9, 0.1), createShaft([-1.5, 3.2, -4], [-1.9, -1.7, -3.4], 0.12, 0.5, 0.09)];
  const rays = createRays(shared);
  const stoneMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1), rockMaterial(shared, '#6d665c'), MAX_STONES);
  stoneMesh.frustumCulled = false;
  group.add(heart, burst, key, key.target, new THREE.HemisphereLight('#cfe3e0', '#1a1410', 0.35),
    new THREE.Mesh(tunnelShape(), rock), createSpikes(rock), growths.group, ...shafts, rays, stoneMesh);

  const lake = new THREE.Mesh(new THREE.PlaneGeometry(16, 14).rotateX(-Math.PI / 2), lakeMaterial(shared, mirror.texture));
  lake.position.set(0, LAKE, -4);

  const pose = new THREE.Object3D();
  const ripples = lake.material.uniforms.ripples.value;
  let nextRipple = 0;
  let stones = [];
  let surge = 0;
  let even = 1; // evens out how bright each colour looks
  let present = 1; // eases to 0 while the gem is gone

  /** Something met the water. */
  function splash(x, z, strength) {
    ripples[nextRipple].set(x, z, 0, strength);
    nextRipple = (nextRipple + 1) % MAX_RIPPLES;
  }

  return {
    group, lake, splash,

    setHue(hue) {
      const h = hue / 360;
      shared.glow.value.setHSL(h, 0.95, 0.5);
      even = evenOut(shared.glow.value);
      shared.haze.value.copy(shared.glow.value).multiplyScalar(0.02).add(new THREE.Color(0.002, 0.004, 0.006));
      heart.color.copy(shared.glow.value).lerp(new THREE.Color('#ffffff'), 0.15);
      growths.material.color.setHSL(h, 0.75, 0.32);
      growths.material.emissive.setHSL(h, 0.95, 0.2);
    },

    /** Answer an event at a point on the gem. Returns the answer, or null. */
    hit(type, at, color, calm) {
      const result = answer(type, calm);
      if (!result) return null;
      surge = Math.max(surge, result.light);
      burst.position.set(at.x, at.y, 0.9);
      burst.color.copy(color);
      burst.intensity = Math.max(burst.intensity, result.light * 9);
      splash(at.x * 0.6, 0.1, result.ripple);
      for (let i = 0; i < result.stones && stones.length < MAX_STONES; i++) {
        stones.push({
          at: new THREE.Vector3(rand(-2, 2), rand(1.5, 2.8), rand(-3, 0.2)), drop: 0, size: rand(0.015, 0.06), turn: rand(0, TAU), spin: rand(-8, 8),
        });
      }
      return result;
    },

    /** Forget anything still moving. */
    settle() {
      stones = [];
      stoneMesh.count = 0;
      surge = burst.intensity = 0;
      present = 1;
      ripples.forEach((r) => r.set(0, 0, 0, 0));
    },

    update(dt) {
      shared.time.value += dt;
      surge *= Math.exp(-dt * 3);
      burst.intensity *= Math.exp(-dt * 7);
      for (const r of ripples) {
        r.z += dt;
        r.w *= Math.exp(-dt * 1.3);
      }
      stones = stones.filter((stone) => {
        stone.drop += 5 * dt;
        stone.at.y -= stone.drop * dt;
        stone.turn += stone.spin * dt;
        if (stone.at.y > LAKE) return true;
        if (stone.size > 0.035) splash(stone.at.x, stone.at.z, stone.size * 6);
        return false;
      });
      stones.forEach((stone, i) => {
        pose.position.copy(stone.at);
        pose.rotation.set(stone.turn, stone.turn * 0.7, 0);
        pose.scale.setScalar(stone.size);
        pose.updateMatrix();
        stoneMesh.setMatrixAt(i, pose.matrix);
      });
      stoneMesh.count = stones.length;
      stoneMesh.instanceMatrix.needsUpdate = true;
    },

    /**
     * Set the light for this frame. `rayColor` is what shows through the cracks,
     * and `extra` is light from something other than the gem.
     */
    light({ dt, damage, beat, here, rayColor, extra = 0 }) {
      present += (Number(here) - present) * (1 - Math.exp(-dt * 6));
      const lit = caveLevel({ damage, beat, surge });
      const level = mix(caveLevel({ damage, surge, present: false }), lit, present) * even + extra;
      shared.level.value = level;
      heart.intensity = level * 4.5;
      growths.material.emissiveIntensity = 0.15 + level * 0.6;
      rays.material.uniforms.color.value.copy(rayColor);
      rays.material.uniforms.power.value = (present * (0.05 + damage * damage * 1.7 * beat) + surge * 0.4) * even * even;
      for (const shaft of shafts) shaft.material.uniforms.time.value = shared.time.value;
    },

    resize(width, height, reflect) {
      mirror.setSize(reflect ? Math.max(1, Math.round(width * 0.4)) : 1, reflect ? Math.max(1, Math.round(height * 0.4)) : 1);
      lake.material.uniforms.size.value.set(width, height);
      lake.material.uniforms.reflecting.value = Number(reflect);
    },

    /** Draw `root` upside down for the lake. `floating` is the part of it that hangs in the air. */
    reflect(renderer, world, camera, root, floating) {
      if (!lake.material.uniforms.reflecting.value) return;
      const { y } = root.position;
      lake.visible = false;
      root.scale.y = -1;
      root.position.y = LAKE * 2 - y;
      floating.position.y = -LIFT;
      renderer.setRenderTarget(mirror);
      renderer.render(world, camera);
      renderer.setRenderTarget(null);
      floating.position.y = 0;
      root.position.y = y;
      root.scale.y = 1;
      lake.visible = true;
    },
  };
}
