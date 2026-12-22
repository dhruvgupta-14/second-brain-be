import { z } from 'zod';
import { day, shortText } from '../validators/common.js';
import { notes, record, title } from './records.js';
import { timeZone } from '../utils/schedule.js';
import { logTime } from './health.js';
import { linkAlert, removeAlert } from './linkedAlerts.js';

export const PersonResource = record('Person', {
  title: String, notes: String, contact: String, birthday: String, followUp: String, time: String, zone: String,
  conversations: [{ _id:false, date:String, text:String }],
}, z.object({
  title, notes, contact: shortText(200), birthday: day.nullable(), followUp: day.nullable(), time: logTime, zone: timeZone,
  conversations: z.array(z.object({ date: day, text:shortText(5000).min(1) })).max(500),
}), {
  afterSave: (r) => linkAlert('people', { ...r, start: r.followUp, frequency:'once' }, !!r.followUp, 'Follow up · ' + r.title),
  onDelete: (id) => removeAlert('people', id),
});
export const Person = PersonResource.model;
