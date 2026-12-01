/** Formats a YYYY-MM-DD post date for display, without shifting the day by time zone. */
export function formatPostDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' })
    .format(new Date(`${date}T00:00:00Z`));
}

export const REDDIT_COMMUNITY_URL = 'https://www.reddit.com/r/MigraineClub/';
