import { h, sheet, closeSheet, toast, bar, stars, confirmSheet } from '../dom.js';
import { action } from '../actions.js';
import { app, refresh, persist } from '../app.js';
import { playerArena, pokemonByUid } from '../../game/state.js';
import {
  displayName, currentAbility, statsOf, matchStatsOf, effectiveCondition, availabilityLabel,
  potentialStars, marketValue, suggestedWage, levelBar, formRating, movesetQuality,
  statExpCap, TRAIT_FR, ROLES, maxPP, teachMove, restorePP,
} from '../../core/pokemon.js';
import { STAT_KEYS, STAT_SHORT, STAT_FR } from '../../core/stats.js';
import { species, move as getMove, sprite, learnset } from '../../core/dex.js';
import { TYPE_FR, TYPE_COLOR, defensiveProfile, TYPES } from '../../core/types.js';
import { money, moneyShort, abilityClass, ratingClass, signed } from '../format.js';
import { INTENSITY, FOCUS } from '../../game/sim.js';
import { machineFor, machinePrice } from '../../data/items.js';

const ui = { sort: 'ca', filter: 'all' };

export function header(s) {
  const a = playerArena(s);
  return { title: 'Effectif', sub: `${a.roster.length} Pokémon · ${a.roster.filter((p) => p.injury).length} indisponibles` };
}

const SORTS = {
  ca: { label: 'Note', fn: (a, b) => currentAbility(b) - currentAbility(a) },
  level: { label: 'Niveau', fn: (a, b) => b.level - a.level },
  pot: { label: 'Potentiel', fn: (a, b) => b.potential - a.potential },
  cond: { label: 'Forme', fn: (a, b) => effectiveCondition(b) - effectiveCondition(a) },
  morale: { label: 'Moral', fn: (a, b) => b.morale - a.morale },
  value: { label: 'Valeur', fn: (a, b) => marketValue(b) - marketValue(a) },
};

export function view(s) {
  const arena = playerArena(s);
  const list = arena.roster.slice().sort(SORTS[ui.sort].fn);
  const starters = new Set((arena.tactics.leadOrder || []).slice(0, 6));
  return `
    <div class="seg" style="margin-bottom:10px">
      ${Object.entries(SORTS).map(([k, v]) => `<button class="${ui.sort === k ? 'on' : ''}" data-act="squad:sort:${k}">${v.label}</button>`).join('')}
    </div>
    ${list.map((p) => monRow(p, starters.has(p.uid))).join('')}
    <p class="tiny dim center" style="margin-top:12px">Touche un Pokémon pour ouvrir sa fiche complète.</p>`;
}

function monRow(p, isStarter) {
  const sp = species(p.speciesId);
  const ca = currentAbility(p);
  const avail = availabilityLabel(p);
  const st = potentialStars(p);
  return `<button class="mon" data-act="squad:open:${p.uid}">
    <img class="sprite sm" src="${sprite(sp.num)}" alt="">
    <div class="grow">
      <div class="row" style="gap:6px">
        <span class="name truncate">${h(displayName(p))}</span>
        ${isStarter ? '<span class="pill fresh">TITULAIRE</span>' : ''}
        ${p.injury ? `<span class="pill inj">${p.injury.daysLeft}j</span>` : ''}
      </div>
      <div class="meta">N.${p.level} · ${sp.types.map((t) => TYPE_FR[t]).join('/')} · ${avail.text}</div>
      <div style="margin-top:4px;display:flex;gap:6px;align-items:center">
        <div class="grow">${bar(effectiveCondition(p))}</div>
        <span class="tiny dim">${stars(st.min, st.max, st.exact)}</span>
      </div>
    </div>
    <span class="rate ${abilityClass(ca)}">${ca}</span>
  </button>`;
}

// ---------------------------------------------------------------------------
// Detail sheet
// ---------------------------------------------------------------------------

