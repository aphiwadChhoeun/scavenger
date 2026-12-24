// How drones catch and give off light: hulls, flames and lasers.
import * as THREE from '../vendor/three/three.module.js';

export const LASER = new THREE.Color('#bfe6ff');

/** A small lit room, so metal has something to reflect. */
function createReflections(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color('#18211f');
  const lamp = (color, power, position, size) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) }));
    mesh.position.set(...position);
    room.add(mesh);
  };
  lamp('#fff0da', 10, [-3, 4, 3], [3, 0.2, 3]);
  lamp('#cfe8ff', 6, [4, 1, 2], [0.2, 3, 2]);
  lamp('#ffffff', 3.5, [0, 1, 5], [4, 0.6, 0.2]);
  lamp('#9fd0ff', 2, [-4, -2, 1], [0.2, 2, 2]);
  const maker = new THREE.PMREMGenerator(renderer);
  const { texture } = maker.fromScene(room, 0.03);
  maker.dispose();
  room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return texture;
}

/**
 * Every solid part of a drone. `surface` holds a point's roughness, metalness,
 * kind of glow, and how easily its paint chips (2 more if it takes the drone's
 * own colour). `edge` is how far it is from each side of its triangle that is
 * a hard edge, which places the wear and the panel lines.
 *
 * Each drone has `drone`: how lit its lamps are, how charged its laser is, a
 * number that varies its markings, and how far apart its parts have flown.
 * `gemLight` is the light of the gem, which hangs at the group's origin.
 */
