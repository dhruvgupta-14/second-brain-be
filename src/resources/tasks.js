import { z } from 'zod';
import { combine, inList, textFilter, trusted } from '../lib/filters.js';
import { Goal, Task } from '../models/action.js';
import { LifeArea } from '../models/area.js';
import { PRIORITIES, TASK_STATUSES } from '../models/enums.js';
import { lookupNames } from '../services/labels.service.js';
import { serverToday } from '../utils/dates.js';
import { longText, nameField, objectId, optionalDay, optionalId, partialNonEmpty, searchText, todayQuery } from '../validators/common.js';

const fields = {
  title: nameField('task'),
  description: longText.optional(),
  goalId: optionalId,
  lifeAreaId: optionalId,
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  dueDate: optionalDay,
  estimatedMinutes: z.number().int().min(1).max(100_000).nullish(),
};

/** A task inherits its goal's life area unless one is given; completion is timestamped. */
async function normalize(patch, existing) {
  const out = { ...patch };

  if (out.goalId && out.goalId !== (existing?.goalId ?? null) && out.lifeAreaId === undefined && !existing?.lifeAreaId) {
    const goal = await Goal.findById(out.goalId).select('lifeAreaId').lean();
    if (goal) out.lifeAreaId = goal.lifeAreaId ?? null;
  }

  const wasDone = existing?.status === 'DONE';
  if (out.status === 'DONE' && !wasDone) out.completedAt = new Date();
  else if (out.status && out.status !== 'DONE' && wasDone) out.completedAt = null;
  return out;
}

export const OPEN_TASK_STATUSES = ['TODO', 'IN_PROGRESS'];

export const taskResource = {
  name: 'Task',
  model: Task,
  createSchema: z.object(fields),
  updateSchema: partialNonEmpty(fields),
  listQuery: todayQuery.extend({
    status: z.string().max(100).optional(),
    open: z.enum(['true']).optional(),
    goalId: objectId.optional(),
    lifeAreaId: objectId.optional(),
    due: z.enum(['overdue', 'today', 'upcoming', 'none', 'dated']).optional(),
    q: searchText,
    limit: z.coerce.number().int().min(1).max(2000).optional(),
  }),
  sort: (q) => (q.status === 'DONE' ? { completedAt: -1 } : { dueDate: 1, createdAt: -1 }),
  buildFilter: (q) => {
    const today = q.today ?? serverToday();
    const due = {
      overdue: { dueDate: trusted({ $lt: today }), status: inList(OPEN_TASK_STATUSES.join(',')) },
      today: { dueDate: today },
      upcoming: { dueDate: trusted({ $gt: today }) },
      none: { dueDate: null },
      dated: { dueDate: trusted({ $ne: null }) },
    };
    return combine(
      q.status ? { status: inList(q.status) } : {},
      q.open ? { status: inList(OPEN_TASK_STATUSES.join(',')) } : {},
      q.goalId ? { goalId: q.goalId } : {},
      q.lifeAreaId ? { lifeAreaId: q.lifeAreaId } : {},
      q.due ? due[q.due] : {},
      q.q ? textFilter(q.q, ['title', 'description']) : {},
    );
  },
  beforeCreate: (data) => normalize(data, null),
  beforeUpdate: (_id, patch, existing) => normalize(patch, existing),
  decorate: (docs) => labelTasks(docs),
};

/** Adds goalTitle / areaName so a task row can say where it belongs. */
export async function labelTasks(tasks) {
  if (tasks.length === 0) return [];
  const [goals, areas] = await Promise.all([
    lookupNames(Goal, tasks.map((t) => t.goalId), 'title'),
    lookupNames(LifeArea, tasks.map((t) => t.lifeAreaId), 'name'),
  ]);
  return tasks.map((t) => ({
    ...t,
    goalTitle: t.goalId ? (goals.get(t.goalId) ?? null) : null,
    areaName: t.lifeAreaId ? (areas.get(t.lifeAreaId) ?? null) : null,
  }));
}
