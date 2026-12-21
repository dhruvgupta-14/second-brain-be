import { it, expect } from 'vitest';
import { nextDate } from '../src/utils/schedule.js';
import { routineSchema } from '../src/routes/routines.js';

it('clamps monthly dates and restores the original day after February', () => {
  const r = { frequency: 'monthly', start: '2024-01-31' };
  expect(nextDate(r, r.start)).toBe('2024-02-29');
  expect(nextDate(r, '2024-02-29')).toBe('2024-03-31');
});

it('supports custom weekdays, weekly and daily scheduling', () => {
  const r = { frequency: 'custom', start: '2025-01-01', zone: 'Asia/Kolkata', title: 'Study' };
  expect(routineSchema.safeParse(r).success).toBe(false);
  expect(nextDate({ ...r, days: [1, 5] }, r.start, true)).toBe('2025-01-03');
  expect(nextDate({ ...r, frequency: 'weekly' }, r.start)).toBe('2025-01-08');
  expect(nextDate({ ...r, frequency: 'daily' }, r.start)).toBe('2025-01-02');
});
