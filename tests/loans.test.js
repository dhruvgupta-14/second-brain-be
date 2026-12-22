import { expect, it } from 'vitest';
import { LoanResource, outstanding } from '../src/resources/loans.js';

it('validates partial repayment history', () => {
  const row = { title:'A', date:'2026-01-02', direction:'Lent', amountPaise:1500, payments:[{ date:'2026-01-03', amountPaise:500 }] };
  expect(outstanding(LoanResource.createSchema.parse(row))).toBe(1000);
  expect(LoanResource.updateSchema.safeParse({ ...row, amountPaise:100 }).success).toBe(false);
});
