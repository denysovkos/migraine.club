export type MonthlyStatus = 'ok' | 'approaching' | 'reached';

export type SupplyStock = {
  remaining: number;
  counted: number;
  countedAt: string | null;
  lowThreshold: number | null;
  low: boolean;
};

export type SupplyMonthly = {
  limit: number;
  used: number;
  remaining: number;
  status: MonthlyStatus;
};

export type SupplyEntry = {
  userMedicationId: string;
  label: string;
  medicationClass: string;
  stock: SupplyStock | null;
  monthly: SupplyMonthly | null;
};

export type SupplyList = { month: string; medications: SupplyEntry[] };

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function parseStock(v: unknown): SupplyStock | null {
  if (!v || typeof v !== 'object') {
    return null;
  }
  const s = v as Record<string, unknown>;
  const remaining = num(s.remaining);
  const counted = num(s.counted);
  if (remaining === null || counted === null) {
    return null;
  }
  return {
    remaining,
    counted,
    countedAt: typeof s.countedAt === 'string' ? s.countedAt : null,
    lowThreshold: num(s.lowThreshold),
    low: s.low === true,
  };
}

function parseMonthly(v: unknown): SupplyMonthly | null {
  if (!v || typeof v !== 'object') {
    return null;
  }
  const m = v as Record<string, unknown>;
  const limit = num(m.limit);
  const used = num(m.used);
  if (limit === null || used === null) {
    return null;
  }
  const status = m.status === 'reached' || m.status === 'approaching' ? m.status : 'ok';
  return { limit, used, remaining: num(m.remaining) ?? Math.max(0, limit - used), status };
}

export function parseEntry(v: unknown): SupplyEntry | null {
  if (!v || typeof v !== 'object') {
    return null;
  }
  const e = v as Record<string, unknown>;
  if (typeof e.userMedicationId !== 'string') {
    return null;
  }
  return {
    userMedicationId: e.userMedicationId,
    label: typeof e.label === 'string' ? e.label : '',
    medicationClass: typeof e.medicationClass === 'string' ? e.medicationClass : '',
    stock: parseStock(e.stock),
    monthly: parseMonthly(e.monthly),
  };
}

export function parseSupplyList(data: unknown): SupplyList {
  const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const meds = Array.isArray(d.medications) ? d.medications : [];
  return {
    month: typeof d.month === 'string' ? d.month : '',
    medications: meds.map(parseEntry).filter((e): e is SupplyEntry => e !== null),
  };
}

/** Low stock, or a monthly cap that is near or reached. */
export function needsAttention(entry: SupplyEntry): boolean {
  return !!entry.stock?.low || (!!entry.monthly && entry.monthly.status !== 'ok');
}

/** Index by medication, for screens that list medications from elsewhere. */
export function byMedication(list: SupplyList | null): Map<string, SupplyEntry> {
  return new Map((list?.medications ?? []).map(e => [e.userMedicationId, e]));
}

/**
 * Parses a whole-number input. Empty means "not tracked" (null); anything
 * that is not a whole number in range is invalid (undefined).
 */
export function parseCount(raw: string, min: number, max: number): number | null | undefined {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return null;
  }
  if (!/^\d+$/.test(trimmed)) {
    return undefined;
  }
  const n = Number(trimmed);
  return n >= min && n <= max ? n : undefined;
}
