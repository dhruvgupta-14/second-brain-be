import { z } from 'zod';
import { combine, textFilter } from '../lib/filters.js';
import { Term } from '../models/term.js';
import { nameField, partialNonEmpty, searchText, shortText, tagsField } from '../validators/common.js';

const fields = {
  term: nameField('term', 160),
  definition: z.string().trim().min(1, 'Add a definition.').max(20_000, 'That definition is too long.'),
  example: shortText(10_000).nullish(),
  source: shortText(2048).nullish(),
  tags: tagsField.optional(),
};

export const termResource = {
  name: 'Term',
  model: Term,
  createSchema: z.object(fields),
  updateSchema: partialNonEmpty(fields),
  listQuery: z.object({ q: searchText, tag: shortText(40).optional(), limit: z.coerce.number().int().min(1).max(2000).optional() }),
  sort: { createdAt: -1 },
  buildFilter: (q) => combine(q.q ? textFilter(q.q, ['term', 'definition', 'example', 'source', 'tags']) : {}, q.tag ? { tags: q.tag.toLowerCase() } : {}),
};
