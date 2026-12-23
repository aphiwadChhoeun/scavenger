import * as game from './game.js';
import { GEMS, RECIPES } from './config.js';
import { createScene } from './scene.js';
import { createAudio } from './audio.js';
import { createUi } from './ui.js';
import { createDrawer } from './drawer.js';
import { formatDuration, formatNumber } from './format.js';

const SAVE_KEY = 'scavenger-save';
const canvas = document.getElementById('scene');
const scene = startScene();
const audio = createAudio();

function startScene() {
  try {
    return createScene(canvas, document.getElementById('effects'));
  } catch (error) {
    document.getElementById('hint').textContent = 'Scavenger needs WebGL to draw its gems. Turn on hardware acceleration or try another browser.';
    throw error;
  }
}

let state = load() ?? game.newState(Date.now());
audio.setMuted(state.muted);

function load() {
  try { return game.deserialize(localStorage.getItem(SAVE_KEY)); } catch { return null; }
}

let saveFailed = false;
function save() {
  try {
    localStorage.setItem(SAVE_KEY, game.serialize(state, Date.now()));
  } catch {
    if (!saveFailed) ui.toast('Your browser is blocking saves, so progress will be lost on reload.', 6);
    saveFailed = true;
  }
}

let news = null; // a message waiting for a reveal to end
function showNews() {
  if (!news || state.reveal) return;
  ui.toast(news);
  news = null;
}

// A find that breaks free behind the open drawer. The game waits with it, so
// the player sees the whole reveal on closing the drawer.
let unseen = null;

function handle(events, at) {
  const find = events.find((event) => event.type === 'find');
  if (find) {
    state.finds[find.gem].date ??= Date.now();
    save();
    if (drawer.isOpen) {
      unseen = events;
      drawer.setWaiting(find.gem);
      return;
    }
  }
  for (const event of events) {
    scene.play(event, state, at);
    if (event.type !== 'essence' || !state.reveal) audio.play(event);
    if (event.type === 'break' && event.unlockedNext) news = `Stage ${state.unlocked} unlocked. You found ${GEMS[game.gemIndex(state.stage)].name} essence.`;
  }
  showNews();
}

const ui = createUi({
  buy(id) {
    if (game.buy(state, id)) changed({ type: 'buy' });
  },
  convert(id, count) {
    const recipe = RECIPES.find((r) => r.id === id);
    if (game.convert(state, id, count === 'max' ? game.maxConvert(state, recipe) : count)) changed({ type: 'buy' });
  },
  craft(id) {
    if (game.craft(state, id)) changed({ type: 'craft' });
  },
  toggleRelic(id) {
    if (game.toggleRelic(state, id)) changed({ type: 'buy' });
  },
  goToStage(stage, relative = false) {
    if (!game.goToStage(state, relative ? state.stage + stage : stage)) return;
    changed();
    showNews();
  },
  openCollection() {
    drawer.open(state);
    game.markSeen(state);
    changed();
  },
  toggleMute() {
    state.muted = !state.muted;
    audio.setMuted(state.muted);
    changed();
  },
  reset() {
    if (!window.confirm('Erase all progress and start again? This cannot be undone.')) return;
    state = game.newState(Date.now());
    audio.setMuted(false);
    news = null;
    unseen = null;
    ui.clearStages();
    changed();
  },
});

const drawer = createDrawer({
  onHunt(stage) {
    if (game.goToStage(state, stage)) changed();
  },
  onClose() {
    drawer.setWaiting(null);
    const events = unseen;
    unseen = null;
    if (events) handle(events);
  },
});

function changed(sound) {
  audio.unlock();
  if (sound) audio.play(sound);
  ui.updateSlow(state);
  save();
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  audio.unlock();
  const box = canvas.getBoundingClientRect();
  const at = { x: e.clientX - box.left, y: e.clientY - box.top };
  const hit = scene.hitTest(at.x, at.y);
  if (hit) handle(game.tap(state, hit), at);
});
canvas.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' && e.code !== 'Enter') return;
  e.preventDefault();
  if (e.repeat) return;
  audio.unlock();
  handle(game.tap(state), scene.center);
});

function resize() {
  const box = canvas.getBoundingClientRect();
  const cell = ui.shardCell.getBoundingClientRect();
  scene.resize({ x: cell.left - box.left + 14, y: cell.top - box.top + cell.height / 2 });
  const button = document.getElementById('collection').getBoundingClientRect();
  scene.setBookPoint(button.left - box.left + button.width / 2, button.top - box.top + button.height / 2);
}
new ResizeObserver(resize).observe(canvas);

function payOffline(seconds) {
  const pay = game.collectOffline(state, seconds);
  if (!pay) return;
  const limit = pay.capped ? ' (the limit)' : '';
  ui.toast(`Your drones mined ${formatNumber(pay.shards)} shards in ${formatDuration(pay.seconds)}${limit}.`, 6);
}

let last = performance.now();
let slowTimer = 0;
let revealing = false;
function frame(now) {
  const elapsed = Math.max(0, (now - last) / 1000);
  last = now;
  if (elapsed >= 60) {
    payOffline(elapsed); // the tab was in the background, where frames stop
  } else {
    // Catch up in small steps so a gap cannot skip a respawn.
    for (let left = elapsed; left > 0 && !unseen; left -= 0.1) handle(game.tick(state, Math.min(left, 0.1)));
  }
  const dt = Math.min(elapsed, 0.05);
  scene.update(dt, elapsed);
  if (!drawer.isOpen) scene.draw(state);
  drawer.update(state, dt);
  if (revealing && !state.reveal) ui.landFind();
  revealing = state.reveal;
  ui.updateFast(state);
  slowTimer += dt;
  if (slowTimer > 0.15) {
    slowTimer = 0;
    ui.updateSlow(state);
  }
  requestAnimationFrame(frame);
}

resize();
ui.updateSlow(state);
payOffline((Date.now() - state.lastSeen) / 1000);
save();
setInterval(() => { if (!document.hidden) save(); }, 5000);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
window.addEventListener('pagehide', () => { if (!document.hidden) save(); });
requestAnimationFrame(frame);

// Open the page with ?debug to inspect or edit the game from the console.
if (new URLSearchParams(location.search).has('debug')) {
  window.scavenger = { get state() { return state; }, scene, game };
}
