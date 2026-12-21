import { it, expect } from 'vitest';
import { calendarQuery, localClock } from '../src/routes/calendar.js';

it('limits the calendar to valid six-week windows and device zones', () => {
  const params = { from: '2026-01-01', to: '2026-02-11', zone: 'Asia/Kolkata' };
  expect(calendarQuery.safeParse(params).success).toBe(true);
  for (const patch of [{ to: '2026-02-12' }, { to: '2025-12-31' }, { zone: 'xx' }])
    expect(calendarQuery.safeParse({ ...params, ...patch }).success).toBe(false);
});

it('groups instants on the local day', () => {
  expect(localClock('Asia/Kolkata')(new Date('2025-12-31T18:35:00Z'))).toEqual({ date: '2026-01-01', time: '00:05' });
});
