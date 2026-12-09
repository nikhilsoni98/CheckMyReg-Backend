const REDACT_KEYS = new Set([
  'password',
  'currentPassword',
  'newPassword',
  'passwordHash',
  'pin',
  'pinCode',
  'pinHash',
  'foreignPassportNumber',
  'residenceAddress',
  'notificationNumber',
  'token',
  'JWT_SECRET',
  'FIELD_ENCRYPTION_KEY',
]);

function sanitizeMeta(meta) {
  if (!meta || typeof meta !== 'object') return meta;
  if (Array.isArray(meta)) return meta.map(sanitizeMeta);
  const clean = {};
  for (const [k, v] of Object.entries(meta)) {
    if (REDACT_KEYS.has(k)) {
      clean[k] = '[REDACTED]';
    } else if (v && typeof v === 'object') {
      clean[k] = sanitizeMeta(v);
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

export const logger = {
  info(message, meta) {
    if (process.env.NODE_ENV === 'test') return;
    if (meta) {
      console.log(`[INFO] ${new Date().toISOString()} ${message}`, sanitizeMeta(meta));
    } else {
      console.log(`[INFO] ${new Date().toISOString()} ${message}`);
    }
  },
  warn(message, meta) {
    if (process.env.NODE_ENV === 'test') return;
    if (meta) {
      console.warn(`[WARN] ${new Date().toISOString()} ${message}`, sanitizeMeta(meta));
    } else {
      console.warn(`[WARN] ${new Date().toISOString()} ${message}`);
    }
  },
  error(message, meta) {
    if (meta) {
      console.error(`[ERROR] ${new Date().toISOString()} ${message}`, sanitizeMeta(meta));
    } else {
      console.error(`[ERROR] ${new Date().toISOString()} ${message}`);
    }
  },
};
