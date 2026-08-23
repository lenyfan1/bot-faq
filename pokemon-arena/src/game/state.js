/**
 * Career state: creation, persistence and the small selectors every screen
 * needs. The save is a plain JSON object with a version number so old saves
 * can be migrated rather than thrown away.
 */
import { RNG } from '../core/rng.js';
import { createPokemon, suggestedWage, currentAbility, resetUidCounter, currentUid, displayName } from '../core/pokemon.js';
import { species } from '../core/dex.js';
import {
  ARENA_BLUEPRINTS, buildSquad, generateStaffCandidate, randomPersonName,
} from './world.js';
import {
  buildFixtures, emptyTableRow, TEAMS_PER_DIVISION, MATCHDAYS, matchdayDay,
  SEASON_LENGTH, CUP_ROUNDS, buildCupBracket,
} from './league.js';

export const SAVE_VERSION = 3;
export const SAVE_KEY = 'kanto-arena-manager:save';
export const SETTINGS_KEY = 'kanto-arena-manager:settings';

export const DIFFICULTIES = {
  facile:   { label: 'Recrue',   aiSkill: 0.45, budget: 1.6,  boardPatience: 1.6 },
  normal:   { label: 'Champion', aiSkill: 0.72, budget: 1.0,  boardPatience: 1.0 },
  difficile:{ label: 'Maître',   aiSkill: 0.9,  budget: 0.65, boardPatience: 0.6 },
};

/**
 * @param {object} o
 * @param {string} o.managerName
 * @param {string} o.arenaName
 * @param {string} o.type      signature type
 * @param {string} o.difficulty
 * @param {string|number} o.seed
 */
export function newGame({ managerName, arenaName, type, difficulty = 'normal', seed = Date.now() }) {
  resetUidCounter(1);
  const rng = new RNG(seed);
  const diff = DIFFICULTIES[difficulty] || DIFFICULTIES.normal;

  // The player takes over a struggling Division 2 arena.
  const player = {
    id: 'player',
    name: arenaName,
    city: 'Votre ville',
    type,
    leader: managerName,
    prestige: 38,
    division: 2,
    isPlayer: true,
    roster: buildSquad({ type, prestige: 34, size: 8, rng, division: 2 }),
    staff: [],
    facilities: { training: 1, medical: 1, scouting: 1, stadium: 1, lab: 1 },
    form: [],
    tactics: {
      mentality: 'equilibre',
      leadOrder: [],
      instructions: {},
      switchPolicy: 'auto',
      autoPlay: false,
    },
  };
  for (const p of player.roster) {
    p.scouting = 1;
    p.contract = { wage: suggestedWage(p), weeksLeft: rng.int(30, 90), joinedOn: 0 };
    p.morale = 48 + rng.int(0, 18);
  }
  player.tactics.leadOrder = player.roster.slice(0, 6).map((p) => p.uid);

  // The other nineteen arenas.
  const arenas = [player];
  for (const bp of ARENA_BLUEPRINTS) {
    arenas.push({
      id: bp.id,
      name: bp.name,
      city: bp.city,
      type: bp.type,
      leader: bp.leader,
      prestige: bp.prestige,
      division: bp.div,
      isPlayer: false,
      roster: buildSquad({ type: bp.type, prestige: bp.prestige, rng, division: bp.div }),
      staff: [],
      facilities: { training: 2, medical: 2, scouting: 2, stadium: 2, lab: 2 },
      form: [],
      tactics: { mentality: 'equilibre', leadOrder: [], instructions: {} },
    });
  }
  // Twenty blueprints + the player is twenty-one, so the weakest D2 arena
  // makes way; the player takes its licence.
  const d2 = arenas.filter((a) => a.division === 2 && !a.isPlayer)
    .sort((a, b) => a.prestige - b.prestige);
  const demoted = d2[0];
  arenas.splice(arenas.indexOf(demoted), 1);

  const state = {
    version: SAVE_VERSION,
    seed: String(seed),
    rngState: rng.export(),
    uidCounter: currentUid(),
    createdAt: Date.now(),
    difficulty,
    day: 1,
    season: 1,
    manager: {
      name: managerName,
      reputation: 30,
      careerWins: 0, careerLosses: 0, careerDraws: 0,
      trophies: [],
    },
    arenas,
    leagues: {},
    cup: null,
    finances: {
      balance: Math.round(180000 * diff.budget),
      transferBudget: Math.round(120000 * diff.budget),
      wageBudget: Math.round(9000 * diff.budget),
      sponsorWeekly: 14000,
      ledger: [],
    },
    inventory: { stones: {}, machines: {}, medicine: {} },
    market: { listings: [], staffCandidates: [], lastRefreshDay: 0, scoutAssignments: [] },
    board: {
      expectation: 'maintien',
      confidence: 62,
      messages: [],
    },
    news: [],
    inbox: [],
    history: [],
    pendingMatch: null,
    lastResult: null,
    settings: { speed: 'normal', autoSave: true },
  };

  buildSeason(state, rng);
  for (let i = 0; i < 8; i++) state.market.staffCandidates.push(generateStaffCandidate(rng, 45));
  pushNews(state, 'board', `${managerName} prend les rênes de ${arenaName}.`,
    `Le conseil attend un maintien confortable en Division 2 pour cette première saison. Budget de transfert : ${fmtMoney(state.finances.transferBudget)}.`);
  return state;
}

