import { DEFAULT_AREAS } from '../config/defaultAreas.js';
import { Goal, GoalProgressEntry, Habit, HabitLog, Task } from '../models/action.js';
import { LifeArea } from '../models/area.js';
import { BuyItem } from '../models/buy.js';
import { Item } from '../models/item.js';
import { JournalEntry } from '../models/journal.js';
import { serialize } from '../utils/serialize.js';
import { purgeItems } from './library/trash.js';

/** Every collection that holds your own content (never the password or sessions). */
const COLLECTIONS = {
  lifeAreas: LifeArea,
  goals: Goal,
  goalProgressEntries: GoalProgressEntry,
  tasks: Task,
  habits: Habit,
  habitLogs: HabitLog,
  journalEntries: JournalEntry,
  items: Item,
  buyItems: BuyItem,
};

/** Full JSON backup, including items in the trash. Uploaded files are referenced by URL. */
export async function exportAllJson() {
  const entries = await Promise.all(
    Object.entries(COLLECTIONS).map(async ([key, model]) => [key, serialize(await model.find({}).lean())]),
  );
  return { app: 'second-brain', version: 1, exportedAt: new Date().toISOString(), data: Object.fromEntries(entries) };
}

/**
 * Wipes everything you wrote (and uploaded files), then restores the default life areas.
 * Password and sessions stay. Returns how many uploaded files could not be deleted.
 */
export async function deleteAllData() {
  const total = await Item.countDocuments({});
  const removed = await purgeItems({});
  await Promise.all(Object.values(COLLECTIONS).map((m) => m.deleteMany({})));
  await LifeArea.insertMany(DEFAULT_AREAS.map(([name, description], sortOrder) => ({ name, description, sortOrder })));
  return { filesNotDeleted: total - removed };
}
