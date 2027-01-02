'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SCORE_RANGE } from '@/services/questionnaires/scoring';

export type ScoreResult = { date: string; score: number };

/**
 * HIT-6 or MIDAS: people enter the total from the official form. Both are
 * licensed, so neither the questions nor their scoring belong here.
 */
export function ScoreCard({ type, name, subtitle, summary, hint, results, chartDomain, color, onSaved }: {
  type: keyof typeof SCORE_RANGE;
  name: string;
  subtitle: string;
  summary: string;
  hint?: ReactNode;
  /** Newest first, with dates ready to show. */
  results: ScoreResult[];
  chartDomain?: [number, number];
  color: string;
  onSaved: () => Promise<void>;
}) {
  const t = useTranslations('Questionnaires');
  const id = useId();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<'score_invalid' | 'submit_error' | null>(null);
  const { min, max } = SCORE_RANGE[type];
  const latest = results[0];

  const save = async () => {
    const score = Number(value);
    if (value.trim() === '' || !Number.isInteger(score) || score < min || score > max) {
      setError('score_invalid');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/questionnaires', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, answers: { score } }),
      });
      if (!res.ok) {
        throw new Error('save failed');
      }
      setOpen(false);
      setValue('');
      await onSaved();
    } catch {
      setError('submit_error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-xl border bg-card p-4" aria-labelledby={`${id}-name`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id={`${id}-name`} className="text-sm font-semibold">{name}</h2>
          <div className="mt-1 text-xs text-muted-foreground">{subtitle}</div>
        </div>
        <Badge variant="secondary">{t('validated')}</Badge>
      </div>
      <div className="mt-3 text-xs text-muted-foreground">
        {latest ? t('last_taken', { date: latest.date, score: latest.score }) : t('not_taken_yet')}
      </div>
      <div className="mt-3">
        <Button size="sm" aria-expanded={open} onClick={() => setOpen(v => !v)}>{t('add_score')}</Button>
      </div>

      {results.length >= 2 && (
        <div className="mt-4 h-40">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={results.toReversed()}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 10 }} domain={chartDomain} />
              <Tooltip />
              <Line type="monotone" dataKey="score" stroke={color} strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="mt-2 text-xs text-muted-foreground">{summary}</div>

      {open && (
        <form
          noValidate
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <p id={`${id}-source`} className="text-xs text-muted-foreground">{t('score_source')}</p>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
          <div>
            <label htmlFor={`${id}-score`} className="text-sm font-medium">{t('score_label')}</label>
            <Input
              id={`${id}-score`}
              type="number"
              inputMode="numeric"
              min={min}
              max={max}
              step={1}
              value={value}
              onChange={e => setValue(e.target.value)}
              aria-invalid={error === 'score_invalid'}
              aria-describedby={error ? `${id}-source ${id}-error` : `${id}-source`}
              className="mt-1 h-11 w-28"
            />
          </div>
          {error && <p id={`${id}-error`} className="text-sm text-destructive" role="alert">{t(error, { min, max })}</p>}
          <Button type="submit" className="min-h-11" disabled={saving}>
            {saving ? t('submitting') : t('save')}
          </Button>
        </form>
      )}
    </section>
  );
}
