import { model, Schema } from 'mongoose';
import { z } from 'zod';
import { baseOptions, requiredDay } from '../models/common.js';
import { datedResource } from './health.js';

export const ScreenEntry = model('ScreenEntry', new Schema({
  date: { ...requiredDay, index: true }, time: String, app: String, category: String, minutes: Number,
}, baseOptions));

export const screenResource = datedResource('Screen entry', ScreenEntry, {
  app: z.string().trim().min(1).max(80), category: z.string().trim().min(1).max(40),
  minutes: z.number().int().min(1).max(1440),
});
