import { model, Schema } from 'mongoose';
import { baseOptions, requiredDay } from './common.js';

const sleepSessionSchema = new Schema(
  {
    // The local calendar day the user woke up (also the day credited with this session).
    sleepDate: requiredDay,
    kind: { type: String, enum: ['auto', 'main', 'nap'] },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    label: { type: String, default: null, maxlength: 120 },
  },
  baseOptions,
);
sleepSessionSchema.index({ sleepDate: -1, startAt: 1 });
sleepSessionSchema.index({ startAt: 1 }, { unique: true });
export const SleepSession = model('SleepSession', sleepSessionSchema);
