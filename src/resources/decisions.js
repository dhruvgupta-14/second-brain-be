import { model, Schema } from 'mongoose';
import { z } from 'zod';
import { baseOptions, calendarDay, requiredDay } from '../models/common.js';
import { Errors } from '../utils/errors.js';
import { day, nameField, optionalDay, partialNonEmpty } from '../validators/common.js';

const schema = new Schema({
  title: String, date: requiredDay, reasoning: String, alternatives: String, reviewDate: calendarDay,
  outcome: String, resolved: { type: Boolean, default: false },
}, baseOptions);
schema.index({ date: -1 });
schema.index({ reviewDate: 1 });
export const Decision = model('Decision', schema);
const notes = z.string().trim().max(10000);
const fields = {
  title: nameField('decision'), date: day, reasoning: notes.min(1), alternatives: notes.optional(),
  reviewDate: optionalDay, outcome: notes.optional(),
};

function normalise(patch, previous = {}) {
  const row = { ...previous, ...patch };
  if (row.reviewDate && row.reviewDate < row.date)
    throw Errors.validation({ reviewDate: ['Review date must be on or after the decision.'] });
  return { ...patch, resolved: Boolean(row.outcome?.trim()) };
}

export const decisionResource = {
  name: 'Decision', model: Decision,
  createSchema: z.object(fields), updateSchema: partialNonEmpty(fields),
  beforeCreate: normalise, beforeUpdate: (_id, patch, before) => normalise(patch, before),
  sort: { date: -1, createdAt: -1 },
};
