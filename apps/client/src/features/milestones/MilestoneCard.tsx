'use client';

import type { Milestone, Milestones } from './milestonesApi';
import { Check, ChevronRight, Target } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { fetchMilestones, MILESTONE_HREF } from './milestonesApi';

/**
 * The next thing the diary becomes useful for, and how far away it is: a
 * full month for the doctor, the first insights, a solid quarter for the
 * evidence report. Reached milestones stay listed with a tick and a link.
 */
export function MilestoneCard({ refreshToken }: { refreshToken?: number }) {
  const t = useTranslations('Milestones');
  const [data, setData] = useState<Milestones | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchMilestones()
      .then((m) => {
        if (!cancelled) {
          setData(m);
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
  }, [refreshToken]);

  if (!data || data.milestones.length === 0) {
    return null;
  }

  const next = data.milestones.find(m => m.id === data.next) ?? null;
  const reached = data.milestones.filter(m => m.reached);

  return (
    <section className="mc-card" aria-labelledby="milestones-title" data-testid="milestone-card">
      <div className="flex items-center gap-2">
        <Target className="size-4" style={{ color: 'var(--mc-brand-press)' }} aria-hidden />
        <h2 id="milestones-title" className="text-[13px] font-semibold uppercase tracking-wide" style={{ color: 'var(--mc-fg-muted)' }}>
          {t('title')}
        </h2>
      </div>

      {next
        ? <NextMilestone m={next} t={t} />
        : <p className="mt-2 text-[14px]" style={{ color: 'var(--mc-fg-2)' }}>{t('all_reached')}</p>}

      {reached.length > 0 && (
        <ul className="mt-4 space-y-1.5 border-t pt-3" style={{ borderColor: 'var(--mc-border)' }}>
          {reached.map(m => (
            <li key={m.id}>
              <Link href={MILESTONE_HREF[m.id]} className="mc-ring flex items-center gap-2 text-[13px]" style={{ color: 'var(--mc-fg-2)' }}>
                <Check className="size-3.5 shrink-0" style={{ color: 'var(--mc-brand-press)' }} aria-hidden />
                <span className="flex-1">{t(`${m.id}_reached`)}</span>
                <ChevronRight className="size-3.5" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function NextMilestone({ m, t }: { m: Milestone; t: ReturnType<typeof useTranslations<'Milestones'>> }) {
  const pct = m.target > 0 ? Math.round((m.current / m.target) * 100) : 0;
  const left = Math.max(0, m.target - m.current);
  return (
    <div className="mt-2" data-testid="milestone-next" data-milestone={m.id}>
      <p className="text-[16px] font-semibold leading-snug" style={{ color: 'var(--mc-fg)' }}>{t(`${m.id}_goal`)}</p>
      <p className="mt-1 text-[13px] leading-relaxed" style={{ color: 'var(--mc-fg-muted)' }}>{t(`${m.id}_why`)}</p>
      <div
        className="mt-3 h-2 overflow-hidden rounded-full"
        style={{ background: 'var(--mc-bg-subtle)' }}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={m.target}
        aria-valuenow={m.current}
        aria-label={t(`${m.id}_goal`)}
      >
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--mc-brand-press)' }} />
      </div>
      <p className="mc-tnum mt-2 text-[12px] font-medium" style={{ color: 'var(--mc-fg-2)' }}>
        {t(`left_${m.unit}`, { count: left })}
      </p>
    </div>
  );
}
