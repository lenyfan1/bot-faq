import { h, sheet, closeSheet, toast, bar, confirmSheet } from '../dom.js';
import { action } from '../actions.js';
import { app, refresh, persist, advance, go } from '../app.js';
import {
  playerArena, nextMatch, arenaById, seasonDay, pokemonByUid, weeklyWageBill,
} from '../../game/state.js';
import { positionOf, standings, MATCHDAYS } from '../../game/league.js';
import { playerLeague } from '../../game/state.js';
import { money, moneyShort, dayLabel, formString } from '../format.js';
import { displayName, teachMove, evolve, currentAbility, effectiveCondition, suggestedWage, restorePP } from '../../core/pokemon.js';
import { species, move as getMove, sprite } from '../../core/dex.js';
import { TYPE_FR, TYPE_COLOR } from '../../core/types.js';
import { expectedPosition } from '../../game/sim.js';

export function header(s) {
  const a = playerArena(s);
  return { title: a.name, sub: `Saison ${s.season} · ${dayLabel(s.day)} · Division ${a.division}` };
}

export function view(s) {
  const arena = playerArena(s);
  const league = playerLeague(s);
  const pos = positionOf(league.table, arena.id);
  const row = league.table[arena.id];
  const fixture = nextMatch(s);
  const injured = arena.roster.filter((p) => p.injury).length;
  const unfit = arena.roster.filter((p) => !p.injury && effectiveCondition(p) < 55).length;

  return `
    ${s.inbox.length ? inboxBanner(s) : ''}
    ${fixture ? nextMatchCard(s, fixture) : `<div class="card center muted">Saison terminée. Passe les derniers jours pour le bilan.</div>`}

    <div class="btn-row" style="margin-bottom:12px">
      <button class="btn primary" data-act="advance">Continuer ▸</button>
      <button class="btn" data-act="advance-week">+7 jours</button>
    </div>

    <div class="card tight">
      <div class="row between" style="margin-bottom:8px">
        <div><div class="tiny dim">CLASSEMENT</div><div style="font-size:19px;font-weight:800">${pos}<span class="dim" style="font-size:13px">e</span></div></div>
        <div class="right"><div class="tiny dim">POINTS</div><div style="font-size:19px;font-weight:800">${row.points}</div></div>
        <div class="right"><div class="tiny dim">BILAN</div><div style="font-size:15px;font-weight:700">${row.won}·${row.drawn}·${row.lost}</div></div>
        <div class="right"><div class="tiny dim">FORME</div><div class="mono" style="font-size:13px">${h(formString(arena.form))}</div></div>
      </div>
      <button class="btn sm ghost block" data-act="nav:league">Voir le classement complet</button>
    </div>

    <div class="card tight">
      <div class="row between" style="margin-bottom:7px">
        <span class="tiny dim">CONFIANCE DU CONSEIL</span>
        <span class="small" style="font-weight:700">${Math.round(s.board.confidence)}/100</span>
      </div>
      ${bar(s.board.confidence)}
      <p class="tiny dim" style="margin:8px 0 0">
        Objectif : ${h(objectiveLabel(s))}. Position attendue : ${expectedPosition(s)}<sup>e</sup>.
      </p>
    </div>

    <div class="row" style="gap:8px;margin-bottom:11px">
      ${tile('Solde', moneyShort(s.finances.balance) + ' ₽', s.finances.balance < 0 ? 'bad' : '')}
      ${tile('Transferts', moneyShort(s.finances.transferBudget) + ' ₽')}
      ${tile('Salaires/sem.', moneyShort(weeklyWageBill(s)) + ' ₽')}
    </div>

    ${(injured || unfit) ? `<div class="card tight">
      <div class="row between">
        <span class="small">${injured ? `<span class="bad">⚕️ ${injured} blessé${injured > 1 ? 's' : ''}</span>` : ''}
        ${injured && unfit ? ' · ' : ''}${unfit ? `<span class="warn">😮‍💨 ${unfit} en méforme</span>` : ''}</span>
        <button class="btn sm" data-act="nav:squad">Effectif</button>
      </div></div>` : ''}

    <h3 class="section-title">Actualités</h3>
    <div class="card">
      ${s.news.length ? s.news.slice(0, 12).map(newsItem).join('') : '<div class="empty">Rien à signaler.</div>'}
    </div>`;
}

function tile(label, value, tone = '') {
  return `<div class="card tight grow" style="margin:0;text-align:center">
    <div class="tiny dim">${h(label)}</div>
    <div class="${tone}" style="font-size:15px;font-weight:800;font-variant-numeric:tabular-nums">${h(value)}</div>
  </div>`;
}

