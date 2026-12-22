// Library: every saved thing (link, note, image, document) is one Item.
// `category` decides how the frontend renders it.
import { model, Schema } from 'mongoose';
import { baseOptions, ref } from './common.js';
import { ITEM_CATEGORIES, ITEM_STATUSES } from './enums.js';

/** Present only for uploaded files (images / documents stored in Cloudinary). */
const fileSchema = new Schema(
  {
    publicId: { type: String, required: true },
    resourceType: { type: String, required: true }, // "image" or "raw" (Cloudinary)
    format: String,
    bytes: Number,
    originalName: String,
    mimeType: String,
  },
  { _id: false },
);

const itemSchema = new Schema(
  {
    category: { type: String, enum: ITEM_CATEGORIES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 300 },

    /** Links: the original URL. Uploads: the Cloudinary URL. */
    url: { type: String, default: null },
    /** Canonical form of `url`, used to detect duplicates. Never sent to clients. */
    urlKey: { type: String, default: null, select: false },

    takeaway: { type:String, maxlength:5000 },
    content: { type: String, default: null, maxlength: 100_000 }, // note body
    description: { type: String, default: null, maxlength: 2000 }, // fetched preview text
    thumbnail: { type: String, default: null },
    linkStatus: String,
    checkedAt: Date,
    instagramCheckedAt: Date,
    author: { type: String, default: null },
    siteName: { type: String, default: null },

    file: { type: fileSchema, default: undefined },

    collectionIds: [{ type: Schema.Types.ObjectId, ref: 'Collection', index: true }],
    tags: { type: [String], default: [] },
    queuePosition: Number,
    watchedAt: Date,
    pinned: { type: Boolean, default: false },
    status: { type: String, enum: ITEM_STATUSES, default: 'inbox' },

    /** What this item is for: a life area and/or a goal (e.g. a tutorial for "Learn React"). */
    lifeAreaId: ref('LifeArea'),
    goalId: ref('Goal'),

    /** null = live; a date = in trash (purged after 30 days). */
    deletedAt: { type: Date, default: null },
  },
  baseOptions,
);

itemSchema.index({ deletedAt: 1, pinned: -1, createdAt: -1 });
itemSchema.index({ category: 1, deletedAt: 1 });
itemSchema.index({ tags: 1 });
itemSchema.index({ urlKey: 1 });
itemSchema.index(
  { title: 'text', tags: 'text', author: 'text', siteName: 'text', description: 'text', content: 'text' },
  {
    name: 'item_text_search',
    weights: { title: 10, tags: 6, author: 3, siteName: 2, description: 2, content: 1 },
  },
);

export const Item = model('Item', itemSchema);
