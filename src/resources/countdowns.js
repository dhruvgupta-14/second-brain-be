import { model, Schema } from 'mongoose';
import { z } from 'zod';
import { baseOptions, requiredDay } from '../models/common.js';
import { day, nameField, partialNonEmpty, todayQuery } from '../validators/common.js';
import { isRealDay, serverToday } from '../utils/dates.js';

const kinds = ['Exam', 'Birthday', 'Anniversary', 'Trip', 'Other'];
export const Countdown = model('Countdown', new Schema({
  title: String, date: requiredDay, kind: { type: String, enum: kinds }, yearly: Boolean, notes: String,
}, baseOptions));
const fields = { title: nameField('event'), date: day, kind: z.enum(kinds), yearly: z.boolean(), notes: z.string().max(3000).optional() };

export function occurrenceOnOrAfter(event, today) {
  if (!event.yearly || event.date >= today) return event.date;
  const inYear = (year) => {
    const date = year + event.date.slice(4);
    return isRealDay(date) ? date : year + '-02-28';
  };
  const year = Number(today.slice(0, 4));
  const current = inYear(year);
  return current < today ? inYear(year + 1) : current;
}

export const countdownResource = {
  name: 'Countdown', model: Countdown, listQuery: todayQuery,
  createSchema: z.object(fields), updateSchema: partialNonEmpty(fields),
  decorate: (rows, { today = serverToday() }) => rows.map((r) => ({ ...r, next: occurrenceOnOrAfter(r, today) })),
};
