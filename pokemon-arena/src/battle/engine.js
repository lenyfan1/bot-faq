/**
 * Generation-1 battle engine.
 *
 * The formulas below are the RBY ones, integer truncation included, because
 * "Gen 1 stats" is meaningless if the damage roll that consumes them is a
 * modern approximation. Notably reproduced:
 *
 *  - damage is computed step by step with a floor() after every division;
 *  - a critical hit doubles the *level* term and ignores stat stages and
 *    screens, rather than multiplying the final number;
 *  - critical rate is derived from the species' BASE Speed, and Focus Energy
 *    lowers it (the original bug);
 *  - accuracy is a byte compared with `<`, so a 100%-accurate move misses
 *    1 time in 256;
 *  - Reflect / Light Screen double the relevant defence inside the damage
 *    formula instead of buffing the stat;
 *  - if Attack or Defence reaches 256 both are divided by 4;
 *  - burn halves Attack, paralysis quarters Speed, freeze is permanent unless
 *    a Fire-type move with a burn chance connects;
 *  - Hyper Beam skips its recharge turn when the target faints.
 *
 * The engine is pure with respect to its RNG: same seed + same choices =>
 * same battle, every time.
 */
import { species, move as getMove, allMoves } from '../core/dex.js';
import { boostMultiplier, STAT_SHORT } from '../core/stats.js';
import { effectiveness, effectivenessLabel, PHYSICAL_TYPES, TYPE_FR } from '../core/types.js';
import { matchStatsOf, displayName, maxPP } from '../core/pokemon.js';

export const STATUS_FR = {
  brn: { short: 'BRÛ', label: 'brûlé', color: '#f08030' },
  frz: { short: 'GEL', label: 'gelé', color: '#98d8d8' },
  par: { short: 'PAR', label: 'paralysé', color: '#f8d030' },
  psn: { short: 'PSN', label: 'empoisonné', color: '#a040a0' },
  tox: { short: 'TOX', label: 'gravement empoisonné', color: '#8b2f8b' },
  slp: { short: 'DOR', label: 'endormi', color: '#8a8a9e' },
};

const HIGH_CRIT = new Set(['karatechop', 'razorleaf', 'crabhammer', 'slash']);
const NEVER_MISS = new Set(['swift']);
const SELFDESTRUCT = new Set(['selfdestruct', 'explosion']);
const TRAPPING = new Set(['bind', 'wrap', 'firespin', 'clamp']);
const TWO_TURN = { razorwind: false, solarbeam: false, skullbash: false, skyattack: false, fly: true, dig: true };
const RECHARGE = new Set(['hyperbeam']);
const THRASHING = new Set(['thrash', 'petaldance']);
const RAMPAGE_CRASH = new Set(['jumpkick', 'highjumpkick']);
const OHKO = new Set(['guillotine', 'horndrill', 'fissure']);
const HEAL_HALF = new Set(['recover', 'softboiled']);
const LEVEL_DAMAGE = new Set(['seismictoss', 'nightshade']);
const FIXED_DAMAGE = { dragonrage: 40, sonicboom: 20 };
const DRAIN = new Set(['absorb', 'megadrain', 'leechlife']);
const MULTI_HIT_2 = new Set(['doublekick', 'twineedle']);
const MULTI_HIT_VAR = new Set(['doubleslap', 'cometpunch', 'furyattack', 'pinmissile', 'spikecannon', 'barrage', 'furyswipes']);
const THAWING = new Set(['ember', 'flamethrower', 'firepunch', 'fireblast', 'firespin']);
const NO_METRONOME = new Set(['metronome', 'struggle']);

let BID = 1;

// ---------------------------------------------------------------------------
// Battle-side Pokémon
// ---------------------------------------------------------------------------

/** Build the mutable in-battle representation of a roster Pokémon. */
export function toBattleMon(p, sideIndex) {
  const sp = species(p.speciesId);
  const stats = matchStatsOf(p);
  return {
    id: BID++,
    uid: p.uid,
    side: sideIndex,
    name: displayName(p),
    speciesId: p.speciesId,
    num: sp.num,
    types: sp.types.slice(),
    baseSpe: sp.base.spe,
    level: p.level,
    stats,
    maxhp: stats.hp,
    hp: stats.hp,
    status: p.status || null,
    sleepTurns: 0,
    toxicCounter: 0,
    boosts: { atk: 0, def: 0, spc: 0, spe: 0, acc: 0, eva: 0 },
    volatiles: {},
    moves: p.moves.map((s) => ({ id: s.id, pp: s.pp, maxpp: maxPP(s.id, s.ppUp), disabled: 0 })),
    fainted: false,
    lastMove: null,
    lastDamageTaken: 0,
    damageDealt: 0,
    damageTaken: 0,
    kos: 0,
    turnsPlayed: 0,
    transformed: null,
  };
}

function statOf(mon, key, ignoreBoosts = false) {
  let v = mon.stats[key];
  if (!ignoreBoosts) v = Math.floor(v * boostMultiplier(mon.boosts[key] || 0));
  if (key === 'atk' && mon.status === 'brn') v = Math.floor(v / 2);
  if (key === 'spe' && mon.status === 'par') v = Math.floor(v / 4);
  return Math.max(1, Math.min(999, v));
}

function typesOf(mon) { return mon.volatiles.conversion?.types || mon.types; }

// ---------------------------------------------------------------------------
// Battle
// ---------------------------------------------------------------------------

