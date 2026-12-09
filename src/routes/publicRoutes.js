import { Router } from 'express';
import {
  getPublicRecord,
  unlockPublicRecord,
  unlockSchema,
} from '../controllers/publicController.js';
import {
  publicPinRateLimiter,
  publicReadRateLimiter,
} from '../middleware/rateLimiter.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

router.get('/records/:uniqueId', publicReadRateLimiter, getPublicRecord);
router.post(
  '/records/:uniqueId/unlock',
  publicPinRateLimiter,
  validateBody(unlockSchema),
  unlockPublicRecord
);

export default router;
