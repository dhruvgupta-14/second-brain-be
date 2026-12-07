/** Library: URL detection, duplicate keys, tags, file types, and request validation (no database). */
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/repositories/settings.repository.js', async () => (await import('./helpers.js')).settingsMock);
vi.mock('../src/repositories/session.repository.js', async () => (await import('./helpers.js')).sessionMock);

import { createApp } from '../src/app.js';
import { detectCategory, fallbackTitle, parseUrl, urlKeyFor } from '../src/services/library/detect.js';
import { detectFileKind } from '../src/services/library/storage.js';
import { hashPassword } from '../src/utils/password.js';
import { normalizeTags, titleFromText } from '../src/utils/text.js';
import { db, ORIGIN, PASSWORD } from './helpers.js';

const detect = (s) => {
  const url = parseUrl(s);
  const category = detectCategory(url);
  return { category, key: urlKeyFor(url, category) };
};

describe('URL detection', () => {
  it('recognises each platform', () => {
    expect(detect('https://youtu.be/abc123').category).toBe('youtube');
    expect(detect('https://m.youtube.com/shorts/abc123').category).toBe('youtube');
    expect(detect('https://twitter.com/jack/status/20').category).toBe('x');
    expect(detect('https://x.com/jack/status/20').category).toBe('x');
    expect(detect('https://www.instagram.com/reel/Cxyz/').category).toBe('instagram');
    expect(detect('https://old.reddit.com/r/node/comments/1abcd/t/').category).toBe('reddit');
    expect(detect('https://example.com/photo.JPG').category).toBe('image');
    expect(detect('https://example.com/report.pdf').category).toBe('doc');
    expect(detect('https://developer.mozilla.org/en-US/').category).toBe('link');
  });

  it('gives the same key to the same content shared different ways', () => {
    expect(detect('https://youtu.be/abc123?si=share').key).toBe(detect('https://www.youtube.com/watch?v=abc123&feature=x').key);
    expect(detect('https://twitter.com/jack/status/20?s=20').key).toBe(detect('https://x.com/jack/status/20').key);
    expect(detect('https://www.example.com/post/?utm_source=x&b=2&a=1#top').key).toBe('https://example.com/post?a=1&b=2');
  });

  it('only accepts http(s) links', () => {
    expect(parseUrl('ftp://example.com')).toBeNull();
    expect(parseUrl('javascript:alert(1)')).toBeNull();
    expect(parseUrl('not a url')).toBeNull();
  });

  it('falls back to a readable title', () => {
    expect(fallbackTitle(parseUrl('https://x.com/a/status/1'), 'x')).toBe('Post on X');
    expect(fallbackTitle(parseUrl('https://example.com/files/My%20CV.pdf'), 'doc')).toBe('My CV.pdf');
  });
});

describe('tags and titles', () => {
  it('normalises tags from arrays or comma strings', () => {
    expect(normalizeTags(['React', '#JS', 'react', ' machine learning '])).toEqual(['react', 'js', 'machine-learning']);
    expect(normalizeTags('a, b ,, #c')).toEqual(['a', 'b', 'c']);
    expect(normalizeTags(undefined)).toEqual([]);
  });
  it('titles a note from its first non-empty line', () => {
    expect(titleFromText('\n\nPomodoro works\nmore')).toBe('Pomodoro works');
  });
});

describe('upload file types', () => {
  it('accepts images and documents only', () => {
    expect(detectFileKind({ originalname: 'a.png', mimetype: 'image/png' })).toBe('image');
    expect(detectFileKind({ originalname: 'cv.pdf', mimetype: 'application/pdf' })).toBe('doc');
    expect(detectFileKind({ originalname: 'cv.docx', mimetype: 'application/octet-stream' })).toBe('doc');
    expect(detectFileKind({ originalname: 'a.exe', mimetype: 'application/octet-stream' })).toBeNull();
    expect(detectFileKind({ originalname: 'fake.png', mimetype: 'text/html' })).toBeNull();
  });
});

describe('item request validation', () => {
  let agent;
  let csrf;

  beforeEach(async () => {
    db.sessions.clear();
    db.settings = { id: 'singleton', passwordHash: await hashPassword(PASSWORD) };
    agent = request.agent(createApp());
    const res = await agent.post('/api/auth/login').set('Origin', ORIGIN).send({ password: PASSWORD });
    csrf = res.body.data.csrfToken;
  });

  const post = (body) => agent.post('/api/items').set('Origin', ORIGIN).set('X-CSRF-Token', csrf).send(body);

  it('needs a url or note content', async () => {
    const res = await post({ title: 'nothing to save' });
    expect(res.status).toBe(400);
    expect(res.body.error.details.url).toBeDefined();
  });

  it('rejects a link that is not http(s)', async () => {
    const res = await post({ url: 'javascript:alert(1)' });
    expect(res.status).toBe(400);
    expect(res.body.error.details.url).toBeDefined();
  });

  it('rejects unknown categories and bad ids in list filters', async () => {
    expect((await agent.get('/api/items?category=tweet')).body.error.details.category).toBeDefined();
    expect((await agent.get('/api/items?goalId=123')).body.error.details.goalId).toBeDefined();
  });

  it('rejects an empty update', async () => {
    const res = await agent.patch('/api/items/0123456789abcdef01234567').set('Origin', ORIGIN).set('X-CSRF-Token', csrf).send({});
    expect(res.status).toBe(400);
  });

  it('refuses uploads of other file types before storing anything', async () => {
    const res = await agent
      .post('/api/items/upload')
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', csrf)
      .attach('file', Buffer.from('MZ'), { filename: 'tool.exe', contentType: 'application/octet-stream' });
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');
  });
});