export class Battle {
  /**
   * @param {object} o
   * @param {[object, object]} o.sides  { name, trainer, roster: Pokemon[], tactics, controller:'human'|'ai' }
   * @param {import('../core/rng.js').RNG} o.rng
   */
  constructor({ sides, rng, maxTurns = 400 }) {
    this.rng = rng;
    this.maxTurns = maxTurns;
    this.turn = 0;
    this.ended = false;
    this.winner = null;
    this.events = [];
    this.sides = sides.map((s, i) => ({
      index: i,
      name: s.name,
      trainer: s.trainer,
      controller: s.controller || 'ai',
      tactics: s.tactics || {},
      team: s.roster.map((p) => toBattleMon(p, i)),
      activeIndex: 0,
      pendingSwitch: null,
      lastUsedMove: null,
      koCount: 0,
    }));
    for (const side of this.sides) {
      const first = side.team.findIndex((m) => !m.fainted && m.hp > 0);
      side.activeIndex = first < 0 ? 0 : first;
    }
  }

  active(i) { return this.sides[i].team[this.sides[i].activeIndex]; }
  foeOf(i) { return this.active(1 - i); }

  emit(type, data = {}) {
    const e = { type, turn: this.turn, ...data };
    this.events.push(e);
    return e;
  }
  say(text, data = {}) { return this.emit('text', { text, ...data }); }

  // -- start ---------------------------------------------------------------
  start() {
    this.emit('start', {
      sides: this.sides.map((s) => ({ name: s.name, trainer: s.trainer })),
    });
    for (const s of this.sides) {
      const mon = this.active(s.index);
      this.emit('switchin', { ...this.snapshot(mon, true), text: `${s.trainer} envoie ${mon.name} !` });
    }
    return this.drain();
  }

  snapshot(mon, isEntry = false) {
    return {
      side: mon.side, id: mon.id, uid: mon.uid, name: mon.name, num: mon.num,
      level: mon.level, hp: mon.hp, maxhp: mon.maxhp, status: mon.status,
      types: typesOf(mon), boosts: { ...mon.boosts }, isEntry,
      sub: mon.volatiles.substitute?.hp ?? 0,
    };
  }

  drain() { const out = this.events; this.events = []; return out; }

  // -- choices -------------------------------------------------------------

  /** Options a side may legally pick this turn. */
  options(i) {
    const side = this.sides[i];
    const mon = this.active(i);
    const forced = this.forcedMove(mon);
    const canSwitch = !this.isTrapped(mon) && side.team.some((m, idx) => idx !== side.activeIndex && !m.fainted);
    return {
      forced,
      mustSwitch: mon.fainted,
      canSwitch,
      moves: mon.moves.map((m, idx) => ({
        index: idx, id: m.id, pp: m.pp, maxpp: m.maxpp,
        disabled: m.disabled > 0 || m.pp <= 0,
      })),
      switches: side.team.map((m, idx) => ({
        index: idx, name: m.name, hp: m.hp, maxhp: m.maxhp,
        fainted: m.fainted, active: idx === side.activeIndex,
      })),
    };
  }

  /** Locked into a move (recharge, two-turn, thrash, rage, partial trap)? */
  forcedMove(mon) {
    const v = mon.volatiles;
    if (mon.fainted) return null;
    if (v.recharge) return { id: v.recharge.moveId, reason: 'recharge' };
    if (v.twoturn) return { id: v.twoturn.moveId, reason: 'charge' };
    if (v.thrashing) return { id: v.thrashing.moveId, reason: 'thrash' };
    if (v.rage) return { id: 'rage', reason: 'rage' };
    if (v.bide) return { id: 'bide', reason: 'bide' };
    return null;
  }

  isTrapped(mon) {
    return !!(mon.volatiles.partiallytrapped || mon.volatiles.thrashing
      || mon.volatiles.twoturn || mon.volatiles.recharge || mon.volatiles.bide);
  }

  // -- turn ----------------------------------------------------------------

  /**
   * Resolve one full turn.
   * @param {[object, object]} actions  {type:'move', index} | {type:'switch', index}
   */
  runTurn(actions) {
    if (this.ended) return this.drain();
    this.turn++;
    this.emit('turn', { n: this.turn });

    const order = this.resolveOrder(actions);

    for (const i of order) {
      if (this.ended) break;
      const act = actions[i];
      const mon = this.active(i);
      if (mon.fainted) continue;
      if (act.type === 'switch') this.doSwitch(i, act.index);
      else this.doMove(i, act);
      this.checkFaints();
    }

    if (!this.ended) this.endOfTurn();
    if (!this.ended && this.turn >= this.maxTurns) this.finishByAttrition();
    return this.drain();
  }

  /** Switches first, then priority, then Speed, ties broken by the RNG. */
  resolveOrder(actions) {
    const entries = [0, 1].map((i) => {
      const act = actions[i];
      const mon = this.active(i);
      let pri = 0;
      if (act.type === 'switch') pri = 6;
      else {
        const mv = getMove(this.moveIdFor(i, act));
        pri = mv.priority || 0;
      }
      return { i, pri, spe: statOf(mon, 'spe'), tie: this.rng.next() };
    });
    entries.sort((a, b) => (b.pri - a.pri) || (b.spe - a.spe) || (a.tie - b.tie));
    return entries.map((e) => e.i);
  }

  moveIdFor(i, act) {
    const mon = this.active(i);
    const forced = this.forcedMove(mon);
    if (forced) return forced.id;
    const slot = mon.moves[act.index];
    if (!slot || slot.pp <= 0 || slot.disabled > 0) return 'struggle';
    return slot.id;
  }

  doSwitch(i, index) {
    const side = this.sides[i];
    const outgoing = this.active(i);
    const incoming = side.team[index];
    if (!incoming || incoming.fainted || index === side.activeIndex) return;
    if (!outgoing.fainted) {
      this.emit('switchout', { ...this.snapshot(outgoing), text: `${outgoing.name}, reviens !` });
      this.clearOnSwitch(outgoing);
    }
    side.activeIndex = index;
    incoming.turnsPlayed++;
    this.emit('switchin', { ...this.snapshot(incoming, true), text: `${side.trainer} envoie ${incoming.name} !` });
  }

