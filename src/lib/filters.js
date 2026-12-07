import mongoose from 'mongoose';
import { escapeRegex } from '../utils/text.js';

/** Mongoose's global sanitizeFilter neutralises operators unless they are marked trusted. */
export const trusted = (obj) => mongoose.trusted(obj);

export const inArray = (list) => trusted({ $in: list });
export const inList = (csv) => inArray(csv.split(',').map((s) => s.trim()).filter(Boolean));

export const rx = (q) => new RegExp(escapeRegex(q), 'i');

/** Case-insensitive substring match on any of `fields`. */
export const textFilter = (q, fields) => ({ $or: fields.map((f) => ({ [f]: rx(q) })) });

export function archivedFilter(mode) {
  if (mode === 'all') return {};
  return { isArchived: mode === 'true' };
}

/** AND together every non-empty filter. */
export function combine(...filters) {
  const parts = filters.filter((f) => Object.keys(f).length > 0);
  return parts.length === 0 ? {} : { $and: parts };
}
