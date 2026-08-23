import { h, sheet, closeSheet } from '../dom.js';
import { action } from '../actions.js';
import { app, refresh } from '../app.js';
import { playerArena, playerLeague, arenaById, seasonDay } from '../../game/state.js';
import { standings, matchdayDay, MATCHDAYS } from '../../game/league.js';
import { TYPE_FR, TYPE_COLOR } from '../../core/types.js';
import { formString, dayLabel } from '../format.js';
import { currentAbility } from '../../core/pokemon.js';
import { showOpponentDossier } from './home.js';

const ui = { tab: 'table', div: null, round: null };

export function header(s) {
  const a = playerArena(s);
  return { title: 'Compétitions', sub: `Division ${a.division} · saison ${s.season}` };
}

export function view(s) {
  const arena = playerArena(s);
  if (ui.div === null) ui.div = arena.division;
  const tabs = { table: 'Classement', fixtures: 'Calendrier', cup: 'Coupe', history: 'Palmarès' };
  return `
    <div class="seg" style="margin-bottom:10px">
      ${Object.entries(tabs).map(([k, v]) => `<button class="${ui.tab === k ? 'on' : ''}" data-act="lg:tab:${k}">${v}</button>`).join('')}
    </div>
    ${ui.tab === 'table' ? tableView(s) : ''}
    ${ui.tab === 'fixtures' ? fixturesView(s) : ''}
    ${ui.tab === 'cup' ? cupView(s) : ''}
    ${ui.tab === 'history' ? historyView(s) : ''}`;
}

function divSwitch() {
  return `<div class="seg" style="margin-bottom:10px">
    <button class="${ui.div === 1 ? 'on' : ''}" data-act="lg:div:1">Division 1</button>
    <button class="${ui.div === 2 ? 'on' : ''}" data-act="lg:div:2">Division 2</button>
  </div>`;
}

function tableView(s) {
  const arena = playerArena(s);
  const league = s.leagues[ui.div];
  const rows = standings(league.table);
  return `${divSwitch()}
    <div class="card tight scroll-x">
      <table class="grid">
        <thead><tr><th>#</th><th style="text-align:left">Arène</th><th>J</th><th>V</th><th>N</th><th>D</th><th>Diff</th><th>Pts</th></tr></thead>
        <tbody>
        ${rows.map((r, i) => {
          const a = arenaById(s, r.teamId);
          const promo = ui.div === 2 && i < 2, releg = ui.div === 1 && i >= rows.length - 2;
          return `<tr class="${a.isPlayer ? 'me' : ''}">
            <td style="color:${promo ? 'var(--good)' : releg ? 'var(--bad)' : 'var(--fg-3)'}">${i + 1}</td>
            <td style="text-align:left"><button data-act="lg:team:${a.id}" style="text-align:left">
              <span class="truncate" style="display:inline-block;max-width:34vw;font-weight:${a.isPlayer ? 700 : 500}">${h(a.name)}</span></button></td>
            <td>${r.played}</td><td>${r.won}</td><td>${r.drawn}</td><td>${r.lost}</td>
            <td>${r.konFor - r.konAgainst > 0 ? '+' : ''}${r.konFor - r.konAgainst}</td>
            <td style="font-weight:800">${r.points}</td>
          </tr>`;
        }).join('')}
        </tbody>
      </table>
    </div>
    <p class="tiny dim">Départage : points, puis différence de Pokémon encore debout, puis Pokémon « pour ».
    Les deux premiers de D2 montent, les deux derniers de D1 descendent.</p>`;
}

function fixturesView(s) {
  const arena = playerArena(s);
  const league = s.leagues[ui.div];
  const sd = seasonDay(s.day);
  const current = ui.round ?? Math.max(1, Math.min(MATCHDAYS, league.fixtures.findIndex((_, i) => matchdayDay(i + 1) >= sd) + 1 || MATCHDAYS));
  const fixtures = league.fixtures[current - 1] || [];
  const played = matchdayDay(current) < sd;
  return `${divSwitch()}
    <div class="row between" style="margin-bottom:8px">
      <button class="btn sm" data-act="lg:round:${Math.max(1, current - 1)}">‹</button>
      <div class="center"><div style="font-weight:700">Journée ${current}</div>
        <div class="tiny dim">Jour ${matchdayDay(current)}${played ? ' · jouée' : ''}</div></div>
      <button class="btn sm" data-act="lg:round:${Math.min(MATCHDAYS, current + 1)}">›</button>
    </div>
    <div class="card tight">
      ${fixtures.map((f) => {
        const home = arenaById(s, f.home), away = arenaById(s, f.away);
        const involved = home.isPlayer || away.isPlayer;
        return `<div class="kv" style="${involved ? 'background:rgba(255,203,61,.07);margin:0 -8px;padding:7px 8px;border-radius:6px' : ''}">
          <span class="k truncate" style="max-width:40vw;${home.isPlayer ? 'color:var(--fg);font-weight:700' : ''}">${h(home.name)}</span>
          <span class="v tiny dim">vs</span>
          <span class="v truncate" style="max-width:40vw;text-align:right;${away.isPlayer ? 'color:var(--fg)' : 'font-weight:400;color:var(--fg-2)'}">${h(away.name)}</span>
        </div>`;
      }).join('')}
    </div>`;
}

