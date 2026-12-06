'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { warmAssetCache } from '@/libs/offline/warmAssetCache';

const UPDATE_CHECK_MS = 60 * 60 * 1000;

/**
 * Registers the service worker (public/sw.js) and handles its updates.
 *
 * A new version installs in the background and then waits. The app offers
 * it ("Update now") rather than switching mid-session, because the running
 * page may still need files only the old version has. Accepted, the new
 * worker takes over and the page reloads once; put off, it starts with the
 * next launch, when no window of the old version is open.
 *
 * The worker also posts SESSION_ENDED when refreshing a cached page shows
 * the user is signed out: the page reloads and the server sends it to sign-in.
 */
export function ServiceWorkerRegister() {
  const t = useTranslations('AppUpdate');
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const acceptedRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return undefined;
    }
    const container = navigator.serviceWorker;
    let updateInterval: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;
    let registration: ServiceWorkerRegistration | null = null;
    let installing: ServiceWorker | null = null;

    const offer = (worker: ServiceWorker | null) => {
      // No controller: this is the first install, nothing to replace.
      if (worker && container.controller && !cancelled) {
        setWaiting(worker);
      }
    };

    // The page started without a worker: once the first one takes over,
    // hand it the files this page already loaded (warmAssetCache).
    let firstInstall = !container.controller;
    const onControllerChange = () => {
      if (acceptedRef.current) {
        acceptedRef.current = false;
        window.location.reload();
        return;
      }
      if (firstInstall && container.controller) {
        firstInstall = false;
        warmAssetCache().catch(() => {});
      }
    };
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'SESSION_ENDED') {
        window.location.reload();
      }
    };
    container.addEventListener('controllerchange', onControllerChange);
    container.addEventListener('message', onMessage);

    const onStateChange = () => {
      if (installing?.state === 'installed') {
        offer(installing);
      }
    };
    const onUpdateFound = () => {
      installing?.removeEventListener('statechange', onStateChange);
      installing = registration?.installing ?? null;
      installing?.addEventListener('statechange', onStateChange);
    };

    const register = async () => {
      try {
        registration = await container.register('/sw.js', { scope: '/', updateViaCache: 'none' });
        offer(registration.waiting);
        registration.addEventListener('updatefound', onUpdateFound);
        updateInterval = setInterval(() => {
          registration?.update().catch(() => {});
        }, UPDATE_CHECK_MS);
      } catch (error) {
        if (process.env.NODE_ENV === 'development') {
          console.error('[PWA] Service worker registration failed:', error);
        }
      }
    };

    if (document.readyState === 'complete') {
      register();
    } else {
      window.addEventListener('load', register, { once: true });
    }

    return () => {
      cancelled = true;
      if (updateInterval) {
        clearInterval(updateInterval);
      }
      window.removeEventListener('load', register);
      registration?.removeEventListener('updatefound', onUpdateFound);
      installing?.removeEventListener('statechange', onStateChange);
      container.removeEventListener('controllerchange', onControllerChange);
      container.removeEventListener('message', onMessage);
    };
  }, []);

  if (!waiting) {
    return null;
  }

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl border bg-background p-3 shadow-lg"
    >
      <p className="flex-1 text-sm">{t('ready')}</p>
      <Button variant="ghost" size="sm" onClick={() => setWaiting(null)}>
        {t('later')}
      </Button>
      <Button
        size="sm"
        onClick={() => {
          acceptedRef.current = true;
          waiting.postMessage({ type: 'SKIP_WAITING' });
        }}
      >
        {t('reload')}
      </Button>
    </div>
  );
}
