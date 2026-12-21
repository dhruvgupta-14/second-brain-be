import { model, Schema } from 'mongoose';
import { z } from 'zod';
import { baseOptions, requiredDay } from '../models/common.js';
import { datedResource } from './health.js';

export const WaterEntry = model('WaterEntry', new Schema({
  date: { ...requiredDay, index: true }, time: String, ml: Number,
}, baseOptions));

export const waterResource = datedResource('Water entry', WaterEntry, { ml: z.number().int().min(1).max(10000) });
