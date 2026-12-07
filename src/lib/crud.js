import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { Errors } from '../utils/errors.js';
import { sendOk } from '../utils/response.js';
import { serialize } from '../utils/serialize.js';
import { idParams, reorderBody, todayQuery } from '../validators/common.js';
import { trusted } from './filters.js';

/**
 * Generic CRUD router. Each resource (goals, tasks, habits, journal) describes itself with a
 * config object and gets GET /, GET /:id, POST /, PATCH /:id, DELETE /:id (+ POST /reorder).
 *
 * Config:
 *   name           used in "… not found." messages
 *   model          Mongoose model
 *   createSchema   Zod schema for POST bodies
 *   updateSchema   Zod schema for PATCH bodies
 *   listQuery      Zod schema for GET / query           (optional)
 *   detailQuery    Zod schema for GET /:id query        (optional, default ?today=)
 *   buildFilter    (query) => Mongo filter              (optional)
 *   sort           object or (query) => object          (optional, default newest first)
 *   reorderable    has sortOrder + POST /reorder        (optional)
 *   upsertFilter   (data) => filter: POST creates-or-replaces the matching document (optional)
 *   beforeCreate   (data) => data                       business rules on create
 *   beforeUpdate   (id, patch, existing) => patch       business rules on update
 *   afterSave      (doc, before) => void                side effects after create/update
 *   onDelete       (id) => void                         detach whatever pointed at the item
 *   decorate       (docs, query, 'list'|'one') => docs  add computed fields
 *   detail         (doc, query) => doc                  extra data for GET /:id only
 */
export function crudRouter(cfg) {
  const router = Router();
  const { model } = cfg;

  const present = async (doc, query, withDetail = false) => {
    let [item] = cfg.decorate ? await cfg.decorate([serialize(doc)], query, 'one') : [serialize(doc)];
    if (withDetail && cfg.detail) item = await cfg.detail(item, query);
    return item;
  };
  const load = async (id) => {
    const doc = await model.findById(id).lean();
    if (!doc) throw Errors.notFound(cfg.name);
    return doc;
  };

  router.get('/', validate({ query: cfg.listQuery ?? z.object({}) }), async (_req, res) => {
    const query = res.locals.query ?? {};
    const sort = typeof cfg.sort === 'function' ? cfg.sort(query) : (cfg.sort ?? { createdAt: -1 });
    const docs = await model
      .find(cfg.buildFilter ? cfg.buildFilter(query) : {})
      .sort(sort)
      .limit(Math.min(query.limit ?? 2000, 2000))
      .lean();
    const items = serialize(docs);
    sendOk(res, cfg.decorate ? await cfg.decorate(items, query, 'list') : items);
  });

  if (cfg.reorderable) {
    router.post('/reorder', validate({ body: reorderBody }), async (req, res) => {
      const { ids } = req.body;
      if ((await model.countDocuments({ _id: trusted({ $in: ids }) })) !== ids.length) throw Errors.notFound(cfg.name);
      await model.bulkWrite(ids.map((id, i) => ({ updateOne: { filter: { _id: id }, update: { $set: { sortOrder: i } } } })));
      const docs = await model.find({}).sort({ sortOrder: 1, createdAt: 1 }).lean();
      sendOk(res, serialize(docs));
    });
  }

  router.get('/:id', validate({ params: idParams, query: cfg.detailQuery ?? todayQuery }), async (_req, res) => {
    const { id } = res.locals.params;
    sendOk(res, await present(await load(id), res.locals.query ?? {}, true));
  });

  router.post('/', validate({ body: cfg.createSchema }), async (req, res) => {
    let data = req.body;
    if (cfg.beforeCreate) data = await cfg.beforeCreate(data);

    if (cfg.reorderable && data.sortOrder === undefined) {
      const last = await model.findOne().sort({ sortOrder: -1 }).select('sortOrder').lean();
      data = { ...data, sortOrder: (last?.sortOrder ?? -1) + 1 };
    }

    const doc = cfg.upsertFilter
      ? await model
          .findOneAndUpdate(cfg.upsertFilter(data), { $set: data }, { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true })
          .lean()
      : (await model.create(data)).toObject();

    await cfg.afterSave?.(serialize(doc), null);
    sendOk(res, await present(doc, {}), 201);
  });

  router.patch('/:id', validate({ params: idParams, body: cfg.updateSchema }), async (req, res) => {
    const { id } = res.locals.params;
    const before = await load(id);
    const patch = cfg.beforeUpdate ? await cfg.beforeUpdate(id, req.body, serialize(before)) : req.body;
    const doc = await model.findByIdAndUpdate(id, { $set: patch }, { new: true, runValidators: true }).lean();
    if (!doc) throw Errors.notFound(cfg.name);
    await cfg.afterSave?.(serialize(doc), serialize(before));
    sendOk(res, await present(doc, {}));
  });

  router.delete('/:id', validate({ params: idParams }), async (_req, res) => {
    const { id } = res.locals.params;
    await load(id);
    await cfg.onDelete?.(id);
    await model.deleteOne({ _id: id });
    sendOk(res, { deleted: true });
  });

  return router;
}
