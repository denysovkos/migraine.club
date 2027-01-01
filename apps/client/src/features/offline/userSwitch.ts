import { rememberConsent } from '@/features/consent/consentMemory';

const LAST_USER_KEY = 'mc-offline-user';

export function readLastUser(): string | null {
  try {
    return window.localStorage.getItem(LAST_USER_KEY);
  } catch {
    return null;
  }
}

function writeLastUser(userId: string | null) {
  try {
    if (userId) {
      window.localStorage.setItem(LAST_USER_KEY, userId);
    } else {
      window.localStorage.removeItem(LAST_USER_KEY);
    }
  } catch {
    // Storage blocked: offline capture then only works while Clerk is loaded.
  }
}

/**
 * Drops what the previous user left on this device: the service worker's
 * cached pages and API responses, and the browser push subscription. The
 * server row for that subscription is bound to the previous user, and the
 * session that could remove it is already gone, so the browser subscription
 * is cancelled instead: the next send gets 410 Gone and the server deletes
 * the row. Without this, the next person at a shared device would receive
 * the previous user's medication and attack notifications.
 */
export async function clearPreviousUser(): Promise<void> {
  if (!('serviceWorker' in navigator)) {
    return;
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    reg.active?.postMessage({ type: 'CLEAR_USER_DATA' });
    const sub = await reg.pushManager?.getSubscription();
    await sub?.unsubscribe();
  } catch {
    // Best effort: a failure here must not break sign-in or sign-out.
  }
}

/**
 * Has the service worker save the dashboard and the reads that open it. The
 * first page loads before the worker controls it, and signing in wipes what
 * was saved, so without this the app could not open offline until a later
 * visit. Costs nothing when they are saved already.
 */
export async function saveAppForOffline(): Promise<void> {
  if (!('serviceWorker' in navigator)) {
    return;
  }
  try {
    (await navigator.serviceWorker.ready).active?.postMessage({ type: 'SAVE_APP' });
  } catch {
    // No worker: the app then needs a connection, as in any browser without one.
  }
}

/**
 * Records the confirmed user and clears the previous user's data on a
 * sign-out or account switch. Returns the user the outbox should use.
 */
export function syncConfirmedUser(isLoaded: boolean, userId: string | null | undefined): string | null {
  const last = readLastUser();
  if (!isLoaded) {
    // Not loaded yet, or can't load while offline: trust the last known user.
    return last;
  }
  const current = userId ?? null;
  if (last && last !== current) {
    rememberConsent(null);
    void clearPreviousUser();
  }
  writeLastUser(current);
  return current;
}
