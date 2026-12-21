'use client';

import type { Episode } from '@/types/Episode';
import { useEffect, useMemo, useState } from 'react';

import { FollowUpCard } from '@/features/appointmentFollowUp/FollowUpCard';
import { HealthDataConsentGuard } from '@/features/consent';
import { MohGuardrailBanner } from '@/features/dashboard/dailyMoment/components/MohGuardrailBanner';
import { ProgramSuggestionTile } from '@/features/dashboard/dailyMoment/components/ProgramSuggestionTile';
import { TodayActions } from '@/features/dashboard/dailyMoment/components/TodayActions';
import { HomeShortcuts } from '@/features/dashboard/home/HomeShortcuts';
import { NextUpCard } from '@/features/dashboard/home/NextUpCard';
import { ReminderOfferCard } from '@/features/dashboard/home/ReminderOfferCard';
import { WeatherLine } from '@/features/dashboard/home/WeatherLine';
import { fetchOngoingEpisode } from '@/features/dashboard/migrennity/dataHelpers';
import { HeroCheckInCard } from '@/features/dashboard/migrennity/HeroCheckInCard';
import { PageHeader } from '@/features/dashboard/migrennity/PageHeader';
import { PreventivesCard } from '@/features/dashboard/migrennity/PreventivesCard';
import { QuickKitCard } from '@/features/dashboard/migrennity/QuickKitCard';
import { SleepRegularityCard } from '@/features/dashboard/migrennity/SleepRegularityCard';
import { TodayTimeline } from '@/features/dashboard/migrennity/TodayTimeline';
import { SupplyBanner } from '@/features/medications/supply/SupplyBanner';
import { MilestoneCard } from '@/features/milestones/MilestoneCard';
import { ProdromeCard } from '@/features/prodrome/ProdromeCard';
import { QuestsCard } from '@/features/quests/QuestsCard';
import { useDataVersion } from '@/hooks/useDataVersion';

const DashboardIndexPage = () => {
  const [episodesRefreshToken, setEpisodesRefreshToken] = useState(0);
  const [ongoing, setOngoing] = useState<Episode | null>(null);
  const [prodromeOpen, setProdromeOpen] = useState(false);

  // Fetched again when the service worker has a newer copy.
  const dataVersion = useDataVersion('/api/episodes/recent');
  useEffect(() => {
    let cancelled = false;
    fetchOngoingEpisode()
      .then((ep) => {
        if (cancelled) {
          return;
        }
        setOngoing(ep);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [episodesRefreshToken, dataVersion]);

  const hasOngoing = useMemo(() => !!ongoing, [ongoing]);
  const ongoingId = ongoing ? (ongoing as any).id : null;
  const ongoingAttackType = (hasOngoing
    ? ((ongoing?.attackType ?? 'migraine') as 'migraine' | 'headache')
    : null);

  const onDidLog = () => setEpisodesRefreshToken(x => x + 1);

  return (
    <HealthDataConsentGuard>
      <PageHeader />

      <div className="mx-auto w-full max-w-6xl space-y-3 pt-2 md:space-y-4">
        {/* Merged hero: 14-day streak strip + today check-in segmented control */}
        <ProgramSuggestionTile />
        <HeroCheckInCard
          refreshToken={episodesRefreshToken}
          hasOngoingAttack={hasOngoing}
          ongoingAttackType={ongoingAttackType}
          onDidLog={onDidLog}
        />
        <MilestoneCard refreshToken={episodesRefreshToken} />
        <QuestsCard refreshToken={episodesRefreshToken} />

        {/* During an attack its timeline (log a med, end it) stays on home;
            otherwise the timeline lives on the diary page. */}
        {ongoing && (
          <TodayTimeline
            ongoing={ongoing}
            loadingOngoing={false}
            refreshToken={episodesRefreshToken}
            onDidLog={onDidLog}
          />
        )}

        <ProdromeCard refreshToken={episodesRefreshToken} onOpenChange={setProdromeOpen} />

        <TodayActions
          refreshToken={episodesRefreshToken}
          hasOngoingAttack={hasOngoing}
          ongoingAttackType={ongoingAttackType}
          ongoingEpisodeId={ongoingId}
          prodromeOpen={prodromeOpen}
          onDidLog={onDidLog}
        />

        <ReminderOfferCard refreshToken={episodesRefreshToken} />

        <NextUpCard refreshToken={episodesRefreshToken} />

        {/* Daily routines */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
          <PreventivesCard refreshToken={episodesRefreshToken} onDidLog={onDidLog} />
          <SleepRegularityCard onDidLog={onDidLog} />
        </div>

        {/* One line of weather context; the full cards live on /dashboard/weather */}
        <WeatherLine />

        {/* Quick kit */}
        <QuickKitCard refreshToken={episodesRefreshToken} onDidLog={onDidLog} />

        <MohGuardrailBanner refreshToken={episodesRefreshToken} />

        <SupplyBanner refreshToken={episodesRefreshToken} />

        <FollowUpCard />

        <HomeShortcuts />

        {/* Disclaimer */}
        <p className="py-6 text-center text-[11.5px]" style={{ color: 'var(--mc-fg-faint)' }}>
          Tracking support only. No diagnosis, treatment advice, or predictions.
        </p>
      </div>
    </HealthDataConsentGuard>
  );
};

export default DashboardIndexPage;
