import { Schema } from 'mongoose';

export const baseOptions = { timestamps: true, versionKey: false };

/** Optional reference to another collection. Mongo has no foreign keys; deletes detach references in code. */
export const ref = (to) => ({ type: Schema.Types.ObjectId, ref: to, default: null, index: true });

/**
 * Calendar days (due dates, habit-log days, journal days…) are stored as plain "YYYY-MM-DD"
 * strings, not Dates, so a time zone can never move an entry to the wrong day.
 * They sort correctly as strings.
 */
export const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const calendarDay = { type: String, match: [DAY_PATTERN, 'Must be YYYY-MM-DD'], default: null };
export const requiredDay = { type: String, match: [DAY_PATTERN, 'Must be YYYY-MM-DD'], required: true };

export const text = { type: String, default: '' };
