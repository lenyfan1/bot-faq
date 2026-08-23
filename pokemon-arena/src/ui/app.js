/**
 * Application shell: owns the career state, the route, and the single
 * delegated event listener every screen hooks into.
 */
import { h, qs, toast, closeSheet, isSheetOpen } from './dom.js';
import { action, installDelegation } from './actions.js';
import {
  newGame, loadGame, saveGame, hasSave, deleteSave, playerArena, nextMatch,
  arenaById, seasonDay, fmtMoney,
} from '../game/state.js';
import { advanceDay, endSeason } from '../game/sim.js';
import { dayLabel } from './format.js';

import * as HomeScreen from './screens/home.js';
import * as SquadScreen from './screens/squad.js';
import * as TacticsScreen from './screens/tactics.js';
import * as TransfersScreen from './screens/transfers.js';
import * as LeagueScreen from './screens/league.js';
import * as ClubScreen from './screens/club.js';
import * as MatchScreen from './screens/match.js';
import * as NewGameScreen from './screens/newgame.js';

export const SCREENS = {
  home: HomeScreen,
  squad: SquadScreen,
  tactics: TacticsScreen,
  transfers: TransfersScreen,
  league: LeagueScreen,
  club: ClubScreen,
};

const NAV = [
  { id: 'home', ico: '🏠', label: 'Bureau' },
  { id: 'squad', ico: '📋', label: 'Effectif' },
  { id: 'tactics', ico: '♟️', label: 'Tactique' },
  { id: 'transfers', ico: '🔁', label: 'Transferts' },
  { id: 'league', ico: '🏆', label: 'Ligue' },
];

export { action };

export const app = {
  state: null,
  route: 'home',
  params: {},
  mode: 'menu',        // 'menu' | 'game' | 'match'
  busy: false,
};

const root = () => qs('#app');

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

export function render() {
  if (app.mode === 'match') { MatchScreen.render(root()); return; }
  if (app.mode === 'menu') { root().innerHTML = NewGameScreen.view(app); return; }

  const screen = SCREENS[app.route] || SCREENS.home;
  const s = app.state;
  const arena = playerArena(s);
  const head = screen.header ? screen.header(s, app) : { title: arena.name, sub: dayLabel(s.day) };
  const unread = s.inbox.length + s.news.filter((n) => !n.read).length;

  root().innerHTML = `
    <header class="topbar">
      <div class="grow">
        <h1>${h(head.title)}</h1>
        <span class="sub">${h(head.sub || '')}</span>
      </div>
      <button class="icon-btn ${unread ? 'badge-dot' : ''}" data-act="open:inbox" aria-label="Messages">✉️</button>
      <button class="icon-btn" data-act="open:menu" aria-label="Menu">☰</button>
    </header>
    <main>${screen.view(s, app)}</main>
    <nav class="nav">
      ${NAV.map((n) => `<button class="${app.route === n.id ? 'on' : ''}" data-act="nav:${n.id}">
        <span class="ico">${n.ico}</span><span>${n.label}</span></button>`).join('')}
    </nav>`;
  if (screen.afterRender) screen.afterRender(s, app);
}

export function go(route, params = {}) {
  app.route = route;
  app.params = params;
  closeSheet();
  render();
  window.scrollTo(0, 0);
}

export function refresh() { render(); }

export function persist() {
  if (app.state && app.state.settings.autoSave) saveGame(app.state);
}

// ---------------------------------------------------------------------------
// Day advance
// ---------------------------------------------------------------------------

/**
 * Advance the calendar until something needs the manager: a match, the end of
 * the season, or the sack. `days` caps how far a single tap can jump.
 */
export async function advance(days = 1) {
  if (app.busy) return;
  app.busy = true;
  const s = app.state;
  const collected = [];
  let stopReason = null;
  for (let i = 0; i < days; i++) {
    const { stop, events } = advanceDay(s);
    collected.push(...events);
    if (stop) { stopReason = stop; break; }
    if (s.inbox.length) break;         // a decision is waiting
  }
  app.busy = false;
  persist();

  if (stopReason === 'match') {
    MatchScreen.open(app, s);
    return;
  }
  if (stopReason === 'season-end') {
    showSeasonEnd();
    return;
  }
  if (stopReason === 'sacked') {
    showSacked();
    return;
  }
  render();
  if (collected.length) HomeScreen.showDayReport(collected);
}

