import { z } from 'zod';
import {
  createRecord,
  deleteRecord,
  generateAndSaveRecordTranslation,
  generateOrGetQrForRecord,
  getDashboardStats,
  getQrBinaryDownload,
  getRecordById,
  listRecords,
  publishRecord,
  unpublishRecord,
  updateRecord,
} from '../services/recordService.js';
import { generateRussianTranslation } from '../services/translation/index.js';

const personalDetailsSchema = z
  .object({
    fullName: z.string().max(200).optional(),
    dateOfBirth: z.string().nullable().optional(),
    placeOfBirth: z.string().max(200).optional(),
    gender: z.enum(['', 'Male', 'Female']).optional(),
    citizenship: z.string().max(150).optional(),
    foreignPassportNumber: z.string().max(100).optional(),
    residenceAddress: z.string().max(500).optional(),
    registrationPeriodFrom: z.string().nullable().optional(),
    registrationDeadline: z.string().nullable().optional(),
    notificationNumber: z.string().max(150).optional(),
  })
  .strict();

const ruTranslationsSchema = z
  .object({
    fullName: z.string().max(200).optional(),
    placeOfBirth: z.string().max(200).optional(),
    gender: z.string().max(100).optional(),
    citizenship: z.string().max(150).optional(),
    residenceAddress: z.string().max(500).optional(),
  })
  .strict();

export const createRecordSchema = z.object({
  personalDetails: personalDetailsSchema,
  translations: z
    .object({
      ru: ruTranslationsSchema.optional(),
    })
    .optional(),
  translationReviewed: z.boolean().optional(),
  isDraft: z.boolean().optional(),
  accessProtection: z
    .object({
      enabled: z.boolean(),
      pinCode: z.string().optional(),
    })
    .optional(),
});

export const updateRecordSchema = createRecordSchema.partial();

export const translatePreviewSchema = z.object({
  personalDetails: personalDetailsSchema,
  existingRu: ruTranslationsSchema.optional(),
});

export async function stats(_req, res, next) {
  try {
    const data = await getDashboardStats();
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function list(req, res, next) {
  try {
    const data = await listRecords({
      search: req.query.search,
      status: req.query.status,
      page: req.query.page,
      limit: req.query.limit,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function getOne(req, res, next) {
  try {
    const record = await getRecordById(req.params.id);
    res.json({ record });
  } catch (err) {
    next(err);
  }
}

export async function create(req, res, next) {
  try {
    const record = await createRecord(req.body);
    res.status(201).json({ record });
  } catch (err) {
    next(err);
  }
}

export async function update(req, res, next) {
  try {
    const record = await updateRecord(req.params.id, req.body);
    res.json({ record });
  } catch (err) {
    next(err);
  }
}

export async function remove(req, res, next) {
  try {
    const result = await deleteRecord(req.params.id);
    res.json({ message: `Record ${result.recordId} deleted.` });
  } catch (err) {
    next(err);
  }
}

export async function translatePreview(req, res, next) {
  try {
    const ru = await generateRussianTranslation(
      req.body.personalDetails,
      req.body.existingRu
    );
    res.json({ translations: { ru } });
  } catch (err) {
    next(err);
  }
}

export async function translateRecord(req, res, next) {
  try {
    const record = await generateAndSaveRecordTranslation(req.params.id);
    res.json({ record, translations: record.translations });
  } catch (err) {
    next(err);
  }
}

export async function generateQr(req, res, next) {
  try {
    const result = await generateOrGetQrForRecord(req.params.id, {
      markGenerated: true,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getQr(req, res, next) {
  try {
    const result = await generateOrGetQrForRecord(req.params.id, {
      markGenerated: false,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function downloadQr(req, res, next) {
  try {
    const format = req.query.format === 'svg' ? 'svg' : 'png';
    const file = await getQrBinaryDownload(req.params.id, format);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${file.filename}"`
    );
    res.send(file.data);
  } catch (err) {
    next(err);
  }
}

export async function publish(req, res, next) {
  try {
    const record = await publishRecord(req.params.id);
    res.json({ record });
  } catch (err) {
    next(err);
  }
}

export async function unpublish(req, res, next) {
  try {
    const record = await unpublishRecord(req.params.id);
    res.json({ record });
  } catch (err) {
    next(err);
  }
}
