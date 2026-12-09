import mongoose from 'mongoose';
import { RecordModel } from '../models/Record.js';
import { getNextRecordSequence } from '../models/Counter.js';
import { AppError } from '../utils/appError.js';
import {
  decryptField,
  encryptField,
  generatePublicId,
  hashSecret,
  verifySecret,
} from './cryptoService.js';
import { generateRussianTranslation } from './translation/index.js';
import {
  buildPublicUrl,
  generateQrDataUrl,
  generateQrPngBuffer,
  generateQrSvg,
} from './qrService.js';
import { getPortalSettings } from './settingsService.js';

const FIELD_LABELS = {
  fullName: 'Last name, first name, patronymic',
  dateOfBirth: 'Date of birth',
  placeOfBirth: 'Place of birth',
  gender: 'Gender',
  citizenship: 'Citizenship',
  foreignPassportNumber: 'Foreign passport number',
  residenceAddress: 'Residence address',
  registrationPeriodFrom: 'Registration period from',
  registrationDeadline: 'Registration deadline',
  notificationNumber: 'Notification registration number',
};

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseUtcDate(value, fieldLabel) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const str = String(value).trim();
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (ymd) {
    const d = new Date(`${ymd[1]}-${ymd[2]}-${ymd[3]}T00:00:00.000Z`);
    if (Number.isNaN(d.getTime())) {
      throw new AppError(`Invalid date for ${fieldLabel}.`, 400, 'VALIDATION_ERROR');
    }
    return d;
  }
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) {
    throw new AppError(`Invalid date for ${fieldLabel}.`, 400, 'VALIDATION_ERROR');
  }
  return d;
}

