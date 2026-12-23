import * as game from './game.js';
import { GEMS, RECIPES } from './config.js';
import { createScene } from './scene.js';
import { createExchange } from './exchange.js';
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

// A find that breaks free while the gem is out of sight, behind the open drawer
// or the machine. The game waits with it, so the player sees the whole reveal
// on coming back.
let unseen = null;

let view = 'gem'; // or 'exchange', which shows the converter machine
let replaced = false; // whether the gem broke while the machine was in view

function handle(events, at) {
  const find = events.find((event) => event.type === 'find');
  if (find) {
    state.finds[find.gem].date ??= Date.now();
    save();
    if (drawer.isOpen || view === 'exchange') {
      unseen = events;
      if (drawer.isOpen) drawer.setWaiting(find.gem);
      return;
    }
  }
  for (const event of events) {
    if (view === 'gem') scene.play(event, state, at);
    else if (event.type === 'break') replaced = true;
    if (view === 'gem' && (event.type !== 'essence' || !state.reveal)) audio.play(event);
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
    const made = count === 'max' ? game.maxConvert(state, recipe) : count;
    if (!game.convert(state, id, made)) return;
    changed();
    exchange.convert(recipe, made, { 1: 'pulse', 10: 'surge', max: 'overload' }[count]);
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
  showTab(id) { show(id === 'exchange' ? 'exchange' : 'gem'); },
  openCollection() {
    // Keep a find that is waiting behind the machine a surprise.
    const waiting = view === 'exchange' && state.reveal ? game.gemIndex(state.stage) : null;
    drawer.setWaiting(waiting);
    drawer.open(state);
    game.markSeen(state);
    if (waiting !== null) state.finds[waiting].seen = false;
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
    if (view === 'exchange') ui.openTab('workshop');
  },
  onClose() {
    drawer.setWaiting(null);
    revealUnseen();
  },
});

/** Play a find that was waiting, once the gem is in sight. */
function revealUnseen() {
  if (!unseen || drawer.isOpen || view !== 'gem') return;
  const events = unseen;
  unseen = null;
  handle(events);
}

const exchange = createExchange(scene.renderer, canvas, {
  walletPoint: (currency) => pointOn(ui.walletCells[currency], 0.5),
  onSound: (event) => audio.play(event),
  onLand: (currency) => ui.landCurrency(currency),
});

/** Put the gem or the converter machine in the main area. */
function show(next) {
  if (next === view) return;
  view = next;
  ui.setView(view);
  if (view === 'exchange') {
    exchange.enter();
    return;
  }
  exchange.leave();
  scene.resume(replaced);
  replaced = false;
  revealUnseen();
}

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
  if (view === 'exchange') { exchange.nudge(); return; }
  const at = { x: e.clientX - box.left, y: e.clientY - box.top };
  const hit = scene.hitTest(at.x, at.y);
  if (hit) handle(game.tap(state, hit), at);
});
canvas.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' && e.code !== 'Enter') return;
  e.preventDefault();
  if (e.repeat) return;
  audio.unlock();
  if (view === 'exchange') exchange.nudge();
  else handle(game.tap(state), scene.center);
});

/** A spot on an element, in canvas pixels. `across` is a share of its width, or pixels past 1. */
function pointOn(element, across) {
  const box = canvas.getBoundingClientRect();
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left - box.left + (across > 1 ? across : width * across), y: top - box.top + height / 2 };
}

function resize() {
  scene.resize(pointOn(ui.walletCells.shard, 14));
  const button = pointOn(document.getElementById('collection'), 0.5);
  scene.setBookPoint(button.x, button.y);
  exchange.resize();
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
  } else if (!unseen && !(state.reveal && view === 'exchange')) { // a reveal waits to be watched
    game.advance(state, elapsed, handle);
  }
  const dt = Math.min(elapsed, 0.05);
  if (view === 'exchange') {
    exchange.update(dt, elapsed, state);
    if (!drawer.isOpen) exchange.draw();
  } else {
    scene.update(dt, elapsed);
    if (!drawer.isOpen) scene.draw(state);
  }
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
// Safari has no idle callback.
(window.requestIdleCallback ?? ((run) => setTimeout(run, 1500)))(async () => {
  await exchange.prepare();
  resize(); // forget the slow frames this caused, or the picture quality drops
}, { timeout: 4000 });

// Open the page with ?debug to inspect or edit the game from the console.
if (new URLSearchParams(location.search).has('debug')) {
  window.scavenger = { get state() { return state; }, scene, exchange, game };
}
