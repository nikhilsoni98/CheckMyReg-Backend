import { Router } from 'express';
import {
  changePassword,
  changePasswordSchema,
  login,
  loginSchema,
  logout,
  me,
} from '../controllers/authController.js';
import { requireAdmin } from '../middleware/auth.js';
import { loginRateLimiter } from '../middleware/rateLimiter.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

router.post('/login', loginRateLimiter, validateBody(loginSchema), login);
router.post('/logout', requireAdmin, logout);
router.get('/me', requireAdmin, me);
router.post(
  '/change-password',
  requireAdmin,
  validateBody(changePasswordSchema),
  changePassword
);

export default router;
