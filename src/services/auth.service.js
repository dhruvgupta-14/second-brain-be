// Single-user auth: one password (bcrypt hash in the database), server-side sessions,
// and a per-session CSRF token derived with HMAC (never stored).
import { env } from '../config/env.js';
import { sessionRepository } from '../repositories/session.repository.js';
import { settingsRepository } from '../repositories/settings.repository.js';
import { hmacHex, randomToken, sha256Hex } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';
import { hashPassword, verifyPassword } from '../utils/password.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/** A session dies after this long without use… */
const IDLE_MS = 14 * DAY_MS;
/** …and after this long regardless of use. */
const ABSOLUTE_MS = 60 * DAY_MS;
/** lastUsedAt is refreshed at most this often, to avoid a write on every request. */
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

// Used when no password has been set up yet, so "not set up" and "wrong password" take the
// same time and give the same answer.
let dummyHash;
const getDummyHash = () => (dummyHash ??= hashPassword(`unused-${randomToken(12)}`));

const csrfTokenFor = (tokenHash) => hmacHex(env.sessionSecret, `csrf:${tokenHash}`);

export const authService = {
  /** Returns { token, expiresAt, csrfToken } or throws 401. */
  async login(password) {
    const settings = await settingsRepository.get();
    const valid = await verifyPassword(settings?.passwordHash ?? (await getDummyHash()), password);

    if (!settings || !valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', "That password didn't work.");
    }

    await sessionRepository.deleteExpired();

    const token = randomToken();
    const tokenHash = sha256Hex(token);
    const expiresAt = new Date(Date.now() + IDLE_MS);
    await sessionRepository.create({ tokenHash, expiresAt });

    return { token, expiresAt, csrfToken: csrfTokenFor(tokenHash) };
  },

  /**
   * Returns { id, csrfToken, expiresAt, refreshed } for a live session, else null.
   * `refreshed` means the sliding expiry moved, so the cookie should be re-issued.
   */
  async validateSession(token) {
    const tokenHash = sha256Hex(token);
    const session = await sessionRepository.findByTokenHash(tokenHash);
    if (!session) return null;

    const now = Date.now();
    const hardDeadline = session.createdAt.getTime() + ABSOLUTE_MS;
    if (session.expiresAt.getTime() <= now || hardDeadline <= now) {
      await sessionRepository.deleteById(session.id);
      return null;
    }

    let expiresAt = session.expiresAt;
    let refreshed = false;
    if (now - session.lastUsedAt.getTime() > TOUCH_INTERVAL_MS) {
      expiresAt = new Date(Math.min(now + IDLE_MS, hardDeadline));
      await sessionRepository.touch(session.id, { lastUsedAt: new Date(now), expiresAt });
      refreshed = true;
    }

    return { id: session.id, csrfToken: csrfTokenFor(tokenHash), expiresAt, refreshed };
  },

  async logout(token) {
    await sessionRepository.deleteByTokenHash(sha256Hex(token));
  },

  /** Confirms the current password before destructive actions. */
  async assertPassword(password) {
    const settings = await settingsRepository.get();
    const valid = await verifyPassword(settings?.passwordHash ?? (await getDummyHash()), password);
    if (!settings || !valid) {
      throw new AppError(403, 'INVALID_PASSWORD', "That password didn't match.");
    }
  },

  async changePassword(sessionId, currentPassword, newPassword) {
    await this.assertPassword(currentPassword);
    await settingsRepository.updatePasswordHash(await hashPassword(newPassword));
    // Every other device/browser is signed out; this one stays signed in.
    await sessionRepository.deleteAllExcept(sessionId);
  },
};
