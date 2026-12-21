import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { authService } from '../services/auth.service.js';
import { getDashboard } from '../services/dashboard.service.js';
import { deleteAllData, exportAllJson } from '../services/data.service.js';
import { search } from '../services/search.service.js';
import { getDailySummary, getToday } from '../services/today.service.js';
import { formatDay } from '../utils/dates.js';
import { sendOk } from '../utils/response.js';
import { day, todayQuery } from '../validators/common.js';

const sinceQuery = todayQuery.extend({
  // The start of the person's local day as an ISO instant, so "done today" is right in any time zone.
  since: z
    .string()
    .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid timestamp.')
    .optional(),
});

/** /dashboard, /today, /search (each needs a session). */
export function overviewRouter() {
  const r = Router();
  const dashboardQuery = sinceQuery.extend({ weekSince: z.iso.datetime({ offset: true }).optional() });
  r.get('/dashboard', requireAuth, validate({ query: dashboardQuery }), async (_req, res) => {
    const { today, since, weekSince } = res.locals.query;
    sendOk(res, await getDashboard(today, since, weekSince));
  });
  r.get('/today', requireAuth, validate({ query: sinceQuery }), async (_req, res) => {
    const { today, since } = res.locals.query;
    sendOk(res, await getToday(today, since));
  });
  r.get('/today/summary', requireAuth, validate({ query: z.object({ today: day }) }), async (_req, res) => {
    sendOk(res, await getDailySummary(res.locals.query.today));
  });
  r.get(
    '/search',
    requireAuth,
    validate({ query: z.object({ q: z.string().trim().min(2, 'Type at least 2 characters.').max(100) }) }),
    async (_req, res) => sendOk(res, await search(res.locals.query.q)),
  );
  return r;
}

/** /settings/export and /settings/delete-all (mounted behind requireAuth). */
export function settingsRouter(limiters) {
  const r = Router();

  r.get('/export', async (_req, res) => {
    res
      .attachment(`second-brain-backup-${formatDay(new Date())}.json`)
      .type('application/json')
      .send(JSON.stringify(await exportAllJson(), null, 2));
  });

  r.post(
    '/delete-all',
    limiters.sensitive,
    validate({ body: z.object({ password: z.string().min(1).max(256), confirm: z.literal('DELETE') }) }),
    async (req, res) => {
      await authService.assertPassword(req.body.password);
      sendOk(res, { deleted: true, ...(await deleteAllData()) });
    },
  );
  return r;
}
