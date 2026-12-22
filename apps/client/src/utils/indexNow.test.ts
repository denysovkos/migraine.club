import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { INDEXNOW_KEY, selectUrls, submitSitemap } from './indexNow';

const SITE = 'https://www.migraine.club';
const NOW = new Date('2026-12-22T06:00:00Z');
const url = (loc: string, lastmod?: string) =>
  `<url>\n<loc>${loc}</loc>\n${lastmod ? `<lastmod>${lastmod}</lastmod>\n` : ''}</url>\n`;
const SITEMAP = `<urlset>${url(`${SITE}/blog/new`, '2026-12-21')}${url(`${SITE}/product`, '2026-12-02T11:17:38+01:00')}${url(`${SITE}/terms`)}${url('https://elsewhere.example/x', '2026-12-21')}</urlset>`;

function fakeFetch(keyBody = `${INDEXNOW_KEY}\n`, status = 200) {
  return vi.fn(async (input: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      return new Response(null, { status });
    }
    return new Response(input.endsWith('.txt') ? keyBody : SITEMAP);
  });
}

describe('indexNow', () => {
  it('ships the key as a file at the site root', () => {
    const file = path.resolve(__dirname, '../../public', `${INDEXNOW_KEY}.txt`);

    expect(readFileSync(file, 'utf8').trim()).toBe(INDEXNOW_KEY);
  });

  it('selects only recently changed pages of the site', () => {
    expect(selectUrls(SITEMAP, SITE, { now: NOW })).toEqual([`${SITE}/blog/new`]);
  });

  it('selects every page of the site when asked for all', () => {
    expect(selectUrls(SITEMAP, SITE, { now: NOW, all: true }))
      .toEqual([`${SITE}/blog/new`, `${SITE}/product`, `${SITE}/terms`]);
  });

  it('unescapes XML entities in addresses', () => {
    expect(selectUrls(url(`${SITE}/a?x=1&amp;y=2`), SITE, { now: NOW, all: true }))
      .toEqual([`${SITE}/a?x=1&y=2`]);
  });

  it('posts the changed pages with the key', async () => {
    const fetchFn = fakeFetch();

    await expect(submitSitemap(SITE, fetchFn, { now: NOW })).resolves.toBe(1);

    const [endpoint, init] = fetchFn.mock.calls.at(-1)!;

    expect(endpoint).toBe('https://api.indexnow.org/indexnow');
    expect(JSON.parse(init!.body as string)).toEqual({
      host: 'www.migraine.club',
      key: INDEXNOW_KEY,
      urlList: [`${SITE}/blog/new`],
    });
  });

  it('posts nothing when nothing changed', async () => {
    const fetchFn = fakeFetch();

    await expect(submitSitemap(SITE, fetchFn, { now: new Date('2027-03-01T00:00:00Z') })).resolves.toBe(0);
    expect(fetchFn.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  });

  it('stops when the live key file does not match', async () => {
    await expect(submitSitemap(SITE, fakeFetch('<!doctype html>'), { now: NOW })).rejects.toThrow('key file');
  });

  it('fails when IndexNow rejects the request', async () => {
    await expect(submitSitemap(SITE, fakeFetch(undefined, 403), { now: NOW })).rejects.toThrow('403');
  });
});
