import { z } from 'zod';
import { day } from '../validators/common.js';
import { amountPaise, notes, record, title } from './records.js';

export function outstanding(row) {
  return row.amountPaise - row.payments.reduce((n, p) => n + p.amountPaise, 0);
}
export const LoanResource = record('Loan', {
  title: String, notes: String, direction: String, amountPaise: Number, date: String, payments: [{ _id: false, date: String, amountPaise: Number }],
}, z.object({
  title, notes, direction: z.enum(['Lent','Borrowed']), amountPaise, date: day,
  payments: z.array(z.object({ date: day, amountPaise })).max(500),
}).refine((r) => outstanding(r) >= 0 && r.payments.every((p) => p.date >= r.date),
  'Check repayment dates and the total repaid.'));
export const Loan = LoanResource.model;
