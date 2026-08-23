/**
 * Generation-1 stat mathematics, reproduced exactly.
 *
 *   HP    = floor( ((Base + DV) * 2 + floor(ceil(sqrt(StatExp)) / 4)) * Lv / 100 ) + Lv + 10
 *   other = floor( ((Base + DV) * 2 + floor(ceil(sqrt(StatExp)) / 4)) * Lv / 100 ) + 5
 *
 * DVs are 0..15. The HP DV is not stored separately in Gen 1 — it is the
 * low bit of each of the other four DVs, in the order Atk/Def/Spe/Spc.
 * Stat Experience is 0..65535 per stat and is gained by defeating Pokémon,
 * which award their own base stats.
 */
export const STAT_KEYS = ['hp', 'atk', 'def', 'spc', 'spe'];
export const STAT_FR = { hp: 'PV', atk: 'Attaque', def: 'Défense', spc: 'Spécial', spe: 'Vitesse' };
export const STAT_SHORT = { hp: 'PV', atk: 'ATT', def: 'DEF', spc: 'SPÉ', spe: 'VIT' };
export const MAX_STAT_EXP = 65535;
export const MAX_LEVEL = 100;

export function statExpBonus(statExp) {
  const se = Math.max(0, Math.min(MAX_STAT_EXP, statExp));
  // The original code stores ceil(sqrt(StatExp)) in a single byte, so the
  // contribution saturates at floor(255 / 4) = 63 — not 64. Getting this
  // wrong shifts every maxed stat by one point.
  return Math.floor(Math.min(255, Math.ceil(Math.sqrt(se))) / 4);
}

export function hpStat(base, dv, statExp, level) {
  return Math.floor(((base + dv) * 2 + statExpBonus(statExp)) * level / 100) + level + 10;
}

export function otherStat(base, dv, statExp, level) {
  return Math.floor(((base + dv) * 2 + statExpBonus(statExp)) * level / 100) + 5;
}

/** Gen-1 derives the HP DV from the parity of the four visible DVs. */
export function hpDV(dvs) {
  return ((dvs.atk & 1) << 3) | ((dvs.def & 1) << 2) | ((dvs.spe & 1) << 1) | (dvs.spc & 1);
}

/** Full stat block for a mon at a given level. */
export function computeStats({ base, dvs, statExp, level }) {
  const out = {};
  out.hp = hpStat(base.hp, hpDV(dvs), statExp.hp, level);
  for (const k of ['atk', 'def', 'spc', 'spe']) {
    out[k] = otherStat(base[k], dvs[k], statExp[k], level);
  }
  return out;
}

/** Gen-1/2 boost table. Stage -6..+6. */
const BOOST_NUM = [25, 28, 33, 40, 50, 66, 100, 150, 200, 250, 300, 350, 400];
export function boostMultiplier(stage) {
  const s = Math.max(-6, Math.min(6, stage | 0));
  return BOOST_NUM[s + 6] / 100;
}

/** Experience required to REACH `level` on each Gen-1 growth curve. */
export function expForLevel(level, growth) {
  const n = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  switch (growth) {
    case 'fast': return Math.floor(4 * n ** 3 / 5);
    case 'slow': return Math.floor(5 * n ** 3 / 4);
    case 'medium-slow': return Math.max(0, Math.floor(6 * n ** 3 / 5 - 15 * n ** 2 + 100 * n - 140));
    case 'medium':
    default: return n ** 3;
  }
}

export function levelForExp(exp, growth) {
  let lv = 1;
  while (lv < MAX_LEVEL && exp >= expForLevel(lv + 1, growth)) lv++;
  return lv;
}

/** 0..1 progress toward the next level. */
export function levelProgress(exp, level, growth) {
  if (level >= MAX_LEVEL) return 1;
  const cur = expForLevel(level, growth);
  const nxt = expForLevel(level + 1, growth);
  if (nxt <= cur) return 1;
  return Math.max(0, Math.min(1, (exp - cur) / (nxt - cur)));
}

/**
 * Experience a defeated Pokémon awards.
 *
 * Gen 1's per-species yield table is not part of the dataset this project
 * ships, so the yield is derived from the base stat total — a monotone
 * approximation that keeps the *shape* of the original curve (a Level-30
 * Rattata is worth far less than a Level-30 Snorlax) without inventing 151
 * fake constants. The `/7` divisor and the level scaling are the real Gen-1
 * formula.
 */
export function expYield(defeatedSpecies, defeatedLevel, participants = 1) {
  const bst = defeatedSpecies.base.hp + defeatedSpecies.base.atk + defeatedSpecies.base.def
    + defeatedSpecies.base.spc * 2 + defeatedSpecies.base.spe;
  const baseYield = Math.round(bst * 0.42);
  return Math.max(1, Math.floor((baseYield * defeatedLevel) / (7 * Math.max(1, participants))));
}

/** Total stat points a mon has, used for ratings and market value. */
export function statTotal(stats) {
  return stats.hp + stats.atk + stats.def + stats.spc + stats.spe;
}
