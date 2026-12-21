import { expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { focusBody } from '../src/routes/focus.js';
it('accepts only bounded whole minutes and valid links', () => {
  const body = { minutes: 25, token: randomUUID(), finishedAt: new Date().toISOString() };
  expect(focusBody.safeParse(body).success).toBe(true);
  for (const patch of [{ minutes: 0 }, { minutes: 200 }, { taskId: 'bad' }, { token: '' }])
    expect(focusBody.safeParse({ ...body, ...patch }).success).toBe(false);
});
