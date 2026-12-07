import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { areaService } from '../services/area.service.js';
import { sendOk } from '../utils/response.js';
import { idParams, longText, reorderBody, todayQuery } from '../validators/common.js';

const name = z.string().trim().min(1, 'Give the area a name.').max(80, 'Use 80 characters or fewer.');
const description = z.string().trim().max(500, 'Use 500 characters or fewer.').nullish();

const createBody = z.object({ name, description });
const updateBody = z
  .object({
    name: name.optional(),
    description,
    icon: z.string().trim().max(40).nullish(),
    currentState: longText.optional(),
    desiredState: longText.optional(),
    isArchived: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update.' });
const listQuery = z.object({ includeArchived: z.enum(['true', 'false']).optional() });

export function areasRouter() {
  const router = Router();

  router.get('/', validate({ query: listQuery }), async (_req, res) => {
    sendOk(res, await areaService.list(res.locals.query.includeArchived === 'true'));
  });
  router.post('/', validate({ body: createBody }), async (req, res) => {
    sendOk(res, await areaService.create(req.body), 201);
  });
  // Registered before /:id so "reorder" is never read as an id.
  router.post('/reorder', validate({ body: reorderBody }), async (req, res) => {
    sendOk(res, await areaService.reorder(req.body.ids));
  });
  router.get('/:id', validate({ params: idParams, query: todayQuery }), async (_req, res) => {
    sendOk(res, await areaService.detail(res.locals.params.id, res.locals.query.today));
  });
  router.patch('/:id', validate({ params: idParams, body: updateBody }), async (req, res) => {
    sendOk(res, await areaService.update(res.locals.params.id, req.body));
  });
  router.delete('/:id', validate({ params: idParams }), async (_req, res) => {
    await areaService.remove(res.locals.params.id);
    sendOk(res, { deleted: true });
  });

  return router;
}
