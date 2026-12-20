'use client';

import type { DiaryReminder } from './diaryReminderApi';
import { BellRing } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

import { fetchDiaryReminder, saveDiaryReminder } from './diaryReminderApi';

/**
 * The gentle daily diary reminder: off until the user turns it on, at the
 * time they pick. The server skips days already logged and days with an
 * attack going on, and backs off when reminders go unanswered.
 */
export function DiaryReminderSetting() {
  const t = useTranslations('NotificationSettings');
  const [value, setValue] = useState<DiaryReminder | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchDiaryReminder()
      .then((v) => {
        if (!cancelled) {
          setValue(v);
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

  const save = async (next: DiaryReminder) => {
    setBusy(true);
    setError(false);
    try {
      setValue(await saveDiaryReminder(next));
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
            <BellRing className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
            <div className="flex-1">
              <Label htmlFor="diary-reminder-toggle" className="cursor-pointer font-medium">
                {t('diary_reminder_title')}
              </Label>
              <p className="mt-1 text-sm text-muted-foreground">{t('diary_reminder_description')}</p>
            </div>
          </div>
          <Switch
            id="diary-reminder-toggle"
            checked={value?.enabled === true}
            onCheckedChange={enabled => value && void save({ ...value, enabled })}
            disabled={busy || value === null}
          />
        </div>
        {value?.enabled && (
          <div className="mt-4 flex items-center justify-between gap-4 border-t pt-4">
            <Label htmlFor="diary-reminder-time" className="text-sm">{t('diary_reminder_time')}</Label>
            <input
              id="diary-reminder-time"
              type="time"
              step={900}
              value={value.time}
              disabled={busy}
              onChange={(e) => {
                if (/^\d{2}:\d{2}$/.test(e.target.value)) {
                  void save({ ...value, time: e.target.value });
                }
              }}
              className="mc-ring h-10 rounded-md border bg-background px-3 text-sm"
            />
          </div>
        )}
      </div>
      {error && (
        <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive" role="alert">{t('diary_reminder_error')}</div>
      )}
    </div>
  );
}
