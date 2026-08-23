import { h, sheet, closeSheet, toast, bar, stars, confirmSheet } from '../dom.js';
import { action } from '../actions.js';
import { app, refresh, persist } from '../app.js';
import { playerArena, pokemonByUid, rngFor, commitRng } from '../../game/state.js';
import {
  assignScout, unassignScout, evaluateOffer, completeTransfer, acceptBid,
  withdrawFromSale, scoutedView,
} from '../../game/market.js';
import {
  displayName, currentAbility, marketValue, suggestedWage, potentialStars, statsOf,
} from '../../core/pokemon.js';
import { species, sprite, move as getMove } from '../../core/dex.js';
import { TYPE_FR, TYPE_COLOR } from '../../core/types.js';
import { money, moneyShort, abilityClass } from '../format.js';
import { STAT_KEYS, STAT_SHORT } from '../../core/stats.js';

const ui = { tab: 'market', sort: 'ca' };

export function header(s) {
  return {
    title: 'Transferts',
    sub: `Budget ${money(s.finances.transferBudget)} · masse ${money(s.finances.balance)}`,
  };
}

export function view(s) {
  const tabs = { market: 'Marché', scout: 'Scouting', out: 'Ventes' };
  return `
    <div class="seg" style="margin-bottom:10px">
      ${Object.entries(tabs).map(([k, v]) => `<button class="${ui.tab === k ? 'on' : ''}" data-act="tr:tab:${k}">${v}</button>`).join('')}
    </div>
    ${ui.tab === 'market' ? marketView(s) : ''}
    ${ui.tab === 'scout' ? scoutView(s) : ''}
    ${ui.tab === 'out' ? outView(s) : ''}`;
}

const SORTS = {
  ca: ['Note', (a, b) => currentAbility(b.pokemon) - currentAbility(a.pokemon)],
  price: ['Prix', (a, b) => (a.fee + a.signingBonus) - (b.fee + b.signingBonus)],
  pot: ['Potentiel', (a, b) => b.pokemon.potential - a.pokemon.potential],
  level: ['Niveau', (a, b) => b.pokemon.level - a.pokemon.level],
};

function marketView(s) {
  const listings = s.market.listings.slice().sort(SORTS[ui.sort][1]);
  return `
    <div class="seg" style="margin-bottom:10px">
      ${Object.entries(SORTS).map(([k, v]) => `<button class="${ui.sort === k ? 'on' : ''}" data-act="tr:sort:${k}">${v[0]}</button>`).join('')}
    </div>
    <p class="tiny dim" style="margin:0 2px 8px">
      Un Pokémon non scouté cache ses DV, son potentiel exact et une partie de ses capacités.
      Le prix, lui, ne ment jamais.
    </p>
    ${listings.map((l) => listingRow(s, l)).join('') || '<div class="empty">Marché vide cette semaine.</div>'}`;
}

function listingRow(s, l) {
  const p = l.pokemon;
  const sp = species(p.speciesId);
  const st = potentialStars(p);
  const cost = l.fee + l.signingBonus;
  const scouting = s.market.scoutAssignments.some((a) => a.listingId === l.id);
  return `<button class="mon" data-act="tr:open:${l.id}">
    <img class="sprite sm" src="${sprite(sp.num)}" alt="">
    <div class="grow">
      <div class="row" style="gap:6px">
        <span class="name truncate">${h(displayName(p))}</span>
        ${l.kind === 'free' ? '<span class="pill fresh">LIBRE</span>' : ''}
        ${scouting ? '<span class="pill tired">🔭</span>' : ''}
      </div>
      <div class="meta">N.${p.level} · ${sp.types.map((t) => TYPE_FR[t]).join('/')} · ${h(l.origin)}</div>
      <div class="tiny" style="margin-top:3px">${stars(st.min, st.max, st.exact)}
        <span class="dim"> · ${money(l.wageDemand)}/sem.</span></div>
    </div>
    <div class="right">
      <span class="rate ${abilityClass(currentAbility(p))}">${currentAbility(p)}</span>
      <div class="tiny mono" style="margin-top:3px">${moneyShort(cost)} ₽</div>
    </div>
  </button>`;
}

