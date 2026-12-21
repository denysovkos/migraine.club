'use client';

import type { ProdromeSymptomType } from '@/types/Episode';
import { sendOrQueue } from '@/libs/offline/outbox';

export type OpenProdrome = {
  id: string;
  feltAt: string;
  symptoms: ProdromeSymptomType[];
  /** False for the first 24 hours: the pain may still come. */
  canAnswer: boolean;
};

export type ProdromeOverview = {
  open: OpenProdrome | null;
  days: number;
  minAnswered: number;
  answered: number;
  followed: number;
  medianHours: number | null;
  signs: Array<{ symptom: ProdromeSymptomType; times: number; followed: number }>;
};

/** The warning signs still waiting for an answer, and how reliable they were. */
export async function fetchProdromes(signal?: AbortSignal): Promise<ProdromeOverview> {
  const res = await fetch('/api/prodromes', { cache: 'no-store', signal });
  if (!res.ok) {
    throw new Error('Failed to load warning signs');
  }
  return res.json() as Promise<ProdromeOverview>;
}

/** Log "I feel one coming". Works offline: queued with the time of the tap. */
export async function logProdrome(symptoms: ProdromeSymptomType[]): Promise<{ queued: boolean }> {
  const result = await sendOrQueue({
    url: '/api/prodromes',
    method: 'POST',
    body: { symptoms, feltAt: new Date().toISOString() },
    kind: 'prodrome',
  });
  if (!result.queued && !result.response.ok) {
    throw new Error('Failed to save warning signs');
  }
  return { queued: result.queued };
}

export async function answerProdrome(id: string, painCame: boolean): Promise<void> {
  const res = await fetch(`/api/prodromes/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ painCame }),
  });
  if (!res.ok) {
    throw new Error('Failed to save answer');
  }
}

export async function removeProdrome(id: string): Promise<void> {
  const res = await fetch(`/api/prodromes/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 404) {
    throw new Error('Failed to remove warning signs');
  }
}

async function followUpSetting(init?: RequestInit): Promise<boolean> {
  const res = await fetch('/api/user/prodrome-follow-up', { cache: 'no-store', ...init });
  if (!res.ok) {
    throw new Error('Failed to load or save the warning sign follow-up setting');
  }
  return (await res.json() as { enabled: boolean }).enabled;
}

export const fetchProdromeFollowUpEnabled = () => followUpSetting();

export const setProdromeFollowUpEnabled = (enabled: boolean) => followUpSetting({
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ enabled }),
});
