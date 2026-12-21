import { it, expect } from 'vitest';
import { workoutStats } from '../src/routes/workoutStats.js';

it('separates all-time records from weekly totals and counts bodyweight reps without adding load', async () => {
  const row = (date, name, kg, reps) => ({ date, minutes: 20, exercises: [{ name, muscle: 'Legs', sets: [{ kg, reps }] }] });
  const result = await workoutStats([
    row('2024-01-02', 'Squat', 80, 5), row('2026-01-04', 'squat', 65, 8),
    row('2026-01-05', 'SQUAT', 62.25, 6), row('2026-01-05', 'Jump', 0, 10),
    row('2026-01-06', 'Jump', 0, 12), row('2026-01-08', 'Squat', 100, 5),
  ], '2026-01-06');
  expect(result.weeks).toHaveLength(8);
  expect(result.weeks.at(-1)).toMatchObject({ sessions: 3, minutes: 60, sets: 3, volume: 373.5, reps: 28 });
  expect(result.weeks.at(-1).muscles[0]).toMatchObject({ name: 'Legs', sets: 3 });
  expect(result.weeks.at(-2).volume).toBe(520);
  expect(result.records.map((r) => [r.kg, r.reps])).toEqual([[0, 12], [80, 5]]);
});
