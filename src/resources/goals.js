import { z } from 'zod';
import { crudRouter } from '../lib/crud.js';
import { archivedFilter, combine, inList, textFilter, trusted } from '../lib/filters.js';
import { measurableProgress } from '../lib/goalProgress.js';
import { validate } from '../middleware/validate.js';
import { Goal, GoalProgressEntry, Habit, Task } from '../models/action.js';
import { GOAL_HORIZONS, GOAL_PERIODS, GOAL_STATUSES, GOAL_TYPES, PRIORITIES } from '../models/enums.js';
import { BuyItem } from '../models/buy.js';
import { Item } from '../models/item.js';
import { attachHabitStats } from '../services/habit.service.js';
import { Errors } from '../utils/errors.js';
import { sendOk } from '../utils/response.js';
import { serialize } from '../utils/serialize.js';
import { cleanPreview } from '../services/library/instagram.js';
import {
  archivedQuery,
  idParams,
  longText,
  nameField,
  objectId,
  optionalDay,
  optionalId,
  partialNonEmpty,
  percent,
  searchText,
  shortText,
  todayQuery,
} from '../validators/common.js';
import { OPEN_TASK_STATUSES } from './tasks.js';

const num = z.number().finite().nullish();

const fields = {
  title: nameField('goal'),
  description: longText.optional(),
  whyItMatters: longText.optional(),
  currentState: longText.optional(),
  desiredState: longText.optional(),
  notes: longText.optional(),
  lifeAreaId: optionalId,
  parentGoalId: optionalId,
  type: z.enum(GOAL_TYPES).optional(),
  status: z.enum(GOAL_STATUSES).optional(),
  horizon: z.enum(GOAL_HORIZONS).nullish(),
  period: z.enum(GOAL_PERIODS).nullish(),
  progress: percent.optional(),
  startDate: optionalDay,
  targetDate: optionalDay,
  startValue: num,
  targetValue: num,
  currentValue: num,
  unit: shortText(20).nullish(),
  priority: z.enum(PRIORITIES).optional(),
  isArchived: z.boolean().optional(),
};

const listQuery = z.object({
  status: z.string().max(100).optional(),
  lifeAreaId: objectId.optional(),
  parentGoalId: z.union([objectId, z.literal('none')]).optional(),
  horizon: z.enum(GOAL_HORIZONS).optional(),
  archived: archivedQuery,
  q: searchText,
});

/** A goal can't be its own ancestor. */
async function assertNoCycle(id, parentId) {
  if (!parentId) return;
  if (id && parentId === id) throw Errors.validation({ parentGoalId: ['A goal cannot be its own parent.'] });
  let cursor = parentId;
  for (let hops = 0; cursor && hops < 100; hops++) {
    if (id && cursor === id) throw Errors.validation({ parentGoalId: ['That would make the goal its own ancestor.'] });
    const g = await Goal.findById(cursor).select('parentGoalId').lean();
    if (!g && hops === 0) throw Errors.validation({ parentGoalId: ['That parent goal does not exist.'] });
    cursor = g?.parentGoalId ? String(g.parentGoalId) : null;
  }
}

/** Progress, completion and status rules shared by create and update. */
function normalize(patch, existing) {
  const out = { ...patch };
  const merged = { ...(existing ?? {}), ...out };

  // A goal where the number should go DOWN (weight, debt) needs a baseline to measure from.
  if (merged.startValue == null && merged.currentValue != null && merged.targetValue != null && merged.targetValue < merged.currentValue) {
    out.startValue = merged.currentValue;
    merged.startValue = merged.currentValue;
  }

  const touchedMeasure = ['startValue', 'currentValue', 'targetValue'].some((k) => patch[k] !== undefined);
  const measured = measurableProgress(merged.startValue, merged.currentValue, merged.targetValue);
  if (measured !== null && touchedMeasure && patch.progress === undefined) out.progress = measured;

  const wasCompleted = existing?.status === 'COMPLETED';
  if (out.status === 'COMPLETED' && !wasCompleted) {
    out.completedAt = new Date();
    out.progress = 100;
  } else if (out.status && out.status !== 'COMPLETED' && wasCompleted) {
    out.completedAt = null;
  }

  // Starting to record progress means the goal has begun.
  const status = out.status ?? existing?.status ?? 'NOT_STARTED';
  const progress = out.progress ?? existing?.progress ?? 0;
  if (out.status === undefined && status === 'NOT_STARTED' && (progress > 0 || out.currentValue != null)) {
    out.status = 'IN_PROGRESS';
  }
  return out;
}

