import { Router } from 'express';
import { model, Schema } from 'mongoose';
import webpush from 'web-push';
import { z } from 'zod';
import { env } from '../config/env.js';
import { trusted } from '../lib/filters.js';
import { validate } from '../middleware/validate.js';
import { Session } from '../models/access.js';
import { safeEqual } from '../utils/crypto.js';
import { Errors } from '../utils/errors.js';
import { sendOk } from '../utils/response.js';
import { checkReminders, Reminder } from './reminders.js';

// Infrastructure secrets and device endpoints are excluded from ordinary exports.
const SigningKey = model('PushSigningKey', new Schema({ _id: String, publicKey: String, privateKey: String }));
const Device = model('PushDevice', new Schema({
  endpoint: { type: String, unique: true }, session: Schema.Types.ObjectId,
  keys: { auth: String, p256dh: String }, lastAlert: String,
}));

// Accept browser push providers only. Never use a subscriber-supplied arbitrary callback URL.
export const endpoint = z.string().max(3000).refine((raw) => {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash || url.pathname === '/') return false;
    return ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'].includes(url.hostname)
      || url.hostname.endsWith('.notify.windows.com') || url.hostname.endsWith('.push.apple.com');
  } catch { return false; }
}, 'Unsupported push provider.');
const identity = z.object({ endpoint });
const subscription = identity.extend({ keys: z.object({
  p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}$/),
  auth: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
}) });

async function signingKey() {
  const existing = await SigningKey.findById('v1').lean();
  if (existing) return existing;
  return SigningKey.findOneAndUpdate({ _id: 'v1' }, { $setOnInsert: webpush.generateVAPIDKeys() },
    { upsert: true, new: true }).lean();
}

async function deliver(alert) {
  if (!await Device.exists({})) return false;
  const key = await signingKey();
  const subject = env.allowedOrigins.find((url) => url.startsWith('https://')) || 'https://github.com/dhruvgupta-14/second-brain-be';
  const tag = alert._id + ':' + alert.pendingAt.toISOString();
  let retry = false;
  for (const device of await Device.find({ lastAlert: trusted({ $ne: tag }) }).lean()) {
    const filter = { _id: device._id, session: device.session };
    const valid = await Session.exists({ _id: device.session, expiresAt: trusted({ $gt: new Date() }) });
    if (!valid || !subscription.safeParse(device).success) {
      await Device.deleteOne(filter);
      continue;
    }
    try {
      await webpush.sendNotification({ endpoint: device.endpoint, keys: device.keys }, '{}', {
        TTL: 3600, timeout: 8000, vapidDetails: { subject, publicKey: key.publicKey, privateKey: key.privateKey },
      });
      await Device.updateOne(filter, { $set: { lastAlert: tag } });
    } catch (error) {
      if ([404, 410].includes(error.statusCode)) await Device.deleteOne(filter);
      else retry = true;
    }
  }
  return retry;
}

let running;
async function drain() {
  const now = new Date();
  await checkReminders(now);
  for (let i = 0; i < 30; i++) {
    const alert = await Reminder.findOneAndUpdate({
      pushPending: true, pendingAt: trusted({ $lte: now }),
      $or: [{ leaseUntil: null }, { leaseUntil: trusted({ $lte: now }) }],
    }, { $set: { leaseUntil: new Date(Date.now() + 120000) } }, { new: true }).lean();
    if (!alert) break;
    const retry = await deliver(alert);
    if (!retry) await Reminder.updateOne({ _id: alert._id, pendingAt: alert.pendingAt },
      { $set: { pushPending: false, leaseUntil: null } });
  }
}

export function dispatch() {
  running ??= drain().finally(() => { running = null; });
  return running;
}

// Optional external scheduler for a sleeping host. No browser session is accepted here.
export async function scheduledDispatch(req, res) {
  const secret = process.env.REMINDER_CRON_SECRET;
  if (!secret || secret.length < 32 || !safeEqual(req.get('authorization') || '', 'Bearer ' + secret)) throw Errors.unauthenticated();
  await dispatch();
  sendOk(res, { ok: true });
}

export function pushRouter() {
  const router = Router();
  router.get('/key', async (_req, res) => sendOk(res, { publicKey: (await signingKey()).publicKey }));
  router.post('/status', validate({ body: identity }), async (req, res) =>
    sendOk(res, { enabled: Boolean(await Device.exists({ endpoint: req.body.endpoint, session: req.auth.sessionId })) }));
  router.post('/', validate({ body: subscription }), async (req, res) => {
    await Device.updateOne({ endpoint: req.body.endpoint }, { $set: { ...req.body, session: req.auth.sessionId } }, { upsert: true });
    sendOk(res, { enabled: true });
  });
  router.delete('/', validate({ body: identity }), async (req, res) => {
    await Device.deleteOne({ endpoint: req.body.endpoint, session: req.auth.sessionId });
    sendOk(res, { enabled: false });
  });
  return router;
}
