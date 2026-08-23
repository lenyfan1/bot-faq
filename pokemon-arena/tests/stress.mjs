/**
 * Engine stress test: thousands of AI-vs-AI battles with randomised teams and
 * randomised (but legal) movesets, checking invariants and move coverage.
 * Run: node tests/stress.mjs [battles]
 */
import { RNG } from '../src/core/rng.js';
import { allSpecies, allMoves, fullMovepool, move as getMove } from '../src/core/dex.js';
import { createPokemon } from '../src/core/pokemon.js';
import { MatchSession } from '../src/battle/match.js';

const N = Number(process.argv[2] || 400);
const rng = new RNG('stress-seed');
const usedMoves = new Set();
const problems = [];
let totalTurns = 0, wins = [0, 0, 0], maxTurns = 0;

function randomTeam(tag, rngLocal) {
  const roster = [];
  for (let i = 0; i < 6; i++) {
    const sp = rngLocal.pick(allSpecies);
    const pool = fullMovepool(sp.id);
    const moves = rngLocal.shuffle(pool.slice()).slice(0, Math.min(4, pool.length));
    for (const m of moves) usedMoves.add(m);
    roster.push(createPokemon({
      speciesId: sp.id, level: rngLocal.int(25, 70), rng: rngLocal, moves,
    }));
  }
  return { name: tag, trainer: tag, roster, tactics: { mentality: rngLocal.pick(['offensif', 'equilibre', 'prudent', 'ultradefensif', 'ultraoffensif']) }, skill: rngLocal.float() };
}

for (let b = 0; b < N; b++) {
  const seed = `battle-${b}`;
  const local = new RNG(seed);
  const home = randomTeam('Alpha', local);
  const away = randomTeam('Beta', local);
  const session = new MatchSession({ home, away, rng: new RNG(seed + '-run') });
  try {
    session.runToEnd();
    const r = session.report();
    totalTurns += r.turns;
    maxTurns = Math.max(maxTurns, r.turns);
    wins[r.winner === null ? 2 : r.winner]++;
    for (const side of r.sides) {
      for (const m of side.team) {
        if (m.hp < 0) problems.push(`${seed}: HP négatifs sur ${m.name}`);
        if (m.hp > m.maxhp) problems.push(`${seed}: HP > max sur ${m.name}`);
        if (m.fainted && m.hp !== 0) problems.push(`${seed}: K.O. avec ${m.hp} PV`);
        if (!Number.isFinite(m.rating)) problems.push(`${seed}: note invalide`);
      }
    }
    if (r.sides[0].remaining > 0 && r.sides[1].remaining > 0 && r.turns < 400) {
      problems.push(`${seed}: fin sans vainqueur clair à ${r.turns} tours`);
    }
  } catch (e) {
    problems.push(`${seed}: EXCEPTION ${e.message}\n${e.stack.split('\n').slice(1, 4).join('\n')}`);
  }
}

// --- determinism ----------------------------------------------------------
function runOnce() {
  const local = new RNG('determinism');
  const home = randomTeam('A', local); const away = randomTeam('B', local);
  const s = new MatchSession({ home, away, rng: new RNG('determinism-run') });
  const ev = s.runToEnd();
  // uids come from a module-level counter, so compare battle content only
  return JSON.stringify({ log: ev.map((e) => `${e.type}|${e.text || ''}|${e.hp ?? ''}`), r: s.report().sides.map((x) => x.remaining) });
}
const d1 = runOnce(), d2 = runOnce();
if (d1 !== d2) problems.push('NON DÉTERMINISTE: deux exécutions identiques divergent');

const never = allMoves.filter((m) => !usedMoves.has(m.id));
console.log(`Combats simulés      : ${N}`);
console.log(`Tours moyens         : ${(totalTurns / N).toFixed(1)}  (max ${maxTurns})`);
console.log(`Bilan V/D/nul        : ${wins[0]} / ${wins[1]} / ${wins[2]}`);
console.log(`Capacités jouées     : ${usedMoves.size}/165${never.length ? ' — jamais tirées: ' + never.map(m => m.id).join(',') : ''}`);
console.log(`Déterminisme         : ${d1 === d2 ? 'OK' : 'ÉCHEC'}`);
console.log(`Anomalies            : ${problems.length}`);
for (const p of problems.slice(0, 12)) console.log('  - ' + p);
process.exit(problems.length ? 1 : 0);
