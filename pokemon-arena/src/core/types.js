import CHART from '../data/typechart.gen.js';

export const TYPES = [
  'Normal', 'Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost',
  'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon',
];

/** Gen-1 splits damage classes by TYPE, not per move. */
export const PHYSICAL_TYPES = new Set(['Normal', 'Fighting', 'Flying', 'Ground', 'Rock', 'Bug', 'Ghost', 'Poison']);

export const TYPE_FR = {
  Normal: 'Normal', Fighting: 'Combat', Flying: 'Vol', Poison: 'Poison', Ground: 'Sol',
  Rock: 'Roche', Bug: 'Insecte', Ghost: 'Spectre', Fire: 'Feu', Water: 'Eau',
  Grass: 'Plante', Electric: 'Électrik', Psychic: 'Psy', Ice: 'Glace', Dragon: 'Dragon',
};

export const TYPE_COLOR = {
  Normal: '#a8a878', Fighting: '#c03028', Flying: '#a890f0', Poison: '#a040a0',
  Ground: '#e0c068', Rock: '#b8a038', Bug: '#a8b820', Ghost: '#705898',
  Fire: '#f08030', Water: '#6890f0', Grass: '#78c850', Electric: '#f8d030',
  Psychic: '#f85888', Ice: '#98d8d8', Dragon: '#7038f8',
};

/** Multiplier of one attacking type against one defending type. */
export function typeMul(attacking, defending) {
  const row = CHART[attacking];
  if (!row) return 1;
  const v = row[defending];
  return v === undefined ? 1 : v;
}

/** Multiplier of an attacking type against a (mono or dual) defender. */
export function effectiveness(attacking, defTypes) {
  let m = 1;
  for (const t of defTypes) m *= typeMul(attacking, t);
  return m;
}

export function effectivenessLabel(mul) {
  if (mul === 0) return { text: "Ça n'affecte pas", tone: 'none' };
  if (mul >= 4) return { text: 'Efficacité redoutable !', tone: 'great' };
  if (mul > 1) return { text: "C'est super efficace !", tone: 'good' };
  if (mul === 1) return { text: '', tone: 'neutral' };
  if (mul >= 0.5) return { text: "Ce n'est pas très efficace…", tone: 'bad' };
  return { text: "Ce n'est vraiment pas efficace…", tone: 'awful' };
}

/** Full defensive profile of a type combination, for the analysis screens. */
export function defensiveProfile(defTypes) {
  const out = {};
  for (const t of TYPES) out[t] = effectiveness(t, defTypes);
  return out;
}
