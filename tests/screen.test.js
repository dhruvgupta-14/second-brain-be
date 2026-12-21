import { expect, it } from 'vitest';
import { screenResource } from '../src/resources/screen.js';
import { targetResource } from '../src/resources/health.js';

it('validates app durations and daily limits as whole minutes', () => {
  const body = { app: ' Mail ', date: '2026-12-12', time: '17:05', category: 'Work' };
  expect(screenResource.createSchema.parse({ ...body, minutes: 45 }).app).toBe('Mail');
  for (const value of [0, -2, 1.5, 1441]) {
    expect(screenResource.updateSchema.safeParse({ minutes: value }).success).toBe(false);
    expect(targetResource.createSchema.safeParse({ key: 'screen', value }).success).toBe(false);
  }
});
