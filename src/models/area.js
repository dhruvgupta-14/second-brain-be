import { model, Schema } from 'mongoose';
import { baseOptions, text } from './common.js';

/** A life area (Health, Career, Money…). Goals, tasks, habits, journal entries and items can belong to one. */
const lifeAreaSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, default: null },
    icon: { type: String, default: null },
    sortOrder: { type: Number, default: 0 },
    isArchived: { type: Boolean, default: false },
    /** "Where I am now" */
    currentState: text,
    /** "Where I want to be" */
    desiredState: text,
  },
  baseOptions,
);
lifeAreaSchema.index({ isArchived: 1, sortOrder: 1 });
export const LifeArea = model('LifeArea', lifeAreaSchema);
