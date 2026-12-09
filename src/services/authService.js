import jwt from 'jsonwebtoken';
import { Admin } from '../models/Admin.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/appError.js';
import { hashSecret, verifySecret } from './cryptoService.js';
import { logger } from '../utils/logger.js';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

function signAdminToken(admin) {
  return jwt.sign(
    {
      sub: admin._id.toString(),
      username: admin.username,
      tokenVersion: admin.tokenVersion,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

/**
 * Ensures the database contains exactly one administrator account configured via env.
 * Never exposes any API to create additional admin accounts.
 * Set SYNC_ADMIN_FROM_ENV=true temporarily to update the stored credentials from env.
 */
export async function ensureSingleAdmin({ forceSync = process.env.SYNC_ADMIN_FROM_ENV === 'true' } = {}) {
  const existing = await Admin.findOne();
  const targetUsername = env.ADMIN_USERNAME.trim().toLowerCase();

  if (existing) {
    if (!forceSync) {
      return;
    }
    existing.username = targetUsername;
    existing.passwordHash = await hashSecret(env.ADMIN_PASSWORD);
    existing.failedLoginAttempts = 0;
    existing.lockUntil = null;
    existing.tokenVersion += 1;
    await existing.save();

    logger.info('Synchronized single administrator credentials from environment', {
      username: targetUsername,
    });
    return;
  }

  const passwordHash = await hashSecret(env.ADMIN_PASSWORD);
  await Admin.create({
    username: targetUsername,
    passwordHash,
    tokenVersion: 0,
  });

  logger.info('Initialized single administrator account', {
    username: targetUsername,
  });
}

export async function loginAdmin(username, password) {
  const normalizedUsername = String(username || '').trim().toLowerCase();
  const admin = await Admin.findOne({ username: normalizedUsername }).select('+passwordHash');

  if (!admin) {
    // Perform dummy hash verify to prevent user-enumeration timing leaks
    await verifySecret(password, '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva');
    throw new AppError('Invalid administrator credentials.', 401, 'INVALID_CREDENTIALS');
  }

  if (admin.lockUntil && admin.lockUntil > new Date()) {
    throw new AppError(
      'Administrator login temporarily locked due to repeated failed attempts. Please try again later.',
      429,
      'ACCOUNT_LOCKED'
    );
  }

  const valid = await verifySecret(password, admin.passwordHash);
  if (!valid) {
    admin.failedLoginAttempts += 1;
    if (admin.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
      admin.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
    }
    await admin.save();
    throw new AppError('Invalid administrator credentials.', 401, 'INVALID_CREDENTIALS');
  }

  admin.failedLoginAttempts = 0;
  admin.lockUntil = null;
  admin.lastLoginAt = new Date();
  await admin.save();

  const token = signAdminToken(admin);
  return {
    token,
    admin: {
      username: admin.username,
      lastLoginAt: admin.lastLoginAt,
    },
  };
}

export async function logoutAdmin(adminId) {
  await Admin.findByIdAndUpdate(adminId, { $inc: { tokenVersion: 1 } });
}

export async function changeAdminPassword(adminId, currentPassword, newPassword) {
  const admin = await Admin.findById(adminId).select('+passwordHash');
  if (!admin) {
    throw new AppError('Administrator account not found.', 404, 'NOT_FOUND');
  }

  const valid = await verifySecret(currentPassword, admin.passwordHash);
  if (!valid) {
    throw new AppError('Current password is incorrect.', 400, 'INVALID_CURRENT_PASSWORD');
  }

  admin.passwordHash = await hashSecret(newPassword);
  admin.tokenVersion += 1;
  await admin.save();

  const token = signAdminToken(admin);
  return { token };
}
