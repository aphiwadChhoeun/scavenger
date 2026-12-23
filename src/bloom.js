// The last steps of each view's picture: glow around bright things, a
// shockwave that bends the view, and film-like colour.
import * as THREE from '../vendor/three/three.module.js';

const LEVELS = 6;
// Bright colours in half the memory of the usual format, which is what makes
// this quick enough for integrated graphics. It has no transparency.
export const BRIGHT = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat };
const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const pass = (uniforms, fragmentShader, extra) => new THREE.ShaderMaterial({
  uniforms, fragmentShader, vertexShader: VERTEX, depthTest: false, depthWrite: false, ...extra,
});

const shrinkMaterial = () => pass({ map: { value: null }, pixel: { value: new THREE.Vector2() }, first: { value: false } }, /* glsl */ `
  uniform sampler2D map;
  uniform vec2 pixel;
  uniform bool first; // keeps only what is bright enough to glow
  varying vec2 vUv;
  vec3 at(float x, float y) { return min(texture2D(map, vUv + vec2(x, y) * pixel).rgb, vec3(16.0)); }
  void main() {
    vec3 c = at(0.0, 0.0) * 0.25
      + (at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0)) * 0.125
      + (at(-2.0, 0.0) + at(2.0, 0.0) + at(0.0, -2.0) + at(0.0, 2.0)) * 0.0625;
    if (first) c *= smoothstep(0.75, 1.7, max(c.r, max(c.g, c.b)));
    gl_FragColor = vec4(c, 1.0);
  }
`);

const growMaterial = () => pass({ map: { value: null }, pixel: { value: new THREE.Vector2() } }, /* glsl */ `
  uniform sampler2D map;
  uniform vec2 pixel;
  varying vec2 vUv;
  vec3 at(float x, float y) { return texture2D(map, vUv + vec2(x, y) * pixel).rgb; }
  void main() {
    vec3 c = at(0.0, 0.0) * 4.0
      + (at(1.0, 0.0) + at(-1.0, 0.0) + at(0.0, 1.0) + at(0.0, -1.0)) * 2.0
      + at(1.0, 1.0) + at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0);
    gl_FragColor = vec4(c / 16.0, 1.0);
  }
`, { blending: THREE.AdditiveBlending, transparent: true });

const finalMaterial = () => pass({
  map: { value: null }, pixel: { value: new THREE.Vector2() }, glow: { value: null }, aspect: { value: 1 }, time: { value: 0 },
  wave: { value: new THREE.Vector4() }, // centre, radius and strength
  glowing: { value: 1 }, // 0 leaves the glow out
  split: { value: 0 }, // how far colours part towards the corners
}, /* glsl */ `
  uniform sampler2D map;
  uniform vec2 pixel;
  uniform sampler2D glow;
  uniform float aspect;
  uniform float time;
  uniform float split;
  uniform float glowing;
  uniform vec4 wave;
  varying vec2 vUv;

  // Edges are judged on dimmed colours, or bright ones would swamp the rest.
  vec3 dim(vec2 at) { vec3 c = texture2D(map, at).rgb; return c / (1.0 + max(c.r, max(c.g, c.b))); }
  float luma(vec3 c) { return sqrt(dot(c, vec3(0.299, 0.587, 0.114))); }

  /** Smooth edges by blurring along them (FXAA). Much cheaper than extra samples. */
  vec3 smoothed(vec2 at) {
    vec3 middle = dim(at);
    float m = luma(middle);
    float nw = luma(dim(at + vec2(-1.0, 1.0) * pixel)), ne = luma(dim(at + pixel));
    float sw = luma(dim(at - pixel)), se = luma(dim(at + vec2(1.0, -1.0) * pixel));
    float low = min(m, min(min(nw, ne), min(sw, se))), high = max(m, max(max(nw, ne), max(sw, se)));
    vec3 c = middle;
    if (high - low > max(0.03, high * 0.1)) {
      vec2 along = vec2(sw + se - nw - ne, nw + sw - ne - se);
      float soft = max((nw + ne + sw + se) * 0.03, 0.008);
      along = clamp(along / (min(abs(along.x), abs(along.y)) + soft), -8.0, 8.0) * pixel;
      vec3 near = 0.5 * (dim(at - along / 6.0) + dim(at + along / 6.0));
      vec3 far = near * 0.5 + 0.25 * (dim(at - along * 0.5) + dim(at + along * 0.5));
      float l = luma(far);
      c = l < low || l > high ? near : far;
    }
    return c / max(1.0 - max(c.r, max(c.g, c.b)), 1e-3);
  }

  void main() {
    vec2 out_ = (vUv - wave.xy) * vec2(aspect, 1.0);
    float d = length(out_);
    float front = exp(-pow((d - wave.z) * 16.0, 2.0)) * wave.w;
    vec2 at = vUv - out_ / max(d, 1e-3) * front * 0.045 / vec2(aspect, 1.0);
    vec2 part = (vUv - 0.5) * (split + front * 0.02);
    vec3 c = vec3(texture2D(map, at + part).r, 0.0, texture2D(map, at - part).b);
    vec3 clean = smoothed(at);
    // Colours only part where there is something to see, away from the middle.
    c = mix(clean, vec3(c.r, clean.g, c.b), smoothstep(0.0008, 0.003, length(part)));
    c += texture2D(glow, at).rgb * 0.15 * glowing;
    c *= 1.05 - 0.44 * smoothstep(0.35, 1.0, length(vUv - 0.5) * 1.25);
    c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
    // A little noise hides banding in the dark gradients.
    gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 100.0;
  }
`);

export function createBloom(renderer) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const shrink = shrinkMaterial(), grow = growMaterial(), final = finalMaterial();
  const picture = new THREE.WebGLRenderTarget(1, 1, BRIGHT);
  const levels = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(1, 1, { ...BRIGHT, depthBuffer: false }));

  function run(material, from, to) {
    material.uniforms.map.value = from.texture;
    material.uniforms.pixel?.value.set(1 / from.width, 1 / from.height);
    quad.material = material;
    renderer.setRenderTarget(to);
    renderer.render(scene, camera);
  }

  return {
    picture, // draw the scene into this first
    uniforms: final.uniforms,
    resize(width, height) {
      picture.setSize(width, height);
      levels.forEach((level, i) => level.setSize(Math.max(2, width >> (i + 1)), Math.max(2, height >> (i + 1))));
      final.uniforms.aspect.value = width / height;
    },
    /** Finish the picture, and show it unless this is only a warm-up. `glow` can be left out to save time. */
    finish(show = true, glow = true) {
      renderer.autoClear = false; // each pass covers or adds to its whole target
      if (glow) levels.forEach((level, i) => {
        shrink.uniforms.first.value = i === 0;
        run(shrink, i ? levels[i - 1] : picture, level);
      });
      if (glow) for (let i = LEVELS - 1; i > 0; i--) run(grow, levels[i], levels[i - 1]);
      final.uniforms.glow.value = levels[0].texture;
      final.uniforms.glowing.value = Number(glow);
      if (show) run(final, picture, null);
      renderer.setRenderTarget(null);
      renderer.autoClear = true;
    },
  };
}