export function hullMaterial(renderer, gemLight) {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: true, side: THREE.DoubleSide, envMap: createReflections(renderer), envMapIntensity: 0.85,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { gemLight: { value: gemLight }, laser: { value: LASER } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute vec4 surface;
        attribute vec3 edge;
        attribute vec3 middle;
        attribute vec4 drone;
        attribute vec3 paint;
        varying vec4 vSurface;
        varying vec3 vEdge;
        varying vec3 vPoint;
        varying vec4 vDrone;
        varying vec3 vPaint;
        varying vec3 vGem;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vSurface = surface;
        vEdge = edge;
        vPoint = position;
        vDrone = drone;
        vPaint = paint;
        vGem = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; // so it is right in the lake too
        transformed += middle * drone.w * 1.5;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform vec3 gemLight;
        uniform vec3 laser;
        varying vec4 vSurface;
        varying vec3 vEdge;
        varying vec3 vPoint;
        varying vec4 vDrone;
        varying vec3 vPaint;
        varying vec3 vGem;
        float speck(vec3 p) { p = fract(p * 0.3183 + 0.1) * 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float grime(vec3 x) {
          vec3 i = floor(x), f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          vec2 o = vec2(0.0, 1.0);
          return mix(mix(mix(speck(i), speck(i + o.yxx), f.x), mix(speck(i + o.xyx), speck(i + o.yyx), f.x), f.y),
            mix(mix(speck(i + o.xxy), speck(i + o.yxy), f.x), mix(speck(i + o.xyy), speck(i + o.yyy), f.x), f.y), f.z);
        }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float pixel = max(length(dFdx(vPoint)), length(dFdy(vPoint)));
        float inside = min(vEdge.x, min(vEdge.y, vEdge.z)); // distance from the nearest hard edge
        float own = step(1.5, vSurface.w), chips = vSurface.w - own * 2.0;
        float grain = grime(vPoint * 200.0);
        float rim = 1.0 - smoothstep(0.0, max(0.0018, pixel * 1.1), inside);
        float worn = chips * smoothstep(0.0026, 0.0004, inside + (grain - 0.36) * 0.008);
        float seam = (1.0 - smoothstep(0.0005, 0.0005 + pixel, abs(inside - 0.0085))) * clamp(0.0016 / pixel, 0.0, 1.0) * step(0.1, chips);
        diffuseColor.rgb *= mix(vec3(1.0), vPaint, own) * (0.86 + 0.28 * grime(vPoint * 55.0 + vDrone.z));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.65, 0.66), worn * 0.8);
        diffuseColor.rgb *= (1.0 - seam * 0.6) * (0.5 + 0.5 * smoothstep(-0.03, 0.03, vPoint.y)); // darker underneath`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vSurface.x + (grain - 0.5) * 0.22 - worn * 0.15, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(vSurface.y, 0.9, worn);')
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        vec3 eye = normalize(vViewPosition);
        vec3 toGem = vGem + vViewPosition;
        vec3 light = gemLight / (0.6 + dot(toGem, toGem));
        toGem = normalize(toGem);
        float facing = max(dot(normal, toGem) * 0.75 + 0.25, 0.0);
        float graze = pow(1.0 - abs(dot(normal, eye)), 3.0);
        float gloss = pow(max(dot(normal, normalize(toGem + eye)), 0.0), mix(60.0, 8.0, roughnessFactor));
        totalEmissiveRadiance += light * facing * (diffuseColor.rgb * facing * 3.2 + gloss * 0.9 + graze * 0.7 + rim * 0.3);
        totalEmissiveRadiance += diffuseColor.rgb * rim * 0.13;
        if (vSurface.z > 3.5) { // crystal
          float core = pow(abs(dot(normal, eye)), 1.6);
          float veins = pow(1.0 - abs(grime(vPoint * 70.0 + vDrone.z) * 2.0 - 1.0), 6.0);
          totalEmissiveRadiance += vec3(0.16, 0.5, 1.0) * (0.35 + core * 0.8 + veins * 0.6 + rim * 1.4) * (0.55 + vDrone.y * 1.5) + laser * vDrone.y * vDrone.y * core * 0.7;
        } else if (vSurface.z > 0.5) { // lamps, and coils that charge
          float lit = vSurface.z < 1.5 ? 1.25 * vDrone.x : 0.22 + vDrone.y * vDrone.y * 2.4;
          totalEmissiveRadiance += vec3(0.3, 0.74, 1.0) * lit + laser * max(lit - 0.7, 0.0) * 0.6;
        }`);
  };
  return material;
}

/** Light added to what is behind it. `f` is 1 where the surface faces the player, `p` is the point on the shape and `c` its brightness. */
const lightMaterial = (color, extra) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...extra,
  vertexShader: /* glsl */ `
    varying vec3 vNormal;
    varying vec3 vView;
    varying vec3 vPoint;
    varying float vPower;
    void main() {
      vPoint = position;
      vPower = instanceColor.r;
      vec4 at = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      vNormal = mat3(modelViewMatrix) * mat3(instanceMatrix) * normal;
      vView = -at.xyz;
      gl_Position = projectionMatrix * at;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vNormal;
    varying vec3 vView;
    varying vec3 vPoint;
    varying float vPower;
    void main() {
      float f = abs(dot(normalize(vNormal), normalize(vView)));
      vec3 p = vPoint;
      gl_FragColor = vec4((${color}) * vPower, 1.0);
    }`,
});

/** A spinning fan, seen as a faint disc. */
export const blurMaterial = () => lightMaterial('vec3(0.52, 0.78, 1.0) * (0.05 + 0.12 * smoothstep(0.55, 0.95, length(p.xz)))');
/** A flame from z = 0 back to z = -1. */
export const flameMaterial = () => lightMaterial('mix(vec3(0.1, 0.4, 1.0), vec3(0.75, 0.95, 1.2), (1.0 + p.z) * (1.0 + p.z) * f) * f * f * (1.0 + p.z) * (1.0 + p.z) * 1.7');
/** Energy gathering at the muzzle. */
export const sparkMaterial = () => lightMaterial('vec3(0.2, 0.6, 1.2) * pow(f, 3.0) + vec3(1.0, 1.3, 1.5) * pow(f, 14.0)');
/** A laser along z: a white-hot core in a soft sheath. It shows over the gem. */
export const beamMaterial = () => lightMaterial('vec3(0.06, 0.34, 0.8) * f * f + vec3(0.9, 3.0, 5.0) * pow(f, 10.0)', { depthTest: false });
