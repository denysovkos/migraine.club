/**
 * How much the app may weigh, as the browser receives it (Brotli):
 * - first load: what the page shell loads before anything else, on every
 *   first visit and on every visit without a service worker;
 * - offline cache: every file the service worker caches on install.
 * Measured on 2026-11-29 at 157 KB and 994 KB. scripts/bundle-budget.mts
 * fails the build past these.
 */
export const BUNDLE_BUDGET = { initialKb: 180, precacheKb: 1200 };

export function initialFiles(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/<(script|link)\b[^>]*>/g)) {
    const tag = m[0];
    const isModule = m[1] === 'script' && /type="module"/.test(tag);
    const isPreload = /rel="(?:modulepreload|stylesheet)"/.test(tag);
    const url = /(?:src|href)="(\/assets\/[^"]+)"/.exec(tag)?.[1];
    if (url && (isModule || isPreload)) {
      out.push(url);
    }
  }
  return out;
}

export function overBudget(sizes: { initialKb: number; precacheKb: number }, budget = BUNDLE_BUDGET): string[] {
  const out: string[] = [];
  if (sizes.initialKb > budget.initialKb) {
    out.push(`first load: ${sizes.initialKb} KB > ${budget.initialKb} KB (Brotli)`);
  }
  if (sizes.precacheKb > budget.precacheKb) {
    out.push(`offline cache: ${sizes.precacheKb} KB > ${budget.precacheKb} KB (Brotli)`);
  }
  return out;
}
