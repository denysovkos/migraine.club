'use client';

import { Button } from '@/components/ui/button';

import { resetCookiePreferences } from './CookieBanner';

/** Lets a visitor change or withdraw their cookie choice at any time. */
export function CookieSettingsButton({ label }: { label: string }) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={resetCookiePreferences}>
      {label}
    </Button>
  );
}
