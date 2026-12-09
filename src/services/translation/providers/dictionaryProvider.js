import {
  CITIZENSHIP_RU_MAP,
  COMMON_PLACES_RU_MAP,
  GENDER_RU_MAP,
} from '../dictionaries/ruDictionary.js';

function matchCasing(source, target) {
  if (!source || !target) return target;
  const letters = source.replace(/[^a-zA-Zа-яА-ЯёЁ]/g, '');
  if (letters && letters === letters.toUpperCase()) {
    return target.toUpperCase();
  }
  return target;
}

export function mapGenderToRu(gender) {
  if (!gender) return '';
  const key = String(gender).trim().toLowerCase();
  return GENDER_RU_MAP[key] || String(gender).trim();
}

export function mapCitizenshipToRu(citizenship) {
  if (!citizenship) return '';
  const trimmed = String(citizenship).trim();
  const hit = CITIZENSHIP_RU_MAP[trimmed.toLowerCase()];
  if (hit) {
    return matchCasing(trimmed, hit);
  }
  // Preserve original value if not present in the predefined dictionary
  return trimmed;
}

export function mapKnownPlaceToRu(place) {
  if (!place) return '';
  const trimmed = String(place).trim();
  const parts = trimmed.split(',').map((segment) => {
    const seg = segment.trim();
    const hit = COMMON_PLACES_RU_MAP[seg.toLowerCase()];
    return hit ? matchCasing(seg, hit) : seg;
  });
  return parts.join(', ');
}

/**
 * Default free local dictionary provider:
 * - Preserves original personal names, passport numbers, notification numbers, and dates verbatim.
 * - Maps gender and common citizenship values using predefined Russian dictionaries.
 * - Preserves manual Russian edits for free-text fields (placeOfBirth, residenceAddress).
 */
export const dictionaryProvider = {
  id: 'dictionary',

  isConfigured() {
    return true;
  },

  async translateFields({ personalDetails = {}, existingRu = {} } = {}) {
    const originalFullName = (personalDetails.fullName || '').trim();
    const originalPlace = (personalDetails.placeOfBirth || '').trim();
    const originalAddress = (personalDetails.residenceAddress || '').trim();

    // Preserve manual Russian edits for free-text fields when already entered by admin
    const manualPlace = (existingRu?.placeOfBirth || '').trim();
    const manualAddress = (existingRu?.residenceAddress || '').trim();

    return {
      // Requirement 6: Preserve original personal name without altering it
      fullName: originalFullName,
      // Requirement 5: Predefined Russian mappings for gender & common citizenship values
      gender: mapGenderToRu(personalDetails.gender),
      citizenship: mapCitizenshipToRu(personalDetails.citizenship),
      // Requirement 8: Free-text fields allow manual Russian entry/editing
      placeOfBirth: manualPlace || mapKnownPlaceToRu(originalPlace),
      residenceAddress: manualAddress || originalAddress,
    };
  },
};
