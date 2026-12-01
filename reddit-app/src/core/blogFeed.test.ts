/* eslint-disable @typescript-eslint/no-floating-promises -- node:test describe/it return promises the runner awaits */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  decodeXml,
  parseRssItems,
  pickNextPost,
  redditTitle,
} from './blogFeed.ts';
import type { FeedItem } from './blogFeed.ts';

const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <title>Migraine Club Blog</title>
  <item>
    <title>Sleep &amp; migraine</title>
    <link>https://migraine.club/blog/sleep-and-migraine</link>
    <guid isPermaLink="false">sleep-and-migraine</guid>
    <pubDate>Mon, 07 Dec 2026 00:00:00 GMT</pubDate>
  </item>
  <item>
    <title><![CDATA[Why a diary beats memory]]></title>
    <link>https://migraine.club/blog/diary</link>
    <guid isPermaLink="false">diary</guid>
    <pubDate>Mon, 30 Nov 2026 00:00:00 GMT</pubDate>
  </item>
  <item>
    <title>No link</title>
  </item>
</channel></rss>`;

const day = (d: number) => Date.UTC(2026, 10, d);
const item = (guid: string, d: number): FeedItem => ({
  guid,
  title: guid,
  link: `https://migraine.club/blog/${guid}`,
  publishedAt: day(d),
});

describe('parseRssItems', () => {
  it('parses titles, links, guids and dates and skips broken items', () => {
    const items = parseRssItems(FEED);

    assert.equal(items.length, 2);
    assert.deepEqual(items[0], {
      guid: 'sleep-and-migraine',
      title: 'Sleep & migraine',
      link: 'https://migraine.club/blog/sleep-and-migraine',
      publishedAt: Date.UTC(2026, 11, 7),
    });
    assert.equal(items[1]?.title, 'Why a diary beats memory');
  });

  it('falls back to the link when there is no guid', () => {
    const [only] = parseRssItems(
      '<item><title>T</title><link>https://x.test/a</link></item>'
    );

    assert.equal(only?.guid, 'https://x.test/a');
    assert.equal(only?.publishedAt, 0);
  });
});

describe('decodeXml', () => {
  it('decodes named and numeric entities', () => {
    assert.equal(
      decodeXml('Here&apos;s &#8220;it&#x201D; &amp; more'),
      "Here's “it” & more"
    );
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
