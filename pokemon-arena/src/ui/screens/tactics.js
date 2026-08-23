import { h, toast, bar, sheet, closeSheet } from '../dom.js';
import { action } from '../actions.js';
import { app, refresh, persist } from '../app.js';
import { playerArena, startingSix, nextMatch, pokemonByUid } from '../../game/state.js';
import { displayName, currentAbility, effectiveCondition, availabilityLabel, ROLES } from '../../core/pokemon.js';
import { species, sprite, move as getMove } from '../../core/dex.js';
import { TYPE_FR, TYPE_COLOR, TYPES, effectiveness, defensiveProfile } from '../../core/types.js';
import { MENTALITY_FR, MENTALITIES } from '../../battle/ai.js';
import { abilityClass } from '../format.js';

export function header(s) {
  const f = nextMatch(s);
  return { title: 'Tactique', sub: f ? `Prochain : ${f.opponent.name}` : 'Aucun match programmé' };
}

export function view(s) {
  const arena = playerArena(s);
  const t = arena.tactics;
  const six = startingSix(s);
  const order = orderedRoster(s);
  const fixture = nextMatch(s);

  return `
    <label class="field-label">Mentalité de l'arène</label>
    <div class="seg">
      ${MENTALITIES.map((m) => `<button class="${t.mentality === m ? 'on' : ''}" data-act="tac:mentality:${m}">${MENTALITY_FR[m]}</button>`).join('')}
    </div>
    <p class="tiny dim" style="margin-top:6px">${h(mentalityBlurb(t.mentality))}</p>

    <label class="field-label">Politique de changement</label>
    <div class="seg">
      ${[['jamais', 'Jamais'], ['prudent', 'Rare'], ['auto', 'Auto'], ['reactif', 'Réactif']].map(([k, l]) =>
        `<button class="${(t.switchPolicy || 'auto') === k ? 'on' : ''}" data-act="tac:switch:${k}">${l}</button>`).join('')}
    </div>
    <p class="tiny dim" style="margin-top:6px">
      En pilotage automatique, détermine à quel point l'arène ramène un Pokémon au banc plutôt que d'encaisser.
    </p>

    <label class="field-label">Pilotage des matchs</label>
    <div class="seg">
      <button class="${!t.autoPlay ? 'on' : ''}" data-act="tac:auto:0">Manuel</button>
      <button class="${t.autoPlay ? 'on' : ''}" data-act="tac:auto:1">Automatique</button>
    </div>
    <p class="tiny dim" style="margin-top:6px">
      En manuel, tu choisis chaque attaque et chaque changement. En automatique, l'arène joue selon la mentalité
      et les rôles définis ici — tu peux reprendre la main à tout moment pendant la rencontre.
    </p>

    <h3 class="section-title">Ordre d'entrée</h3>
    <p class="tiny dim" style="margin:-4px 2px 8px">
      Les six premiers disputent la rencontre, dans cet ordre. Le premier entame.
    </p>
    <ol class="form-order">
      ${order.map((p, i) => lineupRow(p, i, s)).join('')}
    </ol>
    <button class="btn sm block" data-act="tac:autopick">⚡ Sélection automatique (note + forme)</button>

    <h3 class="section-title">Analyse de l'équipe</h3>
    ${coverageCard(six, fixture)}`;
}

function mentalityBlurb(m) {
  return {
    ultraoffensif: 'On attaque toujours, on ne recule jamais. Idéal pour renverser un score, dangereux sur la durée.',
    offensif: 'Priorité aux dégâts, changements rares.',
    equilibre: 'Compromis entre agression, statut et repli.',
    prudent: 'Statuts, murs et repli quand le rapport de force est défavorable.',
    ultradefensif: 'Usure maximale : poison, écrans, changements systématiques.',
  }[m];
}

function orderedRoster(s) {
  const arena = playerArena(s);
  const byUid = new Map(arena.roster.map((p) => [p.uid, p]));
  const seen = new Set();
  const out = [];
  for (const uid of arena.tactics.leadOrder || []) {
    const p = byUid.get(uid);
    if (p && !seen.has(uid)) { out.push(p); seen.add(uid); }
  }
  for (const p of arena.roster) if (!seen.has(p.uid)) out.push(p);
  return out;
}

