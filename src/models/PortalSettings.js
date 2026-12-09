import mongoose from 'mongoose';
import { DEFAULT_PORTAL_SETTINGS } from '../config/defaultSettings.js';

const footerColSchema = new mongoose.Schema(
  {
    title: { type: String, default: '' },
    description: { type: String, default: '' },
  },
  { _id: false }
);

const localeBrandSchema = new mongoose.Schema(
  {
    brandTitle: { type: String, default: '' },
    brandSubtitle: { type: String, default: '' },
    headerPortalName: { type: String, default: '' },
    legalNoticeBanner: { type: String, default: '' },
    infoLeftTitle: { type: String, default: '' },
    infoLeftText: { type: String, default: '' },
    infoRightText: { type: String, default: '' },
    attentionTitle: { type: String, default: '' },
    attentionBody: { type: String, default: '' },
    footerColumns: { type: [footerColSchema], default: [] },
  },
  { _id: false }
);

const portalSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'default',
    },
    requiredFields: {
      fullName: { type: Boolean, default: true },
      dateOfBirth: { type: Boolean, default: true },
      placeOfBirth: { type: Boolean, default: true },
      gender: { type: Boolean, default: true },
      citizenship: { type: Boolean, default: true },
      foreignPassportNumber: { type: Boolean, default: true },
      residenceAddress: { type: Boolean, default: true },
      registrationPeriodFrom: { type: Boolean, default: true },
      registrationDeadline: { type: Boolean, default: true },
      notificationNumber: { type: Boolean, default: true },
    },
    branding: {
      ru: {
        type: localeBrandSchema,
        default: () => DEFAULT_PORTAL_SETTINGS.branding.ru,
      },
      en: {
        type: localeBrandSchema,
        default: () => DEFAULT_PORTAL_SETTINGS.branding.en,
      },
    },
  },
  {
    timestamps: true,
  }
);

export const PortalSettings = mongoose.model('PortalSettings', portalSettingsSchema);