function scoutView(s) {
  const arena = playerArena(s);
  const capacity = 1 + arena.facilities.scouting + arena.staff.filter((x) => x.roleId === 'scout').length;
  const active = s.market.scoutAssignments.map((a) => ({
    a, l: s.market.listings.find((x) => x.id === a.listingId),
  })).filter((x) => x.l);
  return `
    <div class="card tight">
      <div class="kv"><span class="k">Missions en cours</span><span class="v">${active.length} / ${capacity}</span></div>
      <div class="kv"><span class="k">Niveau de la cellule</span><span class="v">${arena.facilities.scouting}/5</span></div>
      <div class="kv"><span class="k">Recruteurs</span><span class="v">${arena.staff.filter((x) => x.roleId === 'scout').length}</span></div>
    </div>
    ${active.length ? active.map(({ l }) => {
      const p = l.pokemon;
      return `<div class="card tight">
        <div class="row" style="gap:10px">
          <img class="sprite sm" src="${sprite(species(p.speciesId).num)}" alt="">
          <div class="grow">
            <div class="small" style="font-weight:650">${h(displayName(p))}</div>
            <div class="tiny dim">Rapport à ${Math.round(p.scouting * 100)} %</div>
            ${bar(p.scouting * 100)}
          </div>
          <button class="btn sm ghost" data-act="tr:unscout:${l.id}">Stop</button>
        </div>
      </div>`;
    }).join('') : '<div class="empty">Aucune observation en cours.<br>Ouvre une cible sur le marché et lance un rapport.</div>'}
    <p class="tiny dim">Un analyste au staff révèle aussi progressivement les effectifs adverses avant chaque rencontre.</p>`;
}

function outView(s) {
  const arena = playerArena(s);
  const out = (s.market.outgoing || []).filter((o) => o.status === 'listed');
  return `
    ${out.length ? out.map((o) => {
      const p = arena.roster.find((x) => x.uid === o.uid);
      if (!p) return '';
      return `<div class="card tight">
        <div class="row" style="gap:10px">
          <img class="sprite sm" src="${sprite(species(p.speciesId).num)}" alt="">
          <div class="grow">
            <div class="small" style="font-weight:650">${h(displayName(p))}</div>
            <div class="tiny dim">Prix demandé ${money(o.price)} · valeur ${money(marketValue(p))}</div>
          </div>
          <button class="btn sm ghost" data-act="tr:withdraw:${p.uid}">Retirer</button>
        </div>
        ${(o.bids || []).length ? `<div style="margin-top:8px">
          ${o.bids.map((b) => `<div class="kv">
            <span class="k truncate" style="max-width:42vw">${h(bidderName(s, b))}</span>
            <span class="v">${money(b.amount)}
              <button class="btn sm primary" style="margin-left:8px" data-act="tr:accept:${p.uid}:${b.id}">Accepter</button></span>
          </div>`).join('')}
        </div>` : '<div class="tiny dim" style="margin-top:6px">Aucune offre pour le moment.</div>'}
      </div>`;
    }).join('') : '<div class="empty">Personne sur la liste des transferts.<br>Ouvre une fiche, onglet Contrat.</div>'}`;
}

function bidderName(s, b) {
  return s.arenas.find((a) => a.id === b.arenaId)?.name || 'Arène inconnue';
}

// ---------------------------------------------------------------------------
// Listing detail + negotiation
// ---------------------------------------------------------------------------

