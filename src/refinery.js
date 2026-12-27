// The view behind the Refinery tab: the machine in its hall. It
// shares the gem's renderer, so only one of the two is drawn at a time. Holds
// visual state only; the wallet has already changed when an order plays.
import * as THREE from '../vendor/three/three.module.js';
import { INGOT_COST, GEMS } from './config.js';
import { nextIngotPrice } from './game.js';
import { SIZES, advance, gaugeLevel, smooth, start } from './refining.js';
import { crystalMesh, weakLights } from './crystal.js';
import { buildIngot } from './gems.js';
import { NOISE } from './parts.js';
import { BRIGHT, createBloom } from './bloom.js';
import { createLightning, createMotes, createSmoke, createSparks } from './particles.js';
import { createQuality } from './quality.js';
import { CORE, FEED_GLSL, FLOOR, RING_REACH, createReactor, feedPath } from './reactor.js';

const TAU = Math.PI * 2;
const FIELD = 30; // of view, in degrees
const REACH = { width: 5.3, height: 5.5 }; // what must fit, in world units
const TOP = 70; // pixels kept clear for the wallet
const MAX_SHARDS = 240;
const MAX_FLOCK = 60;
const HOLD = 1.15; // seconds a finished ingot hangs before it leaves
const FLIGHT = 0.55;
const FRONT = RING_REACH + 0.35; // where it hangs, clear of the rings
const STEPS = [
  { scale: 1, reflect: true }, { scale: 0.75, reflect: true }, { scale: 0.56, reflect: true },
  { scale: 0.56, reflect: false }, { scale: 0.42, reflect: false },
];

// Stronger than the menu colours, because here they are light sources. Shards
// are the duller of the two, so refining them looks like an improvement.
const LIGHTS = GEMS.map(({ hue }) => ({
  shard: new THREE.Color().setHSL(hue / 360, 0.5, 0.42),
  ingot: new THREE.Color().setHSL(hue / 360, 1, 0.58),
}));

const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const ease = (dt, speed) => 1 - Math.exp(-dt * speed);
/** Grows from 0 to 1, overshooting a little. */
const pop = (t) => (t < 1 ? 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2 : 1);

/** Soft lamps around the machine, seen only as reflections in its metal. */
function createSurroundings(renderer) {
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.012, 0.018, 0.02), side: THREE.BackSide })));
  for (const [width, height, at, color, power] of [
    [5, 9, [-10, 5, 5], '#ffe2b8', 7], [1.2, 12, [10, 2, 4], '#9fd9ff', 9], [12, 2, [0, 12, 1], '#fff1dc', 5],
    [1, 8, [-7, 0, -9], '#ffb06a', 7], [6, 6, [8, 4, -10], '#6fb4c8', 2], [14, 1.2, [0, -7, 9], '#7a5a3a', 1.4],
    [0.6, 7, [-3.5, 3, 11], '#fff7ea', 4],
  ]) {
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    lamp.position.set(...at);
    lamp.lookAt(0, 0, 0);
    room.add(lamp);
  }
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.02);
  generator.dispose();
  room.traverse((part) => { part.geometry?.dispose(); part.material?.dispose(); });
  return texture;
}