  /** Gen 1 drops every volatile — including Reflect and Light Screen — on switch. */
  clearOnSwitch(mon) {
    mon.volatiles = {};
    mon.boosts = { atk: 0, def: 0, spc: 0, spe: 0, acc: 0, eva: 0 };
    mon.toxicCounter = 0;
    if (mon.status === 'tox') mon.status = 'psn';  // Toxic degrades to regular poison on switch
    for (const m of mon.moves) m.disabled = 0;
    if (mon.transformed) {
      mon.stats = mon.transformed.stats; mon.types = mon.transformed.types;
      mon.moves = mon.transformed.moves; mon.num = mon.transformed.num; mon.transformed = null;
    }
  }

  // -- move execution ------------------------------------------------------

  doMove(i, act) {
    const user = this.active(i);
    const foe = this.foeOf(i);
    const moveId = this.moveIdFor(i, act);
    const mv = getMove(moveId);

    // --- pre-move status gates -------------------------------------------
    if (user.volatiles.flinch) {
      delete user.volatiles.flinch;
      this.say(`${user.name} se recroqueville de peur !`, { side: i });
      return;
    }
    if (user.status === 'slp') {
      user.sleepTurns--;
      if (user.sleepTurns <= 0) {
        user.status = null;
        this.emit('status', { ...this.snapshot(user), text: `${user.name} se réveille !` });
      } else {
        this.say(`${user.name} dort profondément.`, { side: i });
        return;
      }
      return; // Gen 1: the turn you wake up is lost.
    }
    if (user.status === 'frz') {
      this.say(`${user.name} est gelé sur place !`, { side: i });
      return;
    }
    if (user.volatiles.partiallytrapped) {
      const t = user.volatiles.partiallytrapped;
      this.say(`${user.name} est prisonnier de ${t.moveName} !`, { side: i });
      this.damage(user, t.damage, { cause: 'trap' });
      t.turns--;
      if (t.turns <= 0) delete user.volatiles.partiallytrapped;
      return;
    }
    if (user.volatiles.recharge) {
      delete user.volatiles.recharge;
      this.say(`${user.name} doit recharger !`, { side: i });
      return;
    }
    if (user.status === 'par' && this.rng.chance(0.25)) {
      this.say(`${user.name} est paralysé ! Il ne peut pas attaquer !`, { side: i });
      return;
    }
    if (user.volatiles.confusion) {
      const c = user.volatiles.confusion;
      c.turns--;
      if (c.turns <= 0) {
        delete user.volatiles.confusion;
        this.say(`${user.name} n'est plus confus.`, { side: i });
      } else {
        this.say(`${user.name} est confus…`, { side: i });
        if (this.rng.chance(0.5)) {
          // Gen 1 self-hit: a typeless 40-power physical hit on yourself.
          const self = this.calcDamage(user, user, { id: '__confusion', type: '???', power: 40, category: 'Physical' }, { noCrit: true, noStab: true, typeless: true });
          this.say(`${user.name} se blesse dans sa confusion !`, { side: i });
          this.damage(user, self.damage, { cause: 'confusion' });
          return;
        }
      }
    }

    // --- charge / lock bookkeeping ---------------------------------------
    user.turnsPlayed++;
    const two = TWO_TURN[moveId] !== undefined;
    const releasing = two && !!user.volatiles.twoturn;
    if (two && !releasing) {
      user.volatiles.twoturn = { moveId, invulnerable: TWO_TURN[moveId] };
      this.spendPP(user, moveId);          // PP is paid once, on the charge turn
      user.lastMove = moveId;
      this.say(this.chargeText(moveId, user), { side: i });
      return;
    }
    if (releasing) delete user.volatiles.twoturn;

    if (!releasing && !user.volatiles.thrashing && !user.volatiles.bide) this.spendPP(user, moveId);
    user.lastMove = moveId;
    user.lastMoveCategory = mv.category;
    this.sides[i].lastUsedMove = moveId;

    if (moveId === 'metronome') return this.metronome(i, user);
    if (moveId === 'mirrormove') return this.mirrorMove(i, user, foe);

    this.emit('usemove', { side: i, mon: user.id, name: user.name, move: moveId, moveName: mv.nameFr, text: `${user.name} utilise ${mv.nameFr} !` });
    this.executeMove(i, user, foe, mv);
  }

  chargeText(moveId, user) {
    return {
      razorwind: `${user.name} prépare une lame de vent !`,
      solarbeam: `${user.name} absorbe la lumière !`,
      skullbash: `${user.name} baisse la tête !`,
      skyattack: `${user.name} s'entoure d'une lueur !`,
      fly: `${user.name} s'envole très haut !`,
      dig: `${user.name} creuse un trou !`,
    }[moveId] || `${user.name} se concentre !`;
  }

  spendPP(mon, moveId) {
    const slot = mon.moves.find((m) => m.id === moveId);
    if (slot && slot.pp > 0) slot.pp--;
  }

  metronome(i, user) {
    const pool = [...this.constructor.metronomePool()];
    const pick = this.rng.pick(pool);
    const mv = getMove(pick);
    this.say(`${user.name} agite un doigt…`, { side: i });
    this.emit('usemove', { side: i, mon: user.id, name: user.name, move: pick, moveName: mv.nameFr, text: `${user.name} utilise ${mv.nameFr} !` });
    this.executeMove(i, user, this.foeOf(i), mv);
  }

  static metronomePool() {
    if (!this._metroPool) this._metroPool = allMoves.filter((m) => !NO_METRONOME.has(m.id)).map((m) => m.id);
    return this._metroPool;
  }

