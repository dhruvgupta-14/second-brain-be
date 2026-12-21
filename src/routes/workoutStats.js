import { Router } from 'express';
import { z } from 'zod';
import { trusted } from '../lib/filters.js';
import { validate } from '../middleware/validate.js';
import { Workout } from '../resources/workouts.js';
import { addDays, startOfWeek } from '../utils/dates.js';
import { sendOk } from '../utils/response.js';
import { day } from '../validators/common.js';

const blank = () => ({ sets: 0, reps: 0, volume: 0 });
function accumulate(row, reps, kg) {
  row.sets++;
  row.reps += reps;
  row.volume = (Math.round(row.volume * 100) + Math.round(kg * 100) * reps) / 100;
}

// Read the session cursor once. Records span the entire history through the chosen week.
export async function workoutStats(rows, through) {
  const monday = startOfWeek(through);
  const weeks = Array.from({ length: 8 }, (_, i) => ({
    start: addDays(monday, (i - 7) * 7), sessions: 0, minutes: 0, muscles: [], ...blank(),
  }));
  const records = new Map();
  for await (const row of rows) {
    if (row.date > through) continue;
    const week = row.date >= weeks[0].start && weeks.find((w) => w.start === startOfWeek(row.date));
    if (week) {
      week.sessions++;
      week.minutes += row.minutes;
    }
    for (const exercise of row.exercises) {
      const key = exercise.name.toLowerCase().trim().replace(/\s+/g, ' ');
      const record = records.get(key) || { name: exercise.name, kg: -1, reps: 0 };
      let muscle;
      if (week) {
        muscle = week.muscles.find((item) => item.name === exercise.muscle);
        if (!muscle) {
          muscle = { name: exercise.muscle, ...blank() };
          week.muscles.push(muscle);
        }
      }
      for (const { reps, kg } of exercise.sets) {
        if (kg > record.kg || (kg === record.kg && reps > record.reps)) {
          Object.assign(record, { kg, reps, date: row.date });
        }
        if (week) {
          accumulate(week, reps, kg);
          accumulate(muscle, reps, kg);
        }
      }
      records.set(key, record);
    }
  }
  return { weeks, records: [...records.values()].sort((a, b) => a.name.localeCompare(b.name)) };
}

export function workoutStatsRouter() {
  const router = Router();
  router.get('/', validate({ query: z.object({ through: day }) }), async (_req, res) => {
    const { through } = res.locals.query;
    const rows = Workout.find({ date: trusted({ $lte: through }) }).sort({ date: 1, time: 1 })
      .select('date minutes exercises').lean().cursor();
    sendOk(res, await workoutStats(rows, through));
  });
  return router;
}
