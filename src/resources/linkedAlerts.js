import { initial, Reminder } from '../routes/reminders.js';

export const removeAlert = (path, id) => Reminder.deleteOne({ source: path + '/' + id });

export async function linkAlert(path, row, enabled, title) {
  if (!enabled) return removeAlert(path, row.id);
  const source = path + '/' + row.id;
  const { start, time, zone, frequency } = row;
  const existing = await Reminder.findOne({ source }).lean();
  if (existing && existing.start === start && existing.time === time && existing.zone === zone && existing.frequency === frequency)
    return Reminder.updateOne({ source }, { $set: { title } });
  await Reminder.updateOne({ source }, { $set: initial({ title, start, time, zone, frequency }) }, { upsert: true });
}
