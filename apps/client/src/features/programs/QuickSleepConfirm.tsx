'use client';

import { useTranslations } from 'next-intl';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { logSleepAdherence } from '@/features/programs/programsApi';
import { showSnackbar } from '@/features/snackbar';

type Status = 'confirm' | 'pending' | 'done' | 'error';

/**
 * Deep-link landing for the morning check-in / wind-down notifications.
 *
 * iOS Safari ignores notification action buttons — users tap the body and
 * arrive here with the choice in the query string (?d=YYYY-MM-DD&v=on_target).
 * The page asks for one tap before saving: a link from any other site can
 * open this URL, so loading it must never write by itself.
 *
 * On Android/desktop the SW handles the action directly via /api/programs/sleep-regularity/log
 * and never opens this route.
 */
export function QuickSleepConfirm() {
  const t = useTranslations('QuickSleep');
  const router = useRouter();
  const params = useSearchParams();
  const date = params.get('d');
  const value = params.get('v');
  const valid = Boolean(date) && (value === 'on_target' || value === 'skip');
  const [status, setStatus] = useState<Status>(valid ? 'confirm' : 'error');

  useEffect(() => {
    if (date && value === 'off_track') {
      // Need actual times: route to the diary. Navigation only, nothing is saved.
      router.replace(`/dashboard/diary?date=${date}`);
    }
  }, [date, value, router]);

  const save = async () => {
    if (!date || !valid) {
      return;
    }
    setStatus('pending');
    try {
      if (value === 'on_target') {
        // Server pulls target from active enrollment when bedTime/wakeTime omitted.
        // Recorder will mark `na` rather than `hit` if no target available — guard here.
        const detailRes = await fetch('/api/programs/sleep-regularity', { cache: 'no-store' });
        const detail = detailRes.ok ? await detailRes.json() : null;
        const target = detail?.activeEnrollment?.targetPayload as
          | { bedTime: string; wakeTime: string } | undefined;
        if (!target) {
          setStatus('error');
          return;
        }
        await logSleepAdherence({ localDate: date, bedTimeLocal: target.bedTime, wakeTimeLocal: target.wakeTime });
      } else {
        await logSleepAdherence({ localDate: date, bedTimeLocal: null, wakeTimeLocal: null });
      }
      showSnackbar({ message: t('saved') });
      setStatus('done');
      setTimeout(() => router.replace('/dashboard'), 800);
    } catch {
      setStatus('error');
    }
  };

  if (value === 'off_track' && date) {
    return <div className="flex min-h-[60vh] items-center justify-center p-6" />;
  }

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6 text-center">
      <div className="space-y-4">
        {status === 'confirm' && (
          <>
            <p className="text-base font-medium">
              {value === 'on_target' ? t('confirm_on_target') : t('confirm_skip')}
            </p>
            <p className="text-sm text-muted-foreground">{date}</p>
            <div className="flex justify-center gap-3">
              <Button onClick={() => void save()}>{t('confirm')}</Button>
              <Button variant="outline" onClick={() => router.replace('/dashboard')}>{t('dismiss')}</Button>
            </div>
          </>
        )}
        {status === 'pending' && <div className="text-sm text-muted-foreground">{t('saving')}</div>}
        {status === 'done' && <div className="text-sm font-medium">{t('saved')}</div>}
        {status === 'error' && (
          <div className="text-sm text-destructive">{t('error_message')}</div>
        )}
      </div>
    </div>
  );
}