export function openMon(s, uid, tab = 'apercu') {
  const p = pokemonByUid(s, uid);
  if (!p) return;
  const sp = species(p.speciesId);
  const raw = statsOf(p);
  const inMatch = matchStatsOf(p);
  const st = potentialStars(p);
  const avail = availabilityLabel(p);

  const tabs = { apercu: 'Aperçu', stats: 'Stats', moves: 'Capacités', dev: 'Développement', contrat: 'Contrat' };

  sheet(`
    <div class="row" style="gap:12px;align-items:flex-start">
      <div class="sprite-plate" style="width:96px;height:96px"><img class="sprite lg" src="${sprite(sp.num)}" alt=""></div>
      <div class="grow">
        <h3 style="margin-bottom:2px">${h(displayName(p))}</h3>
        <div class="tiny dim">${p.nickname ? h(sp.nameFr) + ' · ' : ''}${h(sp.genusFr)} · N°${String(sp.num).padStart(3, '0')}</div>
        <div class="row wrap" style="gap:4px;margin-top:6px">
          ${sp.types.map((t) => `<span class="chip type" style="background:${TYPE_COLOR[t]}">${TYPE_FR[t]}</span>`).join('')}
          <span class="chip">N.${p.level}</span>
          <span class="chip ${p.injury ? 'bad' : ''}">${h(avail.text)}${p.injury ? ` ${p.injury.daysLeft}j` : ''}</span>
        </div>
      </div>
      <span class="rate ${abilityClass(currentAbility(p))}" style="min-width:40px;height:32px;font-size:15px">${currentAbility(p)}</span>
    </div>

    <div class="seg" style="margin:12px 0 10px">
      ${Object.entries(tabs).map(([k, v]) => `<button class="${tab === k ? 'on' : ''}" data-act="squad:tab:${uid}:${k}">${v}</button>`).join('')}
    </div>

    <div id="mon-tab">${renderTab(tab, s, p, sp, raw, inMatch, st)}</div>
    <div style="height:14px"></div>`);
}

function renderTab(tab, s, p, sp, raw, inMatch, st) {
  if (tab === 'stats') return tabStats(p, sp, raw, inMatch);
  if (tab === 'moves') return tabMoves(s, p, sp);
  if (tab === 'dev') return tabDev(s, p, st);
  if (tab === 'contrat') return tabContract(s, p);
  return tabOverview(s, p, sp, st);
}

function tabOverview(s, p, sp, st) {
  const form = formRating(p);
  return `
    <div class="card tight">
      <div class="kv"><span class="k">Forme physique</span><span class="v">${Math.round(effectiveCondition(p))}/100</span></div>
      ${bar(effectiveCondition(p))}
      <div class="kv" style="margin-top:8px"><span class="k">Moral</span><span class="v">${Math.round(p.morale)}/100</span></div>
      ${bar(p.morale)}
      <div class="kv" style="margin-top:8px"><span class="k">Fatigue</span><span class="v">${Math.round(p.fatigue)}/100</span></div>
      ${bar(100 - p.fatigue)}
    </div>
    <div class="card tight">
      <div class="kv"><span class="k">Potentiel</span><span class="v">${stars(st.min, st.max, st.exact)}</span></div>
      <div class="kv"><span class="k">Note de forme (5 matchs)</span><span class="v">${form.toFixed(1)}</span></div>
      <div class="kv"><span class="k">Qualité du moveset</span><span class="v">${Math.round(movesetQuality(p))}/100</span></div>
      <div class="kv"><span class="k">Rôle tactique</span><span class="v">${h(ROLES[p.role]?.fr || '—')}</span></div>
      <div class="kv"><span class="k">Valeur estimée</span><span class="v">${money(marketValue(p))}</span></div>
    </div>
    <div class="card tight">
      <h2>Saison en cours</h2>
      <div class="row between small">
        <span>${p.seasonStats.matches} matchs</span>
        <span>${p.seasonStats.kos} K.O.</span>
        <span>${p.seasonStats.faints} mis K.O.</span>
        <span>${p.seasonStats.matches ? (p.seasonStats.ratingSum / p.seasonStats.matches).toFixed(2) : '—'} moy.</span>
      </div>
    </div>
    ${p.injury ? `<div class="card tight" style="border-color:#45222a">
      <div class="small bad" style="font-weight:700">⚕️ ${h(p.injury.label)}</div>
      <div class="tiny dim">Indisponible encore ${p.injury.daysLeft} jour(s) · contractée à l'${h(p.injury.cause)}</div>
    </div>` : ''}
    <button class="btn block" data-act="squad:tab:${p.uid}:dev">Programme d'entraînement ›</button>`;
}

