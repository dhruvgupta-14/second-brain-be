import { addDays, diffDays, formatDay, maxDay, monthStart, startOfWeek, weekdayOf } from '../utils/dates.js';

const MAX_LOOKBACK = 400;

/**
 * Statistics for one habit from the set of days it was done ('YYYY-MM-DD' strings).
 *
 * Returns:
 *  doneToday, dueToday   whether it's done / belongs on today's list
 *  streak                { count, unit: 'day' | 'week' } (weekly habits count weeks that met their target)
 *  week, month           { done, target }
 *  rate30                completion % over the last 30 days, or null before there is anything to measure
 *  recentDone            days within the last 14 on which it was done (for the history strip)
 */
export function computeHabitStats(habit, logs, today) {
  const freq = habit.frequencyType ?? 'DAILY';
  const days = habit.daysOfWeek ?? [];
  const weeklyTarget = Math.max(habit.targetPerWeek ?? 1, 1);
  const start = habit.startDate ?? (habit.createdAt ? formatDay(new Date(habit.createdAt)) : today);

  const scheduled = (day) => (freq === 'SPECIFIC_DAYS' ? days.includes(weekdayOf(day)) : true);

  const done = (day) => logs.has(day);
  const countLogs = (from, to) => {
    let n = 0;
    for (let d = from; d <= to; d = addDays(d, 1)) if (done(d)) n++;
    return n;
  };
  const countScheduled = (from, to) => {
    let n = 0;
    for (let d = from; d <= to; d = addDays(d, 1)) if (scheduled(d)) n++;
    return n;
  };
  /** How many completions "should" have happened in [from, to]. */
  const expected = (from, to) => {
    if (from > to) return 0;
    if (freq === 'DAILY') return diffDays(from, to) + 1;
    if (freq === 'SPECIFIC_DAYS') return countScheduled(from, to);
    return Math.round((weeklyTarget * (diffDays(from, to) + 1)) / 7);
  };

  const weekTarget = freq === 'DAILY' ? 7 : freq === 'SPECIFIC_DAYS' ? Math.max(days.length, 1) : weeklyTarget;
  const weekStart = startOfWeek(today);
  const weekDone = countLogs(weekStart, today);

  const monthFrom = monthStart(today);
  const monthDone = countLogs(monthFrom, today);
  const monthTarget = expected(maxDay(monthFrom, start), today);

  const rangeFrom = maxDay(start, addDays(today, -29));
  const den = expected(rangeFrom, today);
  let num = 0;
  if (den > 0) {
    if (freq === 'SPECIFIC_DAYS') {
      for (let d = rangeFrom; d <= today; d = addDays(d, 1)) if (scheduled(d) && done(d)) num++;
    } else num = countLogs(rangeFrom, today);
    if (freq === 'WEEKLY') num = Math.min(num, den);
  }
  const rate30 = den > 0 ? Math.min(100, Math.round((num / den) * 100)) : null;

  // ── streak ──
  let count = 0;
  let unit = 'day';
  if (freq === 'DAILY') {
    let d = done(today) ? today : addDays(today, -1);
    while (done(d) && count < MAX_LOOKBACK * 9) {
      count++;
      d = addDays(d, -1);
    }
  } else if (freq === 'SPECIFIC_DAYS') {
    for (let i = 0; i < MAX_LOOKBACK; i++) {
      const d = addDays(today, -i);
      if (!scheduled(d)) continue;
      if (done(d)) count++;
      else if (d === today) continue; // today isn't over yet
      else break;
    }
  } else {
    unit = 'week';
    let ws = weekStart;
    if (countLogs(ws, addDays(ws, 6)) >= weeklyTarget) count++;
    ws = addDays(ws, -7);
    for (let i = 0; i < 60; i++, ws = addDays(ws, -7)) {
      if (countLogs(ws, addDays(ws, 6)) >= weeklyTarget) count++;
      else break;
    }
  }

  const recentDone = [];
  for (let i = 13; i >= 0; i--) {
    const d = addDays(today, -i);
    if (done(d)) recentDone.push(d);
  }

  const doneToday = done(today);
  const dueToday = freq === 'WEEKLY' ? weekDone < weeklyTarget || doneToday : scheduled(today) || doneToday;

  return {
    doneToday,
    dueToday,
    streak: { count, unit },
    week: { done: weekDone, target: weekTarget },
    month: { done: monthDone, target: monthTarget },
    rate30,
    recentDone,
  };
}
