'use client';

import type { LoggingStreak } from './streakApi';
import { Flame, Snowflake } from 'lucide-react';
import { DateTime } from 'luxon';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { fetchLoggingStreak } from './streakApi';

/**
 * The habit of keeping the diary, not the absence of pain: every logged day
 * counts, a migraine day as much as a good one. Shows how many days in a row,
 * the freezes left this month, and the blank day that can still be added.
 */
export function LoggingStreakBadge({ refreshToken }: { refreshToken?: number }) {
  const t = useTranslations('LoggingStreak');
  const locale = useLocale();
  const [streak, setStreak] = useState<LoggingStreak | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchLoggingStreak()
      .then((s) => {
        if (!cancelled) {
          setStreak(s);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStreak(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [refreshToken]);

  if (!streak) {
    return null;
  }

  const pending = streak.pendingDays[0];
  const pendingLabel = pending ? DateTime.fromISO(pending).setLocale(locale).toFormat('ccc, LLL d') : null;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px]" data-testid="logging-streak">
      <span
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold"
        style={{ background: 'var(--mc-bg-subtle)', color: 'var(--mc-fg)' }}
      >
        <Flame className="size-[13px]" strokeWidth={2} style={{ color: streak.current > 0 ? 'var(--mc-brand-press)' : 'var(--mc-fg-faint)' }} aria-hidden />
        {streak.current > 0 ? t('current', { days: streak.current }) : t('start')}
      </span>
      <span
        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium"
        style={{ background: 'var(--mc-bg-subtle)', color: 'var(--mc-fg-muted)' }}
        title={t('freezes_hint', { count: streak.freezesPerMonth })}
      >
        <Snowflake className="size-[13px]" strokeWidth={2} aria-hidden />
        {t('freezes_left', { count: streak.freezesLeft })}
      </span>
      {pending && pendingLabel && streak.current > 0 && (
        <Link
          href={`/dashboard/diary?date=${pending}`}
          className="mc-ring font-semibold underline-offset-2 hover:underline"
          style={{ color: 'var(--mc-brand-press)' }}
          data-testid="logging-streak-catch-up"
        >
          {t('catch_up', { date: pendingLabel })}
        </Link>
      )}
    </div>
  );
}
