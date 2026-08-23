/**
 * The simulation loop: one day at a time.
 *
 * Everything a manager does between matches lands here — training, fatigue,
 * injuries, morale, contracts, scouting, the weekly payroll — plus matchday
 * resolution and the season rollover. The player never edits these numbers
 * directly; they set policy and the simulation applies it.
 */
import { RNG } from '../core/rng.js';
import { species } from '../core/dex.js';
import {
  gainExp, gainStatExp, statExpCap, currentAbility, suggestedWage,
  displayName, effectiveCondition, evolutionAvailable, evolve, restorePP,
} from '../core/pokemon.js';
import { expYield } from '../core/stats.js';
import { simulateFixture } from '../battle/match.js';
import { staffBonus, buildSquad, generateStaffCandidate, pickCompetitiveMoveset } from './world.js';
import { facilityUpkeep } from '../data/items.js';
import {
  matchdayDay, MATCHDAYS, SEASON_LENGTH, applyResult, standings, positionOf,
  buildCupBracket,
} from './league.js';
import {
  playerArena, arenaById, playerLeague, seasonDay, pushNews, fmtMoney,
  rngFor, commitRng, startingSix, weeklyWageBill, buildSeason, DIFFICULTIES,
} from './state.js';
import { refreshMarket, tickScouting } from './market.js';

export const INTENSITY = {
  legere:  { label: 'Légère',  gain: 0.55, cost: 3,  risk: 0.35 },
  normale: { label: 'Normale', gain: 1.00, cost: 7,  risk: 1.00 },
  intense: { label: 'Intense', gain: 1.55, cost: 13, risk: 2.30 },
};

export const FOCUS = {
  balanced: { label: 'Polyvalent', stats: ['hp', 'atk', 'def', 'spc', 'spe'], share: 0.34 },
  hp:  { label: 'Endurance', stats: ['hp'],  share: 1 },
  atk: { label: 'Attaque',   stats: ['atk'], share: 1 },
  def: { label: 'Défense',   stats: ['def'], share: 1 },
  spc: { label: 'Spécial',   stats: ['spc'], share: 1 },
  spe: { label: 'Vitesse',   stats: ['spe'], share: 1 },
  repos: { label: 'Repos', stats: [], share: 0 },
};

const INJURIES = [
  { label: 'Contracture', min: 2, max: 5, severity: 1 },
  { label: 'Élongation', min: 4, max: 9, severity: 2 },
  { label: 'Entorse', min: 7, max: 16, severity: 3 },
  { label: 'Déchirure', min: 14, max: 30, severity: 4 },
  { label: 'Fracture de fatigue', min: 25, max: 55, severity: 5 },
];

// ---------------------------------------------------------------------------
// Day advance
// ---------------------------------------------------------------------------

/**
 * Advance a single day.
 * @returns {{ stop: string|null, events: string[] }}  `stop` is 'match',
 *   'season-end', 'sacked' or null; the UI halts on anything non-null.
 */
export function advanceDay(state) {
  const rng = rngFor(state);
  const events = [];
  const arena = playerArena(state);

  state.day++;
  const sd = seasonDay(state);

  // --- daily squad upkeep -------------------------------------------------
  for (const a of state.arenas) {
    for (const p of a.roster) {
      tickInjury(state, a, p, rng, events);
      tickCondition(state, a, p, rng);
    }
  }
  runTraining(state, arena, rng, events);
  tickScouting(state, rng, events);

  // --- weekly cycle -------------------------------------------------------
  if (sd % 7 === 0) {
    weeklyFinances(state, rng, events);
    weeklyMorale(state, rng, events);
    tickContracts(state, rng, events);
    refreshMarket(state, rng);
    if (rng.chance(0.4)) state.market.staffCandidates.push(generateStaffCandidate(rng, arena.prestige));
    while (state.market.staffCandidates.length > 10) state.market.staffCandidates.shift();
  }

  commitRng(state, rng);

  // --- fixtures -----------------------------------------------------------
  const round = leagueRoundOn(sd);
  const cupRound = state.cup.rounds.find((r) => r.day === sd && !r.done);

  if (round) {
    const league = playerLeague(state);
    const tie = league.fixtures[round - 1].find((f) => f.home === arena.id || f.away === arena.id);
    if (tie) {
      state.pendingMatch = { competition: 'league', round, home: tie.home, away: tie.away };
      return { stop: 'match', events };
    }
    resolveLeagueRound(state, round, events);
  }
  if (cupRound) {
    const tie = cupRound.ties.find((t) => (t.home === arena.id || t.away === arena.id) && !t.result);
    if (tie) {
      state.pendingMatch = { competition: 'cup', roundName: cupRound.name, home: tie.home, away: tie.away };
      return { stop: 'match', events };
    }
    resolveCupRound(state, cupRound, events);
  }

  if (sd >= SEASON_LENGTH) return { stop: 'season-end', events };
  if (state.board.confidence <= 0) return { stop: 'sacked', events };
  return { stop: null, events };
}

