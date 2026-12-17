import { z } from 'zod';
import { combine, textFilter, trusted } from '../lib/filters.js';
import { FoodEntry, MEAL_TYPES } from '../models/food.js';
import { day, partialNonEmpty, searchText, shortText } from '../validators/common.js';

const fields = {
  food: shortText(2000).min(1, 'Enter what you ate.'),
  meal: z.enum(MEAL_TYPES),
  date: day,
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a local time in HH:mm format.'),
  notes: shortText(2000).nullish(),
  calories: z.number().int().min(0).max(100000).nullish(),
};

export const foodResource = {
  name: 'Food entry',
  model: FoodEntry,
  createSchema: z.object(fields),
  updateSchema: partialNonEmpty(fields),
  listQuery: z.object({
    date: day.optional(),
    from: day.optional(),
    to: day.optional(),
    q: searchText,
    limit: z.coerce.number().int().min(1).max(2000).optional(),
  }),
  sort: { date: -1, time: -1, createdAt: -1 },
  buildFilter: (q) => combine(
    q.date ? { date: q.date } : {},
    q.from ? { date: trusted({ $gte: q.from }) } : {},
    q.to ? { date: trusted({ $lte: q.to }) } : {},
    q.q ? textFilter(q.q, ['food', 'meal', 'notes']) : {},
  ),
};
