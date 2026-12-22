'use client';

import type { DeviceAnswer, DeviceSession } from './deviceApi';
import { useFormatter, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { AnswerButtons } from './AnswerButtons';
import { answerDevice, deviceName, fetchDeviceSession } from './deviceApi';

type State = { kind: 'loading' | 'not_found' | 'load_error' } | { kind: 'ready'; session: DeviceSession };

/** Where the "did it help?" push of a device session lands. One tap answers. */
export function DeviceCheckIn({ id }: { id: string }) {
  const t = useTranslations('DeviceTreatments');
  const format = useFormatter();
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  useEffect(() => {
    let cancelled = false;
    fetchDeviceSession(id)
      .then(session => !cancelled && setState(session ? { kind: 'ready', session } : { kind: 'not_found' }))
      .catch(() => !cancelled && setState({ kind: 'load_error' }));
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (state.kind === 'loading') {
    return <div className="min-h-[60vh] p-6" aria-busy="true" />;
  }
  const home = () => router.replace('/dashboard');
  if (state.kind !== 'ready') {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-sm text-muted-foreground">{t(state.kind)}</p>
        <Button variant="outline" onClick={home}>{t('done')}</Button>
      </div>
    );
  }

  const { session } = state;
  const answer = async (helped: DeviceAnswer) => {
    setStatus('saving');
    try {
      await answerDevice(session.id, helped);
      setState({ kind: 'ready', session: { ...session, helped } });
      setStatus('saved');
    } catch {
      setStatus('error');
    }
  };

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col justify-center gap-6 p-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">{t('question')}</h1>
        <p className="text-sm text-muted-foreground">
          {`${deviceName(t, session.kind, session.customName)} · ${format.dateTime(new Date(session.usedAt), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`}
        </p>
      </div>
      <AnswerButtons className="min-h-14" label={t('question')} value={session.helped} disabled={status === 'saving'} onAnswer={a => void answer(a)} />
      <p className="min-h-6 text-sm" aria-live="polite">
        {status === 'saved' && t('answer_saved')}
        {status === 'error' && t('save_error')}
      </p>
      <Button variant={status === 'saved' ? 'default' : 'ghost'} onClick={home}>{t('done')}</Button>
    </div>
  );
}
