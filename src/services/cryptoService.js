import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';

const ENC_PREFIX = 'enc:v1:';
const BCRYPT_ROUNDS = 12;

function getAesKey() {
  return crypto.createHash('sha256').update(env.FIELD_ENCRYPTION_KEY).digest();
}

export function generatePublicId() {
  return crypto.randomBytes(16).toString('base64url');
}

export function encryptField(plaintext) {
  if (plaintext === null || plaintext === undefined || plaintext === '') {
    return '';
  }
  const str = String(plaintext);
  if (str.startsWith(ENC_PREFIX)) {
    return str;
  }

  const key = getAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${ENC_PREFIX}${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptField(ciphertext) {
  if (ciphertext === null || ciphertext === undefined || ciphertext === '') {
    return '';
  }
  const str = String(ciphertext);
  if (!str.startsWith(ENC_PREFIX)) {
    return str;
  }

  const payload = str.slice(ENC_PREFIX.length);
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted field payload');
  }

  const [ivB64, tagB64, dataB64] = parts;
  const key = getAesKey();
  const iv = Buffer.from(ivB64, 'base64url');
  const tag = Buffer.from(tagB64, 'base64url');
  const encrypted = Buffer.from(dataB64, 'base64url');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}

export async function hashSecret(plain) {
  return bcrypt.hash(String(plain), BCRYPT_ROUNDS);
}

export async function verifySecret(plain, hash) {
  if (!plain || !hash) return false;
  return bcrypt.compare(String(plain), hash);
}
