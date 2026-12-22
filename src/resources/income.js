import { z } from 'zod';
import { trusted } from '../lib/filters.js';
import { requiredDay } from '../models/common.js';
import { day } from '../validators/common.js';
import { amountPaise, month, notes, record, title } from './records.js';

export const IncomeResource = record('Income', {
  title: String, amountPaise: Number, date: { ...requiredDay, index: true }, category: String, notes: String,
}, z.object({
  title, amountPaise, date: day, category: z.enum(['Salary', 'Freelance', 'Investment', 'Other']), notes,
}), {
  listQuery: z.object({ month }),
  buildFilter: ({ month }) => ({ date: trusted({ $gte: month + '-01', $lte: month + '-31' }) }),
  sort: { date: -1, createdAt: -1 },
});
export const Income = IncomeResource.model;
