'use client';

import { Pill } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { fetchDoseCheckInEnabled, setDoseCheckInEnabled } from '@/features/quickAdd/acuteMedsApi';

/**
 * The switch for the "did it help?" push sent about 2 hours after an acute
 * dose. On unless the user turns it off.
 */
export function DoseCheckInSetting() {
  const t = useTranslations('NotificationSettings');
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchDoseCheckInEnabled()
      .then((value) => {
        if (!cancelled) {
          setEnabled(value);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setBusy(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const toggle = async (value: boolean) => {
    setBusy(true);
    setError(false);
    try {
      setEnabled(await setDoseCheckInEnabled(value));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="rounded-lg border bg-card p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <Pill className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
            <div className="flex-1">
              <Label htmlFor="dose-checkin-toggle" className="cursor-pointer font-medium">
                {t('dose_checkin_title')}
              </Label>
              <p className="mt-1 text-sm text-muted-foreground">{t('dose_checkin_description')}</p>
            </div>
          </div>
          <Switch
            id="dose-checkin-toggle"
            checked={enabled === true}
            onCheckedChange={value => void toggle(value)}
            disabled={busy || enabled === null}
          />
        </div>
      </div>
      {error && (
        <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">{t('dose_checkin_error')}</div>
      )}
    </div>
  );
}
