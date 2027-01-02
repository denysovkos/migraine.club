import { AllLocales } from '@/utils/AppConfig';

export const GOOGLE_ANALYTICS_ID = 'G-0QRPP8GE79';
export const GOOGLE_ANALYTICS_SRC = `https://www.googletagmanager.com/gtag/js?id=${GOOGLE_ANALYTICS_ID}`;

/**
 * A second stream linked to the same Google tag in Google's own settings. The
 * script reports to every linked ID, so this one is switched off here.
 */
const UNWANTED_ID = 'G-4BYZ00ETRL';

/**
 * What the public pages may contact while Google's script is on them. The tag
 * also has a Google Ads account linked, which `ga-disable-…` and denied ad
 * consent do not silence, so its requests are blocked by the browser.
 */
const CONNECTIONS = [
  'connect-src \'self\' https://migraine.club https://*.migraine.club https://*.clerk.accounts.dev https://gateway.umami.is https://*.google-analytics.com',
  'img-src \'self\' data: blob: https://img.clerk.com https://*.google-analytics.com',
  'frame-src \'self\'',
].join('; ');

/** The pages Google Analytics may count. Everything else (diary, sign-up, /start, share links) is private. */
const PUBLIC_PAGES = new Set(['/', '/tour', '/product', '/mcp', '/install', '/free-migraine-tracker', '/neurology-appointment-checklist', '/migraine-diary-template', '/blog', '/help/install-notifications', '/privacy', '/terms', '/impressum']);

/** Cookies of Google Analytics, set by its own script or by Cloudflare Zaraz. */
const GOOGLE_COOKIES = /^(?:_ga|_gid|_gcl|cfzs?_google|cfz_zaraz|cf_zaraz)/;

const YEAR_SECONDS = 365 * 24 * 60 * 60;

type AnalyticsWindow = Window & { dataLayer?: unknown[] };

let started = false;
/** A private page was open since the last full page load, so Google stays out until the next one. */
let sawPrivatePage = false;

/** True on the marketing pages and blog posts, with or without a locale prefix. */
export function isPublicPage(pathname: string): boolean {
  const [, first = ''] = pathname.split('/');
  const rest = (AllLocales as readonly string[]).includes(first) ? pathname.slice(first.length + 1) : pathname;
  const path = rest.replace(/\/+$/, '') || '/';
  return PUBLIC_PAGES.has(path) || /^\/blog\/[^/]+$/.test(path);
}

/** The address of a private page (a share link, a diary entry) must not reach Google as the referrer. */
function safeReferrer(): { page_referrer?: string } {
  if (!document.referrer) {
    return {};
  }
  const url = new URL(document.referrer);
  return url.origin === window.location.origin && !isPublicPage(url.pathname) ? { page_referrer: url.origin } : {};
}

/** Real navigation, replaceable in tests. */
export const page = {
  assign: (url: string) => window.location.assign(url),
  replace: (url: string) => window.location.replace(url),
};

/**
 * Turns a step from a public to a private page into a full page load. Google's
 * script follows every in-app navigation and has no dependable off switch
 * (`ga-disable-…` covers one ID, and a Google tag can report to several), so
 * it must not be on the page when a private one opens. Installed before the
 * script, which adds its own wrapper around these methods.
 */
function leaveOnPrivatePages(): void {
  for (const method of ['pushState', 'replaceState'] as const) {
    const original = window.history[method].bind(window.history);
    window.history[method] = (state, title, url) => {
      if (url && !isPublicPage(new URL(url, window.location.href).pathname)) {
        page[method === 'pushState' ? 'assign' : 'replace'](String(url));
        return;
      }
      original(state, title, url);
    };
  }
}

/** Adds a policy on top of the server's. It lasts until the next full page load, as Google's script does. */
function limitConnections(): void {
  const meta = document.createElement('meta');
  meta.httpEquiv = 'Content-Security-Policy';
  meta.content = CONNECTIONS;
  document.head.append(meta);
}

/** Call it for every page shown, so Google never starts after a private one. */
export function noteVisit(pathname: string): void {
  sawPrivatePage ||= !isPublicPage(pathname);
}

/** Whether Google's script may be added: only public pages were open since the last full page load. */
export function mayStartGoogleAnalytics(): boolean {
  return !sawPrivatePage;
}

/** Settings for the script at GOOGLE_ANALYTICS_SRC. Call it only with consent and before the script runs. */
export function startGoogleAnalytics(): void {
  if (started) {
    return;
  }
  started = true;
  leaveOnPrivatePages();
  limitConnections();
  const w = window as AnalyticsWindow;
  Object.assign(w, { [`ga-disable-${UNWANTED_ID}`]: true });
  const dataLayer = (w.dataLayer ??= []);
  // Google's script only accepts the `arguments` object, not an array.
  function gtag(..._args: unknown[]) {
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments);
  }
  gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  // `set` reaches every ID the tag reports to, `config` only the one named.
  gtag('set', {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    cookie_expires: YEAR_SECONDS,
    ...safeReferrer(),
  });
  gtag('js', new Date());
  gtag('config', GOOGLE_ANALYTICS_ID);
}

/** Deletes Google Analytics cookies on this host and on every parent domain. */
export function clearGoogleCookies(): void {
  const names = document.cookie.split(';').map(c => c.split('=')[0]!.trim()).filter(name => GOOGLE_COOKIES.test(name));
  const labels = window.location.hostname.split('.');
  const domains = labels.map((_, i) => `; domain=${labels.slice(i).join('.')}`);
  for (const name of names) {
    for (const domain of ['', ...domains]) {
      document.cookie = `${name}=; path=/; max-age=0${domain}`;
    }
  }
}
