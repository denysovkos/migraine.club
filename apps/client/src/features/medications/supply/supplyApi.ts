import type { SupplyEntry, SupplyList } from './supplyLogic';
import { parseEntry, parseSupplyList } from './supplyLogic';

/** Every tracked medication. Null when it cannot be read (offline with no copy, no consent). */
export async function fetchSupply(init?: { signal?: AbortSignal }): Promise<SupplyList | null> {
  try {
    const res = await fetch('/api/medication-supply', { signal: init?.signal });
    if (!res.ok) {
      return null;
    }
    return parseSupplyList(await res.json());
  } catch {
    return null;
  }
}

export type SupplyUpdate = {
  /** Omit to keep the current count; null stops tracking stock. */
  stockCount?: number | null;
  lowStockThreshold?: number | null;
  monthlyDoseLimit?: number | null;
};

export async function saveSupply(userMedicationId: string, update: SupplyUpdate): Promise<SupplyEntry> {
  const res = await fetch(`/api/user-medications/${userMedicationId}/supply`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(update),
  });
  const entry = res.ok ? parseEntry(await res.json()) : null;
  if (!entry) {
    throw new Error(res.status === 400 ? 'invalid' : 'failed');
  }
  return entry;
}
