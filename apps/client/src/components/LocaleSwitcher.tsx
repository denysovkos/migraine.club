'use client';

import { Check } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { AppConfig } from '@/utils/AppConfig';

import { LocaleLink } from './LocaleLink';

export const LocaleSwitcher = () => {
  const [open, setOpen] = useState(false);
  const locale = useLocale();
  const t = useTranslations('LocaleSwitcher');

  const currentLocale = AppConfig.locales.find(l => l.id === locale);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          className="gap-1.5 px-2 focus-visible:ring-offset-0"
          variant="ghost"
          aria-label={t('label', { language: currentLocale?.name ?? locale, code: locale.toUpperCase() })}
        >
          <span aria-hidden="true" className="text-xl">{currentLocale?.flag ?? '🌐'}</span>
          <span aria-hidden="true" className="text-sm font-semibold uppercase">{locale}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {AppConfig.locales.map(elt => (
          <DropdownMenuItem key={elt.id} asChild className="cursor-pointer pl-8" role="menuitemradio" aria-checked={elt.id === locale}>
            <LocaleLink locale={elt.id} onSwitch={() => setOpen(false)}>
              {elt.id === locale && <Check aria-hidden="true" className="absolute left-2 size-3.5" />}
              <span aria-hidden="true" className="mr-2">{elt.flag}</span>
              {elt.name}
            </LocaleLink>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