function serializeAdminRecord(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;

  return {
    _id: obj._id,
    recordId: obj.recordId,
    publicId: obj.publicId,
    personalDetails: {
      fullName: obj.personalDetails?.fullName || '',
      dateOfBirth: obj.personalDetails?.dateOfBirth || null,
      placeOfBirth: obj.personalDetails?.placeOfBirth || '',
      gender: obj.personalDetails?.gender || '',
      citizenship: obj.personalDetails?.citizenship || '',
      foreignPassportNumber: decryptField(
        obj.personalDetails?.foreignPassportNumber || ''
      ),
      residenceAddress: decryptField(obj.personalDetails?.residenceAddress || ''),
      registrationPeriodFrom: obj.personalDetails?.registrationPeriodFrom || null,
      registrationDeadline: obj.personalDetails?.registrationDeadline || null,
      notificationNumber: decryptField(
        obj.personalDetails?.notificationNumber || ''
      ),
    },
    translations: {
      ru: {
        fullName: obj.translations?.ru?.fullName || '',
        placeOfBirth: obj.translations?.ru?.placeOfBirth || '',
        gender: obj.translations?.ru?.gender || '',
        citizenship: obj.translations?.ru?.citizenship || '',
        residenceAddress: decryptField(obj.translations?.ru?.residenceAddress || ''),
      },
      reviewed: Boolean(obj.translations?.reviewed),
      reviewedAt: obj.translations?.reviewedAt || null,
      lastTranslatedAt: obj.translations?.lastTranslatedAt || null,
    },
    publicationStatus: obj.publicationStatus,
    publishedAt: obj.publishedAt || null,
    unpublishedAt: obj.unpublishedAt || null,
    qrCode: {
      generated: Boolean(obj.qrCode?.generated),
      publicUrl: obj.qrCode?.publicUrl || buildPublicUrl(obj.publicId),
      generatedAt: obj.qrCode?.generatedAt || null,
    },
    accessProtection: {
      enabled: Boolean(obj.accessProtection?.enabled),
    },
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

function serializePublicRecord(doc) {
  const plain = serializeAdminRecord(doc);
  return {
    personalDetails: {
      dateOfBirth: plain.personalDetails.dateOfBirth,
      foreignPassportNumber: plain.personalDetails.foreignPassportNumber,
      registrationPeriodFrom: plain.personalDetails.registrationPeriodFrom,
      registrationDeadline: plain.personalDetails.registrationDeadline,
      notificationNumber: plain.personalDetails.notificationNumber,
    },
    translations: {
      ru: plain.translations.ru,
    },
  };
}

function validatePersonalDetails(pd, requiredFields, { isDraft = false } = {}) {
  if (isDraft) {
    if (!pd.fullName || !pd.fullName.trim()) {
      throw new AppError(
        'Last name, first name, patronymic is required even for drafts.',
        400,
        'VALIDATION_ERROR'
      );
    }
  } else {
    for (const [key, label] of Object.entries(FIELD_LABELS)) {
      if (requiredFields?.[key]) {
        const val = pd[key];
        if (val === null || val === undefined || String(val).trim() === '') {
          throw new AppError(`${label} is required.`, 400, 'VALIDATION_ERROR');
        }
      }
    }
  }

  if (pd.registrationPeriodFrom && pd.registrationDeadline) {
    if (pd.registrationDeadline < pd.registrationPeriodFrom) {
      throw new AppError(
        'Registration deadline cannot be earlier than registration start date.',
        400,
        'VALIDATION_ERROR'
      );
    }
  }
}

async function findRecordDocByIdentifier(id) {
  const filter = mongoose.Types.ObjectId.isValid(id)
    ? { $or: [{ _id: id }, { recordId: id }] }
    : { recordId: id };
  const doc = await RecordModel.findOne(filter).select('+accessProtection.pinHash');
  if (!doc) {
    throw new AppError('Record not found.', 404, 'RECORD_NOT_FOUND');
  }
  return doc;
}

export async function getDashboardStats() {
  const [total, published, draft, unpublished, recentDocs] = await Promise.all([
    RecordModel.countDocuments(),
    RecordModel.countDocuments({ publicationStatus: 'published' }),
    RecordModel.countDocuments({ publicationStatus: 'draft' }),
    RecordModel.countDocuments({ publicationStatus: 'unpublished' }),
    RecordModel.find().sort({ createdAt: -1 }).limit(6),
  ]);

  return {
    total,
    published,
    draft,
    unpublished,
    recent: recentDocs.map(serializeAdminRecord),
  };
}

export async function listRecords({ search = '', status = '', page = 1, limit = 10 }) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));

  const query = {};
  if (status && ['draft', 'published', 'unpublished'].includes(status)) {
    query.publicationStatus = status;
  }

  if (search && search.trim()) {
    const rx = new RegExp(escapeRegex(search.trim()), 'i');
    query.$or = [
      { recordId: rx },
      { 'personalDetails.fullName': rx },
      { 'personalDetails.placeOfBirth': rx },
      { 'personalDetails.citizenship': rx },
    ];
  }

  const [total, docs] = await Promise.all([
    RecordModel.countDocuments(query),
    RecordModel.find(query)
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit),
  ]);

  return {
    items: docs.map(serializeAdminRecord),
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.max(1, Math.ceil(total / safeLimit)),
  };
}

export async function getRecordById(id) {
  const doc = await findRecordDocByIdentifier(id);
  return serializeAdminRecord(doc);
}

