'use client';

import type { Episode } from '@/types/Episode';
import { useEffect, useState } from 'react';

import { fetchOngoingEpisode } from '@/features/dashboard/migrennity/dataHelpers';
import { TodayTimeline } from '@/features/dashboard/migrennity/TodayTimeline';
import { useDataVersion } from '@/hooks/useDataVersion';

/** Today's timeline on its own (on the diary page), loading the ongoing attack it marks. */
export function TodayTimelineSection() {
  const [refreshToken, setRefreshToken] = useState(0);
  const [ongoing, setOngoing] = useState<Episode | null>(null);
  const [loading, setLoading] = useState(true);
  const dataVersion = useDataVersion('/api/episodes/recent');

  useEffect(() => {
    let cancelled = false;
    fetchOngoingEpisode()
      .then((ep) => {
        if (!cancelled) {
          setOngoing(ep);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [refreshToken, dataVersion]);

  return (
    <TodayTimeline
      ongoing={ongoing}
      loadingOngoing={loading}
      refreshToken={refreshToken}
      onDidLog={() => setRefreshToken(x => x + 1)}
      showDiaryLink={false}
    />
  );
}
