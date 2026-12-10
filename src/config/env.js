import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const isProd = process.env.NODE_ENV === 'production';
const allowLocalhostInProd = process.env.ALLOW_LOCALHOST_IN_PROD === 'true';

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

function normalizeOriginList(raw) {
  return String(raw || '')
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function isLocalhostOrigin(url) {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url);
}

const rawFrontendEnv = process.env.FRONTEND_URL || process.env.CLIENT_ORIGIN || '';
const frontendOrigins = normalizeOriginList(rawFrontendEnv);

if (isProd && frontendOrigins.length === 0) {
  throw new Error('Missing required production environment variable: FRONTEND_URL');
}

if (frontendOrigins.includes('*')) {
  throw new Error('Wildcard "*" is not permitted in FRONTEND_URL.');
}

const resolvedOrigins =
  frontendOrigins.length > 0 ? frontendOrigins : ['http://localhost:5173'];

const rawPublicSiteUrl = (
  process.env.PUBLIC_SITE_URL ||
  process.env.PUBLIC_APP_URL ||
  resolvedOrigins[0]
)
  .trim()
  .replace(/\/+$/, '');

if (isProd && !allowLocalhostInProd && isLocalhostOrigin(rawPublicSiteUrl)) {
  throw new Error(
    'PUBLIC_SITE_URL cannot point to localhost or 127.0.0.1 in production.'
  );
}

const devOrigins = isProd
  ? []
  : ['http://localhost:5173', 'http://127.0.0.1:5173'];

const allowedOrigins = Array.from(
  new Set([
    ...resolvedOrigins,
    rawPublicSiteUrl,
    ...devOrigins,
    ...normalizeOriginList(process.env.ALLOWED_ORIGINS),
  ])
);

const cookieSecure =
  process.env.COOKIE_SECURE !== undefined
    ? process.env.COOKIE_SECURE === 'true'
    : isProd;

const explicitSameSite = (process.env.COOKIE_SAME_SITE || '').toLowerCase();
const cookieSameSite = ['lax', 'strict', 'none'].includes(explicitSameSite)
  ? explicitSameSite
  : isProd && cookieSecure
    ? 'none'
    : 'lax';

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  isProd,
  PORT: Number(process.env.PORT || 5000),
  MONGODB_URI: process.env.MONGODB_URI || '',
  FRONTEND_URL: resolvedOrigins[0],
  ALLOWED_ORIGINS: allowedOrigins,
  PUBLIC_SITE_URL: rawPublicSiteUrl,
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
  COOKIE_SECURE: cookieSecure,
  COOKIE_SAME_SITE: cookieSameSite,
  // Optional translation provider identifier: defaults to built-in free 'dictionary'.
  // Reserved for optional future Google Cloud Translation API integration.
  TRANSLATION_PROVIDER: process.env.TRANSLATION_PROVIDER || 'dictionary',
};
