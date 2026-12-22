import { Item } from '../../models/item.js';
import { trusted } from '../../lib/filters.js';
import { Errors } from '../../utils/errors.js';

// Serialize quick consecutive taps on a single server. Move just one row
// between its neighbours, leaving library pins and inbox status alone.
let tail = Promise.resolve();
export function queueAction(id, action) {
  const work = tail.then(() => change(id, action));
  tail = work.catch(() => {});
  return work;
}

async function change(id, action) {
  const filter = { _id:id, deletedAt:null };
  const row = await Item.findOne(filter).select('queuePosition').lean();
  if (!row) throw Errors.notFound('Item');
  const queue = { deletedAt:null, queuePosition:trusted({ $ne:null }) };
  let patch;
  if (action === 'add') {
    if (row.queuePosition != null) return;
    const last = await Item.findOne(queue).sort({ queuePosition:-1 }).select('queuePosition').lean();
    patch = { queuePosition:(last?.queuePosition ?? 0) + 1024, watchedAt:null };
  } else if (action === 'remove' || action === 'watched') {
    patch = { queuePosition:null, watchedAt:action === 'watched' ? new Date() : null };
  } else {
    if (row.queuePosition == null) throw Errors.notFound('Queue entry');
    const up = action === 'up';
    const neighbours = await Item.find({ deletedAt:null, queuePosition:trusted({ [up ? '$lt' : '$gt']:row.queuePosition }) })
      .select('queuePosition').sort({ queuePosition:up ? -1 : 1 }).limit(2).lean();
    if (!neighbours.length) return;
    const [first, second] = neighbours.map((v) => v.queuePosition);
    patch = { queuePosition:second == null ? first + (up ? -1024 : 1024) : (first + second) / 2 };
  }
  await Item.updateOne(filter, { $set:patch });
}
