/**
 * The public, indexable pages in the sitemap (every locale), with the source
 * file whose last commit is the page's lastmod (scripts/sitemap-lastmod.mts).
 * Auth, dashboard, admin, API and share-token pages stay out, and so does the
 * Impressum, which is not indexed. The Go server adds the blog: its index and
 * posts change with the content (internal/service/blog).
 */
export const SITEMAP_PAGES = [
  { pathname: '/', file: 'src/app/[locale]/(unauth)/page.tsx', priority: 1.0 },
  { pathname: '/product', file: 'src/app/[locale]/(unauth)/product/page.tsx', priority: 0.9 },
  { pathname: '/tour', file: 'src/app/[locale]/(unauth)/tour/page.tsx', priority: 0.9 },
  { pathname: '/free-migraine-tracker', file: 'src/app/[locale]/(unauth)/free-migraine-tracker/page.tsx', priority: 0.8 },
  { pathname: '/neurology-appointment-checklist', file: 'src/app/[locale]/(unauth)/neurology-appointment-checklist/page.tsx', priority: 0.8 },
  { pathname: '/migraine-diary-template', file: 'src/app/[locale]/(unauth)/migraine-diary-template/page.tsx', priority: 0.8 },
  { pathname: '/mcp', file: 'src/app/[locale]/(unauth)/mcp/page.tsx', priority: 0.8 },
  { pathname: '/install', file: 'src/app/[locale]/(unauth)/install/page.tsx', priority: 0.7 },
  { pathname: '/help/install-notifications', file: 'src/app/[locale]/(unauth)/help/install-notifications/page.tsx', priority: 0.6 },
  { pathname: '/privacy', file: 'src/app/[locale]/(unauth)/privacy/page.tsx', priority: 0.6 },
  { pathname: '/terms', file: 'src/app/[locale]/(unauth)/terms/page.tsx', priority: 0.6 },
] as const;