function tabStats(p, sp, raw, inMatch) {
  const cap = statExpCap(p);
  const max = Math.max(...STAT_KEYS.map((k) => raw[k]));
  return `
    <p class="tiny dim">Formules d'origine Génération 1. Le Spécial est une seule statistique, utilisée
    en attaque comme en défense. Les DV sont figés à la naissance ; l'Exp. de stats se gagne au combat
    et à l'entraînement, plafonnée par le potentiel.</p>
    <div class="card tight">
      ${STAT_KEYS.map((k) => `
        <div class="stat-line">
          <span class="lbl">${STAT_SHORT[k]}</span>
          <div>${bar(raw[k], max, 'var(--accent-2)')}</div>
          <span class="mono right">${raw[k]}</span>
        </div>`).join('')}
      <div class="kv" style="margin-top:6px"><span class="k">Total</span>
        <span class="v">${STAT_KEYS.reduce((a, k) => a + raw[k], 0)}</span></div>
      <div class="kv"><span class="k">En match (forme/moral)</span>
        <span class="v">${STAT_KEYS.filter((k) => k !== 'hp').map((k) => inMatch[k]).join(' / ')}</span></div>
    </div>

    <div class="card tight">
      <h2>Bases d'espèce · ${h(sp.nameFr)}</h2>
      ${STAT_KEYS.map((k) => `<div class="kv"><span class="k">${STAT_FR[k]}</span><span class="v">${sp.base[k]}</span></div>`).join('')}
    </div>

    <div class="card tight">
      <h2>DV (0–15)</h2>
      ${p.scouting >= 1 ? `<div class="row between">
        ${['atk', 'def', 'spc', 'spe'].map((k) => `<div class="center"><div class="tiny dim">${STAT_SHORT[k]}</div>
          <div class="mono" style="font-size:16px;font-weight:800">${p.dvs[k]}</div></div>`).join('')}
        </div>
        <p class="tiny dim" style="margin-top:6px">Le DV de PV se déduit de la parité des quatre autres — comme sur cartouche.</p>`
      : '<p class="tiny dim">Non révélés. Fais scouter ce Pokémon.</p>'}
    </div>

    <div class="card tight">
      <h2>Exp. de stats · plafond ${cap.toLocaleString('fr-FR')}</h2>
      ${STAT_KEYS.map((k) => `
        <div class="stat-line">
          <span class="lbl">${STAT_SHORT[k]}</span>
          <div>${bar(p.statExp[k], cap, 'var(--purple)')}</div>
          <span class="mono right tiny">${Math.round(p.statExp[k] / cap * 100)}%</span>
        </div>`).join('')}
    </div>

    <div class="card tight">
      <h2>Profil défensif</h2>
      ${weaknessRows(sp.types)}
    </div>`;
}

function weaknessRows(types) {
  const prof = defensiveProfile(types);
  const groups = { 4: [], 2: [], 0.5: [], 0.25: [], 0: [] };
  for (const t of TYPES) { const v = prof[t]; if (groups[v]) groups[v].push(t); }
  const line = (label, list, cls) => list.length
    ? `<div class="kv"><span class="k">${label}</span><span class="v ${cls}" style="font-weight:600;font-size:12px;text-align:right">${list.map((t) => TYPE_FR[t]).join(', ')}</span></div>` : '';
  return line('×4', groups[4], 'bad') + line('×2', groups[2], 'bad')
    + line('×½', groups[0.5], 'good') + line('×¼', groups[0.25], 'good') + line('Immunité', groups[0], 'good');
}

function tabMoves(s, p, sp) {
  return `
    ${p.moves.map((slot, i) => moveCard(getMove(slot.id), slot, i, p)).join('')}
    ${p.moves.length < 4 ? `<div class="card tight center dim small">Emplacement libre</div>` : ''}
    <div class="btn-row" style="margin-top:8px">
      <button class="btn sm" data-act="squad:tm:${p.uid}">📀 Enseigner une CT</button>
      <button class="btn sm" data-act="squad:relearn:${p.uid}">📖 Réapprendre</button>
    </div>
    <p class="tiny dim" style="margin-top:8px">Quatre emplacements, comme sur cartouche. La couverture de types
    compte autant que la puissance : l'IA adverse changera de Pokémon dès qu'elle sentira un angle mort.</p>`;
}

