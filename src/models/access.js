import { model, Schema } from 'mongoose';
import { baseOptions } from './common.js';

/** Exactly one document (_id = "singleton"). Holds the bcrypt password hash. */
const appSettingsSchema = new Schema(
  {
    _id: { type: String, default: 'singleton' },
    passwordHash: { type: String, required: true },
  },
  baseOptions,
);
export const AppSettings = model('AppSettings', appSettingsSchema);

/** Server-side sessions. Only a SHA-256 hash of the cookie token is stored. */
const sessionSchema = new Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    lastUsedAt: { type: Date, default: Date.now },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);
// MongoDB removes expired sessions on its own (the TTL monitor runs about once a minute).
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const Session = model('Session', sessionSchema);
