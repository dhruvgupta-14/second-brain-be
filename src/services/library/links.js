import { Item } from '../../models/item.js';
import { trusted } from '../../lib/filters.js';
import { Errors } from '../../utils/errors.js';
import { parseUrl, urlKeyFor } from './detect.js';

const hosts = new Set(['instagram.com','www.instagram.com','youtube.com','www.youtube.com','youtu.be',
  'x.com','twitter.com','www.reddit.com','reddit.com','github.com','en.wikipedia.org','medium.com']);

// Only send a HEAD request to known providers. Never follow redirects or forward credentials.
export async function checkLink(input, request = fetch) {
  const url = parseUrl(input);
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port || !hosts.has(url.hostname))
    return 'unsupported';
  try {
    const res = await request(url, { method:'HEAD', redirect:'manual', signal:AbortSignal.timeout(5000) });
    if (res.status === 404 || res.status === 410) return 'unavailable';
    return res.ok ? 'responded' : 'unknown';
  } catch {
    return 'unknown';
  }
}

export async function auditLink(id) {
  const item = await Item.findOne({ _id:id, deletedAt:null }).select('url').lean();
  if (!item?.url) throw Errors.notFound('Link');
  const linkStatus = await checkLink(item.url);
  await Item.updateOne({ _id:id, deletedAt:null, url:item.url }, { $set:{ linkStatus, checkedAt:new Date() } });
  return { linkStatus };
}

export async function duplicateGroups() {
  const groups = new Map();
  const rows = Item.find({ deletedAt:null, url:trusted({ $ne:null }) }).select('url category title').lean().cursor();
  for await (const row of rows) {
    const url = parseUrl(row.url);
    if (!url) continue;
    const key = urlKeyFor(url, row.category);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ id:String(row._id), title:row.title });
  }
  return [...groups.values()].filter((rows) => rows.length > 1);
}
