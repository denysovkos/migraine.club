/**
 * The "See the app" tour, in order. Each step has its texts in the Tour
 * namespace and one real screenshot per language in public/app-tour, taken by
 * `npm run tour-shots -w @migraine/e2e`.
 */
export const TOUR_STEPS = ['log', 'details', 'medication', 'insights', 'summary'] as const;
export type TourStep = (typeof TOUR_STEPS)[number];

export const TOUR_SHOT = { width: 390, height: 844 } as const;

export const tourShotPath = (locale: string, step: TourStep) => `/app-tour/${locale}/${step}.webp`;
