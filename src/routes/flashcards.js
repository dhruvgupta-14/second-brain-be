import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { day, idParams } from '../validators/common.js';
import { trusted } from '../lib/filters.js';
import { Term } from '../models/term.js';
import { addDays } from '../utils/dates.js';
import { sendOk } from '../utils/response.js';
import { Errors } from '../utils/errors.js';
import { serialize } from '../utils/serialize.js';

export function intervalDays(interval = 0, grade) {
  const days = { Again: 1, Hard: Math.max(2, Math.ceil(interval * 1.2)),
    Good: Math.max(4, interval * 2), Easy: Math.max(7, interval * 3) };
  return Math.min(365, days[grade]);
}
const due = (today) => ({ $or: [{ reviewDate: null }, { reviewDate: trusted({ $lte: today }) }] });

export function flashcardsRouter() {
  const router = Router();
  router.get('/', validate({ query: z.object({ today: day }) }), async (_req, res) => {
    const filter = due(res.locals.query.today);
    const [card, remaining, next] = await Promise.all([
      Term.findOne(filter).sort({ reviewDate: 1, createdAt: 1 }).lean(),
      Term.countDocuments(filter),
      Term.findOne({ reviewDate: trusted({ $gt: res.locals.query.today }) }).sort({ reviewDate: 1 }).select('reviewDate').lean(),
    ]);
    sendOk(res, serialize({ card, remaining, next: next?.reviewDate }));
  });
  router.post('/:id', validate({ params: idParams, body: z.object({
    today: day, grade: z.enum(['Again','Hard','Good','Easy']),
  }) }), async (req, res) => {
    const { today, grade } = req.body;
    const row = await Term.findById(req.params.id).lean();
    if (!row) throw Errors.notFound('Term');
    const interval = intervalDays(row.interval, grade);
    const reviewDate = addDays(today, interval);
    const result = await Term.updateOne({ _id: row._id, ...due(today) },
      { $set: { interval, reviewDate } }, { timestamps: false });
    if (!result.modifiedCount) throw Errors.conflict('REVIEWED', 'Already reviewed this term.');
    sendOk(res, { reviewDate });
  });
  return router;
}
