'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

import { rememberConsent } from './consentMemory';

type Step = 'idle' | 'confirm' | 'sending' | 'done' | 'error';

/**
 * Withdraws the health-data consent without deleting the account (GDPR
 * Art. 7(3)). The server then refuses to read or use the health data.
 */
export function WithdrawConsent({ active, onWithdrawn }: { active: boolean; onWithdrawn: () => void | Promise<void> }) {
  const t = useTranslations('PrivacySettings');
  const [step, setStep] = useState<Step>('idle');

  async function withdraw() {
    setStep('sending');
    try {
      const res = await fetch('/api/user/consent?type=health_data', { method: 'DELETE' });
      if (!res.ok) {
        setStep('error');
        return;
      }
      rememberConsent(null);
      setStep('done');
      await onWithdrawn();
    } catch {
      setStep('error');
    }
  }

  if (step === 'done') {
    return <p className="text-sm" role="status">{t('withdraw_consent_done')}</p>;
  }
  if (!active) {
    return null;
  }
  if (step === 'idle') {
    return (
      <Button type="button" variant="outline" size="sm" onClick={() => setStep('confirm')}>
        {t('withdraw_consent_button')}
      </Button>
    );
  }
  return (
    <div className="space-y-3 rounded-lg border p-4">
      <p className="text-sm">{t('withdraw_consent_confirm')}</p>
      {step === 'error' && <p className="text-sm text-destructive" role="alert">{t('withdraw_consent_error')}</p>}
      <div className="flex flex-wrap gap-3">
        <Button type="button" size="sm" onClick={withdraw} disabled={step === 'sending'}>
          {t('withdraw_consent_confirm_button')}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => setStep('idle')} disabled={step === 'sending'}>
          {t('cancel')}
        </Button>
      </div>
    </div>
  );
}