function leagueRoundOn(sd) {
  for (let r = 1; r <= MATCHDAYS; r++) if (matchdayDay(r) === sd) return r;
  return null;
}

// ---------------------------------------------------------------------------
// Daily ticks
// ---------------------------------------------------------------------------

function tickInjury(state, arena, p, rng, events) {
  if (!p.injury) return;
  const medic = arena.isPlayer ? staffBonus(arena.staff, 'medic') : 0.4;
  const facility = (arena.facilities?.medical || 1);
  const speed = 1 + medic * 0.5 + (facility - 1) * 0.12;
  p.injury.progress = (p.injury.progress || 0) + speed;
  if (p.injury.progress >= p.injury.daysTotal) {
    const label = p.injury.label;
    p.injury = null;
    p.condition = Math.max(35, p.condition);
    p.wear = Math.min(20, p.wear + 0.6);
    if (arena.isPlayer) {
      events.push(`${displayName(p)} est de retour à l'entraînement (${label.toLowerCase()} guérie).`);
      pushNews(state, 'medical', `${displayName(p)} est apte`, `Retour à la compétition après une ${label.toLowerCase()}.`);
    }
  } else {
    p.injury.daysLeft = Math.max(1, Math.ceil(p.injury.daysTotal - p.injury.progress));
  }
}

function tickCondition(state, arena, p, rng) {
  const facility = arena.facilities?.medical || 1;
  const nutrition = arena.isPlayer ? staffBonus(arena.staff, 'coach_hp') : 0.4;
  const base = 5.5 + (facility - 1) * 1.1 + nutrition * 3;
  const pro = (p.traits?.professionalism || 55) / 100;
  const recovery = base * (0.75 + pro * 0.5);
  if (p.injury) {
    p.condition = Math.max(15, p.condition - 0.8);
  } else {
    p.condition = Math.min(100, p.condition + recovery * 0.55);
    p.fatigue = Math.max(0, p.fatigue - 4.5 - nutrition * 3);
  }
}

/** Apply each Pokémon's training programme for the day. */
function runTraining(state, arena, rng, events) {
  const facility = arena.facilities.training;
  const analyst = staffBonus(arena.staff, 'analyst');
  for (const p of arena.roster) {
    if (p.injury) continue;
    const prog = p.training || { focus: 'balanced', intensity: 'normale' };
    const intensity = INTENSITY[prog.intensity] || INTENSITY.normale;
    const focus = FOCUS[prog.focus] || FOCUS.balanced;

    if (prog.focus === 'repos') {
      p.condition = Math.min(100, p.condition + 3.5);
      p.fatigue = Math.max(0, p.fatigue - 7);
      continue;
    }

    // --- stat experience --------------------------------------------------
    const cap = statExpCap(p);
    const det = (p.traits?.determination || 55) / 100;
    const potentialRoom = Math.max(0, 1 - averageStatExp(p) / Math.max(1, cap));
    for (const stat of focus.stats) {
      const coach = staffBonus(arena.staff, `coach_${stat}`);
      const gain = 96 * intensity.gain * focus.share
        * (0.7 + det * 0.6)
        * (1 + coach * 0.85)
        * (1 + (facility - 1) * 0.22)
        * (0.35 + potentialRoom * 0.9);
      p.statExp[stat] = Math.min(cap, p.statExp[stat] + Math.round(gain));
    }

    // --- experience -------------------------------------------------------
    const expGain = Math.round(3.2 * p.level * intensity.gain * (1 + (facility - 1) * 0.18) * (0.8 + analyst * 0.4));
    const report = gainExp(p, expGain);
    if (report.levelsGained && arena.isPlayer) {
      handleLevelUp(state, arena, p, report, rng, events);
    }

    // --- physical cost ----------------------------------------------------
    p.fatigue = Math.min(100, p.fatigue + intensity.cost * 0.55);
    p.condition = Math.max(0, p.condition - intensity.cost * 0.22);

    // --- injury risk ------------------------------------------------------
    const resilience = (p.traits?.resilience || 55) / 100;
    const medical = arena.facilities.medical;
    const tired = effectiveCondition(p) < 45 ? 2.1 : effectiveCondition(p) < 65 ? 1.35 : 1;
    const risk = 0.0032 * intensity.risk * tired * (1.5 - resilience * 0.7) * (1 - (medical - 1) * 0.09);
    if (rng.chance(Math.max(0, risk))) injure(state, arena, p, rng, events, 'entraînement');
  }
}

