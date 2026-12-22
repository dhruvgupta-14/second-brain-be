import { localClock, nextDate, timeZone } from '../utils/schedule.js';
export { localClock };
import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { day } from '../validators/common.js';
import { sendOk } from '../utils/response.js';
import { addDays, diffDays, parseDay } from '../utils/dates.js';
import { trusted } from '../lib/filters.js';
import { Task, Goal, HabitLog } from '../models/action.js';
import { Expense } from '../models/expense.js';
import { FoodEntry } from '../models/food.js';
import { JournalEntry } from '../models/journal.js';
import { SleepSession } from '../models/sleep.js';
import { Item } from '../models/item.js';
import { Term } from '../models/term.js';
import { BuyItem } from '../models/buy.js';
import { FocusSession } from './focus.js';
import { DoseLog } from '../resources/medicines.js';
import { Reminder, scheduleInstant } from './reminders.js';
import { Routine } from './routines.js';
import { Countdown, occurrenceOnOrAfter } from '../resources/countdowns.js';
import { Decision } from '../resources/decisions.js';
import { WaterEntry } from '../resources/water.js';
import { WeightEntry } from '../resources/weight.js';
import { Workout } from '../resources/workouts.js';
import { MoodEntry } from '../resources/mood.js';
import { ScreenEntry } from '../resources/screen.js';
import { Income } from '../resources/income.js';
import { Subscription } from '../resources/subscriptions.js';
import { SavingsGoal } from '../resources/savings.js';
import { Course } from '../resources/learning.js';
import { Person } from '../resources/people.js';
import { Trip } from '../resources/travel.js';
import { WatchEntry } from '../models/watch.js';

export const calendarQuery = z.object({
  from: day, to: day,
  zone: timeZone,
}).refine(({ from, to }) => from <= to && diffDays(from, to) <= 41, 'Choose up to six weeks.');


// Preview only the requested dates. Future tasks are created on their actual due day.
export function projectedDates(rule, start, from, to) {
  const dates = [];
  let date = start < from ? nextDate(rule, from, true) : start;
  while (date <= to && dates.length < 44) {
    dates.push(date);
    date = nextDate(rule, date);
  }
  return dates;
}

