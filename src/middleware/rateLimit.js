import { rateLimit } from 'express-rate-limit';
import { sendError } from '../utils/response.js';

function limiter({ windowMs, limit, message, skipSuccessfulRequests = false }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests,
    handler: (_req, res) => sendError(res, 429, 'RATE_LIMITED', message),
  });
}

/** Built per app instance so tests never share counters. */
export function createLimiters() {
  return {
    vault: limiter({ windowMs: 60_000, limit: 40, message: 'Too many vault requests. Wait a minute and try again.' }),
    /** Whole API: generous, just stops runaway clients. */
    api: limiter({ windowMs: 60_000, limit: 300, message: 'Too many requests. Slow down for a moment.' }),
    /** Password guessing. Only failed attempts count. */
    login: limiter({
      windowMs: 15 * 60_000,
      limit: 8,
      skipSuccessfulRequests: true,
      message: 'Too many attempts. Wait a few minutes before trying again.',
    }),
    /** Password change and delete-all. */
    sensitive: limiter({
      windowMs: 15 * 60_000,
      limit: 10,
      skipSuccessfulRequests: true,
      message: 'Too many attempts. Wait a few minutes before trying again.',
    }),
  };
}
