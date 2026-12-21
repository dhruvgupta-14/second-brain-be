import { it, expect } from 'vitest';
import { waterResource } from '../src/resources/water.js';
import { targetResource, logRange } from '../src/resources/health.js';

it('requires a real date, a time and whole millilitres', () => {
  const row = { date: '2024-02-29', time: '09:15', ml: 250 };
  expect(waterResource.createSchema.parse(row)).toEqual(row);
  for (const patch of [{ ml: -1 }, { ml: 2.3 }, { time: '25:00' }, { date: '2025-02-29' }])
    expect(waterResource.createSchema.safeParse({ ...row, ...patch }).success).toBe(false);
  expect(logRange.safeParse({ from: '2026-05-12', to: '2026-05-10' }).success).toBe(false);
  expect(targetResource.upsertFilter({ key: 'water', value: 2000 })).toEqual({ key: 'water' });
  expect(targetResource.createSchema.safeParse({ key: 'water', value: 0 }).success).toBe(false);
});
