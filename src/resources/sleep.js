import { z } from 'zod';
import { combine, trusted } from '../lib/filters.js';
import { SleepSession } from '../models/sleep.js';
import { Errors } from '../utils/errors.js';
import { day, partialNonEmpty, shortText } from '../validators/common.js';

const timestamp = z.iso.datetime({ offset: true });
const fields = {
  kind: z.enum(['auto', 'main', 'nap']).optional(),
  startAt: timestamp,
  endAt: timestamp,
  label: shortText(120).nullish(),
};

// Preserve the calendar date in the supplied local offset before Mongo converts to UTC.
async function normalizeSession(patch, existing) {
  if (existing && !patch.startAt && !patch.endAt) return patch;
  const startAt = new Date(patch.startAt ?? existing.startAt);
  const endAt = new Date(patch.endAt ?? existing.endAt);
  const minutes = (endAt - startAt) / 60_000;
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
    throw Errors.validation({ endAt: ['Sleep must last between one minute and 24 hours, in whole minutes.'] });
  }

  // Compare actual instants across wake dates. Adjacent intervals are allowed.
  const overlap = await SleepSession.exists({
    ...(existing && { _id: trusted({ $ne: existing.id }) }),
    startAt: trusted({ $lt: endAt }),
    endAt: trusted({ $gt: startAt }),
  });
  if (overlap) throw Errors.conflict('SLEEP_OVERLAP', 'This overlaps another sleep session. Check the dates and times.');

  return { ...patch, startAt, endAt, sleepDate: patch.endAt?.slice(0, 10) ?? existing.sleepDate };
}

export const sleepResource = {
  name: 'Sleep session',
  model: SleepSession,
  createSchema: z.object(fields),
  updateSchema: partialNonEmpty(fields),
  listQuery: z.object({ date: day.optional(), from: day.optional(), to: day.optional() }),
  sort: { sleepDate: -1, startAt: 1 },
  buildFilter: (q) => combine(
    q.date ? { sleepDate: q.date } : {},
    q.from ? { sleepDate: trusted({ $gte: q.from }) } : {},
    q.to ? { sleepDate: trusted({ $lte: q.to }) } : {},
  ),
  beforeCreate: (data) => normalizeSession(data, null),
  beforeUpdate: (_id, patch, existing) => normalizeSession(patch, existing),
  decorate: (sessions) => sessions.map((session) => ({
    ...session,
    durationMinutes: (session.endAt - session.startAt) / 60_000,
  })),
};
