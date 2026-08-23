/**
 * The world: two divisions of arenas, each with a signature type, a prestige
 * rating and a squad built from Pokémon that actually fit that identity.
 * Because every arena specialises, scouting the next opponent's type is a
 * real tactical decision rather than flavour text.
 */
import { allSpecies, species, fullMovepool, levelUpMovesUpTo, learnset, move as getMove, effectiveBST } from '../core/dex.js';
import { createPokemon, defaultMoveset, suggestedWage, currentAbility } from '../core/pokemon.js';
import { TYPE_FR } from '../core/types.js';

export const ARENA_BLUEPRINTS = [
  // --- Division 1 --------------------------------------------------------
  { id: 'safrania',   city: 'Safrania',      name: 'Arène Psy de Safrania',     type: 'Psychic',  leader: 'Morgane',   prestige: 92, div: 1 },
  { id: 'cramoisile', city: "Cramois'Île",   name: "Arène Feu de Cramois'Île",  type: 'Fire',     leader: 'Auguste',   prestige: 84, div: 1 },
  { id: 'carmin',     city: 'Carmin-sur-Mer',name: 'Arène Électrik de Carmin',  type: 'Electric', leader: 'Major Bob', prestige: 80, div: 1 },
  { id: 'celadopole', city: 'Céladopole',    name: 'Arène Plante de Céladopole',type: 'Grass',    leader: 'Érika',     prestige: 78, div: 1 },
  { id: 'azuria',     city: 'Azuria',        name: 'Arène Eau d’Azuria',        type: 'Water',    leader: 'Ondine',    prestige: 76, div: 1 },
  { id: 'ecume',      city: 'Îles Écume',    name: 'Arène Glace des Écumes',    type: 'Ice',      leader: 'Glacia',    prestige: 74, div: 1 },
  { id: 'lavanville', city: 'Lavanville',    name: 'Arène Spectre de Lavanville',type: 'Ghost',   leader: 'Fantominus',prestige: 72, div: 1 },
  { id: 'jadielle',   city: 'Jadielle',      name: 'Arène Sol de Jadielle',     type: 'Ground',   leader: 'Giovanni',  prestige: 88, div: 1 },
  { id: 'argenta',    city: 'Argenta',       name: 'Arène Roche d’Argenta',     type: 'Rock',     leader: 'Pierre',    prestige: 68, div: 1 },
  { id: 'indigo',     city: 'Plateau Indigo',name: 'Arène Dragon de l’Indigo',  type: 'Dragon',   leader: 'Peter',     prestige: 95, div: 1 },
  // --- Division 2 --------------------------------------------------------
  { id: 'parmanie',   city: 'Parmanie',      name: 'Arène Poison de Parmanie',  type: 'Poison',   leader: 'Koga',      prestige: 62, div: 2 },
  { id: 'jaune',      city: 'Bourg-Jaune',   name: 'Arène Combat de Bourg-Jaune',type: 'Fighting',leader: 'Kiga',      prestige: 55, div: 2 },
  { id: 'sylvestre',  city: 'Bois Sylvestre',name: 'Arène Insecte de Sylvestre',type: 'Bug',      leader: 'Aristide',  prestige: 44, div: 2 },
  { id: 'aeroport',   city: 'Port Céleste',  name: 'Arène Vol de Port Céleste', type: 'Flying',   leader: 'Falkner',   prestige: 52, div: 2 },
  { id: 'palette',    city: 'Bourg Palette', name: 'Arène Normale de Palette',  type: 'Normal',   leader: 'Chen',      prestige: 48, div: 2 },
  { id: 'selenite',   city: 'Mont Sélénite', name: 'Arène Roche du Sélénite',   type: 'Rock',     leader: 'Marbre',     prestige: 50, div: 2 },
  { id: 'azuree',     city: 'Grotte Azurée', name: 'Arène Eau de la Grotte',    type: 'Water',    leader: 'Marina',    prestige: 46, div: 2 },
  { id: 'ocre',       city: 'Ville Ocre',    name: 'Arène Sol d’Ocre',          type: 'Ground',   leader: 'Rocco',     prestige: 42, div: 2 },
  { id: 'brumes',     city: 'Route des Brumes', name: 'Arène Spectre des Brumes',type: 'Ghost',   leader: 'Sépulcra',  prestige: 40, div: 2 },
  { id: 'cendre',     city: 'Val de Cendre', name: 'Arène Feu du Val',          type: 'Fire',     leader: 'Braise',    prestige: 45, div: 2 },
];

