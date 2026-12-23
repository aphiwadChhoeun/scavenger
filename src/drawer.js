// The collection: a drawer of ten spaces, one for each gem's rare find.
// Reads the state and never changes it.
import * as THREE from '../vendor/three/three.module.js';
import { GEMS } from './config.js';
import { formatOrdinal } from './format.js';
import { huntStage } from './game.js';
import { buildGem } from './gems.js';
import { OBJECTS } from './objects.js';
import { createStone } from './stone.js';

const LARGEST = 640; // pixels across, for the shared 3D canvas
const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/** Match a canvas to its size on screen. Returns true if that cleared it. */
function fit(canvas) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const size = Math.min(LARGEST, Math.round(canvas.clientWidth * ratio));
  if (canvas.width === size && canvas.height === size) return false;
  canvas.width = canvas.height = size;
  return true;
}

/** The gem's shape carved into the drawer: dark at the top, light along the lower edge. */
function drawHollow(canvas, gem) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  const scale = size * 0.41;
  const faces = buildGem(gem + 1).levels[0].flat().filter((f) => f.n[2] > 0.01);
  const fill = (color, drop, { corners }) => {
    ctx.beginPath();
    for (const [x, y] of corners) ctx.lineTo(size / 2 + x * scale, size / 2 - y * scale + drop);
    ctx.closePath();
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.fill();
    ctx.stroke();
  };
  ctx.clearRect(0, 0, size, size);
  faces.forEach((f) => fill('#5f736d', size * 0.012, f));
  faces.forEach((f) => fill(`hsl(170 20% ${16 - f.n[1] * 9}%)`, 0, f));
}

export function createDrawer({ onHunt, onClose }) {
  const dialog = $('drawer');
  const calmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const camera = new THREE.PerspectiveCamera(25, 1, 0.1, 30);
  camera.position.z = 5.5;
  let renderer = null;
  let time = 0;
  let picked = 0;
  let waiting = null; // a gem whose find has broken free but not been shown yet
  let shown = ''; // what the text was last built from
  let huntTo = null;
  const stones = []; // { stone, scene } for each find

  const spaces = GEMS.map((gem, i) => {
    const canvas = el('canvas');
    const label = el('b');
    const button = el('button', { type: 'button', className: 'space', onclick: () => { picked = i; } }, canvas, label);
    button.style.setProperty('--hue', gem.hue);
    $('spaces').append(button);
    return { button, canvas, label };
  });
  const large = $('find-large');

  $('drawer-close').onclick = () => dialog.close();
  $('hunt').onclick = () => {
    const stage = huntTo;
    dialog.close();
    onHunt(stage);
  };
  dialog.addEventListener('close', onClose);

  const isFound = (state, gem) => state.finds[gem] !== null && gem !== waiting;

  function describe(state) {
    const find = isFound(state, picked) ? state.finds[picked] : null;
    const facts = [];
    huntTo = null;
    if (find) {
      facts.push(`${OBJECTS[picked].name}, sealed inside`);
      const date = find.date && new Date(find.date).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
      facts.push(`Found on stage ${find.stage}${date ? `, ${date}` : ''}`);
      if (find.broken) facts.push(`The ${formatOrdinal(find.broken)} gem you broke`);
    } else {
      const stages = [];
      for (let stage = picked + 1; stage <= state.unlocked; stage += GEMS.length) stages.push(stage);
      facts.push('Not found yet');
      facts.push(`Something may be hidden in this gem. Mine it on stage ${stages.join(' or ')}, and watch the colour of its cracks.`);
      if (waiting === null) huntTo = huntStage(state, picked);
    }
    $('find-name').textContent = GEMS[picked].name;
    $('find-facts').replaceChildren(...facts.map((text) => el('p', { textContent: text })));
    $('hunt').hidden = huntTo === null;
    $('hunt').textContent = huntTo === state.stage ? 'Keep mining' : `Go to stage ${huntTo}`;
  }

  /** Rebuild the parts that only change with a find, a new stage or a click. */
  function refresh(state) {
    const key = JSON.stringify([picked, waiting, state.stage, state.unlocked, state.finds]);
    if (key === shown) return false;
    shown = key;
    let count = 0;
    spaces.forEach(({ button, label }, i) => {
      const found = isFound(state, i);
      const reached = i < state.unlocked;
      if (found) count += 1;
      button.classList.toggle('found', found);
      button.disabled = !reached;
      button.setAttribute('aria-pressed', String(i === picked));
      button.setAttribute('aria-label', !reached ? `Empty space. Reach stage ${i + 1}` : `${GEMS[i].name}, ${found ? 'found' : 'missing'}`);
      label.textContent = reached ? GEMS[i].name : `Reach stage ${i + 1}`;
      if (found && !stones[i]) {
        const stone = createStone(i);
        const scene = new THREE.Scene();
        scene.add(stone.group);
        stones[i] = { stone, scene };
      } else if (!found && stones[i]) {
        stones[i].stone.dispose();
        stones[i] = null;
      }
    });
    $('drawer-count').textContent = `${count} of ${GEMS.length} found`;
    $('surfaced').hidden = waiting === null;
    const complete = count === GEMS.length;
    $('complete').hidden = !complete;
    if (complete) {
      const last = Math.max(...state.finds.map((find) => find.date ?? 0));
      $('complete').textContent = last ? `Collection complete, ${new Date(last).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}` : 'Collection complete';
    }
    describe(state);
    return true;
  }

  function paint(canvas, gem, state, changed) {
    const cleared = fit(canvas);
    const size = canvas.width;
    if (!size) return;
    if (!stones[gem]) {
      if (!cleared && !changed) return;
      if (gem < state.unlocked) drawHollow(canvas, gem);
      else canvas.getContext('2d').clearRect(0, 0, size, size);
      return;
    }
    const { stone, scene } = stones[gem];
    stone.pose(time + gem * 1.7, calmQuery.matches);
    stone.light(0.2);
    renderer.setViewport(0, 0, size, size);
    renderer.setScissor(0, 0, size, size);
    renderer.render(scene, camera);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(renderer.domElement, 0, LARGEST - size, size, size, 0, 0, size, size);
  }

  return {
    get isOpen() { return dialog.open; },
    open(state) {
      if (!renderer) {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(1);
        renderer.setSize(LARGEST, LARGEST, false);
        renderer.setScissorTest(true);
      }
      // Start on the newest find, or else the gem being mined.
      const newest = state.finds.findIndex((find, i) => find && !find.seen && i !== waiting);
      picked = newest >= 0 ? newest : (state.stage - 1) % GEMS.length;
      shown = '';
      dialog.showModal();
      spaces[picked].button.focus();
    },
    /** Name the gem whose find is waiting for the drawer to close, or null. */
    setWaiting(gem) { waiting = gem; },
    update(state, dt) {
      if (!dialog.open) return;
      time += dt;
      const changed = refresh(state);
      spaces.forEach(({ canvas }, i) => paint(canvas, i, state, changed));
      paint(large, picked, state, changed);
    },
  };
}
