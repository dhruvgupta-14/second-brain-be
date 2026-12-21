import { expect, it } from 'vitest';
import { dashboardWeekStart } from '../src/services/dashboard.service.js';

it('starts this week at midnight Monday in India, including across New Year', () => {
  const start = dashboardWeekStart('2025-01-05', '2025-01-04T18:30:00Z');
  expect(start.toISOString()).toBe('2024-12-29T18:30:00.000Z');
});

it('respects an explicit Monday boundary even if the device offset has changed', () => {
  const start = dashboardWeekStart('2025-11-02', '2025-11-02T05:00:00Z', '2025-10-27T04:00:00Z');
  expect(start.toISOString()).toBe('2025-10-27T04:00:00.000Z');
});

it('ignores a week boundary from a different week and falls back to Monday UTC', () => {
  expect(dashboardWeekStart('2025-06-04', undefined, '2024-06-01T00:00:00Z').toISOString()).toBe('2025-06-02T00:00:00.000Z');
});
