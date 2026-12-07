// Library: links, notes, images and documents.
// Inputs arrive already validated by the Zod schemas in routes/items.routes.js.
import { inArray, trusted } from '../lib/filters.js';
import { Goal } from '../models/action.js';
import { ITEM_CATEGORIES } from '../models/enums.js';
import { Item } from '../models/item.js';
import { detectCategory, fallbackTitle, parseUrl, urlKeyFor } from '../services/library/detect.js';
import { fetchMetadata } from '../services/library/metadata.js';
import { deleteFile, detectFileKind, imageThumbnailUrl, uploadFile } from '../services/library/storage.js';
import { purgeTrash } from '../services/library/trash.js';
import { Errors } from '../utils/errors.js';
import { sendOk } from '../utils/response.js';
import { serialize } from '../utils/serialize.js';
import { escapeRegex, titleFromText } from '../utils/text.js';

/** Document → API shape (`id` instead of `_id`, no internal fields). */
function present(doc) {
  const { urlKey: _urlKey, ...item } = serialize(doc?.toObject ? doc.toObject() : doc);
  return item;
}

async function findItem(id) {
  const item = await Item.findById(id);
  if (!item) throw Errors.notFound('Item');
  return item;
}

/** Linking an item to a goal also files it under the goal's life area, unless one was given. */
async function inheritArea(data) {
  if (data.goalId && data.lifeAreaId === undefined) {
    const goal = await Goal.findById(data.goalId).select('lifeAreaId').lean();
    if (goal?.lifeAreaId) return { ...data, lifeAreaId: String(goal.lifeAreaId) };
  }
  return data;
}

/**
 * GET /items: newest first, pinned on top, paginated.
 * With `q`: ranked full-word search; if nothing matches, a "contains" search so partial
 * words like "reac" still find "react".
 */
export async function listItems(_req, res) {
  const q = res.locals.query;
  const filter = { deletedAt: q.trash ? trusted({ $ne: null }) : null };
  if (q.category?.length) filter.category = inArray(q.category);
  if (q.tag?.length) filter.tags = trusted({ $all: q.tag });
  if (q.status) filter.status = q.status;
  if (q.pinned) filter.pinned = true;
  if (q.lifeAreaId) filter.lifeAreaId = q.lifeAreaId;
  if (q.goalId) filter.goalId = q.goalId;

  let sort = q.trash ? { deletedAt: -1 } : { pinned: -1, createdAt: -1 };

  if (q.q) {
    const textFilter = { ...filter, $text: trusted({ $search: q.q }) };
    if (await Item.exists(textFilter)) {
      Object.assign(filter, textFilter);
      sort = { score: { $meta: 'textScore' }, createdAt: -1 };
    } else {
      const rx = new RegExp(escapeRegex(q.q), 'i');
      filter.$or = ['title', 'tags', 'description', 'content', 'author', 'url'].map((field) => ({ [field]: rx }));
    }
  }

  const [docs, total] = await Promise.all([
    Item.find(filter).sort(sort).skip((q.page - 1) * q.limit).limit(q.limit).lean(),
    Item.countDocuments(filter),
  ]);

  sendOk(res, { items: docs.map(present), page: q.page, limit: q.limit, total, hasMore: q.page * q.limit < total });
}

/** GET /items/stats: counts for the Library sidebar. */
export async function itemStats(_req, res) {
  const [byCategory, inbox, pinned, trash] = await Promise.all([
    Item.aggregate([{ $match: { deletedAt: null } }, { $group: { _id: '$category', count: { $sum: 1 } } }]),
    Item.countDocuments({ deletedAt: null, status: 'inbox' }),
    Item.countDocuments({ deletedAt: null, pinned: true }),
    Item.countDocuments({ deletedAt: trusted({ $ne: null }) }),
  ]);
  const categories = Object.fromEntries(ITEM_CATEGORIES.map((c) => [c, 0]));
  for (const { _id, count } of byCategory) categories[_id] = count;
  const total = Object.values(categories).reduce((sum, n) => sum + n, 0);
  sendOk(res, { total, inbox, pinned, trash, categories });
}

