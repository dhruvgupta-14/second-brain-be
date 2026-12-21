import { Router } from 'express';
import { z } from 'zod';
import { trusted } from '../lib/filters.js';
import { validate } from '../middleware/validate.js';
import { DoseLog, scheduled } from '../resources/medicines.js';
import { addDays } from '../utils/dates.js';
import { Errors } from '../utils/errors.js';
import { sendOk } from '../utils/response.js';
import { localClock } from '../utils/schedule.js';
import { serialize } from '../utils/serialize.js';
import { day, idParams } from '../validators/common.js';
import { initial, Reminder, reminderBody } from './reminders.js';

export const medicineBody = reminderBody.extend({
  frequency: z.enum(['daily', 'weekly']), notify: z.boolean(),
  instructions: z.string().trim().max(500).default(''), end: day.nullable().default(null),
}).refine((r) => !r.end || r.end >= r.start, { path: ['end'], message: 'End before start.' });

function schedule(body) {
  const row = initial(body);
  return { ...row, medicine: true, pendingDay: null, dueAt: body.notify ? row.dueAt : null };
}
const fields = 'title time start end frequency instructions notify zone';
const match = (req) => ({ _id: req.params.id, medicine: true });

export function medicinesRouter() {
  const router = Router();
  router.get('/', validate({ query: z.object({ date: day }) }), async (_req, res) => {
    const { date } = res.locals.query;
    const [rows, history] = await Promise.all([
      Reminder.find({ medicine: true }).select(fields).sort({ time: 1 }).lean(),
      DoseLog.find({ date: trusted({ $gte: addDays(date, -29), $lte: date }) }).sort({ date: -1, time: -1 }).lean(),
    ]);
    sendOk(res, serialize({ rows: rows.map((r) => ({ ...r, scheduled: scheduled(r, date) })), history }));
  });
  router.get('/:id', validate({ params: idParams }), async (req, res) => {
    const row = await Reminder.findOne(match(req)).select(fields).lean();
    if (!row) throw Errors.notFound('Schedule');
    sendOk(res, serialize(row));
  });
  router.post('/', validate({ body: medicineBody }), async (req, res) => {
    const row = await Reminder.create(schedule(req.body));
    sendOk(res, { id: row.id }, 201);
  });
  router.patch('/:id', validate({ params: idParams, body: medicineBody }), async (req, res) => {
    const row = await Reminder.findOneAndUpdate(match(req), { $set: schedule(req.body) });
    if (!row) throw Errors.notFound('Schedule');
    sendOk(res, { updated: true });
  });
  router.delete('/:id', validate({ params: idParams }), async (req, res) => {
    await Reminder.deleteOne(match(req));
    sendOk(res, { deleted: true });
  });
  router.post('/:id/log', validate({ params: idParams, body: z.object({
    date: day, status: z.enum(['taken', 'skipped', 'clear']),
  }) }), async (req, res) => {
    const { date, status } = req.body;
    const key = { scheduleId: req.params.id, date };
    if (status === 'clear') {
      await DoseLog.deleteOne(key);
    } else {
      const row = await Reminder.findOne(match(req)).lean();
      if (!row) throw Errors.notFound('Schedule');
      if (!scheduled(row, date) || date > localClock(row.zone)(new Date()).date)
        throw Errors.validation({ date: ['Choose a scheduled date up to today.'] });
      await DoseLog.updateOne(key, { $set: { status }, $setOnInsert: { title: row.title, time: row.time } }, { upsert: true });
      await Reminder.updateOne({ ...match(req), pendingDay: date }, { $set: { pendingAt: null, pushPending: false } });
    }
    sendOk(res, { updated: true });
  });
  return router;
}
