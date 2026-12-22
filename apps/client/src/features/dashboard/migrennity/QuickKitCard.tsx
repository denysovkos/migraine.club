'use client';

import { Mic, Plus, Search, Zap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { DeviceTreatmentSheet } from '@/features/deviceTreatments/DeviceTreatmentSheet';
import { createAcuteDose, fetchMohStatus } from '@/features/quickAdd/acuteMedsApi';

import { TakeMedicationSheet } from '@/features/quickAdd/TakeMedicationSheet';
import { showSnackbar } from '@/features/snackbar';
import { useDataVersion } from '@/hooks/useDataVersion';

import { CardHeader } from './CardHeader';

type PinnedMed = {
  id: string;
  label: string;
  defaultDose: string | null;
  defaultUnit: string | null;
  defaultUnitIsCustom: boolean;
  medicationClass: string;
  isAcute: boolean;
  isPinned: boolean;
};

async function fetchPinned(): Promise<PinnedMed[]> {
  const res = await fetch('/api/user-medications', { cache: 'no-store' });
  if (!res.ok) {
    return [];
  }
  const data = await res.json().catch(() => ({ pinned: [] }));
  return (data?.pinned ?? []) as PinnedMed[];
}

function classLabel(medicationClass: string): string {
  return medicationClass
    .replaceAll('_', ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
}

export function QuickKitCard({ refreshToken, onDidLog }: { refreshToken?: number; onDidLog?: () => void }) {
  const t = useTranslations('DashboardHome');
  const tOffline = useTranslations('OfflineSync');
  const tDevice = useTranslations('DeviceTreatments');
  const router = useRouter();
  const [pinned, setPinned] = useState<PinnedMed[]>([]);
  const [loading, setLoading] = useState(true);
  const [mohLine, setMohLine] = useState<string | null>(null);
  const [takeOpen, setTakeOpen] = useState(false);
  const [deviceOpen, setDeviceOpen] = useState(false);

  // Fetched again when the service worker has a newer copy.
  const dataVersionUserMedications = useDataVersion('/api/user-medications');
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchPinned()
      .then((rows) => {
        if (!cancelled) {
          setPinned(rows);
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
  }, [refreshToken, dataVersionUserMedications]);

  // Fetched again when the service worker has a newer copy.
  const dataVersionMohStatus = useDataVersion('/api/moh-status');
  useEffect(() => {
    let cancelled = false;
    fetchMohStatus()
      .then((moh) => {
        if (cancelled) {
          return;
        }
        const relevant = moh.perClass.find(c => c.status !== 'ok' || c.rolling30DaysUsed > 0);
        if (!relevant) {
          setMohLine(null);
          return;
        }
        setMohLine(
          `${classLabel(relevant.medicationClass)}: ${relevant.rolling30DaysUsed}/${relevant.threshold} days (rolling 30)`,
        );
      })
      .catch(() => {
        if (!cancelled) {
          setMohLine(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [refreshToken, dataVersionMohStatus]);

  const hasPinned = useMemo(() => pinned.length > 0, [pinned]);

  async function logPinned(med: PinnedMed) {
    try {
      const result = await createAcuteDose({
        medicationId: med.id,
        dose: med.defaultDose ?? undefined,
        unit: med.defaultUnit ?? undefined,
        unitIsCustom: med.defaultUnitIsCustom ? true : undefined,
        label: med.label,
      });
      const suffix = [med.defaultDose, med.defaultUnit].filter(Boolean).join(' ');
      showSnackbar({
        message: result.queued
          ? `${med.label}: ${tOffline('saved_offline')}`
          : t('snackbar_logged_med', { name: med.label, dose: suffix ? ` ${suffix}` : '' }),
      });
      onDidLog?.();
      // Offline, a refresh would hard-navigate (RSC fetch fails) and drop the snackbar.
      if (!result.queued) {
        router.refresh();
      }
    } catch (e: any) {
      showSnackbar({ message: e?.message ?? t('failed_log_medication') });
    }
  }

  return (
    <>
      <section id="quick-kit" className="mc-card">
        <CardHeader
          eyebrow={t('quickkit_title')}
          title={t('quickkit_subtitle')}
          sub={mohLine ?? undefined}
          action={{ label: t('quickkit_action'), onClick: () => setTakeOpen(true) }}
        />

        {loading && (
          <div className="h-11 w-full animate-pulse rounded-xl" style={{ background: 'var(--mc-bg-subtle)' }} />
        )}

        {!loading && !hasPinned && (
          <div
            className="rounded-xl p-3 text-[13px]"
            style={{ background: 'var(--mc-bg-subtle)', color: 'var(--mc-fg-muted)' }}
          >
            {t('quickkit_empty_prefix')}
            {' '}
            <span className="font-semibold">{t('quickkit_action')}</span>
            {' '}
            {t('quickkit_empty_suffix')}
          </div>
        )}

        {!loading && hasPinned && (
          <div
            className="mc-h-scroll"
            style={{
              maskImage: 'linear-gradient(to right, black 0, black calc(100% - 28px), transparent 100%)',
              WebkitMaskImage: 'linear-gradient(to right, black 0, black calc(100% - 28px), transparent 100%)',
            }}
          >
            {pinned.map(m => (
              <button
                key={m.id}
                type="button"
                onClick={() => logPinned(m)}
                className="mc-chip mc-ring"
              >
                <span className="mc-dot" />
                <span>{m.label}</span>
                {(m.defaultDose || m.defaultUnit) && (
                  <span style={{ color: 'var(--mc-fg-muted)', fontWeight: 500 }}>
                    {[m.defaultDose, m.defaultUnit].filter(Boolean).join(' ')}
                  </span>
                )}
                <Plus className="size-3.5" strokeWidth={2} />
              </button>
            ))}
            <button
              type="button"
              onClick={() => setTakeOpen(true)}
              className="mc-chip mc-ring"
              style={{ borderStyle: 'dashed', color: 'var(--mc-fg-muted)' }}
            >
              <Search className="size-3.5" />
              <span>{t('quickkit_search_meds')}</span>
            </button>
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-x-5">
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-medium"
            style={{ color: 'var(--mc-fg-muted)' }}
            onClick={() => setDeviceOpen(true)}
          >
            <Zap className="size-3.5" aria-hidden />
            {tDevice('quick_link')}
          </button>
          <Link
            href="/dashboard/log-text"
            className="inline-flex min-h-11 items-center gap-1.5 text-[13px] font-medium"
            style={{ color: 'var(--mc-fg-muted)' }}
          >
            <Mic className="size-3.5" />
            {t('quickkit_text_log')}
          </Link>
        </div>
      </section>

      <DeviceTreatmentSheet open={deviceOpen} onOpenChange={setDeviceOpen} onDidLog={onDidLog} />
      <TakeMedicationSheet
        open={takeOpen}
        onOpenChange={setTakeOpen}
        onDidLog={() => onDidLog?.()}
      />
    </>
  );
}
