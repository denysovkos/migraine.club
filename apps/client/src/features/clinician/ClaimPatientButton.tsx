'use client';

import type { ClaimErrorCode } from './clinicianApi';
import { UserPlus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ClaimError, claimSharedPatient, useIsClinician } from './clinicianApi';

/**
 * On a shared report: lets a verified doctor keep the link in their
 * clinician portal. Shows nothing to anyone else, signed out included.
 */
export function ClaimPatientButton({ token, pin = null }: { token: string; pin?: string | null }) {
  const t = useTranslations('ClinicianPortal');
  const isClinician = useIsClinician();
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<ClaimErrorCode | null>(null);

  if (!isClinician) {
    return null;
  }

  async function claim() {
    setState('busy');
    setError(null);
    try {
      await claimSharedPatient(token, pin);
      setState('done');
    } catch (e: unknown) {
      setError(e instanceof ClaimError ? e.code : 'FAILED');
      setState('idle');
    }
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4 text-sm" data-testid="claim-patient">
      {state === 'done'
        ? (
            <>
              <span role="status">{t('claim_done')}</span>
              <Link href="/dashboard/clinician" className="font-medium underline underline-offset-4">
                {t('open_portal')}
              </Link>
            </>
          )
        : (
            <>
              <span className="min-w-0 flex-1 text-muted-foreground">{t('claim_hint')}</span>
              <Button type="button" size="sm" onClick={claim} disabled={state === 'busy'}>
                <UserPlus className="mr-2 size-4" aria-hidden />
                {t('claim_button')}
              </Button>
            </>
          )}
      {error && (
        <p role="alert" className="w-full text-destructive">{t(`claim_error_${error}`)}</p>
      )}
    </div>
  );
}
