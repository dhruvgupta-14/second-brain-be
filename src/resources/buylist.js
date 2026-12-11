import { z } from 'zod';
import { combine, inList, textFilter } from '../lib/filters.js';
import { Goal } from '../models/action.js';
import { LifeArea } from '../models/area.js';
import { BuyItem } from '../models/buy.js';
import { BUY_KINDS, BUY_STATUSES, PRIORITIES } from '../models/enums.js';
import { lookupNames } from '../services/labels.service.js';
import { longText, nameField, objectId, optionalDay, optionalId, partialNonEmpty, searchText } from '../validators/common.js';

const price = z.number().finite().min(0, 'A price can’t be negative.').max(1e12, 'That price is too large.').nullish();

/** A product page or booking link. Blank means none; anything else must be http(s). */
const link = z
  .string()
  .trim()
  .max(2048, 'That link is too long.')
  .refine((v) => v === '' || /^https?:\/\/\S+$/i.test(v), 'Use a link starting with http:// or https://.')
  .transform((v) => v || null)
  .nullish();

const fields = {
  title: nameField('thing'),
  kind: z.enum(BUY_KINDS).optional(),
  approxPrice: price,
  actualPrice: price,
  why: longText.optional(),
  url: link,
  priority: z.enum(PRIORITIES).optional(),
  status: z.enum(BUY_STATUSES).optional(),
  targetDate: optionalDay,
  goalId: optionalId,
  lifeAreaId: optionalId,
};

/** Buying timestamps the item; moving it back to "want" or "dropped" clears that. */
export function normalizeBuy(patch, existing) {
  const out = { ...patch };
  const wasBought = existing?.status === 'BOUGHT';
  if (out.status === 'BOUGHT' && !wasBought) out.boughtAt = new Date();
  else if (out.status && out.status !== 'BOUGHT' && wasBought) out.boughtAt = null;
  return out;
}

export const buyResource = {
  name: 'Buylist item',
  model: BuyItem,
  createSchema: z.object(fields),
  updateSchema: partialNonEmpty(fields),
  listQuery: z.object({
    status: z.string().max(100).optional(),
    kind: z.string().max(100).optional(),
    goalId: objectId.optional(),
    lifeAreaId: objectId.optional(),
    q: searchText,
    limit: z.coerce.number().int().min(1).max(2000).optional(),
  }),
  sort: (q) => (q.status === 'BOUGHT' ? { boughtAt: -1, updatedAt: -1 } : { createdAt: -1 }),
  buildFilter: (q) =>
    combine(
      q.status ? { status: inList(q.status) } : {},
      q.kind ? { kind: inList(q.kind) } : {},
      q.goalId ? { goalId: q.goalId } : {},
      q.lifeAreaId ? { lifeAreaId: q.lifeAreaId } : {},
      q.q ? textFilter(q.q, ['title', 'why']) : {},
    ),
  beforeCreate: (data) => normalizeBuy(data, null),
  beforeUpdate: (_id, patch, existing) => normalizeBuy(patch, existing),
  decorate: (docs) => labelBuyItems(docs),
};

/** Adds goalTitle / areaName so a card can say what the purchase is for. */
async function labelBuyItems(items) {
  if (items.length === 0) return [];
  const [goals, areas] = await Promise.all([
    lookupNames(Goal, items.map((t) => t.goalId), 'title'),
    lookupNames(LifeArea, items.map((t) => t.lifeAreaId), 'name'),
  ]);
  return items.map((t) => ({
    ...t,
    goalTitle: t.goalId ? (goals.get(t.goalId) ?? null) : null,
    areaName: t.lifeAreaId ? (areas.get(t.lifeAreaId) ?? null) : null,
  }));
}
