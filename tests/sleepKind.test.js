import { expect, it } from 'vitest';
import { sleepResource } from '../src/resources/sleep.js';

it('keeps older sleep clients compatible and accepts explicit naps', () => {
  const row = { startAt: '2026-12-01T13:00:00+05:30', endAt: '2026-12-01T13:45:00+05:30' };
  expect(sleepResource.createSchema.parse(row)).toEqual(row);
  expect(sleepResource.updateSchema.parse({ kind: 'nap' })).toEqual({ kind: 'nap' });
  expect(sleepResource.updateSchema.safeParse({ kind: 'invalid' }).success).toBe(false);
});
