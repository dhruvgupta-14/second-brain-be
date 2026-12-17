import { model, Schema } from 'mongoose';

// One encrypted snapshot for the single owner. Deliberately outside the generic
// data registry, so ordinary search, export and reset never touch it.
const vaultSchema = new Schema({
  _id: { type: String, required: true },
  version: { type: Number, required: true, enum: [1] },
  revision: { type: Number, required: true, min: 1 },
  salt: { type: String, required: true, maxlength: 24 },
  iv: { type: String, required: true, maxlength: 16 },
  ciphertext: { type: String, required: true, maxlength: 900000 },
  writeHash: { type: String, required: true, select: false },
}, { versionKey: false, strict: 'throw' });

export const Vault = model('Vault', vaultSchema);
