import { model, Schema } from 'mongoose';
import { baseOptions } from './common.js';

const termSchema = new Schema(
  {
    reviewDate: { type: String, index: true },
    interval: Number,
    term: { type: String, required: true, trim: true, maxlength: 160 },
    definition: { type: String, required: true, trim: true, maxlength: 20_000 },
    example: { type: String, default: null, maxlength: 10_000 },
    source: { type: String, default: null, maxlength: 2048 },
    tags: { type: [String], default: [] },
  },
  baseOptions,
);
termSchema.index({ term: 1 });
termSchema.index({ tags: 1 });
export const Term = model('Term', termSchema);
