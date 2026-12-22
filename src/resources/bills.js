import { z } from 'zod';
import { EXPENSE_CATEGORIES } from '../models/expense.js';
import { timeZone } from '../utils/schedule.js';
import { day } from '../validators/common.js';
import { amountPaise, title, notes, record } from './records.js';
import { chargeOptions } from './charges.js';

export const BillResource = record('Bill', {
  title: String, notes: String, amountPaise: Number, category: String, start: String, frequency: String,
  active: Boolean, autoPost: Boolean, zone: String, nextCharge: { type: String, index: true },
}, z.object({
  title, notes, amountPaise, category: z.enum(EXPENSE_CATEGORIES), start: day,
  frequency: z.enum(['daily','weekly','monthly','yearly']), active: z.boolean(), autoPost: z.literal(true), zone: timeZone,
}), chargeOptions);
export const Bill = BillResource.model;
