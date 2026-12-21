import { trusted } from '../lib/filters.js';
import { Goal, Habit, HabitLog, Task } from '../models/action.js';
import { LifeArea } from '../models/area.js';
import { Item } from '../models/item.js';
import { JournalEntry } from '../models/journal.js';
import { OPEN_TASK_STATUSES } from '../resources/tasks.js';
import { diffDays, serverToday, startOfWeek } from '../utils/dates.js';
import { serialize } from '../utils/serialize.js';
import { attachHabitStats } from './habit.service.js';
import { goalsNeedingAttention } from './today.service.js';

const PRIORITY_RANK = { HIGH: 0, MEDIUM: 1, LOW: 2 };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// New clients send Monday midnight with its own offset, which can differ from today's.
// For older clients use their local midnight, falling back to UTC if unavailable.
export function dashboardWeekStart(today, since, weekSince) {
  const monday = startOfWeek(today);
  if (weekSince) {
    const instant = new Date(weekSince);
    const hours = (instant.getTime() - Date.parse(monday)) / 3_600_000;
    if (hours >= -14 && hours <= 12) return instant;
  }
  return since ? new Date(Date.parse(since) - diffDays(monday, today) * 86_400_000) : new Date(monday);
}

export async function getDashboard(today = serverToday(), since, weekSince) {
  const weekStartInstant = dashboardWeekStart(today, since, weekSince);

  const [areas, goals, habitsRaw, dueCount, doneToday, journaledToday, doneThisWeek, inbox, savedThisWeek] = await Promise.all([
    LifeArea.find({ isArchived: false }).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    Goal.find({ isArchived: false }).select('title lifeAreaId status progress targetDate priority updatedAt createdAt').lean(),
    Habit.find({ isArchived: false, isActive: true }).lean(),
    Task.countDocuments({
      status: trusted({ $in: OPEN_TASK_STATUSES }),
      $or: [{ dueDate: trusted({ $lte: today }) }, { status: 'IN_PROGRESS' }],
    }),
    since ? Task.countDocuments({ status: 'DONE', completedAt: trusted({ $gte: new Date(since) }) }) : 0,
    JournalEntry.exists({ date: today }),
    Task.find({ status: 'DONE', completedAt: trusted({ $gte: weekStartInstant }) }).select('lifeAreaId').lean(),
    Item.countDocuments({ deletedAt: null, status: 'inbox' }),
    Item.countDocuments({ deletedAt: null, createdAt: trusted({ $gte: weekStartInstant }) }),
  ]);

  const goalList = serialize(goals);
  const habits = (await attachHabitStats(serialize(habitsRaw), today)).filter((h) => !h.startDate || h.startDate <= today);

  // ── Life at a glance: average progress of the goals in each area ──
  const lifeAtAGlance = serialize(areas).map((area) => {
    const inArea = goalList.filter((g) => g.lifeAreaId === area.id && g.status !== 'ABANDONED');
    const progress = inArea.length ? Math.round(inArea.reduce((n, g) => n + g.progress, 0) / inArea.length) : null;
    return {
      id: area.id,
      name: area.name,
      goalCount: inArea.length,
      completedGoals: inArea.filter((g) => g.status === 'COMPLETED').length,
      progress,
    };
  });

  // ── Active goals ──
  const activeGoals = goalList
    .filter((g) => g.status === 'IN_PROGRESS' || g.status === 'NOT_STARTED')
    .sort(
      (a, b) =>
        (a.status === 'IN_PROGRESS' ? 0 : 1) - (b.status === 'IN_PROGRESS' ? 0 : 1) ||
        (PRIORITY_RANK[a.priority] ?? 1) - (PRIORITY_RANK[b.priority] ?? 1) ||
        (a.targetDate ?? '9999').localeCompare(b.targetDate ?? '9999'),
    )
    .slice(0, 5)
    .map((g) => ({ id: g.id, title: g.title, progress: g.progress, targetDate: g.targetDate ?? null, lifeAreaId: g.lifeAreaId ?? null }));

  const habitsDue = habits.filter((h) => h.stats.dueToday);

  // ── Insights: descriptive, never judgmental ──
  const insights = [];
  const weekDone = habits.reduce((n, h) => n + Math.min(h.stats.week.done, h.stats.week.target), 0);
  const weekTarget = habits.reduce((n, h) => n + h.stats.week.target, 0);
  if (weekTarget > 0) insights.push(`You completed ${weekDone} of ${weekTarget} planned habit check-ins this week.`);

  const nowMs = Date.now();
  const open = goalList.filter((g) => g.status === 'IN_PROGRESS' || g.status === 'NOT_STARTED');
  const quiet = open.filter((g) => nowMs - new Date(g.updatedAt).getTime() > 30 * 86_400_000).length;
  if (quiet > 0) insights.push(`${plural(quiet, 'goal')} ${quiet === 1 ? 'has' : 'have'} not been updated in 30 days.`);

  const perArea = new Map();
  for (const t of doneThisWeek) if (t.lifeAreaId) perArea.set(String(t.lifeAreaId), (perArea.get(String(t.lifeAreaId)) ?? 0) + 1);
  const topArea = [...perArea.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topArea) {
    const name = lifeAtAGlance.find((a) => a.id === topArea[0])?.name;
    if (name) insights.push(`You completed ${plural(topArea[1], 'task')} related to ${name} this week.`);
  }

  const approaching = open.filter((g) => g.targetDate && diffDays(today, g.targetDate) >= 0 && diffDays(today, g.targetDate) <= 30).length;
  if (approaching > 0) insights.push(`You have ${plural(approaching, 'active goal')} approaching ${approaching === 1 ? 'its' : 'their'} target date.`);

  if (inbox >= 10) insights.push(`${plural(inbox, 'saved item')} ${inbox === 1 ? 'is' : 'are'} waiting in your library inbox.`);

  return {
    lifeAtAGlance,
    activeGoals,
    today: {
      tasksDue: dueCount,
      tasksDone: doneToday,
      habitsDue: habitsDue.length,
      habitsDone: habitsDue.filter((h) => h.stats.doneToday).length,
      journaledToday: Boolean(journaledToday),
    },
    attention: await goalsNeedingAttention(today, 3),
    recent: await recentActivity(),
    insights,
    library: { inbox, savedThisWeek },
  };
}