function averageStatExp(p) {
  const v = Object.values(p.statExp);
  return v.reduce((a, b) => a + b, 0) / v.length;
}

export function injure(state, arena, p, rng, events, cause = 'match') {
  if (p.injury) return;
  const tier = rng.weighted([[0, 40], [1, 28], [2, 18], [3, 10], [4, 4]]);
  const inj = INJURIES[tier];
  const days = rng.int(inj.min, inj.max);
  p.injury = { label: inj.label, severity: inj.severity, daysTotal: days, daysLeft: days, progress: 0, cause };
  p.morale = Math.max(5, p.morale - 6 - inj.severity * 2);
  if (arena.isPlayer) {
    events.push(`⚕️ ${displayName(p)} : ${inj.label.toLowerCase()} (${days} j) à l'${cause}.`);
    pushNews(state, 'medical', `${displayName(p)} blessé`, `${inj.label} contractée à l'${cause}. Indisponible ${days} jours.`);
  }
}

/** Level-ups can unlock moves and evolutions; both need the manager's call. */
function handleLevelUp(state, arena, p, report, rng, events) {
  events.push(`⬆️ ${displayName(p)} passe niveau ${report.to}.`);
  p.morale = Math.min(100, p.morale + 2);
  if (report.learnable.length) {
    for (const m of report.learnable) {
      if (p.moves.length < 4) {
        p.moves.push({ id: m.id, ppUp: 0, pp: 0 });
        restorePP(p);
        events.push(`${displayName(p)} apprend ${moveName(m.id)}.`);
      } else {
        state.inbox.unshift({
          id: `learn_${p.uid}_${m.id}_${state.day}`, kind: 'learn', day: state.day,
          uid: p.uid, moveId: m.id,
          title: `${displayName(p)} peut apprendre ${moveName(m.id)}`,
          body: 'Choisis la capacité à remplacer, ou refuse.',
        });
      }
    }
  }
  const evo = evolutionAvailable(p);
  if (evo && evo.via === 'level' && !state.inbox.some((i) => i.kind === 'evolve' && i.uid === p.uid)) {
    state.inbox.unshift({
      id: `evo_${p.uid}_${state.day}`, kind: 'evolve', day: state.day,
      uid: p.uid, to: evo.to,
      title: `${displayName(p)} peut évoluer`,
      body: `Évoluer en ${species(evo.to).nameFr} augmente ses stats de base, mais retarde l'apprentissage de certaines capacités.`,
    });
  }
}

function moveName(id) {
  // Local import avoidance: the dex is already loaded by the caller's chain.
  return MOVE_NAME_CACHE[id] || id;
}
import MOVES from '../data/moves.gen.js';
const MOVE_NAME_CACHE = Object.fromEntries(MOVES.map((m) => [m.id, m.nameFr]));

// ---------------------------------------------------------------------------
// Weekly ticks
// ---------------------------------------------------------------------------

function weeklyFinances(state, rng, events) {
  const arena = playerArena(state);
  const wages = weeklyWageBill(state);
  const upkeep = Object.values(arena.facilities).reduce((sum, lvl) => sum + facilityUpkeep(lvl), 0);
  const sponsor = state.finances.sponsorWeekly;
  const net = sponsor - wages - upkeep;
  state.finances.balance += net;
  state.finances.ledger.unshift({ day: state.day, label: 'Semaine', sponsor, wages: -wages, upkeep: -upkeep, net });
  if (state.finances.ledger.length > 60) state.finances.ledger.length = 60;
  events.push(`💰 Bilan hebdomadaire : ${fmtMoney(net)} (solde ${fmtMoney(state.finances.balance)}).`);

  if (state.finances.balance < 0) {
    state.board.confidence = Math.max(0, state.board.confidence - 4);
    pushNews(state, 'board', 'Le conseil s’inquiète des finances',
      `Le solde de l'arène est négatif (${fmtMoney(state.finances.balance)}). Réduis la masse salariale ou vends.`);
  }
}

