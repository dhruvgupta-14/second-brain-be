// The single settings document (holds the password hash). Kept separate so tests can fake it.
import { AppSettings } from '../models/access.js';

const SINGLETON_ID = 'singleton';

export const settingsRepository = {
  get: () => AppSettings.findById(SINGLETON_ID).lean(),

  create: (passwordHash) => AppSettings.create({ _id: SINGLETON_ID, passwordHash }),

  updatePasswordHash: (passwordHash) => AppSettings.updateOne({ _id: SINGLETON_ID }, { $set: { passwordHash } }),
};
