'use client';

import { useEffect, useState } from 'react';

/**
 * A number that goes up each time the service worker reports a newer copy
 * of one of these API paths (DATA_UPDATED, see public/sw.js). The worker
 * answers those reads from the device at once and refreshes them in the
 * background; a component that fetches one of them adds this number to its
 * effect's dependencies to fetch it again, and so shows the fresh copy.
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
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'DATA_UPDATED' && watched.has(event.data.path)) {
        setVersion(v => v + 1);
      }
    };
    container.addEventListener('message', onMessage as EventListener);
    return () => container.removeEventListener('message', onMessage as EventListener);
  }, [key]);

  return version;
}
