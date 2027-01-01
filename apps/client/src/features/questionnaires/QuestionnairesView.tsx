'use client';

import { DateTime } from 'luxon';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { QuestionnaireType } from '@/services/questionnaires/scoring';
import { Mibs4Card } from './Mibs4Card';
import { ScoreCard } from './ScoreCard';

type QuestionnaireResponse = {
  id: string;
  type: 'HIT6' | 'MIDAS' | 'MSQ21' | 'MIBS4';
  takenAt: string;
  periodStart: string | null;
  periodEnd: string | null;
  answers: any;
  scoreTotal: number | null;
  scoreDetails: any | null;
};

type ListResponse = { responses: QuestionnaireResponse[] };

function msqDomainForQuestionNumber(n: number): string {
  if (n >= 1 && n <= 7) {
    return 'Restrictive';
  }
  if (n >= 8 && n <= 11) {
    return 'Preventive';
  }
  return 'Emotional';
}

function formatShortDate(iso: string): string {
  const dt = DateTime.fromISO(iso);
  return dt.isValid ? dt.toLocaleString(DateTime.DATE_MED) : iso;
}

function toResults(responses: QuestionnaireResponse[]) {
  return responses.map(r => ({ date: formatShortDate(r.takenAt), score: r.scoreTotal ?? 0 }));
}

