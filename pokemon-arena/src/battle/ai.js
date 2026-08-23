/**
 * Battle AI.
 *
 * It scores every legal action with an explicit, inspectable heuristic rather
 * than "pick the strongest move": expected damage, KO probability, the value
 * of a status, setup tempo, and whether the bench holds a better answer. The
 * `skill` parameter blends the best-scored action with a noisier one, so a
 * weak gym genuinely misplays instead of just hitting weaker.
 */
import { statOf, typesOf } from './engine.js';
import { boostMultiplier } from '../core/stats.js';
import { effectiveness } from '../core/types.js';
import { move as getMove } from '../core/dex.js';

const SETUP_MOVES = new Set(['swordsdance', 'agility', 'amnesia', 'growth', 'sharpen', 'barrier', 'acidarmor', 'doubleteam', 'minimize', 'harden', 'withdraw', 'defensecurl']);
const HEAL_MOVES = new Set(['recover', 'softboiled', 'rest']);

/**
 * Expected damage of `mv` from `user` onto `target`, using the average damage
 * roll and no critical hit. Deterministic: it must never touch the battle RNG,
 * or the AI's deliberation would change the battle's outcome.
 */
export function estimateDamage(user, target, mv) {
  if (!mv.power && !SPECIAL_DAMAGE[mv.id]) return 0;
  if (SPECIAL_DAMAGE[mv.id]) return SPECIAL_DAMAGE[mv.id](user, target);

  const physical = mv.category === 'Physical';
  let attack = statOf(user, physical ? 'atk' : 'spc');
  let defense = statOf(target, physical ? 'def' : 'spc');
  if (physical && target.volatiles.reflect) defense *= 2;
  if (!physical && target.volatiles.lightscreen) defense *= 2;
  if (attack >= 256 || defense >= 256) {
    attack = Math.max(1, Math.floor(attack / 4));
    defense = Math.max(1, Math.floor(defense / 4));
  }
  let d = Math.floor((user.level * 2) / 5) + 2;
  d *= mv.power; d *= attack;
  d = Math.floor(d / defense);
  d = Math.max(0, Math.min(997, Math.floor(d / 50))) + 2;
  if (typesOf(user).includes(mv.type)) d += Math.floor(d / 2);
  const eff = effectiveness(mv.type, typesOf(target));
  d = Math.floor(d * eff);
  const acc = mv.accuracy === true ? 1 : mv.accuracy / 100;
  return Math.max(0, Math.floor(d * 0.925)) * acc;
}

const SPECIAL_DAMAGE = {
  seismictoss: (u) => u.level,
  nightshade: (u) => u.level,
  dragonrage: () => 40,
  sonicboom: () => 20,
  psywave: (u) => u.level * 0.75,
  superfang: (u, t) => Math.floor(t.hp / 2),
  guillotine: (u, t) => (u.level >= t.level ? t.hp * 0.3 : 0),
  horndrill: (u, t) => (u.level >= t.level ? t.hp * 0.3 : 0),
  fissure: (u, t) => (u.level >= t.level ? t.hp * 0.3 : 0),
  counter: () => 0,
};

/** Best expected damage a mon can currently deal to a target. */
export function bestDamage(user, target) {
  let best = 0, bestMove = null;
  for (const slot of user.moves) {
    if (slot.pp <= 0 || slot.disabled > 0) continue;
    const mv = getMove(slot.id);
    const d = estimateDamage(user, target, mv);
    if (d > best) { best = d; bestMove = slot.id; }
  }
  return { damage: best, moveId: bestMove };
}

/**
 * How good `a` looks against `b`, normalised on full health so the comparison
 * is matchup versus matchup rather than "healthy beats wounded".
 */
export function matchupScore(a, b) {
  const offense = bestDamage(a, b).damage / Math.max(1, b.maxhp);
  const defense = bestDamage(b, a).damage / Math.max(1, a.maxhp);
  const speed = statOf(a, 'spe') > statOf(b, 'spe') ? 0.12 : 0;
  return offense - defense + speed;
}

/** How many turns this mon survives the foe's best attack. */
function survivalTurns(mon, foe) {
  const d = bestDamage(foe, mon).damage;
  if (d <= 0) return 99;
  return Math.max(1, Math.ceil(mon.hp / d));
}

