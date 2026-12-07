/**
 * First-time setup: `npm run db:seed`. Safe to run repeatedly.
 *  • Creates the password hash from INITIAL_PASSWORD (only if none exists yet).
 *  • Creates the twelve default life areas (only if there are none yet).
 *  • Creates every collection's indexes (unique constraints, TTL, text search).
 * No personal data is ever inserted.
 */
import mongoose from 'mongoose';
import { connectDb, disconnectDb } from '../src/config/db.js';
import { DEFAULT_AREAS } from '../src/config/defaultAreas.js';
import { env } from '../src/config/env.js';
import { AppSettings, LifeArea } from '../src/models/index.js';
import { hashPassword } from '../src/utils/password.js';
import { newPasswordSchema } from '../src/validators/auth.js';

async function seedPassword() {
  if (await AppSettings.exists({ _id: 'singleton' })) {
    console.log('• Password already set, leaving it unchanged. (Change it from Settings in the app.)');
    return;
  }

  const initial = env.initialPassword;
  if (!initial) {
    console.error('✗ No password is set yet. Put one in INITIAL_PASSWORD (server/.env) and run `npm run db:seed` again.');
    process.exitCode = 1;
    return;
  }

  const check = newPasswordSchema.safeParse(initial);
  if (!check.success) {
    console.error(`✗ INITIAL_PASSWORD is not acceptable: ${check.error.issues[0]?.message}`);
    process.exitCode = 1;
    return;
  }

  await AppSettings.create({ _id: 'singleton', passwordHash: await hashPassword(initial) });
  console.log('✓ Password created. You can now delete INITIAL_PASSWORD from server/.env.');
}

async function seedLifeAreas() {
  if ((await LifeArea.countDocuments({})) > 0) {
    console.log('• Life areas already exist, skipping defaults.');
    return;
  }
  await LifeArea.insertMany(DEFAULT_AREAS.map(([name, description], sortOrder) => ({ name, description, sortOrder })));
  console.log(`✓ Created ${DEFAULT_AREAS.length} default life areas.`);
}

try {
  await connectDb();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  console.log(`✓ Indexes ready in database "${mongoose.connection.name}".`);
  await seedPassword();
  await seedLifeAreas();
} catch (e) {
  console.error(`Seed failed: ${e?.name ?? 'unknown error'}. Is MongoDB running, and is MONGODB_URL right?`);
  process.exitCode = 1;
} finally {
  await disconnectDb();
}