function weeklyMorale(state, rng, events) {
  const arena = playerArena(state);
  const league = playerLeague(state);
  const pos = positionOf(league.table, arena.id);
  const expected = expectedPosition(state);
  for (const p of arena.roster) {
    let drift = 0;
    const played = p.seasonStats.matches;
    const totalMatches = league.table[arena.id].played;
    if (totalMatches >= 3) {
      const share = played / totalMatches;
      const ambition = (p.traits?.determination ?? 55) / 100;
      if (share < 0.25) drift -= 4 + ambition * 5;
      else if (share > 0.7) drift += 2.5;
    }
    if (pos <= expected) drift += 1.6; else drift -= 1.6;
    const fair = suggestedWage(p);
    if (p.contract && p.contract.wage < fair * 0.7) drift -= 2.2;
    if (p.contract && p.contract.wage > fair * 1.3) drift += 1.2;
    if (p.injury) drift -= 1.5;
    drift += ((p.traits?.professionalism || 55) - 50) / 55;
    p.morale = Math.max(1, Math.min(100, p.morale + drift));
    if (p.morale < 22 && rng.chance(0.25)) {
      pushNews(state, 'squad', `${displayName(p)} est mécontent`,
        `Moral au plus bas. Un temps de jeu, une prolongation ou un transfert clarifierait la situation.`);
    }
  }
}

function tickContracts(state, rng, events) {
  const arena = playerArena(state);
  for (const p of arena.roster) {
    if (!p.contract) continue;
    p.contract.weeksLeft--;
    if (p.contract.weeksLeft === 8 && !state.inbox.some((i) => i.kind === 'contract' && i.uid === p.uid)) {
      state.inbox.unshift({
        id: `ct_${p.uid}_${state.day}`, kind: 'contract', day: state.day, uid: p.uid,
        title: `Contrat de ${displayName(p)} : 8 semaines`,
        body: `Prolonger maintenant coûte ${fmtMoney(suggestedWage(p))}/semaine. Sinon, il partira libre.`,
      });
    }
    if (p.contract.weeksLeft <= 0) {
      pushNews(state, 'squad', `${displayName(p)} quitte l’arène`, 'Contrat arrivé à expiration.');
      arena.roster.splice(arena.roster.indexOf(p), 1);
      arena.tactics.leadOrder = arena.tactics.leadOrder.filter((u) => u !== p.uid);
    }
  }
  ensureMinimumSquad(state, rng, events);
}

/**
 * A licensed arena must be able to field six. If departures or injuries take
 * the squad below eight, the board signs emergency cover on a modest wage —
 * the manager keeps the club running, but on the board's terms, not their own.
 */
export function ensureMinimumSquad(state, rng, events = []) {
  const arena = playerArena(state);
  const MINIMUM = 8;
  // Emergency cover is signed near the squad's own level: a Division-1 club
  // that loses a Pokémon should not be handed a rookie six levels off the pace.
  const levels = arena.roster.map((p) => p.level).sort((a, b) => a - b);
  const median = levels.length ? levels[Math.floor(levels.length / 2)] : 20;
  while (arena.roster.length < MINIMUM) {
    const [p] = buildSquad({
      type: arena.type, prestige: Math.max(20, arena.prestige - 14),
      size: 1, rng, day: state.day, division: arena.division,
      levelOverride: Math.max(5, median - 4),
    });
    p.scouting = 1;
    p.contract = { wage: suggestedWage(p), weeksLeft: 52, joinedOn: state.day };
    p.training = { focus: 'balanced', intensity: 'normale' };
    arena.roster.push(p);
    events.push(`📄 Le conseil engage ${displayName(p)} en renfort d'urgence.`);
    pushNews(state, 'board', `Renfort imposé : ${displayName(p)}`,
      "L'effectif était trop court pour honorer le calendrier. Le conseil a signé un joueur à ta place.");
  }
}

// ---------------------------------------------------------------------------
// Matchday
// ---------------------------------------------------------------------------

