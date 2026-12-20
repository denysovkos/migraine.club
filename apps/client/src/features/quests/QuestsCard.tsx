'use client';

import type { Quest, QuestMonth } from './questsApi';
import { Check, ChevronRight, Circle, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { fetchQuests, questHref, saveMonthlyQuests } from './questsApi';

/**
 * Up to three optional things for this month that make the diary more useful
 * to a doctor. Each counts the logging, never how the month went, and the
 * whole card can be hidden (and brought back in Settings, Modules).
 */
export function QuestsCard({ refreshToken }: { refreshToken?: number }) {
  const t = useTranslations('Quests');
  const [data, setData] = useState<QuestMonth | null>(null);
  const [hiding, setHiding] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchQuests()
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

  if (!data || !data.enabled || data.quests.length === 0) {
    return null;
  }

  const total = data.quests.length;
  const allDone = data.done >= total;

  const hide = async () => {
    setHiding(true);
    setError(false);
    try {
      await saveMonthlyQuests(false);
      setData({ ...data, enabled: false, quests: [] });
    } catch {
      setError(true);
    } finally {
      setHiding(false);
    }
  };

  return (
    <section className="mc-card" aria-labelledby="quests-title" data-testid="quests-card" data-month={data.month}>
      <div className="flex items-center gap-2">
        <Sparkles className="size-4" style={{ color: 'var(--mc-brand-press)' }} aria-hidden />
        <h2 id="quests-title" className="flex-1 text-[13px] font-semibold uppercase tracking-wide" style={{ color: 'var(--mc-fg-muted)' }}>
          {t('title')}
        </h2>
        <span className="mc-tnum text-[12px] font-medium" style={{ color: 'var(--mc-fg-2)' }} data-testid="quests-count">
          {t('count', { done: data.done, total })}
        </span>
      </div>

      {allDone && (
        <p className="mt-2 text-[14px] leading-relaxed" style={{ color: 'var(--mc-fg-2)' }} data-testid="quests-all-done">
          {t('all_done')}
        </p>
      )}

      <ul className="mt-3 space-y-1">
        {data.quests.map(q => <QuestRow key={q.id} q={q} t={t} />)}
      </ul>

      <div className="mt-3 flex items-center justify-end gap-3">
        {error && <span role="alert" className="text-[12px] text-destructive">{t('hide_error')}</span>}
        <button
          type="button"
          onClick={hide}
          disabled={hiding}
          className="mc-ring text-[12px] font-medium underline-offset-2 hover:underline disabled:opacity-60"
          style={{ color: 'var(--mc-fg-muted)' }}
          data-testid="quests-hide"
        >
          {t('hide')}
        </button>
      </div>
    </section>
  );
}

function QuestRow({ q, t }: { q: Quest; t: ReturnType<typeof useTranslations<'Quests'>> }) {
  return (
    <li data-testid={`quest-${q.id}`} data-done={q.done}>
      <Link href={questHref(q)} className="mc-ring -mx-2 flex items-start gap-3 rounded-lg px-2 py-2">
        {q.done
          ? <Check className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--mc-brand-press)' }} aria-hidden />
          : <Circle className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--mc-fg-muted)' }} aria-hidden />}
        <span className="flex-1">
          <span
            className="block text-[15px] font-medium leading-snug"
            style={{ color: q.done ? 'var(--mc-fg-2)' : 'var(--mc-fg)' }}
          >
            {t(`${q.id}_title`)}
          </span>
          {!q.done && (
            <span className="mt-0.5 block text-[13px] leading-relaxed" style={{ color: 'var(--mc-fg-muted)' }}>
              {t(`${q.id}_hint`)}
            </span>
          )}
          {q.id === 'rateDoses' && (
            <span className="mc-tnum mt-1 block text-[12px] font-medium" style={{ color: 'var(--mc-fg-2)' }}>
              {t('rateDoses_progress', { progress: q.progress, goal: q.goal })}
            </span>
          )}
        </span>
        <ChevronRight className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--mc-fg-muted)' }} aria-hidden />
      </Link>
    </li>
  );
}
