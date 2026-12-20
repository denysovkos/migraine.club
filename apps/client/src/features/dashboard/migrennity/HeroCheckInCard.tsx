'use client';

import type { DiaryTodayResponse } from '@/features/diary/diaryApi';
import type { LoggingStreak } from '@/features/streak/streakApi';
import { ArrowRight, Brain, Check, CircleAlert } from 'lucide-react';
import { DateTime } from 'luxon';
import { useTranslations } from 'next-intl';
import Link from 'next/link';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchTodayDiary, upsertDiaryEntry } from '@/features/diary/diaryApi';
import { growthItems, unlockedToday } from '@/features/ollie/growth';
import { OllieMessage, OllieMessageSkeleton } from '@/features/ollie/OllieMessage';
import { ollieState, toneFor } from '@/features/ollie/ollieState';
import { showSnackbar } from '@/features/snackbar';
import { LoggingStreakBadge } from '@/features/streak/LoggingStreakBadge';
import { fetchLoggingStreak } from '@/features/streak/streakApi';
import { useDataVersion } from '@/hooks/useDataVersion';

import { isEditableLocalDate } from '@/services/localDate';
import { StreakStrip } from './StreakStrip';

type DayType = 'headache_free' | 'headache_day' | 'migraine_day';

function dayPill(dayType: DayType | null, t: ReturnType<typeof useTranslations<'DashboardHome'>>) {
  if (dayType === 'headache_free') {
    return {
      bg: 'var(--mc-good-bg)',
      fg: 'var(--mc-good-fg)',
      Icon: Check,
      label: t('pill_no_pain'),
    };
  }
  if (dayType === 'headache_day') {
    return {
      bg: 'var(--mc-warn-bg)',
      fg: 'var(--mc-warn-fg)',
      Icon: CircleAlert,
      label: t('pill_headache_day'),
    };
  }
  if (dayType === 'migraine_day') {
    return {
      bg: 'var(--mc-bad-bg)',
      fg: 'var(--mc-bad-fg)',
      Icon: Brain,
      label: t('pill_migraine_day'),
    };
  }
  return null;
}