/** Build the side descriptor the battle engine expects. */
export function buildSide(state, arena, { isPlayer = false } = {}) {
  const skillBase = DIFFICULTIES[state.difficulty]?.aiSkill ?? 0.72;
  const six = isPlayer ? startingSix(state) : pickAiSix(arena);
  return {
    name: arena.name,
    trainer: arena.leader,
    roster: six,
    tactics: arena.tactics || { mentality: 'equilibre' },
    skill: isPlayer ? skillBase : Math.min(0.97, skillBase * (0.75 + arena.prestige / 200)),
    controller: isPlayer ? 'human' : 'ai',
  };
}

function pickAiSix(arena) {
  const fit = arena.roster.filter((p) => !p.injury);
  const pool = fit.length ? fit : arena.roster;      // never field an empty side
  return pool.sort((a, b) => currentAbility(b) - currentAbility(a)).slice(0, 6);
}

/** Simulate every fixture of a league round except one the player is in. */
export function resolveLeagueRound(state, round, events, skipTeamId = null) {
  const league = state.leagues;
  const rng = rngFor(state);
  for (const div of [1, 2]) {
    const l = league[div];
    const fixtures = l.fixtures[round - 1] || [];
    for (const f of fixtures) {
      if (skipTeamId && (f.home === skipTeamId || f.away === skipTeamId)) continue;
      const home = arenaById(state, f.home), away = arenaById(state, f.away);
      if (!home || !away) continue;
      const seed = `${state.seed}-s${state.season}-d${div}-r${round}-${f.home}`;
      const rep = simulateFixture(buildSide(state, home), buildSide(state, away), seed);
      const result = toResult(rep);
      applyResult(l.table, f.home, f.away, result);
      applyAiAftermath(state, home, away, rep, rng);
    }
    l.round = Math.max(l.round, round);
  }
  commitRng(state, rng);
}

export function toResult(report) {
  return {
    winner: report.winner === null ? 'draw' : (report.winner === 0 ? 'home' : 'away'),
    homeRemaining: report.sides[0].remaining,
    awayRemaining: report.sides[1].remaining,
    turns: report.turns,
  };
}

/** Development for arenas the player did not face. */
function applyAiAftermath(state, home, away, report, rng) {
  for (const [idx, arena] of [[0, home], [1, away]]) {
    if (arena.isPlayer) continue;
    const side = report.sides[idx];
    for (const line of side.team) {
      const p = arena.roster.find((x) => x.uid === line.uid);
      if (!p) continue;
      p.seasonStats.matches++;
      p.seasonStats.kos += line.kos;
      if (line.fainted) p.seasonStats.faints++;
      gainExp(p, Math.round(expYield(species(p.speciesId), p.level, 3) * (1 + line.kos)));
      p.condition = Math.max(30, p.condition - rng.int(10, 20));
      // Rivals are exposed to the same injury risk as the player's squad;
      // without this, only the manager ever has to cope with an absentee.
      if (line.fainted && rng.chance(0.06)) injure(state, arena, p, rng, [], 'match');
      const evo = evolutionAvailable(p);
      if (evo && evo.via === 'level' && rng.chance(0.7)) evolve(p, evo.to, state.day);
    }
  }
}

export function resolveCupRound(state, cupRound, events) {
  const rng = rngFor(state);
  for (const tie of cupRound.ties) {
    if (tie.result) continue;
    const home = arenaById(state, tie.home), away = arenaById(state, tie.away);
    if (!home || !away) { tie.result = { winner: home ? 'home' : 'away' }; continue; }
    let rep = simulateFixture(buildSide(state, home), buildSide(state, away), `${state.seed}-cup-${state.season}-${cupRound.name}-${tie.home}`);
    let result = toResult(rep);
    if (result.winner === 'draw') result.winner = rng.chance(0.5) ? 'home' : 'away';   // no draws in a knockout
    tie.result = result;
    applyAiAftermath(state, home, away, rep, rng);
  }
  cupRound.done = true;
  advanceCup(state, cupRound, rng, events);
  commitRng(state, rng);
}

export function advanceCup(state, cupRound, rng, events) {
  const winners = cupRound.ties.map((t) => (t.result.winner === 'home' ? t.home : t.away));
  const losers = cupRound.ties.map((t) => (t.result.winner === 'home' ? t.away : t.home));
  state.cup.eliminated.push(...losers);
  const idx = state.cup.rounds.indexOf(cupRound);
  if (idx < state.cup.rounds.length - 1) {
    const next = state.cup.rounds[idx + 1];
    next.ties = buildCupBracket(winners, rng).map((t) => ({ ...t, result: null }));
  } else {
    state.cup.winner = winners[0];
    const champ = arenaById(state, winners[0]);
    pushNews(state, 'cup', `${champ.name} remporte la Coupe de Kanto`, '');
    if (champ.isPlayer) {
      state.manager.trophies.push({ season: state.season, name: 'Coupe de Kanto' });
      state.board.confidence = Math.min(100, state.board.confidence + 18);
      state.finances.balance += 250000;
    }
  }
}

