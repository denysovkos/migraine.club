'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/buttonVariants';

/**
 * Shown when the consent could not be checked and this device never saw it
 * confirmed. Not the consent form: that can't be saved without a connection,
 * and the person may have agreed long ago.
 */
export function ConsentUnknown({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('ConsentUnknown');
  return (
    <div className="mx-auto max-w-lg space-y-4 rounded-xl border bg-card p-6" role="status">
      <h2 className="text-xl font-semibold">{t('title')}</h2>
      <p className="text-sm text-muted-foreground">{t('text')}</p>
      <div className="flex flex-wrap gap-3">
        <Link href="/quick/attack" className={buttonVariants()}>{t('attack_mode')}</Link>
        <Button variant="outline" onClick={onRetry}>{t('retry')}</Button>
      </div>
    </div>
  );
}
