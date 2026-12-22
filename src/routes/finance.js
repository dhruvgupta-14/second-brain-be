import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { Expense } from '../models/expense.js';
import { Subscription, renewal } from '../resources/subscriptions.js';
import { Loan } from '../resources/loans.js';
import { Income } from '../resources/income.js';
import { month } from '../resources/records.js';
import { addDays } from '../utils/dates.js';
import { sendOk } from '../utils/response.js';

function totals(model, first, last) {
  return model.aggregate([
    { $match: { date: { $gte: first + '-01', $lte: last + '-31' } } },
    { $group: { _id: { $substrBytes: ['$date', 0, 7] }, amount: { $sum: '$amountPaise' } } },
  ]);
}

export function cashFlow(months, deposits, spending) {
  const amounts = (rows) => new Map(rows.map((r) => [r._id, r.amount]));
  const credits = amounts(deposits);
  const debits = amounts(spending);
  return months.map((month) => {
    const income = credits.get(month) ?? 0;
    const expenses = debits.get(month) ?? 0;
    const balance = income - expenses;
    return { month, income, expenses, balance, rate: income ? Math.round(balance / income * 1000) / 10 : null };
  });
}

export function financeRouter() {
  const router = Router();
  router.get('/', validate({ query: z.object({ month }) }), async (_req, res) => {
    const end = res.locals.query.month;
    const months = [end];
    while (months.length < 6) months.unshift(addDays(months[0] + '-01', -1).slice(0, 7));
    const [income, expenses] = await Promise.all([totals(Income, months[0], end), totals(Expense, months[0], end)]);
    const active = await Subscription.find({ active: true }).lean();
    const renewals = active.filter((r) => renewal(r, end + '-01').startsWith(end))
      .reduce((n, r) => n + r.amountPaise, 0);
    const outstanding = { Lent: 0, Borrowed: 0 };
    for (const r of await Loan.find().lean()) {
      if (r.date > end + '-31') continue;
      outstanding[r.direction] += r.amountPaise - r.payments
        .filter((p) => p.date <= end + '-31').reduce((n, p) => n + p.amountPaise, 0);
    }
    sendOk(res, { flow: cashFlow(months, income, expenses), renewals, outstanding });
  });
  return router;
}
