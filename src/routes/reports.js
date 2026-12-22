import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { Task, Goal, Habit, HabitLog } from '../models/action.js';
import { Expense } from '../models/expense.js';
import { Income } from '../resources/income.js';
import { JournalEntry } from '../models/journal.js';
import { SleepSession } from '../models/sleep.js';
import { Term } from '../models/term.js';
import { WatchEntry } from '../models/watch.js';
import { Item } from '../models/item.js';
import { day } from '../validators/common.js';
import { localClock, timeZone } from '../utils/schedule.js';
import { addDays, parseDay } from '../utils/dates.js';
import { sendOk } from '../utils/response.js';
import { trusted } from '../lib/filters.js';
import { periods, report } from '../services/report.js';

const query = z.object({ date:day, today:day, zone:timeZone, unit:z.enum(['week','month','year']) })
  .refine((q) => q.date <= q.today && q.date >= '1001-01-01', 'Select a past or current period.');

export async function buildReport(input) {
  const { current, previous } = periods(input);
  const from = previous.from, to = current.to;
  const clock = localClock(input.zone);
  const counts = new Map();
  function add(date, key, value = 1) {
    if (date < from || date > to) return;
    if (!counts.has(date)) counts.set(date, {});
    const day = counts.get(date);
    day[key] = (day[key] || 0) + value;
  }
  const range = () => trusted({ $gte:from, $lte:to });
  async function stamped(model, key, field, filter = {}) {
    const rows = model.find({ ...filter, [field]:trusted({ $gte:parseDay(addDays(from,-1)), $lt:parseDay(addDays(to,2)) }) })
      .select(field).lean().cursor();
    for await (const r of rows) add(clock(r[field]).date, key);
  }
  async function dated(model, key, field, filter = {}, value = 1) {
    const rows = await model.aggregate([
      { $match:{ ...filter, [field]:{ $gte:from, $lte:to } } },
      { $group:{ _id:'$' + field, total:{ $sum:value } } },
    ]);
    rows.forEach((r) => add(r._id, key, r.total));
  }
  const [habits, history] = await Promise.all([
    Habit.find({ isArchived:false }).select('startDate createdAt frequencyType daysOfWeek targetPerWeek').lean(),
    HabitLog.find({ completed:true, date:range() }).select('date habitId').lean(),
    stamped(Task,'tasks','completedAt',{ status:'DONE' }),
    stamped(Goal,'goals','completedAt',{ status:'COMPLETED' }),
    stamped(Term,'terms','createdAt'), stamped(Item,'saved','createdAt',{ deletedAt:null }),
    dated(Expense,'expenses','date',{},'$amountPaise'), dated(Income,'income','date',{},'$amountPaise'),
    dated(SleepSession,'sleep','sleepDate',{}, { $divide:[{ $subtract:['$endAt','$startAt'] },60000] }),
    dated(JournalEntry,'journal','date'), dated(WatchEntry,'watched','watchedOn',{ status:'WATCHED' }),
  ]);
  const logs = new Map();
  for (const h of habits) h.startDate ||= clock(h.createdAt).date;
  for (const entry of history) {
    const id = String(entry.habitId);
    if (!logs.has(id)) logs.set(id, new Set());
    logs.get(id).add(entry.date);
    add(entry.date, 'habits');
  }
  return { current:report(current, counts, habits, logs), previous:report(previous, counts, habits, logs) };
}

export function reportsRouter() {
  const router = Router();
  router.get('/', validate({ query }), async (_req, res) => sendOk(res, await buildReport(res.locals.query)));
  return router;
}
