// The HTML around the canvas. Rows are built once and then only updated, so
// buttons never vanish under the player's finger.
import { CURRENCIES, GEMS, RECIPES, RELICS, RELIC_SLOTS, UPGRADES } from './config.js';
import { canCraft, derive, gemIndex, gemInfo, gemTrait, maxConvert, maxHp, stageHp, stageYield, upgradeCost } from './game.js';
import { formatNumber } from './format.js';

const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const tint = (node, currency) => { node.style.setProperty('--c', CURRENCIES[currency].color); return node; };

const ICONS = {
  twin: '<path d="M8 3l4 8-4 10-4-10z"/><path d="M16 2l4 9-4 9-4-9z" opacity=".65"/>',
  storm: '<path d="M14 1L4 13.5h6L8.5 23 20 9.5h-6.5z"/>',
  hive: '<path d="M12 1.5l4 2.3v4.6l-4 2.3-4-2.3V3.8z"/><path d="M6.8 11l4 2.3v4.6l-4 2.3-4-2.3v-4.6zM17.2 11l4 2.3v4.6l-4 2.3-4-2.3v-4.6z" opacity=".65"/>',
  glass: '<g transform="rotate(35 12 12)"><path d="M4 3h13l3 3.5-3 3.5H4z"/><path d="M10 11h4v12h-4z" opacity=".65"/></g>',
  echo: '<circle cx="12" cy="12" r="3.5"/><path fill="none" stroke="currentColor" stroke-width="2" d="M12 5a7 7 0 1 1-7 7M12 1.5A10.5 10.5 0 1 0 22.5 12" opacity=".75"/>',
};

