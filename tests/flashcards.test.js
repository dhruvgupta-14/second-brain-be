import { expect, it } from 'vitest';
import { intervalDays } from '../src/routes/flashcards.js';

it('spaces reviews according to recall and resets forgotten cards', () => {
  expect(['Again','Hard','Good','Easy'].map((v) => intervalDays(10, v))).toEqual([1,12,20,30]);
  expect(intervalDays(300, 'Easy')).toBe(365);
});