export function HeroCheckInCard({
  refreshToken,
  hasOngoingAttack,
  ongoingAttackType,
  onDidLog,
}: {
  refreshToken?: number;
  hasOngoingAttack: boolean;
  ongoingAttackType: 'migraine' | 'headache' | null;
  onDidLog?: () => void;
}) {
  const tDiary = useTranslations('Diary');
  const t = useTranslations('DashboardHome');
  const tOffline = useTranslations('OfflineSync');
  const OPTIONS: { id: DayType; label: string }[] = [
    { id: 'headache_free', label: t('seg_no_pain') },
    { id: 'headache_day', label: t('seg_headache') },
    { id: 'migraine_day', label: t('seg_migraine') },
  ];
  const [data, setData] = useState<DiaryTodayResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [streakDays, setStreakDays] = useState<number | null>(null);
  const [blankRecentDays, setBlankRecentDays] = useState(0);
  const tOllie = useTranslations('Ollie');
  const [loggingStreak, setLoggingStreak] = useState<LoggingStreak | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchLoggingStreak()
      .then((s) => {
        if (!cancelled) {
          setLoggingStreak(s);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoggingStreak(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [refreshToken]);

  // Fetched again when the service worker has a newer copy.
  const dataVersion = useDataVersion('/api/diary/today');
  useEffect(() => {
    let cancelled = false;
    fetchTodayDiary()
      .then((res) => {
        if (!cancelled) {
          setData(res);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setData(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [refreshToken, dataVersion]);

  const selection: DayType | null = data?.entry?.dayType ?? null;

  const editable = useMemo(() => {
    if (!data) {
      return false;
    }
    return isEditableLocalDate(data.todayLocalDate as any, new Date(), data.timezone);
  }, [data]);

  const minAllowedLevel = useMemo(() => {
    if (!hasOngoingAttack) {
      return -1;
    }
    if (ongoingAttackType === 'migraine') {
      return 2;
    }
    if (ongoingAttackType === 'headache') {
      return 1;
    }
    return -1;
  }, [hasOngoingAttack, ongoingAttackType]);

  const levelFor = (v: DayType): number => (v === 'headache_free' ? 0 : v === 'headache_day' ? 1 : 2);

  const handleStreakChange = useCallback((n: number) => setStreakDays(n), []);
  const handleBlankDaysChange = useCallback((n: number) => setBlankRecentDays(n), []);

  const ollie = useMemo(() => {
    if (!data) {
      return null;
    }
    const now = DateTime.now().setZone(data.timezone);
    return ollieState({
      todayDayType: selection,
      ongoingAttackType: hasOngoingAttack ? ongoingAttackType : null,
      streakDays,
      blankRecentDays,
      hour: now.isValid ? now.hour : new Date().getHours(),
    });
  }, [data, selection, hasOngoingAttack, ongoingAttackType, streakDays, blankRecentDays]);

  async function tap(value: DayType) {
    if (!data || saving || !editable) {
      return;
    }
    if (levelFor(value) < minAllowedLevel) {
      showSnackbar({ message: t('attack_ongoing_min_level') });
      return;
    }
    setSaving(true);
    try {
      const saved = await upsertDiaryEntry({
        localDate: data.todayLocalDate,
        patch: { dayType: value },
      });
      setData(prev => prev
        ? ({
            ...prev,
            entry: {
              ...(prev.entry ?? {
                id: 'tmp',
                userId: '',
                localDate: prev.todayLocalDate,
                timezone: prev.timezone,
                impact: null,
                notes: null,
                bedTimeLocal: null,
                wakeTimeLocal: null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                createdFrom: 'user',
              }),
              dayType: value,
            },
          })
        : prev);
      showSnackbar({ message: saved ? t('saved') : tOffline('saved_offline') });
      onDidLog?.();
    } catch (e: any) {
      showSnackbar({ message: e?.message ?? tDiary('error_generic') });
    } finally {
      setSaving(false);
    }
  }

  const pill = dayPill(selection, t);

  return (
    <section
      className="mc-card mc-hero-card"
      aria-label={t('today_check_in_aria')}
      data-tone={ollie ? toneFor(ollie.pose) : undefined}
      data-pose={ollie?.pose}
    >
      {ollie
        ? (
            <OllieMessage
              state={ollie}
              items={growthItems(loggingStreak?.totalLogged ?? 0)}
              unlocked={loggingStreak ? unlockedToday(loggingStreak.totalLogged, loggingStreak.todayLogged) : null}
            />
          )
        : <OllieMessageSkeleton />}

      <div className="mb-3 mt-4 flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-baseline gap-2">
          <span className="mc-tnum text-[22px] font-bold leading-none" style={{ color: 'var(--mc-fg)' }}>
            {streakDays ?? '—'}
          </span>
          <span className="text-[14px] font-medium" style={{ color: 'var(--mc-fg-2)' }}>
            {streakDays != null ? t('days_headache_free_suffix', { days: streakDays }) : null}
          </span>
        </div>
        {pill && (
          <span
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold"
            style={{ background: pill.bg, color: pill.fg }}
          >
            <pill.Icon className="size-[13px]" strokeWidth={2} />
            {pill.label}
          </span>
        )}
      </div>

      <StreakStrip refreshToken={refreshToken} onStreakChange={handleStreakChange} onBlankDaysChange={handleBlankDaysChange} />
      <LoggingStreakBadge streak={loggingStreak} />

      <div
        className="mt-5 grid grid-cols-3 gap-1 rounded-full p-1"
        style={{ background: 'var(--mc-seg-track, var(--mc-bg-subtle))' }}
        aria-busy={saving}
      >
        {OPTIONS.map((o) => {
          const on = selection === o.id;
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => tap(o.id)}
              disabled={saving || !editable}
              className="mc-ring rounded-full py-2 text-[13px] font-semibold transition-colors disabled:opacity-60"
              style={{
                background: on ? 'var(--mc-seg-on-bg, var(--mc-surface))' : 'transparent',
                color: on ? 'var(--mc-seg-on-fg, var(--mc-fg))' : 'var(--mc-seg-off-fg, var(--mc-fg-muted))',
                boxShadow: on ? 'var(--mc-shadow-xs)' : 'none',
              }}
            >
              {o.label}
            </button>
          );
        })}
      </div>

      <Link
        href="/dashboard/diary"
        className="mc-ring mt-4 flex items-center gap-1 text-[13px] font-semibold"
        style={{ color: 'var(--mc-brand-press)' }}
      >
        {ollie?.pose === 'missed' ? tOllie('missed_cta') : t('open_diary_plain')}
        <ArrowRight className="size-3.5" strokeWidth={2} />
      </Link>
    </section>
  );
}
