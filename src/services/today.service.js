import { trusted } from '../lib/filters.js';
import { Goal, Habit, Task } from '../models/action.js';
import { Expense } from '../models/expense.js';
import { FoodEntry } from '../models/food.js';
import { SleepSession } from '../models/sleep.js';
import { Item } from '../models/item.js';
import { JournalEntry } from '../models/journal.js';
import { labelTasks, OPEN_TASK_STATUSES } from '../resources/tasks.js';
import { diffDays, serverToday } from '../utils/dates.js';
import { serialize } from '../utils/serialize.js';
import { cleanPreview } from './library/instagram.js';
import { attachHabitStats } from './habit.service.js';

const NEGLECT_AFTER_DAYS = 14;
const APPROACHING_WITHIN_DAYS = 30;
const INBOX_PREVIEW = 3;

/** Only the optional tracker widget needs these totals. Use the recorded local dates. */
export async function getDailySummary(today) {
  const [sleep, meals, spending] = await Promise.all([
    SleepSession.aggregate([
      { $match: { sleepDate: today } },
      { $group: { _id: null, ms: { $sum: { $subtract: ['$endAt', '$startAt'] } } } },
    ]),
    FoodEntry.countDocuments({ date: today }),
    Expense.aggregate([
      { $match: { date: today } },
      { $group: { _id: null, paise: { $sum: '$amountPaise' } } },
    ]),
  ]);
  return {
    sleepMinutes: sleep.length ? sleep[0].ms / 60_000 : null,
    meals,
    spentPaise: spending[0]?.paise ?? 0,
  };
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Active goals that deserve a look: a target date close (or just passed), or quiet for a while. */
export async function goalsNeedingAttention(today, limit = 3) {
  const goals = await Goal.find({ isArchived: false, status: trusted({ $in: ['NOT_STARTED', 'IN_PROGRESS'] }) })
    .select('title lifeAreaId status progress targetDate updatedAt priority')
    .lean();
  const nowMs = Date.now();

  const scored = goals.flatMap((g) => {
    const idleDays = Math.floor((nowMs - new Date(g.updatedAt).getTime()) / 86_400_000);
    const untilTarget = g.targetDate ? diffDays(today, g.targetDate) : null;
    let reason = null;
    let score = 0;
    if (untilTarget !== null && untilTarget < 0) {
      reason = `Target date was ${plural(-untilTarget, 'day')} ago`;
      score = 1000 + -untilTarget;
    } else if (untilTarget !== null && untilTarget <= APPROACHING_WITHIN_DAYS) {
      reason = untilTarget === 0 ? 'Target date is today' : `Target date in ${plural(untilTarget, 'day')}`;
      score = 500 - untilTarget;
    } else if (g.status === 'IN_PROGRESS' && idleDays >= NEGLECT_AFTER_DAYS) {
      reason = `Last updated ${plural(idleDays, 'day')} ago`;
      score = idleDays;
    }
    return reason ? [{ ...serialize(g), reason, score }] : [];
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ score: _score, ...g }) => g);
}

/**
 * The Today page: tasks due or overdue, habits due, goals worth a look, the daily intention
 * (a journal entry tagged "intention"), what was finished today, and the library inbox.
 * `since` is the start of the person's local day as an ISO instant, so "done today" is right in any time zone.
 */
export async function getToday(today = serverToday(), since) {
  const [dueTasks, doneTasks, habits, attention, intention, inboxCount, inboxItems] = await Promise.all([
    Task.find({
      status: trusted({ $in: OPEN_TASK_STATUSES }),
      $or: [{ dueDate: trusted({ $lte: today }) }, { status: 'IN_PROGRESS' }],
    })
      .sort({ dueDate: 1, createdAt: 1 })
      .lean(),
    since ? Task.find({ status: 'DONE', completedAt: trusted({ $gte: new Date(since) }) }).sort({ completedAt: -1 }).lean() : [],
    Habit.find({ isArchived: false, isActive: true }).sort({ createdAt: 1 }).lean(),
    goalsNeedingAttention(today),
    JournalEntry.findOne({ date: today, tags: 'intention' }).select('body').lean(),
    Item.countDocuments({ deletedAt: null, status: 'inbox' }),
    Item.find({ deletedAt: null, status: 'inbox' })
      .sort({ pinned: -1, createdAt: -1 })
      .limit(INBOX_PREVIEW)
      .select('title category url thumbnail siteName createdAt file.publicId description')
      .lean(),
  ]);

  const withStats = await attachHabitStats(serialize(habits), today);
  const startedHabits = withStats.filter((h) => !h.startDate || h.startDate <= today);

  return {
    tasks: await labelTasks(serialize(dueTasks)),
    doneTasks: await labelTasks(serialize(doneTasks)),
    habits: startedHabits.filter((h) => h.stats.dueToday),
    goalsNeedingAttention: attention,
    intention: intention ? { id: String(intention._id), body: intention.body } : null,
    library: {
      inbox: inboxCount,
      items: serialize(inboxItems).map((doc) => {
        const { description, file, ...summary } = cleanPreview(doc);
        return summary;
      }),
    },
  };
}
