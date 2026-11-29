'use client';

import { useEffect, useState } from 'react';

// At most one refetch per path in this time, whatever the worker reports.
const MIN_INTERVAL_MS = 10_000;

/**
 * A number that goes up each time the service worker reports a newer copy
 * of one of these API paths (DATA_UPDATED, see public/sw.js). The worker
 * answers those reads from the device at once and refreshes them in the
 * background; a component that fetches one of them adds this number to its
 * effect's dependencies to fetch it again, and so shows the fresh copy.
 * It goes up at most once in 10 seconds per path, so a read that kept
 * changing could never set off a stream of requests.
 */
export function useDataVersion(...paths: string[]): number {
  const [version, setVersion] = useState(0);
  const key = paths.join('\n');

  useEffect(() => {
    const container = typeof navigator === 'undefined' ? undefined : navigator.serviceWorker;
    if (!container) {
      return undefined;
    }
    const watched = new Set(key.split('\n'));
    const last = new Map<string, number>();
    const onMessage = (event: MessageEvent) => {
      const path = event.data?.path;
      if (event.data?.type !== 'DATA_UPDATED' || !watched.has(path)) {
        return;
      }
      const now = Date.now();
      if (now - (last.get(path) ?? -Infinity) < MIN_INTERVAL_MS) {
        return;
      }
      last.set(path, now);
      setVersion(v => v + 1);
    };
    container.addEventListener('message', onMessage as EventListener);
    return () => container.removeEventListener('message', onMessage as EventListener);
  }, [key]);

  return version;
}
