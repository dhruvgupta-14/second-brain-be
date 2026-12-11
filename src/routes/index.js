import { Router } from 'express';
import { crudRouter } from '../lib/crud.js';
import { requireAuth } from '../middleware/auth.js';
import { buyResource } from '../resources/buylist.js';
import { goalsRouter } from '../resources/goals.js';
import { habitsRouter } from '../resources/habits.js';
import { journalResource } from '../resources/journal.js';
import { taskResource } from '../resources/tasks.js';
import { sendOk } from '../utils/response.js';
import { areasRouter } from './areas.routes.js';
import { authRouter } from './auth.routes.js';
import { itemsRouter } from './items.routes.js';
import { overviewRouter, settingsRouter } from './misc.routes.js';

/** Everything under /api. Only /health and /auth/login are public. */
export function apiRouter(limiters) {
  const router = Router();

  router.get('/health', (_req, res) => sendOk(res, { status: 'ok' }));
  router.use('/auth', authRouter(limiters));

  // requireAuth also enforces the CSRF token on writes.
  router.use('/areas', requireAuth, areasRouter());
  router.use('/goals', requireAuth, goalsRouter());
  router.use('/tasks', requireAuth, crudRouter(taskResource));
  router.use('/habits', requireAuth, habitsRouter());
  router.use('/journal', requireAuth, crudRouter(journalResource));
  router.use('/buylist', requireAuth, crudRouter(buyResource));
  router.use('/items', requireAuth, itemsRouter());
  router.use('/settings', requireAuth, settingsRouter(limiters));
  router.use('/', overviewRouter()); // /dashboard, /today, /search

  return router;
}
