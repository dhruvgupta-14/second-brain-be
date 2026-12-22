import { expect, it } from 'vitest';
import { pickThree } from '../src/services/library/rediscover.js';

it('samples three different older items stably within a day', async () => {
  const rows = Array.from({ length:50 }, (_, i) => i);
  const picks = await pickThree(rows, '2026-12-22');
  expect(new Set(picks).size).toBe(3);
  expect(await pickThree(rows, '2026-12-22')).toEqual(picks);
  expect(await pickThree(rows, '2026-12-23')).not.toEqual(picks);
});
