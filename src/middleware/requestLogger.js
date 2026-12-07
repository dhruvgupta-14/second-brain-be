import { env } from '../config/env.js';

/** Method, path (no query string), status, duration. Never headers, cookies or bodies. */
export function requestLogger(req, res, next) {
  if (env.isTest) return next();
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(`${req.method} ${req.originalUrl.split('?')[0]} ${res.statusCode} ${ms.toFixed(0)}ms`);
  });
  next();
}
