import { model, Schema } from 'mongoose';
import { z } from 'zod';
import { trusted } from '../lib/filters.js';
import { baseOptions } from '../models/common.js';
import { day, partialNonEmpty } from '../validators/common.js';

export const logTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const logRange = z.object({ from: day.optional(), to: day.optional() })
  .refine(({ from, to }) => !from || !to || from <= to, 'Choose a valid date range.');

export function datedResource(name, model, fields) {
  const shape = { date: day, time: logTime, ...fields };
  return {
    name, model, createSchema: z.object(shape), updateSchema: partialNonEmpty(shape),
    listQuery: logRange, sort: { date: -1, time: -1, createdAt: -1 },
    buildFilter: ({ from, to }) => from || to
      ? { date: trusted({ ...(from && { $gte: from }), ...(to && { $lte: to }) }) } : {},
  };
}

export const HealthTarget = model('HealthTarget', new Schema({
  key: { type: String, required: true, unique: true }, value: { type: Number, required: true },
}, baseOptions));

const limits = {
  screen: z.number().int().min(1).max(1440),
  weight: z.number().positive().max(2000),
  water: z.number().int().min(1).max(100000),
};

const target = z.object({ key: z.enum(Object.keys(limits)), value: z.number() })
  .refine(({ key, value }) => limits[key]?.safeParse(value).success, 'Invalid target for this tracker.');

export const targetResource = {
  name: 'Health target', model: HealthTarget, createSchema: target,
  updateSchema: z.never(), upsertFilter: ({ key }) => ({ key }),
};
