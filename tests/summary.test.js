import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { Expense } from '../src/models/expense.js';
import { FoodEntry } from '../src/models/food.js';
import { SleepSession } from '../src/models/sleep.js';

vi.mock('../src/middleware/auth.js', async (load) => ({
  ...await load(), requireAuth: (_req, _res, next) => next(),
}));

afterEach(() => vi.restoreAllMocks());

it('requires a real local date for tracker totals', async () => {
  const app = createApp();
  for (const today of ['', '2025-02-29']) {
    const res = await request(app).get('/api/today/summary').query({ today });
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  }
});

it('returns just wake-day sleep minutes, food count and integer paise', async () => {
  const today = '2024-02-29';
  const sleep = vi.spyOn(SleepSession, 'aggregate').mockResolvedValueOnce([{ ms: (420 + 45) * 60000 }]).mockResolvedValue([]);
  const food = vi.spyOn(FoodEntry, 'countDocuments').mockResolvedValueOnce(3).mockResolvedValue(0);
  const expenses = vi.spyOn(Expense, 'aggregate').mockResolvedValueOnce([{ paise: 14009 }]).mockResolvedValue([]);
  const app = createApp();
  const get = () => request(app).get('/api/today/summary').query({ today }).expect(200);
  expect((await get()).body.data).toEqual({ sleepMinutes: 465, meals: 3, spentPaise: 14009 });
  expect(sleep.mock.calls[0][0][0]).toEqual({ $match: { sleepDate: today } });
  expect(food).toHaveBeenCalledWith({ date: today });
  expect(expenses.mock.calls[0][0][0]).toEqual({ $match: { date: today } });
  expect((await get()).body.data).toEqual({ sleepMinutes: null, meals: 0, spentPaise: 0 });
});
