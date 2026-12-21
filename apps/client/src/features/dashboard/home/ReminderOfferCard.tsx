'use client';

import { BellRing, X } from 'lucide-react';
import { DateTime } from 'luxon';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { fetchDiaryRange } from '@/features/diary/diaryApi';
import { fetchDiaryReminder, saveDiaryReminder } from '@/features/notifications/diaryReminderApi';
import { isIOS, isStandalone, subscribeToPush } from '@/features/notifications/push';
import { Env } from '@/libs/Env';

export const REMINDER_OFFER_DISMISSED_KEY = 'mc-reminder-offer-dismissed';

/** 'install': an iPhone has to add the app to the Home Screen first. */
type Offer = { kind: 'one_tap' | 'install'; time: string };

function wasDismissed(): boolean {
  try {
    return window.localStorage.getItem(REMINDER_OFFER_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function offerKind(): Offer['kind'] | null {
  if (!Env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) {
    return null;
  }
  // iOS only exposes push to an installed app, so check this before support.
  if (isIOS() && !isStandalone()) {
    return 'install';
  }
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return null;
  }
  return Notification.permission === 'denied' ? null : 'one_tap';
}

/**
 * Offers the daily diary reminder as soon as there is something in the diary,
 * instead of leaving it to be found in settings. Gone once it is on or the
 * user says no.
 */
export function ReminderOfferCard({ refreshToken }: { refreshToken?: number }) {
  const t = useTranslations('DashboardHome');
  const [offer, setOffer] = useState<Offer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneAt, setDoneAt] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const kind = wasDismissed() ? null : offerKind();
    if (!kind) {
      return;
    }
    const today = DateTime.local().startOf('day');
    Promise.all([
      fetchDiaryReminder(),
      fetchDiaryRange({ from: today.minus({ days: 30 }).toISODate()!, to: today.toISODate()! }),
    ])
      .then(([reminder, diary]) => {
        if (!cancelled) {
          const logged = diary.entries.some(e => e?.dayType);
          setOffer(logged && !reminder.enabled ? { kind, time: reminder.time } : null);
        }
      })
      // The offer is a nudge: when either can't be read it stays hidden.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [refreshToken]);

  if (doneAt) {
    return (
      <section className="mc-card px-4 py-3 text-sm md:px-5" role="status" data-testid="reminder-offer-done">
        {t('reminder_offer_done', { time: doneAt })}
      </section>
    );
  }
  if (!offer) {
    return null;
  }

  const dismiss = () => {
    try {
      window.localStorage.setItem(REMINDER_OFFER_DISMISSED_KEY, '1');
    } catch {
      // Private mode: the offer comes back next visit.
    }
    setOffer(null);
  };

  const turnOn = async () => {
    setBusy(true);
    setError(null);
    try {
      const permission = await subscribeToPush(Env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, t('reminder_offer_error'));
      if (permission !== 'granted') {
        setError(t('reminder_offer_blocked'));
        return;
      }
      const saved = await saveDiaryReminder({ enabled: true, time: offer.time });
      setDoneAt(saved.time);
    } catch {
      setError(t('reminder_offer_error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mc-card px-4 py-3.5 md:px-5" aria-labelledby="reminder-offer-title" data-testid="reminder-offer">
      <div className="flex items-start gap-3.5">
        <span
          className="flex size-10 flex-none items-center justify-center rounded-xl"
          style={{ background: 'var(--mc-brand-soft)', color: 'var(--mc-brand)' }}
          aria-hidden="true"
        >
          <BellRing className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="reminder-offer-title" className="font-semibold" style={{ color: 'var(--mc-fg)' }}>
            {t('reminder_offer_title')}
          </h2>
          <p className="text-[13px]" style={{ color: 'var(--mc-fg-muted)' }}>
            {offer.kind === 'install' ? t('reminder_offer_install') : t('reminder_offer_detail')}
          </p>
          <div className="mt-2.5">
            {offer.kind === 'install'
              ? (
                  <Button asChild size="sm" variant="outline">
                    <Link href="/dashboard/settings/notifications">{t('reminder_offer_how')}</Link>
                  </Button>
                )
              : (
                  <Button size="sm" onClick={() => void turnOn()} disabled={busy}>
                    {t('reminder_offer_action', { time: offer.time })}
                  </Button>
                )}
          </div>
          {error && <p className="mt-2 text-sm text-destructive" role="alert">{error}</p>}
        </div>
        <button
          type="button"
          onClick={dismiss}
          className="mc-ring -m-2 flex size-11 flex-none items-center justify-center rounded-full"
          style={{ color: 'var(--mc-fg-muted)' }}
          aria-label={t('reminder_offer_dismiss')}
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
