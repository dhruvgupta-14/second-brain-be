import { Router } from 'express';
import { z } from 'zod';
import { trusted } from '../lib/filters.js';
import { validate } from '../middleware/validate.js';
import { SleepSession } from '../models/sleep.js';
import { HealthTarget } from '../resources/health.js';
import { DoseLog, scheduled } from '../resources/medicines.js';
import { MoodEntry } from '../resources/mood.js';
import { ScreenEntry } from '../resources/screen.js';
import { WaterEntry } from '../resources/water.js';
import { WeightEntry } from '../resources/weight.js';
import { Workout } from '../resources/workouts.js';
import { sendOk } from '../utils/response.js';
import { day } from '../validators/common.js';
import { Reminder } from './reminders.js';

export function healthRouter() {
  const router = Router();
  router.get('/', validate({ query: z.object({ today: day }) }), async (_req, res) => {
    const { today: date } = res.locals.query;
    const latest = { date: -1, time: -1, createdAt: -1 };
    const [water, sleep, weight, workouts, mood, screen, schedules, logs, targets] = await Promise.all([
      WaterEntry.find({ date }).select('ml').lean(),
      SleepSession.find({ sleepDate: date }).select('startAt endAt').lean(),
      WeightEntry.findOne({ date: trusted({ $lte: date }) }).sort(latest).select('kg date -_id').lean(),
      Workout.find({ date }).select('minutes').lean(),
      MoodEntry.findOne({ date }).sort(latest).select('mood').lean(),
      ScreenEntry.find({ date }).select('minutes').lean(),
      Reminder.find({ medicine: true, start: trusted({ $lte: date }) }).select('start end frequency').lean(),
      DoseLog.find({ date }).select('scheduleId status').lean(),
      HealthTarget.find().select('key value').lean(),
    ]);
    const due = schedules.filter((r) => scheduled(r, date));
    const taken = new Set(logs.filter((r) => r.status === 'taken').map((r) => String(r.scheduleId)));
    const minutes = (rows) => rows.reduce((n, r) => n + r.minutes, 0);
    sendOk(res, {
      water: water.reduce((n, r) => n + r.ml, 0),
      sleep: sleep.reduce((n, r) => n + (r.endAt - r.startAt) / 60000, 0),
      weight, workouts: minutes(workouts), screen: minutes(screen), mood: mood?.mood ?? null,
      medicine: { taken: due.filter((r) => taken.has(String(r._id))).length, total: due.length },
      targets: Object.fromEntries(targets.map((r) => [r.key, r.value])),
    });
  });
  return router;
}
