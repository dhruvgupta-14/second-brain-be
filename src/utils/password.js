import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';

// bcryptjs is pure JavaScript and produces standard bcrypt hashes.
// Cost 12 ≈ a few hundred ms per check: negligible for one person, costly for a guesser.
// Tests use the minimum cost so the suite stays fast.
const COST = env.isTest ? 4 : 12;

/** bcrypt only reads the first 72 bytes, so longer passwords are refused instead of silently truncated. */
export const MAX_PASSWORD_BYTES = 72;

export const hashPassword = (password) => bcrypt.hash(password, COST);

export async function verifyPassword(passwordHash, password) {
  if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) return false;
  try {
    return await bcrypt.compare(password, passwordHash);
  } catch {
    // A malformed hash must behave like a wrong password, not a 500.
    return false;
  }
}