  mirrorMove(i, user, foe) {
    const last = this.sides[1 - i].lastUsedMove;
    if (!last || last === 'mirrormove') { this.say('Mais cela échoue !', { side: i }); return; }
    const mv = getMove(last);
    this.emit('usemove', { side: i, mon: user.id, name: user.name, move: last, moveName: mv.nameFr, text: `${user.name} utilise ${mv.nameFr} !` });
    this.executeMove(i, user, foe, mv);
  }

  // -- the meat ------------------------------------------------------------

  executeMove(i, user, target, mv) {
    const id = mv.id;
    const isSelf = mv.target === 'self' || mv.target === 'allySide';

    // Moves that ignore the accuracy roll entirely.
    const skipsAccuracy = isSelf || mv.accuracy === true || NEVER_MISS.has(id);

    // Semi-invulnerable target (Fly / Dig).
    if (!isSelf && target.volatiles.twoturn?.invulnerable) {
      const okAnyway = (target.volatiles.twoturn.moveId === 'fly' && id === 'gust')
        || (target.volatiles.twoturn.moveId === 'dig' && id === 'earthquake');
      if (!okAnyway) { this.say(`L'attaque de ${user.name} échoue !`, { side: i }); return; }
    }

    if (!skipsAccuracy && !this.accuracyCheck(user, target, mv)) {
      this.emit('miss', { side: i, text: `${user.name} rate son attaque !` });
      if (RAMPAGE_CRASH.has(id)) {
        this.say(`${user.name} s'écrase au sol !`, { side: i });
        this.damage(user, 1, { cause: 'crash' });
      }
      if (user.volatiles.thrashing) this.tickThrash(user, i);
      return;
    }

    // ---- fully custom moves ---------------------------------------------
    if (STATUS_HANDLERS[id]) { STATUS_HANDLERS[id](this, i, user, target, mv); return; }

    if (mv.category === 'Status') { this.applyStatusMove(i, user, target, mv); return; }

    // ---- damaging --------------------------------------------------------
    const defTypes = typesOf(target);
    const eff = this.typeEffect(mv.type, defTypes);
    if (eff === 0 && !LEVEL_DAMAGE.has(id) && !FIXED_DAMAGE[id] && id !== 'psywave') {
      this.emit('immune', { side: i, text: `Ça n'affecte pas ${target.name}…` });
      return;
    }

    let hits = 1;
    if (MULTI_HIT_2.has(id)) hits = 2;
    else if (MULTI_HIT_VAR.has(id)) hits = this.rng.weighted([[2, 37.5], [3, 37.5], [4, 12.5], [5, 12.5]]);

    let total = 0, crit = false, lastDamage = 0;
    for (let h = 0; h < hits; h++) {
      if (target.fainted || (target.hp <= 0 && !target.volatiles.substitute)) break;
      let dmg;
      if (OHKO.has(id)) {
        if (statOf(user, 'spe') < statOf(target, 'spe') || user.level < target.level) {
          this.say(`Mais cela échoue !`, { side: i }); return;
        }
        dmg = target.hp;
        this.emit('crit', { side: i, text: 'K.O. en un coup !' });
      } else if (LEVEL_DAMAGE.has(id)) {
        dmg = user.level;
      } else if (FIXED_DAMAGE[id]) {
        dmg = FIXED_DAMAGE[id];
      } else if (id === 'psywave') {
        dmg = Math.max(1, this.rng.int(1, Math.max(1, Math.floor(user.level * 1.5) - 1)));
      } else if (id === 'superfang') {
        dmg = Math.max(1, Math.floor(target.hp / 2));
      } else {
        const r = this.calcDamage(user, target, mv);
        dmg = r.damage; crit = crit || r.crit;
        if (r.crit && h === 0) this.emit('crit', { side: i, text: 'Coup critique !' });
      }
      if (dmg <= 0) { this.emit('miss', { side: i, text: `L'attaque de ${user.name} échoue !` }); return; }
      lastDamage = this.damage(target, dmg, { cause: 'move', from: user, moveId: id });
      total += lastDamage;
      if (target.fainted) break;
    }
    if (hits > 1) this.say(`Touché ${hits} fois !`, { side: i });

    const label = effectivenessLabel(eff);
    if (label.text && !LEVEL_DAMAGE.has(id) && !FIXED_DAMAGE[id]) this.emit('effect', { side: i, tone: label.tone, text: label.text });

    user.damageDealt += total;

    // Thaw: only a Fire move that can burn unfreezes in Gen 1.
    if (target.status === 'frz' && THAWING.has(id)) {
      target.status = null;
      this.emit('status', { ...this.snapshot(target), text: `${target.name} est dégelé !` });
    }

    // Drain, recoil, self-destruct, recharge, lock-in.
    if (DRAIN.has(id)) {
      const heal = Math.max(1, Math.floor(total / 2));
      this.heal(user, heal, `${user.name} absorbe de l'énergie !`);
    }
    if (mv.recoil && total > 0) {
      const rec = Math.max(1, Math.floor(total * mv.recoil[0] / mv.recoil[1]));
      this.say(`${user.name} souffre du contrecoup !`, { side: i });
      this.damage(user, rec, { cause: 'recoil' });
    }
    if (SELFDESTRUCT.has(id)) {
      this.say(`${user.name} explose !`, { side: i });
      this.damage(user, user.hp, { cause: 'selfdestruct' });
    }
    if (RECHARGE.has(id) && !target.fainted) user.volatiles.recharge = { moveId: id };
    if (TRAPPING.has(id) && !target.fainted) {
      target.volatiles.partiallytrapped = {
        turns: this.rng.weighted([[1, 37.5], [2, 37.5], [3, 12.5], [4, 12.5]]),
        damage: lastDamage, moveName: mv.nameFr,
      };
      this.say(`${target.name} est prisonnier de ${mv.nameFr} !`, { side: i });
    }
    if (THRASHING.has(id)) {
      if (!user.volatiles.thrashing) user.volatiles.thrashing = { moveId: id, turns: this.rng.int(2, 3) };
      this.tickThrash(user, i);
    }
    if (id === 'rage') user.volatiles.rage = { active: true };

    // Secondary effects (Gen 1 rolls them only if the target survived).
    if (mv.secondary && !target.fainted && total > 0) {
      this.rollSecondary(i, user, target, mv);
    }
  }

