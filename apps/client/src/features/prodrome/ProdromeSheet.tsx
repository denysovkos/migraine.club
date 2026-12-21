'use client';

import type { ProdromeSymptomType } from '@/types/Episode';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { SignChips } from '@/features/episodes/SignChips';
import { showSnackbar } from '@/features/snackbar';
import { ProdromeSymptom } from '@/types/Episode';
import { logProdrome } from './prodromeApi';

const SIGNS = Object.values(ProdromeSymptom);

/** "I feel one coming": warning signs, logged without starting an attack. */
export function ProdromeSheet({ open, onOpenChange, onDidLog }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDidLog?: () => void;
}) {
  const t = useTranslations('Prodrome');
  const tOffline = useTranslations('OfflineSync');
  const [symptoms, setSymptoms] = useState<ProdromeSymptomType[]>([]);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const { queued } = await logProdrome(symptoms);
      showSnackbar({ message: queued ? tOffline('saved_offline') : t('saved') });
      setSymptoms([]);
      onOpenChange(false);
      onDidLog?.();
    } catch {
      showSnackbar({ message: t('save_error') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={t('sheet_title')}>
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">{t('sheet_hint')}</p>
        <SignChips phase="prodrome" signs={SIGNS} selected={symptoms} onChange={setSymptoms} />
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" className="min-h-11" onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
          <Button type="button" className="min-h-11" disabled={saving} onClick={() => void save()}>{t('save')}</Button>
        </div>
      </div>
    </BottomSheet>
  );
}
