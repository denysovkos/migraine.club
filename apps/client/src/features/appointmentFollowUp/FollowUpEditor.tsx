'use client';

import type { FollowUp, FollowUpAction, PastFollowUp } from './followUpLogic';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DashboardSection } from '@/features/dashboard/DashboardSection';
import { deleteFollowUp, fetchFollowUp, saveFollowUp } from './followUpApi';
import { emptyFollowUp, FOLLOW_UP_ACTIONS, formatVisitDate, hasContent, MAX_CHANGES } from './followUpLogic';

const TEXTAREA = 'min-h-24 w-full rounded-md border bg-background px-3 py-2 text-sm outline-none ring-offset-background placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

/** Read-only recap of the previous visit's outcome, shown while preparing the next one. */
export function PreviousVisitSummary({ previous }: { previous: PastFollowUp }) {
  const t = useTranslations('FollowUp');
  return (
    <DashboardSection
      title={t('previous_title')}
      description={t('previous_description', { date: formatVisitDate(previous.visit.appointmentDate) })}
    >
      <div className="space-y-3 text-sm" data-testid="previous-follow-up">
        {previous.changes.length > 0 && (
          <ul className="space-y-1">
            {previous.changes.map((c, i) => (
              // eslint-disable-next-line react/no-array-index-key -- read-only list without ids
              <li key={i}>
                <span className="font-medium">{t(`action_${c.action}`)}</span>
                {': '}
                {c.medication}
                {c.detail ? ` (${c.detail})` : ''}
              </li>
            ))}
          </ul>
        )}
        {previous.recommendations && <p className="whitespace-pre-line text-muted-foreground">{previous.recommendations}</p>}
        {previous.monitor.length > 0 && (
          <div>
            <div className="font-medium">{t('monitor_label')}</div>
            <ul className="list-disc pl-5 text-muted-foreground">
              {previous.monitor.map(m => <li key={m}>{m}</li>)}
            </ul>
          </div>
        )}
      </div>
    </DashboardSection>
  );
}

type Status = 'idle' | 'saving' | 'saved' | 'invalid' | 'failed';

/**
 * "After the visit" notes for one appointment prep: what the doctor
 * changed, what they recommended, what to watch and when to come back.
 */
