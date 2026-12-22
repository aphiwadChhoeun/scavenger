// The HTML around the canvas. Rows are built once and then only updated, so
// buttons never vanish under the player's finger.
import { CURRENCIES, RECIPES, UPGRADES } from './config.js';
import { derive, gemInfo, maxConvert, stageHp, stageYield, upgradeCost } from './game.js';
import { formatNumber } from './format.js';

const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const tint = (node, currency) => { node.style.setProperty('--c', CURRENCIES[currency].color); return node; };

export function createUi(actions) {
  const walletCells = {};
  for (const [id, { name }] of Object.entries(CURRENCIES)) {
    walletCells[id] = el('dd');
    $('wallet').append(tint(el('div', {}, el('dt', { textContent: name }), walletCells[id]), id));
  }

  const upgradeRows = [];
  for (const [currency, { name }] of Object.entries(CURRENCIES)) {
    $('workshop').append(tint(el('h2', { className: 'group', textContent: `Costs ${name.toLowerCase()}` }), currency));
    for (const upgrade of UPGRADES.filter((u) => u.currency === currency)) {
      const level = el('span');
      const button = el('button', { className: 'buy', type: 'button', onclick: () => actions.buy(upgrade.id) });
      $('workshop').append(tint(el('div', { className: 'row' },
        el('div', {}, el('h3', {}, upgrade.name, level), el('p', { textContent: upgrade.text })), button), currency));
      upgradeRows.push({ upgrade, level, button });
    }
  }

  const recipeRows = RECIPES.map((recipe) => {
    const from = CURRENCIES[recipe.from].name.toLowerCase();
    const to = CURRENCIES[recipe.to].name;
    const make = (count) => {
      const button = el('button', { className: 'buy', type: 'button', onclick: () => actions.convert(recipe.id, count) });
      return { count, button };
    };
    const buttons = [make(1), make(10), make('max')];
    $('exchange').append(tint(el('div', { className: 'row convert' },
      el('h3', { textContent: to }),
      el('p', { textContent: `${recipe.cost} ${from} make 1.` }),
      el('div', { className: 'actions' }, ...buttons.map((b) => b.button))), recipe.to));
    return { recipe, buttons };
  });

  const tabs = [...document.querySelectorAll('[role=tab]')];
  function selectTab(tab) {
    for (const t of tabs) {
      const active = t === tab;
      t.setAttribute('aria-selected', String(active));
      t.tabIndex = active ? 0 : -1;
      $(t.getAttribute('aria-controls')).hidden = !active;
    }
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', (e) => {
      const move = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!move) return;
      const next = tabs[(i + move + tabs.length) % tabs.length];
      selectTab(next);
      next.focus();
    });
  });

  $('prev').onclick = () => actions.goToStage(-1, true);
  $('next').onclick = () => actions.goToStage(1, true);
  $('mute').onclick = actions.toggleMute;
  $('reset').onclick = actions.reset;

  let listed = 0;
  function updateStageList(state) {
    for (; listed < state.unlocked; listed++) {
      const stage = listed + 1;
      const gem = gemInfo(stage);
      const button = el('button', { type: 'button', onclick: () => actions.goToStage(stage) },
        `${stage}. ${gem.name}`,
        el('small', { textContent: `${formatNumber(stageHp(stage))} health, x${stageYield(stage).toFixed(1)} shards` }));
      button.style.setProperty('--hue', gem.hue);
      $('stage-list').prepend(button);
    }
    [...$('stage-list').children].forEach((button, i) => {
      button.setAttribute('aria-current', String(state.unlocked - i === state.stage));
    });
  }

  /** Cheap enough to run every frame. */
  function updateFast(state) {
    const max = stageHp(state.stage);
    const share = state.hp / max;
    $('health-fill').style.transform = `scaleX(${share})`;
    setText($('health-text'), `${formatNumber(Math.ceil(state.hp))} / ${formatNumber(max)}`);
    for (const id in walletCells) setText(walletCells[id], formatNumber(state.wallet[id]));

    $('combo').hidden = state.combo === 0;
    if (state.combo > 0) {
      const stats = derive(state);
      setText($('combo-count'), `${state.combo}x`);
      setText($('combo-bonus'), `+${Math.round((stats.comboBonus - 1) * 100)}% damage`);
      $('combo-timer').style.transform = `scaleX(${Math.max(0, state.comboTimer / stats.comboWindow)})`;
    }
  }

  function updateSlow(state) {
    const gem = gemInfo(state.stage);
    setText($('stage-number'), `Stage ${state.stage}`);
    setText($('gem-name'), gem.name);
    $('health').style.setProperty('--hue', gem.hue);
    $('health').setAttribute('aria-valuenow', String(Math.round((state.hp / stageHp(state.stage)) * 100)));
    $('prev').disabled = state.stage === 1;
    $('next').disabled = state.stage >= state.unlocked;
    $('next').classList.toggle('ready', state.stage < state.unlocked);
    $('hint').hidden = state.broken > 0 || state.combo > 0;
    setText($('mute'), state.muted ? 'Sound off' : 'Sound on');
    $('mute').setAttribute('aria-pressed', String(state.muted));

    for (const { upgrade, level, button } of upgradeRows) {
      const owned = state.upgrades[upgrade.id];
      const maxed = owned >= upgrade.max;
      const cost = upgradeCost(upgrade, owned);
      setText(level, `Level ${owned}`);
      setText(button, maxed ? 'Max' : formatNumber(cost));
      button.disabled = maxed || state.wallet[upgrade.currency] < cost;
      button.setAttribute('aria-label', maxed ? `${upgrade.name} is at maximum` : `Buy ${upgrade.name} for ${formatNumber(cost)} ${CURRENCIES[upgrade.currency].name}`);
    }
    for (const { recipe, buttons } of recipeRows) {
      const most = maxConvert(state, recipe);
      for (const { count, button } of buttons) {
        setText(button, count === 'max' ? `Max (${formatNumber(most)})` : `Make ${count}`);
        button.disabled = most < (count === 'max' ? 1 : count);
      }
    }
    updateStageList(state);
  }

  let toastTimer;
  function toast(text, seconds = 3) {
    $('toast').textContent = text;
    $('toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('show'), seconds * 1000);
  }

  function clearStages() {
    $('stage-list').replaceChildren();
    listed = 0;
  }

  return { updateFast, updateSlow, toast, clearStages, shardCell: walletCells.shard };
}