  tickThrash(user, i) {
    const t = user.volatiles.thrashing;
    if (!t) return;
    t.turns--;
    if (t.turns <= 0) {
      delete user.volatiles.thrashing;
      user.volatiles.confusion = { turns: this.rng.int(2, 5) };
      this.say(`${user.name} est épuisé et devient confus !`, { side: i });
    }
  }

  rollSecondary(i, user, target, mv) {
    const s = mv.secondary;
    if (!this.rng.chance((s.chance || 0) / 100)) return;
    if (s.self && s.self.boosts) { this.applyBoosts(i, user, s.self.boosts, user); return; }
    if (s.status) this.trySetStatus(i, target, s.status, mv.type);
    if (s.volatileStatus === 'flinch') target.volatiles.flinch = true;
    if (s.volatileStatus === 'confusion') this.tryConfuse(i, target);
    if (s.boosts) this.applyBoosts(i, target, s.boosts, user);
  }

  // -- damage maths --------------------------------------------------------

  /** Gen-1 critical-hit rate, driven by the species' BASE Speed. */
  critChance(user, mv) {
    let c = Math.floor(user.baseSpe / 2);
    if (user.volatiles.focusenergy) c = Math.floor(c / 2);          // the original bug
    else c = Math.max(1, Math.min(255, c * 2));
    if (HIGH_CRIT.has(mv.id) || (mv.critRatio || 1) >= 2) c = Math.max(1, Math.min(255, c * 4));
    else c = Math.floor(c / 2);
    return Math.max(0, Math.min(255, c));
  }

  typeEffect(type, defTypes) {
    if (type === '???') return 1;
    return effectiveness(type, defTypes);
  }

  calcDamage(user, target, mv, opts = {}) {
    const crit = opts.noCrit ? false : this.rng.int(0, 255) < this.critChance(user, mv);
    let level = user.level;
    const physical = mv.category === 'Physical';
    const atkKey = physical ? 'atk' : 'spc';
    const defKey = physical ? 'def' : 'spc';

    let attack = statOf(user, atkKey, crit);
    let defense = statOf(target, defKey, crit);

    // Screens apply inside the formula, and a critical hit ignores them.
    if (!crit) {
      if (physical && target.volatiles.reflect) defense *= 2;
      if (!physical && target.volatiles.lightscreen) defense *= 2;
    }
    if (crit) level *= 2;

    if (SELFDESTRUCT.has(mv.id) && physical) defense = Math.max(1, Math.floor(defense / 2));

    if (attack >= 256 || defense >= 256) {
      attack = Math.max(1, Math.floor(attack / 4) % 1024);
      defense = Math.max(1, Math.floor(defense / 4) % 1024);
    }

    let damage = Math.floor((level * 2) / 5) + 2;
    damage *= Math.max(1, mv.power);
    damage *= attack;
    damage = Math.floor(damage / defense);
    damage = Math.max(0, Math.min(997, Math.floor(damage / 50)));
    damage += 2;

    if (!opts.noStab && typesOf(user).includes(mv.type)) damage += Math.floor(damage / 2);

    if (!opts.typeless) {
      for (const t of typesOf(target)) {
        const m = this.typeEffect(mv.type, [t]);
        if (m > 1) damage = Math.floor(damage * 20 / 10);
        else if (m < 1 && m > 0) damage = Math.floor(damage * 5 / 10);
        else if (m === 0) damage = 0;
      }
    }
    if (damage === 0) return opts.raw ? { damage: 0, crit } : { damage: 0, crit };

    // The damage roll: 217..255 out of 255.
    damage = Math.floor(damage * this.rng.int(217, 255) / 255);
    damage = Math.max(1, damage);
    return { damage, crit };
  }

  accuracyCheck(user, target, mv) {
    const base = mv.accuracy === true ? 100 : mv.accuracy;
    let acc = (base / 100) * boostMultiplier(user.boosts.acc) * boostMultiplier(-target.boosts.eva);
    const byte = Math.max(1, Math.min(255, Math.floor(acc * 255)));
    return this.rng.int(0, 255) < byte;  // the famous 1/256 whiff
  }

  // -- applying results ----------------------------------------------------

