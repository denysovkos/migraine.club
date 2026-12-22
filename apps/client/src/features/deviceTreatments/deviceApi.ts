'use client';

import { sendOrQueue } from '@/libs/offline/outbox';

export const DEVICE_KINDS = ['cefaly', 'nerivio', 'gammacore', 'relivion', 'nerve_block', 'other'] as const;
export type DeviceKind = (typeof DEVICE_KINDS)[number];
export type DevicePurpose = 'acute' | 'preventive';
export type DeviceAnswer = 'yes' | 'partly' | 'no';
export const DEVICE_ANSWERS: DeviceAnswer[] = ['yes', 'partly', 'no'];

/** Product names, the same in every language. */
export const DEVICE_BRANDS = { cefaly: 'Cefaly', nerivio: 'Nerivio', gammacore: 'gammaCore', relivion: 'Relivion' } as const;

/** What a treatment is called; `t` reads the DeviceTreatments namespace. */
export function deviceName(t: (key: 'kind_nerve_block' | 'kind_other') => string, kind: string, customName?: string | null): string {
  if (kind in DEVICE_BRANDS) {
    return DEVICE_BRANDS[kind as keyof typeof DEVICE_BRANDS];
  }
  return customName || t(kind === 'nerve_block' ? 'kind_nerve_block' : 'kind_other');
}

export type DeviceSession = {
  id: string;
  kind: DeviceKind;
  customName: string | null;
  purpose: DevicePurpose;
  durationMinutes: number | null;
  usedAt: string;
  attackId: number | null;
  helped: DeviceAnswer | null;
};

export type DeviceReport = {
  kind: DeviceKind;
  customName: string | null;
  sessions: number;
  days: number;
  acute: number;
  answered: number;
  helped: number;
  partly: number;
};

export type DeviceOverview = { days: number; recent: DeviceSession[]; reports: DeviceReport[] };

const BASE = '/api/device-treatments';
const one = (id: string) => `${BASE}/${encodeURIComponent(id)}`;

export async function fetchDeviceOverview(signal?: AbortSignal): Promise<DeviceOverview> {
  const res = await fetch(BASE, { cache: 'no-store', signal });
  if (!res.ok) {
    throw new Error('Failed to load device treatments');
  }
  return res.json() as Promise<DeviceOverview>;
}

/** One session, or null when it is gone. */
export async function fetchDeviceSession(id: string): Promise<DeviceSession | null> {
  const res = await fetch(one(id), { cache: 'no-store' });
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    throw new Error('Failed to load device treatment');
  }
  return res.json() as Promise<DeviceSession>;
}

export type LogDeviceInput = {
  kind: DeviceKind;
  customName?: string;
  purpose: DevicePurpose;
  durationMinutes?: number;
  usedAt?: Date;
  attackId?: number;
};

/** Log a session. Works offline: queued with the time it was used. */
export async function logDevice(input: LogDeviceInput, label: string): Promise<{ queued: true; outboxId: string } | { queued: false; id: string }> {
  const result = await sendOrQueue({
    url: BASE,
    method: 'POST',
    body: { ...input, usedAt: (input.usedAt ?? new Date()).toISOString() },
    kind: 'device',
    label,
  });
  if (result.queued) {
    return { queued: true, outboxId: result.id };
  }
  if (!result.response.ok) {
    throw new Error('Failed to save device treatment');
  }
  return { queued: false, id: (await result.response.json() as { id: string }).id };
}

export async function answerDevice(id: string, helped: DeviceAnswer): Promise<void> {
  const res = await fetch(one(id), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ helped }),
  });
  if (!res.ok) {
    throw new Error('Failed to save answer');
  }
}

export async function removeDevice(id: string): Promise<void> {
  const res = await fetch(one(id), { method: 'DELETE' });
  if (!res.ok && res.status !== 404) {
    throw new Error('Failed to remove device treatment');
  }
}
