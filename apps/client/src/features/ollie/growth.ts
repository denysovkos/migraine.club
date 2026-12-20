/**
 * What Ollie wears as the diary grows: one item per milestone of logged days
 * in total. The total never goes down, so nothing can be lost, and every
 * logged day counts, a migraine day as much as a good one.
 */
export type GrowthItem = 'scarf' | 'flower' | 'hat' | 'star';

export const GROWTH: ReadonlyArray<{ days: number; item: GrowthItem }> = [
  { days: 7, item: 'scarf' },
  { days: 30, item: 'flower' },
  { days: 90, item: 'hat' },
  { days: 365, item: 'star' },
];

/** Every item earned with this many logged days. */
export function growthItems(totalLogged: number): GrowthItem[] {
  return GROWTH.filter(g => totalLogged >= g.days).map(g => g.item);
}

/** The item earned today, when today's entry is the one that reached it. */
export function unlockedToday(totalLogged: number, todayLogged: boolean): { days: number; item: GrowthItem } | null {
  if (!todayLogged) {
    return null;
  }
  return GROWTH.find(g => g.days === totalLogged) ?? null;
}

/** The next item and how many logged days are left to it. */
export function nextGrowth(totalLogged: number): { item: GrowthItem; daysLeft: number } | null {
  const next = GROWTH.find(g => totalLogged < g.days);
  return next ? { item: next.item, daysLeft: next.days - totalLogged } : null;
}
