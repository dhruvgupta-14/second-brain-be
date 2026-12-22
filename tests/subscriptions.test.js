import { it, expect } from 'vitest';
import { renewal } from '../src/resources/subscriptions.js';

it('keeps renewal anchors on the 31st and leap days', () => {
  const r = { frequency: 'monthly', start: '2024-01-31' };
  expect(renewal(r, '2025-02-02')).toBe('2025-02-28');
  expect(renewal(r, '2025-03-01')).toBe('2025-03-31');
  expect(renewal({ frequency: 'yearly', start: '2024-02-29' }, '2025-01-01')).toBe('2025-02-28');
});
