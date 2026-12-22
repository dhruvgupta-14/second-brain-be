import { z } from 'zod';
import { day } from '../validators/common.js';
import { amountPaise, notes, record, title } from './records.js';


export const SavingsGoalResource = record('SavingsGoal', {
  title: String, notes: String, target: Number, deadline: String, deposits: [{ _id: false, date: String, amountPaise: Number }],
}, z.object({
  title, notes, target: amountPaise, deadline: day.nullable(), deposits: z.array(z.object({ date: day, amountPaise })).max(500),
}));
export const SavingsGoal = SavingsGoalResource.model;