export async function createRecord(payload) {
  const settings = await getPortalSettings();
  const isDraft = Boolean(payload.isDraft);
  const pdInput = payload.personalDetails || {};

  const parsedDetails = {
    fullName: (pdInput.fullName || '').trim(),
    dateOfBirth: parseUtcDate(pdInput.dateOfBirth, 'Date of birth'),
    placeOfBirth: (pdInput.placeOfBirth || '').trim(),
    gender: pdInput.gender || '',
    citizenship: (pdInput.citizenship || '').trim(),
    foreignPassportNumber: (pdInput.foreignPassportNumber || '').trim(),
    residenceAddress: (pdInput.residenceAddress || '').trim(),
    registrationPeriodFrom: parseUtcDate(
      pdInput.registrationPeriodFrom,
      'Registration period from'
    ),
    registrationDeadline: parseUtcDate(
      pdInput.registrationDeadline,
      'Registration deadline'
    ),
    notificationNumber: (pdInput.notificationNumber || '').trim(),
  };

  validatePersonalDetails(parsedDetails, settings.requiredFields, { isDraft });

  const recordId = await getNextRecordSequence();
  const publicId = generatePublicId();
  const publicUrl = buildPublicUrl(publicId);

  const ruInput = payload.translations?.ru || {};
  const hasAnyRu = Object.values(ruInput).some((v) => v && String(v).trim());
  const ruTranslations = hasAnyRu
    ? {
        // Requirement 6: Always preserve original personal name without altering it
        fullName: parsedDetails.fullName,
        placeOfBirth: (ruInput.placeOfBirth || '').trim(),
        gender: (ruInput.gender || '').trim(),
        citizenship: (ruInput.citizenship || '').trim(),
        residenceAddress: (ruInput.residenceAddress || '').trim(),
      }
    : await generateRussianTranslation(parsedDetails);

  let pinHash = '';
  const pinEnabled = Boolean(payload.accessProtection?.enabled);
  if (pinEnabled) {
    const rawPin = String(payload.accessProtection?.pinCode || '').trim();
    if (!/^\d{4,8}$/.test(rawPin)) {
      throw new AppError(
        'Access PIN must be 4 to 8 digits when PIN protection is enabled.',
        400,
        'VALIDATION_ERROR'
      );
    }
    pinHash = await hashSecret(rawPin);
  }

  const reviewed = Boolean(payload.translationReviewed);

  const doc = await RecordModel.create({
    recordId,
    publicId,
    personalDetails: {
      ...parsedDetails,
      foreignPassportNumber: encryptField(parsedDetails.foreignPassportNumber),
      residenceAddress: encryptField(parsedDetails.residenceAddress),
      notificationNumber: encryptField(parsedDetails.notificationNumber),
    },
    translations: {
      ru: {
        ...ruTranslations,
        residenceAddress: encryptField(ruTranslations.residenceAddress),
      },
      reviewed,
      reviewedAt: reviewed ? new Date() : null,
      lastTranslatedAt: new Date(),
    },
    publicationStatus: 'draft',
    qrCode: {
      generated: false,
      publicUrl,
      generatedAt: null,
    },
    accessProtection: {
      enabled: pinEnabled,
      pinHash,
    },
  });

  return serializeAdminRecord(doc);
}

export async function updateRecord(id, payload) {
  const settings = await getPortalSettings();
  const doc = await findRecordDocByIdentifier(id);
  const isDraft =
    payload.isDraft !== undefined
      ? Boolean(payload.isDraft)
      : doc.publicationStatus === 'draft';

  const pdInput = payload.personalDetails || {};
  const parsedDetails = {
    fullName: (pdInput.fullName ?? doc.personalDetails.fullName ?? '').trim(),
    dateOfBirth:
      pdInput.dateOfBirth !== undefined
        ? parseUtcDate(pdInput.dateOfBirth, 'Date of birth')
        : doc.personalDetails.dateOfBirth,
    placeOfBirth: (pdInput.placeOfBirth ?? doc.personalDetails.placeOfBirth ?? '').trim(),
    gender: pdInput.gender !== undefined ? pdInput.gender : doc.personalDetails.gender,
    citizenship: (pdInput.citizenship ?? doc.personalDetails.citizenship ?? '').trim(),
    foreignPassportNumber: (
      pdInput.foreignPassportNumber ??
      decryptField(doc.personalDetails.foreignPassportNumber)
    ).trim(),
    residenceAddress: (
      pdInput.residenceAddress ?? decryptField(doc.personalDetails.residenceAddress)
    ).trim(),
    registrationPeriodFrom:
      pdInput.registrationPeriodFrom !== undefined
        ? parseUtcDate(pdInput.registrationPeriodFrom, 'Registration period from')
        : doc.personalDetails.registrationPeriodFrom,
    registrationDeadline:
      pdInput.registrationDeadline !== undefined
        ? parseUtcDate(pdInput.registrationDeadline, 'Registration deadline')
        : doc.personalDetails.registrationDeadline,
    notificationNumber: (
      pdInput.notificationNumber ?? decryptField(doc.personalDetails.notificationNumber)
    ).trim(),
  };

  validatePersonalDetails(parsedDetails, settings.requiredFields, { isDraft });

  // Update personal details WITHOUT touching publicId or qrCode mapping!
  doc.personalDetails = {
    ...parsedDetails,
    foreignPassportNumber: encryptField(parsedDetails.foreignPassportNumber),
    residenceAddress: encryptField(parsedDetails.residenceAddress),
    notificationNumber: encryptField(parsedDetails.notificationNumber),
  };

  if (payload.translations?.ru) {
    const ruIn = payload.translations.ru;
    doc.translations.ru = {
      // Requirement 6: Preserve original personal name verbatim
      fullName: parsedDetails.fullName,
      placeOfBirth: (ruIn.placeOfBirth || '').trim(),
      gender: (ruIn.gender || '').trim(),
      citizenship: (ruIn.citizenship || '').trim(),
      residenceAddress: encryptField((ruIn.residenceAddress || '').trim()),
    };
  }

  if (payload.translationReviewed !== undefined) {
    doc.translations.reviewed = Boolean(payload.translationReviewed);
    doc.translations.reviewedAt = doc.translations.reviewed ? new Date() : null;
  }

  if (payload.accessProtection) {
    const nextEnabled = Boolean(payload.accessProtection.enabled);
    const rawPin = String(payload.accessProtection.pinCode || '').trim();
    if (nextEnabled) {
      if (rawPin) {
        if (!/^\d{4,8}$/.test(rawPin)) {
          throw new AppError(
            'Access PIN must be 4 to 8 digits.',
            400,
            'VALIDATION_ERROR'
          );
        }
        doc.accessProtection.pinHash = await hashSecret(rawPin);
      } else if (!doc.accessProtection.pinHash) {
        throw new AppError(
          'Please provide a 4 to 8 digit PIN to enable PIN protection.',
          400,
          'VALIDATION_ERROR'
        );
      }
      doc.accessProtection.enabled = true;
    } else {
      doc.accessProtection.enabled = false;
      doc.accessProtection.pinHash = '';
    }
  }

  await doc.save();
  return serializeAdminRecord(doc);
}

