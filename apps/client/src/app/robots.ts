import type { MetadataRoute } from 'next';

import { AllLocales, AppConfig } from '@/utils/AppConfig';
import { getBaseUrl } from '@/utils/Helpers';

// App surfaces behind sign-in or for signed-in use only (routes.json), in
// every locale: the default locale has no prefix, the others do.
const APP_PATHS = ['/dashboard', '/onboarding', '/quick/'];

/**
 * AI crawlers are named so the policy is a decision, not a default: they may
 * read the same public pages as everyone else. To turn one group away, give
 * its rule `disallow: '/'`.
 */
// Fetch pages to answer a question or to cite them in an AI search result.
export const AI_SEARCH_CRAWLERS = ['OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'DuckAssistBot', 'MistralAI-User'];
// Collect pages to train models.
export const AI_TRAINING_CRAWLERS = ['GPTBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'meta-externalagent', 'Amazonbot', 'Bytespider'];

export default function robots(): MetadataRoute.Robots {
  const localized = AllLocales.flatMap(locale =>
    APP_PATHS.map(p => (locale === AppConfig.defaultLocale ? p : `/${locale}${p}`)),
  );
  // A crawler follows only the group that names it, so each repeats the rules.
  const access = {
    // The blog's posts as JSON: pages ask for them while they render.
    allow: ['/', '/api/blog/'],
    // Keep private and internal surfaces out of search. /monitoring is
    // the Sentry tunnel; /share/ pages are personal report links.
    disallow: ['/api/', ...localized, '/admin', '/monitoring', '/share/'],
  };
  return {
    rules: [
      { userAgent: '*', ...access },
      { userAgent: AI_SEARCH_CRAWLERS, ...access },
      { userAgent: AI_TRAINING_CRAWLERS, ...access },
    ],
    sitemap: `${getBaseUrl()}/sitemap.xml`,
  };
}
