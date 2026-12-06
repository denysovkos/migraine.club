/**
 * Re-requests the build files (/assets/) this page loaded before a service
 * worker controlled it, so the worker's cache-first handler stores them.
 * The install cache leaves out every language but English (swBuild.ts), and
 * on the very first visit the page fetched its own language from the
 * network; without this it would not open offline until a second visit.
 */
export async function warmAssetCache(
  entries: Pick<PerformanceResourceTiming, 'name'>[] = performance.getEntriesByType('resource'),
  origin = location.origin,
  get: (url: string) => Promise<unknown> = url => fetch(url),
): Promise<string[]> {
  const urls = [...new Set(entries.map(e => e.name))].filter((name) => {
    try {
      const url = new URL(name);
      return url.origin === origin && url.pathname.startsWith('/assets/');
    } catch {
      return false;
    }
  });
  await Promise.all(urls.map(url => get(url).catch(() => undefined)));
  return urls;
}
