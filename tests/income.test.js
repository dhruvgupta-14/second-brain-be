import { it, expect } from 'vitest';
import { IncomeResource as resource } from '../src/resources/income.js';

it('requires a real income date and positive whole paise', () => {
  const row = { date: '2026-04-30', title: ' Client ', category: 'Freelance', amountPaise: 1001 };
  expect(resource.createSchema.parse(row).title).toBe('Client');
  for (const patch of [{ date: '2026-04-31' }, { amountPaise: 0 }, { amountPaise: 0.5 }])
    expect(resource.updateSchema.safeParse({ ...row, ...patch }).success).toBe(false);
});
