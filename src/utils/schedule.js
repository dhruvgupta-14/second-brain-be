import { z } from 'zod';
import { addDays, formatDay, parseDay, weekdayOf } from './dates.js';

export const timeZone = z.string().max(80).refine((timeZone) => {
  try { new Intl.DateTimeFormat('en', { timeZone }); return true; } catch { return false; }
}, 'Invalid time zone.');

export function localClock(zone) {
  const format = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return (instant) => {
    const parts = Object.fromEntries(format.formatToParts(instant).map(({ type, value }) => [type, value]));
    return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
  };
}

export function nextDate({ frequency, days, start }, date, inclusive = false) {
  const first = inclusive ? date : addDays(date, 1);
  if (frequency === 'daily') return first;
  if (frequency === 'yearly') {
    const anniversary = (year) => {
      const date = year + start.slice(4);
      return formatDay(parseDay(date)) === date ? date : year + '-02-28';
    };
    const year = Number(first.slice(0, 4));
    return anniversary(year) >= first ? anniversary(year) : anniversary(year + 1);
  }
  if (frequency === 'monthly') {
    const target = Number(start.slice(-2));
    const d = parseDay(first);
    function align() {
      const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
      d.setUTCDate(Math.min(target, end.getUTCDate()));
    }
    align();
    if (formatDay(d) < first) {
      d.setUTCMonth(d.getUTCMonth() + 1, 1);
      align();
    }
    return formatDay(d);
  }
  const allowed = frequency === 'weekly' ? [weekdayOf(start)] : days;
  for (let i = 0; i < 7; i++) {
    const day = addDays(first, i);
    if (allowed.includes(weekdayOf(day))) return day;
  }
  throw new Error('Choose a weekday.');
}
