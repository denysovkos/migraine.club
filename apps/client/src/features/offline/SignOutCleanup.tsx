'use client';

import { useAuth } from '@clerk/nextjs';
import { useEffect } from 'react';
import { readFirstEntry } from '@/features/firstEntry/firstEntryDraft';
import { syncConfirmedUser } from './userSwitch';

/**
 * Clears the previous user's cached data and push subscription when a
 * sign-out or account switch is seen on a page without the offline outbox
 * (the marketing pages, where the navbar also offers sign-out).
 */
export function SignOutCleanup() {
  const { isLoaded, userId } = useAuth();
  useEffect(() => {
    syncConfirmedUser(isLoaded, userId);
  }, [isLoaded, userId]);
  useEffect(() => {
    // Reading an expired pre-sign-up entry deletes it.
    readFirstEntry();
  }, []);
  return null;
}
