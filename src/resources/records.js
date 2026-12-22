import { model, Schema } from 'mongoose';
import { z } from 'zod';
import { baseOptions } from '../models/common.js';
import { nameField, shortText } from '../validators/common.js';

export const title = nameField('entry');
export const notes = shortText(5000).default('');
export const amountPaise = z.number().int().positive().max(100_000_000_000);
export const month = z.string().regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/);

// These forms replace all editable fields together so cross-field checks also run on edit.
export function record(name, shape, schema, options = {}) {
  const db = new Schema(shape, baseOptions);
  return {
    name, model: model(name, db), createSchema: schema, updateSchema: schema,
    sort: { updatedAt: -1 }, ...options,
  };
}
