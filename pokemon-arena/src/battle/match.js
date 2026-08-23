/**
 * Match orchestration: wraps the raw Battle in something the UI (and the
 * headless league simulator) can both drive, and turns the result into the
 * per-Pokémon ratings a manager game needs.
 */
import { Battle } from './engine.js';
import { chooseAction } from './ai.js';
import { RNG } from '../core/rng.js';

export class MatchSession {
  /**
   * @param {object} o
   * @param {object} o.home  { name, trainer, roster, tactics, skill, controller }
   * @param {object} o.away
   * @param {RNG} o.rng
   * @param {number|null} o.humanSide  0, 1 or null for a fully simulated match
   */
  constructor({ home, away, rng, humanSide = null }) {
    this.humanSide = humanSide;
    this.config = [home, away];
    this.rng = rng;
    this.battle = new Battle({
      sides: [home, away].map((s) => ({
        name: s.name, trainer: s.trainer, roster: s.roster,
        tactics: s.tactics || {}, controller: s.controller || 'ai',
      })),
      rng,
    });
    this.pending = null;
    this.finished = false;
  }

  start() { return this.battle.start(); }

  /** Whether the human manager owes the engine a decision right now. */
  awaitingInput() {
    if (this.battle.ended || this.humanSide === null) return false;
    const opts = this.battle.options(this.humanSide);
    if (opts.forced) return false;
    return true;
  }

  aiAction(side) {
    const cfg = this.config[side];
    return chooseAction(this.battle, side, {
      skill: cfg.skill ?? 0.75,
      mentality: cfg.tactics?.mentality || 'equilibre',
      leadOrder: cfg.tactics?.leadOrder || null,
      rng: this.rng,
    });
  }

  /**
   * Resolve a turn. `humanAction` is required when `awaitingInput()` is true.
   * Fainted Pokémon are replaced before the next turn begins.
   */
  step(humanAction = null) {
    if (this.battle.ended) return [];
    const actions = [null, null];
    for (const side of [0, 1]) {
      if (side === this.humanSide && humanAction) actions[side] = humanAction;
      else actions[side] = this.aiAction(side);
    }
    const events = this.battle.runTurn(actions);
    events.push(...this.replaceFainted());
    return events;
  }

  /**
   * Bring in replacements for anything that fainted. The human side is left
   * alone: the manager picks who comes in, via `chooseReplacement`.
   */
  replaceFainted() {
    const out = [];
    if (this.battle.ended) return out;
    for (const side of [0, 1]) {
      if (side === this.humanSide) continue;
      const mon = this.battle.active(side);
      if (!mon.fainted) continue;
      const act = this.aiAction(side);
      const index = act.type === 'switch' ? act.index
        : this.battle.sides[side].team.findIndex((m) => !m.fainted);
      if (index === undefined || index < 0) continue;
      this.battle.doSwitch(side, index);
      out.push(...this.battle.drain());
    }
    return out;
  }

  /** Send in the manager's replacement after a knockout. */
  chooseReplacement(index) {
    if (this.humanSide === null || this.battle.ended) return [];
    this.battle.doSwitch(this.humanSide, index);
    return this.battle.drain();
  }

  /** True while the manager owes the engine a replacement. */
  needsReplacement() {
    if (this.battle.ended || this.humanSide === null) return false;
    return this.battle.active(this.humanSide).fainted;
  }

  /** Run the whole thing with no interaction. Used for the other fixtures. */
  runToEnd(maxTurns = 400) {
    const savedHuman = this.humanSide;
    this.humanSide = null;                 // nobody to wait for in a headless run
    const all = this.start();
    let guard = 0;
    while (!this.battle.ended && guard++ < maxTurns) all.push(...this.step());
    if (!this.battle.ended) this.battle.finishByAttrition();
    this.humanSide = savedHuman;
    return all;
  }

  report() {
    const r = this.battle.result();
    for (const side of r.sides) {
      for (const m of side.team) m.rating = ratePerformance(m, side);
    }
    return r;
  }
}

/**
 * FM-style 0–10 match rating.
 *
 * Damage dealt relative to what the Pokémon can be expected to deal, KOs, and
 * whether it survived. Deliberately generous around 6.0 so that a rating of
 * 8+ means something.
 */
export function ratePerformance(m, side) {
  let r = 6.0;
  const share = m.damageDealt / Math.max(1, m.maxhp);
  r += Math.min(2.4, share * 0.85);
  r += m.kos * 0.85;
  if (m.fainted) r -= 0.9;
  if (!m.fainted && m.turnsPlayed > 0) r += 0.35;
  if (m.turnsPlayed === 0) return 0;         // never entered the arena
  if (m.damageDealt === 0 && m.turnsPlayed > 2) r -= 0.8;
  return Math.max(1, Math.min(10, Math.round(r * 10) / 10));
}

/** Fast headless result for fixtures the manager is not attending. */
export function simulateFixture(home, away, seed) {
  const s = new MatchSession({ home, away, rng: new RNG(seed) });
  s.runToEnd();
  return s.report();
}