/**
 * Apply everything that happens to the player's squad after a match they
 * played: experience, stat experience, ratings, condition, injuries, morale,
 * gate receipts and prize money.
 */
export function applyPlayerMatchResult(state, { report, opponent, isHome, competition, round }) {
  const rng = rngFor(state);
  const arena = playerArena(state);
  const mySide = report.sides[0];
  const foeSide = report.sides[1];
  const won = report.winner === 0;
  const drew = report.winner === null;

  const events = [];
  const defeatedFoes = foeSide.team.filter((t) => t.fainted);

  for (const line of mySide.team) {
    const p = arena.roster.find((x) => x.uid === line.uid);
    if (!p) continue;
    if (line.turnsPlayed === 0) continue;

    p.seasonStats.matches++; p.career.matches++;
    p.seasonStats.kos += line.kos; p.career.kos += line.kos;
    p.seasonStats.turns += line.turnsPlayed;
    p.seasonStats.damage += line.damageDealt;
    p.seasonStats.absorbed += line.damageTaken;
    p.seasonStats.ratingSum += line.rating;
    if (line.fainted) { p.seasonStats.faints++; p.career.faints++; }
    p.form.push(line.rating);
    if (p.form.length > 10) p.form.shift();

    // Experience is shared between everyone who took the field; stat
    // experience is the Gen-1 rule — the defeated Pokémon donates its bases.
    const participants = Math.max(1, mySide.team.filter((t) => t.turnsPlayed > 0).length);
    for (const foe of defeatedFoes) {
      const foeMon = opponent.roster.find((x) => x.uid === foe.uid);
      if (!foeMon) continue;
      const sp = species(foeMon.speciesId);
      gainStatExp(p, sp);
      const report2 = gainExp(p, expYield(sp, foeMon.level, participants));
      if (report2.levelsGained) handleLevelUp(state, arena, p, report2, rng, events);
    }

    // Physical cost, scaled by how long it stayed on.
    const load = Math.min(1, line.turnsPlayed / 12);
    p.condition = Math.max(5, p.condition - (10 + load * 22));
    p.fatigue = Math.min(100, p.fatigue + 12 + load * 20);
    if (line.fainted && rng.chance(0.07 + (1 - (p.traits?.resilience || 55) / 100) * 0.06)) {
      injure(state, arena, p, rng, events, 'match');
    }

    // Morale follows the result and the individual performance.
    let dm = won ? 5 : drew ? 0 : -4;
    dm += (line.rating - 6.4) * 1.8;
    p.morale = Math.max(1, Math.min(100, p.morale + dm));
    restorePP(p);
    if (p.status && rng.chance(0.75)) p.status = null;   // treated between matches
  }

  const motm = mySide.team.filter((t) => t.turnsPlayed > 0).sort((a, b) => b.rating - a.rating)[0];
  if (motm) {
    const p = arena.roster.find((x) => x.uid === motm.uid);
    if (p) { p.seasonStats.motm++; p.morale = Math.min(100, p.morale + 3); }
  }

  // --- money --------------------------------------------------------------
  const capacity = 3200 + arena.facilities.stadium * 2600;
  const fill = Math.min(1, 0.44 + arena.prestige / 240 + (won ? 0.1 : 0));
  const gate = isHome ? Math.round(capacity * fill * 8) : 0;
  const prize = competition === 'cup'
    ? (won ? 34000 : 11000)
    : (won ? 20000 : drew ? 8000 : 4000);
  state.finances.balance += gate + prize;
  state.finances.ledger.unshift({
    day: state.day, label: `${competition === 'cup' ? 'Coupe' : 'Championnat'} vs ${opponent.name}`,
    gate, prize, net: gate + prize,
  });

  // --- reputation, board --------------------------------------------------
  const gap = opponent.prestige - arena.prestige;
  if (won) {
    state.manager.careerWins++;
    arena.prestige = Math.min(100, arena.prestige + Math.max(0.3, 0.4 + gap / 60));
    state.board.confidence = Math.min(100, state.board.confidence + (gap > 0 ? 5 : 2.5));
    state.manager.reputation = Math.min(100, state.manager.reputation + 0.8);
  } else if (drew) {
    state.manager.careerDraws++;
    state.board.confidence = Math.min(100, state.board.confidence + 0.4);
  } else {
    state.manager.careerLosses++;
    arena.prestige = Math.max(1, arena.prestige - Math.max(0.2, 0.4 - gap / 90));
    const patience = DIFFICULTIES[state.difficulty]?.boardPatience ?? 1;
    state.board.confidence = Math.max(0, state.board.confidence - (gap < 0 ? 6 : 2.5) / patience);
  }
  arena.form.push(won ? 'V' : drew ? 'N' : 'D');
  if (arena.form.length > 8) arena.form.shift();

  // --- opponent development ----------------------------------------------
  applyAiAftermath(state, isHome ? arena : opponent, isHome ? opponent : arena, report, rng);

  commitRng(state, rng);
  state.lastResult = {
    day: state.day, competition, round,
    opponent: opponent.name, isHome,
    scoreFor: mySide.remaining, scoreAgainst: foeSide.remaining,
    won, drew, report,
  };
  pushNews(state, 'match',
    `${won ? 'Victoire' : drew ? 'Nul' : 'Défaite'} ${mySide.remaining}–${foeSide.remaining} contre ${opponent.name}`,
    `${competition === 'cup' ? 'Coupe de Kanto' : 'Championnat'} · recettes ${fmtMoney(gate + prize)}.`);
  return events;
}

