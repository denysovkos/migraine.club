/**
 * The public, indexable pages in the sitemap (every locale), with the source
 * file whose last commit is the page's lastmod (scripts/sitemap-lastmod.mts).
 * Auth, dashboard, admin, API and share-token pages stay out.
 */
export const SITEMAP_PAGES = [
  { pathname: '/', file: 'src/app/[locale]/(unauth)/page.tsx', priority: 1.0 },
  { pathname: '/product', file: 'src/app/[locale]/(unauth)/product/page.tsx', priority: 0.9 },
  { pathname: '/community', file: 'src/app/[locale]/(unauth)/community/page.tsx', priority: 0.8 },
  { pathname: '/mcp', file: 'src/app/[locale]/(unauth)/mcp/page.tsx', priority: 0.8 },
  { pathname: '/install', file: 'src/app/[locale]/(unauth)/install/page.tsx', priority: 0.7 },
  { pathname: '/blog', file: 'src/app/[locale]/(unauth)/blog/page.tsx', priority: 0.6 },
  { pathname: '/help/install-notifications', file: 'src/app/[locale]/(unauth)/help/install-notifications/page.tsx', priority: 0.6 },
  { pathname: '/privacy', file: 'src/app/[locale]/(unauth)/privacy/page.tsx', priority: 0.6 },
  { pathname: '/terms', file: 'src/app/[locale]/(unauth)/terms/page.tsx', priority: 0.6 },
  { pathname: '/impressum', file: 'src/app/[locale]/(unauth)/impressum/page.tsx', priority: 0.3 },
] as const;
