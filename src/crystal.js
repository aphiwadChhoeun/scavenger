// How crystal looks: turns the solids from gems.js into three.js meshes.
//
// The shader follows light into a solid, bounces it off the inside of the far
// facets and out again. Solids are convex, so finding the next facet only
// takes one distance check per face.
import * as THREE from '../vendor/three/three.module.js';
import { CRACK_BURSTS, MAX_FACES, frontHit } from './gems.js';

const GEM_VERTEX = /* glsl */ `
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec3 vEye;
  void main() {
    vPos = position;
    vNormal = normal;
    vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const MAX_WEAK = 2; // weak points the shader can light

/** Lights for `weak`, all off. A new Vector4 has a `w` of 1, which is fully lit. */
export const weakLights = () => Array.from({ length: MAX_WEAK }, () => new THREE.Vector4(0, 0, 0, 0));

const GEM_FRAGMENT = /* glsl */ `
  #define BOUNCES 4
  uniform vec4 planes[${MAX_FACES}];
  uniform int planeCount;
  uniform vec3 tint;   // colour light takes on inside the gem
  uniform vec3 glow;   // colour of the inner light
  uniform vec3 heart;  // where that light sits
  uniform float heat;  // how bright it is
  uniform vec4 weak[${MAX_WEAK}]; // position of each weak point, and its strength
  uniform vec4 water;  // the tide inside: its height, how much it shows, its ripple, and time
  uniform float rust;  // how much of the surface has corroded
  uniform float veins; // 1 on a gem with mastery
  uniform mat4 modelMatrix;
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec3 vEye;

  float grain(vec3 p) {
    return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
  }
  float mottle(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(grain(i), grain(i + vec3(1, 0, 0)), f.x), mix(grain(i + vec3(0, 1, 0)), grain(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(grain(i + vec3(0, 0, 1)), grain(i + vec3(1, 0, 1)), f.x), mix(grain(i + vec3(0, 1, 1)), grain(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }

  float lamp(vec3 d, vec3 at, float inner, float outer) {
    return smoothstep(outer, inner, dot(d, at));
  }

  // The room around the gem: dark, with a few soft lights.
  vec3 room(vec3 local) {
    vec3 d = normalize(mat3(modelMatrix) * local);
    float up = d.y * 0.5 + 0.5;
    vec3 c = mix(vec3(0.02, 0.028, 0.03), vec3(0.2, 0.24, 0.25), up * up);
    c += vec3(2.6, 2.5, 2.3) * lamp(d, normalize(vec3(-0.55, 0.75, 0.55)), 0.97, 0.88);
    c += vec3(0.8, 0.95, 1.0) * lamp(d, normalize(vec3(0.85, 0.15, 0.45)), 0.97, 0.88);
    c += vec3(1.5, 1.5, 1.4) * lamp(d, normalize(vec3(0.35, 0.5, -0.8)), 0.93, 0.78);
    c += vec3(0.75, 0.75, 0.8) * lamp(d, normalize(vec3(-0.6, -0.35, -0.7)), 0.95, 0.75);
    c += vec3(0.4, 0.36, 0.3) * lamp(d, normalize(vec3(0.1, -0.9, 0.3)), 0.95, 0.7);
    return c;
  }

  // Light picked up from a glowing point while crossing from p along d.
  float halo(vec3 p, vec3 d, float len, vec3 at, float tightness) {
    vec3 gap = p + d * clamp(dot(at - p, d), 0.0, len) - at;
    return exp(-dot(gap, gap) * tightness);
  }

  float fresnel(float c) {
    return 0.08 + 0.92 * pow(1.0 - clamp(c, 0.0, 1.0), 5.0);
  }

  #ifdef OBJECT
  uniform sampler2D objectMask; // red: where it is, green: how bright
  uniform mat3 objectTurn;
  uniform vec3 objectAt;
  uniform float objectSize;
  uniform float fade;

  // The object is a stack of thin slices, which gives it some thickness.
  bool meetObject(vec3 p, vec3 d, out vec3 light) {
    vec3 facing = objectTurn[2];
    float speed = dot(d, facing);
    float nearest = 1e3;
    if (abs(speed) < 1e-3) return false;
    for (int i = -3; i <= 3; i++) {
      vec3 middle = objectAt + facing * float(i) * 0.014;
      float t = dot(middle - p, facing) / speed;
      if (t < 0.0 || t > nearest) continue;
      vec3 q = (p + d * t - middle) / objectSize;
      vec2 at = vec2(dot(q, objectTurn[0]), dot(q, objectTurn[1])) * 0.5 + 0.5;
      if (at != clamp(at, 0.0, 1.0)) continue;
      vec2 paint = textureLod(objectMask, at, 0.0).rg;
      if (paint.r < 0.5) continue;
      nearest = t;
      bool front = i == (speed > 0.0 ? -3 : 3);
      vec3 metal = mix(vec3(0.05, 0.02, 0.006), vec3(1.0, 0.66, 0.27), paint.g * (front ? 1.0 : 0.35));
      light = metal * (0.3 + 0.7 * room(reflect(d, facing * -sign(speed))));
    }
    return nearest < 1e3;
  }
  #endif

  void main() {
    vec3 n = normalize(vNormal);
    vec3 view = normalize(vPos - vEye);

    // Distance to the nearest facet edge, for a bright bevel.
    float edge = 1.0;
    for (int i = 0; i < planeCount; i++) {
      float align = dot(planes[i].xyz, n);
      if (align > 0.9995) continue;
      edge = min(edge, (planes[i].w - dot(planes[i].xyz, vPos)) / sqrt(1.0 - align * align + 1e-4));
    }
    float px = fwidth(edge) + 1e-5;
    float bevel = 1.0 - smoothstep(0.003, 0.003 + max(px * 1.5, 0.006), edge);

    float surface = fresnel(-dot(view, n));
    vec3 color = room(reflect(view, n)) * surface;

    vec3 p = vPos;
    vec3 d = refract(view, n, 1.0 / 1.6);
    vec3 through = vec3(1.0 - surface);
    #ifdef OBJECT
    // Seen through every solid of the gem, and bent less than real light would
    // be, or the facets would chop it into pieces nobody could name.
    vec3 metal;
    if (meetObject(p, normalize(mix(view, d, OBJECT_BEND)), metal)) {
      color = color * 0.35 + through * metal * mix(vec3(1.0), tint, 0.2); // less glare over it
      through = vec3(0.0);
    }
    #endif
    for (int bounce = 0; bounce < BOUNCES; bounce++) {
      float len = 1e3;
      vec3 wall = n;
      for (int i = 0; i < planeCount; i++) {
        float speed = dot(planes[i].xyz, d);
        if (speed < 1e-4) continue;
        float t = (planes[i].w - dot(planes[i].xyz, p)) / speed;
        if (t < len) { len = t; wall = planes[i].xyz; }
      }
      len = max(len, 0.0);
      color += through * glow * heat * halo(p, d, len, heart, 7.0);
      for (int i = 0; i < ${MAX_WEAK}; i++) {
        if (weak[i].w > 0.0) color += through * vec3(1.0, 0.55, 0.16) * weak[i].w * halo(p, d, len, weak[i].xyz, 38.0);
      }
      #ifdef OBJECT
      through *= pow(tint, vec3(len * 0.55 + 0.12)); // clearer, to show what is inside
      #else
      through *= pow(tint, vec3(len * 1.3 + 0.45));
      #endif
      p += d * len;
      vec3 leaving = refract(d, -wall, 1.6);
      if (dot(leaving, leaving) > 0.0) {
        float kept = fresnel(-dot(leaving, -wall));
        // Colours bend by slightly different amounts.
        vec3 spread = (leaving - d) * 0.05;
        vec3 seen = vec3(room(leaving - spread).r, room(leaving).g, room(leaving + spread).b);
        color += through * (1.0 - kept) * seen;
        through *= kept;
      } else if (bounce == BOUNCES - 1) {
        color += through * room(d) * 0.6;
      }
      d = reflect(d, wall);
    }

    color += bevel * (tint * 0.3 + 0.02) * (0.6 + 0.8 * max(n.y, 0.0));
    if (veins > 0.0) {
      float vein = abs(mottle(vPos * 3.4 + 7.0) - 0.5 + (mottle(vPos * 11.0) - 0.5) * 0.12);
      color += veins * (glow * 1.1 + 0.12) * (exp(-vein * vein * 9000.0) + 0.25 * exp(-vein * vein * 500.0));
    }
    if (water.y > 0.0) {
      float over = vPos.y - water.x - water.z * sin(vPos.x * 11.0 + water.w * 2.4) * 0.02;
      color += water.y * (glow * 0.16 * step(over, 0.0) + vec3(0.65, 0.9, 1.0) * 1.3 * exp(-over * over * 2200.0));
    }
    if (rust > 0.0) {
      // It creeps in from the edges, in flakes.
      float flake = mottle(vPos * 9.0) * 0.6 + mottle(vPos * 23.0) * 0.4;
      float cover = smoothstep(0.0, 0.07, rust * 1.15 - flake - min(edge, 0.4) * 0.9);
      vec3 crust = mix(vec3(0.1, 0.035, 0.015), vec3(0.42, 0.17, 0.06), mottle(vPos * 47.0)) * (0.5 + 0.5 * max(n.y + 0.4, 0.0));
      color = mix(color, crust, cover * 0.88);
    }
    #ifdef GLOWING
    // Highlights stay brighter than white, for bloom.js to spread and tone down.
    gl_FragColor = vec4(min(pow(max(color, 0.0), vec3(1.4)) * 0.95, vec3(6.0)), 1.0);
    #else
    color = color * (2.2 * color + 0.12) / (color * (2.1 * color + 0.75) + 0.16);
    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
    #endif
    #ifdef OBJECT
    gl_FragColor.a = fade;
    #endif
    #include <colorspace_fragment>
  }
`;

/**
 * `object` holds the uniforms of something sealed inside; see stone.js.
 * `glowing` is for pictures finished by bloom.js.
 */
export function crystalMaterial(shared, object = null, glowing = false) {
  return new THREE.ShaderMaterial({
    defines: { ...(object && { OBJECT: '', OBJECT_BEND: '0.12' }), ...(glowing && { GLOWING: '' }) },
    vertexShader: GEM_VERTEX,
    fragmentShader: GEM_FRAGMENT,
    uniforms: {
      ...shared,
      ...object,
      planes: { value: Array.from({ length: MAX_FACES }, () => new THREE.Vector4()) },
      planeCount: { value: 0 },
    },
  });
}

/** A mesh for one solid. `shared` uniforms are common to the whole gem. */
export function crystalMesh(solid, shared, object = null, glowing = false) {
  const positions = [];
  const normals = [];
  const material = crystalMaterial(shared, object, glowing);
  solid.forEach((f, i) => {
    material.uniforms.planes.value[i].set(...f.n, f.d);
    for (let j = 1; j < f.corners.length - 1; j++) {
      for (const p of [f.corners[0], f.corners[j], f.corners[j + 1]]) {
        positions.push(...p);
        normals.push(...f.n);
      }
    }
  });
  material.uniforms.planeCount.value = solid.length;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return new THREE.Mesh(geometry, material);
}

export function dispose(mesh) {
  mesh.removeFromParent();
  mesh.geometry.dispose();
  mesh.material.dispose();
}

// ---- Cracks ----
// Each crack is a hairline on the surface plus a thin sheet slanting down into
// the crystal. Both appear as `damage` passes the `order` of each point.

const CRACK_GLSL = /* glsl */ `
  uniform float damage;
  uniform float heat;  // steady glow, rising as the gem nears breaking
  uniform float fresh; // flash where a crack has just grown
  uniform vec3 glow;
  // How recently this spot cracked: 1 at the growing tip, fading behind it.
  float tipGlow(float order) {
    return fresh * exp((order - damage) * ${(CRACK_BURSTS * 3.5).toFixed(1)});
  }
`;

function crackShader(uniforms, vertexShader, fragmentShader) {
  return new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader: CRACK_GLSL + fragmentShader,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending, // darkens and adds light in one pass
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}

function lineMaterial(uniforms) {
  return crackShader(uniforms, /* glsl */ `
    attribute vec2 crack; // side of the line, and order
    varying vec2 vCrack;
    void main() {
      vCrack = crack;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `, /* glsl */ `
    varying vec2 vCrack;
    void main() {
      if (vCrack.y > damage) discard;
      float side = abs(vCrack.x);
      float soft = fwidth(vCrack.x);
      float groove = 1.0 - smoothstep(0.34 - soft, 0.34 + soft, side);
      // One lip of the groove catches the light.
      float lip = smoothstep(0.3 - soft, 0.42, vCrack.x) * (1.0 - smoothstep(0.55, 0.8 + soft, vCrack.x));
      float shade = 1.0 - smoothstep(0.3, 1.0, side);
      float hot = clamp(heat + tipGlow(vCrack.y), 0.0, 1.6);
      vec3 light = mix(glow, vec3(1.0), 0.05 + 0.3 * hot) * groove * hot * 0.9;
      light += glow * shade * shade * hot * 0.35;
      light *= 1.0 + 1.6 * hot; // bright enough to glow
      light += (glow * 0.3 + 0.08) * lip * 0.3;
      float dark = max(groove * (0.88 - 0.35 * min(hot, 1.0)), shade * 0.35);
      gl_FragColor = vec4(light, dark);
      #include <colorspace_fragment>
    }
  `);
}

function sheetMaterial(uniforms) {
  const material = crackShader(uniforms, /* glsl */ `
    attribute vec3 sheet; // how deep, order, and distance along the crack
    varying vec3 vSheet;
    varying vec3 vNormal;
    varying vec3 vView;
    void main() {
      vSheet = sheet;
      vec4 at = modelViewMatrix * vec4(position, 1.0);
      vNormal = normalMatrix * normal;
      vView = at.xyz;
      gl_Position = projectionMatrix * at;
    }
  `, /* glsl */ `
    varying vec3 vSheet;
    varying vec3 vNormal;
    varying vec3 vView;
    void main() {
      if (vSheet.y > damage) discard;
      vec3 n = normalize(vNormal);
      vec3 mirror = reflect(normalize(vView), n);
      // Split surfaces are rippled, like the inside of broken glass.
      float along = vSheet.z * 60.0;
      float ripple = 0.65 + 0.2 * sin(along + vSheet.x * 5.0) + 0.15 * sin(along * 2.7 - vSheet.x * 9.0);
      float glint = pow(abs(dot(mirror, normalize(vec3(-0.4, 0.55, 0.73)))), 6.0);
      float fade = (1.0 - vSheet.x) * (1.0 - vSheet.x);
      float hot = clamp(heat * 0.7 + tipGlow(vSheet.y), 0.0, 1.4);
      vec3 light = (glow * 0.3 + 0.12) * (0.06 + glint * 0.55) * ripple;
      light += glow * hot * 0.16 * ripple;
      gl_FragColor = vec4(light * fade * fade, fade * 0.2);
      #include <colorspace_fragment>
    }
  `);
  // Sheets are inside the gem, so its opaque front must not hide them.
  material.depthTest = false;
  return material;
}

/** The meshes for a gem's cracks, and the uniforms that drive them. */
export function createCracks() {
  const uniforms = { damage: { value: 0 }, heat: { value: 0 }, fresh: { value: 0 }, glow: { value: new THREE.Color() } };
  const sheets = new THREE.Mesh(new THREE.BufferGeometry(), sheetMaterial(uniforms));
  const lines = new THREE.Mesh(new THREE.BufferGeometry(), lineMaterial(uniforms));
  sheets.renderOrder = 1;
  lines.renderOrder = 2;
  const group = new THREE.Group();
  group.add(sheets, lines);
  return {
    group,
    uniforms,
    /** Lay crack paths from growCracks() over the front of these solids. */
    build(solids, bursts) {
      const parts = crackGeometry(solids, bursts);
      sheets.geometry.dispose();
      lines.geometry.dispose();
      sheets.geometry = parts.sheets;
      lines.geometry = parts.lines;
    },
  };
}

function crackGeometry(solids, bursts) {
  const line = { position: [], crack: [], index: [] };
  const sheet = { position: [], normal: [], sheet: [], index: [] };
  const SPACING = 0.035;
  const point = new THREE.Vector3(), before = new THREE.Vector3(), after = new THREE.Vector3();
  const n = new THREE.Vector3(), across = new THREE.Vector3(), along = new THREE.Vector3(), under = new THREE.Vector3();
  bursts.forEach((lines, b) => {
    const reach = Math.max(...lines.map((l) => l.points[l.points.length - 1][2])) || 1;
    for (const { points, width, stopped, lean } of lines) {
      const spots = [];
      points.forEach((p, i) => {
        const q = points[i + 1];
        const steps = q ? Math.max(1, Math.ceil((q[2] - p[2]) / SPACING)) : 1;
        for (let s = 0; s < steps; s++) {
          const t = s / steps;
          const at = q ? p.map((v, k) => v + (q[k] - v) * t) : p;
          const hit = frontHit(solids, at[0], at[1]);
          spots.push(hit && { ...hit, travelled: at[2] });
        }
      });
      const begin = points[0][2];
      const length = points[points.length - 1][2] - begin || 1;
      // Cracks break where one crystal ends and another begins.
      const joined = (i) => spots[i] && spots[i + 1] && Math.abs(spots[i].point[2] - spots[i + 1].point[2]) < 0.12;
      spots.forEach((spot, i) => {
        if (!spot) return;
        point.fromArray(spot.point);
        n.fromArray(spot.normal);
        before.fromArray(joined(i - 1) ? spots[i - 1].point : spot.point);
        after.fromArray(joined(i) ? spots[i + 1].point : spot.point);
        along.copy(after).sub(before).normalize();
        across.copy(along).cross(n).normalize();
        const share = (spot.travelled - begin) / length;
        // Taper to a point, unless the crack ran into another one.
        const size = width * (stopped ? 1 - 0.45 * share : 1 - 0.92 * share);
        const order = (b + spot.travelled / reach) / bursts.length;

        const first = line.position.length / 3;
        for (const side of [-1, 1]) {
          line.position.push(...point.clone().addScaledVector(n, 0.005).addScaledVector(across, side * (0.004 + 0.02 * size)).toArray());
          line.crack.push(side, order);
        }
        if (joined(i)) line.index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);

        // Uneven depth, and none where the sheet would poke out of the gem.
        const depth = (0.1 + 0.2 * size) * (0.75 + 0.25 * Math.sin(spot.travelled * 41 + b));
        under.copy(point).addScaledVector(n, -depth).addScaledVector(across, depth * lean);
        const cover = frontHit(solids, under.x, under.y);
        if (!cover || cover.point[2] < under.z) under.copy(point).addScaledVector(n, -0.01);
        const facing = along.cross(under.clone().sub(point)).normalize();
        const top = sheet.position.length / 3;
        [point, under].forEach((p, deep) => {
          sheet.position.push(...p.toArray());
          sheet.normal.push(...facing.toArray());
          sheet.sheet.push(deep, order, spot.travelled);
        });
        if (joined(i)) sheet.index.push(top, top + 1, top + 2, top + 1, top + 3, top + 2);
      });
    }
  });
  const geometry = ({ index, ...attributes }, sizes) => {
    const g = new THREE.BufferGeometry();
    for (const [name, values] of Object.entries(attributes)) g.setAttribute(name, new THREE.Float32BufferAttribute(values, sizes[name] ?? 3));
    g.setIndex(index);
    return g;
  };
  return { lines: geometry(line, { crack: 2 }), sheets: geometry(sheet, {}) };
}