  damage(mon, amount, { cause = 'move', from = null, moveId = null } = {}) {
    // Defensive guard: a non-finite figure here would silently poison every
    // downstream stat, so it is reported and neutralised instead.
    if (!Number.isFinite(amount)) { this.emit('enginewarning', { where: 'damage', cause, moveId }); return 0; }
    if (mon.fainted) return 0;
    amount = Math.max(0, Math.floor(amount));

    // Substitute soaks damage from the opponent's moves.
    const sub = mon.volatiles.substitute;
    if (sub && cause === 'move' && from && from.side !== mon.side) {
      const absorbed = Math.min(sub.hp, amount);
      sub.hp -= absorbed;
      this.emit('subdamage', { ...this.snapshot(mon), text: `Le clone encaisse le coup !` });
      if (sub.hp <= 0) {
        delete mon.volatiles.substitute;
        this.emit('subbreak', { ...this.snapshot(mon), text: `Le clone de ${mon.name} est détruit !` });
      }
      return absorbed;
    }

    const dealt = Math.min(mon.hp, amount);
    mon.hp -= dealt;
    mon.damageTaken += dealt;
    mon.lastDamageTaken = (cause === 'move' && from) ? dealt : 0;
    if (cause === 'move' && from) {
      mon.lastAttacker = from;
      // Gen 1's Counter only reflects Normal and Fighting physical damage.
      const src = moveId ? getMove(moveId) : null;
      if (src && src.category === 'Physical' && (src.type === 'Normal' || src.type === 'Fighting')) {
        mon.lastPhysicalTaken = dealt;
      }
      // Rage: getting hit raises Attack while raging.
      if (mon.volatiles.rage && !mon.fainted && dealt > 0) {
        this.applyBoosts(mon.side, mon, { atk: 1 }, mon, true);
      }
      // Bide stores what it takes.
      if (mon.volatiles.bide) mon.volatiles.bide.damage += dealt;
    }
    this.emit('damage', { ...this.snapshot(mon), amount: dealt, cause });
    if (mon.hp <= 0) this.faint(mon);
    return dealt;
  }

  heal(mon, amount, text) {
    if (!Number.isFinite(amount)) { this.emit('enginewarning', { where: 'heal' }); return 0; }
    if (mon.fainted) return 0;
    const healed = Math.min(mon.maxhp - mon.hp, Math.max(0, Math.floor(amount)));
    mon.hp += healed;
    this.emit('heal', { ...this.snapshot(mon), amount: healed, text });
    return healed;
  }

  faint(mon) {
    if (mon.fainted) return;
    const killer = mon.lastAttacker;
    if (killer && killer.side !== mon.side && !killer.fainted) killer.kos++;
    mon.fainted = true;
    mon.hp = 0;
    mon.volatiles = {};
    this.emit('faint', { ...this.snapshot(mon), text: `${mon.name} est K.O. !` });
  }

  trySetStatus(i, mon, status, moveType = null) {
    if (mon.fainted) return false;
    if (mon.volatiles.substitute) return false;
    if (mon.status) return false;
    if (mon.volatiles.mist && status !== 'slp') {
      this.say(`${mon.name} est protégé par la Brume !`, { side: i });
      return false;
    }
    const types = typesOf(mon);
    // Gen 1 type immunities to status.
    if ((status === 'psn' || status === 'tox') && (types.includes('Poison') || types.includes('Steel'))) return false;
    if (status === 'brn' && types.includes('Fire')) return false;
    if (status === 'frz' && types.includes('Ice')) return false;
    if (status === 'par' && moveType === 'Electric' && types.includes('Electric')) return false;

    mon.status = status;
    if (status === 'slp') mon.sleepTurns = this.rng.int(1, 7);
    if (status === 'tox') mon.toxicCounter = 1;
    const info = STATUS_FR[status];
    this.emit('status', { ...this.snapshot(mon), status, text: `${mon.name} est ${info.label} !` });
    return true;
  }

  tryConfuse(i, mon) {
    if (mon.fainted || mon.volatiles.confusion || mon.volatiles.substitute) return false;
    mon.volatiles.confusion = { turns: this.rng.int(2, 5) };
    this.emit('status', { ...this.snapshot(mon), text: `${mon.name} est confus !` });
    return true;
  }

  applyBoosts(i, mon, boosts, source, silent = false) {
    if (mon.fainted) return;
    const foreign = source && source.side !== mon.side;
    if (foreign && mon.volatiles.mist) {
      this.say(`${mon.name} est protégé par la Brume !`, { side: i });
      return;
    }
    if (foreign && mon.volatiles.substitute) return;
    for (const [rawKey, delta] of Object.entries(boosts)) {
      const key = rawKey === 'spa' || rawKey === 'spd' ? 'spc' : rawKey === 'accuracy' ? 'acc' : rawKey === 'evasion' ? 'eva' : rawKey;
      if (!(key in mon.boosts)) continue;
      if (key === 'spc' && boosts.spa !== undefined && boosts.spd !== undefined && rawKey === 'spd') continue; // Gen1 has one Special
      const before = mon.boosts[key];
      mon.boosts[key] = Math.max(-6, Math.min(6, before + delta));
      const changed = mon.boosts[key] - before;
      if (changed === 0) {
        if (!silent) this.say(`La ${labelOf(key)} de ${mon.name} ne peut plus ${delta > 0 ? 'augmenter' : 'baisser'} !`, { side: i });
        continue;
      }
      if (!silent) {
        const word = Math.abs(changed) >= 2 ? (changed > 0 ? 'augmente beaucoup' : 'baisse beaucoup') : (changed > 0 ? 'augmente' : 'baisse');
        this.emit('boost', { ...this.snapshot(mon), stat: key, delta: changed, text: `La ${labelOf(key)} de ${mon.name} ${word} !` });
      }
    }
  }

  applyStatusMove(i, user, target, mv) {
    let did = false;
    if (mv.status) did = this.trySetStatus(i, target, mv.status, mv.type) || did;
    if (mv.volatileStatus === 'confusion') did = this.tryConfuse(i, target) || did;
    if (mv.boosts) {
      const to = (mv.target === 'self') ? user : target;
      this.applyBoosts(i, to, mv.boosts, user);
      did = true;
    }
    if (mv.self && mv.self.boosts) { this.applyBoosts(i, user, mv.self.boosts, user); did = true; }
    if (!did) this.say('Mais cela échoue !', { side: i });
  }

  // -- end of turn ---------------------------------------------------------

