/** Pure-logic tests: no database, no HTTP. */
import { describe, expect, it } from 'vitest';
import { measurableProgress } from '../src/lib/goalProgress.js';
import { computeHabitStats } from '../src/lib/habitStats.js';
import { addDays, diffDays, isRealDay, startOfWeek, weekdayOf } from '../src/utils/dates.js';
import { snippet } from '../src/utils/text.js';

describe('day arithmetic', () => {
  it('rejects days that do not exist', () => {
    expect(isRealDay('2026-02-28')).toBe(true);
    expect(isRealDay('2026-02-31')).toBe(false);
    expect(isRealDay('2026-2-1')).toBe(false);
    expect(isRealDay('nonsense')).toBe(false);
  });
  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(diffDays('2026-09-14', '2026-09-20')).toBe(6);
  });
  it('starts weeks on Monday', () => {
    expect(weekdayOf('2026-09-20')).toBe(0); // a Sunday
    expect(startOfWeek('2026-09-20')).toBe('2026-09-14');
    expect(startOfWeek('2026-09-14')).toBe('2026-09-14');
  });
});

describe('measurable goal progress', () => {
  it('measures savings from zero', () => expect(measurableProgress(null, 350_000, 1_000_000)).toBe(35));
  it('measures a goal where the number goes down', () => expect(measurableProgress(82, 78.5, 75)).toBe(50));
  it('clamps to 0–100', () => {
    expect(measurableProgress(0, 120, 100)).toBe(100);
    expect(measurableProgress(50, 40, 100)).toBe(0);
  });
  it('is null when nothing is measurable', () => {
    expect(measurableProgress(null, null, 10)).toBeNull();
    expect(measurableProgress(null, 5, null)).toBeNull();
  });
});

describe('habit statistics', () => {
  const today = '2026-09-20'; // Sunday
  const logs = (...days) => new Set(days);

  it('counts a daily streak and does not break it before today is over', () => {
    const s = computeHabitStats({ frequencyType: 'DAILY', startDate: '2026-09-01' }, logs('2026-09-17', '2026-09-18', '2026-09-19'), today);
    expect(s.streak).toEqual({ count: 3, unit: 'day' });
    expect(s.doneToday).toBe(false);
  });
  it('includes today in the streak once it is done', () => {
    const s = computeHabitStats({ frequencyType: 'DAILY', startDate: '2026-09-01' }, logs('2026-09-19', '2026-09-20'), today);
    expect(s.streak.count).toBe(2);
    expect(s.doneToday).toBe(true);
  });
  it('resets a daily streak after a missed day', () => {
    const s = computeHabitStats({ frequencyType: 'DAILY', startDate: '2026-09-01' }, logs('2026-09-16', '2026-09-18', '2026-09-19'), today);
    expect(s.streak.count).toBe(2);
  });
  it('only counts scheduled days for specific-day habits', () => {
    // Mon/Wed/Fri habit. Fri 18th, Wed 16th, Mon 14th all done → streak 3, even though other days are empty.
    const s = computeHabitStats(
      { frequencyType: 'SPECIFIC_DAYS', daysOfWeek: [1, 3, 5], startDate: '2026-09-01' },
      logs('2026-09-14', '2026-09-16', '2026-09-18'),
      today,
    );
    expect(s.streak.count).toBe(3);
    expect(s.dueToday).toBe(false); // Sunday isn't scheduled
  });
  it('measures weekly habits in weeks and reports week progress', () => {
    const s = computeHabitStats(
      { frequencyType: 'WEEKLY', targetPerWeek: 3, startDate: '2026-08-01' },
      logs('2026-09-14', '2026-09-16', '2026-09-18', '2026-09-08', '2026-09-09', '2026-09-10'),
      today,
    );
    expect(s.week).toEqual({ done: 3, target: 3 });
    expect(s.streak).toEqual({ count: 2, unit: 'week' });
  });
  it('has no completion rate before the habit has a history', () => {
    const s = computeHabitStats({ frequencyType: 'DAILY', startDate: '2026-09-21' }, logs(), today);
    expect(s.rate30).toBeNull();
  });
  it('computes a 30-day completion rate', () => {
    const days = Array.from({ length: 15 }, (_, i) => addDays('2026-09-06', i)); // 15 of the last 15 days
    const s = computeHabitStats({ frequencyType: 'DAILY', startDate: '2026-09-06' }, new Set(days), today);
    expect(s.rate30).toBe(100);
  });
});

describe('search snippets', () => {
  it('shows text around the match', () => {
    const text = `${'word '.repeat(60)}needle ${'more '.repeat(60)}`;
    const s = snippet(text, 'needle', 20);
    expect(s).toContain('needle');
    expect(s.length).toBeLessThan(80);
  });
});
