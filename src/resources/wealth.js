import { z } from 'zod';
import { day } from '../validators/common.js';
import { amountPaise, notes, record, title } from './records.js';


export const WealthSnapshotResource = record('WealthSnapshot', {
  title: String, notes: String, date: String, entries: [{ _id: false, title: String, kind: String, amountPaise: Number }],
}, z.object({
  title, notes, date: day, entries: z.array(z.object({ title, kind: z.enum(['Asset','Investment','Liability']), amountPaise })).min(1).max(500),
}), { sort: { date: -1, createdAt: -1 } });
export const WealthSnapshot = WealthSnapshotResource.model;
