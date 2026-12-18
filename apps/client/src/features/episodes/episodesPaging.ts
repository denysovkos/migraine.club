// Links and paging for the attacks list.

/** The page of one attack. */
export function episodeHref(episode: { id: number }): string {
  return `/dashboard/episodes/${episode.id}`;
}

export const EPISODES_PATH = '/dashboard/episodes';

/** The list page number in ?page=, 1 for anything that is not a positive whole number. */
export function parsePage(raw: string | null): number {
  if (raw === null || !/^\d{1,6}$/.test(raw)) {
    return 1;
  }
  return Math.max(1, Number(raw));
}

/** The list URL for a page; page 1 is the bare list. */
export function episodesPageHref(page: number): string {
  return page <= 1 ? EPISODES_PATH : `${EPISODES_PATH}?page=${page}`;
}