function showSeasonEnd() {
  const s = app.state;
  const summary = endSeason(s);
  persist();
  app.route = 'home';
  render();
  LeagueScreen.showSeasonReview(s, summary);
  if (summary.sacked) setTimeout(showSacked, 400);
}

function showSacked() {
  const s = app.state;
  import('./dom.js').then(({ sheet }) => {
    sheet(`<h3>Fin de mission</h3>
      <p class="muted small">Le conseil d'administration a mis fin à ton contrat après ${s.season} saison(s).
      Bilan : ${s.manager.careerWins} victoires, ${s.manager.careerDraws} nuls, ${s.manager.careerLosses} défaites.</p>
      <div class="btn-row" style="margin-top:16px">
        <button class="btn danger block" data-act="career:end">Quitter</button>
      </div>`);
  });
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

action('nav', (id) => go(id));
action('advance', () => advance(1));
action('advance-week', () => advance(7));
action('close-sheet', () => closeSheet());

action('open', (what) => {
  if (what === 'inbox') HomeScreen.openInbox(app.state);
  if (what === 'menu') openMainMenu();
});

action('career:end', () => {
  deleteSave();
  app.state = null;
  app.mode = 'menu';
  render();
});

function openMainMenu() {
  import('./dom.js').then(({ sheet }) => {
    const s = app.state;
    sheet(`
      <h3>Menu</h3>
      <div class="kv"><span class="k">Saison</span><span class="v">${s.season}</span></div>
      <div class="kv"><span class="k">Jour</span><span class="v">${dayLabel(s.day)}</span></div>
      <div class="kv"><span class="k">Sauvegarde auto</span><span class="v">${s.settings.autoSave ? 'activée' : 'désactivée'}</span></div>
      <div style="height:12px"></div>
      <button class="btn block" data-act="menu:save">💾 Sauvegarder maintenant</button>
      <div style="height:8px"></div>
      <button class="btn block" data-act="menu:toggleautosave">🔁 Basculer la sauvegarde auto</button>
      <div style="height:8px"></div>
      <button class="btn block" data-act="menu:club">🏟️ Club, staff & finances</button>
      <div style="height:8px"></div>
      <button class="btn block danger" data-act="menu:quit">⏏️ Quitter la carrière</button>`);
  });
}

action('menu', async (what) => {
  const s = app.state;
  if (what === 'save') { saveGame(s); toast('Partie sauvegardée'); closeSheet(); }
  if (what === 'toggleautosave') {
    s.settings.autoSave = !s.settings.autoSave;
    toast(s.settings.autoSave ? 'Sauvegarde auto activée' : 'Sauvegarde auto désactivée');
    closeSheet();
  }
  if (what === 'club') { closeSheet(); go('club'); }
  if (what === 'quit') {
    const { confirmSheet } = await import('./dom.js');
    closeSheet();
    if (await confirmSheet({ title: 'Quitter la carrière ?', body: 'La sauvegarde est conservée.', confirm: 'Quitter' })) {
      saveGame(s);
      app.state = null; app.mode = 'menu'; render();
    }
  }
});

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

installDelegation();

export function startNewGame(opts) {
  app.state = newGame(opts);
  app.mode = 'game';
  app.route = 'home';
  saveGame(app.state);
  render();
}

export function continueGame() {
  const s = loadGame();
  if (!s) { toast('Aucune sauvegarde'); return; }
  app.state = s;
  app.mode = 'game';
  app.route = 'home';
  render();
}

app.mode = 'menu';
app.hasSave = hasSave();
render();

// The single-file build has no sibling sw.js to register, and the whole app is
// already inlined there, so offline support is only wired up for the served build.
const SINGLE_FILE = typeof __SINGLE_FILE__ !== 'undefined' && __SINGLE_FILE__;
if (!SINGLE_FILE && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* offline support is optional */ });
  });
}
