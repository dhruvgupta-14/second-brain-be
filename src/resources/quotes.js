import { z } from 'zod';
import { day, shortText } from '../validators/common.js';
import { notes, record, title } from './records.js';


export const QuoteResource = record('Quote', {
  title: String, notes: String, quote: String, source: String, favourite: Boolean,
}, z.object({
  title, notes, quote: shortText(5000).min(1), source: shortText(200), favourite: z.boolean(),
}), { sort: { favourite: -1, createdAt: -1 } });
export const Quote = QuoteResource.model;