/**
 * Legendaries are not squad filler. Mewtwo and Mew are out of the league
 * entirely; the birds and the Dratini line only appear in elite arenas and at
 * a premium on the market.
 */
export const FORBIDDEN = new Set(['mewtwo', 'mew']);
export const RESTRICTED = new Set(['articuno', 'zapdos', 'moltres', 'dratini', 'dragonair', 'dragonite']);

export function recruitableSpecies({ prestige = 50, allowRestricted = null } = {}) {
  const restricted = allowRestricted ?? prestige >= 82;
  return allSpecies.filter((s) => !FORBIDDEN.has(s.id) && (restricted || !RESTRICTED.has(s.id)));
}

export const PLAYABLE_TYPES = [
  'Normal', 'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Fighting',
  'Poison', 'Ground', 'Flying', 'Bug', 'Rock', 'Ghost', 'Dragon',
];

/** Species that belong to a signature type, ranked by how strong they can become. */
export function speciesForType(type, opts = {}) {
  return recruitableSpecies(opts)
    .filter((s) => s.types.includes(type))
    .sort((a, b) => effectiveBST(b) - effectiveBST(a));
}

/**
 * Build a squad for an arena. `prestige` drives both the average level and how
 * deep into the good end of the type's species list the arena can recruit.
 */
export function buildSquad({ type, prestige, size = 8, rng, day = 0, division = 2, levelOverride = null }) {
  // Dragon is a three-species type in Gen 1 and all three are restricted, so a
  // Dragon arena always gets access to its own line — otherwise it could not
  // field a single dragon.
  const pool = speciesForType(type, { prestige, allowRestricted: type === 'Dragon' ? true : undefined });
  const filler = recruitableSpecies({ prestige })
    .filter((s) => !s.types.includes(type) && effectiveBST(s) >= 380);
  const squad = [];
  const used = new Set();

  // Level bands are set by division, not by prestige alone, so promotion is a
  // real step up rather than a slightly harder version of the same league.
  const avgLevel = levelOverride ?? (division === 1
    ? Math.round(31 + (prestige / 100) * 13)
    : Math.round(23 + (prestige / 100) * 15));
  // A modest arena recruits from the shallow end of its type; a prestigious
  // one can sign anything. `depth` never drops below the squad size, or a
  // narrow type like Electric would be forced to field the same mon twice.
  const depth = Math.max(Math.min(pool.length, size), Math.round(pool.length * (0.35 + prestige / 160)));

  const firstUnused = (list) => {
    const free = list.filter((c) => !used.has(c.id));
    return free.length ? rng.pick(free) : null;
  };

  for (let i = 0; i < size; i++) {
    // A quarter of the squad is off-type: even a Fire gym needs an answer to Water.
    const fromPool = i < Math.ceil(size * 0.75) || !filler.length;
    const primary = fromPool ? pool.slice(0, depth) : filler;
    const sp = firstUnused(primary) || firstUnused(pool) || firstUnused(filler) || rng.pick(primary);
    used.add(sp.id);

    const level = Math.max(5, avgLevel + rng.int(-6, 6) - (i >= 6 ? 6 : 0));
    const p = createPokemon({
      speciesId: sp.id,
      level,
      rng,
      dvQuality: 0.35 + (prestige / 100) * 0.5,
      moves: pickCompetitiveMoveset(sp.id, level, rng, prestige + (division === 1 ? 10 : 0)),
    });
    p.contract = { wage: suggestedWage(p), weeksLeft: rng.int(20, 90), joinedOn: day };
    p.scouting = 0;
    squad.push(p);
  }
  squad.sort((a, b) => currentAbility(b) - currentAbility(a));
  // Disambiguate duplicate species so the squad list stays readable, numbering
  // them by rank rather than by creation order.
  const seen = new Map();
  for (const p of squad) {
    const n = (seen.get(p.speciesId) || 0) + 1;
    seen.set(p.speciesId, n);
    if (n > 1) p.nickname = `${species(p.speciesId).nameFr} ${'I'.repeat(Math.min(3, n))}`;
  }
  return squad;
}

