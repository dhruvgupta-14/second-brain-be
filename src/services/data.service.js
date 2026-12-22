import { DEFAULT_AREAS } from '../config/defaultAreas.js';
import { Goal, GoalProgressEntry, Habit, HabitLog, Task } from '../models/action.js';
import { LifeArea } from '../models/area.js';
import { BuyItem } from '../models/buy.js';
import { Expense, MonthlyBudget } from '../models/expense.js';
import { FoodEntry } from '../models/food.js';
import { Item } from '../models/item.js';
import { JournalEntry } from '../models/journal.js';
import { SleepSession } from '../models/sleep.js';
import { Term } from '../models/term.js';
import { WatchEntry } from '../models/watch.js';
import { Routine } from '../routes/routines.js';
import { FocusSession } from '../routes/focus.js';
import { Reminder } from '../routes/reminders.js';
import { Countdown } from '../resources/countdowns.js';
import { Decision } from '../resources/decisions.js';
import { HealthTarget } from '../resources/health.js';
import { WaterEntry } from '../resources/water.js';
import { WeightEntry } from '../resources/weight.js';
import { Workout, WorkoutPlan } from '../resources/workouts.js';
import { MoodEntry } from '../resources/mood.js';
import { DoseLog } from '../resources/medicines.js';
import { ScreenEntry } from '../resources/screen.js';
import { Income } from '../resources/income.js';
import { Subscription } from '../resources/subscriptions.js';
import { Loan } from '../resources/loans.js';
import { SavingsGoal } from '../resources/savings.js';
import { WealthSnapshot } from '../resources/wealth.js';
import { Bill } from '../resources/bills.js';
import { Book } from '../resources/books.js';
import { Course } from '../resources/learning.js';
import { Quote } from '../resources/quotes.js';
import { Idea } from '../resources/ideas.js';
import { Person } from '../resources/people.js';
import { Trip } from '../resources/travel.js';
import { Collection } from '../resources/collections.js';
import { serialize } from '../utils/serialize.js';
import { purgeItems } from './library/trash.js';

/** Allowlist for ordinary backup and reset. Never include the vault or authentication data. */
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
  terms: Term,
  sleepSessions: SleepSession,
  watchlist: WatchEntry,
  expenses: Expense,
  monthlyBudgets: MonthlyBudget,
  routines: Routine,
  focusSessions: FocusSession,
  reminders: Reminder,
  countdowns: Countdown,
  decisions: Decision,
  healthTargets: HealthTarget,
  waterEntries: WaterEntry,
  weightEntries: WeightEntry,
  workouts: Workout,
  workoutPlans: WorkoutPlan,
  moodEntries: MoodEntry,
  doseLogs: DoseLog,
  screenEntries: ScreenEntry,
  income: Income,
  subscriptions: Subscription,
  loans: Loan,
  savings: SavingsGoal,
  wealth: WealthSnapshot,
  bills: Bill,
  books: Book,
  learning: Course,
  quotes: Quote,
  ideas: Idea,
  people: Person,
  travel: Trip,
  collections: Collection,
  foodEntries: FoodEntry,
};

/** Full JSON backup, including items in the trash. Uploaded files are referenced by URL. */
export async function exportAllJson() {
  const entries = await Promise.all(
    Object.entries(COLLECTIONS).map(async ([key, model]) => [key, serialize(await model.find({}).lean())]),
  );
  return { app: 'second-brain', version: 1, exportedAt: new Date().toISOString(), data: Object.fromEntries(entries) };
}

/**
 * Clears ordinary entries and uploads, then restores the default life areas.
 * Vault, sign-in password and sessions stay.
 */
export async function deleteAllData() {
  const total = await Item.countDocuments({});
  const removed = await purgeItems({});
  await Promise.all(Object.values(COLLECTIONS).map((m) => m.deleteMany({})));
  await LifeArea.insertMany(DEFAULT_AREAS.map(([name, description], sortOrder) => ({ name, description, sortOrder })));
  return { filesNotDeleted: total - removed };
}
