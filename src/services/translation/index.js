import { env } from '../../config/env.js';
import { FIXED_PUBLIC_LABELS } from './dictionaries/ruDictionary.js';
import { dictionaryProvider } from './providers/dictionaryProvider.js';
import { googleCloudProvider } from './providers/googleCloudProvider.js';

const PROVIDERS = {
  dictionary: dictionaryProvider,
  'google-cloud': googleCloudProvider,
};

export function getActiveTranslationProvider() {
  const requested = env.TRANSLATION_PROVIDER || 'dictionary';
  const candidate = PROVIDERS[requested];
  if (candidate && candidate.isConfigured()) {
    return candidate;
  }
  return dictionaryProvider;
}

/**
 * Generates Russian field values via the active modular provider while strictly
 * enforcing that original personal names and identifiers are never altered.
 */
export async function generateRussianTranslation(personalDetails = {}, existingRu = {}) {
  const provider = getActiveTranslationProvider();
  const result = await provider.translateFields({ personalDetails, existingRu });

  return {
    // Hard guardrail: original personal name is never modified by any translation provider
    fullName: (personalDetails.fullName || '').trim(),
    placeOfBirth: (result.placeOfBirth || '').trim(),
    gender: (result.gender || '').trim(),
    citizenship: (result.citizenship || '').trim(),
    residenceAddress: (result.residenceAddress || '').trim(),
  };
}

export { FIXED_PUBLIC_LABELS };
