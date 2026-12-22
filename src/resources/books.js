import { z } from 'zod';
import { day, shortText } from '../validators/common.js';
import { notes, record, title } from './records.js';


export const BookResource = record('Book', {
  title: String, notes: String, author: String, status: String, pages: Number, page: Number, rating: Number, highlights: String,
}, z.object({
  title, notes, author: shortText(200), status: z.enum(['Want to read','Reading','Completed']),
  pages: z.number().int().min(1).max(100000).nullable(), page: z.number().int().min(0).max(100000),
  rating: z.number().int().min(1).max(5).nullable(), highlights: shortText(20000),
}).refine((r) => r.pages == null || r.page <= r.pages, 'Page exceeds book length.'));
export const Book = BookResource.model;