function statusValue(mv, user, target, mood) {
  if (target.status || target.volatiles.substitute) return 0;
  const t = typesOf(target);
  switch (mv.status) {
    case 'slp': return t.length && 55 * mood.status;
    case 'par': return t.includes('Electric') && mv.type === 'Electric' ? 0 : 42 * mood.status;
    case 'frz': return 30 * mood.status;
    case 'psn': case 'tox':
      return (t.includes('Poison')) ? 0 : (mv.id === 'toxic' ? 40 : 26) * mood.status;
    case 'brn': return t.includes('Fire') ? 0 : 30 * mood.status;
    default: return 0;
  }
}

/**
 * Choose an action for `side`.
 * @param {import('./engine.js').Battle} battle
 * @param {number} side
 * @param {object} cfg  { skill: 0..1, mentality, rng }
 */
export function chooseAction(battle, side, cfg = {}) {
  const skill = cfg.skill ?? 0.75;
  const rng = cfg.rng || battle.rng;
  const mentality = cfg.mentality || 'equilibre';
  const mon = battle.active(side);
  const foe = battle.foeOf(side);
  const opts = battle.options(side);

  if (opts.mustSwitch) {
    const idx = pickSwitchTarget(battle, side, foe, cfg);
    return { type: 'switch', index: idx ?? opts.switches.find((s) => !s.fainted).index };
  }
  if (opts.forced) return { type: 'move', index: Math.max(0, mon.moves.findIndex((m) => m.id === opts.forced.id)) };

  const mood = MOOD[mentality] || MOOD.equilibre;
  const candidates = [];

  // ---- moves -------------------------------------------------------------
  for (const slot of mon.moves) {
    const idx = mon.moves.indexOf(slot);
    if (slot.pp <= 0 || slot.disabled > 0) continue;
    const mv = getMove(slot.id);
    let score = 0;
    const dmg = estimateDamage(mon, foe, mv);

    if (dmg > 0) {
      const ratio = Math.min(1.6, dmg / Math.max(1, foe.hp));
      score += ratio * 100 * mood.offense;
      if (dmg >= foe.hp) score += 130;                     // a KO is worth more than damage
      if (mv.priority > 0 && dmg >= foe.hp) score += 45;   // priority finish
      if (effectiveness(mv.type, typesOf(foe)) === 0) score = -50;
    }

    score += statusValue(mv, mon, foe, mood);

    if (mv.secondary?.status && dmg > 0) score += (mv.secondary.chance / 100) * 22 * mood.status;
    if (mv.secondary?.volatileStatus === 'flinch' && dmg > 0 && statOf(mon, 'spe') > statOf(foe, 'spe')) {
      score += (mv.secondary.chance / 100) * 25;
    }

    if (SETUP_MOVES.has(mv.id)) {
      const turns = survivalTurns(mon, foe);
      const stacked = Math.max(...Object.values(mon.boosts));
      score += (turns >= 3 ? 46 : turns === 2 ? 18 : -25) * mood.setup - stacked * 14;
      if (mon.hp / mon.maxhp < 0.45) score -= 30;
    }
    if (HEAL_MOVES.has(mv.id)) {
      const missing = 1 - mon.hp / mon.maxhp;
      score += missing > 0.55 ? 70 * mood.defense : missing > 0.35 ? 25 : -40;
      if (mv.id === 'rest' && mon.status && mon.status !== 'slp') score += 20;
    }
    if (mv.id === 'substitute') {
      score += (mon.hp / mon.maxhp > 0.6 && !mon.volatiles.substitute) ? 30 * mood.setup : -40;
    }
    if (mv.id === 'leechseed') score += (foe.volatiles.leechseed || typesOf(foe).includes('Grass')) ? -60 : 30 * mood.status;
    if (mv.id === 'reflect' || mv.id === 'lightscreen') score += mon.volatiles[mv.id] ? -60 : 22 * mood.defense;
    if (mv.id === 'haze') {
      const foeBoost = Object.values(foe.boosts).reduce((a, b) => a + Math.max(0, b), 0);
      score += foeBoost >= 2 ? 60 : -35;
    }
    if (mv.id === 'explosion' || mv.id === 'selfdestruct') {
      score += (mon.hp / mon.maxhp < 0.3 && dmg >= foe.hp) ? 70 : -80;
    }
    if (mv.id === 'splash' || mv.id === 'teleport' || mv.id === 'roar' || mv.id === 'whirlwind') score = -100;
    if (mv.id === 'dreameater') score += foe.status === 'slp' ? 40 : -120;
    if (mv.id === 'counter') score += (foe.lastMoveCategory === 'Physical') ? 25 : -60;

    candidates.push({ action: { type: 'move', index: idx }, score, label: mv.nameFr });
  }

  // ---- switching ---------------------------------------------------------
  // Matchup quality is measured on FULL health for both Pokémon. Comparing the
  // active mon's current HP with a benchwarmer's maximum makes every damaged
  // Pokémon look replaceable, which produces an AI that switches every turn and
  // never actually attacks.
  if (opts.canSwitch && mood.switching > 0) {
    const idx = pickSwitchTarget(battle, side, foe, cfg);
    if (idx !== null) {
      const bench = battle.sides[side].team[idx];
      const myMatchup = matchupScore(mon, foe);
      const benchMatchup = matchupScore(bench, foe);
      const freeHit = bestDamage(foe, bench).damage / Math.max(1, bench.hp);
      const incoming = bestDamage(foe, mon).damage;
      const myKO = bestDamage(mon, foe).damage >= foe.hp;

      let score = (benchMatchup - myMatchup) * 60;
      score -= freeHit * 45;              // whoever comes in eats a free attack
      score -= 32;                        // and the turn itself is gone
      if (incoming >= mon.hp) score += 38; // about to be knocked out anyway
      if (myKO) score -= 95;              // never switch out of a winning turn
      if (mon.status === 'slp' || mon.status === 'frz') score += 42;
      if (mon.volatiles.leechseed) score += 15;
      const stacked = Math.max(0, ...Object.values(mon.boosts));
      score -= stacked * 25;              // don't throw away a setup
      score *= mood.switching;
      candidates.push({ action: { type: 'switch', index: idx }, score, label: 'changement' });
    }
  }

  if (!candidates.length) return { type: 'move', index: 0 };

  candidates.sort((a, b) => b.score - a.score);
  // Skill blend: a low-skill trainer often takes a merely-decent option.
  const spread = Math.min(candidates.length - 1, Math.max(0, Math.round((1 - skill) * (candidates.length - 1))));
  const chosen = (spread === 0 || rng.chance(0.35 + 0.65 * skill))
    ? candidates[0]
    : candidates[rng.int(0, spread)];
  return chosen.action;
}