function moveCard(m, slot, i, p) {
  const stab = species(p.speciesId).types.includes(m.type);
  return `<div class="card tight">
    <div class="row between">
      <div class="grow">
        <div class="row" style="gap:6px">
          <span style="font-weight:700">${h(m.nameFr)}</span>
          ${stab ? '<span class="chip" style="background:#33401f;color:var(--good)">STAB</span>' : ''}
        </div>
        <div class="tiny dim">${h(m.textFr || m.shortDesc)}</div>
      </div>
      <span class="chip type" style="background:${TYPE_COLOR[m.type]}">${TYPE_FR[m.type]}</span>
    </div>
    <div class="row between small mono dim" style="margin-top:6px">
      <span>${m.category === 'Status' ? 'Statut' : m.category === 'Physical' ? 'Physique' : 'Spécial'}</span>
      <span>${m.power || '—'} PUI</span>
      <span>${m.accuracy === true ? '—' : m.accuracy + '%'}</span>
      <span>${slot.pp}/${maxPP(slot.id, slot.ppUp)} PP</span>
    </div>
  </div>`;
}

function tabDev(s, p, st) {
  const prog = p.training || { focus: 'balanced', intensity: 'normale' };
  return `
    <label class="field-label">Axe de travail</label>
    <div class="seg" style="flex-wrap:wrap">
      ${Object.entries(FOCUS).map(([k, v]) => `<button class="${prog.focus === k ? 'on' : ''}" data-act="train:focus:${p.uid}:${k}">${v.label}</button>`).join('')}
    </div>
    <label class="field-label">Intensité</label>
    <div class="seg">
      ${Object.entries(INTENSITY).map(([k, v]) => `<button class="${prog.intensity === k ? 'on' : ''}" data-act="train:int:${p.uid}:${k}">${v.label}</button>`).join('')}
    </div>
    <p class="tiny dim" style="margin-top:6px">
      ${intensityBlurb(prog.intensity)}
    </p>

    <label class="field-label">Rôle en match</label>
    <div class="seg" style="flex-wrap:wrap">
      ${Object.entries(ROLES).map(([k, v]) => `<button class="${p.role === k ? 'on' : ''}" data-act="train:role:${p.uid}:${k}">${v.fr}</button>`).join('')}
    </div>
    <p class="tiny dim" style="margin-top:6px">${h(ROLES[p.role]?.desc || '')}</p>

    <div class="card tight" style="margin-top:12px">
      <h2>Progression</h2>
      <div class="kv"><span class="k">Niveau ${p.level}</span><span class="v">${Math.round(levelBar(p) * 100)} % vers ${p.level + 1}</span></div>
      ${bar(levelBar(p) * 100)}
      <div class="kv" style="margin-top:8px"><span class="k">Potentiel</span><span class="v">${stars(st.min, st.max, st.exact)}</span></div>
      ${st.exact ? `<div class="kv"><span class="k">Plafond</span><span class="v">${p.potential}/100</span></div>` : ''}
    </div>

    <div class="card tight">
      <h2>Personnalité</h2>
      ${Object.entries(TRAIT_FR).map(([k, label]) => `
        <div class="stat-line"><span class="lbl" style="width:auto">${label.slice(0, 4).toUpperCase()}</span>
          <div>${bar(p.traits?.[k] ?? 50)}</div><span class="mono right tiny">${Math.round(p.traits?.[k] ?? 50)}</span></div>`).join('')}
      <p class="tiny dim" style="margin-top:4px">
        Détermination = gains à l'entraînement · Professionnalisme = récupération et moral ·
        Résistance = risque de blessure · Tempérament et Panache jouent sur les matchs serrés.
      </p>
    </div>`;
}

function intensityBlurb(k) {
  return {
    legere: 'Peu de gains, mais la forme remonte et le risque de blessure est minime.',
    normale: 'Le compromis par défaut.',
    intense: 'Gains 55 % plus rapides, mais fatigue et risque de blessure plus que doublés.',
  }[k];
}

