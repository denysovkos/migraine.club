import { useEffect, useState } from 'react';

export type ClinicianPatientStatus = 'active' | 'expired' | 'revoked' | 'paused';

export type ClinicianPatient = {
  id: string;
  patientDisplayName: string;
  label: string | null;
  recipientName: string | null;
  expiresAt: string;
  dateRange: { start: string | null; end: string | null };
  claimedAt: string | null;
  lastAccessedAt: string | null;
  status: ClinicianPatientStatus;
};

export type ClaimErrorCode = 'ALREADY_CLAIMED' | 'OWN_LINK' | 'REVOKED' | 'EXPIRED' | 'CONSENT_WITHDRAWN' | 'NOT_VERIFIED_CLINICIAN' | 'FAILED';

const CLAIM_CODES: ReadonlySet<string> = new Set(['ALREADY_CLAIMED', 'OWN_LINK', 'REVOKED', 'EXPIRED', 'CONSENT_WITHDRAWN', 'NOT_VERIFIED_CLINICIAN']);

/** Why adding a shared link to the patient list was refused. */
export class ClaimError extends Error {
  constructor(public code: ClaimErrorCode) {
    super(code);
  }
}

/** Whether the signed-in user is a verified doctor. Signed out or failing: false. */
export async function fetchIsClinician(init?: RequestInit): Promise<boolean> {
  try {
    const res = await fetch('/api/clinician/me', init);
    if (!res.ok) {
      return false;
    }
    const body = await res.json();
    return body?.verified === true;
  } catch {
    return false;
  }
}

export function useIsClinician(): boolean {
  const [verified, setVerified] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetchIsClinician({ signal: controller.signal }).then((v) => {
      if (!controller.signal.aborted) {
        setVerified(v);
      }
    });
    return () => controller.abort();
  }, []);
  return verified;
}

export async function claimSharedPatient(token: string, pin: string | null = null): Promise<string> {
  const res = await fetch(`/api/share/${encodeURIComponent(token)}/claim`, {
    method: 'POST',
    ...(pin && { headers: { 'X-Share-Pin': pin } }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ClaimError(CLAIM_CODES.has(body?.code) ? body.code : 'FAILED');
  }
  return body.id as string;
}

export async function fetchClinicianPatients(): Promise<ClinicianPatient[]> {
  const res = await fetch('/api/clinician/patients', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Failed to load patients (${res.status})`);
  }
  return res.json();
}

export async function removeClinicianPatient(id: string): Promise<void> {
  const res = await fetch(`/api/clinician/patients/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok) {
    throw new Error(`Failed to remove patient (${res.status})`);
  }
}

export function clinicianPatientUrl(id: string): string {
  return `/api/clinician/patients/${encodeURIComponent(id)}`;
}