/** Fixtures, tables and cup bracket for the current season. */
export function buildSeason(state, rng) {
  state.leagues = {};
  for (const div of [1, 2]) {
    const teams = state.arenas.filter((a) => a.division === div).map((a) => a.id);
    const fixtures = buildFixtures(teams, rng);
    const table = {};
    for (const id of teams) table[id] = emptyTableRow(id);
    state.leagues[div] = { teams, fixtures, table, round: 0 };
  }
  // Cup: sixteen arenas drawn from both divisions.
  const pool = rng.shuffle(state.arenas.map((a) => a.id)).slice(0, 16);
  state.cup = {
    entrants: pool,
    rounds: CUP_ROUNDS.map((r) => ({ ...r, ties: [], done: false })),
    eliminated: [],
    winner: null,
  };
  state.cup.rounds[0].ties = buildCupBracket(pool, rng).map((t) => ({ ...t, result: null }));
}

// ---------------------------------------------------------------------------
// Selectors
// ---------------------------------------------------------------------------

export function playerArena(state) { return state.arenas.find((a) => a.isPlayer); }
export function arenaById(state, id) { return state.arenas.find((a) => a.id === id); }
export function playerLeague(state) { return state.leagues[playerArena(state).division]; }

export function pokemonByUid(state, uid) {
  for (const a of state.arenas) {
    const p = a.roster.find((x) => x.uid === uid);
    if (p) return p;
  }
  return state.market.listings.map((l) => l.pokemon).find((x) => x.uid === uid) || null;
}

/** The six Pokémon that will actually start the next match, in order. */
export function startingSix(state) {
  const arena = playerArena(state);
  const order = arena.tactics.leadOrder || [];
  const byUid = new Map(arena.roster.map((p) => [p.uid, p]));
  const six = [];
  for (const uid of order) {
    const p = byUid.get(uid);
    if (p && !p.injury) six.push(p);
    if (six.length === 6) break;
  }
  if (six.length < 6) {
    const rest = arena.roster
      .filter((p) => !six.includes(p) && !p.injury)
      .sort((a, b) => currentAbility(b) - currentAbility(a));
    for (const p of rest) { six.push(p); if (six.length === 6) break; }
  }
  if (!six.length) {
    // An injury crisis can wipe out every fit Pokémon. Fielding nobody is not a
    // legal state for the engine, so the least injured player takes the field.
    const emergency = arena.roster.slice()
      .sort((a, b) => (a.injury?.daysLeft || 0) - (b.injury?.daysLeft || 0));
    six.push(...emergency.slice(0, 6));
  }
  return six;
}