export function QuestionnairesView() {
  const t = useTranslations('Questionnaires');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [hit6, setHit6] = useState<QuestionnaireResponse[]>([]);
  const [midas, setMidas] = useState<QuestionnaireResponse[]>([]);
  const [msq, setMsq] = useState<QuestionnaireResponse[]>([]);

  const [mibs4, setMibs4] = useState<QuestionnaireResponse[]>([]);

  const [msqOpen, setMsqOpen] = useState(false);

  // Form state
  const [msqAnswers, setMsqAnswers] = useState<Record<string, number>>({});
  const [showMsq, setShowMsq] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [h, m, s, b] = await Promise.all([
        fetch('/api/questionnaires?type=HIT6&limit=50'),
        fetch('/api/questionnaires?type=MIDAS&limit=50'),
        fetch('/api/questionnaires?type=MSQ21&limit=50'),
        fetch('/api/questionnaires?type=MIBS4&limit=50'),
      ]);
      if (!h.ok || !m.ok || !s.ok || !b.ok) {
        throw new Error(t('load_error'));
      }
      const hj = (await h.json()) as ListResponse;
      const mj = (await m.json()) as ListResponse;
      const sj = (await s.json()) as ListResponse;
      const bj = (await b.json()) as ListResponse;
      setHit6(hj.responses);
      setMidas(mj.responses);
      setMsq(sj.responses);
      setMibs4(bj.responses);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('load_error'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load().catch(() => {});
    // eslint-disable-next-line react/exhaustive-deps
  }, []);

  const latestHit6 = hit6[0] ?? null;
  const latestMidas = midas[0] ?? null;
  const latestMsq = msq[0] ?? null;

  const msqTrend = useMemo(() => msq
    .slice()
    .reverse()
    .map(r => ({
      x: formatShortDate(r.takenAt),
      total: r.scoreDetails?.domains?.total ?? (r.scoreTotal ?? 0),
      restrictive: r.scoreDetails?.domains?.restrictive ?? null,
      preventive: r.scoreDetails?.domains?.preventive ?? null,
      emotional: r.scoreDetails?.domains?.emotional ?? null,
    })), [msq]);

  const submitMsq = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const answers = Object.fromEntries(
        Array.from({ length: 14 }, (_, i) => {
          const k = `q${i + 1}`;
          return [k, Number(msqAnswers[k] ?? 1)];
        }),
      );

      const res = await fetch('/api/questionnaires', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: QuestionnaireType.MSQ21, answers }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || t('submit_error'));
      }
      await load();
      setMsqOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('submit_error'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="text-sm text-muted-foreground">{t('loading')}</div>;
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <ScoreCard
          type="HIT6"
          name="HIT-6"
          subtitle={t('hit6_subtitle')}
          summary={latestHit6 ? t('hit6_summary', { score: latestHit6.scoreTotal ?? '-' }) : t('hit6_summary_empty')}
          results={toResults(hit6)}
          chartDomain={[36, 78]}
          color="hsl(234, 100%, 71%)"
          onSaved={load}
        />

        <ScoreCard
          type="MIDAS"
          name="MIDAS"
          subtitle={t('midas_subtitle')}
          summary={latestMidas
            ? t('midas_summary', { score: latestMidas.scoreTotal ?? '-', grade: latestMidas.scoreDetails?.grade ?? '-' })
            : t('midas_summary_empty')}
          hint={t('midas_cadence')}
          results={toResults(midas)}
          color="hsl(346, 77%, 60%)"
          onSaved={load}
        />

        <Mibs4Card
          results={toResults(mibs4)}
          onSaved={load}
        />

        {/* MSQ v2.1 (optional) */}
        <div className="rounded-xl border bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-semibold">MSQ v2.1</div>
              <div className="mt-1 text-xs text-muted-foreground">{t('msq_subtitle')}</div>
            </div>
            <Badge variant="outline">{t('optional')}</Badge>
          </div>
          <div className="mt-3 text-xs text-muted-foreground">
            {latestMsq
              ? t('last_taken', { date: formatShortDate(latestMsq.takenAt), score: latestMsq.scoreTotal ?? '-' })
              : t('not_taken_yet')}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setShowMsq(v => !v)}>
              {showMsq ? t('hide') : t('show_advanced')}
            </Button>
            {showMsq && (
              <Button size="sm" onClick={() => setMsqOpen(v => !v)}>
                {t('take_now')}
              </Button>
            )}
          </div>

          {msqTrend.length >= 2 && (
            <div className="mt-4 h-40">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={msqTrend}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis dataKey="x" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} domain={[0, 100]} />
                  <RechartsTooltip />
                  <Line type="monotone" dataKey="total" stroke="hsl(204, 94%, 68%)" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="mt-2 text-xs text-muted-foreground">
            {latestMsq ? t('msq_summary', { score: latestMsq.scoreTotal ?? '-' }) : t('msq_summary_empty')}
          </div>

          {showMsq && msqOpen && (
            <div className="mt-4 space-y-3">
              <div className="text-xs text-muted-foreground">{t('msq_time')}</div>
              <div className="text-xs text-muted-foreground">
                {t('msq_q_number_note')}
              </div>
              <div className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">
                <div className="font-medium text-foreground">{t('msq_about_title')}</div>
                <div className="mt-1 space-y-1">
                  <div>{t('msq_copyright_note')}</div>
                  <div>
                    {t('msq_get_official_prefix')}
                    {' '}
                    <a
                      href="https://eprovide.mapi-trust.org/"
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-primary hover:underline"
                    >
                      {t('msq_get_official_link_label')}
                    </a>
                    .
                    {' '}
                    {t('msq_get_official_suffix')}
                  </div>
                  <div className="mt-2 font-medium text-foreground">{t('msq_blueprint_title')}</div>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    <li>{t('msq_blueprint_rfr')}</li>
                    <li>{t('msq_blueprint_rfp')}</li>
                    <li>{t('msq_blueprint_ef')}</li>
                  </ul>
                </div>
              </div>
              {Array.from({ length: 14 }, (_, i) => {
                const key = `q${i + 1}`;
                const n = i + 1;
                const domain = msqDomainForQuestionNumber(n);
                return (
                  <div key={key} className="flex items-center justify-between gap-2">
                    <div className="text-xs font-medium">
                      {`Q${n} (${domain})`}
                    </div>
                    <select
                      value={String(msqAnswers[key] ?? 1)}
                      onChange={e => setMsqAnswers(prev => ({ ...prev, [key]: Number(e.target.value) }))}
                      className="flex h-9 w-28 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                    >
                      <option value="1">1</option>
                      <option value="2">2</option>
                      <option value="3">3</option>
                      <option value="4">4</option>
                      <option value="5">5</option>
                      <option value="6">6</option>
                    </select>
                  </div>
                );
              })}
              <Button
                type="button"
                onClick={() => submitMsq()}
                disabled={submitting}
              >
                {submitting ? t('submitting') : t('save')}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
