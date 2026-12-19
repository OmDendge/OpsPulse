import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

// Load server/.env first, then the repository-root .env (existing variables are never overridden).
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

const DEV_SECRET = 'dev-only-insecure-secret-change-me-please-32chars';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/opspulse'),
  JWT_SECRET: z.string().default(DEV_SECRET),
  JWT_EXPIRES_IN: z.string().default('8h'),
  CLIENT_ORIGINS: z.string().default('http://localhost:5173'),
  SEED_PASSWORD: z.string().optional()
});

// An empty value (e.g. `JWT_SECRET=`) must behave like an unset variable so defaults apply.
const cleaned = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== undefined && v !== ''));
const parsed = schema.safeParse(cleaned);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

// Refuse to boot in production with development defaults.
if (env.NODE_ENV === 'production' && (env.JWT_SECRET === DEV_SECRET || env.JWT_SECRET.length < 32)) {
  console.error('JWT_SECRET must be set to a unique value of at least 32 characters in production.');
  process.exit(1);
}

// Browsers send `Origin` without a trailing slash, so `https://app.example.com/` in the env var would never match.
export const allowedOrigins = env.CLIENT_ORIGINS.split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean);
