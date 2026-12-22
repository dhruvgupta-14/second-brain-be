import { it, expect } from 'vitest';
import { cashFlow } from '../src/routes/finance.js';

it('keeps deficits and missing income distinct from a zero savings rate', () => {
  const result = cashFlow(['a','b'], [{ _id:'a', amount: 1000 }], [{ _id:'a', amount: 1234 }, { _id:'b', amount: 20 }]);
  expect(result[0]).toMatchObject({ balance: -234, rate: -23.4 });
  expect(result[1]).toMatchObject({ balance: -20, rate: null });
});
