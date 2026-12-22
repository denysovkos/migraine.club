/**
 * IndexNow (indexnow.org) tells Bing, Yandex and others which pages changed.
 * The key is public by design: serving public/<key>.txt proves the site is ours.
 */
export const INDEXNOW_KEY = '69619a03f0980068a92aa3ec887224b3';

const ENDPOINT = 'https://api.indexnow.org/indexnow';

// Two days, so a late or skipped daily run does not lose a change.
const WINDOW_MS = 2 * 24 * 60 * 60 * 1000;

type Options = { now: Date; all?: boolean };
type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

/** The sitemap's pages on siteUrl that changed recently, or all of them. */
export function selectUrls(sitemap: string, siteUrl: string, { now, all }: Options): string[] {
  const { host } = new URL(siteUrl);
  return [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].flatMap(([, entry = '']) => {
    const loc = /<loc>([^<]+)<\/loc>/.exec(entry)?.[1]?.trim().replaceAll('&amp;', '&');
    const lastmod = /<lastmod>([^<]+)<\/lastmod>/.exec(entry)?.[1];
    if (!loc || new URL(loc).host !== host) {
      return [];
    }
    const recent = lastmod !== undefined && now.getTime() - Date.parse(lastmod) <= WINDOW_MS;
    return all || recent ? [loc] : [];
  });
}

async function text(fetchFn: Fetch, url: string): Promise<string> {
  const res = await fetchFn(url);
  if (!res.ok) {
    throw new Error(`GET ${url}: ${res.status}`);
  }
  return res.text();
}

/** Submits the live sitemap's changed pages; returns how many were sent. */
export async function submitSitemap(siteUrl: string, fetchFn: Fetch, options: Options): Promise<number> {
  const urlList = selectUrls(await text(fetchFn, `${siteUrl}/sitemap.xml`), siteUrl, options);
  if (urlList.length === 0) {
    return 0;
  }
  if ((await text(fetchFn, `${siteUrl}/${INDEXNOW_KEY}.txt`)).trim() !== INDEXNOW_KEY) {
    throw new Error('The live key file does not match; is this build deployed?');
  }
  const res = await fetchFn(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(siteUrl).host, key: INDEXNOW_KEY, urlList }),
  });
  if (res.status !== 200 && res.status !== 202) {
    throw new Error(`IndexNow answered ${res.status}`);
  }
  return urlList.length;
}