/** Everything the goal page shows: parent, sub-goals, habits, open tasks, measurements, saved items. */
async function detail(goal, query) {
  const id = goal.id;
  const [parent, children, habits, tasks, doneTasks, entries, items] = await Promise.all([
    goal.parentGoalId ? Goal.findById(goal.parentGoalId).select('title').lean() : null,
    Goal.find({ parentGoalId: id, isArchived: false }).sort({ createdAt: 1 }).lean(),
    Habit.find({ goalId: id, isArchived: false }).sort({ createdAt: 1 }).lean(),
    Task.find({ goalId: id, status: trusted({ $in: OPEN_TASK_STATUSES }) }).sort({ dueDate: 1, createdAt: -1 }).limit(50).lean(),
    Task.countDocuments({ goalId: id, status: 'DONE' }),
    GoalProgressEntry.find({ goalId: id }).sort({ recordedAt: 1 }).lean(),
    Item.find({ goalId: id, deletedAt: null }).sort({ pinned: -1, createdAt: -1 }).limit(50).lean(),
  ]);
  return {
    ...goal,
    parent: parent ? { id: String(parent._id), title: parent.title } : null,
    children: serialize(children),
    habits: await attachHabitStats(serialize(habits), query.today),
    tasks: serialize(tasks),
    doneTaskCount: doneTasks,
    progressEntries: serialize(entries),
    items: serialize(items).map(cleanPreview),
  };
}

export const goalResource = {
  name: 'Goal',
  model: Goal,
  createSchema: z.object(fields),
  updateSchema: partialNonEmpty(fields),
  listQuery,
  sort: { isArchived: 1, updatedAt: -1 },
  buildFilter: (q) =>
    combine(
      q.status ? { status: inList(q.status) } : {},
      q.lifeAreaId ? { lifeAreaId: q.lifeAreaId } : {},
      q.parentGoalId === 'none' ? { parentGoalId: null } : q.parentGoalId ? { parentGoalId: q.parentGoalId } : {},
      q.horizon ? { horizon: q.horizon } : {},
      archivedFilter(q.archived),
      q.q ? textFilter(q.q, ['title', 'description', 'notes', 'whyItMatters']) : {},
    ),
  beforeCreate: async (data) => {
    await assertNoCycle(null, data.parentGoalId);
    return normalize(data, null);
  },
  beforeUpdate: async (id, patch, existing) => {
    if (patch.parentGoalId !== undefined) await assertNoCycle(id, patch.parentGoalId);
    return normalize(patch, existing);
  },
  afterSave: async (doc, before) => {
    if (doc.currentValue != null && (!before || before.currentValue !== doc.currentValue)) {
      await GoalProgressEntry.create({ goalId: doc.id, value: doc.currentValue });
    }
  },
  onDelete: async (id) => {
    await Promise.all([
      Goal.updateMany({ parentGoalId: id }, { $set: { parentGoalId: null } }),
      Task.updateMany({ goalId: id }, { $set: { goalId: null } }),
      Habit.updateMany({ goalId: id }, { $set: { goalId: null } }),
      Item.updateMany({ goalId: id }, { $set: { goalId: null } }),
      BuyItem.updateMany({ goalId: id }, { $set: { goalId: null } }),
      GoalProgressEntry.deleteMany({ goalId: id }),
    ]);
  },
  detail,
};

const progressBody = z.object({ value: z.number().finite(), note: shortText(300).nullish() });

export function goalsRouter() {
  const router = crudRouter(goalResource);

  /** Record a new measurement: updates the goal and keeps the history. */
  router.post('/:id/progress', validate({ params: idParams, body: progressBody, query: todayQuery }), async (req, res) => {
    const { id } = res.locals.params;
    const goal = await Goal.findById(id).lean();
    if (!goal) throw Errors.notFound('Goal');
    const { value, note } = req.body;

    const patch = normalize({ currentValue: value }, serialize(goal));
    await GoalProgressEntry.create({ goalId: id, value, note: note ?? null });
    const updated = await Goal.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
    sendOk(res, await detail(serialize(updated), res.locals.query ?? {}));
  });

  router.delete(
    '/:id/progress/:entryId',
    validate({ params: idParams.extend({ entryId: objectId }), query: todayQuery }),
    async (_req, res) => {
      const { id, entryId } = res.locals.params;
      await GoalProgressEntry.deleteOne({ _id: entryId, goalId: id });
      // The goal's current value follows its latest remaining measurement.
      const latest = await Goal.findById(id).lean();
      if (!latest) throw Errors.notFound('Goal');
      const last = await GoalProgressEntry.findOne({ goalId: id }).sort({ recordedAt: -1 }).lean();
      if (last) await Goal.updateOne({ _id: id }, { $set: normalize({ currentValue: last.value }, serialize(latest)) });
      const updated = await Goal.findById(id).lean();
      sendOk(res, await detail(serialize(updated), res.locals.query ?? {}));
    },
  );

  return router;
}