function relicIcon(relic) {
  const icon = el('span', { className: 'relic-icon', innerHTML: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONS[relic.id]}</svg>` });
  icon.style.setProperty('--relic', relic.hue);
  return icon;
}

export function createUi(actions) {
  const calmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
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

  const relicRows = RELICS.map((relic) => {
    const costs = relic.gems.map((gem) => {
      const amount = el('b');
      const node = el('li', { className: 'essence' }, `${GEMS[gem].name} `, el('small', { textContent: `stage ${gem + 1}` }), amount);
      node.style.setProperty('--hue', GEMS[gem].hue);
      return { gem, node, amount };
    });
    const mined = Object.entries(relic.price).map(([currency, cost]) => {
      const amount = el('b');
      return { currency, cost, amount, node: tint(el('li', {}, CURRENCIES[currency].name, amount), currency) };
    });
    const price = el('ul', { className: 'price' }, ...costs.map((c) => c.node), ...mined.map((m) => m.node));
    const button = el('button', { className: 'buy', type: 'button',
      onclick: () => (button.dataset.owned ? actions.toggleRelic(relic.id) : actions.craft(relic.id)) });
    const row = tint(el('div', { className: 'row relic' },
      relicIcon(relic), el('div', {}, el('h3', {}, relic.name, el('span', { className: 'tag', textContent: 'Equipped' })), el('p', { textContent: relic.text })), button, price), 'prism');
    row.style.setProperty('--relic', relic.hue);
    $('relic-list').append(row);
    return { relic, row, costs, mined, price, button };
  });

  const tally = GEMS.map((gem, i) => {
    const count = el('b');
    const cell = el('li', { title: gem.name }, count, el('small', { textContent: `Stage ${i + 1}` }));
    cell.style.setProperty('--hue', gem.hue);
    $('essence-tally').append(cell);
    return { cell, count };
  });

  /** The current gem's essence, beside the stage number. It hops when one is found. */
  let shownEssence = {};
  function updateEssence(state) {
    const gem = gemIndex(state.stage);
    const held = state.essence[gem];
    if (shownEssence.gem === gem && held > shownEssence.held && !calmQuery.matches) {
      $('gem-essence').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.6)', offset: 0.3 }, { transform: 'scale(1)' }], { duration: 600, easing: 'ease-out' });
    }
    shownEssence = { gem, held };
    const relic = RELICS.find((r) => r.gems.includes(gem));
    const needed = !state.relics[relic.id]; // once the relic is made there is no target
    setText($('gem-essence'), needed ? `${held} / ${relic.essence}` : String(held));
    $('gem-essence').classList.toggle('met', needed && held >= relic.essence);
    $('gem-essence').style.setProperty('--hue', GEMS[gem].hue);
    const label = `${GEMS[gem].name} essence: ${held}${needed ? ` of ${relic.essence} for ${relic.name}` : ''}`;
    if ($('gem-essence').title !== label) {
      $('gem-essence').title = label;
      $('gem-essence').setAttribute('aria-label', label);
    }
    tally.forEach(({ cell, count }, i) => {
      setText(count, formatNumber(state.essence[i]));
      cell.classList.toggle('none', state.essence[i] === 0);
    });
  }

  const sockets = Array.from({ length: RELIC_SLOTS }, () => el('span', { className: 'socket' }));
  $('relic-sockets').append(...sockets);

  function updateRelics(state) {
    const used = state.equipped.length;
    sockets.forEach((socket, i) => {
      const id = state.equipped[i] ?? '';
      if ((socket.dataset.relic ?? '') === id) return; // rebuild only on a change, so the animation plays once
      socket.dataset.relic = id;
      socket.replaceChildren(...(id ? [relicIcon(RELICS.find((relic) => relic.id === id))] : []));
    });
    setText($('relic-slots'), `${used} of ${RELIC_SLOTS} slots in use`);
    for (const { relic, row, costs, mined, price, button } of relicRows) {
      const owned = state.relics[relic.id];
      const equipped = state.equipped.includes(relic.id);
      row.classList.toggle('equipped', equipped);
      price.hidden = owned;
      button.dataset.owned = owned ? '1' : '';
      const full = owned && !equipped && used >= RELIC_SLOTS;
      const text = !owned ? 'Craft' : equipped ? 'Take off' : full ? 'Slots full' : 'Equip';
      setText(button, text);
      button.disabled = owned ? full : !canCraft(state, relic);
      button.setAttribute('aria-label', `${text}: ${relic.name}`);
      if (owned) continue;
      for (const { gem, node, amount } of costs) {
        setText(amount, `${state.essence[gem]} / ${relic.essence}`);
        node.classList.toggle('met', state.essence[gem] >= relic.essence);
      }
      for (const { currency, cost, node, amount } of mined) {
        setText(amount, `${formatNumber(state.wallet[currency])} / ${formatNumber(cost)}`);
        node.classList.toggle('met', state.wallet[currency] >= cost);
      }
    }
    $('tab-relics').classList.toggle('ready', RELICS.some((relic) => canCraft(state, relic)));
  }

  const tabs = [...document.querySelectorAll('[role=tab]')];
  function selectTab(tab) {
    for (const t of tabs) {
      const active = t === tab;
      t.setAttribute('aria-selected', String(active));
      t.tabIndex = active ? 0 : -1;
      $(t.getAttribute('aria-controls')).hidden = !active;
    }
    actions.showTab(tab.getAttribute('aria-controls'));
  }

  const GEM_LABEL = $('scene').getAttribute('aria-label');
  /** Swap what surrounds the canvas: the gem's bars, or nothing for the machine. */
  function setView(view) {
    const machine = view === 'exchange';
    document.querySelector('.mine').classList.toggle('machine', machine);
    $('scene').setAttribute('aria-label', machine ? 'Converter machine. Use the Exchange buttons to convert.' : GEM_LABEL);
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
  $('collection').onclick = actions.openCollection;
  $('reset').onclick = actions.reset;

  let listed = 0;
  const stageEssence = [];
  function updateStageList(state) {
    for (; listed < state.unlocked; listed++) {
      const stage = listed + 1;
      const gem = gemInfo(stage);
      const trait = gemTrait(stage);
      const essence = el('span');
      const button = el('button', { type: 'button', onclick: () => actions.goToStage(stage) },
        el('span', {}, `${stage}. ${gem.name}`, el('em', {}, essence, ...(trait ? [el('span', { className: 'trait', textContent: trait.name, title: trait.text })] : []))),
        el('small', { textContent: `${formatNumber(stageHp(stage))} health, x${stageYield(stage).toFixed(1)} shards` }));
      button.style.setProperty('--hue', gem.hue);
      $('stage-list').prepend(button);
      stageEssence.push({ gem: gemIndex(stage), node: essence });
    }
    for (const { gem, node } of stageEssence) setText(node, `${state.essence[gem]} essence`);
    [...$('stage-list').children].forEach((button, i) => {
      button.setAttribute('aria-current', String(state.unlocked - i === state.stage));
    });
  }

  /** The gem's trait and, on a Volatile gem, how long is left to earn its bonus. */
  function updateTrait(state) {
    const trait = gemTrait(state.stage);
    $('gem-trait').hidden = $('trait-text').hidden = !trait;
    $('fuse').hidden = !trait?.seconds;
    if (!trait) return;
    setText($('gem-trait'), trait.name);
    let text = trait.text;
    if (trait.seconds) {
      const left = state.fuse ?? trait.seconds;
      $('fuse-fill').style.transform = `scaleX(${left / trait.seconds})`;
      if (state.respawn <= 0 && state.fuse !== null) {
        text = left > 0 ? text.replace(`${trait.seconds} s`, `${Math.ceil(left)} s`) : 'Too slow for the bonus. The next gem gets a new timer.';
      }
    }
    setText($('trait-text'), text);
  }

  /** Cheap enough to run every frame. */
  function updateFast(state) {
    const max = maxHp(state);
    const share = state.hp / max;
    $('health-fill').style.transform = `scaleX(${share})`;
    setText($('health-text'), `${formatNumber(Math.ceil(state.hp))} / ${formatNumber(max)}`);
    for (const id in walletCells) setText(walletCells[id], formatNumber(state.wallet[id]));
    updateTrait(state);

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
    $('gem-trait').parentNode.style.setProperty('--hue', gem.hue);
    $('fuse').style.setProperty('--hue', gem.hue);
    $('health').style.setProperty('--hue', gem.hue);
    $('health').setAttribute('aria-valuenow', String(Math.round((state.hp / maxHp(state)) * 100)));
    $('prev').disabled = state.stage === 1;
    $('next').disabled = state.stage >= state.unlocked;
    $('next').classList.toggle('ready', state.stage < state.unlocked);
    $('hint').hidden = state.broken > 0 || state.combo > 0;
    // A find being revealed is not in the drawer yet.
    const finds = state.finds.filter(Boolean);
    setText($('collection'), `Collection ${finds.length - (state.reveal ? 1 : 0)}/${GEMS.length}`);
    $('collection').classList.toggle('ready', !state.reveal && finds.some((find) => !find.seen));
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
    $('surfaced-below').hidden = !state.reveal;
    updateEssence(state);
    updateRelics(state);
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
    stageEssence.length = 0;
    listed = 0;
  }

  /** The Collection button lights up as a find reaches it. */
  function landFind() {
    if (calmQuery.matches) return;
    $('collection').animate([{ transform: 'scale(1.35)', background: '#ece7d8', color: '#121a1a' }, { transform: 'scale(1)' }], { duration: 700, easing: 'ease-out' });
  }

  /** A currency's total jumps as a new crystal reaches it. */
  function landCurrency(id) {
    if (calmQuery.matches) return;
    walletCells[id].animate([{ transform: 'scale(1.2)', filter: 'brightness(1.6)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
  }

  return {
    landCurrency, setView, walletCells,
    openTab(id) { selectTab($(`tab-${id}`)); },
    landFind, updateFast, updateSlow, toast, clearStages,
  };
}
