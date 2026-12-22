import { trusted } from '../lib/filters.js';
import { Expense } from '../models/expense.js';
import { Bill } from '../resources/bills.js';
import { Subscription } from '../resources/subscriptions.js';
import { localClock, nextDate } from '../utils/schedule.js';
import { addDays, formatDay } from '../utils/dates.js';

// A retry after a restart or a concurrent worker cannot create a second charge.
// The cursor advances only after the corresponding expense has been persisted.
export async function postCharges(model, now) {
  const pending = await model.find({ active: true, autoPost: true,
    nextCharge: trusted({ $lte: addDays(formatDay(now), 1) }) }).lean();
  let posted = 0;
  for (const row of pending) {
    const today = localClock(row.zone)(now).date;
    let date = row.nextCharge;
    for (let i = 0; i < 60 && date && date <= today; i++) {
      const occurrence = model.modelName + '/' + row._id + '/' + date;
      const result = await Expense.updateOne({ occurrence }, { $setOnInsert: {
        occurrence, date, purpose: row.title, amountPaise: row.amountPaise, category: row.category || 'Bills & subscriptions',
        createdAt: now, updatedAt: now,
      } }, { upsert: true, timestamps: false });
      posted += result.upsertedCount;
      const next = nextDate(row, date);
      const moved = await model.updateOne({ _id: row._id, active: true, nextCharge: date },
        { $set: { nextCharge: next } }, { timestamps: false });
      if (!moved.modifiedCount) break;
      date = next;
    }
  }
  return posted;
}

export async function generateExpenses(now = new Date()) {
  const counts = await Promise.all([postCharges(Bill, now), postCharges(Subscription, now)]);
  return counts[0] + counts[1];
}
