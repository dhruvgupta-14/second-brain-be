import { localClock, nextDate } from '../utils/schedule.js';

export function chargeDate(row, before, now = new Date()) {
  if (!row.active || !row.autoPost) return null;
  if (before?.nextCharge && ['start', 'frequency', 'zone'].every((k) => row[k] === before[k])) return before.nextCharge;
  const today = localClock(row.zone)(now).date;
  return row.start >= today ? row.start : nextDate(row, today, true);
}

export const chargeOptions = {
  beforeCreate: (r) => ({ ...r, nextCharge: chargeDate(r) }),
  beforeUpdate: (_id, r, before) => ({ ...r, nextCharge: chargeDate(r, before) }),
};
