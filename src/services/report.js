import { Temporal } from '@js-temporal/polyfill';
import { addDays, startOfWeek, weekdayOf } from '../utils/dates.js';

export function periods({ unit, date, today }) {
  const ref = Temporal.PlainDate.from(date);
  const start = unit === 'week' ? ref.subtract({ days:ref.dayOfWeek - 1 }) :
    ref.with(unit === 'year' ? { month:1, day:1 } : { day:1 });
  const step = { [unit + 's']:1 };
  const previous = start.subtract(step);
  const last = start.add(step).subtract({ days:1 });
  const partial = today < last.toString();
  const end = partial ? Temporal.PlainDate.from(today) : last;
  const until = partial ? end.subtract(step) : start.subtract({ days:1 });
  return { current:{ from:start.toString(), to:end.toString() },
    previous:{ from:previous.toString(), to:until.toString() } };
}

const metrics = ['tasks','goals','expenses','income','sleep','terms','watched','journal','saved','habits'];
export function report(range, counts, habits, logs) {
  const days = [];
  for (let date = range.from; date <= range.to; date = addDays(date, 1)) {
    const values = Object.fromEntries(metrics.map((key) => [key, counts.get(date)?.[key] ?? 0]));
    days.push({ date, ...values, target:0, met:0 });
  }
  // Count scheduled weekdays only. Limit weekly targets to eligible days and
  // cap the credit for each habit so extra completions cannot offset missed ones.
  for (const h of habits) {
    const weeks = new Map();
    const done = logs.get(String(h._id));
    for (const row of days) {
      if (row.date < h.startDate) continue;
      const hit = done?.has(row.date);
      if (h.frequencyType === 'SPECIFIC_DAYS' && !h.daysOfWeek.includes(weekdayOf(row.date))) continue;
      if (h.frequencyType !== 'WEEKLY') {
        row.target++;
        if (hit) row.met++;
      } else {
        const key = startOfWeek(row.date);
        if (!weeks.has(key)) weeks.set(key, []);
        weeks.get(key).push(row);
      }
    }
    for (const week of weeks.values()) {
      const n = Math.min(h.targetPerWeek || 1, week.length);
      const hits = week.filter((r) => done?.has(r.date)).length;
      week.at(-1).target += n;
      week.at(-1).met += Math.min(hits, n);
    }
  }
  const sum = (key) => days.reduce((n, r) => n + r[key], 0);
  const totals = Object.fromEntries(metrics.map((key) => [key, sum(key)]));
  totals.sleepDays = days.filter((r) => r.sleep > 0).length;
  totals.averageSleep = totals.sleepDays ? Math.round(totals.sleep / totals.sleepDays) : null;
  totals.consistency = sum('target') ? Math.round(100 * sum('met') / sum('target')) : null;
  return { ...range, days, totals };
}
