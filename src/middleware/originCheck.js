import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

export const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Defence in depth against cross-site request forgery: state-changing requests must not
 * come from a foreign origin. (SameSite=Strict cookies and the per-session CSRF token in
 * requireAuth are the other two layers.)
 */
export function originCheck(req, _res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  const origin = req.get('origin');
  if (origin && !env.allowedOrigins.includes(origin)) {
    throw new AppError(403, 'FORBIDDEN_ORIGIN', 'This request came from an origin that is not allowed.');
  }
  if (req.get('sec-fetch-site') === 'cross-site') {
    throw new AppError(403, 'FORBIDDEN_ORIGIN', 'Cross-site requests are not allowed.');
  }
  next();
}
