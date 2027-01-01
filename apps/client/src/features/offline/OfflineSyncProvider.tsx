'use client';

import { useAuth } from '@clerk/nextjs';
import { useEffect } from 'react';
import { flushOutbox, setOutboxUser } from '@/libs/offline/outbox';
import { OfflineSyncIndicator } from './OfflineSyncIndicator';
import { saveAppForOffline, syncConfirmedUser } from './userSwitch';

/**
 * Wires the offline outbox to the signed-in user and replays queued entries
 * whenever the connection comes back or the app returns to the foreground.
 *
 * Offline, Clerk's script can't load, so `useAuth` never reports a user. The
 * last user confirmed online is kept in localStorage for that case; a
 * confirmed sign-out or account switch clears it, along with the service
 * worker's cached pages and API responses and the push subscription of the
 * previous user. Queued
 * entries are kept per user and only ever sent for their owner.
 */
export function OfflineSyncProvider({
  children,
  showIndicator = true,
}: {
  children: React.ReactNode;
  /** Off where the page reports offline saves itself (attack mode keeps the screen calm). */
  showIndicator?: boolean;
}) {
  const { isLoaded, userId } = useAuth();

  useEffect(() => {
    setOutboxUser(syncConfirmedUser(isLoaded, userId));
    void flushOutbox();
    if (isLoaded && userId) {
      void saveAppForOffline();
    }
  }, [isLoaded, userId]);

  useEffect(() => {
    const flush = () => {
      if (navigator.onLine !== false) {
        void flushOutbox();
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        flush();
      }
    };
    window.addEventListener('online', flush);
    document.addEventListener('visibilitychange', onVisible);
    // Safety net for flaky connections where `online` never fires.
    const interval = window.setInterval(flush, 60_000);
    return () => {
      window.removeEventListener('online', flush);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(interval);
    };
  }, []);

  return (
    <>
      {children}
      {showIndicator && <OfflineSyncIndicator />}
    </>
  );
}
