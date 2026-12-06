'use client';

import type { ProgramSettingsDTO } from '@/services/programs/programSettingsService';
import { useTranslations } from 'next-intl';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Switch } from '@/components/ui/switch';

import { fetchProgramSettings, updateProgramSettings } from './programsApi';

type NotifKey = 'windDown' | 'morningCheckIn' | 'onsetNudge' | 'weeklyDigest';

export function ProgramSettingsForm() {
  const t = useTranslations('ProgramSettings');
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notifs, setNotifs] = useState<ProgramSettingsDTO['notificationsConfig']>({});
  const [savingNotif, setSavingNotif] = useState<NotifKey | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    fetchProgramSettings()
      .then((s) => {
        if (mounted) {
          setEnabled(s.enabled);
          setNotifs(s.notificationsConfig ?? {});
        }
      })
      .catch(() => {
        if (mounted) {
          setError(t('load_error'));
        }
      })
      .finally(() => {
        if (mounted) {
          setLoading(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, [t]);

  async function toggleNotif(key: NotifKey, next: boolean) {
    try {
      setSavingNotif(key);
      const merged = { ...notifs, [key]: next };
      await updateProgramSettings({ notificationsConfig: merged });
      setNotifs(merged);
    } catch {
      setError(t('save_error'));
    } finally {
      setSavingNotif(null);
    }
  }

  if (loading) {
    return (
      <div className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">{t('loading')}</div>
    );
  }

  const notifRows: { key: NotifKey; titleKey: string; hintKey: string }[] = [
    { key: 'windDown', titleKey: 'notif_wind_down_title', hintKey: 'notif_wind_down_hint' },
    { key: 'morningCheckIn', titleKey: 'notif_morning_title', hintKey: 'notif_morning_hint' },
    { key: 'onsetNudge', titleKey: 'notif_onset_title', hintKey: 'notif_onset_hint' },
    { key: 'weeklyDigest', titleKey: 'notif_weekly_title', hintKey: 'notif_weekly_hint' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-lg border bg-card p-4">
        <div>
          <div className="text-sm font-medium">{t('module_enabled_title')}</div>
          <div className="mt-1 text-xs text-muted-foreground">{t('module_enabled_hint')}</div>
        </div>
        <Switch
          checked={enabled}
          disabled={saving}
          onCheckedChange={async (next) => {
            try {
              setSaving(true);
              setError(null);
              await updateProgramSettings({ enabled: next });
              setEnabled(next);
            } catch {
              setError(t('save_error'));
            } finally {
              setSaving(false);
            }
          }}
        />
      </div>

      {enabled && (
        <Link
          href="/dashboard/programs"
          className="flex items-center justify-between gap-3 rounded-lg border bg-card p-4 transition-colors hover:bg-muted/50"
        >
          <span>
            <span className="block text-sm font-medium">{t('manage_title')}</span>
            <span className="mt-1 block text-xs text-muted-foreground">{t('manage_hint')}</span>
          </span>
          <span className="shrink-0 text-sm font-medium text-primary">{t('manage_cta')}</span>
        </Link>
      )}

      {enabled && (
        <div className="rounded-lg border bg-card p-4">
          <div className="text-sm font-medium">{t('notifications_title')}</div>
          <div className="mt-1 text-xs text-muted-foreground">{t('notifications_hint')}</div>
          <ul className="mt-3 divide-y">
            {notifRows.map(row => (
              <li key={row.key} className="flex items-center justify-between gap-3 py-2">
                <div>
                  <div className="text-sm">{t(row.titleKey as never)}</div>
                  <div className="text-xs text-muted-foreground">{t(row.hintKey as never)}</div>
                </div>
                <Switch
                  checked={Boolean(notifs?.[row.key])}
                  disabled={savingNotif === row.key}
                  onCheckedChange={next => toggleNotif(row.key, next)}
                />
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}
    </div>
  );
}
