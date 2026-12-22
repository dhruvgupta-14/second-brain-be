import { Router } from 'express';
import { z } from 'zod';
import {
  createItem,
  deleteItem,
  emptyTrash,
  getItem,
  itemStats,
  listItems,
  listTags,
  refreshPreview,
  restoreItem,
  updateItem,
  uploadCover,
  uploadItem,
} from '../controllers/items.controller.js';
import { bulkAction, bulkBody } from '../services/library/bulk.js';
import { auditLink, duplicateGroups } from '../services/library/links.js';
import { dailyPicks } from '../services/library/rediscover.js';
import { day } from '../validators/common.js';
import { sendOk } from '../utils/response.js';
import { queueAction } from '../services/library/queue.js';
import { uploadSingleFile } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import { ITEM_CATEGORIES, ITEM_STATUSES } from '../models/enums.js';
import { normalizeTags } from '../utils/text.js';
import { idParams, nameField, objectId, optionalId, partialNonEmpty, searchText, shortText, tagsField } from '../validators/common.js';

const categoryList = z
  .string()
  .max(300)
  .transform((s) => s.split(',').map((c) => c.trim()).filter(Boolean))
  .refine((list) => list.every((c) => ITEM_CATEGORIES.includes(c)), `Use any of: ${ITEM_CATEGORIES.join(', ')}.`);

const listQuery = z.object({
  watch: z.enum(['queue', 'watched']).optional(),
  broken: z.literal('true').optional(),
  collection: objectId.optional(),
  category: categoryList.optional(),
  tag: z.string().max(300).transform(normalizeTags).optional(),
  q: searchText,
  status: z.enum(ITEM_STATUSES).optional(),
  pinned: z.enum(['true']).optional(),
  trash: z.enum(['true']).optional(),
  lifeAreaId: objectId.optional(),
  goalId: objectId.optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

const description = z.string().trim().max(2000, 'Use 2,000 characters or fewer.');

const createBody = z
  .object({
    url: z.string().trim().max(2048, 'That link is too long.').optional(),
    content: z.string().max(100_000, 'That note is too long.').optional(),
    title: shortText(300).optional(),
    description: description.optional(),
    tags: tagsField.optional(),
    lifeAreaId: optionalId,
    goalId: optionalId,
  })
  .refine((d) => d.url || d.content?.trim(), {
    path: ['url'],
    message: 'Send a url to save a link, or content to save a note.',
  });

// Multipart fields always arrive as strings; an empty select means "none".
const formId = z
  .union([objectId, z.literal('')])
  .optional()
  .transform((v) => (v === '' ? null : v));
const uploadBody = z.object({
  title: shortText(300).optional(),
  description: description.optional(),
  tags: tagsField.optional(),
  lifeAreaId: formId,
  goalId: formId,
});

const updateBody = partialNonEmpty({
  takeaway: shortText(5000),
  collectionIds: z.array(objectId).max(100).transform((ids) => [...new Set(ids)]),
  title: nameField('item', 300),
  content: z.string().trim().min(1, 'A note needs some text.').max(100_000, 'That note is too long.'),
  description: description.nullable(),
  tags: tagsField,
  pinned: z.boolean(),
  status: z.enum(ITEM_STATUSES),
  lifeAreaId: optionalId,
  goalId: optionalId,
});

export function itemsRouter() {
  const router = Router();

  router.get('/', validate({ query: listQuery }), listItems);
  router.get('/rediscover', validate({ query:z.object({ today:day }) }), async (_req, res) =>
    sendOk(res, await dailyPicks(res.locals.query.today)));
  router.post('/bulk', validate({ body:bulkBody }), async (req, res) => sendOk(res, await bulkAction(req.body)));
  router.get('/duplicates', async (_req, res) => sendOk(res, await duplicateGroups()));
  router.post('/:id/check', validate({ params:idParams }), async (req, res) => sendOk(res, await auditLink(req.params.id)));
  router.get('/stats', itemStats);
  router.get('/tags', listTags);
  router.post('/', validate({ body: createBody }), createItem);
  router.post('/upload', uploadSingleFile, validate({ body: uploadBody }), uploadItem);
  router.delete('/trash', emptyTrash);

  router.post('/:id/queue', validate({ params: idParams, body: z.object({
    action: z.enum(['add', 'remove', 'watched', 'up', 'down']),
  }) }), async (req, res) => {
    await queueAction(req.params.id, req.body.action);
    res.json({ success:true, data:{ updated:true } });
  });
  router.get('/:id', validate({ params: idParams }), getItem);
  router.post('/:id/preview', validate({ params: idParams }), refreshPreview);
  router.post('/:id/cover', validate({ params: idParams }), uploadSingleFile, uploadCover);
  router.patch('/:id', validate({ params: idParams, body: updateBody }), updateItem);
  router.delete('/:id', validate({ params: idParams, query: z.object({ permanent: z.enum(['true']).optional() }) }), deleteItem);
  router.post('/:id/restore', validate({ params: idParams }), restoreItem);

  return router;
}
