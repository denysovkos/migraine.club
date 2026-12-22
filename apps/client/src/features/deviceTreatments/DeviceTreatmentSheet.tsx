'use client';

import type { DeviceKind, DevicePurpose } from './deviceApi';
import { DateTime } from 'luxon';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { showSnackbar } from '@/features/snackbar';
import { cn } from '@/utils/Helpers';
import { DEVICE_KINDS, deviceName, logDevice } from './deviceApi';

const PURPOSES: DevicePurpose[] = ['acute', 'preventive'];
const MAX_MINUTES = 240;
const MAX_AGE_DAYS = 30;
const localInput = (at: DateTime) => at.toFormat('yyyy-MM-dd\'T\'HH:mm');

function Choices<T extends string>({ legend, options, value, label, onChange }: {
  legend: string;
  options: readonly T[];
  value: T | null;
  label: (option: T) => string;
  onChange: (option: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(option => (
          <label
            key={option}
            className={cn(
              'flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
              value === option ? 'border-primary bg-primary text-primary-foreground' : 'bg-background',
            )}
          >
            <input type="radio" name={name} className="sr-only" checked={value === option} onChange={() => onChange(option)} />
            {label(option)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function SheetForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const t = useTranslations('DeviceTreatments');
  const tOffline = useTranslations('OfflineSync');
  const id = useId();
  const [kind, setKind] = useState<DeviceKind | null>(null);
  const [customName, setCustomName] = useState('');
  const [purpose, setPurpose] = useState<DevicePurpose>('acute');
  const [minutes, setMinutes] = useState('');
  const [openedAt] = useState(() => DateTime.now());
  const [when, setWhen] = useState(() => localInput(openedAt));
  const [saving, setSaving] = useState(false);

  const usedAt = DateTime.fromISO(when);
  const duration = minutes === '' ? undefined : Number(minutes);
  const durationOk = duration === undefined || (Number.isInteger(duration) && duration >= 1 && duration <= MAX_MINUTES);
  const whenOk = usedAt.isValid && usedAt >= openedAt.minus({ days: MAX_AGE_DAYS }) && usedAt <= openedAt;
  const valid = kind !== null && (kind !== 'other' || customName.trim() !== '') && durationOk && whenOk;

  const save = async () => {
    if (!kind || !valid) {
      return;
    }
    setSaving(true);
    try {
      const { queued } = await logDevice({
        kind,
        purpose,
        ...(kind === 'other' ? { customName: customName.trim() } : {}),
        ...(duration && kind !== 'nerve_block' ? { durationMinutes: duration } : {}),
        // An untouched time is now, to the second.
        usedAt: when === localInput(openedAt) ? new Date() : usedAt.toJSDate(),
      }, deviceName(t, kind, customName.trim()));
      showSnackbar({ message: queued ? tOffline('saved_offline') : t('saved') });
      onDone();
    } catch {
      showSnackbar({ message: t('save_error') });
      setSaving(false);
    }
  };

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <p className="text-sm text-muted-foreground">{t('intro')}</p>
      <Choices legend={t('kind_label')} options={DEVICE_KINDS} value={kind} label={k => deviceName(t, k)} onChange={setKind} />
      {kind === 'other' && (
        <div className="space-y-1">
          <Label htmlFor={`${id}-name`}>{t('custom_label')}</Label>
          <Input id={`${id}-name`} className="h-11" maxLength={80} value={customName} onChange={e => setCustomName(e.target.value)} />
        </div>
      )}
      <Choices legend={t('purpose_label')} options={PURPOSES} value={purpose} label={p => t(`purpose_${p}`)} onChange={setPurpose} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={`${id}-when`}>{t('when_label')}</Label>
          <Input
            id={`${id}-when`}
            type="datetime-local"
            className="h-11"
            value={when}
            min={localInput(openedAt.minus({ days: MAX_AGE_DAYS }))}
            max={localInput(openedAt)}
            onChange={e => setWhen(e.target.value)}
          />
        </div>
        {kind !== 'nerve_block' && (
          <div className="space-y-1">
            <Label htmlFor={`${id}-minutes`}>{t('duration_label')}</Label>
            <Input id={`${id}-minutes`} type="number" inputMode="numeric" className="h-11" min={1} max={MAX_MINUTES} value={minutes} onChange={e => setMinutes(e.target.value)} />
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" className="min-h-11" onClick={onCancel}>{t('cancel')}</Button>
        <Button type="submit" className="min-h-11" disabled={saving || !valid}>{t('save')}</Button>
      </div>
    </form>
  );
}

/** Log a device session or a nerve block. It never becomes a medication day. */
export function DeviceTreatmentSheet({ open, onOpenChange, onDidLog }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDidLog?: () => void;
}) {
  const t = useTranslations('DeviceTreatments');
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={t('log')}>
      {open && (
        <SheetForm
          onCancel={() => onOpenChange(false)}
          onDone={() => {
            onOpenChange(false);
            onDidLog?.();
          }}
        />
      )}
    </BottomSheet>
  );
}
