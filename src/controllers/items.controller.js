// Library: links, notes, images and documents.
// Inputs arrive already validated by the Zod schemas in routes/items.routes.js.
import { inArray, trusted } from '../lib/filters.js';
import { Collection } from '../resources/collections.js';
import { Goal } from '../models/action.js';
import { ITEM_CATEGORIES } from '../models/enums.js';
import { Item } from '../models/item.js';
import { detectCategory, fallbackTitle, parseUrl, urlKeyFor } from '../services/library/detect.js';
import { fetchMetadata } from '../services/library/metadata.js';
import { cleanPreview, previewFields } from '../services/library/instagram.js';
import { deleteFile, detectFileKind, imageThumbnailUrl, uploadFile } from '../services/library/storage.js';
import { purgeTrash } from '../services/library/trash.js';
import { Errors } from '../utils/errors.js';
import { sendOk } from '../utils/response.js';
import { serialize } from '../utils/serialize.js';
import { escapeRegex, titleFromText } from '../utils/text.js';

/** Document → API shape (`id` instead of `_id`, no internal fields). */
function present(doc) {
  const { urlKey: _urlKey, ...item } = serialize(doc?.toObject ? doc.toObject() : doc);
  return cleanPreview(item);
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
  if (q.broken) filter.linkStatus = 'unavailable';
  if (q.collection) filter.collectionIds = q.collection;
  if (q.status) filter.status = q.status;
  if (q.watch === 'queue') filter.queuePosition = trusted({ $ne: null });
  if (q.watch === 'watched') filter.watchedAt = trusted({ $ne: null });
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

  if (q.watch === 'queue') sort = { queuePosition: 1, _id: 1 };
  if (q.watch === 'watched') sort = { watchedAt: -1, _id: 1 };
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

async function refreshInstagram(item) {
  if (item.file?.publicId) return false;
  item.$where = { updatedAt: item.updatedAt };
  const url = parseUrl(item.url);
  const meta = url ? await fetchMetadata(url, 'instagram') : {};
  item.set({ ...previewFields(item, meta), instagramCheckedAt: new Date() });
  return Boolean(meta.thumbnail);
}

async function findInstagram(id) {
  const item = await findItem(id);
  if (item.category !== 'instagram') throw Errors.validation({ id: ['Choose an Instagram link.'] });
  if (item.deletedAt) throw Errors.conflict('IN_TRASH', 'Restore this item before editing it.');
  return item;
}

// A slow preview fetch or upload must not replace a newer edit or cover.
async function saveWithPreview(item) {
  try {
    await item.save();
  } catch (err) {
    if (err.name === 'DocumentNotFoundError') throw Errors.conflict('ITEM_CHANGED', 'This item changed. Reopen it and retry.');
    throw err;
  }
}

export async function refreshPreview(_req, res) {
  const item = await findInstagram(res.locals.params.id);
  const found = await refreshInstagram(item);
  if (item.isModified()) await saveWithPreview(item);
  sendOk(res, { item: present(item), found });
}

// A user-selected cover uses the same file lifecycle as an uploaded image.
export async function uploadCover(req, res) {
  if (!req.file || detectFileKind(req.file) !== 'image') throw Errors.validation({ file: ['Choose an image.'] });
  const item = await findInstagram(res.locals.params.id);
  const previous = item.file;
  const stored = await uploadFile(req.file, 'image');
  try {
    item.$where = { updatedAt: item.updatedAt, deletedAt: null };
    item.file = { publicId: stored.public_id, resourceType: stored.resource_type, format: stored.format, bytes: stored.bytes };
    item.thumbnail = imageThumbnailUrl(stored.public_id);
    item.set(previewFields(item));
    await saveWithPreview(item);
  } catch (err) {
    await deleteFile({ publicId: stored.public_id, resourceType: stored.resource_type }).catch(() => {});
    throw err;
  }
  if (previous) await deleteFile(previous).catch(() => console.warn('Previous cover cleanup failed.'));
  sendOk(res, present(item));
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
      if (existing.category === 'instagram') {
        await refreshInstagram(existing);
        await saveWithPreview(existing);
      } else await existing.save();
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
      instagramCheckedAt: category === 'instagram' ? new Date() : undefined,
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
  const ids = req.body.collectionIds;
  if (ids?.length && await Collection.countDocuments({ _id: inArray(ids) }) !== ids.length)
    throw Errors.notFound('Collection');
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
