import { z } from 'zod';
import { combine, textFilter, trusted } from '../lib/filters.js';
import { JournalEntry } from '../models/journal.js';
import { serverToday } from '../utils/dates.js';
import { excerpt } from '../utils/text.js';
import { day, objectId, optionalId, partialNonEmpty, searchText, shortText } from '../validators/common.js';

const tags = z
  .array(shortText(40))
  .max(20)
  .transform((list) => [...new Set(list.map((t) => t.toLowerCase().replace(/^#/, '')).filter(Boolean))]);

const fields = {
  date: day.optional(),
  title: shortText(200).nullish(),
  body: z.string().min(1, 'Write something first.').max(100_000, 'That entry is too long.'),
  prompt: shortText(300).nullish(),
  mood: shortText(100).nullish(),
  tags: tags.optional(),
  lifeAreaId: optionalId,
};

export const journalResource = {
  name: 'Journal entry',
  model: JournalEntry,
  createSchema: z.object(fields),
  updateSchema: partialNonEmpty(fields),
  listQuery: z.object({
    q: searchText,
    tag: shortText(40).optional(),
    lifeAreaId: objectId.optional(),
    from: day.optional(),
    to: day.optional(),
    limit: z.coerce.number().int().min(1).max(2000).optional(),
  }),
  sort: { date: -1, createdAt: -1 },
  buildFilter: (q) =>
    combine(
      q.q ? textFilter(q.q, ['title', 'body', 'mood', 'prompt', 'tags']) : {},
      q.tag ? { tags: q.tag.toLowerCase() } : {},
      q.lifeAreaId ? { lifeAreaId: q.lifeAreaId } : {},
      q.from ? { date: trusted({ $gte: q.from }) } : {},
      q.to ? { date: trusted({ $lte: q.to }) } : {},
    ),
  beforeCreate: (d) => ({ ...d, date: d.date ?? serverToday() }),
  // Lists carry an excerpt, not the full text of every entry.
  decorate: (docs, _q, mode) =>
    mode === 'one'
      ? docs
      : docs.map(({ body, ...rest }) => ({ ...rest, excerpt: excerpt(body), wordCount: body.trim().split(/\s+/).length })),
};
