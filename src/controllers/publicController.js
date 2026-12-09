import { z } from 'zod';
import {
  getPublicRecordByUniqueId,
  unlockPublicRecordByUniqueId,
} from '../services/recordService.js';

export const unlockSchema = z.object({
  pin: z.string().trim().min(1, 'Введите ПИН-код.').max(16),
});

function setPrivatePublicHeaders(res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
}

export async function getPublicRecord(req, res, next) {
  try {
    setPrivatePublicHeaders(res);
    const data = await getPublicRecordByUniqueId(req.params.uniqueId);
    res.json(data);
  } catch (err) {
    setPrivatePublicHeaders(res);
    next(err);
  }
}

export async function unlockPublicRecord(req, res, next) {
  try {
    setPrivatePublicHeaders(res);
    const data = await unlockPublicRecordByUniqueId(
      req.params.uniqueId,
      req.body.pin
    );
    res.json(data);
  } catch (err) {
    setPrivatePublicHeaders(res);
    next(err);
  }
}
