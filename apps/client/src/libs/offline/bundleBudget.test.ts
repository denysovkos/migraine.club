import { describe, expect, it } from 'vitest';

import { BUNDLE_BUDGET, initialFiles, overBudget } from './bundleBudget';

describe('initialFiles', () => {
  it('lists the scripts, preloads and styles the page shell loads before anything else', () => {
    const html = `<script type="module" crossorigin src="/assets/index-a.js"></script>
      <link rel="modulepreload" crossorigin href="/assets/react-b.js">
      <link rel="stylesheet" crossorigin href="/assets/index-c.css">
      <link rel="icon" href="/favicon.ico">`;

    expect(initialFiles(html)).toEqual(['/assets/index-a.js', '/assets/react-b.js', '/assets/index-c.css']);
  });
});

describe('overBudget', () => {
  it('passes within the budget', () => {
    expect(overBudget({ initialKb: 150, precacheKb: 900 })).toEqual([]);
  });

  it('names each limit that is exceeded, with the numbers', () => {
    expect(overBudget({ initialKb: BUNDLE_BUDGET.initialKb + 1, precacheKb: BUNDLE_BUDGET.precacheKb + 10 })).toEqual([
      `first load: ${BUNDLE_BUDGET.initialKb + 1} KB > ${BUNDLE_BUDGET.initialKb} KB (Brotli)`,
      `offline cache: ${BUNDLE_BUDGET.precacheKb + 10} KB > ${BUNDLE_BUDGET.precacheKb} KB (Brotli)`,
    ]);
  });
});
