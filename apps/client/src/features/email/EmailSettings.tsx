'use client';

import type { EmailSettingsInput, EmailSettings as Settings, TestEmailResult } from './emailApi';
import { Loader2, Mail, MailWarning } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { AppConfig } from '@/utils/AppConfig';

import { ConsentRequiredError, fetchEmailSettings, saveEmailSettings, sendTestEmail } from './emailApi';

type SaveError = 'save' | 'consent' | null;

/**
 * Email settings: subscribe to the monthly summary email, its language,
 * whether it shows the month's numbers, and a test email. Email is opt-in,
 * so nothing is sent until the user subscribes here.
 */
export function EmailSettings() {
  const t = useTranslations('EmailSettings');
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<SaveError>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestEmailResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchEmailSettings()
      .then(s => !cancelled && setSettings(s))
      .catch(() => !cancelled && setLoadFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  if (loadFailed) {
    return <p className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">{t('load_error')}</p>;
  }
  if (!settings) {
    return <div data-testid="email-settings-loading" className="h-24 animate-pulse rounded-lg bg-muted motion-reduce:animate-none" />;
  }

  const save = async (patch: Partial<EmailSettingsInput>) => {
    setBusy(true);
    setSaveError(null);
    setTestResult(null);
    try {
      setSettings(await saveEmailSettings({
        monthlySummary: settings.monthlySummary,
        locale: settings.locale,
        showNumbers: settings.showNumbers,
        ...patch,
      }));
    } catch (err) {
      setSaveError(err instanceof ConsentRequiredError ? 'consent' : 'save');
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      setTestResult(await sendTestEmail());
    } catch {
      setTestResult('failed');
    } finally {
      setTesting(false);
    }
  };

  const unavailable = !settings.configured || !settings.address;

  return (
    <div className="space-y-4" data-testid="email-settings">
      <p className="text-sm text-muted-foreground">
        {settings.address ? t('address', { address: settings.address }) : t('no_address')}
      </p>

      {settings.suppressed && (
        <div role="alert" className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">
          <MailWarning className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
          <p>{t(settings.suppressedReason === 'complained' ? 'suppressed_complaint' : 'suppressed')}</p>
        </div>
      )}

      {!settings.configured && <p className="text-sm text-muted-foreground">{t('not_configured')}</p>}

      <div className="rounded-lg border bg-card p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <Mail className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
            <div className="flex-1">
              <Label htmlFor="email-monthly-toggle" className="cursor-pointer font-medium">{t('monthly_title')}</Label>
              <p className="mt-1 text-sm text-muted-foreground">{t('monthly_description')}</p>
            </div>
          </div>
          {settings.monthlySummary && (
            <Switch
              id="email-monthly-toggle"
              checked
              onCheckedChange={value => void save({ monthlySummary: value })}
              disabled={busy}
            />
          )}
        </div>

        {!settings.monthlySummary && (
          <Button className="mt-4 min-h-11 rounded-full" onClick={() => void save({ monthlySummary: true })} disabled={busy || unavailable}>
            {busy && <Loader2 className="mr-2 size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
            {t('subscribe')}
          </Button>
        )}

        {settings.monthlySummary && (
          <div className="mt-4 space-y-4 border-t pt-4">
            <div className="space-y-2">
              <Label htmlFor="email-locale">{t('language_label')}</Label>
              <select
                id="email-locale"
                className="block min-h-11 w-full rounded-md border bg-background px-3 text-sm sm:w-64"
                value={settings.locale ?? ''}
                disabled={busy}
                onChange={e => void save({ locale: e.target.value || null })}
              >
                <option value="">{t('language_app')}</option>
                {AppConfig.locales.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>

            <div className="flex items-start justify-between gap-4">
              <div>
                <Label htmlFor="email-numbers-toggle" className="cursor-pointer font-medium">{t('numbers_title')}</Label>
                <p className="mt-1 text-sm text-muted-foreground">{t('numbers_description')}</p>
              </div>
              <Switch
                id="email-numbers-toggle"
                checked={settings.showNumbers}
                onCheckedChange={value => void save({ showNumbers: value })}
                disabled={busy}
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" className="min-h-11 rounded-full" onClick={() => void test()} disabled={testing || unavailable}>
                {testing && <Loader2 className="mr-2 size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
                {t('test_button')}
              </Button>
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {testResult === 'sent' && t('test_sent')}
                {testResult === 'wait' && t('test_wait')}
                {testResult === 'failed' && t('test_error')}
              </p>
            </div>

            <p className="text-xs text-muted-foreground">{t('subscribed_note')}</p>
          </div>
        )}
      </div>

      {saveError === 'consent' && (
        <p className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
          {t('consent_required')}
          {' '}
          <Link href="/dashboard/settings/privacy" className="font-medium underline">{t('consent_link')}</Link>
        </p>
      )}
      {saveError === 'save' && <p className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">{t('save_error')}</p>}
    </div>
  );
}
