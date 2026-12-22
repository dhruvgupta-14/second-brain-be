import { expect, it } from 'vitest';
import { SavingsGoalResource } from '../src/resources/savings.js';

it('allows overfunding but rejects negative contributions', () => {
  const valid = (amountPaise) => SavingsGoalResource.createSchema.safeParse({
    title: 'Trip', target: 100, deadline: null, deposits: [{ date: '2026-12-22', amountPaise }],
  }).success;
  expect(valid(110)).toBe(true);
  expect(valid(-1)).toBe(false);
});
