import jwt from 'jsonwebtoken';
import { env, isLocalhostOrigin } from '../config/env.js';
import { Admin } from '../models/Admin.js';
import { AppError } from '../utils/appError.js';

export const SESSION_COOKIE_NAME = 'admin_session';

export function getCookieOptions() {
  const secure = env.COOKIE_SECURE || env.COOKIE_SAME_SITE === 'none';
  return {
    httpOnly: true,
    secure,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/',
    maxAge: 8 * 60 * 60 * 1000,
  };
}

export function verifyOriginForMutations(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }
  const allowedOrigins = new Set(env.ALLOWED_ORIGINS);
  const origin = req.get('origin')?.replace(/\/+$/, '');
  if (
    origin &&
    !allowedOrigins.has(origin) &&
    !( !env.isProd && isLocalhostOrigin(origin) )
  ) {
    return next(new AppError('Cross-origin mutation blocked', 403, 'CSRF_BLOCKED'));
  }
  return next();
}

export async function requireAdmin(req, res, next) {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');

    const token = req.cookies?.[SESSION_COOKIE_NAME];
    if (!token) {
      return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET);
    } catch {
      return next(new AppError('Session expired or invalid. Please sign in again.', 401, 'SESSION_EXPIRED'));
    }

    const admin = await Admin.findById(decoded.sub);
    if (!admin || admin.tokenVersion !== decoded.tokenVersion) {
      return next(new AppError('Session invalidated. Please sign in again.', 401, 'SESSION_REVOKED'));
    }

    req.admin = admin;
    return next();
  } catch (err) {
    return next(err);
  }
}
