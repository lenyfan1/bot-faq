import SPECIES from '../data/species.gen.js';
import MOVES from '../data/moves.gen.js';
import LEARNSETS from '../data/learnsets.gen.js';
import SPRITES from '../data/sprites.gen.js';

const byId = new Map();
const byNum = new Map();
for (const s of SPECIES) { byId.set(s.id, s); byNum.set(s.num, s); }

const moveById = new Map();
const moveByNum = new Map();
for (const m of MOVES) { moveById.set(m.id, m); moveByNum.set(m.num, m); }

export const allSpecies = SPECIES;
export const allMoves = MOVES;

export function species(id) {
  const s = typeof id === 'number' ? byNum.get(id) : byId.get(id);
  if (!s) throw new Error(`Espèce inconnue: ${id}`);
  return s;
}
export function speciesOrNull(id) {
  return (typeof id === 'number' ? byNum.get(id) : byId.get(id)) || null;
}
export function move(id) {
  const m = typeof id === 'number' ? moveByNum.get(id) : moveById.get(id);
  if (!m) throw new Error(`Capacité inconnue: ${id}`);
  return m;
}
export function moveOrNull(id) {
  return (typeof id === 'number' ? moveByNum.get(id) : moveById.get(id)) || null;
}

export function learnset(speciesId) {
  return LEARNSETS[speciesId] || { level: {}, machine: [], tutor: [] };
}

/** Moves this species knows naturally by `level`, most recent last. */
export function levelUpMovesUpTo(speciesId, level) {
  const ls = learnset(speciesId).level;
  const out = [];
  for (const lv of Object.keys(ls).map(Number).sort((a, b) => a - b)) {
    if (lv > level) break;
    for (const m of ls[lv]) out.push(m);
  }
  return out;
}

/** Moves learned exactly at `level`. */
export function movesLearnedAt(speciesId, level) {
  return (learnset(speciesId).level[level] || []).slice();
}

/** Every move the species can ever hold: level-up + TM/HM + tutor. */
export function fullMovepool(speciesId) {
  const ls = learnset(speciesId);
  const set = new Set();
  for (const arr of Object.values(ls.level)) for (const m of arr) set.add(m);
  for (const m of ls.machine) set.add(m);
  for (const m of ls.tutor) set.add(m);
  return [...set];
}

/** Evolution chain helpers. */
export function evolutionsOf(speciesId) {
  const s = species(speciesId);
  return (s.evos || []).map((id) => species(id));
}
export function baseFormOf(speciesId) {
  let s = species(speciesId);
  const guard = new Set();
  while (s.prevo && !guard.has(s.id)) { guard.add(s.id); s = species(s.prevo); }
  return s;
}
/** Full family, from the base form down every branch. */
export function familyOf(speciesId) {
  const out = [];
  const walk = (s) => { out.push(s); for (const e of s.evos || []) walk(species(e)); };
  walk(baseFormOf(speciesId));
  return out;
}

/** This species plus everything it can still evolve into. */
export function reachableFrom(speciesId) {
  const out = [];
  const walk = (s) => { out.push(s); for (const e of s.evos || []) walk(species(e)); };
  walk(species(speciesId));
  return out;
}

/** Gen-1 "effective BST": Special is counted twice because it is both the
 *  special attack and the special defence stat. */
export function effectiveBST(sp) {
  return sp.base.hp + sp.base.atk + sp.base.def + sp.base.spc * 2 + sp.base.spe;
}

export function sprite(num, side = 'front') {
  return SPRITES[side][num] || SPRITES.front[num];
}

export const GROWTH_RATES = ['fast', 'medium', 'medium-slow', 'slow'];
