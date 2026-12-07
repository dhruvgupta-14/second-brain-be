import { model, Schema } from 'mongoose';
import { baseOptions, ref, requiredDay } from './common.js';

const journalEntrySchema = new Schema(
  {
    date: requiredDay,
    title: { type: String, default: null },
    body: { type: String, required: true },
    /** The prompt the entry was written in response to, if any. */
    prompt: { type: String, default: null },
    mood: { type: String, default: null },
    tags: [{ type: String, trim: true }],
    lifeAreaId: ref('LifeArea'),
  },
  baseOptions,
);
journalEntrySchema.index({ date: -1 });
journalEntrySchema.index({ tags: 1 });
export const JournalEntry = model('JournalEntry', journalEntrySchema);
