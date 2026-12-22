import { z } from 'zod';
import { requiredDay } from '../models/common.js';
import { day, todayQuery } from '../validators/common.js';
import { nextDate, timeZone } from '../utils/schedule.js';
import { serverToday } from '../utils/dates.js';
import { chargeOptions } from './charges.js';
import { logTime } from './health.js';
import { amountPaise, notes, record, title } from './records.js';
import { linkAlert, removeAlert } from './linkedAlerts.js';

export function renewal(row, today) {
  return row.start >= today ? row.start : nextDate(row, today, true);
}

export const SubscriptionResource = record('Subscription', {
  title: String, amountPaise: Number, start: requiredDay, frequency: String, time: String,
  autoPost: Boolean, nextCharge: { type: String, index: true },
  active: Boolean, notify: Boolean, zone: String, notes: String,
}, z.object({
  title, amountPaise, start: day, frequency: z.enum(['monthly','yearly']), time: logTime,
  autoPost: z.boolean().default(false),
  active: z.boolean(), notify: z.boolean(), zone: timeZone, notes,
}), {
  ...chargeOptions,
  listQuery: todayQuery,
  decorate: (rows, { today = serverToday() }) => rows.map((r) => ({ ...r, next: renewal(r, today) })),
  afterSave: (r) => linkAlert('subscriptions', r, r.active && r.notify, 'Renew · ' + r.title),
  onDelete: (id) => removeAlert('subscriptions', id),
});
export const Subscription = SubscriptionResource.model;
