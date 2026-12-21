import { expect, it } from 'vitest';
import { scheduled } from '../src/resources/medicines.js';
import { medicineBody } from '../src/routes/medicines.js';
import { followingAlert } from '../src/routes/reminders.js';

const row = { title: 'Example', start: '2026-12-01', end: '2026-12-08', frequency: 'weekly',
  zone: 'Asia/Kolkata', time: '08:00', notify: true };

it('restricts weekly entries to the start weekday and includes the last day', () => {
  expect(['2026-11-24', '2026-12-01', '2026-12-02', '2026-12-08', '2026-12-15']
    .map((date) => scheduled(row, date))).toEqual([false, true, false, true, false]);
  expect(scheduled({ ...row, frequency: 'daily' }, '2026-12-02')).toBe(true);
});

it('stops alerts on the last local day and rejects backwards ranges', () => {
  expect(followingAlert(row, new Date('2026-12-01T03:00Z')).toISOString()).toBe('2026-12-08T02:30:00.000Z');
  expect(followingAlert(row, new Date('2026-12-08T02:30Z'))).toBeNull();
  expect(medicineBody.safeParse({ ...row, end: '2026-11-30' }).success).toBe(false);
});