/** Record a played match in the table / bracket. */
export function commitPlayerFixture(state, pending, report, events) {
  const arena = playerArena(state);
  if (pending.competition === 'league') {
    const league = playerLeague(state);
    // `report` already comes out of the engine oriented as [home, away] for the
    // FIXTURE, not for the player — no swap here, or away results invert.
    applyResult(league.table, pending.home, pending.away, toResult(report));
    resolveLeagueRound(state, pending.round, events, arena.id);
  } else {
    const cupRound = state.cup.rounds.find((r) => r.name === pending.roundName);
    const tie = cupRound.ties.find((t) => t.home === pending.home && t.away === pending.away);
    const homeIsPlayer = pending.home === arena.id;
    let winner = report.winner === null ? (homeIsPlayer ? 'away' : 'home')
      : (report.winner === 0) === homeIsPlayer ? 'home' : 'away';
    tie.result = { winner, homeRemaining: report.sides[0].remaining, awayRemaining: report.sides[1].remaining };
    resolveCupRound(state, cupRound, events);
  }
  state.pendingMatch = null;
}

// ---------------------------------------------------------------------------
// Season rollover
// ---------------------------------------------------------------------------

export function expectedPosition(state) {
  const arena = playerArena(state);
  const league = playerLeague(state);
  const ranked = league.teams
    .map((id) => arenaById(state, id))
    .sort((a, b) => b.prestige - a.prestige);
  return ranked.findIndex((a) => a.id === arena.id) + 1;
}

