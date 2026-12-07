import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { originCheck } from './middleware/originCheck.js';
import { createLimiters } from './middleware/rateLimit.js';
import { requestLogger } from './middleware/requestLogger.js';
import { apiRouter } from './routes/index.js';

/**
 * The API only. The React app is served by Vite in development and by Vercel in production;
 * both forward /api/* here, so the browser always sees one origin (no CORS needed).
 */
export function createApp() {
  const app = express();
  const limiters = createLimiters();

  app.disable('x-powered-by');
  if (env.trustProxy > 0) app.set('trust proxy', env.trustProxy);

  app.use(helmet());
  app.use(requestLogger);
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store'); // private data must never sit in a cache
    next();
  });
  app.use('/api', limiters.api, originCheck, apiRouter(limiters));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
