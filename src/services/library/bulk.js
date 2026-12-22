import { z } from 'zod';
import { inArray } from '../../lib/filters.js';
import { Item } from '../../models/item.js';
import { Collection } from '../../resources/collections.js';
import { Errors } from '../../utils/errors.js';
import { objectId, tagsField } from '../../validators/common.js';

const ids = z.array(objectId).min(1).max(100).refine((v) => new Set(v).size === v.length);
export const bulkBody = z.discriminatedUnion('action', [
  z.object({ ids, action:z.literal('trash') }),
  z.object({ ids, action:z.literal('tag'), tags:tagsField.refine((v) => v.length > 0) }),
  z.object({ ids, action:z.enum(['add','move']), collection:objectId }),
]);

export async function bulkAction({ ids, action, tags, collection }) {
  const filter = { _id:inArray(ids), deletedAt:null };
  if (collection && !await Collection.exists({ _id:collection })) throw Errors.notFound('Collection');
  const rows = await Item.find(filter).select('tags').lean();
  if (rows.length !== ids.length) throw Errors.conflict('ITEM_CHANGED', 'Refresh your selection and try again.');
  if (action === 'tag' && rows.some((r) => new Set([...r.tags, ...tags]).size > 30))
    throw Errors.validation({ tags:['One of these items would exceed 30 tags.'] });
  const update = {
    trash:{ $set:{ deletedAt:new Date() } }, tag:{ $addToSet:{ tags:{ $each:tags } } },
    add:{ $addToSet:{ collectionIds:collection } }, move:{ $set:{ collectionIds:[collection] } },
  };
  const result = await Item.updateMany(filter, update[action]);
  return { count:result.modifiedCount };
}
