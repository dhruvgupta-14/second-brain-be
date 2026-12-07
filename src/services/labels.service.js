import { trusted } from '../lib/filters.js';

/** id → display text for a batch of ids (used to label tasks and items with their goal / area). */
export async function lookupNames(model, ids, field) {
  const unique = [...new Set(ids.filter(Boolean))];
  const map = new Map();
  if (unique.length === 0) return map;
  const rows = await model.find({ _id: trusted({ $in: unique }) }).select(field).lean();
  for (const row of rows) map.set(String(row._id), row[field]);
  return map;
}
