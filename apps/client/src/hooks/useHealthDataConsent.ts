'use client';

import { useCallback, useEffect, useState } from 'react';

import { readConfirmedConsent, rememberConsent } from '@/features/consent/consentMemory';

import { useDataVersion } from './useDataVersion';

/**
 * The wording the user agrees to. 2.0 asks for the health data on its own and
 * for the age. Earlier versions asked for everything with one tick, so people
 * who gave those are asked once more.
 */
const CONSENT_VERSION = '2.0';

type Consents = Partial<Record<string, { version: string }>>;

function isCurrent(consents: Consents | undefined): boolean {
  return ['health_data', 'terms', 'privacy'].every(type => Number.parseFloat(consents?.[type]?.version ?? '0') >= Number.parseFloat(CONSENT_VERSION));
}

type ConsentStatus = {
  hasConsent: boolean;
  isLoading: boolean;
  error: string | null;
};

export function useHealthDataConsent() {
  // Confirmed on this device before: open at once and check in the background.
  // A failed check changes nothing. Only the server's own answer does.
  const [status, setStatus] = useState<ConsentStatus>(() => {
    const confirmed = readConfirmedConsent() === CONSENT_VERSION;
    return { hasConsent: confirmed, isLoading: !confirmed, error: null };
  });

  const fetchConsentStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/user/consent');
      if (response.ok) {
        const data = await response.json();
        const hasConsent = isCurrent(data.consents);
        rememberConsent(hasConsent ? CONSENT_VERSION : null);
        setStatus({
          hasConsent,
          isLoading: false,
          error: null,
        });
      } else {
        setStatus(prev => ({
          ...prev,
          isLoading: false,
          error: 'Failed to fetch consent status',
        }));
      }
    } catch {
      setStatus(prev => ({
        ...prev,
        isLoading: false,
        error: 'Failed to fetch consent status',
      }));
    }
  }, []);

  // Fetched again when the service worker has a newer copy.
  const dataVersion = useDataVersion('/api/user/consent');
  useEffect(() => {
    fetchConsentStatus();
  }, [fetchConsentStatus, dataVersion]);

  // Could not be checked: ask again as soon as the connection is back.
  const failed = status.error !== null;
  useEffect(() => {
    if (!failed) {
      return undefined;
    }
    window.addEventListener('online', fetchConsentStatus);
    return () => window.removeEventListener('online', fetchConsentStatus);
  }, [failed, fetchConsentStatus]);

  const giveConsent = useCallback(async () => {
    try {
      const consents = ['health_data', 'terms', 'privacy'] as const;
      const responses = await Promise.all(consents.map(consentType => fetch('/api/user/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consentType,
          version: CONSENT_VERSION,
        }),
      })));

      if (responses.every(r => r.ok)) {
        rememberConsent(CONSENT_VERSION);
        setStatus({
          hasConsent: true,
          isLoading: false,
          error: null,
        });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  return {
    ...status,
    giveConsent,
    refetch: fetchConsentStatus,
  };
}
