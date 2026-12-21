import { it, expect } from 'vitest';
import { occurrenceOnOrAfter } from '../src/resources/countdowns.js';

it('keeps today, moves past anniversaries forward and handles leap birthdays', () => {
  const birthday = { date: '2000-02-29', yearly: true };
  expect(occurrenceOnOrAfter(birthday, '2026-02-28')).toBe('2026-02-28');
  expect(occurrenceOnOrAfter(birthday, '2027-03-01')).toBe('2028-02-29');
  expect(occurrenceOnOrAfter({ ...birthday, yearly: false }, '2027-03-01')).toBe('2000-02-29');
});