/** GET /items/tags: every tag on a live item, most used first. */
export async function listTags(_req, res) {
  const tags = await Item.aggregate([
    { $match: { deletedAt: null } },
    { $unwind: '$tags' },
    { $group: { _id: '$tags', count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $project: { _id: 0, name: '$_id', count: 1 } },
  ]);
  sendOk(res, tags);
}

export async function getItem(_req, res) {
  sendOk(res, present(await findItem(res.locals.params.id)));
}

/**
 * POST /items
 *   Link: { url, ...}  the category is detected from the URL and title/thumbnail are fetched.
 *   Note: { content, ...}
 * Saving a URL that's already saved returns the existing item (tags merged, back in the inbox,
 * restored from trash) with status 200 and `duplicate: true`.
 */
export async function createItem(req, res) {
  const body = await inheritArea(req.body);
  const links = { lifeAreaId: body.lifeAreaId ?? null, goalId: body.goalId ?? null };
  const tags = body.tags ?? [];

  if (body.url) {
    const url = parseUrl(body.url);
    if (!url) throw Errors.validation({ url: ['Use a full link starting with http:// or https://.'] });

    const category = detectCategory(url);
    const urlKey = urlKeyFor(url, category);

    const existing = await Item.findOne({ urlKey });
    if (existing) {
      existing.tags = [...new Set([...existing.tags, ...tags])];
      existing.deletedAt = null;
      existing.status = 'inbox';
      if (body.goalId !== undefined) existing.goalId = links.goalId;
      if (body.lifeAreaId !== undefined) existing.lifeAreaId = links.lifeAreaId;
      await existing.save();
      return sendOk(res, { ...present(existing), duplicate: true });
    }

    const meta = await fetchMetadata(url, category);
    const item = await Item.create({
      category,
      url: url.href,
      urlKey,
      title: body.title || meta.title || fallbackTitle(url, category),
      description: body.description || meta.description || null,
      thumbnail: meta.thumbnail ?? null,
      author: meta.author ?? null,
      siteName: meta.siteName ?? null,
      tags,
      ...links,
    });
    return sendOk(res, present(item), 201);
  }

  const content = body.content.trim();
  const item = await Item.create({ category: 'note', title: body.title || titleFromText(content), content, tags, ...links });
  sendOk(res, present(item), 201);
}

/** POST /items/upload (multipart: file + optional title, description, tags, lifeAreaId, goalId). */
export async function uploadItem(req, res) {
  if (!req.file) throw Errors.validation({ file: ['Attach a file in the "file" field.'] });
  const kind = detectFileKind(req.file);
  const body = await inheritArea(req.body);

  const stored = await uploadFile(req.file, kind);
  try {
    const item = await Item.create({
      category: kind,
      title: body.title || req.file.originalname.slice(0, 300) || 'Untitled file',
      description: body.description || null,
      url: stored.secure_url,
      thumbnail: kind === 'image' ? imageThumbnailUrl(stored.public_id) : null,
      tags: body.tags ?? [],
      lifeAreaId: body.lifeAreaId ?? null,
      goalId: body.goalId ?? null,
      file: {
        publicId: stored.public_id,
        resourceType: stored.resource_type,
        format: stored.format || req.file.originalname.split('.').pop()?.toLowerCase(),
        bytes: stored.bytes,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
      },
    });
    sendOk(res, present(item), 201);
  } catch (err) {
    // Don't leave an orphan file in Cloudinary if the database write failed.
    await deleteFile({ publicId: stored.public_id, resourceType: stored.resource_type }).catch(() => {});
    throw err;
  }
}

/** PATCH /items/:id: title, content (notes only), description, tags, pinned, status, lifeAreaId, goalId. */
export async function updateItem(req, res) {
  const item = await findItem(res.locals.params.id);
  if (item.deletedAt) throw Errors.conflict('IN_TRASH', 'Restore this item from the trash before editing it.');
  if (req.body.content !== undefined && item.category !== 'note') {
    throw Errors.validation({ content: ['Only notes have editable content.'] });
  }
  const patch = await inheritArea(req.body);
  item.set(patch);
  await item.save();
  sendOk(res, present(item));
}

/** DELETE /items/:id moves the item to the trash; ?permanent=true deletes it and its file now. */
export async function deleteItem(_req, res) {
  const item = await findItem(res.locals.params.id);

  if (res.locals.query.permanent) {
    await deleteFile(item.file);
    await item.deleteOne();
    return sendOk(res, { deleted: true });
  }

  if (!item.deletedAt) {
    item.deletedAt = new Date();
    item.pinned = false;
    await item.save();
  }
  sendOk(res, present(item));
}

/** POST /items/:id/restore */
export async function restoreItem(_req, res) {
  const item = await findItem(res.locals.params.id);
  item.deletedAt = null;
  await item.save();
  sendOk(res, present(item));
}

/** DELETE /items/trash: empties the trash now. */
export async function emptyTrash(_req, res) {
  sendOk(res, { removed: await purgeTrash(new Date()) });
}
