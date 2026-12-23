'use client';

import { Check, Copy, ExternalLink } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getBaseUrl } from '@/utils/Helpers';

export type CreatedLink = { id: string; token: string; pin: string | null };

/** A new share link and its PIN. This is the only time either can be seen. */
export function CreatedShareLink({ link, onDone }: { link: CreatedLink; onDone: () => void }) {
  const t = useTranslations('ShareLinks');
  const [copied, setCopied] = useState(false);
  const url = `${getBaseUrl()}/share/${link.token}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Not allowed to copy: the link stays in the field to copy by hand.
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border bg-card p-4" data-testid="created-share-link">
      <div role="status">
        <p className="font-medium">{t('ready_title')}</p>
        <p className="mt-1 text-sm text-muted-foreground">{t('ready_once')}</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="created-link">{t('link_field')}</Label>
        <Input id="created-link" readOnly value={url} onFocus={e => e.target.select()} />
      </div>
      {link.pin && (
        <div>
          <p className="text-sm font-medium">{t('pin_field')}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums tracking-[0.2em]" data-testid="created-pin">{link.pin}</p>
          <p className="mt-1 text-[13px] text-muted-foreground">{t('pin_note')}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={copy}>
          {copied ? <Check className="mr-2 size-4" aria-hidden /> : <Copy className="mr-2 size-4" aria-hidden />}
          {copied ? t('copied') : t('copy')}
        </Button>
        <Button variant="outline" asChild>
          <a href={url} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="mr-2 size-4" aria-hidden />
            {t('open')}
          </a>
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>{t('done')}</Button>
      </div>
    </div>
  );
}
