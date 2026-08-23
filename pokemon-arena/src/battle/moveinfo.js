import { move as getMove } from '../core/dex.js';
import { PHYSICAL_TYPES } from '../core/types.js';

/** Presentation-friendly view of a move, used by the UI and the AI. */
export function getMoveInfo(id) {
  const m = getMove(id);
  return {
    ...m,
    physical: m.category === 'Physical',
    accText: m.accuracy === true ? '—' : `${m.accuracy}%`,
    powerText: m.power ? String(m.power) : '—',
  };
}
export { PHYSICAL_TYPES };
