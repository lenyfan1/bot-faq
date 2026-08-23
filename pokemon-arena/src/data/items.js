/**
 * Everything the arena can buy. Gen 1 has no held items, so the shop is about
 * long-term squad building: machines widen a Pokémon's movepool, stones gate
 * four evolution lines, and medicine buys back condition.
 */
export const STONES = {
  firestone:    { name: 'Pierre Feu',    price: 42000, icon: '🔥' },
  waterstone:   { name: 'Pierre Eau',    price: 42000, icon: '💧' },
  thunderstone: { name: 'Pierre Foudre', price: 42000, icon: '⚡' },
  leafstone:    { name: 'Pierre Plante', price: 42000, icon: '🍃' },
  moonstone:    { name: 'Pierre Lune',   price: 56000, icon: '🌙' },
};

/** The Gen-1 TM/HM list, in cartridge order. */
export const MACHINES = [
  ['tm01', 'megapunch'], ['tm02', 'razorwind'], ['tm03', 'swordsdance'], ['tm04', 'whirlwind'],
  ['tm05', 'megakick'], ['tm06', 'toxic'], ['tm07', 'horndrill'], ['tm08', 'bodyslam'],
  ['tm09', 'takedown'], ['tm10', 'doubleedge'], ['tm11', 'bubblebeam'], ['tm12', 'watergun'],
  ['tm13', 'icebeam'], ['tm14', 'blizzard'], ['tm15', 'hyperbeam'], ['tm16', 'payday'],
  ['tm17', 'submission'], ['tm18', 'counter'], ['tm19', 'seismictoss'], ['tm20', 'rage'],
  ['tm21', 'megadrain'], ['tm22', 'solarbeam'], ['tm23', 'dragonrage'], ['tm24', 'thunderbolt'],
  ['tm25', 'thunder'], ['tm26', 'earthquake'], ['tm27', 'fissure'], ['tm28', 'dig'],
  ['tm29', 'psychic'], ['tm30', 'teleport'], ['tm31', 'mimic'], ['tm32', 'doubleteam'],
  ['tm33', 'reflect'], ['tm34', 'bide'], ['tm35', 'metronome'], ['tm36', 'selfdestruct'],
  ['tm37', 'eggbomb'], ['tm38', 'fireblast'], ['tm39', 'swift'], ['tm40', 'skullbash'],
  ['tm41', 'softboiled'], ['tm42', 'dreameater'], ['tm43', 'skyattack'], ['tm44', 'rest'],
  ['tm45', 'thunderwave'], ['tm46', 'psywave'], ['tm47', 'explosion'], ['tm48', 'rockslide'],
  ['tm49', 'triattack'], ['tm50', 'substitute'],
  ['hm01', 'cut'], ['hm02', 'fly'], ['hm03', 'surf'], ['hm04', 'strength'], ['hm05', 'flash'],
].map(([code, moveId]) => ({ code, moveId, hm: code.startsWith('hm') }));

const MACHINE_BY_MOVE = new Map(MACHINES.map((m) => [m.moveId, m]));
export function machineFor(moveId) { return MACHINE_BY_MOVE.get(moveId) || null; }

/** A machine's price scales with how good the move is. */
export function machinePrice(mv) {
  const power = mv.power || 0;
  const util = mv.category === 'Status' ? 45 : 0;
  return Math.max(6000, Math.round((power * 1.15 + util + (mv.accuracy === true ? 20 : 0)) * 480 / 1000) * 1000);
}

export const MEDICINE = {
  potion:   { name: 'Soin express',   price: 3000,  desc: '+25 de condition immédiatement.', condition: 25 },
  hyper:    { name: 'Cure intensive', price: 9000,  desc: '+55 de condition, retire la fatigue.', condition: 55, fatigue: -100 },
  fullheal: { name: 'Total Soin',     price: 6500,  desc: 'Retire tout statut persistant.', cure: true },
  revive:   { name: 'Protocole Phénix', price: 24000, desc: 'Réduit une blessure de 10 jours.', injuryDays: 10 },
  ppup:     { name: 'PP Plus',        price: 15000, desc: '+20 % de PP sur une capacité.', ppUp: true },
};

export const FACILITIES = {
  training:  { name: "Centre d'entraînement", desc: 'Accélère les gains de stats et d’expérience.', icon: '🏋️' },
  medical:   { name: 'Infirmerie',            desc: 'Raccourcit les blessures et la récupération.', icon: '🏥' },
  scouting:  { name: 'Cellule de scouting',   desc: 'Révèle plus vite le potentiel et les adversaires.', icon: '🔭' },
  stadium:   { name: 'Arène',                 desc: 'Augmente la billetterie et le soutien du public.', icon: '🏟️' },
  lab:       { name: 'Laboratoire',           desc: 'Réduit le prix des CT et améliore la récupération de PP.', icon: '🧪' },
};

export function facilityUpgradeCost(level) {
  return Math.round(60000 * Math.pow(1.85, level - 1));
}
export function facilityUpkeep(level) {
  return Math.round(1200 * Math.pow(1.55, level - 1));
}
