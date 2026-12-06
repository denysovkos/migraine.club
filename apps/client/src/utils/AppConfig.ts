import type { LocalePrefixMode } from 'next-intl/routing';

import type { PricingPlan } from '@/types/Subscription';
import { BILLING_INTERVAL } from '@/types/Subscription';

const localePrefix: LocalePrefixMode = 'as-needed';

// FIXME: Update this configuration file based on your project information
export const AppConfig = {
  name: 'Migraine Club',
  locales: [
    {
      id: 'en',
      name: 'English',
      flag: '🇬🇧',
    },
    {
      id: 'de',
      name: 'Deutsch',
      flag: '🇩🇪',
    },
    {
      id: 'es',
      name: 'Español',
      flag: '🇪🇸',
    },
    {
      id: 'fr',
      name: 'Français',
      flag: '🇫🇷',
    },
    {
      id: 'it',
      name: 'Italiano',
      flag: '🇮🇹',
    },
    {
      id: 'pl',
      name: 'Polski',
      flag: '🇵🇱',
    },
    {
      id: 'pt',
      name: 'Português (Brasil)',
      flag: '🇧🇷',
    },
    {
      id: 'uk',
      name: 'Українська',
      flag: '🇺🇦',
    },
  ],
  defaultLocale: 'en',
  localePrefix,
};

export const AllLocales = AppConfig.locales.map(locale => locale.id);

export const PLAN_ID = {
  FREE: 'free',
  PREMIUM: 'premium',
  ENTERPRISE: 'enterprise',
} as const;

export const PricingPlanList: Record<string, PricingPlan> = {
  [PLAN_ID.FREE]: {
    id: PLAN_ID.FREE,
    price: 0,
    interval: BILLING_INTERVAL.MONTH,
    testPriceId: '',
    devPriceId: '',
    prodPriceId: '',
    features: {
      teamMember: 2,
      website: 2,
      storage: 2,
      transfer: 2,
    },
  },
  [PLAN_ID.PREMIUM]: {
    id: PLAN_ID.PREMIUM,
    price: 79,
    interval: BILLING_INTERVAL.MONTH,
    testPriceId: 'price_premium_test', // Use for testing
    // FIXME: Update the price ID, you can create it after running `npm run stripe:setup-price`
    devPriceId: 'price_1PNksvKOp3DEwzQlGOXO7YBK',
    prodPriceId: '',
    features: {
      teamMember: 5,
      website: 5,
      storage: 5,
      transfer: 5,
    },
  },
  [PLAN_ID.ENTERPRISE]: {
    id: PLAN_ID.ENTERPRISE,
    price: 199,
    interval: BILLING_INTERVAL.MONTH,
    testPriceId: 'price_enterprise_test', // Use for testing
    // FIXME: Update the price ID, you can create it after running `npm run stripe:setup-price`
    devPriceId: 'price_1PNksvKOp3DEwzQli9IvXzgb',
    prodPriceId: 'price_123',
    features: {
      teamMember: 100,
      website: 100,
      storage: 100,
      transfer: 100,
    },
  },
};
