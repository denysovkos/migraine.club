'use client';

import type { FirstEntry } from './firstEntryDraft';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { fetchIntake } from '@/features/intake/intakeApi';
import { IntakeWizard } from '@/features/intake/IntakeWizard';

import { hasNoAttacks } from './firstEntryApi';
import { readFirstEntry } from './firstEntryDraft';
import { FirstEntryStep } from './FirstEntryStep';

type Phase = 'loading' | 'entry' | 'intake';

/**
 * Onboarding after consent: the first attack, then the baseline questions.
 *
 * Someone with an entry waiting from /start always sees it. Without one, only
 * a new account is asked: intake untouched and no attack logged yet. Anything
 * that cannot be read goes straight to the questions.
 */
export function OnboardingFlow() {
  const router = useRouter();
  const [waiting] = useState<FirstEntry | null>(() => readFirstEntry());
  const [phase, setPhase] = useState<Phase>(waiting ? 'entry' : 'loading');

  useEffect(() => {
    if (waiting) {
      return undefined;
    }
    let cancelled = false;
    const decide = async (): Promise<Phase> => {
      const intake = await fetchIntake().catch(() => null);
      const isNew = intake?.status === 'in_progress' && intake.currentStep === 0;
      return isNew && await hasNoAttacks() ? 'entry' : 'intake';
    };
    void decide().then((next) => {
      if (!cancelled) {
        setPhase(next);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [waiting]);

  const afterEntry = async () => {
    // An existing account that came through /start has its baseline already.
    const intake = waiting ? await fetchIntake().catch(() => null) : null;
    if (intake && intake.status !== 'in_progress') {
      router.replace('/dashboard');
      return;
    }
    setPhase('intake');
  };

  if (phase === 'loading') {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="size-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }
  return phase === 'entry'
    ? <FirstEntryStep waiting={waiting} onDone={() => void afterEntry()} />
    : <IntakeWizard />;
}