const MOOD = {
  ultraoffensif: { offense: 1.25, defense: 0.6, status: 0.7, setup: 0.8, switching: 0.4 },
  offensif:      { offense: 1.12, defense: 0.8, status: 0.9, setup: 1.0, switching: 0.7 },
  equilibre:     { offense: 1.00, defense: 1.0, status: 1.0, setup: 1.0, switching: 1.0 },
  prudent:       { offense: 0.90, defense: 1.2, status: 1.2, setup: 1.1, switching: 1.25 },
  ultradefensif: { offense: 0.78, defense: 1.45, status: 1.35, setup: 1.15, switching: 1.5 },
};
export const MENTALITIES = Object.keys(MOOD);
export const MENTALITY_FR = {
  ultraoffensif: 'Tout pour l’attaque',
  offensif: 'Offensif',
  equilibre: 'Équilibré',
  prudent: 'Prudent',
  ultradefensif: 'Béton',
};

/** Best bench Pokémon to bring in against `foe`. Returns an index or null. */
export function pickSwitchTarget(battle, side, foe, cfg = {}) {
  const team = battle.sides[side].team;
  const activeIndex = battle.sides[side].activeIndex;
  const order = cfg.leadOrder || null;
  let best = null, bestScore = -Infinity;
  for (let idx = 0; idx < team.length; idx++) {
    if (idx === activeIndex) continue;
    const m = team[idx];
    if (m.fainted) continue;
    let score = matchupScore(m, foe) * 70 + (m.hp / m.maxhp) * 28;
    if (m.status === 'par') score -= 12;
    if (m.status === 'slp' || m.status === 'frz') score -= 30;
    if (order) score += Math.max(0, 6 - order.indexOf(m.uid)) * 2;
    if (score > bestScore) { bestScore = score; best = idx; }
  }
  return best;
}
