/* eslint-disable @typescript-eslint/no-floating-promises -- node:test describe/it return promises the runner awaits */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildPosts, livePosts, redditBody } from './blogPosts.ts';

const post = (title: string, date: string) =>
  `---\ntitle: ${title}\ndate: ${date}\ndescription: About ${title}\n---\n\nBody\n`;

const footer = (url: string) =>
  `\n\n---\n\n*Originally published on [migraine.club](${url}). This is general information, not medical advice. Talk to your doctor before changing your treatment.*`;

const now = new Date('2026-12-01T14:00:00Z');

describe('buildPosts', () => {
  it('keeps recent and future English posts, oldest first, with www URLs', () => {
    const posts = buildPosts(
      [
        { name: 'README.md', content: '# Blog content' },
        { name: 'next-week.md', content: post('Next week', '2026-12-07') },
        { name: 'diary.md', content: post('"Diary: why"', '2026-11-30') },
        { name: 'diary.fr.md', content: post('Journal', '2026-11-30') },
        { name: 'ancient.md', content: post('Ancient', '2026-10-01') },
      ],
      now
    );

    assert.deepEqual(posts, [
      {
        slug: 'diary',
        title: 'Diary: why',
        date: '2026-11-30',
        url: 'https://www.migraine.club/blog/diary',
        body: `Body${footer('https://www.migraine.club/blog/diary')}`,
      },
      {
        slug: 'next-week',
        title: 'Next week',
        date: '2026-12-07',
        url: 'https://www.migraine.club/blog/next-week',
        body: `Body${footer('https://www.migraine.club/blog/next-week')}`,
      },
    ]);
    assert.deepEqual(
      livePosts(posts, now).map((p) => p.slug),
      ['diary']
    );
  });

  it('fails on a post without a usable date', () => {
    assert.throws(
      () =>
        buildPosts([{ name: 'x.md', content: post('X', '30/11/2026') }], now),
      /x\.md: frontmatter needs title and date/
    );
  });
});

describe('redditBody', () => {
  it('makes site links absolute and leaves other links alone', () => {
    const body = redditBody(
      'See [our diary](/product), [r/MigraineClub](https://www.reddit.com/r/MigraineClub/) and [cdn](//cdn.test/x).',
      'https://www.migraine.club/blog/p'
    );

    assert.ok(
      body.startsWith(
        'See [our diary](https://www.migraine.club/product), [r/MigraineClub](https://www.reddit.com/r/MigraineClub/) and [cdn](//cdn.test/x).'
      )
    );
    assert.ok(
      body.endsWith(
        '*Originally published on [migraine.club](https://www.migraine.club/blog/p). This is general information, not medical advice. Talk to your doctor before changing your treatment.*'
      )
    );
  });
});
