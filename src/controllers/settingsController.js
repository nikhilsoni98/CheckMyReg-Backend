import { z } from 'zod';
import {
  getPortalSettings,
  updatePortalSettings,
} from '../services/settingsService.js';

const footerColSchema = z.object({
  title: z.string().max(120),
  description: z.string().max(200),
});

const localeBrandSchema = z.object({
  brandTitle: z.string().max(200).optional(),
  brandSubtitle: z.string().max(200).optional(),
  headerPortalName: z.string().max(300).optional(),
  legalNoticeBanner: z.string().max(1500).optional(),
  infoLeftTitle: z.string().max(300).optional(),
  infoLeftText: z.string().max(500).optional(),
  infoRightText: z.string().max(500).optional(),
  attentionTitle: z.string().max(200).optional(),
  attentionBody: z.string().max(1500).optional(),
  footerColumns: z.array(footerColSchema).max(4).optional(),
});

export const updateSettingsSchema = z.object({
  requiredFields: z
    .object({
      fullName: z.boolean().optional(),
      dateOfBirth: z.boolean().optional(),
      placeOfBirth: z.boolean().optional(),
      gender: z.boolean().optional(),
      citizenship: z.boolean().optional(),
      foreignPassportNumber: z.boolean().optional(),
      residenceAddress: z.boolean().optional(),
      registrationPeriodFrom: z.boolean().optional(),
      registrationDeadline: z.boolean().optional(),
      notificationNumber: z.boolean().optional(),
    })
    .optional(),
  branding: z
    .object({
      ru: localeBrandSchema.optional(),
      en: localeBrandSchema.optional(),
    })
    .optional(),
});

export async function getSettings(_req, res, next) {
  try {
    const settings = await getPortalSettings();
    res.json({ settings });
  } catch (err) {
    next(err);
  }
}

export async function updateSettings(req, res, next) {
  try {
    const settings = await updatePortalSettings(req.body);
    res.json({ settings });
  } catch (err) {
    next(err);
  }
}
