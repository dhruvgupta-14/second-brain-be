import { it, expect } from 'vitest';
import { moodResource } from '../src/resources/mood.js';

it('validates all three scores and bounded activity labels', () => {
  const row = { date: '2026-04-02', time: '14:20', mood: 4, energy: 3, stress: 1, activities: ['Reading'] };
  expect(moodResource.createSchema.parse(row)).toEqual(row);
  for (const patch of [{ mood: 0 }, { stress: 6 }, { energy: 2.5 }, { activities: ['  '] }]) {
    expect(moodResource.updateSchema.safeParse(patch).success).toBe(false);
  }
});