function openListing(s, id) {
  const l = s.market.listings.find((x) => x.id === id);
  if (!l) { toast('Cible retirée du marché'); refresh(); return; }
  const p = l.pokemon;
  const sp = species(p.speciesId);
  const view = scoutedView(p);
  const raw = statsOf(p);
  const scouting = s.market.scoutAssignments.some((a) => a.listingId === l.id);

  sheet(`
    <div class="row" style="gap:12px;align-items:flex-start">
      <div class="sprite-plate" style="width:88px;height:88px"><img class="sprite lg" src="${sprite(sp.num)}" alt=""></div>
      <div class="grow">
        <h3 style="margin-bottom:2px">${h(displayName(p))}</h3>
        <div class="tiny dim">${h(sp.genusFr)} · ${h(l.origin)}</div>
        <div class="row wrap" style="gap:4px;margin-top:6px">
          ${sp.types.map((t) => `<span class="chip type" style="background:${TYPE_COLOR[t]}">${TYPE_FR[t]}</span>`).join('')}
          <span class="chip">N.${p.level}</span>
        </div>
      </div>
      <span class="rate ${abilityClass(currentAbility(p))}" style="min-width:40px;height:32px;font-size:15px">${currentAbility(p)}</span>
    </div>

    <div class="card tight" style="margin-top:12px">
      <div class="kv"><span class="k">Indemnité</span><span class="v">${l.fee ? money(l.fee) : 'Libre'}</span></div>
      ${l.signingBonus ? `<div class="kv"><span class="k">Prime à la signature</span><span class="v">${money(l.signingBonus)}</span></div>` : ''}
      <div class="kv"><span class="k">Salaire demandé</span><span class="v">${money(l.wageDemand)}/sem.</span></div>
      <div class="kv"><span class="k">Potentiel</span><span class="v">${stars(view.stars.min, view.stars.max, view.stars.exact)}</span></div>
      <div class="kv"><span class="k">Concurrence</span><span class="v">${l.interest ? `${l.interest} arène(s) intéressée(s)` : 'aucune'}</span></div>
    </div>

    <div class="card tight">
      <h2>Statistiques ${view.known ? '' : '(estimées)'}</h2>
      ${STAT_KEYS.map((k) => `<div class="stat-line"><span class="lbl">${STAT_SHORT[k]}</span>
        <div>${bar(raw[k], Math.max(...STAT_KEYS.map((x) => raw[x])), 'var(--accent-2)')}</div>
        <span class="mono right">${view.known ? raw[k] : '≈' + Math.round(raw[k] / 5) * 5}</span></div>`).join('')}
      ${view.known ? `<div class="kv" style="margin-top:6px"><span class="k">DV</span>
        <span class="v mono">${['atk', 'def', 'spc', 'spe'].map((k) => `${STAT_SHORT[k]} ${p.dvs[k]}`).join(' · ')}</span></div>` : ''}
    </div>

    <div class="card tight">
      <h2>Capacités ${view.known ? '' : `(${view.moves.length}/${p.moves.length} connues)`}</h2>
      ${view.moves.map((slot) => {
        const m = getMove(slot.id);
        return `<div class="kv"><span class="k">${h(m.nameFr)}</span>
          <span class="v tiny"><span class="chip type" style="background:${TYPE_COLOR[m.type]}">${TYPE_FR[m.type]}</span> ${m.power || '—'}</span></div>`;
      }).join('')}
      ${!view.known ? '<div class="tiny dim">Scoute-le pour voir le reste.</div>' : ''}
    </div>

    <div class="btn-row" style="margin-top:6px">
      ${scouting
        ? `<button class="btn" data-act="tr:unscout:${l.id}">Arrêter l'observation</button>`
        : `<button class="btn" data-act="tr:scout:${l.id}">🔭 Faire scouter</button>`}
      <button class="btn primary" data-act="tr:offer:${l.id}">Faire une offre</button>
    </div>`);
}

function openOffer(s, id, prefill = null) {
  const l = s.market.listings.find((x) => x.id === id);
  if (!l) return;
  const p = l.pokemon;
  const terms = prefill || { fee: l.fee, wage: l.wageDemand, signingBonus: l.signingBonus };
  sheet(`
    <h3>Offre pour ${h(displayName(p))}</h3>
    <p class="muted small">Budget de transfert disponible : ${money(s.finances.transferBudget)}.</p>
    ${l.kind === 'transfer' ? `
      <label class="field-label">Indemnité de transfert</label>
      <input type="number" id="of-fee" step="500" min="0" value="${Math.round(terms.fee)}">` : `
      <label class="field-label">Prime à la signature</label>
      <input type="number" id="of-bonus" step="500" min="0" value="${Math.round(terms.signingBonus)}">`}
    <label class="field-label">Salaire hebdomadaire</label>
    <input type="number" id="of-wage" step="50" min="0" value="${Math.round(terms.wage)}">
    <label class="field-label">Durée du contrat</label>
    <select id="of-weeks">
      <option value="44">2 saisons</option>
      <option value="66" selected>3 saisons</option>
      <option value="88">4 saisons</option>
    </select>
    <div class="btn-row" style="margin-top:14px">
      <button class="btn ghost" data-act="tr:open:${l.id}">Retour</button>
      <button class="btn primary" data-act="tr:send:${l.id}">Envoyer l'offre</button>
    </div>`);
}

// ---------------------------------------------------------------------------

action('tr', async (arg) => {
  const s = app.state;
  const [cmd, a, b] = arg.split(':');
  if (cmd === 'tab') { ui.tab = a; refresh(); return; }
  if (cmd === 'sort') { ui.sort = a; refresh(); return; }
  if (cmd === 'open') { openListing(s, a); return; }
  if (cmd === 'offer') { openOffer(s, a); return; }
  if (cmd === 'scout') {
    const r = assignScout(s, a);
    toast(r.ok ? 'Observation lancée' : r.reason);
    persist(); openListing(s, a); return;
  }
  if (cmd === 'unscout') { unassignScout(s, a); persist(); refresh(); toast('Observation arrêtée'); return; }
  if (cmd === 'withdraw') { withdrawFromSale(s, Number(a)); persist(); refresh(); return; }
  if (cmd === 'accept') {
    const r = acceptBid(s, Number(a), b);
    toast(r.ok ? `Vendu pour ${money(r.amount)}` : r.reason);
    persist(); refresh(); return;
  }
  if (cmd === 'send') {
    const l = s.market.listings.find((x) => x.id === a);
    if (!l) return;
    const terms = {
      fee: Number(document.getElementById('of-fee')?.value || 0),
      signingBonus: Number(document.getElementById('of-bonus')?.value || 0),
      wage: Number(document.getElementById('of-wage')?.value || 0),
      weeks: Number(document.getElementById('of-weeks')?.value || 66),
    };
    const verdict = evaluateOffer(s, a, terms);
    if (!verdict.accepted) {
      sheet(`<h3>Offre refusée</h3>
        <p class="muted small">${h(verdict.reason)}</p>
        ${verdict.counter ? `<div class="card tight">
          <h2>Contre-proposition</h2>
          ${verdict.counter.fee ? `<div class="kv"><span class="k">Indemnité</span><span class="v">${money(verdict.counter.fee)}</span></div>` : ''}
          ${verdict.counter.signingBonus ? `<div class="kv"><span class="k">Prime</span><span class="v">${money(verdict.counter.signingBonus)}</span></div>` : ''}
          <div class="kv"><span class="k">Salaire</span><span class="v">${money(verdict.counter.wage)}/sem.</span></div>
        </div>` : ''}
        <div class="btn-row" style="margin-top:12px">
          <button class="btn ghost" data-act="tr:open:${a}">Abandonner</button>
          <button class="btn primary" data-act="tr:counter:${a}">Accepter les conditions</button>
        </div>`);
      return;
    }
    finishDeal(s, a, terms);
    return;
  }
  if (cmd === 'counter') {
    const l = s.market.listings.find((x) => x.id === a);
    if (!l) return;
    openOffer(s, a, { fee: l.fee, wage: l.wageDemand, signingBonus: l.signingBonus });
    return;
  }
});

function finishDeal(s, listingId, terms) {
  const rng = rngFor(s);
  const r = completeTransfer(s, listingId, terms, rng);
  commitRng(s, rng);
  if (!r.ok) { toast(r.reason); return; }
  persist();
  closeSheet();
  refresh();
  sheet(`<h3>Recrue signée</h3>
    <div class="center" style="margin:10px 0">
      <img class="sprite lg" src="${sprite(species(r.pokemon.speciesId).num)}" alt="">
      <div style="font-weight:700;font-size:17px">${h(displayName(r.pokemon))}</div>
      <div class="tiny dim">N.${r.pokemon.level} · ${money(terms.wage)}/semaine</div>
    </div>
    <p class="tiny dim center">Pense à l'intégrer à l'ordre d'entrée dans l'onglet Tactique.</p>
    <button class="btn primary block" style="margin-top:10px" data-act="close-sheet">Parfait</button>`);
}
