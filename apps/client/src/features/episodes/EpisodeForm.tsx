'use client';

import type { EditorSection } from './editor/editorSections';
import type { EpisodeProtectorFactorKey, EpisodeTriggerFactorKey } from './episodeFactorMappings';
import type { CreateEpisodeInput, Episode, SymptomType } from '@/types/Episode';
import type { PainLevel } from '@/utils/painLevel';
import { zodResolver } from '@hookform/resolvers/zod';
import { Activity, CalendarClock, CloudLightning, NotebookPen, Pill, Shield, Sparkles, Stethoscope, Sunrise, Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';

import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { logFactorEvent } from '@/features/factors/factorsApi';
import { fetchIntake } from '@/features/intake/intakeApi';
import { upsertDoseOutcome } from '@/features/quickAdd/acuteMedsApi';
import { EditMedicationIntakeSheet } from '@/features/quickAdd/EditMedicationIntakeSheet';
import { quickAddUndoIntake } from '@/features/quickAdd/quickAddApi';
import { TakeMedicationSheet } from '@/features/quickAdd/TakeMedicationSheet';
import { showSnackbar } from '@/features/snackbar';
import { sendOrQueue } from '@/libs/offline/outbox';
import { getBuiltInFactorsByType } from '@/services/factors/factorCatalog';
import { sortTriggersByIntake } from '@/services/intake/intakeTriggerPriority';
import {
  CreateEpisodeSchema,
  PainLocation,
  PainType,
  Symptom,
} from '@/types/Episode';

import { cn } from '@/utils/Helpers';
import { normalizeToPainLevel, painLevelDisplay } from '@/utils/painLevel';
import { AttackPhasesFields } from './AttackPhases';
import { phasesOf, phaseSymptomKey } from './attackPhases';
import { attackTimeSummary } from './editor/attackTimeSummary';
import { Chip, ChipGroup } from './editor/Chip';
import { DetailRow } from './editor/DetailRow';
import { sectionsWithErrors } from './editor/editorSections';
import { PainMeter } from './editor/PainMeter';
import {
  PROTECTOR_KEY_TO_VALUE,
  PROTECTOR_VALUE_TO_KEY,
  TRIGGER_KEY_TO_VALUE,
  TRIGGER_VALUE_TO_KEY,
} from './episodeFactorMappings';

/**
 * Convert a Date to local datetime-local input format (YYYY-MM-DDTHH:mm)
 * Uses local timezone methods to display in user's timezone
 */
function toLocalDateTimeString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

type EpisodeFormProps = {
  episode?: Episode;
  onSuccess?: () => void;
  onRefreshEpisode?: () => void;
  onDelete?: () => void;
  isDeleting?: boolean;
  /** Rendered between the summary card and the detail rows (the pain timeline). */
  afterSummary?: React.ReactNode;
  /** Rendered under the detail rows (weather, cycle, community). */
  context?: React.ReactNode;
};

function toInputValue(iso?: string): string {
  return iso ? toLocalDateTimeString(new Date(iso)) : '';
}

function fromInputValue(value: string): string | undefined {
  return value ? new Date(value).toISOString() : undefined;
}

function toLocalDate(isoLike?: string): string | undefined {
  const date = isoLike ? new Date(isoLike) : new Date();
  if (Number.isNaN(date.getTime())) {
    return undefined;
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function EpisodeForm({ episode, onSuccess, onRefreshEpisode, onDelete, isDeleting, afterSummary, context }: EpisodeFormProps) {
  const t = useTranslations('EpisodeForm');
  const tEd = useTranslations('AttackEditor');
  const tLevel = useTranslations('painLevel');
  const tPhases = useTranslations('AttackPhases');
  const locale = useLocale();
  const [openSections, setOpenSections] = useState<Set<EditorSection>>(() => new Set());
  // "Now" for the time summary, fixed per mount so rendering stays pure.
  const [renderedAt] = useState(() => new Date());
  // The server stores onset = start when none was given; only a real
  // difference is worth showing as its own field.
  const [showOnset, setShowOnset] = useState(() => {
    const onset = (episode as any)?.onsetAt;
    return !!onset && Math.abs(new Date(onset).getTime() - new Date(episode!.startTime).getTime()) >= 60_000;
  });
  const toggleSection = (section: EditorSection) => setOpenSections((prev) => {
    const next = new Set(prev);
    if (next.has(section)) {
      next.delete(section);
    } else {
      next.add(section);
    }
    return next;
  });
  const tDetail = useTranslations('EpisodeDetail');
  const tEpisodes = useTranslations('Episodes');
  const tOffline = useTranslations('OfflineSync');
  const tFactors = useTranslations('Factors' as never) as (key: string) => string;
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [takeOpen, setTakeOpen] = useState(false);
  const [editIntakeOpen, setEditIntakeOpen] = useState(false);
  const [savingDoseOutcomeId, setSavingDoseOutcomeId] = useState<string | null>(null);
  const [editIntakeState, setEditIntakeState] = useState<{
    intakeId: string | null;
    label: string;
    dose: string | null;
    unit: string | null;
    unitIsCustom: boolean;
  } | null>(null);

  const isEditing = !!episode;
  const [intakeTriggerKeys, setIntakeTriggerKeys] = useState<string[]>([]);
  useEffect(() => {
    let mounted = true;
    fetchIntake()
      .then((dto) => {
        if (mounted) {
          setIntakeTriggerKeys(dto.answers.triggers?.keys ?? []);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);
  const triggerOptions = useMemo(
    () => sortTriggersByIntake(getBuiltInFactorsByType('trigger'), intakeTriggerKeys),
    [intakeTriggerKeys],
  );
  const protectorOptions = useMemo(() => getBuiltInFactorsByType('protector'), []);
  const initialSelectedTriggerKeys = useMemo(
    () => (episode?.triggers ?? []).map(trigger => TRIGGER_VALUE_TO_KEY[trigger]).filter(Boolean) as EpisodeTriggerFactorKey[],
    [episode?.triggers],
  );
  const initialSelectedProtectorKeys = useMemo(
    () => (episode?.protectors ?? []).map(protector => PROTECTOR_VALUE_TO_KEY[protector]).filter(Boolean) as EpisodeProtectorFactorKey[],
    [episode?.protectors],
  );
  const [selectedTriggerKeys, setSelectedTriggerKeys] = useState<EpisodeTriggerFactorKey[]>(initialSelectedTriggerKeys);
  const [selectedProtectorKeys, setSelectedProtectorKeys] = useState<EpisodeProtectorFactorKey[]>(initialSelectedProtectorKeys);

  const form = useForm<CreateEpisodeInput, any, CreateEpisodeInput>({
    resolver: zodResolver(CreateEpisodeSchema) as any,
    defaultValues: episode
      ? {
          attackType: episode.attackType ?? 'migraine',
          startTime: new Date(episode.startTime).toISOString(),
          onsetAt: (episode as any).onsetAt ? new Date((episode as any).onsetAt).toISOString() : undefined,
          // Only set endTime when it exists; avoid defaulting to now for ongoing episodes
          endTime: episode.endTime ? new Date(episode.endTime).toISOString() : undefined,
          isOngoing: episode.isOngoing,
          intensity: normalizeToPainLevel(episode.intensity) ?? 3,
          painLocation: episode.painLocation,
          painLocationOther: episode.painLocationOther ?? undefined,
          painType: episode.painType,
          painTypeOther: episode.painTypeOther ?? undefined,
          symptoms: episode.symptoms,
          symptomsOther: episode.symptomsOther ?? undefined,
          ...phasesOf(episode),
          triggers: episode.triggers,
          protectors: episode.protectors,
          triggersOther: episode.triggersOther ?? undefined,
          notes: episode.notes ?? undefined,
        }
      : {
          attackType: 'migraine',
          startTime: new Date().toISOString(),
          intensity: 3,
          painLocation: PainLocation.WHOLE_HEAD,
          painType: PainType.THROBBING,
          symptoms: [],
          ...phasesOf({}),
          triggers: [],
          protectors: [],
          isOngoing: false,
        },
  });

  // A pain reading can raise the attack's peak on the server; follow it so a
  // save never writes back a stale intensity. (The form stays mounted, so the
  // pain timeline inside it keeps its state.)
  const savedIntensity = episode ? normalizeToPainLevel(episode.intensity) : null;
  useEffect(() => {
    if (savedIntensity !== null) {
      form.setValue('intensity', savedIntensity);
    }
  }, [savedIntensity, form]);

  const isOngoing = form.watch('isOngoing');
  const attackType = form.watch('attackType') ?? 'migraine';
  const intensity = normalizeToPainLevel(form.watch('intensity'));
  const startTime = form.watch('startTime');
  const onsetAt = form.watch('onsetAt');
  const endTime = form.watch('endTime');
  const notes = form.watch('notes');
  const painLocation = form.watch('painLocation');
  const painType = form.watch('painType');
  const symptoms = form.watch('symptoms');
  const phases = phasesOf({
    prodromeSymptoms: form.watch('prodromeSymptoms'),
    prodromeHoursBefore: form.watch('prodromeHoursBefore'),
    postdromeSymptoms: form.watch('postdromeSymptoms'),
    postdromeHours: form.watch('postdromeHours'),
  });
  const hasOtherTriggerSelected = selectedTriggerKeys.includes('other');

  const onSubmit = async (data: CreateEpisodeInput) => {
    setIsSubmitting(true);
    setError(null);

    try {
      const cleanData: CreateEpisodeInput = {
        ...data,
        triggers: selectedTriggerKeys.map(key => TRIGGER_KEY_TO_VALUE[key]),
        protectors: selectedProtectorKeys.map(key => PROTECTOR_KEY_TO_VALUE[key]),
      } as CreateEpisodeInput;

      // When editing, avoid sending endTime if episode is marked ongoing to prevent server-side 400
      if (isEditing && cleanData.isOngoing) {
        // remove endTime from payload entirely
        delete (cleanData as any).endTime;
      }

      const url = isEditing
        ? `/api/episodes/${episode.id}`
        : '/api/episodes';
      const method: 'PATCH' | 'POST' = isEditing ? 'PATCH' : 'POST';

      // Queued on the device when offline; the form already carries explicit
      // start/end times, so a late sync stores exactly what was entered.
      const result = await sendOrQueue({
        url,
        method,
        body: cleanData,
        kind: isEditing ? 'attack_update' : 'attack',
      });

      if (result.queued) {
        showSnackbar({ message: tOffline('saved_offline') });
      } else if (!result.response.ok) {
        const errorData = await result.response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to save episode');
      }

      const localDate = toLocalDate(cleanData.startTime);
      const newTriggerKeys = selectedTriggerKeys.filter(key => !initialSelectedTriggerKeys.includes(key));
      const newProtectorKeys = selectedProtectorKeys.filter(key => !initialSelectedProtectorKeys.includes(key));
      const factorWrites = [
        ...newTriggerKeys.map(key =>
          logFactorEvent({ displayName: key, type: 'trigger', localDate })),
        ...newProtectorKeys.map(key =>
          logFactorEvent({ displayName: key, type: 'protector', localDate })),
      ];

      if (factorWrites.length > 0) {
        const factorResults = await Promise.allSettled(factorWrites);
        if (factorResults.some(result => result.status === 'rejected')) {
          showSnackbar({ message: tFactors('save_error') });
        }
      }

      if (onSuccess) {
        onSuccess();
      } else {
        router.push('/dashboard');
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleSymptom = (symptom: SymptomType) => {
    const current = symptoms || [];
    const updated = current.includes(symptom)
      ? current.filter(s => s !== symptom)
      : [...current, symptom];
    form.setValue('symptoms', updated as SymptomType[]);
  };

  const toggleFactorKey = <TKey extends string>(
    selectedKeys: TKey[],
    setSelectedKeys: (value: TKey[]) => void,
    key: TKey,
  ) => {
    const updated = selectedKeys.includes(key)
      ? selectedKeys.filter(item => item !== key)
      : [...selectedKeys, key];
    setSelectedKeys(updated);
  };

  async function saveDoseOutcome(args: {
    doseId: string;
    helped: 'yes' | 'partly' | 'no';
    backToNormalFunction?: boolean | null;
    timeToReliefMinutes?: number | null;
  }) {
    try {
      setSavingDoseOutcomeId(args.doseId);
      await upsertDoseOutcome(args);
      onRefreshEpisode?.();
      showSnackbar({ message: t('acute_outcome_saved') });
    } catch (e: any) {
      showSnackbar({ message: e?.message || t('acute_outcome_save_failed') });
    } finally {
      setSavingDoseOutcomeId(null);
    }
  }

  const intakes = episode?.medicationIntakes ?? [];
  const optionLabel = (options: { key: string; translationKey: string }[], key: string) => {
    const option = options.find(o => o.key === key);
    return option ? tFactors(option.translationKey) : key;
  };
  const list = (items: (string | null | undefined)[]) => items.filter(Boolean).join(', ');

  const time = attackTimeSummary({
    start: startTime ? new Date(startTime) : renderedAt,
    end: endTime ? new Date(endTime) : null,
    isOngoing: !!isOngoing,
    now: renderedAt,
    locale,
  });
  const whenSummary = [
    time.when,
    time.duration ? (isOngoing ? tEd('so_far', { duration: time.duration }) : time.duration) : null,
    !isOngoing && !endTime ? tEd('end_missing') : null,
  ].filter(Boolean).join(', ');

  const painSummary = list([
    painLocation === PainLocation.OTHER && form.watch('painLocationOther')
      ? form.watch('painLocationOther')
      : t(`pain_location_${painLocation.toLowerCase()}` as any),
    painType === PainType.OTHER && form.watch('painTypeOther')
      ? form.watch('painTypeOther')
      : t(`pain_type_${painType.toLowerCase()}` as any),
  ]);
  const symptomsSummary = list([
    ...(symptoms ?? []).filter(s => s !== Symptom.OTHER).map(s => t(`symptom_${s.toLowerCase()}` as any)),
    (symptoms ?? []).includes(Symptom.OTHER) ? (form.watch('symptomsOther') || t('symptom_other')) : null,
  ]);
  const triggersSummary = list(selectedTriggerKeys.map(key =>
    key === 'other' && form.watch('triggersOther') ? form.watch('triggersOther') : optionLabel(triggerOptions, key)));
  const protectorsSummary = list(selectedProtectorKeys.map(key => optionLabel(protectorOptions, key)));
  const medicationSummary = list(intakes.map(mi => mi.label));
  const phasePart = (phase: 'prodrome' | 'postdrome', signs: string[], hours: number | null) => {
    const parts = [
      signs.length > 0 ? signs.map(s => tPhases(phaseSymptomKey(phase, s))).join(', ') : null,
      hours != null ? tPhases(phase === 'prodrome' ? 'prodrome_hours_value' : 'postdrome_hours_value', { hours }) : null,
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(' · ') : null;
  };
  const phasesText = [
    phasePart('prodrome', phases.prodromeSymptoms, phases.prodromeHoursBefore),
    phasePart('postdrome', phases.postdromeSymptoms, phases.postdromeHours),
  ].filter(Boolean).join('; ');

  const setOngoing = (next: boolean) => {
    form.setValue('isOngoing', next, { shouldDirty: true });
    if (next) {
      form.setValue('endTime', undefined, { shouldDirty: true });
      form.clearErrors('endTime');
    } else if (!form.getValues('endTime')) {
      // An attack that is over needs an end: start from now, never before the start.
      const start = new Date(form.getValues('startTime') ?? Date.now()).getTime();
      form.setValue('endTime', new Date(Math.max(Date.now(), start)).toISOString(), { shouldDirty: true });
    }
  };

  const openFailingSections = (errors: Record<string, unknown>) => {
    const failing = sectionsWithErrors(errors);
    if (failing.length > 0) {
      setOpenSections(prev => new Set([...prev, ...failing]));
    }
  };

  const dateTimeField = (name: 'startTime' | 'onsetAt' | 'endTime', label: string, extra?: React.ReactNode) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem className="space-y-1.5">
          <FormLabel className="text-sm font-medium">{label}</FormLabel>
          <div className="flex items-center gap-2">
            <FormControl>
              <Input
                type="datetime-local"
                name={field.name}
                ref={field.ref}
                onBlur={field.onBlur}
                value={toInputValue(field.value as string | undefined)}
                onChange={e => field.onChange(fromInputValue(e.target.value))}
                className="min-h-11 max-w-[16rem] rounded-xl bg-[var(--mc-surface)]"
              />
            </FormControl>
            {extra}
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  const otherInput = (name: 'painLocationOther' | 'painTypeOther' | 'symptomsOther' | 'triggersOther', placeholder: string) => (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormControl>
            <Input {...field} value={field.value ?? ''} placeholder={placeholder} aria-label={placeholder} className="min-h-11 rounded-xl bg-[var(--mc-surface)]" />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );

  const onsetRemove = (
    <Button
      type="button"
      variant="ghost"
      className="min-h-11"
      onClick={() => {
        form.setValue('onsetAt', undefined, { shouldDirty: true });
        setShowOnset(false);
      }}
    >
      {tEd('onset_remove')}
    </Button>
  );

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit, openFailingSections)} className="mx-auto max-w-2xl space-y-4" noValidate>
        {error && (
          <div role="alert" className="rounded-xl bg-destructive/15 p-3 text-sm text-destructive">
            {error}
          </div>
        )}

        <section className="mc-card space-y-5" data-testid="attack-summary" aria-label={tEd('peak_label')}>
          <div role="radiogroup" aria-label={tEd('type_group')} className="inline-flex rounded-full bg-[var(--mc-bg-subtle)] p-1">
            {(['migraine', 'headache'] as const).map((value) => {
              const active = attackType === value;
              const Icon = value === 'migraine' ? Sparkles : Activity;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={isSubmitting}
                  onClick={() => form.setValue('attackType', value, { shouldDirty: true })}
                  className={cn(
                    'mc-ring inline-flex min-h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium motion-safe:transition-colors',
                    active
                      ? 'bg-[var(--mc-surface)] text-[var(--mc-fg)] shadow-[var(--mc-shadow-sm)]'
                      : 'text-[var(--mc-fg-muted)] hover:text-[var(--mc-fg)]',
                  )}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  {tEpisodes(`type_${value}` as any)}
                </button>
              );
            })}
          </div>

          <div>
            <div className="text-sm text-[var(--mc-fg-muted)]">{tEd('peak_label')}</div>
            <div className="mt-1 flex items-baseline gap-3" aria-live="polite">
              <span className="font-display text-[64px] font-light leading-none tabular-nums text-[var(--mc-fg)]" data-testid="attack-peak">
                {intensity ? painLevelDisplay(intensity) : '–'}
              </span>
              {intensity && <span className="text-lg text-[var(--mc-fg)]">{tLevel(`level_${intensity}` as any)}</span>}
            </div>
          </div>

          <PainMeter
            value={intensity}
            onChange={(level: PainLevel) => form.setValue('intensity', level, { shouldDirty: true })}
            disabled={isSubmitting}
            label={tEd('peak_label')}
          />

          <div className="border-t border-[var(--mc-border)] pt-1">
            <DetailRow
              icon={CalendarClock}
              label={tEd('when_label')}
              summary={whenSummary}
              placeholder={tEd('add')}
              open={openSections.has('when')}
              onToggle={() => toggleSection('when')}
              testId="row-when"
            >
              <div className="space-y-4">
                {dateTimeField('startTime', tEd('started_label'))}
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <label htmlFor="attack-ongoing" className="text-sm font-medium">{tEd('still_going_label')}</label>
                    {isOngoing && <p className="text-sm text-muted-foreground">{tEd('still_going_hint')}</p>}
                  </div>
                  <Switch id="attack-ongoing" checked={!!isOngoing} onCheckedChange={setOngoing} />
                </div>
                {!isOngoing && dateTimeField('endTime', tEd('ended_label'))}
                {showOnset
                  ? dateTimeField('onsetAt', tEd('onset_label'), onsetRemove)
                  : (
                      <button
                        type="button"
                        className="mc-ring rounded text-sm font-medium text-[var(--mc-brand)] underline-offset-4 hover:underline"
                        onClick={() => {
                          setShowOnset(true);
                          if (!onsetAt) {
                            form.setValue('onsetAt', form.getValues('startTime'), { shouldDirty: true });
                          }
                        }}
                      >
                        {tEd('onset_add')}
                      </button>
                    )}
              </div>
            </DetailRow>
          </div>
        </section>

        {afterSummary}

        <section className="mc-card py-1 md:py-2" aria-label={t('symptoms_label')}>
          <DetailRow
            icon={Stethoscope}
            label={tEd('row_pain')}
            summary={painSummary}
            placeholder={tEd('add')}
            open={openSections.has('pain')}
            onToggle={() => toggleSection('pain')}
            testId="row-pain"
          >
            <div className="space-y-4">
              <ChipGroup label={tEd('where_label')}>
                {Object.values(PainLocation).map(location => (
                  <Chip
                    key={location}
                    selected={painLocation === location}
                    disabled={isSubmitting}
                    onClick={() => form.setValue('painLocation', location, { shouldDirty: true })}
                  >
                    {t(`pain_location_${location.toLowerCase()}` as any)}
                  </Chip>
                ))}
              </ChipGroup>
              {painLocation === PainLocation.OTHER && otherInput('painLocationOther', t('pain_location_other_placeholder'))}
              <ChipGroup label={tEd('feels_label')}>
                {Object.values(PainType).map(type => (
                  <Chip
                    key={type}
                    selected={painType === type}
                    disabled={isSubmitting}
                    onClick={() => form.setValue('painType', type, { shouldDirty: true })}
                  >
                    {t(`pain_type_${type.toLowerCase()}` as any)}
                  </Chip>
                ))}
              </ChipGroup>
              {painType === PainType.OTHER && otherInput('painTypeOther', t('pain_type_other_placeholder'))}
            </div>
          </DetailRow>

          <DetailRow
            icon={Activity}
            label={tEd('row_symptoms')}
            summary={symptomsSummary}
            placeholder={tEd('add')}
            open={openSections.has('symptoms')}
            onToggle={() => toggleSection('symptoms')}
            testId="row-symptoms"
          >
            <div className="space-y-3">
              <ChipGroup>
                {Object.values(Symptom).map(symptom => (
                  <Chip
                    key={symptom}
                    selected={!!symptoms?.includes(symptom)}
                    disabled={isSubmitting}
                    onClick={() => toggleSymptom(symptom)}
                  >
                    {t(`symptom_${symptom.toLowerCase()}` as any)}
                  </Chip>
                ))}
              </ChipGroup>
              {symptoms?.includes(Symptom.OTHER) && otherInput('symptomsOther', t('symptoms_other_placeholder'))}
            </div>
          </DetailRow>

          <DetailRow
            icon={CloudLightning}
            label={tEd('row_triggers')}
            summary={triggersSummary}
            placeholder={tEd('add')}
            open={openSections.has('triggers')}
            onToggle={() => toggleSection('triggers')}
            testId="row-triggers"
          >
            <div className="space-y-3">
              <ChipGroup>
                {triggerOptions.map((trigger) => {
                  const triggerKey = trigger.key as EpisodeTriggerFactorKey;
                  return (
                    <Chip
                      key={trigger.key}
                      selected={selectedTriggerKeys.includes(triggerKey)}
                      disabled={isSubmitting}
                      onClick={() => toggleFactorKey(selectedTriggerKeys, setSelectedTriggerKeys, triggerKey)}
                    >
                      {tFactors(trigger.translationKey)}
                    </Chip>
                  );
                })}
              </ChipGroup>
              {hasOtherTriggerSelected && otherInput('triggersOther', t('triggers_other_placeholder'))}
            </div>
          </DetailRow>

          <DetailRow
            icon={Shield}
            label={tEd('row_protectors')}
            summary={protectorsSummary}
            placeholder={tEd('add')}
            open={openSections.has('protectors')}
            onToggle={() => toggleSection('protectors')}
            testId="row-protectors"
          >
            <ChipGroup>
              {protectorOptions.map((protector) => {
                const protectorKey = protector.key as EpisodeProtectorFactorKey;
                return (
                  <Chip
                    key={protector.key}
                    selected={selectedProtectorKeys.includes(protectorKey)}
                    disabled={isSubmitting}
                    onClick={() => toggleFactorKey(selectedProtectorKeys, setSelectedProtectorKeys, protectorKey)}
                  >
                    {tFactors(protector.translationKey)}
                  </Chip>
                );
              })}
            </ChipGroup>
          </DetailRow>

          {isEditing && (
            <DetailRow
              icon={Pill}
              label={tEd('row_medication')}
              summary={medicationSummary}
              placeholder={tEd('none_logged')}
              open={openSections.has('medication')}
              onToggle={() => toggleSection('medication')}
              testId="row-medication"
            >
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">{tEd('meds_hint')}</p>
                {intakes.length > 0 && (
                  <ul className="divide-y divide-[var(--mc-border)]">
                    {intakes.map((mi) => {
                      const takenAt = new Date(mi.takenAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
                      const suffix = [mi.dose, mi.unit].filter(Boolean).join(' ');
                      return (
                        <li key={mi.id} className="flex items-center justify-between gap-3 py-2">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium">{mi.label}</div>
                            <div className="text-sm text-muted-foreground tabular-nums">
                              {[takenAt, suffix].filter(Boolean).join(', ')}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              className="min-h-11"
                              onClick={() => {
                                setEditIntakeState({
                                  intakeId: mi.id,
                                  label: mi.label,
                                  dose: mi.dose ?? null,
                                  unit: mi.unit ?? null,
                                  unitIsCustom: mi.unitIsCustom,
                                });
                                setEditIntakeOpen(true);
                              }}
                            >
                              Edit
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              className="min-h-11 text-muted-foreground"
                              onClick={async () => {
                                try {
                                  await quickAddUndoIntake(mi.id);
                                  onRefreshEpisode?.();
                                } catch (e: any) {
                                  showSnackbar({ message: e?.message || 'Failed to remove intake' });
                                }
                              }}
                            >
                              Remove
                            </Button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <Button type="button" variant="outline" className="min-h-11 rounded-full" onClick={() => setTakeOpen(true)}>
                  <Pill className="mr-1.5 size-4" aria-hidden="true" />
                  {t('medication_intakes_add')}
                </Button>

                {!episode?.isOngoing && (episode?.attackTreatment?.doses?.length ?? 0) > 0 && (
                  <div className="space-y-3 rounded-xl bg-[var(--mc-bg-subtle)] p-3" data-testid="dose-outcomes">
                    <div className="text-sm font-medium">{tEd('outcome_title')}</div>
                    {episode!.attackTreatment!.doses.map(dose => (
                      <div key={dose.doseId} className="space-y-2">
                        <div className="text-sm">{dose.medicationLabel}</div>
                        <div className="flex flex-wrap gap-2">
                          {(['yes', 'partly', 'no'] as const).map(helped => (
                            <Chip
                              key={helped}
                              selected={dose.outcome?.helped === helped}
                              disabled={savingDoseOutcomeId === dose.doseId}
                              onClick={() => saveDoseOutcome({ doseId: dose.doseId, helped })}
                            >
                              {t(`acute_helped_${helped}`)}
                            </Chip>
                          ))}
                          <Chip
                            selected={dose.outcome?.backToNormalFunction === true}
                            disabled={savingDoseOutcomeId === dose.doseId}
                            onClick={() => saveDoseOutcome({
                              doseId: dose.doseId,
                              helped: dose.outcome?.helped ?? 'partly',
                              backToNormalFunction: true,
                            })}
                          >
                            {t('acute_back_to_function')}
                          </Chip>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </DetailRow>
          )}

          <DetailRow
            icon={Sunrise}
            label={tPhases('section_title')}
            summary={phasesText ? <span data-testid="attack-phases">{phasesText}</span> : undefined}
            placeholder={tEd('add')}
            open={openSections.has('phases')}
            onToggle={() => toggleSection('phases')}
            testId="row-phases"
          >
            <AttackPhasesFields
              value={phases}
              onChange={(next) => {
                form.setValue('prodromeSymptoms', next.prodromeSymptoms, { shouldDirty: true });
                form.setValue('prodromeHoursBefore', next.prodromeHoursBefore, { shouldDirty: true });
                form.setValue('postdromeSymptoms', next.postdromeSymptoms, { shouldDirty: true });
                form.setValue('postdromeHours', next.postdromeHours, { shouldDirty: true });
              }}
            />
          </DetailRow>

          <DetailRow
            icon={NotebookPen}
            label={tEd('row_notes')}
            summary={notes}
            placeholder={tEd('add')}
            open={openSections.has('notes')}
            onToggle={() => toggleSection('notes')}
            testId="row-notes"
          >
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <textarea
                      {...field}
                      value={field.value ?? ''}
                      rows={4}
                      aria-label={tEd('row_notes')}
                      className="mc-ring flex w-full rounded-xl border border-[var(--mc-border)] bg-[var(--mc-surface)] px-3 py-2 text-[15px] leading-relaxed"
                      placeholder={t('notes_placeholder')}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </DetailRow>
        </section>

        {context}

        <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 pt-2 md:bottom-6">
          <div className="mx-auto flex max-w-md items-center gap-1.5 rounded-full border border-[var(--mc-border)] bg-[var(--mc-surface)]/95 p-1.5 shadow-[var(--mc-shadow-lg)] backdrop-blur">
            <Button
              type="button"
              variant="ghost"
              className="min-h-12 rounded-full px-5"
              onClick={() => router.back()}
            >
              {t('cancel_button')}
            </Button>
            <Button type="submit" disabled={isSubmitting} className="min-h-12 flex-1 rounded-full text-[15px] font-semibold">
              {isSubmitting
                ? t('saving')
                : isEditing
                  ? tEd('save_changes')
                  : t('save_button')}
            </Button>
          </div>
        </div>

        {isEditing && onDelete && (
          <div className="flex justify-center pb-2 pt-4">
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={onDelete}
              disabled={!!isDeleting || isSubmitting}
            >
              <Trash2 className="mr-1.5 size-4" aria-hidden="true" />
              {isDeleting ? tDetail('deleting') : tEd('delete_attack')}
            </Button>
          </div>
        )}
      </form>
      <TakeMedicationSheet
        open={takeOpen}
        onOpenChange={setTakeOpen}
        episodeId={episode?.id ?? null}
        onDidLog={() => {
          onRefreshEpisode?.();
        }}
      />

      <EditMedicationIntakeSheet
        open={editIntakeOpen}
        onOpenChange={setEditIntakeOpen}
        intakeId={editIntakeState?.intakeId ?? null}
        label={editIntakeState?.label ?? 'Medication'}
        initialDose={editIntakeState?.dose ?? null}
        initialUnit={editIntakeState?.unit ?? null}
        initialUnitIsCustom={editIntakeState?.unitIsCustom ?? false}
        onSaved={() => onRefreshEpisode?.()}
      />
    </Form>
  );
}
