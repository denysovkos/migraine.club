/** The collapsible rows of the attack editor. */
export type EditorSection
  = | 'when'
    | 'pain'
    | 'symptoms'
    | 'triggers'
    | 'protectors'
    | 'medication'
    | 'phases'
    | 'notes';

const FIELD_SECTION: Record<string, EditorSection> = {
  startTime: 'when',
  onsetAt: 'when',
  endTime: 'when',
  isOngoing: 'when',
  painLocation: 'pain',
  painLocationOther: 'pain',
  painType: 'pain',
  painTypeOther: 'pain',
  symptoms: 'symptoms',
  symptomsOther: 'symptoms',
  triggers: 'triggers',
  triggersOther: 'triggers',
  protectors: 'protectors',
  prodromeSymptoms: 'phases',
  prodromeHoursBefore: 'phases',
  postdromeSymptoms: 'phases',
  postdromeHours: 'phases',
  notes: 'notes',
};

/**
 * Rows holding a field that failed validation, so the editor can open them:
 * an error inside a folded row would otherwise be invisible.
 */
export function sectionsWithErrors(errors: Record<string, unknown>): EditorSection[] {
  const sections = new Set<EditorSection>();
  for (const field of Object.keys(errors)) {
    const section = FIELD_SECTION[field];
    if (section) {
      sections.add(section);
    }
  }
  return [...sections];
}
