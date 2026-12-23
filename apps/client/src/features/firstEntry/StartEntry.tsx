'use client';

import type { FirstEntryInput } from './firstEntryDraft';

import { useAuth } from '@clerk/nextjs';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { createFirstEntry, storeFirstEntry } from './firstEntryDraft';
import { FirstEntryForm } from './FirstEntryForm';

/**
 * The first attack, entered before sign-up. It is kept in this browser and
 * offered for saving once the person has an account and has consented.
 */
export function StartEntry() {
  const t = useTranslations('FirstEntry');
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const [blocked, setBlocked] = useState(false);

  const keep = (input: FirstEntryInput) => {
    if (!storeFirstEntry(createFirstEntry(input))) {
      setBlocked(true);
      return;
    }
    router.push(isSignedIn ? '/onboarding' : '/sign-up');
  };

  return (
    <div className="space-y-6">
      <FirstEntryForm submitLabel={t('continue')} submitClassName="mk-pill mk-pill-primary w-full" onSubmit={keep} />
      {blocked && <p role="alert" className="text-sm text-destructive">{t('storage_blocked')}</p>}
      <p className="text-sm text-[var(--mk-ash)]">{t('device_note')}</p>
      <p className="text-sm">
        <Link href="/sign-up" className="underline">{t('sign_up_without')}</Link>
      </p>
    </div>
  );
}