  endOfTurn() {
    for (const side of this.sides) {
      const mon = this.active(side.index);
      if (mon.fainted) continue;
      const i = side.index;

      if (mon.status === 'brn') {
        this.say(`${mon.name} souffre de sa brûlure !`, { side: i });
        this.damage(mon, Math.max(1, Math.floor(mon.maxhp / 16)), { cause: 'brn' });
      } else if (mon.status === 'psn') {
        this.say(`${mon.name} souffre du poison !`, { side: i });
        this.damage(mon, Math.max(1, Math.floor(mon.maxhp / 16)), { cause: 'psn' });
      } else if (mon.status === 'tox') {
        this.say(`Le poison ronge ${mon.name} !`, { side: i });
        this.damage(mon, Math.max(1, Math.floor(mon.maxhp / 16) * mon.toxicCounter), { cause: 'tox' });
        mon.toxicCounter = Math.min(15, mon.toxicCounter + 1);
      }
      if (mon.fainted) continue;

      if (mon.volatiles.leechseed) {
        const foe = this.foeOf(i);
        const drain = Math.max(1, Math.floor(mon.maxhp / 16));
        this.say(`${mon.name} est vidé de son énergie !`, { side: i });
        const taken = this.damage(mon, drain, { cause: 'leechseed' });
        if (!foe.fainted) this.heal(foe, taken, null);
      }

      for (const m of mon.moves) if (m.disabled > 0) {
        m.disabled--;
        if (m.disabled === 0) this.say(`${getMove(m.id).nameFr} de ${mon.name} est réactivée !`, { side: i });
      }
      if (mon.volatiles.mist?.turns !== undefined && --mon.volatiles.mist.turns <= 0) delete mon.volatiles.mist;
    }
    this.checkFaints();
  }

  checkFaints() {
    if (this.ended) return;
    for (const side of this.sides) {
      const mon = this.active(side.index);
      if (mon.hp <= 0 && !mon.fainted) this.faint(mon);
    }
    for (const side of this.sides) {
      const alive = side.team.filter((m) => !m.fainted);
      if (!alive.length) {
        this.ended = true;
        this.winner = 1 - side.index;
        this.emit('end', {
          winner: this.winner,
          text: `${this.sides[this.winner].trainer} remporte la rencontre !`,
        });
        return;
      }
    }
  }

  finishByAttrition() {
    const score = this.sides.map((s) => s.team.reduce((a, m) => a + m.hp / m.maxhp, 0));
    this.ended = true;
    this.winner = score[0] === score[1] ? null : (score[0] > score[1] ? 0 : 1);
    this.emit('end', { winner: this.winner, attrition: true, text: 'Temps réglementaire écoulé !' });
  }

  /** Who is still standing, for the post-match report. */
  result() {
    return {
      winner: this.winner,
      turns: this.turn,
      sides: this.sides.map((s) => ({
        name: s.name,
        remaining: s.team.filter((m) => !m.fainted).length,
        team: s.team.map((m) => ({
          uid: m.uid, name: m.name, hp: m.hp, maxhp: m.maxhp, fainted: m.fainted,
          kos: m.kos, damageDealt: m.damageDealt, damageTaken: m.damageTaken,
          turnsPlayed: m.turnsPlayed, status: m.status,
        })),
      })),
    };
  }
}

function labelOf(key) {
  return { atk: 'Attaque', def: 'Défense', spc: 'Spécial', spe: 'Vitesse', acc: 'Précision', eva: 'Esquive' }[key] || key;
}

// ---------------------------------------------------------------------------
// Moves that need bespoke logic
// ---------------------------------------------------------------------------

