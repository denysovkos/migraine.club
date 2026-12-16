'use client';

import type { Episode } from '@/types/Episode';
import { CloudSun, MessageCircle, Moon, Share2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { useEffect, useState } from 'react';
import { fetchCycleContext } from '@/features/cycle/cycleApi';
import { useEpisodeSharedStatus } from '@/hooks/useCommunity';

import { EpisodeForm } from './EpisodeForm';
import { PainTimeline } from './PainTimeline';

type EpisodeDetailProps = {
  episodeId: number;
};

export function EpisodeDetail({ episodeId }: EpisodeDetailProps) {
  const router = useRouter();
  const t = useTranslations('EpisodeDetail');
  const tEd = useTranslations('AttackEditor');
  const tWpi = useTranslations('WeatherPainIndex');
  const [episode, setEpisode] = useState<Episode | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [cycleContext, setCycleContext] = useState<{
    enabled: boolean;
    cycleDay: number | null;
    withinPerimenstrualWindow: boolean;
  } | null>(null);

  const { sharedPostId, isShared, loading: sharedLoading } = useEpisodeSharedStatus(episodeId);

  async function fetchEpisode() {
    try {
      const response = await fetch(`/api/episodes/${episodeId}`, { cache: 'no-store' });
      if (!response.ok) {
        if (response.status === 404) {
          setError(t('not_found'));
        } else {
          throw new Error(t('load_error'));
        }
        return;
      }
      const data = await response.json();
      setEpisode(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('load_error'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchEpisode();
    // eslint-disable-next-line react/exhaustive-deps
  }, [episodeId, t]);

  useEffect(() => {
    if (!episode?.startTime) {
      return;
    }
    const localDate = new Date(episode.startTime).toISOString().slice(0, 10);
    fetchCycleContext(localDate)
      .then((ctx) => {
        setCycleContext({
          enabled: ctx.enabled,
          cycleDay: ctx.cycleDay,
          withinPerimenstrualWindow: ctx.withinPerimenstrualWindow,
        });
      })
      .catch(() => {
        setCycleContext(null);
      });
  }, [episode?.startTime]);

  const handleDelete = async () => {
    // eslint-disable-next-line no-alert
    if (!confirm(t('delete_confirm'))) {
      return;
    }

    setIsDeleting(true);
    try {
      const response = await fetch(`/api/episodes/${episodeId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error(t('delete_error'));
      }

      router.push('/dashboard/episodes');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('delete_error'));
      setIsDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="text-muted-foreground">{t('loading')}</div>
    );
  }

  if (error || !episode) {
    return (
      <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
        {error || t('not_found')}
      </div>
    );
  }

  const wpi = episode.weatherContext;
  const pill = 'mc-ring inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--mc-bg-subtle)] px-3.5 text-sm text-[var(--mc-fg-muted)]';
  const linkPill = `${pill} hover:bg-[var(--mc-border)] hover:text-[var(--mc-fg)]`;

  const context = (
    <section aria-label={tEd('context_label')} className="flex flex-wrap gap-2" data-testid="attack-context">
      <span
        className={pill}
        title={wpi
          ? t('wpi_metrics', { deltaPressure: wpi.deltaPressure.toFixed(1), humidity: wpi.humidity.toFixed(0) })
          : undefined}
      >
        <CloudSun className="size-4" aria-hidden="true" />
        {wpi ? tWpi(`level_${wpi.wpiLevel}` as any) : tEd('weather_none')}
      </span>
      {cycleContext?.enabled && (
        <Link href="/dashboard/diary" className={linkPill}>
          <Moon className="size-4" aria-hidden="true" />
          {cycleContext.cycleDay
            ? tEd('cycle_day', { day: cycleContext.cycleDay })
            : t('cycle_context_unknown')}
          {cycleContext.withinPerimenstrualWindow ? `, ${tEd('cycle_window')}` : ''}
        </Link>
      )}
      {!sharedLoading && (
        isShared
          ? (
              <Link href={`/dashboard/community/${sharedPostId}`} className={linkPill}>
                <MessageCircle className="size-4" aria-hidden="true" />
                {tEd('shared')}
              </Link>
            )
          : (
              <Link href={`/dashboard/community/new?episodeId=${episodeId}`} className={linkPill}>
                <Share2 className="size-4" aria-hidden="true" />
                {tEd('share')}
              </Link>
            )
      )}
    </section>
  );

  return (
    <EpisodeForm
      key={episode.id}
      episode={episode}
      onSuccess={() => {
        router.push('/dashboard/episodes');
        router.refresh();
      }}
      onRefreshEpisode={() => fetchEpisode()}
      onDelete={handleDelete}
      isDeleting={isDeleting}
      afterSummary={(
        <PainTimeline
          episodeId={episode.id}
          startTime={episode.startTime}
          onsetAt={episode.onsetAt ?? null}
          endTime={episode.endTime ?? null}
          isOngoing={episode.isOngoing}
          onPeakChange={(peak) => {
            if (peak !== episode.intensity) {
              fetchEpisode();
            }
          }}
        />
      )}
      context={context}
    />
  );
}