function objectiveLabel(s) {
  return {
    maintien: 'assurer le maintien',
    montee: 'jouer la montée',
    top4: 'terminer dans les quatre premiers',
    top6: 'accrocher le top 6',
  }[s.board.expectation] || 'faire mieux que la saison passée';
}

const NEWS_ICON = {
  board: '🏛️', match: '⚔️', transfer: '🔁', medical: '⚕️', squad: '💬', scouting: '🔭', cup: '🏆',
};

function newsItem(n) {
  return `<div class="news-item">
    <div class="ic">${NEWS_ICON[n.kind] || '📰'}</div>
    <div class="grow">
      <div class="small" style="font-weight:650">${h(n.title)}</div>
      ${n.body ? `<div class="tiny dim">${h(n.body)}</div>` : ''}
      <div class="tiny dim" style="margin-top:2px">${dayLabel(n.day)}</div>
    </div>
  </div>`;
}

function inboxBanner(s) {
  return `<button class="card tight block" data-act="open:inbox" style="width:100%;text-align:left;border-color:var(--accent)">
    <div class="row between">
      <span class="small" style="font-weight:700">✉️ ${s.inbox.length} décision${s.inbox.length > 1 ? 's' : ''} en attente</span>
      <span class="accent">›</span>
    </div>
  </button>`;
}

function nextMatchCard(s, fixture) {
  const arena = playerArena(s);
  const foe = fixture.opponent;
  const known = foe.roster.filter((p) => p.scouting >= 0.6).length;
  return `
  <div class="card">
    <div class="row between" style="margin-bottom:9px">
      <span class="tiny dim">${fixture.competition === 'cup' ? `COUPE · ${h(fixture.round)}` : `CHAMPIONNAT · JOURNÉE ${fixture.round}`}</span>
      <span class="chip">${fixture.daysAway === 0 ? "AUJOURD'HUI" : `dans ${fixture.daysAway} j`}</span>
    </div>
    <div class="row" style="gap:12px">
      <div class="sprite-plate" style="width:64px;height:64px">
        <img class="sprite" src="${sprite(bestOf(foe).num)}" alt="">
      </div>
      <div class="grow">
        <div style="font-weight:700;font-size:15.5px" class="truncate">${h(foe.name)}</div>
        <div class="tiny dim">${fixture.isHome ? 'À domicile' : 'À l’extérieur'} · ${h(foe.leader)} · prestige ${Math.round(foe.prestige)}</div>
        <div class="row wrap" style="gap:4px;margin-top:5px">
          <span class="chip type" style="background:${TYPE_COLOR[foe.type]}">${TYPE_FR[foe.type]}</span>
          <span class="chip">Forme ${h(formString(foe.form))}</span>
        </div>
      </div>
    </div>
    <div class="btn-row" style="margin-top:11px">
      <button class="btn sm" data-act="home:scoutfoe">🔭 Dossier (${known}/${foe.roster.length})</button>
      <button class="btn sm" data-act="nav:tactics">♟️ Préparer</button>
    </div>
  </div>`;
}

function bestOf(arena) {
  const p = arena.roster.slice().sort((a, b) => currentAbility(b) - currentAbility(a))[0];
  return species(p.speciesId);
}

// ---------------------------------------------------------------------------
// Sheets
// ---------------------------------------------------------------------------

export function showDayReport(events) {
  if (!events.length) return;
  sheet(`<h3>Rapport du jour</h3>
    <div style="margin-top:8px">
      ${events.map((e) => `<div class="news-item"><div class="grow small">${h(e)}</div></div>`).join('')}
    </div>
    <div style="height:14px"></div>
    <button class="btn primary block" data-act="close-sheet">Compris</button>`);
}

export function openInbox(s) {
  if (!s.inbox.length && !s.news.length) { toast('Boîte vide'); return; }
  s.news.forEach((n) => { n.read = true; });
  sheet(`
    <h3>Messages</h3>
    ${s.inbox.length ? s.inbox.map(inboxCard).join('') : '<p class="muted small">Aucune décision en attente.</p>'}
    <h3 style="margin-top:18px;font-size:14px" class="dim">Dernières actualités</h3>
    ${s.news.slice(0, 15).map(newsItem).join('') || '<div class="empty">—</div>'}
    <div style="height:10px"></div>
    <button class="btn ghost block" data-act="close-sheet">Fermer</button>`);
}