function createHall() {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { glow: { value: new THREE.Color() }, power: { value: 0 }, time: { value: 0 }, size: { value: new THREE.Vector2() } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: NOISE + /* glsl */ `
      uniform vec3 glow;
      uniform float power;
      uniform float time;
      uniform vec2 size;
      void main() {
        vec2 p = (gl_FragCoord.xy - size * 0.5) / size.y;
        float d = length(p * vec2(1.0, 0.9));
        vec3 c = vec3(0.006, 0.0105, 0.011) + vec3(0.012, 0.02, 0.022) * smoothstep(0.9, 0.0, d);
        // Daylight through holes in the roof
        float beams = smoothstep(0.35, 0.8, noise3(vec3(atan(p.x, 0.95 - p.y) * 9.0, 1.0, time * 0.06)));
        c += vec3(0.03, 0.042, 0.045) * beams * smoothstep(1.5, 0.2, length(p - vec2(0.0, 0.9)));
        c *= 0.7 + 0.6 * fbm(vec3(p * 2.5, time * 0.04));
        c += glow * power * pow(max(0.0, 1.0 - d * 1.25), 2.2);
        gl_FragColor = vec4(c, 1.0);
      }
    `,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

/** A wet concrete floor. `map` is the machine drawn upside down. */
function createFloor(map) {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(9, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { map: { value: map }, reflecting: { value: 1 }, size: { value: new THREE.Vector2() }, glow: { value: new THREE.Color() }, power: { value: 0 } },
    vertexShader: 'varying vec3 vPos; void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: NOISE + /* glsl */ `
      uniform sampler2D map;
      uniform float reflecting;
      uniform vec2 size;
      uniform vec3 glow;
      uniform float power;
      varying vec3 vPos;
      void main() {
        float fine = fbm(vPos * 14.0);
        float wet = smoothstep(0.32, 0.6, fbm(vPos * 2.6));
        float d = length(vPos.xz);
        vec3 c = vec3(0.010, 0.014, 0.0145) * (0.5 + fine);
        if (reflecting > 0.0) {
          vec3 seen = vec3(0.0);
          float blur = mix(0.012, 0.003, wet);
          vec2 at = gl_FragCoord.xy / size + vec2(fine - 0.5) * vec2(0.012, 0.01);
          for (int i = -3; i <= 3; i++) seen += texture2D(map, at + vec2(0.0, float(i) * blur)).rgb * (1.0 - abs(float(i)) * 0.2);
          c += min(seen / 4.6, vec3(3.0)) * mix(0.12, 0.42, wet);
        }
        c += glow * power * 0.09 * (0.4 + fine) / (0.35 + d * d);
        vec2 joint = abs(fract(vPos.xz * 0.8 + 0.5) - 0.5);
        c *= 0.55 + 0.45 * smoothstep(0.0, 0.012, min(joint.x, joint.y));
        gl_FragColor = vec4(c, smoothstep(7.5, 2.2, d));
      }
    `,
  }));
  mesh.position.y = FLOOR;
  mesh.renderOrder = -5;
  return mesh;
}

/** A gem's finished ingot, cast in the gem's own material. There are two, as one can still be leaving when the next is made. */
function createProduct(gem) {
  const { hue } = GEMS[gem];
  const look = {
    tint: { value: new THREE.Color().setHSL(hue / 360, 0.85, 0.62) },
    glow: { value: new THREE.Color().setHSL(hue / 360, 0.95, 0.5) },
    heart: { value: new THREE.Vector3() },
    heat: { value: 0.8 },
    weak: { value: weakLights() },
  };
  const first = new THREE.Group();
  first.add(crystalMesh(buildIngot(), look));
  const models = [first, new THREE.Group().add(...first.children.map((part) => new THREE.Mesh(part.geometry, part.material)))];
  models.forEach((model) => { model.visible = false; });
  return { look, items: models.map((model) => ({ model, age: Infinity, size: 0 })) };
}

/**
 * `walletPoint()` gives where ingots are shown, in canvas pixels.
 * `onSound(event)` and `onLand(gem)` report what the player should notice.
 */
export function createRefinery(renderer, canvas, { walletPoint, onSound, onLand }) {
  const calmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let stage = null; // everything in the scene, built when first needed
  let width = 1, height = 1, distance = 12;
  let run = null;
  let picked = 0; // the gem whose shards go in
  let time = 0, spin = 0, nudge = 0, energy = 0.1, press = 0;
  let sinceStrike = Infinity, kick = 0, shake = 0, flash = 0, wavePower = 0;
  let flow = 0;
  const from = LIGHTS[0].shard.clone(), to = LIGHTS[0].ingot.clone(), glow = new THREE.Color();
  const look = { x: 0, y: 0, goalX: 0, goalY: 0 }; // follows the pointer
  const riders = Array.from({ length: MAX_SHARDS }, () => ({
    seed: [Math.random(), Math.random(), Math.random(), Math.random()],
    t: Math.random(), size: rand(0.022, 0.05), spin: rand(-6, 6), shown: false,
  }));
  let flock = []; // small ingots from a big order

  const quality = createQuality(STEPS, ({ scale, reflect }) => {
    if (!stage) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * scale);
    renderer.setSize(width, height, false);
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    stage.bloom.resize(size.x, size.y);
    stage.mirror.setSize(Math.max(1, Math.round(size.x * 0.4)), Math.max(1, Math.round(size.y * 0.4)));
    stage.hall.material.uniforms.size.value.copy(size);
    stage.floor.material.uniforms.size.value.copy(size);
    stage.floor.material.uniforms.reflecting.value = reflect ? 1 : 0;
    stage.motes.uniforms.pixels.value = stage.smoke.uniforms.pixels.value = size.y;
  });

  function build() {
    const world = new THREE.Scene();
    world.environment = createSurroundings(renderer);
    world.environmentIntensity = 0.85;
    const camera = new THREE.PerspectiveCamera(FIELD, 1, 1, 40);

    const key = new THREE.DirectionalLight('#ffe8c8', 2.4);
    key.position.set(-4, 6, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -3.2, near: 2, far: 16 });
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.025;
    renderer.shadowMap.enabled = true; // the gem's lights cast none
    const rim = new THREE.DirectionalLight('#7cc6e8', 1.6);
    rim.position.set(5, 3, -5);
    const heart = new THREE.PointLight('#ffffff', 1, 9, 1.6);
    heart.position.copy(CORE);

    const root = new THREE.Group(); // all that the floor reflects
    const reactor = createReactor();
    const sparks = createSparks(FLOOR), smoke = createSmoke(), motes = createMotes(FEED_GLSL), lightning = createLightning();
    const shine = { flatShading: true, roughness: 0.1, metalness: 0.4 };
    const shards = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1).scale(0.7, 1.25, 0.5), new THREE.MeshStandardMaterial(shine), MAX_SHARDS);
    const small = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.42, 0.62, 0.6, 4, 1).rotateY(Math.PI / 4).scale(1.9, 1, 1), new THREE.MeshStandardMaterial(shine), MAX_FLOCK);
    for (const swarm of [shards, small]) {
      swarm.frustumCulled = false;
      swarm.count = 0;
      swarm.setColorAt(0, new THREE.Color());
    }
    const products = new Map(); // by gem, built when first needed
    root.add(reactor.group, sparks.object, smoke.object, motes.object, lightning.object, shards, small);
    const mirror = new THREE.WebGLRenderTarget(1, 1, BRIGHT);
    const hall = createHall(), floor = createFloor(mirror.texture);
    world.add(key, rim, heart, root, hall, floor);
    stage = { world, camera, heart, root, reactor, sparks, smoke, motes, lightning, shards, small, products, mirror, hall, floor, bloom: createBloom(renderer) };
  }

  function productOf(gem) {
    if (!stage.products.has(gem)) {
      const product = createProduct(gem);
      stage.products.set(gem, product);
      stage.root.add(...product.items.map((item) => item.model));
    }
    return stage.products.get(gem);
  }

  /** Build the machine and draw one of everything ahead of time, so nothing stalls later. */
  async function prepare() {
    if (stage) return;
    build();
    const { world, camera, bloom, sparks, smoke, lightning } = stage;
    const hidden = [sparks.object, smoke.object, lightning.object, productOf(picked).items[0].model];
    const show = (visible) => {
      hidden.forEach((object) => { object.visible = visible; });
      stage.shards.count = stage.small.count = visible ? 1 : 0;
    };
    bloom.resize(64, 64);
    stage.mirror.setSize(32, 32);
    show(true);
    renderer.setRenderTarget(bloom.picture);
    const compiled = renderer.compileAsync(world, camera);
    renderer.setRenderTarget(null);
    show(false);
    await compiled;
    if (active) return;
    show(true);
    draw(false);
    show(false);
  }
  let active = false;

  /** Clear anything still moving. */
  function settle() {
    run = null;
    flock = [];
    energy = 0.1;
    press = nudge = kick = shake = flash = wavePower = 0;
    sinceStrike = Infinity;
    from.copy(LIGHTS[picked].shard);
    to.copy(LIGHTS[picked].ingot);
    if (!stage) return;
    stage.sparks.stop();
    stage.smoke.stop();
    stage.lightning.draw([], 0);
    for (const { items } of stage.products.values()) for (const item of items) { item.age = Infinity; item.model.visible = false; }
  }

  function enter() {
    active = true;
    if (!stage) build();
    settle();
    fit();
    quality.refresh();
  }

  function leave() {
    active = false;
    settle();
  }

  function fit() {
    const { camera } = stage;
    const half = Math.tan(THREE.MathUtils.degToRad(FIELD / 2)) * 2;
    const free = Math.max(0.4, (height - TOP) / height);
    distance = Math.max(REACH.height / half / free, REACH.width / half / (width / height)) + 1;
    camera.aspect = width / height;
    // Centre the machine in the space below the wallet.
    camera.setViewOffset(width, height, 0, -Math.min(TOP, height * 0.6) / 2, width, height);
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    width = Math.max(1, box.width);
    height = Math.max(1, box.height);
    if (!active) return;
    fit();
    quality.reset();
  }

  /** Refine shards of a gem into `count` ingots. */
  function refine(gem, count, size) {
    const idle = !run;
    run = start(run, { from: gem, to: gem, count, size });
    if (idle) onSound({ type: 'charge', ...SIZES[size] });
  }

  function hit({ to: made, count, power, final }) {
    const calm = calmQuery.matches;
    onSound({ type: final ? 'strike' : 'clamp', power });
    const color = LIGHTS[made].ingot;
    stage.sparks.start(CORE, color, (final ? power : power * 0.5) * (calm ? 0.3 : 1));
    shake = Math.max(shake, final ? power : power * 0.35);
    kick = Math.max(kick, final ? 1 : 0.4);
    if (!final) return;
    stage.smoke.start(new THREE.Vector3(CORE.x, FLOOR + 0.25, CORE.z), glow.copy(color).multiplyScalar(0.35), 0.4 + power * 0.6);
    sinceStrike = 0;
    wavePower = flash = power;

    const [a, b] = productOf(made).items;
    Object.assign(a.age > b.age ? a : b, { age: 0, size: 0.29 + power * 0.12 });
    const extra = count === 1 ? 0 : Math.min(count - 1, power < 1 ? 9 : 32);
    for (let i = 0; i < (calm ? Math.ceil(extra / 3) : extra); i++) {
      const a = rand(0, TAU), speed = rand(1.2, 2.9);
      flock.push({
        to: made, age: 0, wait: 0.65 + i * 0.022, size: rand(0.05, 0.095), spin: rand(-7, 7),
        at: CORE.clone(), v: new THREE.Vector3(Math.cos(a) * speed, rand(0.6, 2.6), Math.sin(a) * speed * 0.6 + 1.4),
      });
    }
    flock = flock.slice(-MAX_FLOCK);
  }

  const ray = new THREE.Vector3(), landing = new THREE.Vector3();
  /** Where ingots are shown in the wallet, on the plane finished ones hang in. */
  function aimAtWallet() {
    const { camera } = stage;
    const p = walletPoint();
    ray.set(p.x / width * 2 - 1, 1 - p.y / height * 2, 0.5).unproject(camera).sub(camera.position).normalize();
    landing.copy(camera.position).addScaledVector(ray, (FRONT - camera.position.z) / ray.z);
  }

  function moveCamera(dt) {
    const { camera } = stage;
    const calm = calmQuery.matches;
    look.x += (look.goalX - look.x) * ease(dt, 3);
    look.y += (look.goalY - look.y) * ease(dt, 3);
    const yaw = calm ? 0 : Math.sin(time * 0.17) * 0.2 + look.x * 0.3;
    const lift = calm ? 0.11 : 0.11 + Math.sin(time * 0.13) * 0.03 - look.y * 0.08;
    const lean = calm || !run ? 0 : run.charge * SIZES[run.size].power * 0.04;
    const away = distance * (1 - lean);
    camera.position.set(Math.sin(yaw) * Math.cos(lift), Math.sin(lift), Math.cos(yaw) * Math.cos(lift)).multiplyScalar(away);
    camera.lookAt(0, 0.12, 0);
    if (!calm) {
      camera.position.x += rand(-1, 1) * shake * 0.06;
      camera.position.y += rand(-1, 1) * shake * 0.06;
    }
    camera.updateMatrixWorld();
  }

  const pose = new THREE.Object3D(), color = new THREE.Color();

  function moveShards(dt) {
    const { shards } = stage;
    const speed = 0.1 + energy * 0.75;
    const wanted = (0.1 + energy * 1.1) * (calmQuery.matches ? 0.35 : 1);
    let n = 0;
    riders.forEach((rider, i) => {
      rider.t += dt * speed * (0.7 + rider.seed[0] * 0.6);
      if (rider.t >= 1) {
        rider.t %= 1;
        rider.shown = i / MAX_SHARDS < wanted; // they only join at the top
      }
      if (!rider.shown) return;
      feedPath(rider.t, rider.seed, pose.position);
      pose.rotation.set(time * rider.spin * 0.6, time * rider.spin, rider.seed[2] * TAU);
      pose.scale.setScalar(rider.size * smooth(rider.t * 8) * (1 - smooth((rider.t - 0.9) * 10) * 0.7));
      pose.updateMatrix();
      shards.setMatrixAt(n, pose.matrix);
      shards.setColorAt(n, color.copy(from).lerp(to, smooth((rider.t - 0.6) * 2.5)));
      n += 1;
    });
    shards.count = n;
    shards.instanceMatrix.needsUpdate = shards.instanceColor.needsUpdate = true;
  }

  function moveProducts(dt) {
    aimAtWallet();
    for (const [gem, { look: shade, items }] of stage.products) {
      let youngest = Infinity;
      for (const item of items) {
        item.model.visible = item.age < HOLD + FLIGHT;
        if (!item.model.visible) continue;
        item.age += dt;
        youngest = Math.min(youngest, item.age);
        const { model, age, size } = item;
        const flight = smooth((age - HOLD) / FLIGHT);
        model.position.copy(CORE);
        model.position.y += 0.12 * smooth(age / 0.7);
        model.position.z += FRONT * smooth(age / 0.45);
        model.position.lerp(landing, flight);
        model.position.y += Math.sin(flight * Math.PI) * 0.35;
        model.scale.setScalar(Math.max(0.001, size * pop(age / 0.35) * (1 - flight * 0.8)));
        model.rotation.set(0.42, age * (calmQuery.matches ? 0.5 : 1.6) + flight * 5, 0.08);
        if (age >= HOLD + FLIGHT) {
          model.visible = false;
          onLand(gem);
        }
      }
      shade.heat.value = 0.5 + (youngest < 9 ? 2.6 * Math.exp(-youngest * 2.4) : 0); // out hot, then cooling
    }

    const { small } = stage;
    flock = flock.filter((bird) => {
      bird.age += dt;
      if (bird.age < bird.wait) {
        bird.v.multiplyScalar(Math.exp(-dt * 2.6));
        bird.at.addScaledVector(bird.v, dt);
      } else {
        bird.at.lerp(landing, ease(dt, 3 + (bird.age - bird.wait) * 26));
        if (bird.at.distanceTo(landing) < 0.12) { onLand(bird.to); return false; }
      }
      return true;
    });
    flock.forEach((bird, i) => {
      pose.position.copy(bird.at);
      pose.rotation.set(bird.age * bird.spin * 0.5, bird.age * bird.spin, 0);
      pose.scale.setScalar(bird.size);
      pose.updateMatrix();
      small.setMatrixAt(i, pose.matrix);
      small.setColorAt(i, color.copy(LIGHTS[bird.to].ingot).multiplyScalar(1.6));
    });
    small.count = flock.length;
    small.instanceMatrix.needsUpdate = small.instanceColor.needsUpdate = true;
  }

  function update(dt, elapsed, state) {
    const calm = calmQuery.matches;
    const { reactor, heart, hall, floor, motes, lightning, bloom } = stage;
    quality.measure(elapsed);
    time += dt;
    sinceStrike += dt;
    kick *= Math.exp(-dt * 5);
    shake *= Math.exp(-dt * 6);
    flash *= Math.exp(-dt * 7);
    nudge *= Math.exp(-dt * 1.6);

    let goal = 0.1;
    if (run) {
      const before = run;
      const result = advance(run, dt);
      run = result.run;
      result.hits.forEach(hit);
      if (run) {
        const { power } = SIZES[run.size];
        goal = run.struck ? 0.1 + power * Math.exp(-run.time * 2.4) : 0.18 + power * run.charge;
        if (before.struck && !run.struck) onSound({ type: 'charge', ...SIZES[run.size] });
        from.lerp(LIGHTS[run.from].shard, ease(dt, 9));
        to.lerp(LIGHTS[run.to].ingot, ease(dt, 9));
      }
    } else {
      from.lerp(LIGHTS[picked].shard, ease(dt, 3));
      to.lerp(LIGHTS[picked].ingot, ease(dt, 3));
    }
    // The jaws shut at once, but always open smoothly.
    const shut = run?.press ?? 0;
    press = shut > press ? shut : press + (shut - press) * ease(dt, 25);
    energy += (goal - energy) * ease(dt, goal > energy ? 7 : 3);
    spin += dt * (0.55 + energy ** 1.6 * 12 + nudge * 6) * (calm ? 0.3 : 1);
    flow += dt * (0.08 + energy * 0.75);
    glow.copy(from).lerp(to, clamp(energy * 1.3, 0, 1));

    reactor.pose({ press, spin, energy, time, present: smooth((sinceStrike - 0.5) / 0.6) });
    reactor.light({ a: from, b: to, glow, energy, kick: calm ? 0 : kick, time, spin });
    [['shard', INGOT_COST], ['ingot', nextIngotPrice(state, picked)]].forEach(([id, cost], i) => {
      const gauge = reactor.gauges[i];
      gauge.color.value.copy(LIGHTS[picked][id]);
      gauge.time.value = time;
      gauge.level.value += (gaugeLevel(state.gems[picked][id], cost) - gauge.level.value) * ease(dt, 3);
    });

    const bright = calm ? 0 : flash;
    heart.color.copy(glow);
    heart.intensity = 5 + energy * 28 + bright * 25;
    hall.material.uniforms.glow.value.copy(glow);
    hall.material.uniforms.power.value = 0.035 + energy * 0.11 + bright * 0.08;
    hall.material.uniforms.time.value = time;
    floor.material.uniforms.glow.value.copy(glow);
    floor.material.uniforms.power.value = 0.35 + energy * 2.2 + bright;
    motes.uniforms.flow.value = flow;
    motes.uniforms.energy.value = energy;
    motes.uniforms.a.value.copy(from);
    motes.uniforms.b.value.copy(to);
    stage.sparks.update(dt);
    stage.smoke.update(dt);

    const wild = calm ? 0 : Math.max(0, energy - 0.55) * 2;
    if (Math.random() < dt * 35) { // redrawn often enough to crackle
      const bolts = wild > Math.random() * 0.8 ? 1 + Math.round(wild * 5) : 0;
      lightning.draw(Array.from({ length: bolts }, reactor.arc), 0.007 + wild * 0.005);
    }
    lightning.uniforms.color.value.set('#bfe9ff').lerp(to, 0.4);

    moveCamera(dt);
    moveShards(dt);
    moveProducts(dt);

    ray.copy(CORE).project(stage.camera);
    bloom.uniforms.wave.value.set(ray.x / 2 + 0.5, ray.y / 2 + 0.5, sinceStrike * 1.15, calm ? 0 : wavePower * Math.max(0, 1 - sinceStrike * 1.3));
    bloom.uniforms.split.value = calm ? 0 : 0.0012 + kick * 0.003;
    bloom.uniforms.time.value = time % 10;
  }

  function draw(show = true) {
    const { world, camera, root, hall, floor, smoke, motes, mirror, bloom } = stage;
    if (quality.step.reflect) {
      // The machine again, upside down below the floor
      const smoking = smoke.object.visible;
      hall.visible = floor.visible = smoke.object.visible = motes.object.visible = false;
      root.scale.y = -1;
      root.position.y = FLOOR * 2;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(mirror);
      renderer.render(world, camera);
      renderer.shadowMap.autoUpdate = true;
      root.scale.y = 1;
      root.position.y = 0;
      hall.visible = floor.visible = motes.object.visible = true;
      smoke.object.visible = smoking;
    }
    renderer.setRenderTarget(bloom.picture);
    renderer.render(world, camera);
    bloom.finish(show);
  }

  window.addEventListener('pointermove', (e) => {
    look.goalX = e.clientX / window.innerWidth * 2 - 1;
    look.goalY = e.clientY / window.innerHeight * 2 - 1;
  });

  return {
    /** Choose the gem to press. Orders already in the machine finish first. */
    setGem(gem) { picked = gem; },
    prepare, enter, leave, resize, refine, update, draw,
    /** The player tapped the machine: the rings swing, and that is all. */
    nudge() { nudge = 1; kick = Math.max(kick, 0.3); },
    get stats() { return { ...quality.step, run, energy, flock: flock.length, calls: renderer.info.render.calls }; },
  };
}
