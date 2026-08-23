import { species, move, movesLearnedAt, levelUpMovesUpTo, fullMovepool, reachableFrom, effectiveBST } from './dex.js';
import {
  computeStats, expForLevel, levelForExp, levelProgress, hpDV,
  MAX_STAT_EXP, MAX_LEVEL, statTotal,
} from './stats.js';

let UID = 1;
export function resetUidCounter(v) { UID = v; }
export function nextUid() { return UID++; }
export function currentUid() { return UID; }

export const ROLES = {
  sweeper:   { fr: 'Sweeper',      desc: 'Cherche le KO. Frappe fort, ne temporise pas.' },
  wallbreak: { fr: 'Perce-mur',    desc: 'Cible les défenseurs, privilégie la puissance brute.' },
  wall:      { fr: 'Mur',          desc: 'Encaisse, se soigne, use l’adversaire.' },
  status:    { fr: 'Statuseur',    desc: 'Paralyse, endort, empoisonne avant de céder la place.' },
  pivot:     { fr: 'Pivot',        desc: 'Absorbe un coup puis passe le relais.' },
  setup:     { fr: 'Danseur',      desc: 'Monte ses stats puis balaye.' },
  lead:      { fr: 'Entame',       desc: 'Impose le tempo du premier tour.' },
  closer:    { fr: 'Finisseur',    desc: 'Gardé pour la fin, achève les blessés.' },
};

export const TRAIT_FR = {
  determination: 'Détermination',
  professionalism: 'Professionnalisme',
  temperament: 'Tempérament',
  resilience: 'Résistance',
  flair: 'Panache',
};

/** Gen-1 PP Ups: +20% of the base PP per stage, floored, max 3 stages. */
export function maxPP(moveId, ppUp = 0) {
  const m = move(moveId);
  return m.pp + Math.floor(m.pp / 5) * Math.min(3, ppUp);
}

function rollDVs(rng, quality = 0.5) {
  // `quality` biases the roll: 0 = junk, 1 = near-flawless. Each DV is still a
  // legal 0..15 value; we just skew which end of the range gets drawn.
  const draw = () => {
    const a = rng.int(0, 15), b = rng.int(0, 15);
    return quality >= 0.5 ? Math.max(a, b) * (rng.chance(quality) ? 1 : 0) || Math.max(a, b) : Math.min(a, b);
  };
  const dvs = { atk: draw(), def: draw(), spc: draw(), spe: draw() };
  return dvs;
}

function rollTraits(rng) {
  const t = {};
  for (const k of Object.keys(TRAIT_FR)) t[k] = Math.round(30 + rng.float() * 70);
  return t;
}

/**
 * Pick a legal, sensible 4-move set for a mon at a level: the four most recent
 * level-up moves, then upgraded with damaging coverage when slots are weak.
 */
export function defaultMoveset(speciesId, level, rng = null) {
  const pool = levelUpMovesUpTo(speciesId, level);
  const chosen = [];
  for (let i = pool.length - 1; i >= 0 && chosen.length < 4; i--) {
    if (!chosen.includes(pool[i])) chosen.push(pool[i]);
  }
  chosen.reverse();
  if (chosen.length < 4) {
    const extra = fullMovepool(speciesId).filter((m) => !chosen.includes(m));
    // Prefer TMs that actually do something at this level: damage first.
    extra.sort((a, b) => move(b).power - move(a).power);
    while (chosen.length < 4 && extra.length) chosen.push(extra.shift());
  }
  if (!chosen.length) chosen.push('tackle');
  if (rng && chosen.length === 4) return chosen;
  return chosen.slice(0, 4);
}

/**
 * Create a Pokémon.
 * @param {object} opts
 * @param {string} opts.speciesId
 * @param {number} opts.level
 * @param {import('./rng.js').RNG} opts.rng
 */
