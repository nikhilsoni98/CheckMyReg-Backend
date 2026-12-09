import { z } from 'zod';
import {
  changeAdminPassword,
  loginAdmin,
  logoutAdmin,
} from '../services/authService.js';
import {
  getCookieOptions,
  SESSION_COOKIE_NAME,
} from '../middleware/auth.js';

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required.'),
  password: z.string().min(1, 'Password is required.'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters long.')
    .max(128, 'Password is too long.'),
});

export async function login(req, res, next) {
  try {
    const { username, password } = req.body;
    const { token, admin } = await loginAdmin(username, password);
    res.cookie(SESSION_COOKIE_NAME, token, getCookieOptions());
    res.json({ admin });
  } catch (err) {
    next(err);
  }
}

export async function logout(req, res, next) {
  try {
    if (req.admin?._id) {
      await logoutAdmin(req.admin._id);
    }
    res.clearCookie(SESSION_COOKIE_NAME, {
      ...getCookieOptions(),
      maxAge: undefined,
    });
    res.json({ message: 'Signed out successfully.' });
  } catch (err) {
    next(err);
  }
}

export async function me(req, res) {
  res.json({
    admin: {
      username: req.admin.username,
      lastLoginAt: req.admin.lastLoginAt,
    },
  });
}

export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    const { token } = await changeAdminPassword(
      req.admin._id,
      currentPassword,
      newPassword
    );
    res.cookie(SESSION_COOKIE_NAME, token, getCookieOptions());
    res.json({ message: 'Administrator password updated successfully.' });
  } catch (err) {
    next(err);
  }
}
