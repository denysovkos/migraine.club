'use client';

import type { ReactNode } from 'react';
import type { Episode } from '@/types/Episode';
import { formatDistanceToNow } from 'date-fns';
import { ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

import { useEffect, useState } from 'react';
import { PainLevelBadge } from '@/components/PainLevelBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

import { AttackTypeBadge } from './components/AttackTypeBadge';
import { EpisodeFactorSummary } from './EpisodeFactorSummary';
import { episodeHref, episodesPageHref, parsePage } from './episodesPaging';
import { EpisodesTable } from './EpisodesTable';

type PaginationInfo = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

const PAGE_SIZE = 10;

function EpisodeCard({ episode }: { episode: Episode }) {
  const t = useTranslations('EpisodesTable');
  const date = new Date(episode.startTime);
  const isToday = new Date().toDateString() === date.toDateString();

  // Calculate duration if we have end time
  let durationText = '-';
  if (episode.isOngoing) {
    durationText = t('ongoing');
  } else if (episode.endTime) {
    const start = new Date(episode.startTime);
    const end = new Date(episode.endTime);
    const durationMs = end.getTime() - start.getTime();
    const hours = Math.floor(durationMs / (1000 * 60 * 60));
    const minutes = Math.floor((durationMs % (1000 * 60 * 60)) / (1000 * 60));

    if (hours > 0) {
      durationText = `${hours}h ${minutes}m`;
    } else {
      durationText = `${minutes}m`;
    }
  }

  return (
    <Link
      href={episodeHref(episode)}
      className="group flex w-full flex-col gap-3 rounded-xl border bg-card p-4 text-left transition-all hover:border-primary/50 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-[0.98] active:bg-muted"
      data-testid="episode-card"
    >
      <div className="flex items-start justify-between">
        <div className="flex flex-col gap-0.5">
          <span className="font-medium">
            {isToday
              ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatDistanceToNow(date, { addSuffix: true })}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <AttackTypeBadge episode={episode} />
          {episode.isOngoing
            ? (
                <Badge variant="secondary" className="gap-1 bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                  <Clock className="size-3" />
                  {t('ongoing')}
                </Badge>
              )
            : (
                <span className="text-sm text-muted-foreground">{durationText}</span>
              )}
        </div>
      </div>

      <div className="flex items-center justify-between">
        <PainLevelBadge value={episode.intensity} />
        <ChevronRight className="size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden="true" />
      </div>

      <div className="border-t pt-3">
        <EpisodeFactorSummary episode={episode} />
      </div>
    </Link>
  );
}

function PageLink({ page, enabled, label, children }: { page: number; enabled: boolean; label: string; children: ReactNode }) {
  if (!enabled) {
    return (
      <Button variant="outline" size="lg" disabled className="min-h-12 min-w-24 gap-2" aria-label={label}>
        {children}
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" size="lg" className="min-h-12 min-w-24 gap-2">
      <Link href={episodesPageHref(page)} aria-label={label} scroll>
        {children}
      </Link>
    </Button>
  );
}

function PaginationControls({ pagination }: { pagination: PaginationInfo }) {
  const t = useTranslations('EpisodesList');

  return (
    <nav className="flex items-center justify-between gap-4 pt-4" aria-label={t('pagination_label')}>
      <PageLink page={pagination.page - 1} enabled={pagination.page > 1} label={t('previous')}>
        <ChevronLeft className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">{t('previous')}</span>
      </PageLink>

      <span className="text-sm text-muted-foreground" aria-current="page">
        {t('page_of', { page: pagination.page, total: pagination.totalPages })}
      </span>

      <PageLink page={pagination.page + 1} enabled={pagination.page < pagination.totalPages} label={t('next')}>
        <span className="hidden sm:inline">{t('next')}</span>
        <ChevronRight className="size-4" aria-hidden="true" />
      </PageLink>
    </nav>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={`skeleton-${String(i)}`} className="h-24 animate-pulse rounded-xl bg-muted md:h-16" />
      ))}
    </div>
  );
}

type Loaded
  = | { page: number; ok: true; episodes: Episode[]; pagination: PaginationInfo }
    | { page: number; ok: false };

/**
 * The attacks list. The page lives in ?page=, so the back button, a reload or
 * a shared link return to the same page; every card and row is a real link.
 */
export function EpisodesList() {
  const t = useTranslations('EpisodesList');
  const router = useRouter();
  const page = parsePage(useSearchParams().get('page'));
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/episodes?page=${page}&limit=${PAGE_SIZE}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error('Failed to fetch episodes');
        }
        const data = await response.json();
        const pagination: PaginationInfo = data.pagination || { page, limit: PAGE_SIZE, total: 0, totalPages: 0 };
        if (pagination.totalPages > 0 && page > pagination.totalPages) {
          // Past the end (an attack was deleted, or an old link): show the last page.
          router.replace(episodesPageHref(pagination.totalPages));
          return;
        }
        setLoaded({ page, ok: true, episodes: data.episodes || [], pagination });
      })
      .catch((err: unknown) => {
        if ((err as Error)?.name !== 'AbortError') {
          setLoaded({ page, ok: false });
        }
      });
    return () => controller.abort();
  }, [page, retry, router]);

  const current = loaded?.page === page ? loaded : null;

  if (current === null) {
    return (
      <div className="space-y-4" role="status" aria-label={t('loading')}>
        <LoadingSkeleton />
      </div>
    );
  }

  if (!current.ok) {
    return (
      <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive" role="alert">
        {t('load_error')}
        {' '}
        <button type="button" className="font-medium underline" onClick={() => setRetry(n => n + 1)}>{t('retry')}</button>
      </div>
    );
  }

  const { episodes, pagination } = current;

  if (episodes.length === 0 && pagination.total === 0) {
    return (
      <div className="rounded-md border p-8 text-center">
        <p className="text-muted-foreground">{t('no_episodes')}</p>
        <Button asChild className="mt-4">
          <Link href="/dashboard/episodes/new">{t('log_first_episode')}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Mobile view: Card-based layout */}
      <div className="space-y-3 md:hidden">
        {episodes.map(episode => <EpisodeCard key={episode.id} episode={episode} />)}
      </div>

      {/* Desktop view: Table-based layout */}
      <div className="hidden md:block">
        <EpisodesTable episodes={episodes} />
      </div>

      {pagination.totalPages > 1 && <PaginationControls pagination={pagination} />}
    </div>
  );
}
