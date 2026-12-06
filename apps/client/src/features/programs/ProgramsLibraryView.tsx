'use client';

import type { EnrollmentDTO, ProgramSummary } from './programsApi';
import { BellRing, ChevronRight, Moon, Timer } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

import { showSnackbar } from '@/features/snackbar';
import { cn } from '@/utils/Helpers';
import { humanizeProgramId } from './programLabels';

import {
  endEnrollment,
  fetchEnrollments,
  fetchPrograms,
  fetchProgramSettings,
  pauseEnrollment,
  resumeEnrollment,
  updateProgramSettings,
} from './programsApi';

const ShapeIcon = ({ shape }: { shape: ProgramSummary['shape'] }) => {
  const Icon = shape === 'daily-habit' ? Moon : Timer;
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--mc-brand-soft)] text-[var(--mc-brand)]">
      <Icon className="size-5" aria-hidden="true" />
    </span>
  );
};

type State = {
  enabled: boolean;
  programs: ProgramSummary[];
  enrollments: EnrollmentDTO[];
};

/**
 * The Programs page: what you are doing now (with pause, resume and end) on
 * top, and the library underneath. Turning the module on happens here too.
 */
export function ProgramsLibraryView() {
  const t = useTranslations('ProgramsLibrary');
  const format = useFormatter();
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | 'enable' | null>(null);
  const [confirmEnd, setConfirmEnd] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const [settings, { programs }] = await Promise.all([fetchProgramSettings(), fetchPrograms()]);
      const enrollments = settings.enabled
        ? (await fetchEnrollments().catch(() => ({ enrollments: [] }))).enrollments
        : [];
      setState({ enabled: settings.enabled, programs, enrollments });
    } catch {
      setError(t('load_error'));
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  async function act(id: number, run: () => Promise<unknown>, toast: string) {
    setBusy(id);
    try {
      await run();
      showSnackbar({ message: toast });
      setConfirmEnd(null);
      await load();
    } catch {
      showSnackbar({ message: t('action_error') });
    } finally {
      setBusy(null);
    }
  }

  if (error) {
    return <div className="rounded-xl bg-destructive/10 p-4 text-sm text-destructive">{error}</div>;
  }
  if (!state) {
    return <div className="text-sm text-muted-foreground">{t('loading')}</div>;
  }

  const titleOf = (programId: string) => state.programs.find(p => p.id === programId)?.title ?? humanizeProgramId(programId);
  const current = state.enrollments.filter(e => e.status === 'active' || e.status === 'paused');
  const startedIds = new Set(current.map(e => e.programId));

  return (
    <div className="space-y-8">
      {!state.enabled && (
        <section className="rounded-2xl border bg-card p-5">
          <h2 className="text-base font-semibold">{t('disabled_title')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('disabled_hint')}</p>
          <Button
            className="mt-4 min-h-11"
            disabled={busy === 'enable'}
            onClick={async () => {
              setBusy('enable');
              try {
                await updateProgramSettings({ enabled: true });
                await load();
              } catch {
                showSnackbar({ message: t('action_error') });
              } finally {
                setBusy(null);
              }
            }}
          >
            {t('enable')}
          </Button>
        </section>
      )}

      {state.enabled && (
        <section aria-labelledby="your-programs">
          <div className="mb-3 flex items-end justify-between gap-3">
            <h2 id="your-programs" className="text-lg font-semibold">{t('your_title')}</h2>
            <Link
              href="/dashboard/settings/programs"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-primary hover:bg-muted/60"
            >
              <BellRing className="size-4" aria-hidden="true" />
              {t('reminders')}
            </Link>
          </div>

          {current.length === 0
            ? (
                <p className="rounded-2xl border border-dashed bg-card/60 p-5 text-sm text-muted-foreground">{t('your_empty')}</p>
              )
            : (
                <ul className="space-y-3">
                  {current.map((e) => {
                    const paused = e.status === 'paused';
                    const program = state.programs.find(p => p.id === e.programId);

                    return (
                      <li key={e.id} data-testid="program-enrollment" className="rounded-2xl border bg-card p-4 sm:p-5">
                        <div className="flex items-start gap-3">
                          {program && <ShapeIcon shape={program.shape} />}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-base font-semibold">{titleOf(e.programId)}</span>
                              <span
                                className={cn(
                                  'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                                  paused
                                    ? 'bg-[var(--mc-warn-bg)] text-[var(--mc-warn-fg)]'
                                    : 'bg-[var(--mc-good-bg)] text-[var(--mc-good-fg)]',
                                )}
                              >
                                {paused ? t('status_paused') : t('status_active')}
                              </span>
                            </div>
                            <div className="mt-0.5 text-sm text-muted-foreground">
                              {t('started', { date: format.dateTime(new Date(`${e.startDate}T12:00:00`), { day: 'numeric', month: 'long', year: 'numeric' }) })}
                            </div>
                          </div>
                        </div>

                        {confirmEnd === e.id
                          ? (
                              <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-muted/60 p-3">
                                <span className="mr-auto text-sm font-medium">{t('end_confirm')}</span>
                                <Button size="sm" variant="ghost" className="min-h-10" onClick={() => setConfirmEnd(null)}>{t('cancel')}</Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  className="min-h-10"
                                  disabled={busy === e.id}
                                  onClick={() => act(e.id, () => endEnrollment(e.programId, e.id), t('ended_toast'))}
                                >
                                  {t('end_yes')}
                                </Button>
                              </div>
                            )
                          : (
                              <div className="mt-4 flex flex-wrap gap-2">
                                <Button asChild size="sm" className="min-h-10">
                                  <Link href={`/dashboard/programs/${e.programId}/progress`}>{t('view_progress')}</Link>
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="min-h-10"
                                  disabled={busy === e.id}
                                  onClick={() => (paused
                                    ? act(e.id, () => resumeEnrollment(e.programId, e.id), t('resumed_toast'))
                                    : act(e.id, () => pauseEnrollment(e.programId, e.id), t('paused_toast')))}
                                >
                                  {paused ? t('resume') : t('pause')}
                                </Button>
                                <Button size="sm" variant="ghost" className="min-h-10 text-muted-foreground" onClick={() => setConfirmEnd(e.id)}>
                                  {t('end')}
                                </Button>
                              </div>
                            )}
                      </li>
                    );
                  })}
                </ul>
              )}
        </section>
      )}

      <section aria-labelledby="explore-programs">
        <h2 id="explore-programs" className="mb-3 text-lg font-semibold">{t('explore_title')}</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {state.programs.map(p => (
            <li key={p.id}>
              <Link
                href={`/dashboard/programs/${p.id}`}
                className="flex h-full items-start gap-3 rounded-2xl border bg-card p-4 transition hover:bg-muted/50 sm:p-5"
              >
                <ShapeIcon shape={p.shape} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-semibold">{p.title}</span>
                    {startedIds.has(p.id) && (
                      <span className="rounded-full bg-[var(--mc-good-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--mc-good-fg)]">
                        {t('enrolled')}
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">
                    {p.shape === 'daily-habit' ? t('shape_daily_hint') : t('shape_per_attack_hint')}
                  </span>
                  <span className="mt-2 block text-xs text-muted-foreground">
                    {p.shape === 'daily-habit' ? t('shape_daily_habit') : t('shape_per_attack')}
                    {' · '}
                    {t('weeks', { count: p.durationWeeks })}
                    {' · '}
                    {t('studies', { count: p.citationCount })}
                  </span>
                </span>
                <ChevronRight className="mt-2.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-muted-foreground">{t('disclaimer')}</p>
      </section>
    </div>
  );
}
