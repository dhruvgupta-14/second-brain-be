import { model, Schema } from 'mongoose';
import { z } from 'zod';
import { baseOptions, requiredDay } from '../models/common.js';
import { datedResource } from './health.js';

export const MoodEntry = model('MoodEntry', new Schema({
  date: { ...requiredDay, index: true }, time: String, mood: Number, energy: Number,
  stress: Number, activities: [String], notes: String,
}, baseOptions));

const rating = z.number().int().min(1).max(5);
export const moodResource = datedResource('Mood check-in', MoodEntry, {
  mood: rating, energy: rating, stress: rating,
  activities: z.array(z.string().trim().min(1).max(60)).max(20),
  notes: z.string().trim().max(3000).optional(),
});
