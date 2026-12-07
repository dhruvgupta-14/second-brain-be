import { env } from '../config/env.js';

// The __Host- prefix makes browsers refuse the cookie unless it is Secure, has Path=/
// and no Domain, so it cannot be planted from a sibling subdomain.
export const SESSION_COOKIE = env.cookieSecure ? '__Host-sb_sid' : 'sb_sid';

const baseOptions = {
  httpOnly: true, // not readable from JavaScript
  secure: env.cookieSecure,
  // Strict works because the browser only ever talks to one origin:
  // Vite's proxy in development, the Vercel rewrite in production.
  sameSite: 'strict',
  path: '/',
};

export function setSessionCookie(res, token, expiresAt) {
  res.cookie(SESSION_COOKIE, token, { ...baseOptions, expires: expiresAt });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, baseOptions);
}
