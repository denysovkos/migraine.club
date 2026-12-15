import type { PostdromeSymptomType, ProdromeSymptomType } from '@/types/Episode';

/** Rough durations offered for a phase; null is "not sure". */
export const PHASE_HOUR_OPTIONS = [1, 2, 3, 6, 12, 24, 48, 72] as const;

export type AttackPhases = {
  prodromeSymptoms: ProdromeSymptomType[];
  prodromeHoursBefore: number | null;
  postdromeSymptoms: PostdromeSymptomType[];
  postdromeHours: number | null;
};

/** The phases of an episode as the API sends them, older rows included. */
export function phasesOf(ep: Partial<{
  prodromeSymptoms: ProdromeSymptomType[] | null;
  prodromeHoursBefore: number | null;
  postdromeSymptoms: PostdromeSymptomType[] | null;
  postdromeHours: number | null;
}>): AttackPhases {
  return {
    prodromeSymptoms: ep.prodromeSymptoms ?? [],
    prodromeHoursBefore: ep.prodromeHoursBefore ?? null,
    postdromeSymptoms: ep.postdromeSymptoms ?? [],
    postdromeHours: ep.postdromeHours ?? null,
  };
}

export function hasPhases(p: AttackPhases): boolean {
  return p.prodromeSymptoms.length > 0 || p.postdromeSymptoms.length > 0
    || p.prodromeHoursBefore != null || p.postdromeHours != null;
}

export function toggle<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter(v => v !== value) : [...list, value];
}

/** Parses the hours select: "" is "not sure". */
export function parseHours(value: string): number | null {
  const n = Number(value);
  return value !== '' && Number.isInteger(n) && n > 0 ? n : null;
}

/** i18n key of a phase sign, e.g. prodrome_yawning. */
export function phaseSymptomKey(phase: 'prodrome' | 'postdrome', symptom: string): string {
  return `${phase}_${symptom.toLowerCase()}`;
}
