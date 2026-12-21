import { expect, it } from 'vitest';
import { decisionResource as decisions } from '../src/resources/decisions.js';

it('validates review dates after merging edits and closes reviews with outcomes', () => {
  const row = { title: 'Choose a course', reasoning: 'Learn React', date: '2026-03-01', reviewDate: '2026-03-20' };
  expect(decisions.beforeCreate(row).resolved).toBe(false);
  expect(() => decisions.beforeUpdate('id', { date: '2026-03-21' }, row)).toThrow();
  expect(decisions.beforeUpdate('id', { outcome: 'Finished' }, row).resolved).toBe(true);
  expect(decisions.beforeUpdate('id', { reviewDate: null }, row).reviewDate).toBeNull();
});
