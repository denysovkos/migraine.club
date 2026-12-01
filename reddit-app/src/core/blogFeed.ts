/**
 * Pure helpers for sharing migraine.club blog posts to Reddit.
 * No Devvit imports here, so this file runs under `node --test`.
 */

export type FeedItem = {
  /** Stable id: the post slug. */
  guid: string;
  title: string;
  link: string;
  /** Milliseconds since epoch; 0 if missing. */
  publishedAt: number;
};

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

export function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
      if (code.startsWith('#x') || code.startsWith('#X')) {
        return String.fromCodePoint(parseInt(code.slice(2), 16));
      }
      if (code.startsWith('#')) {
        return String.fromCodePoint(parseInt(code.slice(1), 10));
      }
      return ENTITIES[code.toLowerCase()] ?? whole;
    })
    .trim();
}

function tag(block: string, name: string): string | undefined {
  const match = new RegExp(
    `<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`,
    'i'
  ).exec(block);
  return match ? decodeXml(match[1] ?? '') : undefined;
}

/** Parses the RSS 2.0 items of the blog feed. Items without a title or http(s) link are skipped. */
export function parseRssItems(xml: string): FeedItem[] {
  const items: FeedItem[] = [];
  for (const match of xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)) {
    const block = match[1] ?? '';
    const title = tag(block, 'title');
    const link = tag(block, 'link');
    if (!title || !link || !/^https?:\/\//.test(link)) {
      continue;
    }
    const guid = tag(block, 'guid') || link;
    const pubDate = tag(block, 'pubDate');
    const publishedAt = pubDate ? Date.parse(pubDate) : NaN;
    items.push({
      guid,
      title,
      link,
      publishedAt: Number.isNaN(publishedAt) ? 0 : publishedAt,
    });
  }
  return items;
}

/** Posts older than this are never shared, so installing late doesn't dump the archive. */
export const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Picks the post to share now: not yet shared, published within MAX_AGE_MS,
 * oldest first. One per run, so several new posts go out one a day.
 */
export function pickNextPost(
  items: FeedItem[],
  alreadyShared: Set<string>,
  now: number
): FeedItem | undefined {
  return [...items]
    .filter((item) => !alreadyShared.has(item.guid))
    .filter(
      (item) => item.publishedAt > 0 && now - item.publishedAt <= MAX_AGE_MS
    )
    .sort(
      (a, b) => a.publishedAt - b.publishedAt || a.guid.localeCompare(b.guid)
    )[0];
}

/** Reddit titles are capped at 300 characters. */
export function redditTitle(title: string): string {
  const clean = title.replace(/\s+/g, ' ').trim();
  return clean.length <= 300 ? clean : `${clean.slice(0, 299)}…`;
}
