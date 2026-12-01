/* eslint-disable @typescript-eslint/no-floating-promises -- node:test describe/it return promises the runner awaits */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { parseBundledPosts, pickNextPost, redditTitle } from './blogFeed.ts';
import type { FeedItem } from './blogFeed.ts';

const day = (d: number) => Date.UTC(2026, 10, d);
const item = (guid: string, d: number): FeedItem => ({
  guid,
  title: guid,
  link: `https://www.migraine.club/blog/${guid}`,
  publishedAt: day(d),
});

describe('parseBundledPosts', () => {
  it('reads the bundled posts', () => {
    const items = parseBundledPosts([
      {
        slug: 'diary',
        title: ' Why a diary beats memory ',
        date: '2026-11-30',
        url: 'https://www.migraine.club/blog/diary',
        body: '## Memory\n\nText',
      },
    ]);

    assert.deepEqual(items, [
      {
        guid: 'diary',
        title: 'Why a diary beats memory',
        link: 'https://www.migraine.club/blog/diary',
        publishedAt: day(30),
        body: '## Memory\n\nText',
      },
    ]);
  });

  it('leaves out an empty body, so the post is shared as a link', () => {
    const [only] = parseBundledPosts([
      {
        slug: 'p',
        title: 'P',
        date: '2026-11-30',
        url: 'https://www.migraine.club/blog/p',
        body: ' ',
      },
    ]);

    assert.equal(only?.body, undefined);
  });

  it('drops malformed entries and links to other sites', () => {
    const good = {
      slug: 'ok',
      title: 'OK',
      date: '2026-11-30',
      url: 'https://www.migraine.club/blog/ok',
    };
    const items = parseBundledPosts([
      good,
      { ...good, slug: 'Bad Slug' },
      { ...good, title: ' ' },
      { ...good, date: '30/11/2026' },
      { ...good, url: 'https://evil.example/blog/ok' },
      null,
      'nope',
    ]);

    assert.deepEqual(
      items.map((i) => i.guid),
      ['ok']
    );
  });

  it('treats anything but an array as no posts', () => {
    assert.deepEqual(parseBundledPosts(undefined), []);
    assert.deepEqual(parseBundledPosts({ slug: 'x' }), []);
  });
});

describe('pickNextPost', () => {
  const now = day(30) + 14 * 60 * 60 * 1000;

  it('shares the oldest unshared recent post', () => {
    const next = pickNextPost(
      [item('c', 30), item('b', 23), item('a', 20)],
      new Set(['a']),
      now
    );

    assert.equal(next?.guid, 'b');
  });

  it('waits for future-dated posts', () => {
    assert.equal(
      pickNextPost(
        [{ ...item('later', 30), publishedAt: now + 1 }],
        new Set(),
        now
      ),
      undefined
    );
  });

  it('skips posts older than 14 days and undated posts', () => {
    assert.equal(pickNextPost([item('old', 1)], new Set(), now), undefined);
    assert.equal(
      pickNextPost([{ ...item('x', 30), publishedAt: 0 }], new Set(), now),
      undefined
    );
  });

  it('returns nothing when all are shared', () => {
    assert.equal(pickNextPost([item('c', 30)], new Set(['c']), now), undefined);
  });
});

describe('redditTitle', () => {
  it('collapses whitespace and caps at 300 characters', () => {
    assert.equal(redditTitle('  A \n title '), 'A title');
    assert.equal(redditTitle('x'.repeat(400)).length, 300);
  });
});