/** End the season: promotion, relegation, board verdict, squad ageing. */
export function endSeason(state) {
  const rng = rngFor(state);
  const arena = playerArena(state);
  const summary = { promoted: [], relegated: [], champion: {}, verdict: null, sacked: false };

  for (const div of [1, 2]) {
    const table = state.leagues[div].table;
    const rows = standings(table);
    summary.champion[div] = arenaById(state, rows[0].teamId);
    if (div === 2) summary.promoted = rows.slice(0, 2).map((r) => arenaById(state, r.teamId));
    if (div === 1) summary.relegated = rows.slice(-2).map((r) => arenaById(state, r.teamId));
  }

  // Capture the player's standing BEFORE promotion moves them between
  // divisions — after the move, their own table no longer contains them.
  const myDivision = arena.division;
  const myTable = state.leagues[myDivision].table;
  const myRow = myTable[arena.id];
  const myPos = positionOf(myTable, arena.id);
  const expected = expectedPosition(state);
  summary.position = myPos;
  summary.expected = expected;
  summary.division = myDivision;

  // Board verdict before the divisions move.
  const delta = expected - myPos;
  if (delta >= 2) { state.board.confidence = Math.min(100, state.board.confidence + 20); summary.verdict = 'excellent'; }
  else if (delta >= 0) { state.board.confidence = Math.min(100, state.board.confidence + 8); summary.verdict = 'conforme'; }
  else if (delta >= -2) { state.board.confidence = Math.max(0, state.board.confidence - 12); summary.verdict = 'decevant'; }
  else { state.board.confidence = Math.max(0, state.board.confidence - 28); summary.verdict = 'echec'; }
  if (state.board.confidence <= 8) summary.sacked = true;

  for (const a of summary.promoted) a.division = 1;
  for (const a of summary.relegated) a.division = 2;
  if (summary.promoted.some((a) => a.isPlayer)) {
    state.manager.trophies.push({ season: state.season, name: 'Montée en Division 1' });
    state.finances.balance += 400000;
    state.finances.transferBudget += 250000;
  }
  const champ = summary.champion[myDivision];
  if (champ?.isPlayer) state.manager.trophies.push({ season: state.season, name: `Champion de Division ${myDivision}` });

  state.history.push({
    season: state.season, division: myDivision, position: myPos,
    points: myRow ? myRow.points : 0,
    record: myRow ? `${myRow.won}V ${myRow.drawn}N ${myRow.lost}D` : '',
    cup: state.cup.winner === arena.id ? 'Vainqueur' : (state.cup.eliminated.includes(arena.id) ? 'Éliminé' : '—'),
  });

  // AI arenas develop: prestige drifts with results, squads are refreshed.
  // Prestige is adjusted from the table the arena actually played in, which
  // was captured before promotion and relegation shuffled the divisions.
  const finalPositions = {};
  for (const div of [1, 2]) {
    for (const row of standings(state.leagues[div].table)) {
      finalPositions[row.teamId] = { div, pos: standings(state.leagues[div].table).findIndex((r) => r.teamId === row.teamId) + 1 };
    }
  }
  for (const a of state.arenas) {
    const fin = finalPositions[a.id];
    if (fin) a.prestige = Math.max(5, Math.min(100, a.prestige + (5.5 - fin.pos) * 0.8 + (fin.div === 1 ? 1 : 0)));
    if (!a.isPlayer) refreshAiSquad(state, a, rng);
    for (const p of a.roster) {
      p.seasonStats = { matches: 0, starts: 0, kos: 0, faints: 0, turns: 0, damage: 0, absorbed: 0, ratingSum: 0, motm: 0 };
      p.condition = Math.min(100, p.condition + 25);
      p.fatigue = 0;
      p.form = [];
    }
  }

  ensureMinimumSquad(state, rng);
  state.season++;
  state.day = (state.season - 1) * SEASON_LENGTH + 1;
  buildSeason(state, rng);
  state.finances.transferBudget += Math.round(120000 + arena.prestige * 2600);
  state.finances.sponsorWeekly = Math.round(9000 + arena.prestige * 260);
  state.board.expectation = arena.division === 1
    ? (expected <= 4 ? 'top4' : 'maintien')
    : (expected <= 3 ? 'montee' : 'top6');
  state.market.outgoing = [];
  state.market.scoutAssignments = [];
  refreshMarket(state, rng, true);
  commitRng(state, rng);
  return summary;
}

/** Rival arenas rebuild between seasons so the league never stands still. */
function refreshAiSquad(state, arena, rng) {
  // Retire the weakest, sign a replacement matching the arena's identity.
  arena.roster.sort((a, b) => currentAbility(b) - currentAbility(a));
  const churn = rng.int(1, 2);
  for (let i = 0; i < churn && arena.roster.length > 5; i++) arena.roster.pop();
  const fresh = buildSquad({ type: arena.type, prestige: arena.prestige, size: churn + 1, rng, day: state.day, division: arena.division });
  arena.roster.push(...fresh);
  for (const p of arena.roster) {
    // Rival squads improve too, or the league would stagnate.
    gainExp(p, Math.round(p.level * p.level * 0.35));
    const cap = statExpCap(p);
    for (const k of Object.keys(p.statExp)) {
      p.statExp[k] = Math.min(cap, p.statExp[k] + rng.int(1500, 5200));
    }
    const evo = evolutionAvailable(p);
    if (evo && evo.via === 'level') evolve(p, evo.to, state.day);
    if (rng.chance(0.3)) p.moves = pickCompetitiveMoveset(p.speciesId, p.level, rng, arena.prestige)
      .map((id) => ({ id, ppUp: 0, pp: 0 }));
    restorePP(p);
  }
  arena.roster.sort((a, b) => currentAbility(b) - currentAbility(a));
}
