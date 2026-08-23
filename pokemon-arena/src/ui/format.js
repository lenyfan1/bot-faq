import { SEASON_LENGTH } from '../game/league.js';

export function money(n) {
  const v = Math.round(n || 0);
  const s = Math.abs(v).toLocaleString('fr-FR');
  return `${v < 0 ? '−' : ''}${s} ₽`;
}

/** Compact money for tight columns: 1,2 M ₽ / 84 k ₽ */
export function moneyShort(n) {
  const v = Math.round(n || 0);
  const a = Math.abs(v);
  const sign = v < 0 ? '−' : '';
  if (a >= 1e6) return `${sign}${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace('.', ',')} M`;
  if (a >= 1000) return `${sign}${Math.round(a / 1000)} k`;
  return `${sign}${a}`;
}

export function seasonDayOf(day) { return ((day - 1) % SEASON_LENGTH) + 1; }

export function dayLabel(day) {
  const sd = seasonDayOf(day);
  return `Sem. ${Math.ceil(sd / 7)} · J${sd}`;
}

export function ratingClass(r) {
  if (r >= 7.5) return 's1';
  if (r >= 6.5) return 's2';
  if (r >= 5.5) return 's3';
  return 's4';
}

export function abilityClass(ca) {
  if (ca >= 70) return 's1';
  if (ca >= 55) return 's2';
  if (ca >= 42) return 's3';
  return 's4';
}

export function pct(v) { return `${Math.round(v)} %`; }

export function signed(n, digits = 0) {
  const v = Number(n).toFixed(digits);
  return `${n > 0 ? '+' : ''}${v}`;
}

export function formString(form) {
  if (!form || !form.length) return '—';
  return form.slice(-5).join(' ');
}
