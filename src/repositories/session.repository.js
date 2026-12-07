// Database access for sessions. Kept separate so tests can swap it for an in-memory fake.
import { trusted } from '../lib/filters.js';
import { Session } from '../models/access.js';

const toRecord = (d) => ({
  id: String(d._id),
  tokenHash: d.tokenHash,
  expiresAt: d.expiresAt,
  createdAt: d.createdAt,
  lastUsedAt: d.lastUsedAt,
});

export const sessionRepository = {
  create: async (data) => toRecord((await Session.create(data)).toObject()),

  findByTokenHash: async (tokenHash) => {
    const doc = await Session.findOne({ tokenHash }).lean();
    return doc ? toRecord(doc) : null;
  },

  touch: (id, data) => Session.updateOne({ _id: id }, { $set: data }),

  deleteById: (id) => Session.deleteMany({ _id: id }),

  deleteByTokenHash: (tokenHash) => Session.deleteMany({ tokenHash }),

  deleteAllExcept: (id) => Session.deleteMany({ _id: trusted({ $ne: id }) }),

  // MongoDB's TTL index also does this in the background; doing it on login keeps it tidy.
  deleteExpired: () => Session.deleteMany({ expiresAt: trusted({ $lt: new Date() }) }),
};
