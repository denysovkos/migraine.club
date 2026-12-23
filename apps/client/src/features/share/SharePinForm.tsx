'use client';

import { Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** Asks whoever opened a protected share link for its PIN. */
export function SharePinForm({ wrong, busy, onSubmit }: { wrong: boolean; busy: boolean; onSubmit: (pin: string) => void }) {
  const t = useTranslations('ShareReport');
  const [pin, setPin] = useState('');

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form
        className="w-full max-w-sm space-y-4 rounded-2xl border bg-white p-6 text-slate-800"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(pin);
        }}
      >
        <Lock className="size-8 text-slate-600" aria-hidden />
        <div>
          <h1 className="text-xl font-semibold">{t('pin_title')}</h1>
          <p className="mt-1 text-sm text-slate-600">{t('pin_message')}</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="share-pin">{t('pin_input')}</Label>
          <Input
            id="share-pin"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            value={pin}
            onChange={e => setPin(e.target.value.replace(/\D/g, ''))}
            aria-invalid={wrong}
            aria-describedby={wrong ? 'share-pin-error' : undefined}
          />
          {wrong && <p id="share-pin-error" role="alert" className="text-sm text-red-700">{t('pin_wrong')}</p>}
        </div>
        <Button type="submit" className="w-full" disabled={busy || pin.length !== 6}>{t('pin_submit')}</Button>
      </form>
    </div>
  );
}
