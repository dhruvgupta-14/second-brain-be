import { z } from 'zod';
import { combine, textFilter } from '../lib/filters.js';
import { WATCH_STATUSES, WATCH_TYPES, WatchEntry } from '../models/watch.js';
import { serverToday } from '../utils/dates.js';
import { day, nameField, partialNonEmpty, searchText, shortText } from '../validators/common.js';

const fields = {
  title: nameField('title', 240),
  type: z.enum(WATCH_TYPES).optional(),
  status: z.enum(WATCH_STATUSES).optional(),
  watchedOn: day.nullish(),
  rating: z.number().int().min(1).max(5).nullish(),
  notes: shortText(10_000).nullish(),
};

export function normalizeWatchEntry(patch, existing) {
  const out = { ...patch };
  const status = out.status ?? existing?.status ?? 'WATCHLIST';
  if (status === 'WATCHED') out.watchedOn ??= existing?.watchedOn ?? serverToday();
  else {
    out.watchedOn = null;
    out.rating = null;
  }
  return out;
}

export const watchResource = {
  name: 'Watchlist item',
  model: WatchEntry,
  createSchema: z.object(fields),
  updateSchema: partialNonEmpty(fields),
  listQuery: z.object({
    status: z.enum(WATCH_STATUSES).optional(),
    type: z.enum(WATCH_TYPES).optional(),
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
    q: searchText,
    limit: z.coerce.number().int().min(1).max(2000).optional(),
  }),
  sort: (q) => q.status === 'WATCHED' ? { watchedOn: -1, createdAt: -1 } : { createdAt: -1 },
  buildFilter: (q) => combine(
    q.status ? { status: q.status } : {},
    q.type ? { type: q.type } : {},
    q.month ? { watchedOn: new RegExp(`^${q.month}-`) } : {},
    q.q ? textFilter(q.q, ['title', 'notes']) : {},
  ),
  beforeCreate: (data) => normalizeWatchEntry(data, null),
  beforeUpdate: (_id, patch, existing) => normalizeWatchEntry(patch, existing),
};

