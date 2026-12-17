import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { validate } from '../middleware/validate.js';
import { Vault } from '../models/vault.js';
import { sha256Hex } from '../utils/crypto.js';
import { AppError, Errors } from '../utils/errors.js';
import { sendOk } from '../utils/response.js';

const hex = z.string().regex(/^[a-f0-9]{64}$/);
const base64 = (min, max) => z.string().min(min).max(max).refine((s) =>
  Buffer.from(s, 'base64').toString('base64') === s, 'Invalid vault encoding.');
const box = z.strictObject({
  version: z.literal(1),
  revision: z.number().int().positive(),
  salt: base64(24, 24).refine((s) => s.endsWith('==')),
  iv: base64(16, 16).refine((s) => !s.includes('=')),
  ciphertext: base64(5484, 900000).refine((s) => Buffer.byteLength(s, 'base64') % 4096 === 16),
});
const write = z.strictObject({ box, nextHash: hex, proof: hex.nullable() });
const conflict = () => Errors.conflict('VAULT_CONFLICT', 'The vault changed. Lock and unlock it again before editing.');

export function vaultRouter(limiters) {
  const router = Router();
  router.use(limiters.vault, (req, res, next) => {
    res.set('Cache-Control', 'private, no-store, max-age=0');
    res.set('CDN-Cache-Control', 'no-store');
    if (!req.is('application/json') || req.originalUrl.includes('?') || !req.get('origin'))
      throw Errors.forbidden('Vault requests require an allowed origin and JSON.');
    if (env.isProduction) {
      const db = Vault.db.getClient().options;
      if (!env.cookieSecure || !req.secure || !req.get('origin').startsWith('https://') ||
          !db.tls || db.tlsInsecure || db.rejectUnauthorized === false || db.checkServerIdentity ||
          process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
        throw new AppError(503, 'VAULT_TRANSPORT', 'Check HTTPS, secure cookies and verified MongoDB TLS.');
      }
    }
    next();
  });

  // POST also requires the same-origin session's CSRF token for reads.
  router.post('/read', validate({ body: z.strictObject({}) }), async (_req, res) => {
    const data = await Vault.findById('owner').select('version revision salt iv ciphertext -_id').lean();
    sendOk(res, data);
  });

  router.put('/', validate({ body: write }), async (req, res) => {
    const { box: snapshot, proof, nextHash } = req.body;
    const record = { ...snapshot, writeHash: nextHash };
    if (snapshot.revision === 1 && proof === null) {
      try {
        await Vault.create({ _id: 'owner', ...record });
      } catch (error) {
        if (error.code === 11000) throw conflict();
        throw error;
      }
    } else {
      if (!proof || snapshot.revision === 1) throw conflict();
      // The current write secret is inside the encrypted snapshot. Rotate it
      // atomically on every save, and never send its replacement in clear.
      const writeHash = sha256Hex(proof);
      if (nextHash === writeHash) throw conflict();
      const result = await Vault.updateOne(
        { _id: 'owner', revision: snapshot.revision - 1, writeHash },
        { $set: record },
        { runValidators: true },
      );
      if (result.matchedCount !== 1) throw conflict();
    }
    sendOk(res, { revision: snapshot.revision });
  });
  return router;
}