function inboxCard(item) {
  return `<div class="card tight" style="border-color:var(--line)">
    <div class="small" style="font-weight:700">${h(item.title)}</div>
    <div class="tiny dim" style="margin:2px 0 8px">${h(item.body)}</div>
    <div class="btn-row">
      <button class="btn sm ghost" data-act="inbox:dismiss:${item.id}">Ignorer</button>
      <button class="btn sm primary" data-act="inbox:open:${item.id}">Traiter</button>
    </div>
  </div>`;
}

action('inbox', async (arg) => {
  const [cmd, id] = arg.split(':');
  const s = app.state;
  const item = s.inbox.find((i) => i.id === id);
  if (!item) { closeSheet(); refresh(); return; }
  if (cmd === 'dismiss') {
    s.inbox = s.inbox.filter((i) => i.id !== id);
    persist(); closeSheet(); openInbox(s); return;
  }
  closeSheet();
  if (item.kind === 'learn') return openLearnSheet(s, item);
  if (item.kind === 'evolve') return openEvolveSheet(s, item);
  if (item.kind === 'contract') return openContractSheet(s, item);
});

function dropInbox(s, id) { s.inbox = s.inbox.filter((i) => i.id !== id); }

export function openLearnSheet(s, item) {
  const p = pokemonByUid(s, item.uid);
  if (!p) { dropInbox(s, item.id); refresh(); return; }
  const mv = getMove(item.moveId);
  sheet(`
    <h3>${h(displayName(p))} apprend ${h(mv.nameFr)}</h3>
    <p class="muted small">${h(mv.textFr || mv.shortDesc)}</p>
    <div class="card tight" style="margin-top:10px">
      <div class="row between small">
        <span class="chip type" style="background:${TYPE_COLOR[mv.type]}">${TYPE_FR[mv.type]}</span>
        <span class="mono">${mv.power || '—'} PUI</span>
        <span class="mono">${mv.accuracy === true ? '—' : mv.accuracy + '%'}</span>
        <span class="mono">${mv.pp} PP</span>
      </div>
    </div>
    <p class="tiny dim" style="margin-top:12px">Choisis la capacité à oublier :</p>
    ${p.moves.map((slot, i) => {
      const m = getMove(slot.id);
      return `<button class="mon" data-act="learn:${item.id}:${i}" style="width:100%">
        <div class="grow">
          <div class="name">${h(m.nameFr)}</div>
          <div class="meta">${TYPE_FR[m.type]} · ${m.power || '—'} puissance · ${m.pp} PP</div>
        </div>
        <span class="dim">✕</span>
      </button>`;
    }).join('')}
    <div style="height:8px"></div>
    <button class="btn ghost block" data-act="learn:${item.id}:skip">Ne pas apprendre</button>`);
}

action('learn', (arg) => {
  const [id, slot] = arg.split(':');
  const s = app.state;
  const item = s.inbox.find((i) => i.id === id);
  if (!item) { closeSheet(); return; }
  const p = pokemonByUid(s, item.uid);
  if (slot !== 'skip' && p) {
    const res = teachMove(p, item.moveId, Number(slot));
    if (!res.ok) { toast(res.reason); return; }
    restorePP(p);
    toast(`${displayName(p)} apprend ${getMove(item.moveId).nameFr}`);
  }
  dropInbox(s, id);
  persist(); closeSheet(); refresh();
});

export function openEvolveSheet(s, item) {
  const p = pokemonByUid(s, item.uid);
  if (!p) { dropInbox(s, item.id); refresh(); return; }
  const from = species(p.speciesId), to = species(item.to);
  const diff = (k) => to.base[k] - from.base[k];
  const rows = [['hp', 'PV'], ['atk', 'Attaque'], ['def', 'Défense'], ['spc', 'Spécial'], ['spe', 'Vitesse']];
  return sheet(`
    <h3>Évolution</h3>
    <div class="row" style="justify-content:center;gap:14px;margin:10px 0">
      <div class="center"><img class="sprite lg" src="${sprite(from.num)}" alt=""><div class="tiny">${h(from.nameFr)}</div></div>
      <div class="accent" style="font-size:22px">→</div>
      <div class="center"><img class="sprite lg" src="${sprite(to.num)}" alt=""><div class="tiny">${h(to.nameFr)}</div></div>
    </div>
    <div class="card tight">
      ${rows.map(([k, lbl]) => {
        const d = diff(k);
        return `<div class="kv"><span class="k">${lbl}</span>
          <span class="v">${from.base[k]} → ${to.base[k]}
          <span class="${d > 0 ? 'good' : d < 0 ? 'bad' : 'dim'}">(${d > 0 ? '+' : ''}${d})</span></span></div>`;
      }).join('')}
      <div class="kv"><span class="k">Types</span><span class="v">${from.types.map((t) => TYPE_FR[t]).join('/')} → ${to.types.map((t) => TYPE_FR[t]).join('/')}</span></div>
    </div>
    <p class="tiny dim" style="margin-top:10px">
      Évoluer maintenant fige la progression de capacités de la pré-évolution : certaines attaques
      s'apprennent plus tôt sous la forme actuelle. Retarder est une vraie option.
    </p>
    <div class="btn-row" style="margin-top:12px">
      <button class="btn ghost" data-act="evo:${item.id}:no">Plus tard</button>
      <button class="btn primary" data-act="evo:${item.id}:yes">Faire évoluer</button>
    </div>`);
}

