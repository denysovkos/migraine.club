'use client';

import { BarChart3, CalendarDays, ChevronRight, Sparkles } from 'lucide-react';
import { DateTime } from 'luxon';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { fetchDiaryRange } from '@/features/diary/diaryApi';
import { recapRange } from '@/features/recap/recapApi';
import { backfillWindow, monthlySummaryMonth, unloggedDays, weeklyRecapWeek } from './nextUp';

type Item = {
  key: string;
  href: string;
  icon: 'calendar' | 'chart' | 'recap';
  title: string;
  detail: string;
  action?: string;
};

/** Up to this many missed days are named; the rest are counted. */
const NAMED_DAYS = 3;

/**
 * One short list of what is worth doing now: days missing from the diary this
 * week, last week's recap early in the week, and last month's summary in the
 * first week of a month. Hidden when there is nothing to do.
 */
export function NextUpCard({ refreshToken }: { refreshToken?: number }) {
  const t = useTranslations('DashboardHome');
  const locale = useLocale();
  const [items, setItems] = useState<Item[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    const today = DateTime.local().startOf('day');
    const span = backfillWindow(today);
    const summaryMonth = monthlySummaryMonth(today);
    // In the first week, read from the start of last month too.
    const monthStart = summaryMonth ? `${summaryMonth}-01` : null;
    const recapWeek = weeklyRecapWeek(today);
    const from = [span.from, monthStart, recapWeek].filter((d): d is string => !!d).sort()[0]!;

    fetchDiaryRange({ from, to: span.to })
      .then((res) => {
        if (cancelled) {
          return;
        }
        const dates = res.entries.filter(e => e?.dayType).map(e => e!.localDate);
        const next: Item[] = [];

        const missing = unloggedDays(dates, today);
        if (missing.length > 0) {
          const named = missing.slice(0, NAMED_DAYS).map(d => DateTime.fromISO(d, { locale }).toFormat('ccc d'));
          const rest = missing.length - named.length;
          next.push({
            key: 'backfill',
            href: '/dashboard/diary',
            icon: 'calendar',
            title: t('next_unlogged_title', { count: missing.length }),
            detail: rest > 0 ? t('next_unlogged_more', { days: named.join(', '), count: rest }) : named.join(', '),
            action: t('next_unlogged_action'),
          });
        }

        if (recapWeek) {
          const recapEnd = DateTime.fromISO(recapWeek).plus({ days: 6 }).toISODate()!;
          if (dates.some(d => d >= recapWeek && d <= recapEnd)) {
            next.push({
              key: 'recap',
              href: `/dashboard/recap?week=${recapWeek}`,
              icon: 'recap',
              title: t('next_recap_title'),
              detail: t('next_recap_detail', { range: recapRange(recapWeek, recapEnd, locale) }),
            });
          }
        }

        if (summaryMonth && dates.some(d => d.startsWith(summaryMonth))) {
          next.push({
            key: 'monthly',
            href: `/dashboard/reports/monthly?month=${summaryMonth}`,
            icon: 'chart',
            title: t('next_summary_title', { month: DateTime.fromFormat(summaryMonth, 'yyyy-MM', { locale }).toFormat('LLLL') }),
            detail: t('next_summary_detail'),
          });
        }
        setItems(next);
      })
      .catch(() => {
        // The list is a nudge: when the diary can't be read it stays hidden.
        if (!cancelled) {
          setItems([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [refreshToken, t, locale]);

  if (!items || items.length === 0) {
    return null;
  }

  return (
    <section className="mc-card px-4 py-1.5 md:px-5" aria-labelledby="next-up-title" data-testid="next-up">
      <h2 id="next-up-title" className="pb-1 pt-3 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--mc-fg-muted)' }}>
        {t('next_title')}
      </h2>
      <ul>
        {items.map((item, i) => (
          <li key={item.key} className={i > 0 ? 'border-t' : ''} style={{ borderColor: 'var(--mc-border)' }}>
            <Link href={item.href} className="flex min-h-[60px] items-center gap-3.5 py-2" data-testid={`next-up-${item.key}`}>
              <span
                className="flex size-10 flex-none items-center justify-center rounded-xl"
                style={item.icon === 'calendar'
                  ? { background: 'var(--mc-warn-bg)', color: 'var(--mc-warn-fg)' }
                  : { background: 'var(--mc-brand-soft)', color: 'var(--mc-brand)' }}
                aria-hidden="true"
              >
                {item.icon === 'calendar' ? <CalendarDays className="size-5" /> : item.icon === 'recap' ? <Sparkles className="size-5" /> : <BarChart3 className="size-5" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold" style={{ color: 'var(--mc-fg)' }}>{item.title}</span>
                <span className="block truncate text-[13px]" style={{ color: 'var(--mc-fg-muted)' }}>{item.detail}</span>
              </span>
              {item.action
                ? <span className="text-sm font-semibold" style={{ color: 'var(--mc-brand)' }}>{item.action}</span>
                : <ChevronRight className="size-[18px]" style={{ color: 'var(--mc-fg-muted)' }} aria-hidden="true" />}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
