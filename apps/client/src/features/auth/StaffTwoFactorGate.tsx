'use client';

import type { ReactNode } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';

const STAFF_PAGES = /\/dashboard\/(?:admin|clinician|moderation)(?:\/|$)/;

/**
 * On the pages of doctors and staff: says how to turn on two-factor sign-in
 * when the server keeps this session out for lack of it. The server is what
 * refuses, so on any doubt the page itself is shown.
 */
export function StaffTwoFactorGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return STAFF_PAGES.test(pathname ?? '') ? <Gate>{children}</Gate> : children;
}

function Gate({ children }: { children: ReactNode }) {
  const t = useTranslations('TwoFactorGate');
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    fetch('/api/user/two-factor', { cache: 'no-store', signal: abort.signal })
      .then(res => (res.ok ? res.json() : null))
      .then((body) => {
        if (!abort.signal.aborted) {
          setMissing(body?.missing === true);
        }
      })
      .catch(() => {});
    return () => abort.abort();
  }, []);

  if (!missing) {
    return children;
  }
  return (
    <section className="mx-auto max-w-lg rounded-2xl border bg-card p-6 text-center" data-testid="two-factor-gate">
      <ShieldCheck className="mx-auto mb-4 size-10 text-primary" aria-hidden />
      <h1 className="text-xl font-semibold">{t('title')}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t('description')}</p>
      <ol className="mx-auto mt-4 max-w-sm list-decimal space-y-1 pl-5 text-left text-sm">
        <li>{t('step_open')}</li>
        <li>{t('step_add')}</li>
        <li>{t('step_sign_in')}</li>
      </ol>
      <Button asChild className="mt-6">
        <Link href="/dashboard/settings/account/security">{t('open_settings')}</Link>
      </Button>
    </section>
  );
}
