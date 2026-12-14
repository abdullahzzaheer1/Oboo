/**
 * Single source of truth for product branding. Rename the product here (and in the web app's
 * index.html, the logo and the homepage drawings in pages/landing/art) - nothing else hard-codes the name.
 */
export const BRAND = {
  name: 'Oboo',
  tagline: 'Run your whole business from one calm place.',
  sessionCookie: 'oboo_sid',
  csrfHeader: 'x-oboo-csrf',
} as const;
