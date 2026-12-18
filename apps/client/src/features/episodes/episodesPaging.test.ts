import { describe, expect, it } from 'vitest';

import { episodeHref, episodesPageHref, parsePage } from './episodesPaging';

describe('episodes paging', () => {
  it('reads ?page= and falls back to the first page', () => {
    expect(parsePage('3')).toBe(3);
    expect(parsePage(null)).toBe(1);
    expect(parsePage('0')).toBe(1);
    expect(parsePage('-2')).toBe(1);
    expect(parsePage('2.5')).toBe(1);
    expect(parsePage('abc')).toBe(1);
    expect(parsePage('99999999')).toBe(1);
  });

  it('builds list and attack links', () => {
    expect(episodesPageHref(1)).toBe('/dashboard/episodes');
    expect(episodesPageHref(0)).toBe('/dashboard/episodes');
    expect(episodesPageHref(4)).toBe('/dashboard/episodes?page=4');
    expect(episodeHref({ id: 12 })).toBe('/dashboard/episodes/12');
  });
});
