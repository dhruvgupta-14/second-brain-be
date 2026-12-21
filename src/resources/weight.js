import { model, Schema } from 'mongoose';
import { z } from 'zod';
import { baseOptions, requiredDay } from '../models/common.js';
import { datedResource } from './health.js';

const measurement = z.number().positive().max(2000);
export const WeightEntry = model('WeightEntry', new Schema({
  date: { ...requiredDay, index: true }, time: String, kg: Number,
  waist: Number, chest: Number, hips: Number, notes: String,
}, baseOptions));

export const weightResource = datedResource('Weight entry', WeightEntry, {
  kg: measurement, waist: measurement.nullish(), chest: measurement.nullish(), hips: measurement.nullish(),
  notes: z.string().trim().max(1000).optional(),
});