export async function deleteRecord(id) {
  const doc = await findRecordDocByIdentifier(id);
  await RecordModel.deleteOne({ _id: doc._id });
  return { recordId: doc.recordId };
}

export async function generateAndSaveRecordTranslation(id) {
  const doc = await findRecordDocByIdentifier(id);
  const plain = serializeAdminRecord(doc);
  const ru = await generateRussianTranslation(
    plain.personalDetails,
    plain.translations?.ru
  );

  doc.translations.ru = {
    fullName: ru.fullName,
    placeOfBirth: ru.placeOfBirth,
    gender: ru.gender,
    citizenship: ru.citizenship,
    residenceAddress: encryptField(ru.residenceAddress),
  };
  doc.translations.reviewed = false;
  doc.translations.reviewedAt = null;
  doc.translations.lastTranslatedAt = new Date();
  await doc.save();

  return serializeAdminRecord(doc);
}

export async function generateOrGetQrForRecord(id, { markGenerated = true } = {}) {
  const doc = await findRecordDocByIdentifier(id);
  const publicUrl = buildPublicUrl(doc.publicId);

  if (markGenerated && !doc.qrCode.generated) {
    doc.qrCode.generated = true;
    doc.qrCode.publicUrl = publicUrl;
    doc.qrCode.generatedAt = new Date();
    await doc.save();
  } else if (doc.qrCode.publicUrl !== publicUrl) {
    doc.qrCode.publicUrl = publicUrl;
    await doc.save();
  }

  const record = serializeAdminRecord(doc);
  let qr = null;

  if (doc.qrCode.generated) {
    const [svg, dataUrl] = await Promise.all([
      generateQrSvg(publicUrl),
      generateQrDataUrl(publicUrl),
    ]);
    qr = {
      publicUrl,
      svg,
      dataUrl,
    };
  }

  return { record, qr };
}

