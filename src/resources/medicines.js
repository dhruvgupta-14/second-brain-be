import { model, Schema } from 'mongoose';
import { baseOptions, requiredDay } from '../models/common.js';
import { weekdayOf } from '../utils/dates.js';

const schema = new Schema({
  scheduleId: { type: Schema.Types.ObjectId, required: true }, date: requiredDay,
  title: String, time: String, status: { type: String, enum: ['taken', 'skipped'] },
}, baseOptions);
schema.index({ date: 1, scheduleId: 1 }, { unique: true });
export const DoseLog = model('DoseLog', schema);

export function scheduled(row, date) {
  return date >= row.start && (!row.end || date <= row.end)
    && (row.frequency === 'daily' || weekdayOf(date) === weekdayOf(row.start));
}
