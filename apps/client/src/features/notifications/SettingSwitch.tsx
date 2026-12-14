'use client';

import type { LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

type Props = {
  /** Id of the switch, so its label can point at it. */
  id: string;
  icon: LucideIcon;
  /** NotificationSettings keys for the label, the description and the error. */
  titleKey: string;
  descriptionKey: string;
  errorKey: string;
  load: () => Promise<boolean>;
  save: (enabled: boolean) => Promise<boolean>;
};

/**
 * An on/off notification setting stored on the server. The switch stays
 * disabled until the value has loaded, and keeps the old value when saving
 * fails.
 */
export function SettingSwitch({ id, icon: Icon, titleKey, descriptionKey, errorKey, load, save }: Props) {
  const t = useTranslations('NotificationSettings');
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    load()
      .then((value) => {
        if (!cancelled) {
          setEnabled(value);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setBusy(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [load]);

  const toggle = async (value: boolean) => {
    setBusy(true);
    setError(false);
    try {
      setEnabled(await save(value));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="rounded-lg border bg-card p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
            <div className="flex-1">
              <Label htmlFor={id} className="cursor-pointer font-medium">
                {t(titleKey)}
              </Label>
              <p className="mt-1 text-sm text-muted-foreground">{t(descriptionKey)}</p>
            </div>
          </div>
          <Switch
            id={id}
            checked={enabled === true}
            onCheckedChange={value => void toggle(value)}
            disabled={busy || enabled === null}
          />
        </div>
      </div>
      {error && (
        <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">{t(errorKey)}</div>
      )}
    </div>
  );
}
