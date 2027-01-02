import { useMemo, useSyncExternalStore } from 'react';

const subscribe = () => () => {};

function currentDay(): string {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

/** The day the marketing pages' HTML was rendered (vite.config.ts). */
const buildDay = () => import.meta.env.VITE_BUILD_DAY || currentDay();

/**
 * Today at noon, local time. Marketing pages are rendered at build time, so
 * the first client render repeats the build's day to match that HTML, and the
 * visitor's own day follows at once. Reading the clock while rendering instead
 * makes React discard the page on every day but the day of the build.
 */
export function useToday(): Date {
  const day = useSyncExternalStore(subscribe, currentDay, buildDay);
  return useMemo(() => {
    const [year, month, date] = day.split('-').map(Number);
    return new Date(year!, month! - 1, date!, 12);
  }, [day]);
}
