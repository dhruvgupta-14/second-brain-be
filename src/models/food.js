import { model, Schema } from 'mongoose';
import { baseOptions, requiredDay } from './common.js';

export const MEAL_TYPES = [
  'Early morning', 'Breakfast', 'Mid-morning snack', 'Lunch',
  'Evening snack', 'Dinner', 'Late-night snack', 'Other',
];

const foodSchema = new Schema({
  food: { type: String, required: true, trim: true, maxlength: 2000 },
  meal: { type: String, required: true, enum: MEAL_TYPES },
  date: requiredDay,
  time: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  notes: { type: String, default: null, maxlength: 2000 },
  calories: { type: Number, default: null, min: 0, max: 100000 },
}, baseOptions);
foodSchema.index({ date: -1, time: -1, createdAt: -1 });
export const FoodEntry = model('FoodEntry', foodSchema);
