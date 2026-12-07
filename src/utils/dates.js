/**
 * Calendar-day helpers. A "day" is a plain 'YYYY-MM-DD' string and all arithmetic is done in
 * UTC, so it can never be shifted by a time zone or daylight-saving change.
 */
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MS = 86_400_000;

export const parseDay = (day) => new Date(`${day}T00:00:00Z`);
export const formatDay = (d) => d.toISOString().slice(0, 10);

export const isRealDay = (s) => {
  if (!DAY_RE.test(s)) return false;
  const d = parseDay(s);
  return !Number.isNaN(d.getTime()) && formatDay(d) === s; // rejects 2026-02-31
};

export const addDays = (day, n) => formatDay(new Date(parseDay(day).getTime() + n * MS));
/** 0 = Sunday … 6 = Saturday */
export const weekdayOf = (day) => parseDay(day).getUTCDay();
/** Weeks run Monday–Sunday. */
export const startOfWeek = (day) => addDays(day, -((weekdayOf(day) + 6) % 7));
export const monthStart = (day) => `${day.slice(0, 8)}01`;
export const diffDays = (from, to) => Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / MS);
export const maxDay = (a, b) => (a > b ? a : b);
export const minDay = (a, b) => (a < b ? a : b);

/** Fallback only: clients send their own local date as ?today=. */
export function serverToday() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
