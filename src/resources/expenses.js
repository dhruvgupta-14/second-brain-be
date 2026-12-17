import { Router } from 'express';
import { z } from 'zod';
import { crudRouter } from '../lib/crud.js';
import { combine, textFilter, trusted } from '../lib/filters.js';
import { validate } from '../middleware/validate.js';
import { Expense, EXPENSE_CATEGORIES, MonthlyBudget } from '../models/expense.js';
import { addDays, minDay, monthStart } from '../utils/dates.js';
import { sendOk } from '../utils/response.js';
import { serialize } from '../utils/serialize.js';
import { day, partialNonEmpty, searchText, shortText } from '../validators/common.js';

const month = z.string().regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM.');
const amountPaise = z.number().int().positive().max(100_000_000_000);
const fields = {
  amountPaise,
  purpose: shortText(300).min(1, 'Enter a purpose.'),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  date: day,
};

const inMonth = (value) => ({ date: trusted({ $gte: `${value}-01`, $lte: `${value}-31` }) });

const expenseResource = {
  name: 'Expense',
  model: Expense,
  createSchema: z.object(fields),
  updateSchema: partialNonEmpty(fields),
  listQuery: z.object({ month: month.optional(), q: searchText }),
  sort: { date: -1, createdAt: -1 },
  buildFilter: (q) => combine(
    q.month ? inMonth(q.month) : {},
    q.q ? textFilter(q.q, ['purpose', 'category']) : {},
  ),
};

export const budgetResource = {
  name: 'Monthly budget',
  model: MonthlyBudget,
  createSchema: z.object({ month, amountPaise }),
  updateSchema: z.object({ amountPaise }),
  upsertFilter: (data) => ({ month: data.month }),
  listQuery: z.object({ month: month.optional() }),
  buildFilter: (q) => q.month ? { month: q.month } : {},
  sort: { month: -1 },
};

export function expensesRouter() {
  const router = Router();
  const query = z.object({ month, today: day });
  // Bound the ledger by month, without the generic list limit truncating totals.
  router.get('/month', validate({ query }), async (_req, res) => {
    const { month, today } = res.locals.query;
    const last = addDays(`${month}-01`, -1);
    const previousStart = monthStart(last);
    const previousEnd = month === today.slice(0, 7)
      ? minDay(last, previousStart.slice(0, 8) + today.slice(8))
      : last;
    const [entries, budget, previous] = await Promise.all([
      Expense.find(inMonth(month)).sort(expenseResource.sort).lean(),
      MonthlyBudget.findOne({ month }).lean(),
      Expense.aggregate([
        { $match: { date: { $gte: previousStart, $lte: previousEnd } } },
        { $group: { _id: null, total: { $sum: '$amountPaise' } } },
      ]),
    ]);
    sendOk(res, serialize({ entries, budget, previousEnd, previousTotal: previous[0]?.total ?? null }));
  });
  router.use(crudRouter(expenseResource));
  return router;
}
