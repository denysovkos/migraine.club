import type { PreventivePlanKindType } from '@/types/Preventives';
import { PreventivePlanKind, PreventiveScheduleType } from '@/types/Preventives';

/** The same limit as ClinicWeeks in apps/server/internal/service/preventives/nextdue.go. */
const CLINIC_WEEKS = 8;

/** An injection or infusion so rare that the next one is counted from the last one given. */
export function isLongInterval(kind: PreventivePlanKindType, scheduleType: string, weeks: number): boolean {
  return (kind === PreventivePlanKind.INJECTION || kind === PreventivePlanKind.INFUSION)
    && scheduleType === PreventiveScheduleType.EVERY_N_WEEKS && weeks >= CLINIC_WEEKS;
}

/** Botox for chronic migraine: one treatment every 12 weeks. */
export const TOXIN_DEFAULTS = { weeks: 12, reminderTimes: ['09:00'] };

export const isBotulinumToxin = (name: string) => /botox|botulin|ботокс|ботул/i.test(name);
