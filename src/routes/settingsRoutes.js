import { Router } from 'express';
import {
  getSettings,
  updateSettings,
  updateSettingsSchema,
} from '../controllers/settingsController.js';
import { requireAdmin } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

router.use(requireAdmin);
router.get('/', getSettings);
router.put('/', validateBody(updateSettingsSchema), updateSettings);

export default router;
