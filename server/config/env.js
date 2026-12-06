import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '../..');

const rawKey = (process.env.OPENAI_API_KEY || '').trim();
const isPlaceholderKey =
  !rawKey || rawKey.startsWith('your_') || rawKey.includes('your_openai_api_key');

const rawSessionSecret = (process.env.SESSION_SECRET || '').trim();
const isPlaceholderSecret =
  !rawSessionSecret || rawSessionSecret.startsWith('replace_with_');

export const env = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  trustProxy: process.env.TRUST_PROXY === 'true',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  openaiApiKey: isPlaceholderKey ? '' : rawKey,
  openaiModel: (process.env.OPENAI_MODEL || 'gpt-6-luna').trim(),
  openaiBaseUrl: (process.env.OPENAI_BASE_URL || '').trim() || undefined,
  adminUsername: (process.env.ADMIN_USERNAME || 'admin').trim(),
  adminPasswordHash: (process.env.ADMIN_PASSWORD_HASH || '').trim(),
  sessionSecret: isPlaceholderSecret
    ? crypto.randomBytes(32).toString('hex')
    : rawSessionSecret,
  sqlitePath: path.resolve(
    ROOT_DIR,
    process.env.SQLITE_PATH || './server/data/nylarion.db'
  ),
  mongodbUri: (process.env.MONGODB_URI || '').trim(),
  uploadsDir: path.resolve(
    ROOT_DIR,
    process.env.UPLOADS_DIR || './server/uploads'
  ),
  distDir: path.join(ROOT_DIR, 'dist'),
};