function tabContract(s, p) {
  const c = p.contract || { wage: 0, weeksLeft: 0 };
  const listed = (s.market.outgoing || []).find((o) => o.uid === p.uid && o.status === 'listed');
  return `
    <div class="card tight">
      <div class="kv"><span class="k">Salaire</span><span class="v">${money(c.wage)} / semaine</span></div>
      <div class="kv"><span class="k">Fin de contrat</span><span class="v">${c.weeksLeft} semaines</span></div>
      <div class="kv"><span class="k">Salaire équitable</span><span class="v">${money(suggestedWage(p))}</span></div>
      <div class="kv"><span class="k">Valeur marchande</span><span class="v">${money(marketValue(p))}</span></div>
    </div>
    <button class="btn block" data-act="squad:renew:${p.uid}">📄 Prolonger au salaire équitable</button>
    <div style="height:8px"></div>
    <button class="btn block" data-act="squad:rename:${p.uid}">✏️ Renommer</button>
    <div style="height:8px"></div>
    ${listed
      ? `<button class="btn block warn" data-act="squad:unlist:${p.uid}">Retirer de la liste des transferts</button>`
      : `<button class="btn block" data-act="squad:list:${p.uid}">💱 Placer sur la liste des transferts</button>`}
    <div style="height:8px"></div>
    <button class="btn block danger" data-act="squad:release:${p.uid}">Libérer de son contrat</button>`;
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

action('squad', async (arg) => {
  const s = app.state;
  const [cmd, a, b] = arg.split(':');
  if (cmd === 'sort') { ui.sort = a; refresh(); return; }
  if (cmd === 'open') { openMon(s, Number(a)); return; }
  if (cmd === 'tab') { openMon(s, Number(a), b); return; }
  if (cmd === 'renew') {
    const p = pokemonByUid(s, Number(a));
    p.contract.wage = suggestedWage(p);
    p.contract.weeksLeft = 44;
    p.morale = Math.min(100, p.morale + 8);
    persist(); toast('Contrat prolongé'); openMon(s, Number(a), 'contrat'); return;
  }
  if (cmd === 'rename') { openRename(s, Number(a)); return; }
  if (cmd === 'tm') { openMachineSheet(s, Number(a)); return; }
  if (cmd === 'relearn') { openRelearnSheet(s, Number(a)); return; }
  if (cmd === 'list') { openListSheet(s, Number(a)); return; }
  if (cmd === 'unlist') {
    const { withdrawFromSale } = await import('../../game/market.js');
    withdrawFromSale(s, Number(a)); persist(); toast('Retiré de la liste'); openMon(s, Number(a), 'contrat'); return;
  }
  if (cmd === 'release') {
    const p = pokemonByUid(s, Number(a));
    closeSheet();
    if (await confirmSheet({ title: `Libérer ${displayName(p)} ?`, body: 'Aucune indemnité. Le moral du groupe peut en pâtir.', confirm: 'Libérer', danger: true })) {
      const { releasePokemon } = await import('../../game/market.js');
      const r = releasePokemon(s, Number(a));
      toast(r.ok ? 'Contrat résilié' : r.reason);
      persist(); refresh();
    }
    return;
  }
});

action('train', (arg) => {
  const s = app.state;
  const [what, uid, value] = arg.split(':');
  const p = pokemonByUid(s, Number(uid));
  if (!p) return;
  p.training ||= { focus: 'balanced', intensity: 'normale' };
  if (what === 'focus') p.training.focus = value;
  if (what === 'int') p.training.intensity = value;
  if (what === 'role') p.role = value;
  persist();
  openMon(s, Number(uid), 'dev');
});

function openRename(s, uid) {
  const p = pokemonByUid(s, uid);
  sheet(`<h3>Renommer</h3>
    <input type="text" id="rn" maxlength="14" placeholder="${h(species(p.speciesId).nameFr)}" value="${h(p.nickname || '')}">
    <div class="btn-row" style="margin-top:12px">
      <button class="btn ghost" data-act="close-sheet">Annuler</button>
      <button class="btn primary" data-act="rename:${uid}">Valider</button>
    </div>`);
}

action('rename', (uid) => {
  const s = app.state;
  const p = pokemonByUid(s, Number(uid));
  const v = document.getElementById('rn')?.value.trim();
  p.nickname = v || null;
  persist(); closeSheet(); refresh(); toast('Nom mis à jour');
});

function openListSheet(s, uid) {
  const p = pokemonByUid(s, uid);
  const v = marketValue(p);
  sheet(`<h3>Placer ${h(displayName(p))} sur la liste</h3>
    <p class="muted small">Valeur estimée : ${money(v)}. Les arènes rivales feront des offres dans les semaines suivantes.</p>
    <label class="field-label">Prix demandé</label>
    <input type="number" id="ask" value="${v}" step="500" min="1000">
    <div class="btn-row" style="margin-top:12px">
      <button class="btn ghost" data-act="close-sheet">Annuler</button>
      <button class="btn primary" data-act="dolist:${uid}">Mettre en vente</button>
    </div>`);
}

action('dolist', async (uid) => {
  const s = app.state;
  const price = Number(document.getElementById('ask')?.value || 0);
  const { listForSale } = await import('../../game/market.js');
  const r = listForSale(s, Number(uid), price);
  toast(r.ok ? 'Placé sur la liste des transferts' : r.reason);
  persist(); closeSheet(); refresh();
});

// --- machines -------------------------------------------------------------

function openMachineSheet(s, uid) {
  const p = pokemonByUid(s, uid);
  const known = new Set(p.moves.map((m) => m.id));
  const owned = s.inventory.machines || {};
  const teachable = learnset(p.speciesId).machine
    .filter((mv) => !known.has(mv))
    .map((mv) => ({ mv, m: getMove(mv), machine: machineFor(mv) }))
    .sort((a, b) => (b.m.power || 0) - (a.m.power || 0));

  sheet(`<h3>Capacités enseignables</h3>
    <p class="tiny dim">${h(displayName(p))} peut apprendre ${teachable.length} CT/CS. Une CT achetée reste
    dans l'inventaire de l'arène et se réutilise autant de fois que voulu — comme en Génération 1 pour les CS,
    et volontairement plus souple pour les CT afin que l'investissement compte.</p>
    <div style="margin-top:10px">
    ${teachable.length ? teachable.map(({ mv, m, machine }) => {
      const has = owned[machine.code] > 0;
      const price = machinePrice(m);
      return `<div class="card tight">
        <div class="row between">
          <div class="grow">
            <div style="font-weight:700">${h(m.nameFr)} <span class="tiny dim">${machine.code.toUpperCase()}</span></div>
            <div class="tiny dim">${TYPE_FR[m.type]} · ${m.power || '—'} puissance · ${m.accuracy === true ? '—' : m.accuracy + '%'}</div>
          </div>
          ${has
            ? `<button class="btn sm primary" data-act="tmteach:${uid}:${mv}">Enseigner</button>`
            : `<button class="btn sm" data-act="tmbuy:${uid}:${mv}">${moneyShort(price)} ₽</button>`}
        </div>
      </div>`;
    }).join('') : '<div class="empty">Aucune CT disponible pour cette espèce.</div>'}
    </div>`);
}

action('tmbuy', (arg) => {
  const s = app.state;
  const [uid, moveId] = arg.split(':');
  const m = getMove(moveId);
  const machine = machineFor(moveId);
  const price = machinePrice(m);
  if (s.finances.balance < price) { toast('Solde insuffisant'); return; }
  s.finances.balance -= price;
  s.inventory.machines[machine.code] = (s.inventory.machines[machine.code] || 0) + 1;
  toast(`${machine.code.toUpperCase()} ${m.nameFr} achetée`);
  persist();
  openMachineSheet(s, Number(uid));
});

action('tmteach', (arg) => {
  const s = app.state;
  const [uid, moveId] = arg.split(':');
  const p = pokemonByUid(s, Number(uid));
  if (p.moves.length < 4) {
    teachMove(p, moveId);
    restorePP(p);
    persist(); toast(`${displayName(p)} apprend ${getMove(moveId).nameFr}`);
    openMon(s, Number(uid), 'moves');
    return;
  }
  sheet(`<h3>Remplacer une capacité</h3>
    <p class="muted small">${h(displayName(p))} connaît déjà quatre capacités.</p>
    ${p.moves.map((slot, i) => {
      const m = getMove(slot.id);
      return `<button class="mon" data-act="tmreplace:${uid}:${moveId}:${i}" style="width:100%">
        <div class="grow"><div class="name">${h(m.nameFr)}</div>
        <div class="meta">${TYPE_FR[m.type]} · ${m.power || '—'} puissance</div></div><span class="dim">✕</span></button>`;
    }).join('')}
    <button class="btn ghost block" data-act="squad:tab:${uid}:moves">Annuler</button>`);
});

action('tmreplace', (arg) => {
  const s = app.state;
  const [uid, moveId, slot] = arg.split(':');
  const p = pokemonByUid(s, Number(uid));
  const r = teachMove(p, moveId, Number(slot));
  if (!r.ok) { toast(r.reason); return; }
  restorePP(p);
  persist(); toast(`${displayName(p)} apprend ${getMove(moveId).nameFr}`);
  openMon(s, Number(uid), 'moves');
});

function openRelearnSheet(s, uid) {
  const p = pokemonByUid(s, uid);
  const known = new Set(p.moves.map((m) => m.id));
  const ls = learnset(p.speciesId).level;
  const available = [];
  for (const lv of Object.keys(ls).map(Number).sort((a, b) => a - b)) {
    if (lv > p.level) break;
    for (const mv of ls[lv]) if (!known.has(mv) && !available.includes(mv)) available.push(mv);
  }
  const price = RELEARN_PRICE;
  sheet(`<h3>Réapprentissage</h3>
    <p class="tiny dim">Un maître des capacités peut réenseigner une attaque déjà accessible au niveau actuel.
    ${money(price)} par capacité.</p>
    ${available.length ? available.map((mv) => {
      const m = getMove(mv);
      return `<div class="card tight"><div class="row between">
        <div class="grow"><div style="font-weight:700">${h(m.nameFr)}</div>
        <div class="tiny dim">${TYPE_FR[m.type]} · ${m.power || '—'} puissance</div></div>
        <button class="btn sm" data-act="relearn:${uid}:${mv}">${moneyShort(price)} ₽</button>
      </div></div>`;
    }).join('') : '<div class="empty">Rien à réapprendre.</div>'}`);
}

action('relearn', (arg) => {
  const s = app.state;
  const [uid, moveId] = arg.split(':');
  const p = pokemonByUid(s, Number(uid));
  if (s.finances.balance < RELEARN_PRICE) { toast('Solde insuffisant'); return; }
  if (p.moves.length < 4) { finishRelearn(s, p, moveId, null); return; }
  sheet(`<h3>Remplacer une capacité</h3>
    <p class="muted small">${h(displayName(p))} connaît déjà quatre capacités.</p>
    ${p.moves.map((slot, i) => {
      const m = getMove(slot.id);
      return `<button class="mon" data-act="relearnreplace:${uid}:${moveId}:${i}" style="width:100%">
        <div class="grow"><div class="name">${h(m.nameFr)}</div>
        <div class="meta">${TYPE_FR[m.type]} · ${m.power || '—'} puissance</div></div><span class="dim">✕</span></button>`;
    }).join('')}
    <button class="btn ghost block" data-act="squad:tab:${uid}:moves">Annuler</button>`);
});

action('relearnreplace', (arg) => {
  const s = app.state;
  const [uid, moveId, slot] = arg.split(':');
  finishRelearn(s, pokemonByUid(s, Number(uid)), moveId, Number(slot));
});

const RELEARN_PRICE = 12000;

/** Charge once, teach once — never refund-then-recharge. */
function finishRelearn(s, p, moveId, slotIndex) {
  const r = teachMove(p, moveId, slotIndex);
  if (!r.ok) { toast(r.reason); return; }
  s.finances.balance -= RELEARN_PRICE;
  restorePP(p);
  persist();
  toast(`${displayName(p)} réapprend ${getMove(moveId).nameFr}`);
  openMon(s, p.uid, 'moves');
}
