import { authService } from '../services/auth.service.js';
import { clearSessionCookie, SESSION_COOKIE, setSessionCookie } from '../utils/cookies.js';
import { sendOk } from '../utils/response.js';

export const authController = {
  async login(req, res) {
    const { token, expiresAt, csrfToken } = await authService.login(req.body.password);
    setSessionCookie(res, token, expiresAt);
    // The session token itself only ever travels in the HTTP-only cookie.
    sendOk(res, { csrfToken, expiresAt });
  },

  async logout(req, res) {
    const token = req.cookies?.[SESSION_COOKIE];
    if (typeof token === 'string') await authService.logout(token);
    clearSessionCookie(res);
    sendOk(res, { loggedOut: true });
  },

  /** The client calls this on page load to learn whether it's signed in and to get the CSRF token. */
  me(req, res) {
    sendOk(res, { csrfToken: req.auth.csrfToken });
  },

  async changePassword(req, res) {
    const { currentPassword, newPassword } = req.body;
    await authService.changePassword(req.auth.sessionId, currentPassword, newPassword);
    sendOk(res, { changed: true });
  },
};
