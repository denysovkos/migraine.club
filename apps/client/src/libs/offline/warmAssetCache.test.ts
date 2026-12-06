import { describe, expect, it, vi } from 'vitest';

import { warmAssetCache } from './warmAssetCache';

describe('warmAssetCache', () => {
  const origin = 'https://migraine.club';

  it('re-requests each same-origin build file once', async () => {
    const get = vi.fn(async () => undefined);
    const urls = await warmAssetCache(
      [
        { name: `${origin}/assets/de-lQJXjTYM.js` },
        { name: `${origin}/assets/de-lQJXjTYM.js` },
        { name: `${origin}/assets/index-AbC.css` },
        { name: `${origin}/api/user/profile` },
        { name: 'https://cdn.example.com/assets/x.js' },
        { name: 'not a url' },
      ],
      origin,
      get,
    );

    expect(urls).toEqual([`${origin}/assets/de-lQJXjTYM.js`, `${origin}/assets/index-AbC.css`]);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('carries on when a request fails', async () => {
    const get = vi.fn(async (url: string) => {
      if (url.endsWith('a.js')) {
        throw new Error('offline');
      }
    });

    await expect(warmAssetCache([{ name: `${origin}/assets/a.js` }, { name: `${origin}/assets/b.js` }], origin, get)).resolves.toHaveLength(2);
    expect(get).toHaveBeenCalledTimes(2);
  });
});
