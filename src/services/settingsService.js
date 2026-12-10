import { PortalSettings } from '../models/PortalSettings.js';
import { DEFAULT_PORTAL_SETTINGS } from '../config/defaultSettings.js';

function upgradeLegacyDefaults(doc) {
  let dirty = false;
  const ru = doc.branding?.ru;
  const en = doc.branding?.en;

  if (ru && ru.brandTitle === 'ЧАСТНЫЙ ПОРТАЛ') {
    doc.branding.ru = {
      ...DEFAULT_PORTAL_SETTINGS.branding.ru,
    };
    dirty = true;
  }

  if (en && en.brandTitle === 'PRIVATE PORTAL') {
    doc.branding.en = {
      ...DEFAULT_PORTAL_SETTINGS.branding.en,
    };
    dirty = true;
  }

  return dirty;
}

export async function getPortalSettings() {
  let doc = await PortalSettings.findOne({ key: 'default' });
  if (!doc) {
    doc = await PortalSettings.create({
      key: 'default',
      requiredFields: DEFAULT_PORTAL_SETTINGS.requiredFields,
      branding: DEFAULT_PORTAL_SETTINGS.branding,
    });
    return doc.toObject();
  }

  if (upgradeLegacyDefaults(doc)) {
    doc.markModified('branding');
    await doc.save();
  }

  return doc.toObject();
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