export function FollowUpEditor({ prepId }: { prepId: string }) {
  const t = useTranslations('FollowUp');
  const [form, setForm] = useState<FollowUp | null>(null);
  const [previous, setPrevious] = useState<PastFollowUp | null>(null);
  const [monitorText, setMonitorText] = useState('');
  const [saved, setSaved] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchFollowUp(prepId, { signal: controller.signal })
      .then((res) => {
        const f = res.followUp ?? emptyFollowUp();
        setForm(f);
        setMonitorText(f.monitor.join('\n'));
        setSaved(!!res.followUp);
        setPrevious(res.previous);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoadFailed(true);
        }
      });
    return () => controller.abort();
  }, [prepId]);

  if (loadFailed) {
    return <p className="text-sm text-destructive">{t('load_error')}</p>;
  }
  if (!form) {
    return null;
  }

  const update = (patch: Partial<FollowUp>) => {
    setForm({ ...form, ...patch });
    setStatus('idle');
  };
  const updateChange = (i: number, patch: Partial<FollowUp['changes'][number]>) =>
    update({ changes: form.changes.map((c, j) => (j === i ? { ...c, ...patch } : c)) });

  async function save() {
    const next = { ...form!, monitor: monitorText.split('\n') };
    setStatus('saving');
    try {
      const res = await saveFollowUp(prepId, next);
      setForm(res);
      setMonitorText(res.monitor.join('\n'));
      setSaved(true);
      setStatus('saved');
    } catch (e) {
      setStatus(e instanceof Error && e.message === 'invalid' ? 'invalid' : 'failed');
    }
  }

  async function remove() {
    setStatus('saving');
    try {
      await deleteFollowUp(prepId);
      setForm(emptyFollowUp());
      setMonitorText('');
      setSaved(false);
      setStatus('idle');
    } catch {
      setStatus('failed');
    }
  }

  return (
    <>
      {previous && hasContent(previous) && <PreviousVisitSummary previous={previous} />}

      <DashboardSection title={t('title')} description={t('description')}>
        <div className="space-y-4" data-testid="follow-up-editor">
          <div className="space-y-2">
            <div className="text-sm font-medium">{t('changes_label')}</div>
            {form.changes.map((c, i) => (
              // eslint-disable-next-line react/no-array-index-key -- rows are positional while editing
              <div key={i} className="grid gap-2 rounded-lg border bg-background/60 p-3 md:grid-cols-[10rem_1fr_1fr_auto]">
                <select
                  aria-label={t('change_action', { n: i + 1 })}
                  className="h-11 w-full rounded-md border bg-background px-3 text-sm"
                  value={c.action}
                  onChange={e => updateChange(i, { action: e.target.value as FollowUpAction })}
                >
                  {FOLLOW_UP_ACTIONS.map(a => <option key={a} value={a}>{t(`action_${a}`)}</option>)}
                </select>
                <Input
                  aria-label={t('change_medication', { n: i + 1 })}
                  placeholder={t('medication_placeholder')}
                  maxLength={120}
                  value={c.medication}
                  onChange={e => updateChange(i, { medication: e.target.value })}
                />
                <Input
                  aria-label={t('change_detail', { n: i + 1 })}
                  placeholder={t('detail_placeholder')}
                  maxLength={200}
                  value={c.detail ?? ''}
                  onChange={e => updateChange(i, { detail: e.target.value })}
                />
                <Button
                  variant="ghost"
                  aria-label={t('remove_change', { n: i + 1 })}
                  onClick={() => update({ changes: form.changes.filter((_, j) => j !== i) })}
                >
                  ×
                </Button>
              </div>
            ))}
            {form.changes.length < MAX_CHANGES && (
              <Button
                variant="outline"
                onClick={() => update({ changes: [...form.changes, { action: 'STARTED', medication: '', detail: null }] })}
              >
                {t('add_change')}
              </Button>
            )}
          </div>

          <div>
            <label htmlFor="follow_up_recommendations" className="mb-1 block text-sm font-medium">{t('recommendations_label')}</label>
            <textarea
              id="follow_up_recommendations"
              className={TEXTAREA}
              maxLength={2000}
              value={form.recommendations ?? ''}
              onChange={e => update({ recommendations: e.target.value })}
            />
          </div>

          <div>
            <label htmlFor="follow_up_monitor" className="mb-1 block text-sm font-medium">{t('monitor_label')}</label>
            <div className="mb-1 text-xs text-muted-foreground">{t('monitor_hint')}</div>
            <textarea
              id="follow_up_monitor"
              className={TEXTAREA}
              value={monitorText}
              onChange={(e) => {
                setMonitorText(e.target.value);
                setStatus('idle');
              }}
            />
          </div>

          <div>
            <label htmlFor="follow_up_next_visit" className="mb-1 block text-sm font-medium">{t('next_visit_label')}</label>
            <Input
              id="follow_up_next_visit"
              type="date"
              className="max-w-48"
              value={form.nextVisitDate ?? ''}
              onChange={e => update({ nextVisitDate: e.target.value })}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => void save()} disabled={status === 'saving'}>
              {status === 'saving' ? t('saving') : t('save')}
            </Button>
            {saved && (
              <Button variant="outline" onClick={() => void remove()} disabled={status === 'saving'}>
                {t('delete')}
              </Button>
            )}
            {status === 'saved' && <span role="status" className="text-sm text-muted-foreground">{t('saved')}</span>}
            {status === 'invalid' && <span role="alert" className="text-sm text-destructive">{t('invalid')}</span>}
            {status === 'failed' && <span role="alert" className="text-sm text-destructive">{t('save_error')}</span>}
          </div>
        </div>
      </DashboardSection>
    </>
  );
}
