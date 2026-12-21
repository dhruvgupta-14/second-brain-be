import { expect, it } from 'vitest';
import { followingAlert, scheduleInstant, reminderBody } from '../src/routes/reminders.js';

const rule = { title: 'Study', start: '2026-01-31', time: '08:00', frequency: 'monthly', zone: 'Asia/Kolkata' };

it('computes real instants and catches up missed alerts only once', () => {
  expect(scheduleInstant(rule, rule.start).toISOString()).toBe('2026-01-31T02:30:00.000Z');
  expect(followingAlert(rule, new Date('2026-02-15')).toISOString()).toBe('2026-02-28T02:30:00.000Z');
  expect(followingAlert({ ...rule, frequency: 'once' }, new Date())).toBeNull();
  expect(reminderBody.safeParse({ ...rule, time: '24:00' }).success).toBe(false);
});

it('preserves local reminder time across daylight saving changes', () => {
  const daily = { ...rule, zone: 'America/New_York', frequency: 'daily' };
  expect(followingAlert(daily, new Date('2026-03-07T15:00Z')).toISOString()).toBe('2026-03-08T12:00:00.000Z');
});
