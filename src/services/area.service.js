// Life areas: list with live counts, detail page, create / update / reorder,
// and delete (which detaches everything that pointed at the area).
import mongoose from 'mongoose';
import { trusted } from '../lib/filters.js';
import { Goal, Habit, Task } from '../models/action.js';
import { LifeArea } from '../models/area.js';
import { BuyItem } from '../models/buy.js';
import { Item } from '../models/item.js';
import { JournalEntry } from '../models/journal.js';
import { labelTasks, OPEN_TASK_STATUSES } from '../resources/tasks.js';
import { Errors } from '../utils/errors.js';
import { serialize } from '../utils/serialize.js';
import { cleanPreview } from './library/instagram.js';
import { attachHabitStats } from './habit.service.js';

/** Live things in an area. Aggregation pipelines aren't sanitized, so raw operators are fine here. */
const ACTIVE = {
  goals: { model: Goal, filter: { isArchived: false, status: { $in: ['NOT_STARTED', 'IN_PROGRESS', 'PAUSED'] } } },
  tasks: { model: Task, filter: { status: { $in: OPEN_TASK_STATUSES } } },
  habits: { model: Habit, filter: { isArchived: false, isActive: true } },
  items: { model: Item, filter: { deletedAt: null } },
};
/** These must be finished, moved or archived before an area can be deleted. Items are only references. */
const BLOCKING = { goals: ['goal', 'goals'], tasks: ['task', 'tasks'], habits: ['habit', 'habits'] };
/** Everything with an optional `lifeAreaId`; detached (not deleted) when the area goes. */
const DEPENDENT_MODELS = [Goal, Task, Habit, JournalEntry, Item, BuyItem];

const emptyCounts = () => ({ goals: 0, tasks: 0, habits: 0, items: 0 });
const blankToNull = (v) => (v == null || v.trim() === '' ? null : v.trim());

async function activeCounts(areaId) {
  const areaMatch = areaId ? new mongoose.Types.ObjectId(areaId) : { $ne: null };
  const result = new Map();
  await Promise.all(
    Object.entries(ACTIVE).map(async ([key, { model, filter }]) => {
      const rows = await model.aggregate([
        { $match: { ...filter, lifeAreaId: areaMatch } },
        { $group: { _id: '$lifeAreaId', n: { $sum: 1 } } },
      ]);
      for (const row of rows) {
        const id = String(row._id);
        const counts = result.get(id) ?? emptyCounts();
        counts[key] = row.n;
        result.set(id, counts);
      }
    }),
  );
  return result;
}

const toDto = (doc, counts) => ({ ...serialize(doc), counts: counts ?? emptyCounts() });

export const areaService = {
  async list(includeArchived) {
    const [docs, counts] = await Promise.all([
      LifeArea.find(includeArchived ? {} : { isArchived: false }).sort({ isArchived: 1, sortOrder: 1, createdAt: 1 }).lean(),
      activeCounts(),
    ]);
    return docs.map((d) => toDto(d, counts.get(String(d._id))));
  },

  async get(id) {
    const doc = await LifeArea.findById(id).lean();
    if (!doc) throw Errors.notFound('Life area');
    return toDto(doc, (await activeCounts(id)).get(id));
  },

  /** One area with everything in it: "where I am → where I want to be" plus goals, habits, tasks, items. */
  async detail(id, today) {
    const area = await this.get(id);
    const [goals, habits, tasks, items] = await Promise.all([
      Goal.find({ lifeAreaId: id, isArchived: false }).sort({ updatedAt: -1 }).lean(),
      Habit.find({ lifeAreaId: id, isArchived: false, isActive: true }).sort({ createdAt: 1 }).lean(),
      Task.find({ lifeAreaId: id, status: trusted({ $in: OPEN_TASK_STATUSES }) }).sort({ dueDate: 1, createdAt: -1 }).limit(50).lean(),
      Item.find({ lifeAreaId: id, deletedAt: null }).sort({ pinned: -1, createdAt: -1 }).limit(50).lean(),
    ]);
    return {
      ...area,
      goals: serialize(goals),
      habits: await attachHabitStats(serialize(habits), today),
      tasks: await labelTasks(serialize(tasks)),
      items: serialize(items).map(cleanPreview),
    };
  },

  async create({ name, description }) {
    const last = await LifeArea.findOne().sort({ sortOrder: -1 }).select('sortOrder').lean();
    const doc = await LifeArea.create({ name, description: blankToNull(description), sortOrder: (last?.sortOrder ?? -1) + 1 });
    return toDto(doc.toObject());
  },

  async update(id, input) {
    const data = { ...input };
    if (input.description !== undefined) data.description = blankToNull(input.description);
    const doc = await LifeArea.findByIdAndUpdate(id, { $set: data }, { new: true, runValidators: true }).lean();
    if (!doc) throw Errors.notFound('Life area');
    return toDto(doc, (await activeCounts(id)).get(id));
  },

  async remove(id) {
    if (!(await LifeArea.exists({ _id: id }))) throw Errors.notFound('Life area');
    const counts = (await activeCounts(id)).get(id) ?? emptyCounts();
    const blocking = Object.entries(BLOCKING).filter(([key]) => counts[key] > 0);
    if (blocking.length > 0) {
      const parts = blocking.map(([key, [one, many]]) => `${counts[key]} ${counts[key] === 1 ? one : many}`);
      throw Errors.conflict(
        'HAS_ACTIVE_DEPENDENCIES',
        `This area still has ${parts.join(', ')}. Complete, move or archive them first, or archive the area instead.`,
        counts,
      );
    }
    // Mongo has no foreign keys, so "SET NULL" is written out here.
    await Promise.all(DEPENDENT_MODELS.map((m) => m.updateMany({ lifeAreaId: id }, { $set: { lifeAreaId: null } })));
    await LifeArea.deleteOne({ _id: id });
  },

  async reorder(ids) {
    if ((await LifeArea.countDocuments({ _id: trusted({ $in: ids }) })) !== ids.length) throw Errors.notFound('Life area');
    await LifeArea.bulkWrite(ids.map((id, index) => ({ updateOne: { filter: { _id: id }, update: { $set: { sortOrder: index } } } })));
    return this.list(true);
  },
};