function lineupRow(p, i, s) {
  const sp = species(p.speciesId);
  const starter = i < 6;
  const avail = availabilityLabel(p);
  return `<li>
    <span class="ord ${starter ? 'start' : ''}">${i + 1}</span>
    <img class="sprite sm" src="${sprite(sp.num)}" alt="">
    <div class="grow">
      <div class="small" style="font-weight:650">${h(displayName(p))}${p.injury ? ' <span class="pill inj">BLESSÉ</span>' : ''}</div>
      <div class="tiny dim">N.${p.level} · ${ROLES[p.role]?.fr || '—'} · ${avail.text}</div>
    </div>
    <span class="rate ${abilityClass(currentAbility(p))}">${currentAbility(p)}</span>
    <span class="arrows">
      <button data-act="tac:up:${p.uid}" aria-label="Monter">▲</button>
      <button data-act="tac:down:${p.uid}" aria-label="Descendre">▼</button>
    </span>
  </li>`;
}

/** Offensive coverage of the starting six, and how it lines up with the foe. */
function coverageCard(six, fixture) {
  const covered = new Map();
  for (const p of six) {
    for (const slot of p.moves) {
      const m = getMove(slot.id);
      if (m.category === 'Status' || !m.power) continue;
      covered.set(m.type, (covered.get(m.type) || 0) + 1);
    }
  }
  // Which defending types does the squad hit for super-effective damage?
  const hits = TYPES.filter((def) => [...covered.keys()].some((atk) => effectiveness(atk, [def]) > 1));
  const blind = TYPES.filter((def) => ![...covered.keys()].some((atk) => effectiveness(atk, [def]) >= 1));

  let foeBlock = '';
  if (fixture) {
    const foeType = fixture.opponent.type;
    const best = [...covered.keys()]
      .map((atk) => ({ atk, mul: effectiveness(atk, [foeType]) }))
      .sort((a, b) => b.mul - a.mul).slice(0, 3);
    const prof = defensiveProfile([foeType]);
    const threats = TYPES.filter((t) => prof[t] > 1);
    foeBlock = `
      <div class="card tight">
        <h2>Face à ${h(fixture.opponent.name)}</h2>
        <div class="kv"><span class="k">Spécialité adverse</span>
          <span class="v"><span class="chip type" style="background:${TYPE_COLOR[foeType]}">${TYPE_FR[foeType]}</span></span></div>
        <div class="kv"><span class="k">Tes meilleurs angles</span><span class="v small">${
          best.filter((b) => b.mul > 1).map((b) => `${TYPE_FR[b.atk]} ×${b.mul}`).join(', ') || 'aucun avantage de type'}</span></div>
        <div class="kv"><span class="k">Ce qui les blesse</span><span class="v small">${threats.map((t) => TYPE_FR[t]).join(', ') || '—'}</span></div>
      </div>`;
  }

  return `
    ${foeBlock}
    <div class="card tight">
      <h2>Types offensifs disponibles</h2>
      <div class="row wrap" style="gap:4px">
        ${[...covered.entries()].sort((a, b) => b[1] - a[1]).map(([t, n]) =>
          `<span class="chip type" style="background:${TYPE_COLOR[t]}">${TYPE_FR[t]} ×${n}</span>`).join('') || '<span class="dim small">Aucune attaque offensive.</span>'}
      </div>
      <div class="kv" style="margin-top:8px"><span class="k">Super efficace contre</span>
        <span class="v small">${hits.length}/15 types</span></div>
      ${blind.length ? `<div class="kv"><span class="k bad">Angles morts</span>
        <span class="v small bad">${blind.map((t) => TYPE_FR[t]).join(', ')}</span></div>` : ''}
    </div>`;
}

// ---------------------------------------------------------------------------

action('tac', (arg) => {
  const s = app.state;
  const arena = playerArena(s);
  const [cmd, value] = arg.split(':');
  const t = arena.tactics;

  if (cmd === 'mentality') t.mentality = value;
  if (cmd === 'switch') t.switchPolicy = value;
  if (cmd === 'auto') t.autoPlay = value === '1';
  if (cmd === 'autopick') {
    const ranked = arena.roster.slice().sort((a, b) => {
      const av = (p) => (p.injury ? -1000 : 0) + currentAbility(p) + effectiveCondition(p) * 0.18;
      return av(b) - av(a);
    });
    t.leadOrder = ranked.map((p) => p.uid);
    toast('Composition mise à jour');
  }
  if (cmd === 'up' || cmd === 'down') {
    const order = orderedRoster(s).map((p) => p.uid);
    const i = order.indexOf(Number(value));
    const j = cmd === 'up' ? i - 1 : i + 1;
    if (i >= 0 && j >= 0 && j < order.length) {
      [order[i], order[j]] = [order[j], order[i]];
      t.leadOrder = order;
    }
  }
  persist();
  refresh();
});
