import { Types } from 'mongoose';

/** Lean Mongo document → JSON-friendly object: `_id` becomes `id`, ObjectIds become strings. */
export function serialize(value) {
  if (Array.isArray(value)) return value.map((v) => serialize(v));
  if (value instanceof Date) return value;
  if (value instanceof Types.ObjectId || value?._bsontype === 'ObjectId') return String(value);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (k === '__v') continue;
      out[k === '_id' ? 'id' : k] = serialize(v);
    }
    return out;
  }
  return value;
}
