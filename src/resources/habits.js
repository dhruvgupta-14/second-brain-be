import { z } from 'zod';
import { crudRouter } from '../lib/crud.js';
import { archivedFilter, combine, textFilter } from '../lib/filters.js';
import { validate } from '../middleware/validate.js';
import { Goal, Habit, HabitLog } from '../models/action.js';
import { HABIT_FREQUENCIES } from '../models/enums.js';
import { attachHabitStats, recentLogDays, setHabitLog } from '../services/habit.service.js';
import { serverToday } from '../utils/dates.js';
import { Errors } from '../utils/errors.js';
import { sendOk } from '../utils/response.js';
import { serialize } from '../utils/serialize.js';
import {
  archivedQuery,
  day,
  idParams,
  longText,
  nameField,
  objectId,
  optionalDay,
  optionalId,
  partialNonEmpty,
  searchText,
  todayQuery,
} from '../validators/common.js';

const fields = {
  name: nameField('habit', 120),
  description: longText.optional(),
  lifeAreaId: optionalId,
  goalId: optionalId,
  frequencyType: z.enum(HABIT_FREQUENCIES).optional(),
  targetPerWeek: z.number().int().min(1).max(7).nullish(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  startDate: optionalDay,
  isActive: z.boolean().optional(),
  isArchived: z.boolean().optional(),
};

async function normalize(patch, existing) {
  const out = { ...patch };
  const merged = { ...(existing ?? {}), ...out };
  const freq = merged.frequencyType ?? 'DAILY';

  if (out.daysOfWeek) out.daysOfWeek = [...new Set(out.daysOfWeek)].sort();
  if (freq === 'SPECIFIC_DAYS' && (merged.daysOfWeek ?? []).length === 0) {
    throw Errors.validation({ daysOfWeek: ['Choose at least one day of the week.'] });
  }
  if (freq === 'WEEKLY' && !merged.targetPerWeek) {
    throw Errors.validation({ targetPerWeek: ['Say how many times per week.'] });
  }
  if (out.goalId && out.lifeAreaId === undefined && !existing?.lifeAreaId) {
    const goal = await Goal.findById(out.goalId).select('lifeAreaId').lean();
    if (goal) out.lifeAreaId = goal.lifeAreaId ?? null;
  }
  return out;
}

export const habitResource = {
  name: 'Habit',
  model: Habit,
  createSchema: z.object(fields),
  updateSchema: partialNonEmpty(fields),
  listQuery: todayQuery.extend({
    lifeAreaId: objectId.optional(),
    goalId: objectId.optional(),
    archived: archivedQuery,
    q: searchText,
  }),
  sort: { createdAt: 1 },
  buildFilter: (q) =>
    combine(
      q.lifeAreaId ? { lifeAreaId: q.lifeAreaId } : {},
      q.goalId ? { goalId: q.goalId } : {},
      archivedFilter(q.archived),
      q.q ? textFilter(q.q, ['name', 'description']) : {},
    ),
  beforeCreate: (data) => normalize(data, null),
  beforeUpdate: (_id, patch, existing) => normalize(patch, existing),
  onDelete: async (id) => {
    await HabitLog.deleteMany({ habitId: id });
  },
  decorate: (docs, query) => attachHabitStats(docs, query.today),
  detail: async (habit, query) => ({ ...habit, logDays: await recentLogDays(habit.id, query.today ?? serverToday()) }),
};

const logBody = z.object({ date: day, completed: z.boolean().default(true), today: day.optional() });

export function habitsRouter() {
  const router = crudRouter(habitResource);

  /** Check / un-check one day. Returns the habit with fresh stats. */
  router.post('/:id/log', validate({ params: idParams, body: logBody }), async (req, res) => {
    const { id } = res.locals.params;
    const habit = await Habit.findById(id).lean();
    if (!habit) throw Errors.notFound('Habit');
    const { date, completed, today } = req.body;
    await setHabitLog(id, date, completed);
    const [withStats] = await attachHabitStats([serialize(habit)], today ?? date);
    sendOk(res, withStats);
  });

  return router;
}
