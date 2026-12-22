import { expect, it } from 'vitest';
import { chargeDate } from '../src/resources/charges.js';

it('never backfills before opt-in, respects local midnight and keeps the cursor on edits', () => {
  const row = { active:true, autoPost:true, frequency:'monthly', start:'2024-01-31', zone:'Asia/Kolkata' };
  const now = new Date('2026-02-27T19:00:00Z');
  expect(chargeDate(row, null, now)).toBe('2026-02-28');
  expect(chargeDate(row, { ...row, nextCharge:'2026-03-31' }, now)).toBe('2026-03-31');
  expect(chargeDate({ ...row, active:false })).toBeNull();
  expect(chargeDate({ ...row, autoPost:false })).toBeNull();
});