export async function getQrBinaryDownload(id, format = 'png') {
  const doc = await findRecordDocByIdentifier(id);
  const publicUrl = buildPublicUrl(doc.publicId);

  if (!doc.qrCode.generated) {
    doc.qrCode.generated = true;
    doc.qrCode.publicUrl = publicUrl;
    doc.qrCode.generatedAt = new Date();
    await doc.save();
  }

  if (format === 'svg') {
    const svg = await generateQrSvg(publicUrl);
    return {
      contentType: 'image/svg+xml',
      filename: `${doc.recordId}-qr.svg`,
      data: Buffer.from(svg, 'utf8'),
    };
  }

  const buffer = await generateQrPngBuffer(publicUrl);
  return {
    contentType: 'image/png',
    filename: `${doc.recordId}-qr.png`,
    data: buffer,
  };
}

export async function publishRecord(id) {
  const settings = await getPortalSettings();
  const doc = await findRecordDocByIdentifier(id);
  const plain = serializeAdminRecord(doc);

  // Enforce all required fields configured in settings
  validatePersonalDetails(plain.personalDetails, settings.requiredFields, {
    isDraft: false,
  });

  // Require explicit admin review of Russian translation before publishing
  if (!plain.translations.reviewed) {
    throw new AppError(
      'Russian translation must be reviewed and confirmed before publishing.',
      400,
      'TRANSLATION_REVIEW_REQUIRED'
    );
  }

  if (settings.requiredFields?.fullName && !plain.translations.ru.fullName) {
    throw new AppError(
      'Russian full name translation cannot be empty before publishing.',
      400,
      'TRANSLATION_INCOMPLETE'
    );
  }

  const publicUrl = buildPublicUrl(doc.publicId);
  if (!doc.qrCode.generated) {
    doc.qrCode.generated = true;
    doc.qrCode.publicUrl = publicUrl;
    doc.qrCode.generatedAt = new Date();
  }

  doc.publicationStatus = 'published';
  doc.publishedAt = new Date();
  await doc.save();

  return serializeAdminRecord(doc);
}

export async function unpublishRecord(id) {
  const doc = await findRecordDocByIdentifier(id);
  doc.publicationStatus = 'unpublished';
  doc.unpublishedAt = new Date();
  await doc.save();
  return serializeAdminRecord(doc);
}

export async function getPublicRecordByUniqueId(uniqueId) {
  if (!uniqueId || !/^[A-Za-z0-9_-]{12,64}$/.test(uniqueId)) {
    throw new AppError('Запись не найдена.', 404, 'NOT_FOUND');
  }

  const [doc, settings] = await Promise.all([
    RecordModel.findOne({ publicId: uniqueId }).select('+accessProtection.pinHash'),
    getPortalSettings(),
  ]);

  if (!doc) {
    throw new AppError('Запись не найдена.', 404, 'NOT_FOUND');
  }

  if (doc.publicationStatus !== 'published') {
    throw new AppError('Запись временно недоступна.', 403, 'UNPUBLISHED');
  }

  const ruBranding = settings.branding?.ru;

  if (doc.accessProtection?.enabled) {
    return {
      requiresPin: true,
      branding: ruBranding,
    };
  }

  return {
    requiresPin: false,
    record: serializePublicRecord(doc),
    branding: ruBranding,
  };
}

export async function unlockPublicRecordByUniqueId(uniqueId, pin) {
  if (!uniqueId || !/^[A-Za-z0-9_-]{12,64}$/.test(uniqueId)) {
    throw new AppError('Запись не найдена.', 404, 'NOT_FOUND');
  }

  const [doc, settings] = await Promise.all([
    RecordModel.findOne({ publicId: uniqueId }).select('+accessProtection.pinHash'),
    getPortalSettings(),
  ]);

  if (!doc) {
    throw new AppError('Запись не найдена.', 404, 'NOT_FOUND');
  }

  if (doc.publicationStatus !== 'published') {
    throw new AppError('Запись временно недоступна.', 403, 'UNPUBLISHED');
  }

  if (!doc.accessProtection?.enabled) {
    return {
      record: serializePublicRecord(doc),
      branding: settings.branding?.ru,
    };
  }

  const valid = await verifySecret(String(pin || '').trim(), doc.accessProtection.pinHash);
  if (!valid) {
    throw new AppError('Неверный ПИН-код.', 401, 'INVALID_PIN');
  }

  return {
    record: serializePublicRecord(doc),
    branding: settings.branding?.ru,
  };
}
