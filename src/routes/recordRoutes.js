import { Router } from 'express';
import {
  create,
  createRecordSchema,
  downloadQr,
  generateQr,
  getOne,
  getQr,
  list,
  publish,
  remove,
  stats,
  translatePreview,
  translatePreviewSchema,
  translateRecord,
  unpublish,
  update,
  updateRecordSchema,
} from '../controllers/recordController.js';
import { requireAdmin } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

router.use(requireAdmin);

router.get('/stats', stats);
router.post('/translate-preview', validateBody(translatePreviewSchema), translatePreview);

router.get('/', list);
router.post('/', validateBody(createRecordSchema), create);
router.get('/:id', getOne);
router.put('/:id', validateBody(updateRecordSchema), update);
router.delete('/:id', remove);

router.post('/:id/translate', translateRecord);
router.post('/:id/qr/generate', generateQr);
router.get('/:id/qr', getQr);
router.get('/:id/qr/download', downloadQr);
router.post('/:id/publish', publish);
router.post('/:id/unpublish', unpublish);

export default router;
