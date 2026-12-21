import { model, Schema } from 'mongoose';
import { z } from 'zod';
import { baseOptions, requiredDay } from '../models/common.js';
import { nameField, partialNonEmpty } from '../validators/common.js';
import { datedResource } from './health.js';

const setSchema = new Schema({ reps: Number, kg: Number }, { _id: false });
const exerciseSchema = new Schema({ name: String, muscle: String, sets: [setSchema] }, { _id: false });
const plan = { title: String, exercises: [exerciseSchema] };

export const WorkoutPlan = model('WorkoutPlan', new Schema(plan, baseOptions));
export const Workout = model('Workout', new Schema({
  ...plan, date: { ...requiredDay, index: true }, time: String, minutes: Number, notes: String,
}, baseOptions));

const exercise = z.object({
  name: nameField('exercise', 100),
  muscle: z.enum(['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Glutes', 'Core', 'Full body', 'Other']),
  sets: z.array(z.object({
    reps: z.number().int().min(1).max(10000),
    kg: z.number().min(0).max(5000).multipleOf(0.01),
  })).min(1).max(50),
});
const fields = { title: nameField('routine', 120), exercises: z.array(exercise).min(1).max(30) };

export const planResource = {
  name: 'Workout routine', model: WorkoutPlan, createSchema: z.object(fields),
  updateSchema: partialNonEmpty(fields), sort: { title: 1 },
};

export const workoutResource = datedResource('Workout', Workout, {
  ...fields, minutes: z.number().int().min(1).max(1440), notes: z.string().trim().max(2000).optional(),
});
