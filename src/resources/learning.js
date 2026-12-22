import { z } from 'zod';
import { day, shortText } from '../validators/common.js';
import { notes, record, title } from './records.js';


export const CourseResource = record('Course', {
  title: String, notes: String, modules: [{ _id: false, title: String, done: Boolean }],
  resources: [{ _id: false, title: String, url: String }], sessions: [{ _id: false, date: String, minutes: Number, topic: String }],
}, z.object({
  title, notes, modules: z.array(z.object({ title, done: z.boolean() })).max(500),
  resources: z.array(z.object({ title, url: z.url({ protocol: /^https?$/ }).max(2000) })).max(500),
  sessions: z.array(z.object({ date: day, minutes: z.number().int().min(1).max(1440), topic: shortText(200) })).max(500),
}));
export const Course = CourseResource.model;
