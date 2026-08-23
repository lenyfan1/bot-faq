/**
 * Full-career simulation: plays several complete seasons headlessly and prints
 * the balance indicators a designer needs — level progression, finances, board
 * confidence, injury load, table spread.
 * Run: node tests/season.mjs [seasons]
 */
globalThis.localStorage = { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = v; }, removeItem(k) { delete this.s[k]; } };

const { newGame, playerArena, playerLeague, startingSix, nextMatch, weeklyWageBill, fmtMoney, arenaById, seasonDay } = await import('../src/game/state.js');
const { advanceDay, buildSide, applyPlayerMatchResult, commitPlayerFixture, endSeason } = await import('../src/game/sim.js');
const { standings, positionOf, SEASON_LENGTH } = await import('../src/game/league.js');
const { MatchSession } = await import('../src/battle/match.js');
const { RNG } = await import('../src/core/rng.js');
const { displayName, currentAbility, effectiveCondition } = await import('../src/core/pokemon.js');

const SEASONS = Number(process.argv[2] || 3);
const state = newGame({ managerName: 'Lény', arenaName: 'Arène Voltaïque', type: 'Electric', seed: 'season-test', difficulty: 'normal' });

let matchesPlayed = 0, injuries = 0, guard = 0;
const problems = [];

for (let s = 0; s < SEASONS; s++) {
  const arena = playerArena(state);
  const startLevels = arena.roster.map((p) => p.level);
  while (seasonDay(state) < SEASON_LENGTH && guard++ < 5000) {
    const { stop, events } = advanceDay(state);
    injuries += events.filter((e) => e.startsWith('⚕️')).length;
    if (stop === 'match') {
      const pm = state.pendingMatch;
      const home = arenaById(state, pm.home), away = arenaById(state, pm.away);
      const isHome = home.isPlayer;
      const opponent = isHome ? away : home;
      const session = new MatchSession({
        home: buildSide(state, home, { isPlayer: home.isPlayer }),
        away: buildSide(state, away, { isPlayer: away.isPlayer }),
        rng: new RNG(`${state.seed}-pm-${state.day}`),
      });
      session.runToEnd();
      const report = session.report();
      const mine = isHome ? report : { ...report, sides: [report.sides[1], report.sides[0]], winner: report.winner === null ? null : 1 - report.winner };
      applyPlayerMatchResult(state, { report: mine, opponent, isHome, competition: pm.competition, round: pm.round });
      commitPlayerFixture(state, pm, report, []);
      matchesPlayed++;
    } else if (stop === 'sacked') { problems.push(`LIMOGÉ saison ${state.season}`); break; }
    else if (stop === 'season-end') break;
  }
  const table = playerLeague(state).table;
  const pos = positionOf(table, arena.id);
  const row = table[arena.id];
  const avgLvl = (arena.roster.reduce((a, p) => a + p.level, 0) / arena.roster.length).toFixed(1);
  const avgCA = (arena.roster.reduce((a, p) => a + currentAbility(p), 0) / arena.roster.length).toFixed(0);
  const cond = (arena.roster.reduce((a, p) => a + effectiveCondition(p), 0) / arena.roster.length).toFixed(0);
  console.log(`S${state.season} D${arena.division} | ${pos}e  ${row.points}pts (${row.won}V ${row.drawn}N ${row.lost}D)`
    + ` | niv ${(startLevels.reduce((a, b) => a + b, 0) / startLevels.length).toFixed(1)}→${avgLvl}`
    + ` | CA ${avgCA} | forme ${cond} | solde ${fmtMoney(state.finances.balance)}`
    + ` | conf ${Math.round(state.board.confidence)} | effectif ${arena.roster.length}`);
  const sum = endSeason(state);
  console.log(`   verdict: ${sum.verdict} · attendu ${sum.expected}e · montée: ${sum.promoted.map(a => a.name.slice(0, 22)).join(', ')}`);
  if (sum.sacked) { problems.push(`Limogé fin de saison ${state.season - 1}`); break; }
}

// League health: are the tables spread out or is everything a coin flip?
const t = standings(playerLeague(state).table);
console.log(`\nMatchs joués: ${matchesPlayed} · blessures: ${injuries}`);
console.log(`Anomalies: ${problems.length}`);
for (const p of problems) console.log('  - ' + p);
