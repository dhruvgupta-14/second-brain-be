import { Router } from 'express';
import { model, Schema } from 'mongoose';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { Task } from '../models/action.js';
import { baseOptions, requiredDay } from '../models/common.js';
import { Errors } from '../utils/errors.js';
import { localClock, nextDate, timeZone } from '../utils/schedule.js';
import { sendOk } from '../utils/response.js';
import { serialize } from '../utils/serialize.js';
import { day, idParams, nameField } from '../validators/common.js';

export const Routine = model('Routine', new Schema({
  title: String, start: requiredDay, next: requiredDay, zone: String,
  frequency: String, days: [Number], paused: { type: Boolean, default: false },
}, baseOptions));

export const routineSchema = z.object({
  title: nameField('task'), start: day, zone: timeZone, frequency: z.enum(['daily', 'weekly', 'monthly', 'custom']),
  days: z.array(z.number().int().min(0).max(6)).max(7).default([]),
}).refine((v) => v.frequency !== 'custom' || v.days.length, 'Choose at least one weekday.');

const todayFor = (r) => localClock(r.zone)(new Date()).date;

export async function generateTasks() {
  const active = await Routine.find({ paused: false }).lean();
  let count = 0;
  for (const r of active) {
    const today = todayFor(r);
    // Retry safely after a restart. A unique occurrence key prevents concurrent duplicate inserts.
    for (let i = 0; r.next <= today && i < 100; i++) {
      const occurrence = r._id + ':' + r.next;
      const write = await Task.updateOne({ occurrence }, { $setOnInsert: { title: r.title, dueDate: r.next, occurrence, createdAt: new Date(), updatedAt: new Date() } },
        { upsert: true, timestamps: false });
      count += write.upsertedCount;
      const next = nextDate(r, r.next);
      const moved = await Routine.updateOne({ _id: r._id, next: r.next, paused: false }, { $set: { next } });
      if (!moved.modifiedCount) break;
      r.next = next;
    }
  }
  return count;
}

export function routineRouter() {
  const router = Router();
  router.get('/', async (_req, res) => sendOk(res, serialize(await Routine.find().sort({ next: 1 }).lean())));
  router.post('/sync', async (_req, res) => sendOk(res, { created: await generateTasks() }));
  router.post('/', validate({ body: routineSchema }), async (req, res) => {
    const r = req.body;
    if (r.start < todayFor(r)) throw Errors.validation({ start: ['Choose today or a future date.'] });
    const next = nextDate(r, r.start, true);
    const result = await Routine.create({ ...r, next });
    await generateTasks();
    sendOk(res, { id: result.id }, 201);
  });
  router.patch('/:id', validate({ params: idParams, body: z.object({ action: z.enum(['pause', 'resume', 'skip']), next: day }) }), async (req, res) => {
    const r = await Routine.findById(req.params.id).lean();
    if (!r) throw Errors.notFound('Schedule');
    const { action, next } = req.body;
    const patch = { paused: action === 'pause' };
    if (action === 'skip') patch.next = nextDate(r, next);
    if (action === 'resume' && next < todayFor(r)) patch.next = nextDate(r, todayFor(r), true);
    const result = await Routine.updateOne({ _id: r._id, next, paused: action === 'resume' }, { $set: patch });
    if (!result.modifiedCount) throw Errors.conflict('SCHEDULE_CHANGED', 'Schedule changed. Refresh and try again.');
    if (action === 'resume') await generateTasks();
    sendOk(res, { updated: true });
  });
  router.delete('/:id', validate({ params: idParams }), async (req, res) => {
    await Routine.deleteOne({ _id: req.params.id });
    sendOk(res, { deleted: true });
  });
  return router;
}
