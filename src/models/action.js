import { model, Schema } from 'mongoose';
import { baseOptions, calendarDay, ref, requiredDay, text } from './common.js';
import {
  GOAL_HORIZONS,
  GOAL_PERIODS,
  GOAL_STATUSES,
  GOAL_TYPES,
  HABIT_FREQUENCIES,
  PRIORITIES,
  TASK_STATUSES,
} from './enums.js';

const goalSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: text,
    whyItMatters: text,
    currentState: text,
    desiredState: text,
    lifeAreaId: ref('LifeArea'),
    parentGoalId: ref('Goal'),
    type: { type: String, enum: GOAL_TYPES, default: 'OTHER' },
    status: { type: String, enum: GOAL_STATUSES, default: 'NOT_STARTED' },
    // `null` is listed so "no horizon" passes enum validation.
    horizon: { type: String, enum: [...GOAL_HORIZONS, null], default: null },
    period: { type: String, enum: [...GOAL_PERIODS, null], default: null },
    /** Manual 0–100. Derived from currentValue/targetValue when a measurable target exists. */
    progress: { type: Number, default: 0, min: 0, max: 100 },
    startDate: calendarDay,
    targetDate: calendarDay,
    /** Baseline for measurable goals (e.g. 82 kg when the target is 75). */
    startValue: { type: Number, default: null },
    targetValue: { type: Number, default: null },
    currentValue: { type: Number, default: null },
    unit: { type: String, default: null },
    priority: { type: String, enum: PRIORITIES, default: 'MEDIUM' },
    notes: text,
    isArchived: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
  },
  baseOptions,
);
goalSchema.index({ status: 1, isArchived: 1 });
goalSchema.index({ targetDate: 1 });
export const Goal = model('Goal', goalSchema);

/** History for measurable goals (savings, weight, …). */
const goalProgressEntrySchema = new Schema(
  {
    goalId: { type: Schema.Types.ObjectId, ref: 'Goal', required: true },
    value: { type: Number, required: true },
    note: { type: String, default: null },
    recordedAt: { type: Date, default: Date.now },
  },
  { versionKey: false },
);
goalProgressEntrySchema.index({ goalId: 1, recordedAt: 1 });
export const GoalProgressEntry = model('GoalProgressEntry', goalProgressEntrySchema);

const taskSchema = new Schema(
  {
    occurrence: { type: String, unique: true, sparse: true },
    title: { type: String, required: true, trim: true },
    description: text,
    goalId: ref('Goal'),
    lifeAreaId: ref('LifeArea'),
    status: { type: String, enum: TASK_STATUSES, default: 'TODO' },
    priority: { type: String, enum: PRIORITIES, default: 'MEDIUM' },
    dueDate: calendarDay,
    estimatedMinutes: { type: Number, default: null, min: 0 },
    completedAt: { type: Date, default: null },
  },
  baseOptions,
);
taskSchema.index({ status: 1, dueDate: 1 });
export const Task = model('Task', taskSchema);

const habitSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    description: text,
    lifeAreaId: ref('LifeArea'),
    goalId: ref('Goal'),
    frequencyType: { type: String, enum: HABIT_FREQUENCIES, default: 'DAILY' },
    /** For WEEKLY: how many times per week (e.g. exercise 4×). */
    targetPerWeek: { type: Number, default: null, min: 1, max: 7 },
    /** For SPECIFIC_DAYS: 0 = Sunday … 6 = Saturday. */
    daysOfWeek: [{ type: Number, min: 0, max: 6 }],
    startDate: calendarDay,
    isActive: { type: Boolean, default: true },
    isArchived: { type: Boolean, default: false },
  },
  baseOptions,
);
export const Habit = model('Habit', habitSchema);

const habitLogSchema = new Schema(
  {
    habitId: { type: Schema.Types.ObjectId, ref: 'Habit', required: true },
    date: requiredDay,
    completed: { type: Boolean, default: true },
  },
  baseOptions,
);
habitLogSchema.index({ habitId: 1, date: 1 }, { unique: true });
habitLogSchema.index({ date: 1 });
export const HabitLog = model('HabitLog', habitLogSchema);
