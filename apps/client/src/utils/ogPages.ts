/**
 * The marketing pages that have their own Open Graph image, and the locale
 * namespace whose meta strings the image is drawn from. The PNGs live at
 * public/og/<page>-<locale>.png (scripts/og-images.mts generates them).
 */
export const OG_PAGES = {
  'home': 'Index',
  'product': 'ProductPage',
  'mcp': 'HelpAiConnector',
  'install': 'InstallPage',
  'blog': 'BlogPage',
  'free-tracker': 'FreeTracker',
  'appointment-checklist': 'AppointmentChecklist',
  'diary-template': 'DiaryTemplate',
} as const;

export type OgPage = keyof typeof OG_PAGES;

export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;
