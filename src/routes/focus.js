import { Router } from 'express';
import { model, Schema } from 'mongoose';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { Task, Goal } from '../models/action.js';
import { baseOptions, ref } from '../models/common.js';
import { optionalId } from '../validators/common.js';
import { sendOk } from '../utils/response.js';
import { serialize } from '../utils/serialize.js';

export const FocusSession = model('FocusSession', new Schema({
  token: { type: String, unique: true }, taskId: ref('Task'), goalId: ref('Goal'),
  label: String, minutes: Number, finishedAt: { type: Date, index: true },
}, baseOptions));

export const focusBody = z.object({
  token: z.string().uuid(), minutes: z.number().int().min(1).max(180),
  finishedAt: z.iso.datetime(), taskId: optionalId, goalId: optionalId,
});

export function focusRouter() {
  const router = Router();
  router.get('/', async (_req, res) => {
    const sessions = await FocusSession.find().sort({ finishedAt: -1 }).limit(500).select('-token').lean();
    sendOk(res, serialize(sessions));
  });
  router.post('/', validate({ body: focusBody }), async (req, res) => {
    const { taskId, goalId, token } = req.body;
    const [task, goal] = await Promise.all([
      taskId && Task.findById(taskId).select('title').lean(),
      goalId && Goal.findById(goalId).select('title').lean(),
    ]);
    const label = [task?.title, goal?.title].filter(Boolean).join(' · ') || 'Focus session';
    const row = await FocusSession.findOneAndUpdate({ token }, { $setOnInsert: { ...req.body, label } }, { upsert: true, new: true }).lean();
    sendOk(res, { id: String(row._id) });
  });
  return router;
}
