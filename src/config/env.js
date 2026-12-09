import dotenv from 'dotenv';

dotenv.config();

const isProd = process.env.NODE_ENV === 'production';

function requireSecret(name, devFallback) {
  const val = process.env[name];
  if (val && !val.startsWith('replace_with_')) {
    return val;
  }
  if (isProd) {
    throw new Error(`Missing required production environment variable: ${name}`);
  }
  return devFallback;
}

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  isProd,
  PORT: Number(process.env.PORT || 5000),
  MONGODB_URI: process.env.MONGODB_URI || '',
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  PUBLIC_APP_URL: (process.env.PUBLIC_APP_URL || 'http://localhost:5173').replace(/\/+$/, ''),
  ADMIN_USERNAME: process.env.ADMIN_USERNAME || 'admin',
  ADMIN_PASSWORD: requireSecret('ADMIN_PASSWORD', 'ChangeMeDev!2026'),
  JWT_SECRET: requireSecret(
    'JWT_SECRET',
    'dev-only-jwt-secret-please-set-JWT_SECRET-in-production-env'
  ),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '8h',
  FIELD_ENCRYPTION_KEY: requireSecret(
    'FIELD_ENCRYPTION_KEY',
    'dev-only-encryption-key-please-set-FIELD_ENCRYPTION_KEY-in-prod'
  ),
  COOKIE_SECURE:
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === 'true'
      : isProd,
  COOKIE_SAME_SITE: process.env.COOKIE_SAME_SITE === 'none' ? 'none' : 'lax',
  // Optional translation provider identifier: defaults to built-in free 'dictionary'.
  // Reserved for optional future Google Cloud Translation API integration.
  TRANSLATION_PROVIDER: process.env.TRANSLATION_PROVIDER || 'dictionary',
};
