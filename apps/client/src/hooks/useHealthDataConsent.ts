'use client';

import { useCallback, useEffect, useState } from 'react';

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
  const [status, setStatus] = useState<ConsentStatus>({
    hasConsent: false,
    isLoading: true,
    error: null,
  });

  const fetchConsentStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/user/consent');
      if (response.ok) {
        const data = await response.json();
        setStatus({
          hasConsent: isCurrent(data.consents),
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
