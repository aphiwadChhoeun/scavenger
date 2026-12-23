// Machine parts: turned, cut and bent shapes, metals and glass, and a way to
// join many small parts into one mesh per material.
import * as THREE from '../vendor/three/three.module.js';

const TAU = Math.PI * 2;
const rand = (min, max) => min + Math.random() * (max - min);

function merge(list) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
    const data = new Float32Array(parts.reduce((n, g) => n + g.attributes[name].array.length, 0));
    let at = 0;
    for (const g of parts) {
      data.set(g.attributes[name].array, at);
      at += g.attributes[name].array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  return out;
}

// ---- Shapes ----

/**
 * A part turned on a lathe, from [radius, height] corners listed bottom to top.
 * Corners are chamfered, so their edges catch the light.
 */
export function turned(profile, { chamfer = 0.018, seg = 72, closed = false } = {}) {
  const corners = profile.map(([x, y]) => new THREE.Vector2(x, y));
  const n = corners.length;
  const line = [];
  corners.forEach((p, i) => {
    if (!closed && (i === 0 || i === n - 1)) { line.push(p); return; }
    for (const next of [corners[(i - 1 + n) % n], corners[(i + 1) % n]]) {
      const edge = next.clone().sub(p);
      line.push(p.clone().addScaledVector(edge.clone().normalize(), Math.min(chamfer, edge.length() * 0.35)));
    }
  });
  if (closed) line.push(line[0].clone());
  // Each band is its own lathe, which keeps the edges between them sharp.
  return merge(line.slice(1).map((p, i) => new THREE.LatheGeometry([line[i], p], seg)));
}

export const hoop = (inner, outer, height, options) => turned(
  [[inner, -height / 2], [outer, -height / 2], [outer, height / 2], [inner, height / 2]],
  { closed: true, ...options },
);

/** A flat shape cut from thick metal. */
export function plate(points, depth, bevel = 0.02) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2,
  }).translate(0, 0, -depth / 2);
}

export function block(w, h, d, bevel = 0.025) {
  const x = w / 2 - bevel, y = h / 2 - bevel;
  return plate([[-x, -y], [x, -y], [x, y], [-x, y]], d - bevel * 2, bevel);
}

export function pipe(points, radius = 0.05, steps = 40) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.35);
  return new THREE.TubeGeometry(curve, steps, radius, 12);
}

export const BOLT = turned([[0, 0], [0.036, 0], [0.036, 0.022], [0.022, 0.034], [0, 0.034]], { seg: 6, chamfer: 0.003 });

// ---- Joining ----

/** Collects parts, then builds a group with one mesh per material. */
export class Assembly {
  parts = new Map();

  add(geometry, material, at = [0, 0, 0], turn = [0, 0, 0], scale = 1) {
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
      new THREE.Vector3(scale, scale, scale),
    );
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(geometry.clone().applyMatrix4(matrix));
    return this;
  }

  /** Bolts in a circle: standing up (1), hanging down (-1) or facing out (0). */
  bolts(count, radius, y, material, { facing = 1, scale = 1 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = (i + 0.5) / count * TAU;
      const turn = facing === 0 ? [0, -a, -Math.PI / 2, 'YXZ'] : [facing < 0 ? Math.PI : 0, 0, 0];
      this.add(BOLT, material, [Math.cos(a) * radius, y, Math.sin(a) * radius], turn, scale);
    }
    return this;
  }

  build() {
    const group = new THREE.Group();
    for (const [material, list] of this.parts) {
      const mesh = new THREE.Mesh(merge(list), material);
      mesh.castShadow = mesh.receiveShadow = !material.isShaderMaterial;
      group.add(mesh);
    }
    return group;
  }
}

// ---- Materials ----

/** Smudges and scratches, used to vary how polished the metal is. */
function wear() {
  const size = 512;
  const image = document.createElement('canvas');
  image.width = image.height = size;
  const ctx = image.getContext('2d');
  ctx.fillStyle = '#9a9a9a';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 160; i++) {
    const r = rand(10, 90), x = rand(0, size), y = rand(0, size);
    const shade = Math.random() < 0.5 ? 255 : 40;
    const smudge = ctx.createRadialGradient(x, y, 0, x, y, r);
    smudge.addColorStop(0, `rgba(${shade}, ${shade}, ${shade}, .16)`);
    smudge.addColorStop(1, `rgba(${shade}, ${shade}, ${shade}, 0)`);
    ctx.fillStyle = smudge;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 260; i++) {
    const a = rand(-0.25, 0.25), x = rand(0, size), y = rand(0, size), length = rand(8, 90);
    ctx.strokeStyle = `rgba(${Math.random() < 0.6 ? '255, 255, 255' : '20, 20, 20'}, ${rand(0.05, 0.28)})`;
    ctx.lineWidth = rand(0.4, 1.2);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * length, y + Math.sin(a) * length);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(image);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

export function createMetals() {
  const worn = wear();
  const metal = (color, roughness) => new THREE.MeshStandardMaterial({ color, metalness: 1, roughness, roughnessMap: worn });
  return {
    brass: metal('#d69c48', 0.42), gold: metal('#f0c274', 0.28), copper: metal('#c8693f', 0.42),
    steel: metal('#5d6a6c', 0.5), iron: metal('#2c3435', 0.72), black: metal('#14191a', 0.6), chrome: metal('#cfd8da', 0.2),
  };
}

/** Lit seams and lamps. */
export const lampMaterial = () => new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color() }, power: { value: 1 } },
  vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform vec3 color; uniform float power; void main() { gl_FragColor = vec4(color * power + power * power * 0.05, 1.0); }',
});