function cupView(s) {
  const cup = s.cup;
  return `
    <div class="card tight">
      <h2>Coupe de Kanto</h2>
      <p class="tiny dim">Seize arènes tirées au sort, élimination directe. Aucun match nul : en cas d'égalité,
      c'est la belle.</p>
      ${cup.winner ? `<div class="kv"><span class="k">Vainqueur</span><span class="v accent">${h(arenaById(s, cup.winner).name)}</span></div>` : ''}
    </div>
    ${cup.rounds.map((r) => `
      <div class="card tight">
        <div class="row between" style="margin-bottom:6px">
          <span style="font-weight:700">${h(r.name)}</span>
          <span class="tiny dim">Jour ${r.day}${r.done ? ' · terminé' : ''}</span>
        </div>
        ${r.ties.length ? r.ties.map((t) => {
          const home = arenaById(s, t.home), away = arenaById(s, t.away);
          if (!home || !away) return '';
          const w = t.result ? (t.result.winner === 'home' ? home.id : away.id) : null;
          return `<div class="kv">
            <span class="k truncate" style="max-width:38vw;${w === home.id ? 'color:var(--good);font-weight:650' : ''}">${h(home.name)}</span>
            <span class="v tiny dim">${t.result ? `${t.result.homeRemaining ?? ''}–${t.result.awayRemaining ?? ''}` : 'vs'}</span>
            <span class="v truncate" style="max-width:38vw;text-align:right;${w === away.id ? 'color:var(--good);font-weight:650' : 'font-weight:400'}">${h(away.name)}</span>
          </div>`;
        }).join('') : '<div class="tiny dim">Tirage à venir.</div>'}
      </div>`).join('')}`;
}

function historyView(s) {
  return `
    <div class="card tight">
      <h2>Carrière de ${h(s.manager.name)}</h2>
      <div class="kv"><span class="k">Victoires</span><span class="v">${s.manager.careerWins}</span></div>
      <div class="kv"><span class="k">Nuls</span><span class="v">${s.manager.careerDraws}</span></div>
      <div class="kv"><span class="k">Défaites</span><span class="v">${s.manager.careerLosses}</span></div>
      <div class="kv"><span class="k">Réputation</span><span class="v">${Math.round(s.manager.reputation)}/100</span></div>
    </div>
    <div class="card tight">
      <h2>Trophées</h2>
      ${s.manager.trophies.length
        ? s.manager.trophies.map((t) => `<div class="kv"><span class="k">Saison ${t.season}</span><span class="v accent">🏆 ${h(t.name)}</span></div>`).join('')
        : '<div class="tiny dim">Aucun pour l’instant.</div>'}
    </div>
    <div class="card tight">
      <h2>Saisons</h2>
      ${s.history.length ? `<div class="scroll-x"><table class="grid">
        <thead><tr><th style="text-align:left">Saison</th><th>Div</th><th>Rang</th><th>Pts</th><th>Coupe</th></tr></thead>
        <tbody>${s.history.map((r) => `<tr><td style="text-align:left">${r.season}</td><td>${r.division}</td>
          <td>${r.position}<sup>e</sup></td><td>${r.points}</td><td>${h(r.cup)}</td></tr>`).join('')}</tbody>
      </table></div>` : '<div class="tiny dim">Première saison en cours.</div>'}
    </div>`;
}

action('lg', (arg) => {
  const [cmd, value] = arg.split(':');
  if (cmd === 'tab') { ui.tab = value; ui.round = null; }
  if (cmd === 'div') { ui.div = Number(value); ui.round = null; }
  if (cmd === 'round') ui.round = Number(value);
  if (cmd === 'team') { showOpponentDossier(arenaById(app.state, value)); return; }
  refresh();
});

/** End-of-season report, shown when the calendar rolls over. */
export function showSeasonReview(s, summary) {
  const arena = playerArena(s);
  const verdicts = {
    excellent: ['Objectif largement dépassé', 'good'],
    conforme: ['Objectif rempli', ''],
    decevant: ['Saison décevante', 'warn'],
    echec: ['Échec', 'bad'],
  };
  const [label, tone] = verdicts[summary.verdict] || ['Bilan', ''];
  sheet(`
    <h3>Bilan de la saison ${s.season - 1}</h3>
    <div class="card tight">
      <div class="kv"><span class="k">Division</span><span class="v">${summary.division}</span></div>
      <div class="kv"><span class="k">Classement final</span><span class="v">${summary.position}<sup>e</sup> (attendu ${summary.expected}<sup>e</sup>)</span></div>
      <div class="kv"><span class="k">Verdict du conseil</span><span class="v ${tone}">${label}</span></div>
      <div class="kv"><span class="k">Confiance</span><span class="v">${Math.round(s.board.confidence)}/100</span></div>
    </div>
    <div class="card tight">
      <h2>Mouvements</h2>
      <div class="kv"><span class="k">Champion D1</span><span class="v truncate" style="max-width:52vw">${h(summary.champion[1]?.name || '—')}</span></div>
      <div class="kv"><span class="k">Champion D2</span><span class="v truncate" style="max-width:52vw">${h(summary.champion[2]?.name || '—')}</span></div>
      <div class="kv"><span class="k">Promus</span><span class="v small truncate" style="max-width:52vw">${summary.promoted.map((a) => h(a.name)).join(', ')}</span></div>
      <div class="kv"><span class="k">Relégués</span><span class="v small truncate" style="max-width:52vw">${summary.relegated.map((a) => h(a.name)).join(', ')}</span></div>
    </div>
    <p class="tiny dim">Nouveau budget de transfert : les rivaux se sont renforcés eux aussi.</p>
    <button class="btn primary block" style="margin-top:12px" data-act="close-sheet">Attaquer la saison ${s.season}</button>`);
}