async function recentActivity(limit = 8) {
  const [goals, tasks, logs, entries, items] = await Promise.all([
    Goal.find({ isArchived: false }).sort({ updatedAt: -1 }).limit(5).select('title status updatedAt').lean(),
    Task.find({ status: 'DONE' }).sort({ completedAt: -1 }).limit(5).select('title completedAt').lean(),
    HabitLog.find({}).sort({ updatedAt: -1 }).limit(5).select('habitId date updatedAt').lean(),
    JournalEntry.find({}).sort({ createdAt: -1 }).limit(5).select('title createdAt').lean(),
    Item.find({ deletedAt: null }).sort({ createdAt: -1 }).limit(5).select('title createdAt').lean(),
  ]);

  const habitNames = new Map();
  const habitIds = [...new Set(logs.map((l) => String(l.habitId)))];
  if (habitIds.length) {
    const hs = await Habit.find({ _id: trusted({ $in: habitIds }) }).select('name').lean();
    for (const h of hs) habitNames.set(String(h._id), h.name);
  }

  const activity = [
    ...goals.map((g) => ({
      kind: 'goal',
      text: g.status === 'COMPLETED' ? `Goal completed: ${g.title}` : `Goal updated: ${g.title}`,
      at: g.updatedAt,
      href: `/goals/${g._id}`,
    })),
    ...tasks.map((t) => ({ kind: 'task', text: `Task done: ${t.title}`, at: t.completedAt, href: '/tasks' })),
    ...logs.map((l) => ({ kind: 'habit', text: `Habit completed: ${habitNames.get(String(l.habitId)) ?? 'a habit'}`, at: l.updatedAt, href: '/habits' })),
    ...entries.map((e) => ({ kind: 'journal', text: `Journal entry${e.title ? `: ${e.title}` : ''}`, at: e.createdAt, href: `/journal/${e._id}` })),
    ...items.map((i) => ({ kind: 'item', text: `Saved: ${i.title}`, at: i.createdAt, href: `/library?item=${i._id}` })),
  ].filter((a) => a.at);

  return activity
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, limit)
    .map((a) => ({ ...a, at: new Date(a.at).toISOString() }));
}
