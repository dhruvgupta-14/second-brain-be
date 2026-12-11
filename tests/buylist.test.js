/** Buylist: the bought-date rule and request validation (no database). */
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/repositories/settings.repository.js', async () => (await import('./helpers.js')).settingsMock);
vi.mock('../src/repositories/session.repository.js', async () => (await import('./helpers.js')).sessionMock);

import { createApp } from '../src/app.js';
import { normalizeBuy } from '../src/resources/buylist.js';
import { hashPassword } from '../src/utils/password.js';
import { db, ORIGIN, PASSWORD } from './helpers.js';

describe('bought date', () => {
  it('is set when an item is bought', () => {
    expect(normalizeBuy({ status: 'BOUGHT' }, { status: 'WANT' }).boughtAt).toBeInstanceOf(Date);
    expect(normalizeBuy({ title: 'x', status: 'BOUGHT' }, null).boughtAt).toBeInstanceOf(Date);
  });
  it('is cleared when it goes back to the list', () => {
    expect(normalizeBuy({ status: 'WANT' }, { status: 'BOUGHT' }).boughtAt).toBeNull();
    expect(normalizeBuy({ status: 'DROPPED' }, { status: 'BOUGHT' }).boughtAt).toBeNull();
  });
  it('is left alone by other edits', () => {
    expect('boughtAt' in normalizeBuy({ actualPrice: 120 }, { status: 'BOUGHT' })).toBe(false);
    expect('boughtAt' in normalizeBuy({ status: 'BOUGHT' }, { status: 'BOUGHT' })).toBe(false);
  });
});

describe('buylist request validation', () => {
  let agent;
  let csrf;

  beforeEach(async () => {
    db.sessions.clear();
    db.settings = { id: 'singleton', passwordHash: await hashPassword(PASSWORD) };
    agent = request.agent(createApp());
    const res = await agent.post('/api/auth/login').set('Origin', ORIGIN).send({ password: PASSWORD });
    csrf = res.body.data.csrfToken;
  });

  const post = (body) => agent.post('/api/buylist').set('Origin', ORIGIN).set('X-CSRF-Token', csrf).send(body);

  it('needs a title', async () => {
    const res = await post({ approxPrice: 100 });
    expect(res.status).toBe(400);
    expect(res.body.error.details.title).toBeDefined();
  });

  it('rejects unknown kinds and negative prices', async () => {
    expect((await post({ title: 'Trip', kind: 'HOLIDAY' })).body.error.details.kind).toBeDefined();
    expect((await post({ title: 'Phone', approxPrice: -5 })).body.error.details.approxPrice).toBeDefined();
  });

  it('only accepts http(s) links', async () => {
    const res = await post({ title: 'Phone', url: 'javascript:alert(1)' });
    expect(res.status).toBe(400);
    expect(res.body.error.details.url).toBeDefined();
  });

  it('rejects an empty update and bad ids', async () => {
    const res = await agent.patch('/api/buylist/0123456789abcdef01234567').set('Origin', ORIGIN).set('X-CSRF-Token', csrf).send({});
    expect(res.status).toBe(400);
    expect((await agent.get('/api/buylist/123')).status).toBe(400);
  });

  it('needs a session', async () => {
    const res = await request(createApp()).get('/api/buylist');
    expect(res.status).toBe(401);
  });
});