export function createPokemon({
  speciesId, level = 5, rng, dvQuality = 0.5, moves = null, nickname = null,
  potential = null, statExpScale = 0,
}) {
  const sp = species(speciesId);
  const dvs = rollDVs(rng, dvQuality);
  const dvTotal = dvs.atk + dvs.def + dvs.spc + dvs.spe;
  const statExp = { hp: 0, atk: 0, def: 0, spc: 0, spe: 0 };
  if (statExpScale > 0) {
    for (const k of Object.keys(statExp)) {
      statExp[k] = Math.round(MAX_STAT_EXP * statExpScale * (0.5 + rng.float() * 0.5));
    }
  }
  const moveIds = moves || defaultMoveset(speciesId, level);

  const p = {
    uid: nextUid(),
    speciesId,
    nickname,
    level,
    exp: expForLevel(level, sp.growth),
    dvs,
    statExp,
    moves: moveIds.slice(0, 4).map((id) => ({ id, ppUp: 0, pp: maxPP(id, 0) })),

    // --- manager layer ---------------------------------------------------
    condition: 88 + rng.int(0, 12),        // 0..100 physical readiness
    morale: 55 + rng.int(0, 25),           // 0..100
    fatigue: 0,                            // 0..100, drains condition
    wear: 0,                               // permanent conditioning damage
    injury: null,                          // { label, daysLeft, severity }
    status: null,                          // persistent Gen-1 status carried between matches
    traits: rollTraits(rng),
    potential: potential ?? rollPotential(speciesId, dvTotal, rng),
    role: 'sweeper',
    training: { focus: 'balanced', intensity: 'normale' },
    contract: null,
    form: [],                              // rolling list of recent match ratings
    seasonStats: newSeasonStats(),
    career: newSeasonStats(),
    joinedOn: 0,
    scouting: 1,                           // 0..1 — how much the manager knows
    lastEvolvedAt: 0,
  };
  return p;
}

/**
 * Potential is a ceiling, not a current value, so it is driven by the best
 * form the Pokémon can still *reach*. A Magikarp scores badly on current
 * ability and superbly on potential — exactly the wonderkid profile a manager
 * game needs — because Gyarados sits at the end of its line.
 */
export function rollPotential(speciesId, dvTotal, rng) {
  const ceiling = Math.max(...reachableFrom(speciesId).map(effectiveBST));
  const speciesScore = ((ceiling - 250) / 450) * 100;   // ~0 for Magikarp, ~110 for Mewtwo
  const dvScore = (dvTotal / 60) * 100;
  const raw = speciesScore * 0.62 + dvScore * 0.38 + rng.normal() * 11;
  return Math.round(Math.max(15, Math.min(99, raw)));
}

export function newSeasonStats() {
  return { matches: 0, starts: 0, kos: 0, faints: 0, turns: 0, damage: 0, absorbed: 0, ratingSum: 0, motm: 0 };
}

export function displayName(p) {
  return p.nickname || species(p.speciesId).nameFr;
}

export function baseStatsOf(p) { return species(p.speciesId).base; }

/** Raw Gen-1 stats, before condition/status modifiers. */
export function statsOf(p) {
  return computeStats({ base: baseStatsOf(p), dvs: p.dvs, statExp: p.statExp, level: p.level });
}

/**
 * Stats as they will actually be used in a match. Condition, morale and
 * lingering wear scale everything except HP by up to ±8%; HP is untouched
 * because a Pokémon's HP bar is its match length, and shrinking it would make
 * poor condition doubly punishing.
 */
export function matchStatsOf(p) {
  const raw = statsOf(p);
  const k = conditionMultiplier(p);
  return {
    hp: raw.hp,
    atk: Math.max(1, Math.round(raw.atk * k)),
    def: Math.max(1, Math.round(raw.def * k)),
    spc: Math.max(1, Math.round(raw.spc * k)),
    spe: Math.max(1, Math.round(raw.spe * k)),
  };
}

export function effectiveCondition(p) {
  return Math.max(0, Math.min(100, p.condition - p.fatigue * 0.5 - p.wear));
}

export function conditionMultiplier(p) {
  const cond = effectiveCondition(p);
  const condPart = 0.92 + (cond / 100) * 0.08;         // 0.92 .. 1.00
  const moralePart = 0.98 + (p.morale / 100) * 0.04;   // 0.98 .. 1.02
  return condPart * moralePart;
}

export function isAvailable(p) {
  return !p.injury && effectiveCondition(p) >= 25;
}

