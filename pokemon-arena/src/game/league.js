/**
 * Competition structure: two divisions of ten arenas playing a double
 * round-robin, plus a straight knockout cup. Promotion and relegation carry
 * the career across seasons.
 */
export const TEAMS_PER_DIVISION = 10;
export const MATCHDAYS = (TEAMS_PER_DIVISION - 1) * 2;   // 18
export const PRESEASON_DAYS = 10;
export const MATCHDAY_INTERVAL = 7;
export const SEASON_LENGTH = PRESEASON_DAYS + MATCHDAYS * MATCHDAY_INTERVAL + 14;

export const POINTS_WIN = 3;
export const POINTS_DRAW = 1;

/** Day (within the season) on which matchday `round` is played, 1-indexed. */
export function matchdayDay(round) {
  return PRESEASON_DAYS + (round - 1) * MATCHDAY_INTERVAL + 1;
}

export const CUP_ROUNDS = [
  { name: 'Seizièmes', day: 24, size: 16 },
  { name: 'Quarts', day: 52, size: 8 },
  { name: 'Demi-finales', day: 80, size: 4 },
  { name: 'Finale', day: 115, size: 2 },
];

/**
 * Berger tables: a double round-robin where each team plays every other team
 * home and away, and nobody is idle.
 */
export function buildFixtures(teamIds, rng) {
  const ids = teamIds.slice();
  if (ids.length % 2) ids.push(null);
  const n = ids.length;
  const rounds = [];
  const arr = ids.slice();
  for (let r = 0; r < n - 1; r++) {
    const pairs = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i], b = arr[n - 1 - i];
      if (a === null || b === null) continue;
      // Alternate home advantage round by round.
      pairs.push(r % 2 === 0 ? { home: a, away: b } : { home: b, away: a });
    }
    rounds.push(pairs);
    arr.splice(1, 0, arr.pop());     // rotate, keeping the first fixed
  }
  const second = rounds.map((pairs) => pairs.map((p) => ({ home: p.away, away: p.home })));
  const all = [...rounds, ...second];
  return all;
}

export function emptyTableRow(teamId) {
  return { teamId, played: 0, won: 0, drawn: 0, lost: 0, konFor: 0, konAgainst: 0, points: 0, form: [] };
}

export function applyResult(table, homeId, awayId, result) {
  const h = table[homeId], a = table[awayId];
  h.played++; a.played++;
  h.konFor += result.homeRemaining; h.konAgainst += result.awayRemaining;
  a.konFor += result.awayRemaining; a.konAgainst += result.homeRemaining;
  if (result.winner === 'home') { h.won++; a.lost++; h.points += POINTS_WIN; h.form.push('V'); a.form.push('D'); }
  else if (result.winner === 'away') { a.won++; h.lost++; a.points += POINTS_WIN; a.form.push('V'); h.form.push('D'); }
  else { h.drawn++; a.drawn++; h.points += POINTS_DRAW; a.points += POINTS_DRAW; h.form.push('N'); a.form.push('N'); }
  for (const row of [h, a]) if (row.form.length > 6) row.form.shift();
}

/** Sorted standings: points, then Pokémon-difference, then Pokémon "for". */
export function standings(table) {
  return Object.values(table).slice().sort((x, y) =>
    (y.points - x.points)
    || ((y.konFor - y.konAgainst) - (x.konFor - x.konAgainst))
    || (y.konFor - x.konFor)
    || x.teamId.localeCompare(y.teamId));
}

export function positionOf(table, teamId) {
  return standings(table).findIndex((r) => r.teamId === teamId) + 1;
}

/** Seed a single-elimination bracket from an ordered list of team ids. */
export function buildCupBracket(teamIds, rng) {
  const seeds = rng.shuffle(teamIds.slice());
  const pairs = [];
  for (let i = 0; i < seeds.length; i += 2) pairs.push({ home: seeds[i], away: seeds[i + 1] });
  return pairs;
}
