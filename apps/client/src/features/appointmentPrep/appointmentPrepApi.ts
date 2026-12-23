import type { AppointmentPrepSnapshot } from '@migraine/db/appointmentPrep';
import type { CreatedLink } from '@/features/share/CreatedShareLink';
import type { ClinicianReportLanguage } from '@/services/reports/clinician/config';
import { requestClinicianReportPdf } from '@/features/reports/clinician/clinicianPdf';

export type AppointmentPrepDraftListItem = {
  id: string;
  appointmentDate: string;
  visitLabel: string | null;
  clinicianName: string | null;
  visitReason: string | null;
  topConcerns: string[];
  doctorQuestions: string[];
  personalNotes: string | null;
  compareWindowDays: number;
  createdAt: string;
  updatedAt: string;
};

export type AppointmentPrepDraft = AppointmentPrepDraftListItem & {
  generatedSnapshot: AppointmentPrepSnapshot;
};

export type AppointmentPrepDraftPatch = Partial<{
  appointmentDate: string;
  visitLabel: string | null;
  clinicianName: string | null;
  visitReason: string | null;
  topConcerns: string[];
  doctorQuestions: string[];
  personalNotes: string | null;
}>;

type Send = (input: string, init?: RequestInit) => Promise<Response>;

async function requestJson<T>(input: string, init?: RequestInit, errorMessage = 'Request failed', send: Send = fetch): Promise<T> {
  const response = await send(input, init);
  if (!response.ok) {
    throw new Error(errorMessage);
  }
  return response.json() as Promise<T>;
}

export function listAppointmentPreps(): Promise<AppointmentPrepDraftListItem[]> {
  return requestJson<{ drafts: AppointmentPrepDraftListItem[] }>(
    '/api/appointment-preps',
    { cache: 'no-store' },
    'Failed to load appointment prep drafts',
  ).then(payload => payload.drafts);
}

export function createAppointmentPrep(input: {
  appointmentDate: string;
  visitLabel?: string;
  clinicianName?: string;
  visitReason?: string;
  topConcerns?: string[];
  doctorQuestions?: string[];
  personalNotes?: string;
}): Promise<{ id: string }> {
  return requestJson('/api/appointment-preps', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  }, 'Failed to create appointment prep draft');
}

export function getAppointmentPrep(id: string): Promise<AppointmentPrepDraft> {
  return requestJson<{ draft: AppointmentPrepDraft }>(
    `/api/appointment-preps/${id}`,
    { cache: 'no-store' },
    'Failed to load appointment prep draft',
  ).then(payload => payload.draft);
}

export function updateAppointmentPrep(id: string, patch: AppointmentPrepDraftPatch): Promise<AppointmentPrepDraft> {
  return requestJson<{ draft: AppointmentPrepDraft }>(
    `/api/appointment-preps/${id}`,
    {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(patch),
    },
    'Failed to save appointment prep draft',
  ).then(payload => payload.draft);
}

export function deleteAppointmentPrep(id: string): Promise<{ ok: true }> {
  return requestJson(
    `/api/appointment-preps/${id}`,
    {
      method: 'DELETE',
    },
    'Failed to delete appointment prep draft',
  );
}

export function createAppointmentPrepShareLink(prepId: string, send: Send): Promise<CreatedLink> {
  return requestJson('/api/share', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      appointmentPrepId: prepId,
      expiresInDays: 14,
      label: 'Appointment prep share',
    }),
  }, 'Failed to create doctor share link', send);
}

export async function exportAppointmentPrepPdf(prepId: string, language: ClinicianReportLanguage): Promise<Blob> {
  const response = await requestClinicianReportPdf({
    template: 'quick',
    rangePreset: 'last90',
    appointmentPrepId: prepId,
    language,
  });
  if (!response.ok) {
    throw new Error('Failed to export appointment prep PDF');
  }
  return response.blob();
}
