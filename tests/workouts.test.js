import { expect, it } from 'vitest';
import { workoutResource, planResource } from '../src/resources/workouts.js';

const exercise = { name: 'Squats', muscle: 'Legs', sets: [{ reps: 12, kg: 0 }, { reps: 10, kg: 12.5 }] };
const plan = { title: 'Leg day', exercises: [exercise] };
it('separates reusable routines from dated sessions and allows bodyweight sets', () => {
  expect(planResource.createSchema.parse(plan)).toEqual(plan);
  expect(workoutResource.createSchema.safeParse(plan).success).toBe(false);
  expect(workoutResource.createSchema.safeParse({ ...plan, minutes: 40, date: '2026-11-21', time: '15:20' }).success).toBe(true);
});
it('rejects missing sets, invalid reps and negative loads', () => {
  for (const sets of [[], [{ reps: 0, kg: 5 }], [{ reps: 4.5, kg: 8 }], [{ reps: 5, kg: -1 }]])
    expect(planResource.updateSchema.safeParse({ exercises: [{ ...exercise, sets }] }).success).toBe(false);
});