export const NOISE = /* glsl */ `
  float hash3(vec3 p) {
    p = fract(p * 0.3183099 + 0.1) * 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise3(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    vec2 o = vec2(0.0, 1.0);
    return mix(
      mix(mix(hash3(i), hash3(i + o.yxx), f.x), mix(hash3(i + o.xyx), hash3(i + o.yyx), f.x), f.y),
      mix(mix(hash3(i + o.xxy), hash3(i + o.yxy), f.x), mix(hash3(i + o.xyy), hash3(i + o.yyy), f.x), f.y), f.z);
  }
  float fbm(vec3 p) {
    float size = 0.5, sum = 0.0;
    for (int i = 0; i < 4; i++) { sum += size * noise3(p); p = p * 2.03 + 7.1; size *= 0.5; }
    return sum;
  }
`;

const FACING_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vPos = position;
    vec4 at = modelMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - at.xyz);
    gl_Position = projectionMatrix * viewMatrix * at;
  }
`;

/** Clear glass: only its highlights and edges are drawn, added to what is behind. */
export const glassMaterial = (strength = 1) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { inner: { value: new THREE.Color() }, strength: { value: strength } },
  vertexShader: FACING_VERTEX,
  fragmentShader: /* glsl */ `
    uniform vec3 inner; // light from inside, caught by the edges
    uniform float strength;
    varying vec3 vNormal;
    varying vec3 vView;
    float lamp(vec3 d, vec3 at, float inside, float outside) { return smoothstep(outside, inside, dot(d, normalize(at))); }
    void main() {
      vec3 n = normalize(vNormal);
      if (dot(n, vView) < 0.0) n = -n;
      float rim = pow(1.0 - abs(dot(n, vView)), 3.0);
      vec3 mirror = reflect(-vView, n);
      float shine = lamp(mirror, vec3(-0.7, 0.55, 0.6), 0.975, 0.955) * 0.8
        + lamp(mirror, vec3(0.9, 0.2, 0.3), 0.965, 0.94) * 0.4
        + lamp(mirror, vec3(0.1, 0.9, 0.4), 0.99, 0.9) * 0.05;
      gl_FragColor = vec4((vec3(0.75, 0.93, 0.89) * (0.008 + rim * 0.22) + inner * rim * 0.6 + vec3(1.0, 0.96, 0.9) * shine) * strength, 1.0);
    }
  `,
});

/** The burning core. `a` and `b` are the currency going in and coming out. */
export const coreMaterial = () => new THREE.ShaderMaterial({
  uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, time: { value: 0 }, energy: { value: 0 } },
  vertexShader: FACING_VERTEX,
  fragmentShader: NOISE + /* glsl */ `
    uniform vec3 a;
    uniform vec3 b;
    uniform float time;
    uniform float energy;
    varying vec3 vNormal;
    varying vec3 vView;
    varying vec3 vPos;
    void main() {
      vec3 p = normalize(vPos) * 2.4;
      float warp = fbm(p + vec3(0.0, time * 0.5, 0.0));
      float fire = fbm(p * 1.7 + warp * 2.6 - vec3(time * 0.3, 0.0, time * 0.4));
      float veins = pow(1.0 - abs(fire * 2.0 - 0.95), 7.0);
      vec3 c = pow(mix(a, b, smoothstep(0.35, 0.65, warp + energy * 0.25 - 0.1)), vec3(1.6));
      vec3 light = c * (0.12 + fire * 0.55) + c * veins * (1.7 + energy * 5.0) + (c + 0.1) * veins * veins * veins * (0.3 + energy * 3.0);
      light += c * pow(1.0 - max(dot(normalize(vNormal), vView), 0.0), 2.5) * (1.0 + energy * 3.0);
      gl_FragColor = vec4(light * (0.7 + energy), 1.0);
    }
  `,
});

/** A shaft of light in dusty air. It fades towards both ends. */
export const shaftMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { color: { value: new THREE.Color() }, power: { value: 0.2 }, time: { value: 0 } },
  vertexShader: FACING_VERTEX,
  fragmentShader: NOISE + /* glsl */ `
    uniform vec3 color;
    uniform float power;
    uniform float time;
    varying vec3 vNormal;
    varying vec3 vView;
    varying vec3 vPos;
    varying vec2 vUv;
    void main() {
      float soft = pow(abs(dot(normalize(vNormal), vView)), 2.2);
      float dust = 0.55 + 0.9 * fbm(vPos * 2.2 + vec3(0.0, time * 0.35, time * 0.1));
      float ends = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
      gl_FragColor = vec4(color * soft * dust * ends * power, 1.0);
    }
  `,
});

/** Glowing liquid in a gauge tube of height `height`. */
export const liquidMaterial = (height) => new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color() }, level: { value: 0 }, time: { value: 0 }, height: { value: height } },
  vertexShader: /* glsl */ `
    varying vec3 vPos;
    varying vec3 vNormal;
    void main() {
      vPos = position;
      vNormal = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform float level;
    uniform float time;
    uniform float height;
    varying vec3 vPos;
    varying vec3 vNormal;
    void main() {
      float y = vPos.y / height + 0.5;
      float top = level + sin(atan(vPos.z, vPos.x) * 2.0 + time * 3.0) * 0.006;
      if (y > top) discard;
      float bubbles = 0.0;
      for (int i = 0; i < 5; i++) {
        float f = float(i);
        vec2 at = vec2(sin(f * 2.4 + time) * 0.5, fract(f * 0.37 + time * (0.1 + f * 0.03)) * level);
        bubbles += smoothstep(0.05, 0.02, length(vec2(vNormal.x - at.x, (y - at.y) * 3.0)));
      }
      gl_FragColor = vec4(color * (0.25 + 0.9 * vNormal.z * vNormal.z + smoothstep(0.03, 0.0, top - y) * 2.0 + bubbles * 1.2), 1.0);
    }
  `,
});
