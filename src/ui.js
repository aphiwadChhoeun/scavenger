// The HTML around the canvas. Rows are built once and then only updated, so
// buttons never vanish under the player's finger. Rows for gems that are not
// open yet stay hidden.
import { COAT, COATINGS, CRYSTAL_COST, GEMS, MASTERY, RELICS, RELIC_SLOTS, UPGRADES } from './config.js';
import { canCoat, canCraft, coatFits, coatOpen, coatPrice, derive, dronesAt, gemTrait, maxConvert, maxHp, relicOpen, rules, topLevel, upgradeCost } from './game.js';
import { coatStrengthAt, coatingOf, nextUnlock } from './tastes.js';
import { formatNumber } from './format.js';

const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
/** Give an element a gem's colour. */
function tint(node, gem) {
  const { hue } = GEMS[gem];
  node.style.setProperty('--hue', hue);
  node.style.setProperty('--c', `hsl(${hue} 65% 68%)`);
  return node;
}
const NEEDS_DRONES = ['hive', 'echo'];
const ASK_SECONDS = 4, DOUBLE_CLICK = 0.4; // how long replacing a coating waits for its second press, and the soonest that counts

const timeLeft = (seconds) => (seconds > 60 ? `${Math.ceil(seconds / 60)} min` : `${Math.ceil(seconds)} s`);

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
  const walletCells = { shard: el('dd'), crystal: el('dd') };
  $('wallet').append(el('div', {}, el('dt', { textContent: 'Shards' }), walletCells.shard),
    el('div', {}, el('dt', { textContent: 'Crystals' }), walletCells.crystal));
  let picked = null; // the gem at the machine, while it is in view
  let walletGem = null;

  const upgradeRows = GEMS.map((gem, i) => {
    const upgrade = UPGRADES.find((u) => u.gem === i);
    const level = el('span'), held = el('b'), go = el('button', { className: 'go', type: 'button', textContent: 'Go', onclick: () => actions.goToGem(i) });
    go.setAttribute('aria-label', `Go to ${gem.name}`);
    const button = el('button', { className: 'buy', type: 'button', onclick: () => actions.buy(upgrade.id) });
    const cost = el('p', { className: 'held' }, held, go);
    const row = tint(el('div', { className: 'row' }, el('div', {}, el('h3', {}, upgrade.name, level), el('p', { textContent: upgrade.text }), cost), button), i);
    $('upgrades').append(row);
    return { gem: i, upgrade, row, level, held, go, button };
  });

  let asking = null; // the coating the player may put in place of another, and since when
  const coatRows = COATINGS.map((coating, i) => {
    const left = el('span'), rule = el('p'), held = el('p', { className: 'held' }), advice = el('p', { hidden: true });
    const button = el('button', { className: 'buy', type: 'button', onclick: () => pressCoat(i) });
    // A held Enter would answer the question below by itself, then keep buying.
    button.addEventListener('keydown', (e) => { if (e.repeat) e.preventDefault(); });
    const row = tint(el('div', { className: 'row coating' }, el('div', {}, el('h3', {}, coating.name, left), rule, held, advice), button), i);
    $('coatings').append(row);
    return { gem: i, row, left, rule, held, advice, button };
  });
  let latest = null; // the state last shown, for presses

  /** Buy a coat, but ask first if that throws another one away. */
  function pressCoat(gem) {
    const { coat } = latest;
    const now = performance.now() / 1000;
    if (coat && coat.gem !== gem) {
      const waited = asking?.gem === gem ? now - asking.since : Infinity;
      if (waited < DOUBLE_CLICK) return;
      if (waited > ASK_SECONDS) {
        asking = { gem, since: now };
        updateCoatings(latest);
        return;
      }
    }
    asking = null;
    actions.coat(gem);
  }

  function updateCoatings(state) {
    latest = state;
    const { coat } = state;
    if (asking && (!coat || performance.now() / 1000 - asking.since > ASK_SECONDS)) asking = null;
    $('coatings').hidden = !coatRows.some(({ gem }) => coatOpen(state, gem));
    if ($('coatings').hidden) return;
    setText($('coat-note'), `Gives your mining another gem's taste. A coat lasts ${COAT.seconds / 60} minutes and wears only while you mine.`);
    for (const { gem, row, left, rule, held, advice, button } of coatRows) {
      row.hidden = !coatOpen(state, gem);
      if (row.hidden) continue;
      const active = coat?.gem === gem;
      const { crystal, shard, best } = state.gems[gem], price = coatPrice(state, gem);
      const { text, drone } = coatingOf(gem, coatStrengthAt(best));
      row.classList.toggle('active', active);
      setText(left, active ? `${timeLeft(coat.seconds)} left` : '');
      setText(rule, text);
      setText(held, `${formatNumber(crystal)} / ${formatNumber(price)} ${GEMS[gem].name} crystals`);
      held.classList.toggle('met', crystal >= price);
      const full = !coatFits(state, gem);
      const label = full ? 'Full' : active ? `Add ${COAT.seconds / 60} min` : asking?.gem === gem ? `Replace ${COATINGS[coat.gem].name}?` : 'Coat';
      setText(button, label);
      button.disabled = !canCoat(state, gem);
      button.setAttribute('aria-label', `${label}: ${COATINGS[gem].name} coating, ${formatNumber(price)} ${GEMS[gem].name} crystals`);
      const tips = [];
      if (!full && crystal < price && crystal + Math.floor(shard / CRYSTAL_COST) >= price) tips.push('Make crystals on the Exchange tab.');
      if (active && drone && !dronesAt(state, state.gem)) tips.push('Needs the drones with you.');
      advice.hidden = !tips.length;
      setText(advice, tips.join(' '));
    }
  }

  const picks = GEMS.map((gem, i) => {
    const button = tint(el('button', { type: 'button', title: gem.name, onclick: () => actions.pickGem(i) }), i);
    button.setAttribute('aria-label', gem.name);
    return button;
  });
  const press = { name: el('h3'), text: el('p') };
  press.buttons = [1, 10, 'max'].map((count) => ({
    count, button: el('button', { className: 'buy', type: 'button', onclick: () => actions.convert(picked, count) }),
  }));
  press.row = el('div', { className: 'row convert' }, press.name, press.text,
    el('div', { className: 'actions' }, ...press.buttons.map((b) => b.button)));
  $('exchange').append(el('div', { className: 'picker' }, ...picks), press.row);

  const relicRows = RELICS.map((relic) => {
    const costs = relic.gems.map((gem, i) => {
      const amount = el('b');
      return { gem, cost: relic.price[i], amount, node: tint(el('li', {}, `${GEMS[gem].name} crystals`, amount), gem) };
    });
    const price = el('ul', { className: 'price' }, ...costs.map((c) => c.node));
    const asleep = el('p', { textContent: 'Needs the drones with you.', hidden: true });
    const button = el('button', { className: 'buy', type: 'button',
      onclick: () => (button.dataset.owned ? actions.toggleRelic(relic.id) : actions.craft(relic.id)) });
    const row = el('div', { className: 'row relic' },
      relicIcon(relic), el('div', {}, el('h3', {}, relic.name, el('span', { className: 'tag', textContent: 'Equipped' })), el('p', { textContent: relic.text }), asleep), button, price);
    row.style.setProperty('--c', '#f27fa5');
    row.style.setProperty('--relic', relic.hue);
    $('relic-list').append(row);
    return { relic, row, costs, price, asleep, button };
  });

  const sockets = Array.from({ length: RELIC_SLOTS }, () => el('span', { className: 'socket' }));
  $('relic-sockets').append(...sockets);

  function updateRelics(state) {
    const used = state.equipped.length;
    const any = RELICS.some((relic) => relicOpen(state, relic));
    $('relic-slots').hidden = $('relic-sockets').hidden = !any;
    setText($('relic-note'), any ? 'Relics are made from the crystals of two gems. Swapping them is free.' : 'No relics yet. Open more gems to find some.');
    sockets.forEach((socket, i) => {
      const id = state.equipped[i] ?? '';
      if ((socket.dataset.relic ?? '') === id) return; // rebuild only on a change, so the animation plays once
      socket.dataset.relic = id;
      socket.replaceChildren(...(id ? [relicIcon(RELICS.find((relic) => relic.id === id))] : []));
    });
    setText($('relic-slots'), `${used} of ${RELIC_SLOTS} slots in use`);
    for (const { relic, row, costs, price, asleep, button } of relicRows) {
      const owned = state.relics[relic.id];
      row.hidden = !owned && !relicOpen(state, relic);
      const equipped = state.equipped.includes(relic.id);
      row.classList.toggle('equipped', equipped);
      price.hidden = owned;
      asleep.hidden = !equipped || !NEEDS_DRONES.includes(relic.id) || dronesAt(state, state.gem);
      button.dataset.owned = owned ? '1' : '';
      const full = owned && !equipped && used >= RELIC_SLOTS;
      const text = !owned ? 'Craft' : equipped ? 'Take off' : full ? 'Slots full' : 'Equip';
      setText(button, text);
      button.disabled = owned ? full : !canCraft(state, relic);
      button.setAttribute('aria-label', `${text}: ${relic.name}`);
      if (owned) continue;
      for (const { gem, cost, node, amount } of costs) {
        const held = state.gems[gem].crystal;
        setText(amount, `${formatNumber(held)} / ${formatNumber(cost)}`);
        node.classList.toggle('met', held >= cost);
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
  /** Swap what surrounds the canvas: the gem's bars, or nothing for the machine, which presses `gem`. */
  function setView(view, gem) {
    const machine = view === 'exchange';
    picked = machine ? gem : null;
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

  $('prev').onclick = () => actions.changeLevel(-1);
  $('next').onclick = () => actions.changeLevel(1);
  $('recall').onclick = () => actions.sendDrones(null);
  $('mute').onclick = actions.toggleMute;
  $('collection').onclick = actions.openCollection;
  $('reset').onclick = actions.reset;

  const gemRows = GEMS.map((gem, i) => {
    const upgrade = UPGRADES.find((u) => u.gem === i);
    const level = el('span'), held = el('p', { className: 'held' }), here = el('span', { textContent: 'You are here' });
    const visit = el('button', { className: 'go visit', type: 'button', textContent: 'Go', onclick: () => actions.goToGem(i) });
    const send = el('button', { className: 'go', type: 'button', onclick: () => actions.sendDrones(send.dataset.recall ? null : i) });
    visit.setAttribute('aria-label', `Go to ${gem.name}`);
    const taste = el('span', { className: 'trait' }), rules = el('p');
    const steps = MASTERY.steps.map((step) => el('span', { textContent: step }));
    const track = el('div', { className: 'mastery' }, ...steps), next = el('p', { className: 'next' });
    track.setAttribute('role', 'img');
    const row = tint(el('div', { className: 'row gem-row' }, el('div', {}, el('h3', {}, gem.name, level, taste),
      rules, track, next, el('p', { textContent: `Pays for ${upgrade.name}` }), held, el('div', { className: 'actions' }, here, visit, send))), i);
    $('gem-list').append(row);
    return { gem: i, row, level, taste, rules, steps, track, next, held, here, visit, send };
  });

  /** A gem's taste, and how far its mastery has got. */
  function updateMastery(state, { gem, taste, rules, steps, track, next }) {
    const { name, text } = gemTrait(state, gem);
    const { best } = state.gems[gem];
    const reached = MASTERY.steps.filter((step) => best >= step).length, goal = nextUnlock(best);
    setText(taste, name);
    setText(rules, text);
    steps.forEach((step, i) => step.classList.toggle('met', i < reached));
    track.setAttribute('aria-label', `Mastery: ${reached} of ${steps.length} steps reached`);
    setText(next, goal === null ? 'Mastered'
      : MASTERY.stronger.includes(goal) ? `Next: break level ${goal} for a stronger ${name} and a new look`
        : MASTERY.looks.includes(goal) ? `Next: break level ${goal} for a better coating and the final look`
          : `Next: break level ${goal} for the ${COATINGS[gem].name} coating`);
  }

  function updateGems(state) {
    let anyFresh = false;
    for (const parts of gemRows) {
      const { gem, row, level, held, here, visit, send } = parts;
      row.hidden = gem >= state.open;
      if (row.hidden) continue;
      updateMastery(state, parts);
      const current = gem === state.gem, away = state.drones === gem;
      const { shard, crystal, best, level: now } = state.gems[gem];
      const fresh = !current && gem > 0 && best === 0 && !state.upgrades[UPGRADES.find((u) => u.gem === gem).id];
      anyFresh ||= fresh;
      row.classList.toggle('fresh', fresh);
      row.setAttribute('aria-current', String(current));
      setText(level, `Level ${now}`);
      setText(held, `${formatNumber(shard)} shards, ${formatNumber(crystal)} crystals`);
      here.hidden = !current;
      visit.hidden = current;
      // Drones already follow the player, so there is nothing to send to this gem.
      send.hidden = !state.upgrades.drone || (current && !away);
      send.dataset.recall = away ? '1' : '';
      setText(send, away ? 'Drones here: recall' : 'Send drones');
      send.setAttribute('aria-label', away ? `Recall drones from ${GEMS[gem].name}` : `Send drones to ${GEMS[gem].name}`);
    }
    $('tab-gems').classList.toggle('ready', anyFresh);
  }

  /** The gem's trait and the coating on it and, if either is timed, how long is left to earn its bonus. */
  function updateTrait(state) {
    const trait = gemTrait(state), { seconds } = rules(state);
    const left = state.fuse ?? seconds;
    $('fuse').hidden = !seconds;
    if (seconds) $('fuse-fill').style.transform = `scaleX(${left / seconds})`;
    let { text } = trait;
    if (trait.seconds && state.respawn <= 0 && state.fuse !== null) {
      text = left > 0 ? text.replace(`${seconds} s`, `${Math.ceil(left)} s`) : 'Too slow for the bonus. The next gem gets a new timer.';
    }
    setText($('gem-trait'), trait.name);
    setText($('trait-text'), text);
    $('coat-text').hidden = !state.coat;
    if (!state.coat) return;
    const { gem } = state.coat;
    const coating = coatingOf(gem, coatStrengthAt(state.gems[gem].best));
    if ($('coat-text').dataset.gem !== String(gem)) tint($('coat-text'), $('coat-text').dataset.gem = gem);
    let note = gem === state.gem ? ', resting on its own gem' : '';
    if (!note && coating.seconds && state.fuse !== null && state.respawn <= 0) note = left > 0 ? `. Break it in ${Math.ceil(left)} s` : '. Too slow for the bonus';
    setText($('coat-text'), `${coating.name} coating: ${timeLeft(state.coat.seconds)} left${note}`);
  }

  /** Cheap enough to run every frame. */
  function updateFast(state) {
    const max = maxHp(state);
    const share = state.hp / max;
    $('health-fill').style.transform = `scaleX(${share})`;
    setText($('health-text'), `${formatNumber(Math.ceil(state.hp))} / ${formatNumber(max)}`);
    const gem = picked ?? state.gem;
    if (gem !== walletGem) tint($('wallet'), walletGem = gem);
    for (const id in walletCells) setText(walletCells[id], formatNumber(state.gems[gem][id]));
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
    const gem = GEMS[state.gem];
    const { level: mining } = state.gems[state.gem];
    setText($('level'), `Level ${mining}`);
    setText($('gem-name'), gem.name);
    $('gem-trait').parentNode.style.setProperty('--hue', gem.hue);
    $('fuse').style.setProperty('--hue', gem.hue);
    $('health').style.setProperty('--hue', gem.hue);
    $('health').setAttribute('aria-valuenow', String(Math.round((state.hp / maxHp(state)) * 100)));
    $('prev').disabled = mining === 1;
    $('next').disabled = mining >= topLevel(state, state.gem);
    $('next').classList.toggle('ready', mining < topLevel(state, state.gem));
    $('away').hidden = dronesAt(state, state.gem);
    if (state.drones !== null) setText($('away-text'), `Drones: at ${GEMS[state.drones].name}`);
    $('hint').hidden = state.broken > 0 || state.combo > 0;
    // A find being revealed is not in the drawer yet.
    const finds = state.finds.filter(Boolean);
    setText($('collection'), `Collection ${finds.length - (state.reveal ? 1 : 0)}/${GEMS.length}`);
    $('collection').classList.toggle('ready', !state.reveal && finds.some((find) => !find.seen));
    setText($('mute'), state.muted ? 'Sound off' : 'Sound on');
    $('mute').setAttribute('aria-pressed', String(state.muted));

    for (const { gem: at, upgrade, row, level, held, go, button } of upgradeRows) {
      row.hidden = at >= state.open;
      if (row.hidden) continue;
      setText(level, `Level ${state.upgrades[upgrade.id]}`);
      const { currency, amount } = upgradeCost(upgrade, state.upgrades[upgrade.id]);
      const have = state.gems[at][currency];
      const met = have >= amount;
      const unit = currency === 'crystal' ? 'crystals' : 'shards';
      row.classList.toggle('ready', met);
      button.disabled = !met;
      setText(button, formatNumber(amount));
      button.setAttribute('aria-label', `Buy ${upgrade.name} for ${formatNumber(amount)} ${GEMS[at].name} ${unit}`);
      const advice = currency === 'crystal' && !met ? '. Big jump: make crystals on the Exchange tab' : currency === 'crystal' ? '. Big jump' : '';
      setText(held, `${formatNumber(have)} / ${formatNumber(amount)} ${GEMS[at].name} ${unit}${advice}`);
      held.classList.toggle('met', met);
      go.hidden = at === state.gem;
    }
    if (picked !== null) {
      const { shard, crystal } = state.gems[picked];
      const most = maxConvert(state, picked);
      tint(press.row, picked);
      setText(press.name, `${GEMS[picked].name} crystals`);
      setText(press.text, `${CRYSTAL_COST} shards make 1. You have ${formatNumber(shard)} shards and ${formatNumber(crystal)} crystals.`);
      for (const { count, button } of press.buttons) {
        setText(button, count === 'max' ? `Max (${formatNumber(most)})` : `Make ${count}`);
        button.disabled = most < (count === 'max' ? 1 : count);
      }
      picks.forEach((button, i) => {
        button.hidden = i >= state.open;
        button.setAttribute('aria-pressed', String(i === picked));
      });
    }
    $('surfaced-below').hidden = !state.reveal;
    updateCoatings(state);
    updateRelics(state);
    updateGems(state);
  }

  let toastTimer;
  function toast(text, seconds = 3) {
    $('toast').textContent = text;
    $('toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('show'), seconds * 1000);
  }

  /** The Collection button lights up as a find reaches it. */
  function landFind() {
    if (calmQuery.matches) return;
    $('collection').animate([{ transform: 'scale(1.35)', background: '#ece7d8', color: '#121a1a' }, { transform: 'scale(1)' }], { duration: 700, easing: 'ease-out' });
  }

  /** The crystal total jumps as a new one reaches it, if that gem is still shown. */
  function landCrystal(gem) {
    if (calmQuery.matches || gem !== walletGem) return;
    walletCells.crystal.animate([{ transform: 'scale(1.2)', filter: 'brightness(1.6)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
  }

  return {
    landCrystal, setView, walletCells,
    openTab(id) { selectTab($(`tab-${id}`)); },
    landFind, updateFast, updateSlow, toast,
  };
}
