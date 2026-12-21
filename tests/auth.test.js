/** Auth & security tests (no database: auth repositories are in-memory fakes). */
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/repositories/settings.repository.js', async () => (await import('./helpers.js')).settingsMock);
vi.mock('../src/repositories/session.repository.js', async () => (await import('./helpers.js')).sessionMock);

import { createApp } from '../src/app.js';
import { hashPassword } from '../src/utils/password.js';
import { db, ORIGIN, PASSWORD } from './helpers.js';

let app;

beforeEach(async () => {
  db.sessions.clear();
  db.settings = { id: 'singleton', passwordHash: await hashPassword(PASSWORD) };
  app = createApp(); // fresh rate-limit counters every test
});

async function signIn() {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').set('Origin', ORIGIN).send({ password: PASSWORD });
  expect(res.status).toBe(200);
  return { agent, csrf: res.body.data.csrfToken };
}

describe('login', () => {
  it('rejects a wrong password with a generic message and no cookie', async () => {
    const res = await request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ password: 'wrong' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('gives the same answer when no password has been set up yet', async () => {
    db.settings = null;
    const res = await request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ password: PASSWORD });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('sets an HTTP-only SameSite=Strict cookie and never puts the session token in the body', async () => {
    const res = await request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ password: PASSWORD });
    expect(res.status).toBe(200);
    const cookie = String(res.headers['set-cookie']?.[0]);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(Object.keys(res.body.data).sort()).toEqual(['csrfToken', 'expiresAt']);
  });

  it('stores only a hash of the session token', async () => {
    const res = await request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ password: PASSWORD });
    const token = /=([^;]+);/.exec(String(res.headers['set-cookie']?.[0]))[1];
    expect(db.sessions.has(token)).toBe(false);
    expect([...db.sessions.keys()][0]).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rate-limits repeated failures', async () => {
    let last = 0;
    for (let i = 0; i < 9; i++) {
      last = (await request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ password: 'wrong' })).status;
    }
    expect(last).toBe(429);
  });

  it('rejects malformed input with field details', async () => {
    const res = await request(app).post('/api/auth/login').set('Origin', ORIGIN).send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.password).toBeDefined();
  });

  it('rejects malformed JSON', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'application/json')
      .send('{"password":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });
});

describe('protected routes', () => {
  it('returns 401 without a session', async () => {
    for (const path of ['/api/auth/me', '/api/areas', '/api/items', '/api/goals', '/api/today', '/api/today/summary', '/api/settings/export']) {
      const res = await request(app).get(path);
      expect(res.status, path).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    }
  });

  it('returns 401 for a cookie that maps to no session (expired / forged)', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', 'sb_sid=forged-token');
    expect(res.status).toBe(401);
  });

  it('returns 401 once a session has expired', async () => {
    const { agent } = await signIn();
    for (const s of db.sessions.values()) s.expiresAt = new Date(Date.now() - 1000);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('serves /me to a signed-in browser and marks it uncacheable', async () => {
    const { agent, csrf } = await signIn();
    const res = await agent.get('/api/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.data.csrfToken).toBe(csrf);
    expect(res.headers['cache-control']).toBe('no-store');
  });
});

describe('CSRF and origin protection', () => {
  it('refuses a state-changing request without the CSRF token', async () => {
    const { agent } = await signIn();
    const res = await agent.post('/api/auth/logout').set('Origin', ORIGIN);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('refuses a wrong CSRF token', async () => {
    const { agent } = await signIn();
    const res = await agent.post('/api/auth/logout').set('Origin', ORIGIN).set('X-CSRF-Token', 'x'.repeat(64));
    expect(res.status).toBe(403);
  });

  it('refuses a request from a foreign origin, even with a valid token', async () => {
    const { agent, csrf } = await signIn();
    const res = await agent.post('/api/auth/logout').set('Origin', 'https://evil.example').set('X-CSRF-Token', csrf);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN_ORIGIN');
  });

  it('refuses a cross-site login attempt', async () => {
    const res = await request(app).post('/api/auth/login').set('Origin', 'https://evil.example').send({ password: PASSWORD });
    expect(res.status).toBe(403);
  });

  it('logs out and invalidates the session server-side', async () => {
    const { agent, csrf } = await signIn();
    const out = await agent.post('/api/auth/logout').set('Origin', ORIGIN).set('X-CSRF-Token', csrf);
    expect(out.status).toBe(200);
    expect(db.sessions.size).toBe(0);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });
});

describe('change password', () => {
  const change = (agent, csrf, body) => agent.post('/api/auth/change-password').set('Origin', ORIGIN).set('X-CSRF-Token', csrf).send(body);
  const NEW = 'a brand new passphrase';

  it('rejects a wrong current password without signing anyone out', async () => {
    const { agent, csrf } = await signIn();
    const res = await change(agent, csrf, { currentPassword: 'wrong', newPassword: NEW, confirmPassword: NEW });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('INVALID_PASSWORD');
    expect((await agent.get('/api/auth/me')).status).toBe(200);
  });

  it('enforces length, confirmation and difference', async () => {
    const { agent, csrf } = await signIn();
    const short = await change(agent, csrf, { currentPassword: PASSWORD, newPassword: 'short', confirmPassword: 'short' });
    expect(short.body.error.details.newPassword).toBeDefined();

    const mismatch = await change(agent, csrf, { currentPassword: PASSWORD, newPassword: NEW, confirmPassword: 'something else entirely' });
    expect(mismatch.body.error.details.confirmPassword).toBeDefined();

    const same = await change(agent, csrf, { currentPassword: PASSWORD, newPassword: PASSWORD, confirmPassword: PASSWORD });
    expect(same.body.error.details.newPassword).toBeDefined();
  });

  it('changes the password, signs out other sessions, keeps this one', async () => {
    const { agent, csrf } = await signIn();
    const { agent: otherDevice } = await signIn();

    const res = await change(agent, csrf, { currentPassword: PASSWORD, newPassword: NEW, confirmPassword: NEW });
    expect(res.status).toBe(200);

    expect((await agent.get('/api/auth/me')).status).toBe(200);
    expect((await otherDevice.get('/api/auth/me')).status).toBe(401);

    expect((await request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ password: PASSWORD })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').set('Origin', ORIGIN).send({ password: NEW })).status).toBe(200);
  });
});

describe('api hygiene', () => {
  it('sends security headers and hides the framework', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('answers unknown paths with the standard error shape', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } });
  });
});