export function availabilityLabel(p) {
  if (p.injury) return { text: p.injury.label, tone: 'injury', days: p.injury.daysLeft };
  const c = effectiveCondition(p);
  if (c < 25) return { text: 'Épuisé', tone: 'exhausted' };
  if (c < 55) return { text: 'Fatigué', tone: 'tired' };
  if (c < 80) return { text: 'Correct', tone: 'ok' };
  return { text: 'Frais', tone: 'fresh' };
}

/** Rolling form over the last five matches, as a 0..10 rating. */
export function formRating(p) {
  if (!p.form.length) return 6.0;
  const recent = p.form.slice(-5);
  return recent.reduce((a, b) => a + b, 0) / recent.length;
}

/**
 * Current ability, 0..100. This is the number the squad list sorts on, and it
 * blends what the Pokémon *is* (stats at its level) with what it can *do*
 * (its four moves). A level-60 Chansey with four status moves and a level-60
 * Chansey with Ice Beam are not the same asset.
 */
export function currentAbility(p) {
  const s = statsOf(p);
  const offense = Math.max(s.atk, s.spc);
  const bulk = (s.hp * 0.6 + s.def * 0.7 + s.spc * 0.3);
  const raw = offense * 1.15 + bulk * 0.75 + s.spe * 1.0;
  // Normalised against a strong level-50 benchmark (~430 on this scale).
  const statScore = Math.min(100, (raw / (3.2 * p.level + 120)) * 46);
  const moveScore = movesetQuality(p);
  return Math.round(Math.max(1, Math.min(99, statScore * 0.72 + moveScore * 0.28)));
}

/** 0..100 quality of the four equipped moves: power, coverage and utility. */
export function movesetQuality(p) {
  const sp = species(p.speciesId);
  let best = 0, coverage = new Set(), utility = 0, count = 0;
  for (const slot of p.moves) {
    const m = move(slot.id);
    count++;
    if (m.category === 'Status') {
      utility += m.status ? 22 : m.boosts ? 18 : m.heal ? 20 : 8;
    } else {
      const stab = sp.types.includes(m.type) ? 1.5 : 1;
      const acc = m.accuracy === true ? 1 : m.accuracy / 100;
      const eff = m.power * stab * acc;
      best = Math.max(best, eff);
      coverage.add(m.type);
    }
  }
  const powerScore = Math.min(60, best * 0.42);
  const coverScore = Math.min(22, (coverage.size - 1) * 9);
  const utilScore = Math.min(24, utility * 0.6);
  const emptyPenalty = (4 - count) * 12;
  return Math.max(0, powerScore + coverScore + utilScore - emptyPenalty);
}

/** Hidden potential shown as a 1..5 star range whose width depends on scouting. */
export function potentialStars(p) {
  const stars = p.potential / 20;
  const noise = (1 - p.scouting) * 1.6;
  return {
    min: Math.max(0.5, Math.round((stars - noise) * 2) / 2),
    max: Math.min(5, Math.round((stars + noise) * 2) / 2),
    exact: p.scouting >= 0.99,
  };
}

// ---------------------------------------------------------------------------
// Progression
// ---------------------------------------------------------------------------

/**
 * Award experience. Returns a report describing what happened, so the UI can
 * show "Roucoups monte au niveau 24 !" and offer the move-learning choice.
 */
export function gainExp(p, amount) {
  const sp = species(p.speciesId);
  const before = p.level;
  p.exp = Math.min(expForLevel(MAX_LEVEL, sp.growth), p.exp + Math.max(0, Math.round(amount)));
  const after = levelForExp(p.exp, sp.growth);
  const report = { levelsGained: 0, from: before, to: before, learnable: [], canEvolve: null };
  if (after > before) {
    p.level = after;
    report.levelsGained = after - before;
    report.to = after;
    for (let lv = before + 1; lv <= after; lv++) {
      for (const mv of movesLearnedAt(p.speciesId, lv)) {
        if (!p.moves.some((s) => s.id === mv)) report.learnable.push({ id: mv, level: lv });
      }
    }
    report.canEvolve = evolutionAvailable(p);
  }
  return report;
}

