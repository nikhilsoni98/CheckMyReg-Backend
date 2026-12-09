import { PortalSettings } from '../models/PortalSettings.js';
import { DEFAULT_PORTAL_SETTINGS } from '../config/defaultSettings.js';

export async function getPortalSettings() {
  let doc = await PortalSettings.findOne({ key: 'default' }).lean();
  if (!doc) {
    doc = await PortalSettings.create({
      key: 'default',
      requiredFields: DEFAULT_PORTAL_SETTINGS.requiredFields,
      branding: DEFAULT_PORTAL_SETTINGS.branding,
    });
    doc = doc.toObject();
  }
  return doc;
}

export async function updatePortalSettings(payload) {
  const current = await getPortalSettings();

  const nextRequired = {
    ...DEFAULT_PORTAL_SETTINGS.requiredFields,
    ...(current.requiredFields || {}),
    ...(payload.requiredFields || {}),
  };

  const nextBranding = {
    ru: {
      ...DEFAULT_PORTAL_SETTINGS.branding.ru,
      ...(current.branding?.ru || {}),
      ...(payload.branding?.ru || {}),
    },
    en: {
      ...DEFAULT_PORTAL_SETTINGS.branding.en,
      ...(current.branding?.en || {}),
      ...(payload.branding?.en || {}),
    },
  };

  const updated = await PortalSettings.findOneAndUpdate(
    { key: 'default' },
    {
      $set: {
        requiredFields: nextRequired,
        branding: nextBranding,
      },
    },
    { upsert: true, new: true }
  ).lean();

  return updated;
}
