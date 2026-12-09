/**
 * Modular placeholder adapter for optional future Google Cloud Translation API integration.
 *
 * Currently inactive: the system relies strictly on the free local dictionary provider
 * and manual administrator review, with zero paid APIs or external service calls.
 *
 * To enable Google Cloud Translation API in the future:
 * 1. Install `@google-cloud/translate` and configure `GOOGLE_CLOUD_TRANSLATE_KEY` / ADC.
 * 2. Implement `translateFreeText(text)` inside this adapter.
 * 3. Enforce the project invariant: only translate free-text descriptive fields (such as
 *    residenceAddress and placeOfBirth) and NEVER alter personal names, passport numbers,
 *    notification numbers, or dates.
 */
export const googleCloudProvider = {
  id: 'google-cloud',

  isConfigured() {
    return Boolean(process.env.GOOGLE_CLOUD_TRANSLATE_API_KEY);
  },

  async translateFields({ personalDetails = {}, existingRu = {} } = {}) {
    throw new Error(
      'Google Cloud Translation provider is not enabled in this build. Use the built-in dictionary provider and manual Russian input.'
    );
  },
};
