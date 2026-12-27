import * as game from './game.js';
import { COATINGS, GEMS, MASTERY, UPGRADES } from './config.js';
import { createScene } from './scene.js';
import { createRefinery } from './refinery.js';
import { createAudio } from './audio.js';
import { createUi } from './ui.js';
import { createDrawer } from './drawer.js';
import { formatDuration, formatNumber } from './format.js';
import { SAVE_KEY, openSave } from './storage.js';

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

const opened = openSave({ getItem: (key) => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value) }, Date.now());
let { state } = opened;
audio.setMuted(state.muted);

let saveFailed = false;
function save() {
  try {
    if (!opened.canSave) throw new Error('The old save has no backup');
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

let view = 'gem'; // or 'refinery', which shows the machine
let replaced = false; // whether the gem broke while the machine was in view

function handle(events, at) {
  const find = events.find((event) => event.type === 'find');
  if (find) {
    state.finds[find.gem].date ??= Date.now();
    save();
    if (drawer.isOpen || view === 'refinery') {
      unseen = events;
      if (drawer.isOpen) drawer.setWaiting(find.gem);
      return;
    }
  }
  const pan = at ? (at.x / canvas.clientWidth - 0.5) * 0.8 : 0; // a tap sounds from where it landed
  for (const event of events) {
    if (view === 'gem') scene.play(event, state, at);
    else if (event.type === 'break') replaced = true;
    if (view === 'gem') audio.play(event, { gem: state.gem, pan });
    if (event.type === 'break' && event.opened !== null) {
      const { name } = UPGRADES.find(({ gem }) => gem === event.opened);
      news = `${GEMS[event.opened].name} is open. Its shards improve ${name}.`;
    }
    if (event.type === 'break' && event.mastery !== null) {
      const { mastery } = event;
      const gain = MASTERY.stronger.includes(mastery) ? `${game.gemTrait(state).name} is stronger, and it has a new look`
        : MASTERY.looks.includes(mastery) ? 'its coating is better, and it has its final look'
          : 'its coating is in the Workshop';
      news = `${GEMS[state.gem].name} mastery ${mastery}: ${gain}.`;
    }
    if (event.type === 'dry') news ??= `The ${COATINGS[event.gem].name} coating has worn off.`;
  }
  showNews();
}

const ui = createUi({
  buy(id) {
    if (game.buy(state, id)) changed({ type: 'buy' });
  },
  refine(gem, count) {
    const made = count === 'max' ? game.maxRefine(state, gem) : count;
    if (!game.refine(state, gem, made)) return;
    changed();
    refinery.refine(gem, made, { 1: 'pulse', 10: 'surge', max: 'overload' }[count]);
  },
  craft(id) {
    if (game.craft(state, id)) changed({ type: 'craft' });
  },
  coat(gem) {
    if (game.coat(state, gem)) changed({ type: 'coat' });
  },
  toggleRelic(id) {
    if (game.toggleRelic(state, id)) changed({ type: 'buy' });
  },
  goToGem(gem) {
    if (!game.goToGem(state, gem)) return;
    changed();
    showNews();
  },
  changeLevel(by) { goToLevel(state.gems[state.gem].level + by); },
  sendDrones(gem) {
    if (game.sendDrones(state, gem)) changed({ type: 'buy' });
  },
  pickGem(gem) {
    refinery.setGem(gem);
    ui.setView(view, gem);
    changed();
  },
  showTab(id) { show(id === 'refinery' ? 'refinery' : 'gem'); },
  openCollection() {
    // Keep a find that is waiting behind the machine a surprise.
    const waiting = view === 'refinery' && state.reveal ? state.gem : null;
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
    if (view === 'refinery') { refinery.setGem(0); ui.setView(view, 0); }
    changed();
  },
});

/** Mine another level of the same gem. */
function goToLevel(level) {
  if (!game.goToLevel(state, level)) return;
  if (view === 'gem') scene.renew();
  else replaced = true;
  changed();
  showNews();
}

const drawer = createDrawer({
  onHunt(gem, level) {
    if (game.goToGem(state, gem)) changed();
    goToLevel(level);
    if (view === 'refinery') ui.openTab('workshop');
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

const refinery = createRefinery(scene.renderer, canvas, {
  walletPoint: () => pointOn(ui.walletCells.ingot, 0.5),
  onSound: (event) => audio.play(event),
  onLand: (gem) => ui.landIngot(gem),
});

/** Put the gem or the refinery machine in the main area. */
function show(next) {
  if (next === view) return;
  view = next;
  ui.setView(view, state.gem);
  if (view === 'refinery') {
    refinery.setGem(state.gem);
    ui.updateSlow(state);
    refinery.enter();
    return;
  }
  refinery.leave();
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
  if (view === 'refinery') { refinery.nudge(); return; }
  const at = { x: e.clientX - box.left, y: e.clientY - box.top };
  const hit = scene.hitTest(at.x, at.y);
  if (hit) handle(game.tap(state, hit), at);
});
canvas.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' && e.code !== 'Enter') return;
  e.preventDefault();
  if (e.repeat) return;
  audio.unlock();
  if (view === 'refinery') refinery.nudge();
  else handle(game.tap(state, { blind: true }), scene.center);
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
  refinery.resize();
}
new ResizeObserver(resize).observe(canvas);

/** Pay for time away. Returns what to tell the player, or null. */
function payOffline(seconds) {
  const pay = game.collectOffline(state, seconds);
  if (!pay) return null;
  const limit = pay.capped ? ' (the limit)' : '';
  return `Your drones mined ${formatNumber(pay.shards)} ${GEMS[pay.gem].name} shards in ${formatDuration(pay.seconds)}${limit}.`;
}

let last = performance.now();
let slowTimer = 0;
let revealing = false;
function frame(now) {
  const elapsed = Math.max(0, (now - last) / 1000);
  last = now;
  if (elapsed >= 60) {
    const paid = payOffline(elapsed); // the tab was in the background, where frames stop
    if (paid) ui.toast(paid, 6);
  } else if (!unseen && !(state.reveal && view === 'refinery')) { // a reveal waits to be watched
    game.advance(state, elapsed, handle);
  }
  const dt = Math.min(elapsed, 0.05);
  if (view === 'refinery') {
    refinery.update(dt, elapsed, state);
    if (!drawer.isOpen) refinery.draw();
  } else {
    for (const point of scene.update(dt, elapsed)) game.lapse(state, point);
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
// Shown together, as there is room for one message.
const welcome = [payOffline((Date.now() - state.lastSeen) / 1000)];
if (opened.replaced && opened.canSave) welcome.push('Scavenger has changed: every gem now has its own levels and materials, so a new game has begun.');
if (!state.toldMastery && state.gems.some(({ best }) => best >= MASTERY.looks[0])) {
  welcome.push('Every gem now has its own taste, and yours have mastery from the levels you broke. See the Gems tab.');
}
state.toldMastery = true;
if (welcome.some(Boolean)) ui.toast(welcome.filter(Boolean).join(' '), 9);
save(); // last, so a warning that saves are blocked is not covered
setInterval(() => { if (!document.hidden) save(); }, 5000);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
window.addEventListener('pagehide', () => { if (!document.hidden) save(); });
requestAnimationFrame(frame);
// Safari has no idle callback.
(window.requestIdleCallback ?? ((run) => setTimeout(run, 1500)))(async () => {
  await refinery.prepare();
  resize(); // forget the slow frames this caused, or the picture quality drops
}, { timeout: 4000 });

// Open the page with ?debug to inspect or edit the game from the console.
if (new URLSearchParams(location.search).has('debug')) {
  window.scavenger = { get state() { return state; }, scene, refinery, game };
}
