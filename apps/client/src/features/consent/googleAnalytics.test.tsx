import { beforeEach, describe, expect, it, vi } from 'vitest';

type GtagWindow = Window & { dataLayer?: IArguments[] };

const w = window as unknown as GtagWindow;
const { pushState, replaceState } = window.history;

/** A fresh module, as after a full page load. */
async function load(path: string, referrer = '') {
  vi.resetModules();
  delete w.dataLayer;
  Object.assign(window.history, { pushState, replaceState });
  window.history.replaceState(null, '', path);
  vi.spyOn(document, 'referrer', 'get').mockReturnValue(referrer);
  return import('./googleAnalytics');
}

function settings() {
  return w.dataLayer!.map(a => Array.from(a)).find(a => a[0] === 'set')![1] as Record<string, unknown>;
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('isPublicPage', () => {
  it.each(['/', '/de', '/uk/', '/product', '/tour', '/de/tour', '/free-migraine-tracker', '/uk/neurology-appointment-checklist', '/de/migraine-diary-template', '/fr/blog', '/blog/some-post', '/de/blog/some-post', '/impressum'])('%s is public', async (path) => {
    const { isPublicPage } = await load('/');

    expect(isPublicPage(path)).toBe(true);
  });

  it.each(['/dashboard', '/de/dashboard', '/start', '/sign-up', '/sign-in', '/share/abc', '/quick/attack', '/unsubscribe', '/blog/a/b', '/unknown'])('%s is private', async (path) => {
    const { isPublicPage } = await load('/');

    expect(isPublicPage(path)).toBe(false);
  });
});

describe('startGoogleAnalytics', () => {
  it('turns advertising off before the configuration', async () => {
    (await load('/')).startGoogleAnalytics();
    const calls = w.dataLayer!.map(a => Array.from(a));

    expect(calls[0]).toEqual(['consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' }]);
    expect(settings()).toEqual({ allow_google_signals: false, allow_ad_personalization_signals: false, cookie_expires: 31536000 });
  });

  it('keeps the linked second stream and Google Ads out', async () => {
    document.head.replaceChildren();
    (await load('/')).startGoogleAnalytics();

    expect(w).toHaveProperty('ga-disable-G-4BYZ00ETRL', true);
    expect(w).not.toHaveProperty('ga-disable-G-0QRPP8GE79');

    const policy = document.head.querySelector<HTMLMetaElement>('meta[http-equiv="Content-Security-Policy"]')!.content;

    expect(policy).toMatch(/connect-src [^;]*https:\/\/\*\.google-analytics\.com/);
    expect(policy).toMatch(/connect-src [^;]*https:\/\/\*\.migraine\.club/);
    expect(policy).not.toMatch(/googlesyndication|doubleclick|google\.com/);
  });

  it('leaves the document when a private page opens, and only then', async () => {
    const { page, startGoogleAnalytics } = await load('/');
    const assign = vi.spyOn(page, 'assign').mockReturnValue();
    const replace = vi.spyOn(page, 'replace').mockReturnValue();
    startGoogleAnalytics();

    window.history.pushState(null, '', '/product');

    expect(window.location.pathname).toBe('/product');
    expect(assign).not.toHaveBeenCalled();

    window.history.pushState(null, '', '/dashboard?tab=1');
    window.history.replaceState(null, '', '/start');

    expect(assign).toHaveBeenCalledExactlyOnceWith('/dashboard?tab=1');
    expect(replace).toHaveBeenCalledExactlyOnceWith('/start');
    // Google's script never sees the private address.
    expect(window.location.pathname).toBe('/product');
  });

  it('may not start after a private page, until the next full page load', async () => {
    const { mayStartGoogleAnalytics, noteVisit } = await load('/dashboard');
    noteVisit('/dashboard');
    noteVisit('/');

    expect(mayStartGoogleAnalytics()).toBe(false);
    expect((await load('/')).mayStartGoogleAnalytics()).toBe(true);
  });

  it('hides a private page that led here, and keeps other referrers', async () => {
    (await load('/', `${window.location.origin}/share/secret-token`)).startGoogleAnalytics();

    expect(settings().page_referrer).toBe(window.location.origin);

    (await load('/', 'https://www.reddit.com/')).startGoogleAnalytics();

    expect(settings()).not.toHaveProperty('page_referrer');
  });

  it('configures only once', async () => {
    const { startGoogleAnalytics } = await load('/');
    startGoogleAnalytics();
    startGoogleAnalytics();

    expect(w.dataLayer).toHaveLength(4);
  });
});
