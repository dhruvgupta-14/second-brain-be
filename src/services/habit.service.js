import { trusted } from '../lib/filters.js';
import { computeHabitStats } from '../lib/habitStats.js';
import { HabitLog } from '../models/action.js';
import { addDays, serverToday } from '../utils/dates.js';
import { Errors } from '../utils/errors.js';

const LOOKBACK_DAYS = 400;

/** Attaches `stats` to serialized habits using their completion logs. */
export async function attachHabitStats(habits, today = serverToday()) {
  if (habits.length === 0) return [];
  const logs = await HabitLog.find({
    habitId: trusted({ $in: habits.map((h) => h.id) }),
    date: trusted({ $gte: addDays(today, -LOOKBACK_DAYS) }),
  })
    .select('habitId date')
    .lean();

  const byHabit = new Map();
  for (const log of logs) {
    const key = String(log.habitId);
    if (!byHabit.has(key)) byHabit.set(key, new Set());
    byHabit.get(key).add(log.date);
  }
  return habits.map((h) => ({ ...h, stats: computeHabitStats(h, byHabit.get(h.id) ?? new Set(), today) }));
}

/** Check or un-check a habit for one day. Unchecking removes the log. */
export async function setHabitLog(habitId, date, completed) {
  if (date > addDays(serverToday(), 1)) throw Errors.validation({ date: ['You can only log today or earlier.'] });
  if (completed) {
    await HabitLog.updateOne({ habitId, date }, { $set: { completed: true } }, { upsert: true });
  } else {
    await HabitLog.deleteOne({ habitId, date });
  }
}

export async function recentLogDays(habitId, today, days = 120) {
  const logs = await HabitLog.find({ habitId, date: trusted({ $gte: addDays(today, -days) }) })
    .select('date')
    .sort({ date: 1 })
    .lean();
  return logs.map((l) => l.date);
}
