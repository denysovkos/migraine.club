'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { readFirstEntry } from '@/features/firstEntry/firstEntryDraft';

import { fetchIntake, IntakeConsentError } from './intakeApi';

type GateState = 'loading' | 'redirecting' | 'allow';

// A hung status request must never leave the user staring at a spinner.
const GATE_TIMEOUT_MS = 5000;

function isDashboardHome(pathname: string): boolean {
  return /^(?:\/[a-z]{2})?\/dashboard\/?$/.test(pathname);
}

/**
 * Sends a user who has never been through intake to the wizard, once.
 *
 * On the dashboard home, where sign-up lands, two more cases go to onboarding:
 * an attack entered on /start waits to be saved, or health-data consent is
 * missing (the intake status cannot be read without it, so a new account used
 * to skip onboarding on its first visit). Only there: settings, and with them
 * deleting the account, must stay reachable without consent.
 *
 * Fails open: if the status request errors, is malformed, or simply never
 * resolves, the dashboard renders. A flaky endpoint must never lock someone
 * out of their own health log.
 */
export function IntakeGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<GateState>('loading');

  useEffect(() => {
    if (isDashboardHome(pathname) && readFirstEntry()) {
      router.replace('/onboarding');
      return undefined;
    }

    let cancelled = false;
    // Set once the timeout fires so a fetch that resolves afterwards can no
    // longer redirect a user who is already looking at their dashboard.
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      if (!cancelled) {
        setState('allow');
      }
    }, GATE_TIMEOUT_MS);

    fetchIntake()
      .then((dto) => {
        if (cancelled || timedOut) {
          return;
        }
        clearTimeout(timer);
        if (dto.status === 'in_progress') {
          setState('redirecting');
          router.replace('/onboarding');
          return;
        }
        setState('allow');
      })
      .catch((error: unknown) => {
        if (cancelled || timedOut) {
          return;
        }
        clearTimeout(timer);
        if (error instanceof IntakeConsentError && isDashboardHome(pathname)) {
          setState('redirecting');
          router.replace('/onboarding');
          return;
        }
        setState('allow');
      });

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [router, pathname]);

  if (state === 'loading' || state === 'redirecting') {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="size-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return <>{children}</>;
}