export function seasonDay(state) { return ((state.day - 1) % SEASON_LENGTH) + 1; }

export function nextFixture(state) {
  const arena = playerArena(state);
  const league = playerLeague(state);
  const sd = seasonDay(state);
  for (let r = 0; r < MATCHDAYS; r++) {
    const day = matchdayDay(r + 1);
    if (day < sd) continue;
    const pair = league.fixtures[r].find((f) => f.home === arena.id || f.away === arena.id);
    if (!pair) continue;
    return {
      round: r + 1, day, home: pair.home, away: pair.away,
      isHome: pair.home === arena.id,
      opponent: arenaById(state, pair.home === arena.id ? pair.away : pair.home),
      daysAway: day - sd,
      competition: 'league',
    };
  }
  return null;
}

export function nextCupTie(state) {
  const arena = playerArena(state);
  const sd = seasonDay(state);
  for (const round of state.cup.rounds) {
    if (round.done || round.day < sd) continue;
    const tie = round.ties.find((t) => t.home === arena.id || t.away === arena.id);
    if (!tie) continue;
    return {
      round: round.name, day: round.day, home: tie.home, away: tie.away,
      isHome: tie.home === arena.id,
      opponent: arenaById(state, tie.home === arena.id ? tie.away : tie.home),
      daysAway: round.day - sd,
      competition: 'cup',
    };
  }
  return null;
}

/** The very next competitive fixture, league or cup. */
export function nextMatch(state) {
  const a = nextFixture(state), b = nextCupTie(state);
  if (!a) return b;
  if (!b) return a;
  return b.daysAway < a.daysAway ? b : a;
}

export function weeklyWageBill(state) {
  const arena = playerArena(state);
  const mons = arena.roster.reduce((sum, p) => sum + (p.contract?.wage || 0), 0);
  const staff = arena.staff.reduce((sum, s) => sum + s.wage, 0);
  return mons + staff;
}

// ---------------------------------------------------------------------------
// News & persistence
// ---------------------------------------------------------------------------

export function pushNews(state, kind, title, body = '', extra = {}) {
  state.news.unshift({ id: `n${state.day}_${state.news.length}`, day: state.day, kind, title, body, read: false, ...extra });
  if (state.news.length > 200) state.news.length = 200;
}

export function fmtMoney(n) {
  const v = Math.round(n);
  return `${v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('fr-FR')} ₽`;
}

export function saveGame(state) {
  try {
    state.uidCounter = currentUid();
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    return true;
  } catch (e) {
    console.error('Sauvegarde impossible', e);
    return false;
  }
}

export function hasSave() {
  try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; }
}

export function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const state = migrate(JSON.parse(raw));
    resetUidCounter(state.uidCounter || 1);
    return state;
  } catch (e) {
    console.error('Chargement impossible', e);
    return null;
  }
}

export function deleteSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
}

/** Bring an older save up to the current shape rather than discarding it. */
function migrate(state) {
  if (!state.version || state.version > SAVE_VERSION) return state;
  if (state.version < 2) {
    state.inbox ||= [];
    state.market.scoutAssignments ||= [];
    state.version = 2;
  }
  if (state.version < 3) {
    for (const a of state.arenas) {
      a.tactics ||= { mentality: 'equilibre', leadOrder: [], instructions: {} };
      a.tactics.switchPolicy ||= 'auto';
      for (const p of a.roster) { p.wear ??= 0; p.career ??= p.seasonStats; }
    }
    state.version = 3;
  }
  state.version = SAVE_VERSION;
  return state;
}

/** Rebuild a live RNG positioned exactly where the save left off. */
export function rngFor(state) {
  const rng = new RNG(state.seed);
  if (state.rngState) rng.import(state.rngState);
  return rng;
}
export function commitRng(state, rng) { state.rngState = rng.export(); }

export { SEASON_LENGTH, MATCHDAYS, matchdayDay, TEAMS_PER_DIVISION };
