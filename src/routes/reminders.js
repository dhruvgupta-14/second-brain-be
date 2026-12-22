import { DoseLog } from '../resources/medicines.js';
import { Temporal } from '@js-temporal/polyfill';
import { Router } from 'express';
import { model, Schema } from 'mongoose';
import { z } from 'zod';
import { trusted } from '../lib/filters.js';
import { validate } from '../middleware/validate.js';
import { baseOptions, requiredDay } from '../models/common.js';
import { localClock, nextDate, timeZone } from '../utils/schedule.js';
import { Errors } from '../utils/errors.js';
import { sendOk } from '../utils/response.js';
import { serialize } from '../utils/serialize.js';
import { day, idParams, nameField } from '../validators/common.js';

export const Reminder = model('Reminder', new Schema({
  source: { type: String, unique: true, sparse: true },
  medicine: Boolean, end: String, instructions: String, notify: Boolean, pendingDay: String,
  title: String, start: requiredDay, time: String, zone: String, frequency: String,
  dueAt: { type: Date, index: true }, pendingAt: Date, doneAt: Date, pushPending: Boolean, leaseUntil: Date,
}, baseOptions));

export const reminderBody = z.object({
  title: nameField('reminder'), start: day, time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  zone: timeZone, frequency: z.enum(['once', 'daily', 'weekly', 'monthly']),
});

export function scheduleInstant(r, date) {
  const local = Temporal.PlainDateTime.from(date + 'T' + r.time);
  return new Date(local.toZonedDateTime(r.zone).epochMilliseconds);
}

// Keep one outstanding alert per reminder and advance from the original schedule.
// A sleeping server catches up once instead of sending a burst for missed dates.
export function followingAlert(r, now) {
  if (r.frequency === 'once') return null;
  const today = localClock(r.zone)(now).date;
  const candidate = scheduleInstant(r, nextDate(r, today, true));
  const next = candidate > now ? candidate : scheduleInstant(r, nextDate(r, today));
  return r.end && localClock(r.zone)(next).date > r.end ? null : next;
}

export async function checkReminders(now = new Date()) {
  const ready = await Reminder.find({ dueAt: trusted({ $lte: now }) }).lean();
  for (const r of ready) {
    if (r.medicine) {
      const clock = localClock(r.zone);
      const date = clock(r.dueAt).date;
      const dueAt = followingAlert(r, now);
      // Never send yesterday's medicine alert after downtime.
      const show = date === clock(now).date && !await DoseLog.exists({ date, scheduleId: r._id });
      await Reminder.updateOne({ _id: r._id, dueAt: r.dueAt },
        { $set: { pendingAt: show ? r.dueAt : null, pendingDay: date, dueAt, pushPending: show } });
      continue;
    }
    await Reminder.updateOne({ _id: r._id, dueAt: r.dueAt },
      { $set: { pendingAt: r.dueAt, dueAt: followingAlert(r, now), pushPending: true } });
  }
}

export function initial(body) {
  const now = new Date();
  let dueAt = scheduleInstant(body, body.start);
  if (body.frequency !== 'once' && body.start < localClock(body.zone)(now).date) dueAt = followingAlert(body, now);
  return { ...body, dueAt, pendingAt: null, doneAt: null, pushPending: false };
}

export function remindersRouter() {
  const router = Router();
  router.get('/', async (_req, res) => {
    const rows = await Reminder.find({ $or: [{ medicine: trusted({ $ne: true }) },
      { dueAt: trusted({ $ne: null }) }, { pendingAt: trusted({ $ne: null }) }] })
      .select('-pushPending -instructions').sort({ createdAt: -1 }).lean();
    sendOk(res, serialize(rows));
  });
  router.get('/:id', validate({ params: idParams }), async (req, res) => {
    const row = await Reminder.findOne({ _id: req.params.id, source: null, medicine: trusted({ $ne: true }) }).select('-pushPending -leaseUntil').lean();
    if (!row) throw Errors.notFound('Reminder');
    sendOk(res, serialize(row));
  });
  router.post('/', validate({ body: reminderBody }), async (req, res) => {
    const created = await Reminder.create(initial(req.body));
    sendOk(res, { id: created.id }, 201);
  });
  router.post('/check', async (_req, res) => {
    await checkReminders();
    sendOk(res, { checked: true });
  });
  router.patch('/:id', validate({ params: idParams, body: reminderBody }), async (req, res) => {
    const updated = await Reminder.findOneAndUpdate({ _id: req.params.id, source: null, medicine: trusted({ $ne: true }) }, { $set: initial(req.body) });
    if (!updated) throw Errors.notFound('Reminder');
    sendOk(res, { updated: true });
  });
  router.post('/:id/respond', validate({ params: idParams, body: z.object({
    action: z.enum(['done', 'snooze']), pendingAt: z.iso.datetime(),
  }) }), async (req, res) => {
    const snooze = req.body.action === 'snooze';
    const result = await Reminder.updateOne({ _id: req.params.id, pendingAt: new Date(req.body.pendingAt) },
      { $set: { pendingAt: snooze ? new Date(Date.now() + 600000) : null, pushPending: snooze, doneAt: snooze ? null : new Date() } });
    if (!result.modifiedCount) throw Errors.conflict('ALERT_CHANGED', 'This reminder has already changed.');
    sendOk(res, { updated: true });
  });
  router.delete('/:id', validate({ params: idParams }), async (req, res) => {
    await Reminder.deleteOne({ _id: req.params.id, source: null, medicine: trusted({ $ne: true }) });
    sendOk(res, { deleted: true });
  });
  return router;
}
