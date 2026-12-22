import { z } from 'zod';
import { notes, record, title } from './records.js';

const level = z.enum(['Low','Medium','High']);
export const IdeaResource = record('Idea', {
  title: String, notes: String, category: String, priority: String, potential: String,
}, z.object({
  title, notes, category: title, priority: level, potential: level,
}), { sort: { createdAt: -1 } });
export const Idea = IdeaResource.model;
