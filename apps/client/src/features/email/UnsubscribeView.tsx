'use client';

import type { UnsubscribeResult } from './emailApi';
import { Loader2, MailCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

import { unsubscribe } from './emailApi';

const SETTINGS = '/dashboard/settings/notifications';

/**
 * Unsubscribes from the monthly summary email with the signed token in the
 * link. It asks first, so a mail scanner that opens the link changes nothing.
 */
export function UnsubscribeView() {
  const t = useTranslations('Unsubscribe');
  const token = useSearchParams().get('token') ?? '';
  const [result, setResult] = useState<UnsubscribeResult | null>(token ? null : 'invalid');
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      setResult(await unsubscribe(token));
    } catch {
      setResult('failed');
    } finally {
      setBusy(false);
    }
  };

  const settingsLink = (
    <Link href={SETTINGS} className="font-medium text-primary underline-offset-4 hover:underline">{t('settings_link')}</Link>
  );

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col justify-center px-6 py-16">
      {result === 'done'
        ? (
            <div role="status" data-testid="unsubscribe-done">
              <MailCheck className="mb-4 size-8 text-primary" aria-hidden />
              <h1 className="font-serif text-3xl">{t('done_title')}</h1>
              <p className="mt-3 text-muted-foreground">{t('done_text')}</p>
              <p className="mt-6">{settingsLink}</p>
            </div>
          )
        : result === 'invalid'
          ? (
              <div role="alert" data-testid="unsubscribe-invalid">
                <h1 className="font-serif text-3xl">{t('title')}</h1>
                <p className="mt-3 text-muted-foreground">{t('invalid')}</p>
                <p className="mt-6">{settingsLink}</p>
              </div>
            )
          : (
              <div>
                <h1 className="font-serif text-3xl">{t('title')}</h1>
                <p className="mt-3 text-muted-foreground">{t('description')}</p>
                <Button className="mt-6 min-h-11 rounded-full px-6" onClick={() => void confirm()} disabled={busy}>
                  {busy && <Loader2 className="mr-2 size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
                  {t('confirm')}
                </Button>
                {result === 'failed' && <p role="alert" className="mt-4 text-sm text-destructive">{t('error')}</p>}
              </div>
            )}
    </main>
  );
}