/** Award Gen-1 stat experience: the defeated Pokémon donates its base stats. */
export function gainStatExp(p, defeatedSpecies) {
  const b = defeatedSpecies.base;
  const add = { hp: b.hp, atk: b.atk, def: b.def, spc: b.spc, spe: b.spe };
  const cap = statExpCap(p);
  for (const k of Object.keys(add)) {
    p.statExp[k] = Math.min(cap, p.statExp[k] + add[k]);
  }
}

/**
 * Potential is what stops every Pokémon from converging on identical maxed
 * stats: a low-potential mon simply stops absorbing stat experience earlier.
 */
export function statExpCap(p) {
  return Math.round(MAX_STAT_EXP * (0.35 + (p.potential / 100) * 0.65));
}

/** Which evolution, if any, is currently available. */
export function evolutionAvailable(p, { hasItem = () => false, tradeContext = false } = {}) {
  const sp = species(p.speciesId);
  for (const evoId of sp.evos || []) {
    const evo = species(evoId);
    if (evo.evoType === 'trade') { if (tradeContext) return { to: evoId, via: 'trade' }; continue; }
    if (evo.evoType === 'useItem' || evo.evoItem) {
      if (hasItem(evo.evoItem)) return { to: evoId, via: 'item', item: evo.evoItem };
      continue;
    }
    if (evo.evoLevel && p.level >= evo.evoLevel) return { to: evoId, via: 'level', level: evo.evoLevel };
  }
  return null;
}

/**
 * Evolve. Gen 1 keeps level, DVs, stat exp and moves; only the species (and
 * therefore the base stats and typing) changes. Evolving late is a real trade:
 * the pre-evolution learns moves earlier, the evolution hits harder now.
 */
export function evolve(p, toSpeciesId, day = 0) {
  const from = species(p.speciesId);
  p.speciesId = toSpeciesId;
  p.lastEvolvedAt = day;
  const sp = species(toSpeciesId);
  // Keep the experience total legal on the new growth curve.
  if (sp.growth !== from.growth) p.exp = Math.max(p.exp, expForLevel(p.level, sp.growth));
  p.morale = Math.min(100, p.morale + 8);
  return { from: from.nameFr, to: sp.nameFr };
}

/** Teach a move, replacing `slotIndex` when the mon already knows four. */
export function teachMove(p, moveId, slotIndex = null) {
  if (p.moves.some((s) => s.id === moveId)) return { ok: false, reason: 'Déjà connue.' };
  const legal = fullMovepool(p.speciesId).includes(moveId);
  if (!legal) return { ok: false, reason: 'Cette espèce ne peut pas apprendre cette capacité.' };
  const slot = { id: moveId, ppUp: 0, pp: maxPP(moveId, 0) };
  if (p.moves.length < 4) { p.moves.push(slot); return { ok: true, replaced: null }; }
  if (slotIndex === null || slotIndex < 0 || slotIndex > 3) return { ok: false, reason: 'Choisis la capacité à oublier.' };
  const replaced = p.moves[slotIndex].id;
  p.moves[slotIndex] = slot;
  return { ok: true, replaced };
}

export function forgetMove(p, slotIndex) {
  if (p.moves.length <= 1) return false;
  p.moves.splice(slotIndex, 1);
  return true;
}

export function restorePP(p) {
  for (const s of p.moves) s.pp = maxPP(s.id, s.ppUp);
}

/** Market value in Pokédollars — the number the transfer screens negotiate on. */
export function marketValue(p) {
  const ca = currentAbility(p);
  const pot = p.potential;
  const base = Math.pow(ca, 2.35) * 3.6;
  const potBonus = Math.max(0, pot - ca) * 340;
  const rarity = 1 + (255 - species(p.speciesId).capture) / 255 * 0.85;
  const fitness = 0.82 + (effectiveCondition(p) / 100) * 0.18;
  const injuryCut = p.injury ? 0.72 : 1;
  const raw = (base + potBonus) * rarity * fitness * injuryCut;
  return Math.max(2000, Math.round(raw / 500) * 500);
}

/** Weekly wage, derived from value. */
export function suggestedWage(p) {
  return Math.max(200, Math.round(marketValue(p) * 0.011 / 50) * 50);
}

export function levelBar(p) {
  return levelProgress(p.exp, p.level, species(p.speciesId).growth);
}

export { statTotal, hpDV, MAX_LEVEL, MAX_STAT_EXP };