/**
 * Pick four moves that work together.
 *
 * The pool is not "every move this species can ever learn". Level-up moves are
 * free; machine moves cost money, so an arena has a limited allowance. The
 * allowance is spent deliberately: first on a STAB attack when the species has
 * none at this level (Electabuzz only learns an Electric move at 34, and an
 * Electabuzz with no Electric attack is a dead squad slot), then on the best
 * remaining coverage. That is why a rich arena's squad hits harder than a poor
 * one's even at the same level.
 */
export function pickCompetitiveMoveset(speciesId, level, rng, prestige = 50) {
  const sp = species(speciesId);
  const ls = learnset(speciesId);
  const natural = levelUpMovesUpTo(speciesId, level).map(getMove);
  const machinePool = ls.machine.concat(ls.tutor).map(getMove);

  const score = (m) => {
    if (!m || m.category === 'Status' || !m.power) return 0;
    const stab = sp.types.includes(m.type) ? 1.5 : 1;
    const acc = m.accuracy === true ? 1 : m.accuracy / 100;
    let risk = 1;
    if (m.id === 'hyperbeam') risk = 0.58;                       // the recharge turn is a real cost
    if (TWO_TURN_IDS.has(m.id)) risk = 0.55;
    if (m.recoil) risk = 0.82;
    if (m.id === 'selfdestruct' || m.id === 'explosion') risk = 0.3;
    if (m.ohko) risk = 0.35;
    return m.power * stab * acc * risk;
  };
  const isStabHit = (m) => m.power > 0 && m.category !== 'Status' && sp.types.includes(m.type);

  let allowance = Math.max(0, Math.round(prestige / 20) + rng.int(-1, 1));
  const pool = new Map(natural.map((m) => [m.id, m]));
  const spend = (m) => { if (m && !pool.has(m.id) && allowance > 0) { pool.set(m.id, m); allowance--; } };

  // 1. Never field a Pokémon with no same-type attack if a machine can fix it.
  if (![...pool.values()].some(isStabHit)) {
    spend(machinePool.filter(isStabHit).sort((a, b) => score(b) - score(a))[0]);
  }
  // 2. Guarantee two real attacks.
  while ([...pool.values()].filter((m) => score(m) > 0).length < 2 && allowance > 0) {
    const best = machinePool.filter((m) => !pool.has(m.id) && score(m) > 0)
      .sort((a, b) => score(b) - score(a))[0];
    if (!best) break;
    spend(best);
  }
  // 3. Spend what is left on strong options, with enough randomness that two
  //    arenas of equal wealth do not field identical squads.
  const ranked = machinePool.filter((m) => !pool.has(m.id)).sort((a, b) => score(b) - score(a));
  const window = ranked.slice(0, Math.max(4, allowance * 3));
  for (const m of rng.shuffle(window)) spend(m);

  // --- now choose the four slots ------------------------------------------
  const legal = [...pool.values()];
  const chosen = [];
  const push = (m) => { if (m && !chosen.includes(m.id) && chosen.length < 4) chosen.push(m.id); };
  const damaging = legal.filter((m) => m.power > 0 && m.category !== 'Status')
    .sort((a, b) => score(b) - score(a));

  push(damaging.find(isStabHit));
  const covered = new Set(chosen.map((id) => getMove(id).type));
  for (const m of damaging) {
    if (chosen.length >= 3) break;
    if (covered.has(m.type)) continue;
    push(m); covered.add(m.type);
  }
  for (const m of damaging) { if (chosen.length >= 2) break; push(m); }

  const utility = legal.filter((m) => m.category === 'Status' && USEFUL_STATUS.has(m.id))
    .sort((a, b) => (STATUS_PRIORITY[b.id] || 0) - (STATUS_PRIORITY[a.id] || 0));
  if (utility.length && rng.chance(0.4 + prestige / 220)) push(utility[rng.int(0, Math.min(2, utility.length - 1))]);

  for (const m of damaging) push(m);
  for (const m of utility) push(m);
  for (const m of legal) push(m);
  if (!chosen.length) return defaultMoveset(speciesId, level);
  return chosen.slice(0, 4);
}

