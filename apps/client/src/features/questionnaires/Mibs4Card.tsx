'use client';

import type { Mibs4AnswerType, Mibs4Severity } from '@/services/questionnaires/scoring';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { Button } from '@/components/ui/button';
import { Mibs4Answer, mibs4Severity } from '@/services/questionnaires/scoring';

/**
 * Off until the rights holder of the MIBS-4 allows showing its questions.
 * Saved scores stay visible. Set to true to bring the form back.
 */
const QUESTIONS_ENABLED: boolean = false;

const ITEMS = ['q1', 'q2', 'q3', 'q4'] as const;
const CHOICES = Object.values(Mibs4Answer);

export type Mibs4Result = { date: string; score: number };

/** MIBS-4: how much migraine weighs on the days between attacks. */
export function Mibs4Card({ results, onSaved, questionsEnabled = QUESTIONS_ENABLED }: {
  /** Newest first, with dates ready to show. */
  results: Mibs4Result[];
  onSaved: () => Promise<void>;
  questionsEnabled?: boolean;
}) {
  const t = useTranslations('Questionnaires');
  const [open, setOpen] = useState(false);
  const [answers, setAnswers] = useState<Partial<Record<typeof ITEMS[number], Mibs4AnswerType>>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<'mibs4_answer_all' | 'submit_error' | null>(null);
  const latest = results[0];
  const severity: Mibs4Severity | null = latest ? mibs4Severity(latest.score) : null;

  if (!questionsEnabled && !latest) {
    return null;
  }

  const save = async () => {
    if (ITEMS.some(q => !answers[q])) {
      setError('mibs4_answer_all');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/questionnaires', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'MIBS4', answers }),
      });
      if (!res.ok) {
        throw new Error('save failed');
      }
      setOpen(false);
      setAnswers({});
      await onSaved();
    } catch {
      setError('submit_error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-xl border bg-card p-4" aria-labelledby="mibs4-title">
      <h2 id="mibs4-title" className="text-sm font-semibold">MIBS-4</h2>
      <div className="mt-1 text-xs text-muted-foreground">{t('mibs4_subtitle')}</div>
      <div className="mt-3 text-xs text-muted-foreground">
        {latest ? t('last_taken', { date: latest.date, score: latest.score }) : t('not_taken_yet')}
      </div>
      {questionsEnabled && (
        <div className="mt-3">
          <Button size="sm" aria-expanded={open} onClick={() => setOpen(v => !v)}>{t('take_now')}</Button>
        </div>
      )}

      {results.length >= 2 && (
        <div className="mt-4 h-40">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={results.toReversed()}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 10 }} domain={[0, 12]} />
              <Tooltip />
              <Line type="monotone" dataKey="score" stroke="hsl(160, 45%, 40%)" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="mt-2 text-xs text-muted-foreground" data-testid="mibs4-summary">
        {latest && severity
          ? t('mibs4_summary', { score: latest.score, severity: t(`mibs4_severity_${severity}`) })
          : t('mibs4_summary_empty')}
      </div>

      {questionsEnabled && open && (
        <div className="mt-4 space-y-5">
          <p className="text-xs text-muted-foreground">{t('mibs4_intro')}</p>
          {ITEMS.map((q, i) => (
            <fieldset key={q}>
              <legend className="text-sm font-medium">{`${i + 1}. ${t(`mibs4_${q}`)}`}</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {CHOICES.map(c => (
                  <label
                    key={c}
                    className={`relative inline-flex min-h-11 cursor-pointer items-center rounded-full border px-3 text-sm transition-colors focus-within:ring-2 focus-within:ring-ring ${answers[q] === c ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-muted'}`}
                  >
                    <input
                      type="radio"
                      name={`mibs4-${q}`}
                      checked={answers[q] === c}
                      onChange={() => setAnswers(prev => ({ ...prev, [q]: c }))}
                      className="absolute inset-0 cursor-pointer opacity-0"
                    />
                    {t(`mibs4_${c}`)}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          {error && <p className="text-sm text-destructive" role="alert">{t(error)}</p>}
          <Button type="button" className="min-h-11" onClick={() => void save()} disabled={saving}>
            {saving ? t('submitting') : t('save')}
          </Button>
          <p className="text-xs text-muted-foreground">{t('mibs4_source')}</p>
        </div>
      )}
    </section>
  );
}
