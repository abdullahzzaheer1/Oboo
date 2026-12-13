/**
 * Single source of truth for product branding. Rename the product here (and in the web app's
 * index.html / logo) - nothing else in the codebase hard-codes the name.
 */
export const BRAND = {
  name: 'Oboo',
  wordmark: 'oboo',
  tagline: 'Run your whole business from one calm place.',
  sessionCookie: 'oboo_sid',
  csrfHeader: 'x-oboo-csrf',
} as const;
