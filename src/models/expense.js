import { model, Schema } from 'mongoose';
import { baseOptions, requiredDay } from './common.js';

export const EXPENSE_CATEGORIES = [
  'Food & drinks', 'Travel & transport', 'Shopping', 'Health', 'Education',
  'Entertainment', 'Bills & subscriptions', 'Personal', 'Other',
];

const amountPaise = { type: Number, required: true, min: 1, validate: Number.isSafeInteger };
const expenseSchema = new Schema({
  occurrence: { type: String, unique: true, sparse: true },
  amountPaise,
  purpose: { type: String, required: true, trim: true, maxlength: 300 },
  date: requiredDay,
  category: { type: String, enum: EXPENSE_CATEGORIES, default: 'Other' },
}, baseOptions);
expenseSchema.index({ date: -1, createdAt: -1 });
export const Expense = model('Expense', expenseSchema);

const budgetSchema = new Schema({
  month: { type: String, required: true, unique: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
  amountPaise,
}, baseOptions);
export const MonthlyBudget = model('MonthlyBudget', budgetSchema);
