import { it, expect } from 'vitest';
import { periods, report } from '../src/services/report.js';

it('aligns incomplete periods and whole calendar months including leap days', () => {
  const span = (date, unit = 'month') => periods({ date, today:'2026-03-12', unit });
  expect(span('2026-03-01').previous.to).toBe('2026-02-12');
  expect(span('2024-03-31').previous.to).toBe('2024-02-29');
  expect(span('2026-03-12','week').current.from).toBe('2026-03-09');
  expect(span('2026-03-12','year').previous.to).toBe('2025-03-12');
});

it('skips empty sleep dates and caps weekly credits separately', () => {
  const from = '2026-03-09', to = '2026-03-15';
  const rows = new Map([[from,{ sleep:420 }],[to,{ sleep:480 }]]);
  const { totals } = report({ from, to }, rows, [
    { _id:'a', startDate:from, frequencyType:'WEEKLY', targetPerWeek:1 },
    { _id:'b', startDate:from, frequencyType:'SPECIFIC_DAYS', daysOfWeek:[1] },
  ], new Map([['a',new Set([from,to])]]));
  expect(totals.averageSleep).toBe(450);
  expect(totals.consistency).toBe(50);
});
