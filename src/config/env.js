// Reads .env, validates every setting, and exposes them in one place.
// The server refuses to start on bad config, and only names and rules are printed, never values.
import 'dotenv/config';
import { z } from 'zod';

const required = (what = 'is required') => z.string().min(1, what);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGODB_URL: required(),
  SESSION_SECRET: z.string().min(32, 'must be at least 32 characters'),
  // Origin(s) the browser app is served from. Comma-separate to allow several.
  FRONTEND_URL: required('is required (comma-separate to allow several origins)'),
  // Read once by `npm run db:seed` to create the password hash.
  INITIAL_PASSWORD: z.string().optional(),
  // Number of proxies in front of the server (Render = 1, Vercel rewrite + Render = 2).
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  CLOUDINARY_API_CLOUD_NAME: required(),
  CLOUDINARY_API_KEY: required(),
  CLOUDINARY_API_SECRET: required(),
  CLOUDINARY_FOLDER: z.string().default('second-brain'),
});

// Blank lines in .env (e.g. `PORT=`) count as "not set".
const input = Object.fromEntries(
  Object.entries(process.env).map(([key, value]) => [key, value?.trim() === '' ? undefined : value]),
);
const parsed = schema.safeParse(input);

if (!parsed.success) {
  const problems = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  console.error(`Invalid environment configuration:\n${problems}\nSee server/.env.example.`);
  process.exit(1);
}

const raw = parsed.data;

function toOrigins(list) {
  return list
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      try {
        return new URL(s).origin;
      } catch {
        console.error(`Invalid environment configuration:\n  - FRONTEND_URL: "${s}" is not a valid URL`);
        process.exit(1);
      }
    });
}

const isProduction = raw.NODE_ENV === 'production';

export const env = {
  nodeEnv: raw.NODE_ENV,
  isProduction,
  isTest: raw.NODE_ENV === 'test',
  port: raw.PORT,
  mongoUrl: raw.MONGODB_URL,
  sessionSecret: raw.SESSION_SECRET,
  initialPassword: raw.INITIAL_PASSWORD,
  trustProxy: raw.TRUST_PROXY,
  allowedOrigins: toOrigins(raw.FRONTEND_URL),
  cookieSecure: raw.COOKIE_SECURE ? raw.COOKIE_SECURE === 'true' : isProduction,
  cloudinary: {
    cloudName: raw.CLOUDINARY_API_CLOUD_NAME,
    apiKey: raw.CLOUDINARY_API_KEY,
    apiSecret: raw.CLOUDINARY_API_SECRET,
    folder: raw.CLOUDINARY_FOLDER,
  },
};
