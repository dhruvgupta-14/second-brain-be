import { authService } from '../services/auth.service.js';
import { clearSessionCookie, SESSION_COOKIE, setSessionCookie } from '../utils/cookies.js';
import { safeEqual } from '../utils/crypto.js';
import { AppError, Errors } from '../utils/errors.js';
import { SAFE_METHODS } from './originCheck.js';

/**
 * Guards every private route.
 *  1. The session cookie must map to a live server-side session.
 *  2. For state-changing methods the X-CSRF-Token header must match the token derived for
 *     that session. The token is only ever handed out in JSON to a same-origin caller, so a
 *     forged cross-site request cannot know it.
 * Sets req.auth = { sessionId, csrfToken }.
 */
export async function requireAuth(req, res, next) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== 'string' || token.length === 0) throw Errors.unauthenticated();

  const session = await authService.validateSession(token);
  if (!session) {
    clearSessionCookie(res);
    throw Errors.unauthenticated();
  }

  if (!SAFE_METHODS.has(req.method)) {
    const supplied = req.get('x-csrf-token');
    if (!supplied || !safeEqual(supplied, session.csrfToken)) {
      throw new AppError(403, 'CSRF_INVALID', 'Your page is out of date with your session. Reload and try again.');
    }
  }

  if (session.refreshed) setSessionCookie(res, token, session.expiresAt);

  req.auth = { sessionId: session.id, csrfToken: session.csrfToken };
  next();
}
