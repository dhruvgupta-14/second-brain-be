import { expect, it } from 'vitest';
import { weightResource } from '../src/resources/weight.js';
import { targetResource } from '../src/resources/health.js';

it('supports decimal weights, nullable measurements and independent targets', () => {
  const body = { date: '2026-09-02', time: '11:45', kg: 72.4, chest: null, waist: 80 };
  expect(weightResource.createSchema.parse(body)).toEqual(body);
  expect(weightResource.updateSchema.safeParse({ hips: -5 }).success).toBe(false);
  expect(targetResource.createSchema.safeParse({ key: 'weight', value: 70.4 }).success).toBe(true);
  expect(targetResource.createSchema.safeParse({ key: 'water', value: 70.4 }).success).toBe(false);
});