const TWO_TURN_IDS = new Set(['razorwind', 'solarbeam', 'skullbash', 'skyattack', 'fly', 'dig']);
const STATUS_PRIORITY = {
  thunderwave: 10, sleeppowder: 10, hypnosis: 8, spore: 10, sing: 6, stunspore: 8, glare: 9,
  swordsdance: 9, amnesia: 9, agility: 7, recover: 9, softboiled: 9, rest: 6, toxic: 8,
  reflect: 6, lightscreen: 6, substitute: 7, leechseed: 7, confuseray: 6, growth: 5, doubleteam: 4,
};
const USEFUL_STATUS = new Set(Object.keys(STATUS_PRIORITY));

// ---------------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------------

export const STAFF_ROLES = {
  coach_atk: { name: 'Coach offensif',   stat: 'atk', desc: 'Développe l’Attaque.' },
  coach_def: { name: 'Coach défensif',   stat: 'def', desc: 'Développe la Défense.' },
  coach_spc: { name: 'Coach spécial',    stat: 'spc', desc: 'Développe le Spécial.' },
  coach_spe: { name: 'Préparateur',      stat: 'spe', desc: 'Développe la Vitesse.' },
  coach_hp:  { name: 'Nutritionniste',   stat: 'hp',  desc: 'Développe les PV et la condition.' },
  medic:     { name: 'Médecin',          stat: null,  desc: 'Réduit la durée des blessures.' },
  scout:     { name: 'Recruteur',        stat: null,  desc: 'Révèle le potentiel et les adversaires.' },
  analyst:   { name: 'Analyste',         stat: null,  desc: 'Améliore la préparation tactique.' },
};

const FIRST = ['Aldo', 'Bruna', 'Célia', 'Damien', 'Elyne', 'Farid', 'Gaëlle', 'Hugo', 'Iris', 'Jonas',
  'Kenji', 'Léa', 'Milo', 'Nadia', 'Otto', 'Priya', 'Quentin', 'Rosa', 'Samir', 'Théa', 'Ulric', 'Vera', 'Yann', 'Zoé'];
const LAST = ['Aubier', 'Beaumont', 'Cardin', 'Delcourt', 'Estève', 'Fournier', 'Garnier', 'Hallier',
  'Imbert', 'Joly', 'Kervella', 'Lambert', 'Mérieux', 'Noiret', 'Ollivier', 'Pineau', 'Rambert', 'Sauveur', 'Tessier', 'Vasseur'];

export function randomPersonName(rng) {
  return `${rng.pick(FIRST)} ${rng.pick(LAST)}`;
}

export function generateStaffCandidate(rng, prestige = 50) {
  const roleId = rng.pick(Object.keys(STAFF_ROLES));
  const quality = Math.max(20, Math.min(99, Math.round(35 + prestige * 0.35 + rng.normal() * 22)));
  return {
    id: `st_${rng.int(100000, 999999)}`,
    roleId,
    name: randomPersonName(rng),
    quality,
    wage: Math.max(400, Math.round(quality * quality * 0.55 / 50) * 50),
    weeksLeft: rng.int(40, 120),
  };
}

/** Aggregate staff bonus for a given effect. */
export function staffBonus(staff, roleId) {
  const members = staff.filter((s) => s.roleId === roleId);
  if (!members.length) return 0;
  const best = Math.max(...members.map((s) => s.quality));
  const support = members.length > 1 ? (members.length - 1) * 4 : 0;
  return Math.min(100, best + support) / 100;
}

export function typeLabel(t) { return TYPE_FR[t] || t; }