action('evo', (arg) => {
  const [id, answer] = arg.split(':');
  const s = app.state;
  const item = s.inbox.find((i) => i.id === id);
  if (!item) { closeSheet(); return; }
  if (answer === 'yes') {
    const p = pokemonByUid(s, item.uid);
    if (p) {
      const r = evolve(p, item.to, s.day);
      toast(`${r.from} évolue en ${r.to} !`);
    }
  }
  dropInbox(s, id);
  persist(); closeSheet(); refresh();
});

export function openContractSheet(s, item) {
  const p = pokemonByUid(s, item.uid);
  if (!p) { dropInbox(s, item.id); refresh(); return; }
  const ask = suggestedWage(p);
  return sheet(`
    <h3>Prolongation — ${h(displayName(p))}</h3>
    <div class="kv"><span class="k">Salaire actuel</span><span class="v">${money(p.contract.wage)}/sem.</span></div>
    <div class="kv"><span class="k">Demande</span><span class="v">${money(ask)}/sem.</span></div>
    <div class="kv"><span class="k">Moral</span><span class="v">${Math.round(p.morale)}/100</span></div>
    <div class="kv"><span class="k">Note actuelle</span><span class="v">${currentAbility(p)}</span></div>
    <p class="tiny dim" style="margin-top:10px">Sans prolongation, il quitte l'arène à l'expiration.</p>
    <div class="btn-row" style="margin-top:12px">
      <button class="btn ghost" data-act="contract:${item.id}:no">Laisser filer</button>
      <button class="btn primary" data-act="contract:${item.id}:yes">Prolonger 2 saisons</button>
    </div>`);
}

action('contract', (arg) => {
  const [id, answer] = arg.split(':');
  const s = app.state;
  const item = s.inbox.find((i) => i.id === id);
  if (!item) { closeSheet(); return; }
  if (answer === 'yes') {
    const p = pokemonByUid(s, item.uid);
    if (p) {
      p.contract.wage = suggestedWage(p);
      p.contract.weeksLeft = 44;
      p.morale = Math.min(100, p.morale + 10);
      toast(`${displayName(p)} prolonge.`);
    }
  }
  dropInbox(s, id);
  persist(); closeSheet(); refresh();
});

action('home', (what) => {
  const s = app.state;
  if (what === 'scoutfoe') {
    const fixture = nextMatch(s);
    if (!fixture) return;
    showOpponentDossier(fixture.opponent);
  }
});

export function showOpponentDossier(foe) {
  const list = foe.roster.slice().sort((a, b) => currentAbility(b) - currentAbility(a));
  sheet(`
    <h3>${h(foe.name)}</h3>
    <p class="muted small">Spécialité ${TYPE_FR[foe.type]} · ${h(foe.leader)} · prestige ${Math.round(foe.prestige)}</p>
    <p class="tiny dim">Ce que la cellule de scouting a réuni. Recrute un analyste pour tout révéler.</p>
    ${list.map((p) => {
      const sp = species(p.speciesId);
      const known = p.scouting >= 0.6;
      return `<div class="mon">
        <img class="sprite sm" src="${sprite(sp.num)}" alt="">
        <div class="grow">
          <div class="name">${h(known ? displayName(p) : '???')}</div>
          <div class="meta">${known ? `N.${p.level} · ` : ''}${sp.types.map((t) => TYPE_FR[t]).join('/')}</div>
        </div>
        <div class="right tiny dim">${known ? `${p.moves.slice(0, 2).map((m) => getMove(m.id).nameFr).join('<br>')}` : 'Non scouté'}</div>
      </div>`;
    }).join('')}
    <div style="height:8px"></div>
    <button class="btn ghost block" data-act="close-sheet">Fermer</button>`);
}
