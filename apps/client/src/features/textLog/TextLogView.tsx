'use client';

import type { KnownMedication, ParsedLog } from './parseLogText';
import type { SaveOutcome } from './textLogApi';
import { Mic, MicOff } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { isEmpty, parseLogText } from './parseLogText';
import { listen, speechRecognitionCtor } from './speech';
import { fetchKnownMedications, saveParsedLog } from './textLogApi';

const TEXTAREA = 'min-h-28 w-full rounded-md border bg-background px-3 py-2 text-base outline-none ring-offset-background placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

function useRelativeTime() {
  const locale = useLocale();
  const t = useTranslations('TextLog');
  return (iso: string | null) => {
    if (!iso) {
      return t('time_now');
    }
    const at = new Date(iso);
    return new Intl.DateTimeFormat(locale, { weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(at);
  };
}

/** Type or say what happened; see what was understood; confirm to log it. */
export function TextLogView() {
  const t = useTranslations('TextLog');
  const locale = useLocale();
  const when = useRelativeTime();
  const [text, setText] = useState('');
  const [meds, setMeds] = useState<KnownMedication[]>([]);
  const [parsed, setParsed] = useState<ParsedLog | null>(null);
  const [listening, setListening] = useState(false);
  const [speechError, setSpeechError] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'failed'>('idle');
  const [saved, setSaved] = useState<SaveOutcome | null>(null);
  const [canListen] = useState(() => !!speechRecognitionCtor());
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchKnownMedications({ signal: controller.signal }).then(setMeds).catch(() => {});
    return () => {
      controller.abort();
      stopRef.current?.();
    };
  }, []);

  const edit = (value: string) => {
    setText(value);
    setParsed(null);
    setSaved(null);
    setStatus('idle');
  };

  function toggleListening() {
    if (listening) {
      stopRef.current?.();
      return;
    }
    setSpeechError(false);
    const stop = listen(locale, edit, (error) => {
      setListening(false);
      stopRef.current = null;
      if (error && error !== 'aborted' && error !== 'no-speech') {
        setSpeechError(true);
      }
    });
    if (stop) {
      stopRef.current = stop;
      setListening(true);
    }
  }

  async function confirm() {
    if (!parsed) {
      return;
    }
    setStatus('saving');
    try {
      setSaved(await saveParsedLog(parsed));
      setStatus('idle');
    } catch {
      setStatus('failed');
    }
  }

  if (saved) {
    return (
      <div className="space-y-3 rounded-xl bg-card p-5 shadow-sm" data-testid="text-log-saved">
        <p role="status" className="text-base font-medium">{saved.queued ? t('saved_offline') : t('saved')}</p>
        {saved.attack === 'already_ongoing' && <p className="text-sm text-muted-foreground">{t('already_ongoing')}</p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => edit('')}>{t('log_another')}</Button>
          <Button asChild variant="ghost"><Link href="/dashboard">{t('back_home')}</Link></Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-xl bg-card p-5 shadow-sm">
      <div>
        <label htmlFor="text-log-input" className="mb-1 block text-sm font-medium">{t('input_label')}</label>
        <textarea
          id="text-log-input"
          className={TEXTAREA}
          maxLength={500}
          placeholder={t('placeholder')}
          value={text}
          onChange={e => edit(e.target.value)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setParsed(parseLogText(text, meds, new Date()))} disabled={!text.trim() || listening}>
          {t('check')}
        </Button>
        {canListen && (
          <Button variant="outline" onClick={toggleListening} aria-pressed={listening}>
            {listening ? <MicOff className="mr-2 size-4" /> : <Mic className="mr-2 size-4" />}
            {listening ? t('stop_listening') : t('speak')}
          </Button>
        )}
      </div>
      {speechError && <p role="alert" className="text-sm text-destructive">{t('speech_error')}</p>}

      {parsed && isEmpty(parsed) && (
        <p className="text-sm text-muted-foreground" data-testid="text-log-nothing">{t('nothing_found')}</p>
      )}

      {parsed && !isEmpty(parsed) && (
        <div className="space-y-3" data-testid="text-log-preview">
          <div className="text-sm font-medium">{t('understood')}</div>
          <ul className="space-y-2">
            {parsed.attack && (
              <li className="rounded-lg border bg-background/60 p-3 text-sm">
                <div className="font-medium">{t(parsed.attack.attackType === 'headache' ? 'headache_started' : 'migraine_started')}</div>
                <div className="text-muted-foreground">
                  {parsed.attack.localDate ? t('yesterday') : when(parsed.attack.onsetAt)}
                  {' · '}
                  {parsed.attack.intensity ? t('intensity', { n: parsed.attack.intensity }) : t('intensity_unknown')}
                </div>
              </li>
            )}
            {parsed.doses.map((d, i) => (
              // eslint-disable-next-line react/no-array-index-key -- a read-only preview list
              <li key={i} className="rounded-lg border bg-background/60 p-3 text-sm">
                <div className="font-medium">
                  {t('took', { name: d.medication?.label ?? d.customName ?? '' })}
                  {d.dose ? ` ${d.dose}${d.unit ? ` ${d.unit}` : ''}` : ''}
                </div>
                <div className="text-muted-foreground">
                  {when(d.takenAt)}
                  {!d.medication && ` · ${t('new_medication')}`}
                </div>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">{t('check_hint')}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => void confirm()} disabled={status === 'saving'}>
              {status === 'saving' ? t('saving') : t('confirm')}
            </Button>
            {status === 'failed' && <span role="alert" className="text-sm text-destructive">{t('save_error')}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