const STATUS_HANDLERS = {
  splash: (b, i, u) => b.say(`${u.name} s'agite dans tous les sens… mais rien ne se passe !`, { side: i }),

  teleport: (b, i, u) => b.say(`Impossible de fuir une rencontre officielle !`, { side: i }),
  roar: (b, i, u) => b.say('Mais cela échoue !', { side: i }),
  whirlwind: (b, i, u) => b.say('Mais cela échoue !', { side: i }),

  recover: (b, i, u) => healHalf(b, i, u),
  softboiled: (b, i, u) => healHalf(b, i, u),

  rest: (b, i, u) => {
    if (u.hp === u.maxhp) { b.say('Mais cela échoue !', { side: i }); return; }
    u.status = 'slp';
    u.sleepTurns = 2;
    b.heal(u, u.maxhp, `${u.name} s'endort et récupère toute son énergie !`);
  },

  haze: (b, i, u, t) => {
    b.say('Toutes les altérations disparaissent !', { side: i });
    for (const side of b.sides) {
      const m = b.active(side.index);
      m.boosts = { atk: 0, def: 0, spc: 0, spe: 0, acc: 0, eva: 0 };
      for (const k of ['confusion', 'leechseed', 'reflect', 'lightscreen', 'mist', 'focusenergy']) delete m.volatiles[k];
    }
    // Gen 1 quirk: Haze cures the opponent's status but leaves sleep/freeze
    // locked in place for one more action.
    if (t.status && t.status !== 'slp' && t.status !== 'frz') t.status = null;
    if (u.status && u.status !== 'slp' && u.status !== 'frz') u.status = null;
    b.emit('status', { ...b.snapshot(t) });
  },

  reflect: (b, i, u) => {
    if (u.volatiles.reflect) { b.say('Mais cela échoue !', { side: i }); return; }
    u.volatiles.reflect = true;
    b.say(`${u.name} s'entoure d'un mur de lumière : sa Défense grimpe !`, { side: i });
  },
  lightscreen: (b, i, u) => {
    if (u.volatiles.lightscreen) { b.say('Mais cela échoue !', { side: i }); return; }
    u.volatiles.lightscreen = true;
    b.say(`${u.name} s'entoure d'un voile : son Spécial défensif grimpe !`, { side: i });
  },
  mist: (b, i, u) => {
    u.volatiles.mist = { turns: 99 };
    b.say(`${u.name} s'entoure de brume !`, { side: i });
  },
  focusenergy: (b, i, u) => {
    u.volatiles.focusenergy = true;
    b.say(`${u.name} se concentre… (mais en Gen 1, cela lui porte malheur)`, { side: i });
  },

  substitute: (b, i, u) => {
    const cost = Math.floor(u.maxhp / 4);
    if (u.volatiles.substitute) { b.say(`${u.name} a déjà un clone !`, { side: i }); return; }
    if (u.hp <= cost) { b.say(`${u.name} n'a pas assez d'énergie !`, { side: i }); return; }
    b.damage(u, cost, { cause: 'substitute' });
    u.volatiles.substitute = { hp: cost + 1 };
    b.emit('substitute', { ...b.snapshot(u), text: `${u.name} crée un clone !` });
  },

  leechseed: (b, i, u, t) => {
    if (typesOf(t).includes('Grass')) { b.say(`Ça n'affecte pas ${t.name}…`, { side: i }); return; }
    if (t.volatiles.leechseed) { b.say('Mais cela échoue !', { side: i }); return; }
    t.volatiles.leechseed = true;
    b.say(`${t.name} est infecté par les graines !`, { side: i });
  },

  toxic: (b, i, u, t) => { if (!b.trySetStatus(i, t, 'tox', 'Poison')) b.say('Mais cela échoue !', { side: i }); },

  disable: (b, i, u, t) => {
    const usable = t.moves.filter((m) => m.pp > 0 && m.disabled === 0);
    if (!usable.length) { b.say('Mais cela échoue !', { side: i }); return; }
    const pick = b.rng.pick(usable);
    pick.disabled = b.rng.int(1, 8);
    b.say(`${getMove(pick.id).nameFr} de ${t.name} est bloquée !`, { side: i });
  },

  mimic: (b, i, u, t) => {
    const pool = t.moves.filter((m) => !u.moves.some((x) => x.id === m.id));
    if (!pool.length) { b.say('Mais cela échoue !', { side: i }); return; }
    const pick = b.rng.pick(pool);
    const slot = u.moves.find((m) => m.id === 'mimic');
    if (slot) { slot.id = pick.id; slot.maxpp = 5; slot.pp = 5; }
    b.say(`${u.name} copie ${getMove(pick.id).nameFr} !`, { side: i });
  },

  transform: (b, i, u, t) => {
    if (!u.transformed) {
      u.transformed = { stats: u.stats, types: u.types, moves: u.moves, num: u.num };
    }
    u.stats = { ...t.stats, hp: u.stats.hp };
    u.types = typesOf(t).slice();
    u.num = t.num;
    u.boosts = { ...t.boosts };
    u.moves = t.moves.map((m) => ({ id: m.id, pp: 5, maxpp: 5, disabled: 0 }));
    b.emit('transform', { ...b.snapshot(u), text: `${u.name} se transforme en ${t.name} !`, intoNum: t.num });
  },

  conversion: (b, i, u, t) => {
    u.volatiles.conversion = { types: typesOf(t).slice() };
    b.say(`${u.name} prend le type de ${t.name} !`, { side: i });
  },

  counter: (b, i, u, t) => {
    const taken = u.lastPhysicalTaken || 0;
    if (!taken) { b.say('Mais cela échoue !', { side: i }); return; }
    b.say(`${u.name} riposte !`, { side: i });
    b.damage(t, taken * 2, { cause: 'move', from: u, moveId: 'counter' });
    u.lastPhysicalTaken = 0;
  },

  bide: (b, i, u, t) => {
    if (!u.volatiles.bide) {
      u.volatiles.bide = { turns: b.rng.int(2, 3), damage: 0 };
      b.say(`${u.name} accumule de l'énergie !`, { side: i });
      return;
    }
    const st = u.volatiles.bide;
    st.turns--;
    if (st.turns > 0) { b.say(`${u.name} accumule de l'énergie !`, { side: i }); return; }
    const dmg = st.damage * 2;
    delete u.volatiles.bide;
    if (dmg <= 0) { b.say('Mais cela échoue !', { side: i }); return; }
    b.say(`${u.name} libère toute son énergie !`, { side: i });
    b.damage(t, dmg, { cause: 'move', from: u, moveId: 'bide' });
  },

  dreameater: (b, i, u, t, mv) => {
    if (t.status !== 'slp') { b.say('Mais cela échoue !', { side: i }); return; }
    const r = b.calcDamage(u, t, mv);
    if (r.crit) b.emit('crit', { side: i, text: 'Coup critique !' });
    const dealt = b.damage(t, r.damage, { cause: 'move', from: u, moveId: 'dreameater' });
    u.damageDealt += dealt;
    b.heal(u, Math.max(1, Math.floor(dealt / 2)), `${u.name} dévore le rêve !`);
  },

  struggle: (b, i, u, t) => {
    const mv = { id: 'struggle', type: 'Normal', power: 50, category: 'Physical', critRatio: 1, accuracy: 100 };
    const r = b.calcDamage(u, t, mv);
    const dealt = b.damage(t, r.damage, { cause: 'move', from: u, moveId: 'struggle' });
    u.damageDealt += dealt;
    b.say(`${u.name} souffre du contrecoup !`, { side: i });
    b.damage(u, Math.max(1, Math.floor(dealt / 2)), { cause: 'recoil' });
  },
};

function healHalf(b, i, u) {
  if (u.hp === u.maxhp) { b.say('Mais cela échoue !', { side: i }); return; }
  b.heal(u, Math.floor(u.maxhp / 2), `${u.name} récupère de l'énergie !`);
}

export { statOf, typesOf };
