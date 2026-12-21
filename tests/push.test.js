import { expect, it } from 'vitest';
import { endpoint, scheduledDispatch } from '../src/routes/push.js';

it('limits registrations to supported HTTPS push providers', () => {
  expect(endpoint.safeParse('https://fcm.googleapis.com/fcm/send/test').success).toBe(true);
  expect(endpoint.safeParse('https://web.push.apple.com/QX').success).toBe(true);
  for (const invalid of ['not a URL', 'https://example.com/test', 'http://web.push.apple.com/test'])
    expect(endpoint.safeParse(invalid).success).toBe(false);
});

it('rejects scheduler calls without a bearer credential', async () => {
  await expect(scheduledDispatch({ get: () => undefined })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
});
