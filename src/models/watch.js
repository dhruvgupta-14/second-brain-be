import { model, Schema } from 'mongoose';
import { baseOptions, calendarDay } from './common.js';

export const WATCH_TYPES = ['MOVIE', 'SERIES', 'STANDUP', 'DOCUMENTARY', 'OTHER'];
export const WATCH_STATUSES = ['WATCHLIST', 'WATCHED'];

const watchEntrySchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 240 },
    type: { type: String, enum: WATCH_TYPES, default: 'MOVIE' },
    status: { type: String, enum: WATCH_STATUSES, default: 'WATCHLIST' },
    watchedOn: calendarDay,
    rating: { type: Number, default: null, min: 1, max: 5 },
    notes: { type: String, default: null, maxlength: 10_000 },
  },
  baseOptions,
);
watchEntrySchema.index({ status: 1, watchedOn: -1, createdAt: -1 });
watchEntrySchema.index({ title: 1 });
export const WatchEntry = model('WatchEntry', watchEntrySchema);
