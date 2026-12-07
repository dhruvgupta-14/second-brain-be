/**
 * In-memory replacements for the two auth repositories, so HTTP tests run without MongoDB.
 * Everything above the repositories (hashing, cookies, CSRF, rate limiting, validation,
 * error shapes) is the real code.
 *
 * Usage in a test file (vi.mock calls are hoisted, so the factory must import this lazily):
 *   vi.mock('../src/repositories/settings.repository.js', async () => (await import('./helpers.js')).settingsMock);
 *   vi.mock('../src/repositories/session.repository.js', async () => (await import('./helpers.js')).sessionMock);
 */
export const db = {
  settings: null,
  sessions: new Map(),
  nextId: 1,
};

export const settingsMock = {
  settingsRepository: {
    get: async () => db.settings,
    create: async (passwordHash) => (db.settings = { id: 'singleton', passwordHash }),
    updatePasswordHash: async (passwordHash) => {
      db.settings.passwordHash = passwordHash;
    },
  },
};

const byId = (id) => [...db.sessions.values()].find((s) => s.id === id);

export const sessionMock = {
  sessionRepository: {
    create: async (data) => {
      const s = { id: `s${db.nextId++}`, createdAt: new Date(), lastUsedAt: new Date(), ...data };
      db.sessions.set(data.tokenHash, s);
      return s;
    },
    findByTokenHash: async (h) => db.sessions.get(h) ?? null,
    touch: async (id, data) => Object.assign(byId(id) ?? {}, data),
    deleteById: async (id) => {
      for (const [k, s] of db.sessions) if (s.id === id) db.sessions.delete(k);
    },
    deleteByTokenHash: async (h) => db.sessions.delete(h),
    deleteAllExcept: async (id) => {
      for (const [k, s] of db.sessions) if (s.id !== id) db.sessions.delete(k);
    },
    deleteExpired: async () => {},
  },
};

export const ORIGIN = 'http://localhost:5173';
export const PASSWORD = 'correct horse battery staple';