export async function calendarEvents({ from, to, zone }) {
  const clock = localClock(zone);
  const range = () => trusted({ $gte: from, $lte: to });
  // Pad UTC queries for all offsets, then filter on the actual device calendar.
  const instants = () => trusted({ $gte: parseDay(addDays(from, -1)), $lt: parseDay(addDays(to, 2)) });
  const events = [];
  function add(type, id, date, title, href, time, detail) {
    if (date >= from && date <= to) events.push({ type, id: String(id), date, title, href, time, detail });
  }
  function stamped(type, row, title, href, instant) {
    if (!instant) return;
    const { date, time } = clock(instant);
    add(type, row._id, date, title, href, time);
  }
  // A creation timestamp is only meaningful on the same local date as the log.
  function logged(date, instant) {
    if (!instant) return;
    const when = clock(instant);
    return when.date === date ? when.time : undefined;
  }
  await Promise.all([
    Task.find({ status: trusted({ $ne: 'CANCELLED' }), $or: [{ dueDate: range() }, { completedAt: instants() }] })
      .select('title dueDate completedAt').lean().then((rows) => rows.forEach((row) => {
        const href = '/tasks?edit=' + row._id;
        if (!row.completedAt || clock(row.completedAt).date !== row.dueDate)
          add('task', row._id, row.dueDate, row.title, href, undefined, 'Due');
        stamped('task', row, 'Completed · ' + row.title, href, row.completedAt);
      })),
    Goal.find({ targetDate: range(), isArchived: false }).select('title targetDate').lean().then((rows) =>
      rows.forEach((r) => add('goal', r._id, r.targetDate, r.title, '/goals/' + r._id, undefined, 'Target date'))),
    HabitLog.find({ date: range(), completed: true }).populate('habitId', 'name').lean().then((rows) =>
      rows.forEach((r) => add('habit', r._id, r.date, r.habitId?.name || 'Completed habit', '/habits', logged(r.date, r.updatedAt)))),
    Expense.find({ date: range() }).select('date amountPaise purpose createdAt').lean().then((rows) =>
      rows.forEach((r) => add('expense', r._id, r.date, r.purpose, '/expenses?edit=' + r._id + '&month=' + r.date.slice(0, 7),
        logged(r.date, r.createdAt), '₹' + (r.amountPaise / 100).toLocaleString('en-IN')))),
    FoodEntry.find({ date: range() }).select('date time food meal').lean().then((rows) =>
      rows.forEach((r) => add('food', r._id, r.date, r.food.slice(0, 100), '/food?date=' + r.date + '&edit=' + r._id, r.time, r.meal))),
    SleepSession.find({ sleepDate: range() }).select('sleepDate startAt endAt label').lean().then((rows) =>
      rows.forEach((r) => add('sleep', r._id, r.sleepDate, r.label || 'Woke up', '/sleep?date=' + r.sleepDate + '&edit=' + r._id,
        logged(r.sleepDate, r.endAt), Math.round((r.endAt - r.startAt) / 60000) + ' min'))),
    WatchEntry.find({ watchedOn: range(), status: 'WATCHED' }).select('title watchedOn updatedAt').lean().then((rows) =>
      rows.forEach((r) => add('watch', r._id, r.watchedOn, r.title, '/watchlist?status=WATCHED&edit=' + r._id, logged(r.watchedOn, r.updatedAt)))),
    Item.find({ createdAt: instants(), deletedAt: null }).select('title createdAt').lean().then((rows) =>
      rows.forEach((r) => stamped('saved', r, r.title, '/library?item=' + r._id, r.createdAt))),
    Term.find({ createdAt: instants() }).select('term createdAt').lean().then((rows) =>
      rows.forEach((r) => stamped('term', r, r.term, '/terms?edit=' + r._id, r.createdAt))),
    BuyItem.find({ boughtAt: instants() }).select('title boughtAt').lean().then((rows) =>
      rows.forEach((r) => stamped('buy', r, r.title, '/buylist?edit=' + r._id, r.boughtAt))),
    Goal.find({ completedAt: instants() }).select('title completedAt').lean().then((rows) =>
      rows.forEach((r) => stamped('goal', r, 'Completed · ' + r.title, '/goals/' + r._id, r.completedAt))),
    FocusSession.find({ finishedAt: instants() }).select('label minutes finishedAt').lean().then((rows) =>
      rows.forEach((r) => stamped('focus', r, r.minutes + ' min · ' + r.label, '/focus', r.finishedAt))),
    Routine.find({ paused: false, next: trusted({ $lte: to }) }).lean().then((rows) =>
      rows.forEach((r) => {
        for (const date of projectedDates(r, r.next, from, to))
          add('task', r._id, date, r.title, '/tasks?tab=repeat', undefined, 'Scheduled');
      })),
    Promise.all([Reminder.find({ medicine: true, start: trusted({ $lte: to }) }).lean(),
      DoseLog.find({ date: range() }).lean()]).then(([schedules, logs]) => {
      const marked = new Set(logs.map((r) => r.date + r.scheduleId));
      for (const r of logs)
        add('medicines', r.scheduleId, r.date, 'Medicine · ' + r.status, '/medicines?date=' + r.date, r.time);
      for (const r of schedules)
        for (const date of projectedDates(r, r.start, from, to))
          if ((!r.end || date <= r.end) && !marked.has(date + r._id))
            add('medicines', r._id, date, 'Scheduled medicine', '/medicines?date=' + date, r.time);
    }),
    Reminder.find({ source: null, medicine: trusted({ $ne: true }), $or: [{ dueAt: instants() }, { pendingAt: instants() },
      { frequency: trusted({ $ne: 'once' }), dueAt: trusted({ $lt: parseDay(addDays(to, 2)) }) }] }).lean().then((rows) =>
      rows.forEach((r) => {
        const href = '/reminders?edit=' + r._id;
        stamped('reminder', r, r.title, href, r.pendingAt);
        if (!r.dueAt || r.frequency === 'once') return stamped('reminder', r, r.title, href, r.dueAt);
        const start = localClock(r.zone)(r.dueAt).date;
        for (const date of projectedDates(r, start, addDays(from, -1), addDays(to, 1)))
          stamped('reminder', r, r.title, href, scheduleInstant(r, date));
      })),
    Countdown.find({ $or: [{ date: range() }, { yearly: true }] }).select('date title yearly kind').lean().then((rows) =>
      rows.forEach((r) => add('countdown', r._id, occurrenceOnOrAfter(r, from), r.title, '/countdowns?edit=' + r._id, undefined, r.kind))),
    Decision.find({ $or: [{ date: range() }, { reviewDate: range() }] }).select('date title reviewDate resolved createdAt').lean().then((rows) =>
      rows.forEach((r) => {
        const href = '/decisions?edit=' + r._id;
        add('decision', r._id, r.date, r.title, href, logged(r.date, r.createdAt));
        if (!r.resolved) add('decision', r._id, r.reviewDate, 'Review · ' + r.title, href);
      })),
    WaterEntry.find({ date: range() }).select('date time ml').lean().then((rows) =>
      rows.forEach((r) => add('water', r._id, r.date, r.ml + ' ml water', '/water?date=' + r.date + '&edit=' + r._id, r.time))),
    WeightEntry.find({ date: range() }).select('date time kg').lean().then((rows) =>
      rows.forEach((r) => add('weight', r._id, r.date, r.kg + ' kg', '/weight?date=' + r.date + '&edit=' + r._id, r.time))),
    Workout.find({ date: range() }).select('date time title minutes').lean().then((rows) =>
      rows.forEach((r) => add('workouts', r._id, r.date, r.title + ' · ' + r.minutes + ' min', '/workouts?date=' + r.date + '&edit=' + r._id, r.time))),
    MoodEntry.find({ date: range() }).select('date time mood').lean().then((rows) =>
      rows.forEach((r) => add('mood', r._id, r.date, 'Mood check-in · ' + r.mood + '/5', '/mood?date=' + r.date + '&edit=' + r._id, r.time))),
    ScreenEntry.find({ date: range() }).select('date time app minutes').lean().then((rows) =>
      rows.forEach((r) => add('screen', r._id, r.date, r.app + ' · ' + r.minutes + ' min', '/screen?date=' + r.date + '&edit=' + r._id, r.time))),
    Income.find({ date: range() }).lean().then((rows) => rows.forEach((r) =>
      add('income', r._id, r.date, r.title, '/income?month=' + r.date.slice(0, 7) + '&edit=' + r._id, logged(r.date, r.createdAt), '₹' + r.amountPaise / 100))),
    Subscription.find({ active: true, start: trusted({ $lte: to }) }).lean().then((rows) => rows.forEach((r) => {
      for (const date of projectedDates(r, r.start, from, to))
        add('subscriptions', r._id, date, 'Renew · ' + r.title, '/subscriptions?edit=' + r._id, r.time, '₹' + r.amountPaise / 100);
    })),
    SavingsGoal.find({ deadline: range() }).lean().then((rows) => rows.forEach((r) =>
      add('savings', r._id, r.deadline, r.title, '/savings?edit=' + r._id, undefined, 'Savings deadline'))),
    Course.find({ 'sessions.date': range() }).select('title sessions').lean().then((rows) =>
      rows.forEach((r) => r.sessions.forEach((s, i) => add('learning', r._id + '/' + i, s.date,
        r.title, '/learning?edit=' + r._id, undefined, s.minutes + ' min')))),
    Person.find({ $or: [{ followUp: range() }, { birthday: trusted({ $ne: null }) }] })
      .select('title followUp time birthday').lean().then((rows) => rows.forEach((r) => {
        const href = '/people?edit=' + r._id;
        if (r.followUp) add('people', r._id, r.followUp, 'Follow up · ' + r.title, href, r.time);
        if (r.birthday) add('people', 'birthday/' + r._id, occurrenceOnOrAfter({ date:r.birthday, yearly:true }, from),
          'Birthday · ' + r.title, href);
      })),
    Trip.find({ $or:[{ start:range() }, { end:range() }, { 'itinerary.date':range() }] })
      .select('title start end itinerary').lean().then((rows) => rows.forEach((r) => {
        const href = '/travel?edit=' + r._id;
        add('travel', r._id, r.start, 'Trip · ' + r.title, href);
        if (r.start !== r.end) add('travel', 'end/' + r._id, r.end, 'Return · ' + r.title, href);
        r.itinerary.forEach((e, i) => add('travel', r._id + '/' + i, e.date, e.title, href, undefined, r.title));
      })),
    JournalEntry.find({ date: range() }).select('date title createdAt').lean().then((rows) =>
      rows.forEach((r) => add('journal', r._id, r.date, r.title || 'Journal entry', '/journal/' + r._id, logged(r.date, r.createdAt)))),
  ]);
  return events.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '') || a.id.localeCompare(b.id));
}

export function calendarRouter() {
  const router = Router();
  router.get('/', validate({ query: calendarQuery }), async (_req, res) => sendOk(res, await calendarEvents(res.locals.query)));
  return router;
}
