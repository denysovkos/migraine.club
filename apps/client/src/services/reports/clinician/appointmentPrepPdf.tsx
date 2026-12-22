import type { ClinicianReportModel } from '@/services/reports/clinician/model';
import type { ReportTexts } from '@/services/reports/clinician/reportTexts';
import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
} from '@react-pdf/renderer';

import { PdfBrandFooter, PdfBrandHeader, PdfLogoMark } from '@/services/reports/clinician/pdfBrand';
import { PDF_FONT } from '@/services/reports/clinician/pdfFonts';
import { PDF_COLORS, PDF_PAGE_BOTTOM, PDF_PAGE_TOP, PDF_PAGE_X } from '@/services/reports/clinician/pdfTheme';
import { reportTexts } from '@/services/reports/clinician/reportTexts';

const styles = StyleSheet.create({
  page: {
    paddingTop: PDF_PAGE_TOP,
    paddingBottom: PDF_PAGE_BOTTOM,
    paddingHorizontal: PDF_PAGE_X,
    fontSize: 8.5,
    fontFamily: PDF_FONT,
    backgroundColor: PDF_COLORS.canvas,
    color: PDF_COLORS.ink,
  },
  hero: {
    backgroundColor: PDF_COLORS.paper,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    border: `1 solid ${PDF_COLORS.line}`,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  brandLockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandName: {
    fontSize: 15,
    fontWeight: 700,
    color: PDF_COLORS.ink,
  },
  visitPill: {
    backgroundColor: PDF_COLORS.tint,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 9,
    border: `1 solid ${PDF_COLORS.wave}`,
  },
  visitPillText: {
    fontSize: 7.5,
    color: PDF_COLORS.action,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 21,
    fontWeight: 700,
    marginBottom: 4,
    color: PDF_COLORS.ink,
  },
  subtitle: {
    fontSize: 8.5,
    color: PDF_COLORS.muted,
    lineHeight: 1.4,
  },
  identityGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  identityCard: {
    flexGrow: 1,
    flexBasis: '40%',
    backgroundColor: PDF_COLORS.paper,
    borderRadius: 12,
    padding: 9,
    border: `1 solid ${PDF_COLORS.line}`,
  },
  identityLabel: {
    fontSize: 7.5,
    color: PDF_COLORS.muted,
    textTransform: 'uppercase',
    marginBottom: 3,
  },
  identityValue: {
    fontSize: 10,
    color: PDF_COLORS.ink,
    lineHeight: 1.35,
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  metricCard: {
    flexGrow: 1,
    flexBasis: '28%',
    backgroundColor: PDF_COLORS.paper,
    borderRadius: 14,
    padding: 10,
    border: `1 solid ${PDF_COLORS.line}`,
  },
  metricLabel: {
    fontSize: 7.5,
    color: PDF_COLORS.muted,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  metricValue: {
    fontSize: 18,
    fontWeight: 700,
    color: PDF_COLORS.ink,
    marginBottom: 2,
  },
  metricHint: {
    fontSize: 7.5,
    color: PDF_COLORS.muted,
    lineHeight: 1.35,
  },
  twoColumn: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  column: {
    flex: 1,
  },
  sectionCard: {
    backgroundColor: PDF_COLORS.paper,
    borderRadius: 16,
    padding: 12,
    border: `1 solid ${PDF_COLORS.line}`,
    minHeight: 170,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: 700,
    marginBottom: 6,
    color: PDF_COLORS.ink,
  },
  sectionIntro: {
    fontSize: 8.5,
    color: PDF_COLORS.muted,
    lineHeight: 1.35,
    marginBottom: 6,
  },
  paragraph: {
    fontSize: 8.5,
    lineHeight: 1.45,
    color: PDF_COLORS.ink,
    marginBottom: 6,
  },
  bulletList: {
    gap: 6,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  bullet: {
    fontSize: 11,
    color: PDF_COLORS.action,
    marginTop: 1,
  },
  bulletText: {
    flex: 1,
    fontSize: 8.5,
    lineHeight: 1.4,
    color: PDF_COLORS.ink,
  },
  visitNote: {
    marginTop: 10,
    backgroundColor: PDF_COLORS.canvas,
    borderRadius: 14,
    padding: 10,
    border: `1 solid ${PDF_COLORS.line}`,
  },
  visitNoteLabel: {
    fontSize: 8.5,
    textTransform: 'uppercase',
    color: PDF_COLORS.action,
    marginBottom: 4,
  },
  visitNoteText: {
    fontSize: 8.5,
    lineHeight: 1.45,
    color: PDF_COLORS.ink,
  },
  disclaimers: {
    marginTop: 8,
    paddingHorizontal: 2,
  },
  disclaimerText: {
    fontSize: 7.5,
    lineHeight: 1.35,
    color: PDF_COLORS.muted,
    marginBottom: 2,
  },
  detailHeader: {
    marginBottom: 12,
  },
  detailTitle: {
    fontSize: 20,
    fontWeight: 700,
    color: PDF_COLORS.ink,
    marginBottom: 5,
  },
  detailSubtitle: {
    fontSize: 8.5,
    color: PDF_COLORS.muted,
    lineHeight: 1.4,
  },
  detailGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  detailCardHalf: {
    flexGrow: 1,
    flexBasis: '40%',
    backgroundColor: PDF_COLORS.paper,
    borderRadius: 16,
    padding: 14,
    border: `1 solid ${PDF_COLORS.line}`,
    minHeight: 200,
  },
  detailCardFull: {
    width: '100%',
    backgroundColor: PDF_COLORS.paper,
    borderRadius: 16,
    padding: 14,
    border: `1 solid ${PDF_COLORS.line}`,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
    marginBottom: 10,
  },
  infoPill: {
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 999,
    backgroundColor: PDF_COLORS.tint,
    border: `1 solid ${PDF_COLORS.wave}`,
  },
  infoPillLabel: {
    fontSize: 7.5,
    color: PDF_COLORS.action,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  infoPillValue: {
    fontSize: 10,
    color: PDF_COLORS.ink,
  },
  explanationList: {
    gap: 8,
  },
  explanationCard: {
    borderRadius: 12,
    padding: 10,
    backgroundColor: PDF_COLORS.canvas,
    border: `1 solid ${PDF_COLORS.line}`,
  },
  explanationTitle: {
    fontSize: 10,
    fontWeight: 700,
    color: PDF_COLORS.ink,
    marginBottom: 4,
  },
  explanationText: {
    fontSize: 8.5,
    lineHeight: 1.45,
    color: PDF_COLORS.ink,
  },
  scoreRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  scoreCard: {
    flex: 1,
    backgroundColor: PDF_COLORS.canvas,
    borderRadius: 14,
    padding: 12,
    border: `1 solid ${PDF_COLORS.line}`,
  },
  scoreLabel: {
    fontSize: 7.5,
    color: PDF_COLORS.faint,
    textTransform: 'uppercase',
    marginBottom: 5,
  },
  scoreValue: {
    fontSize: 18,
    fontWeight: 700,
    color: PDF_COLORS.ink,
    marginBottom: 3,
  },
  scoreHint: {
    fontSize: 8.5,
    color: PDF_COLORS.muted,
    lineHeight: 1.35,
  },
  visualRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  visualCard: {
    flex: 1,
    backgroundColor: PDF_COLORS.paper,
    borderRadius: 16,
    padding: 14,
    border: `1 solid ${PDF_COLORS.line}`,
    minHeight: 240,
  },
  chartColumns: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    height: 108,
    marginTop: 6,
    marginBottom: 10,
  },
  chartColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  chartValue: {
    fontSize: 8.5,
    color: PDF_COLORS.action,
    marginBottom: 4,
  },
  chartBar: {
    width: 20,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    backgroundColor: PDF_COLORS.action,
  },
  chartLabel: {
    fontSize: 7.5,
    color: PDF_COLORS.muted,
    marginTop: 5,
    textAlign: 'center',
  },
  coverageBarTrack: {
    height: 18,
    borderRadius: 999,
    backgroundColor: PDF_COLORS.line,
    overflow: 'hidden',
    flexDirection: 'row',
    marginTop: 10,
    marginBottom: 12,
  },
  coverageRecorded: {
    height: '100%',
    backgroundColor: PDF_COLORS.action,
  },
  coverageMissing: {
    height: '100%',
    backgroundColor: PDF_COLORS.line,
  },
});

type SnapshotExplanation = {
  title: string;
  body: string;
};

function averageIntensityLine(model: ClinicianReportModel, texts: ReportTexts) {
  const value = model.appointmentPrep?.generatedSnapshot.attackStats.avgIntensity ?? null;
  return value === null ? texts.t('appt_avg_none') : texts.t('appt_avg', { value: texts.number(value, 1) });
}

function buildSnapshotExplanation(key: string, model: ClinicianReportModel, texts: ReportTexts): SnapshotExplanation {
  const snapshot = model.appointmentPrep?.generatedSnapshot;
  const title = texts.optional(`appt_${key}_title`);
  if (!snapshot || title === null) {
    return { title: key, body: key };
  }
  const body = texts.optional(`appt_${key}_body`, {
    recorded: snapshot.coverage.recordedDays,
    total: snapshot.coverage.totalDays,
    missing: snapshot.coverage.missingDays,
    count: snapshot.attackStats.totalAttacks,
    days: snapshot.compareWindowDays,
    acute: snapshot.currentSnapshot.acuteMedicationDays,
    migraine: snapshot.currentSnapshot.headacheBurden.migraineDays,
    headache: snapshot.currentSnapshot.headacheBurden.headacheDays,
  }) ?? key;
  return { title, body: key === 'attack_summary' ? `${body} ${averageIntensityLine(model, texts)}` : body };
}

function MetricCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <View style={styles.metricCard}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricHint}>{hint}</Text>
    </View>
  );
}

function BulletList({ items, emptyText }: { items: string[]; emptyText: string }) {
  const values = items.length > 0 ? items : [emptyText];

  return (
    <View style={styles.bulletList}>
      {values.map((item, index) => (
        // eslint-disable-next-line react/no-array-index-key
        <View key={`${index}-${item}`} style={styles.bulletRow}>
          <Text style={styles.bullet}>•</Text>
          <Text style={styles.bulletText}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

function DetailHeader({
  label,
  title,
  subtitle,
}: {
  label: string;
  title: string;
  subtitle: string;
}) {
  return (
    <View style={styles.detailHeader}>
      <PdfBrandHeader label={label} />
      <Text style={styles.detailTitle}>{title}</Text>
      <Text style={styles.detailSubtitle}>{subtitle}</Text>
    </View>
  );
}

function ExplanationList({
  items,
  emptyText,
}: {
  items: SnapshotExplanation[];
  emptyText: string;
}) {
  if (items.length === 0) {
    return <Text style={styles.paragraph}>{emptyText}</Text>;
  }

  return (
    <View style={styles.explanationList}>
      {items.map((item, index) => (
        // eslint-disable-next-line react/no-array-index-key
        <View key={`${item.title}-${index}`} style={styles.explanationCard}>
          <Text style={styles.explanationTitle}>{item.title}</Text>
          <Text style={styles.explanationText}>{item.body}</Text>
        </View>
      ))}
    </View>
  );
}

function ScoreCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <View style={styles.scoreCard}>
      <Text style={styles.scoreLabel}>{label}</Text>
      <Text style={styles.scoreValue}>{value}</Text>
      <Text style={styles.scoreHint}>{hint}</Text>
    </View>
  );
}

const MAX_ROOMY_WEEKS = 6;

function WeeklyAttackStartsVisual({
  weeklyAttackStarts,
  texts,
}: {
  texts: ReportTexts;
  weeklyAttackStarts: ClinicianReportModel['trends']['weeklyAttackStarts'];
}) {
  const maxCount = Math.max(1, ...weeklyAttackStarts.map(entry => entry.count));
  // Three months of weeks share the width: thinner bars, fewer labels.
  const crowded = weeklyAttackStarts.length > MAX_ROOMY_WEEKS;
  const labelEvery = Math.ceil(weeklyAttackStarts.length / MAX_ROOMY_WEEKS);

  return (
    <View style={[styles.chartColumns, crowded ? { gap: 3 } : {}]}>
      {weeklyAttackStarts.map((entry, index) => {
        const barHeight = Math.max(2, Math.round((entry.count / maxCount) * 72));

        return (
          <View key={entry.weekStart} style={styles.chartColumn}>
            <Text style={styles.chartValue}>{entry.count}</Text>
            <View style={[styles.chartBar, { height: barHeight }, crowded ? { width: 11, borderTopLeftRadius: 4, borderTopRightRadius: 4 } : {}]} />
            {/* A blank keeps the bars on one line. The label may be wider than its bar. */}
            <Text style={[styles.chartLabel, crowded ? { width: 34 } : {}]}>
              {index % labelEvery === 0 ? texts.shortDate(entry.weekStart) : ' '}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function TrackingQualityVisual({
  recordedDays,
  missingDays,
  totalDays,
  texts,
}: {
  texts: ReportTexts;
  recordedDays: number;
  missingDays: number;
  totalDays: number;
}) {
  const { t } = texts;
  const recordedPct = totalDays > 0 ? (recordedDays / totalDays) * 100 : 0;
  const missingPct = totalDays > 0 ? (missingDays / totalDays) * 100 : 0;

  return (
    <View>
      <View style={styles.coverageBarTrack}>
        <View style={[styles.coverageRecorded, { width: `${recordedPct}%` }]} />
        <View style={[styles.coverageMissing, { width: `${missingPct}%` }]} />
      </View>
      <View style={styles.pillRow}>
        <View style={styles.infoPill}>
          <Text style={styles.infoPillLabel}>{t('appt_recorded')}</Text>
          <Text style={styles.infoPillValue}>{t('appt_days', { days: recordedDays })}</Text>
        </View>
        <View style={styles.infoPill}>
          <Text style={styles.infoPillLabel}>{t('appt_missing')}</Text>
          <Text style={styles.infoPillValue}>{t('appt_days', { days: missingDays })}</Text>
        </View>
        <View style={styles.infoPill}>
          <Text style={styles.infoPillLabel}>{t('appt_window_short')}</Text>
          <Text style={styles.infoPillValue}>{t('appt_days', { days: totalDays })}</Text>
        </View>
      </View>
    </View>
  );
}

export function AppointmentPrepPdfDocument({ model }: { model: ClinicianReportModel }) {
  if (!model.appointmentPrep) {
    throw new Error('AppointmentPrepPdfDocument requires appointment prep data.');
  }

  const { appointmentPrep } = model;
  const texts = reportTexts(model.language);
  const { t } = texts;
  const snapshot = appointmentPrep.generatedSnapshot;
  const { coverage, currentSnapshot, compareWindowDays } = snapshot;
  const { migraineDays, headacheDays } = currentSnapshot.headacheBurden;
  const score = (value: number | null) => (value === null ? t('appt_not_completed') : texts.number(value));
  const preventiveLine = currentSnapshot.preventiveNames.join(', ') || t('appt_none_listed');
  const trackingLine = t('appt_tracking_line', { recorded: model.dataQuality.trackedDays, total: model.dataQuality.totalDays });
  const acuteMedicationLine = model.medications.topAcuteMeds
    .map(med => t('appt_med_days', { name: med.name, days: med.usageDays }))
    .join(', ') || t('appt_no_acute');
  const identityName = model.identity.name || t('patient');
  const visitLabel = appointmentPrep.visitLabel || t('appt_default_visit');
  const recentChangeExplanations = snapshot.whatChangedKeys.map(key => buildSnapshotExplanation(key, model, texts));
  const questionPromptExplanations = snapshot.questionPromptKeys.map(key => buildSnapshotExplanation(key, model, texts));
  const weeklyCounts = model.trends.weeklyAttackStarts.map(entry => entry.count);
  const weeklyAttackCaption = weeklyCounts.length > 0
    ? t('appt_weekly_caption', { min: Math.min(...weeklyCounts), max: Math.max(...weeklyCounts) })
    : t('appt_weekly_caption_none');
  const trackingCaption = t('appt_coverage_caption', {
    recorded: coverage.recordedDays,
    total: coverage.totalDays,
    missing: coverage.missingDays,
  });
  const discussionNotes = [
    t('appt_attacks_logged', { count: snapshot.attackStats.totalAttacks }),
    averageIntensityLine(model, texts),
    ...questionPromptExplanations.map(item => `${item.title}: ${item.body}`),
  ];
  const visitWhyThisMatters = [
    t('appt_matters_tracked', { name: identityName, recorded: coverage.recordedDays, days: compareWindowDays }),
    t('appt_matters_burden', { migraine: migraineDays, headache: headacheDays }),
    appointmentPrep.visitReason || t('appt_matters_default'),
  ].join(' ');
  const disclaimerCounts = new Map<string, number>();
  const disclaimerEntries = model.disclaimers.map((disclaimer) => {
    const nextCount = (disclaimerCounts.get(disclaimer) ?? 0) + 1;
    disclaimerCounts.set(disclaimer, nextCount);
    return {
      disclaimer,
      key: `${disclaimer}-${nextCount}`,
    };
  });

  return (
    <Document title={model.title} language={model.language}>
      <Page size="A4" style={styles.page}>
        <View style={styles.hero}>
          <View style={styles.brandRow}>
            <View style={styles.brandLockup}>
              <PdfLogoMark size={26} />
              <Text style={styles.brandName}>Migraine Club</Text>
            </View>
            <View style={styles.visitPill}>
              <Text style={styles.visitPillText}>{t('appt_pill')}</Text>
            </View>
          </View>

          <Text style={styles.title}>{visitLabel}</Text>
          <Text style={styles.subtitle}>{t('appt_subtitle')}</Text>

          <View style={styles.identityGrid}>
            <View style={styles.identityCard}>
              <Text style={styles.identityLabel}>{t('patient')}</Text>
              <Text style={styles.identityValue}>{identityName}</Text>
            </View>
            <View style={styles.identityCard}>
              <Text style={styles.identityLabel}>{t('appt_date')}</Text>
              <Text style={styles.identityValue}>{texts.date(appointmentPrep.appointmentDate)}</Text>
            </View>
            <View style={styles.identityCard}>
              <Text style={styles.identityLabel}>{t('appt_clinician')}</Text>
              <Text style={styles.identityValue}>{appointmentPrep.clinicianName || t('appt_no_clinician')}</Text>
            </View>
            <View style={styles.identityCard}>
              <Text style={styles.identityLabel}>{t('appt_window')}</Text>
              <Text style={styles.identityValue}>{model.range.label}</Text>
            </View>
            <View style={styles.identityCard}>
              <Text style={styles.identityLabel}>{t('appt_visit_label')}</Text>
              <Text style={styles.identityValue}>{visitLabel}</Text>
            </View>
            <View style={styles.identityCard}>
              <Text style={styles.identityLabel}>{t('timezone')}</Text>
              <Text style={styles.identityValue}>{model.timezone}</Text>
            </View>
          </View>
        </View>

        <View style={styles.metricsRow}>
          <MetricCard
            label={t('appt_migraine_days')}
            value={String(migraineDays)}
            hint={t('appt_last_days', { days: compareWindowDays })}
          />
          <MetricCard
            label={t('appt_headache_days')}
            value={String(headacheDays)}
            hint={t('appt_headache_hint', { days: compareWindowDays })}
          />
          <MetricCard
            label={t('acute_medication_days')}
            value={String(currentSnapshot.acuteMedicationDays)}
            hint={t('appt_acute_hint')}
          />
          <MetricCard
            label={t('preventives')}
            value={String(currentSnapshot.preventiveNames.length)}
            hint={preventiveLine}
          />
          <MetricCard
            label={t('appt_tracking')}
            value={t('percent', { value: model.dataQuality.trackedPct })}
            hint={trackingLine}
          />
        </View>

        <View style={styles.twoColumn}>
          <View style={styles.column}>
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>{t('appt_why_title')}</Text>
              <Text style={styles.sectionIntro}>{t('appt_why_intro')}</Text>
              {appointmentPrep.visitReason && (
                <Text style={styles.paragraph}>{appointmentPrep.visitReason}</Text>
              )}
              <BulletList
                items={appointmentPrep.topConcerns}
                emptyText={t('appt_no_concerns')}
              />
            </View>
          </View>

          <View style={styles.column}>
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>{t('appt_questions_title')}</Text>
              <Text style={styles.sectionIntro}>{t('appt_questions_intro')}</Text>
              <BulletList
                items={appointmentPrep.doctorQuestions}
                emptyText={t('appt_no_questions')}
              />
              {appointmentPrep.personalNotes && (
                <Text style={[styles.paragraph, { marginTop: 10, marginBottom: 0 }]}>{`${t('appt_personal_notes')}: ${appointmentPrep.personalNotes}`}</Text>
              )}
            </View>
          </View>
        </View>

        <View style={styles.visitNote}>
          <Text style={styles.visitNoteLabel}>{t('appt_matters_title')}</Text>
          <Text style={styles.visitNoteText}>{visitWhyThisMatters}</Text>
        </View>

        <View style={styles.disclaimers}>
          {disclaimerEntries.map(({ disclaimer, key }) => (
            <Text key={key} style={styles.disclaimerText}>
              {disclaimer}
            </Text>
          ))}
        </View>

        <PdfBrandFooter generatedAtIso={model.generatedAtIso} texts={texts} />
      </Page>

      <Page size="A4" style={styles.page}>
        <DetailHeader
          label={t('appt_pill')}
          title={t('appt_detail_title')}
          subtitle={t('appt_detail_subtitle')}
        />

        <View style={styles.detailGrid}>
          <View style={styles.detailCardHalf} wrap={false}>
            <Text style={styles.sectionTitle}>{t('appt_changed_title')}</Text>
            <Text style={styles.sectionIntro}>{t('appt_changed_intro')}</Text>
            <ExplanationList
              items={recentChangeExplanations}
              emptyText={t('appt_no_changes')}
            />
          </View>

          <View style={styles.detailCardHalf} wrap={false}>
            <Text style={styles.sectionTitle}>{t('appt_treatment_title')}</Text>
            <Text style={styles.sectionIntro}>{t('appt_treatment_intro')}</Text>
            <View style={styles.pillRow}>
              <View style={styles.infoPill}>
                <Text style={styles.infoPillLabel}>{t('preventives')}</Text>
                <Text style={styles.infoPillValue}>{preventiveLine}</Text>
              </View>
              <View style={styles.infoPill}>
                <Text style={styles.infoPillLabel}>{t('acute_medication_days')}</Text>
                <Text style={styles.infoPillValue}>
                  {currentSnapshot.acuteMedicationDays}
                </Text>
              </View>
            </View>
            <Text style={[styles.paragraph, { marginTop: 10 }]}>{t('appt_common_acute', { list: acuteMedicationLine })}</Text>
            <ExplanationList
              items={questionPromptExplanations}
              emptyText={t('appt_no_treatment_prompts')}
            />
          </View>

          <View style={styles.detailCardHalf} wrap={false}>
            <Text style={styles.sectionTitle}>{t('appt_scores_title')}</Text>
            <Text style={styles.sectionIntro}>{t('appt_scores_intro')}</Text>
            <View style={styles.scoreRow}>
              <ScoreCard
                label="HIT-6"
                value={score(currentSnapshot.questionnaireScores.hit6)}
                hint={t('appt_score_hit6')}
              />
              <ScoreCard
                label="MIDAS"
                value={score(currentSnapshot.questionnaireScores.midas)}
                hint={t('appt_score_midas')}
              />
            </View>
            <Text style={styles.paragraph}>{t('appt_scores_note')}</Text>
          </View>

          <View style={styles.detailCardHalf} wrap={false}>
            <Text style={styles.sectionTitle}>{t('appt_personal_notes')}</Text>
            <Text style={styles.sectionIntro}>{t('appt_notes_intro')}</Text>
            <Text style={styles.paragraph}>
              {appointmentPrep.personalNotes || t('appt_no_notes')}
            </Text>
            <Text style={styles.sectionTitle}>{t('appt_prompts_title')}</Text>
            <Text style={styles.sectionIntro}>{t('appt_prompts_intro')}</Text>
            <BulletList
              items={questionPromptExplanations.map(item => `${item.title}: ${item.body}`)}
              emptyText={t('appt_no_prompts')}
            />
          </View>
        </View>

        <PdfBrandFooter generatedAtIso={model.generatedAtIso} texts={texts} />
      </Page>

      <Page size="A4" style={styles.page}>
        <DetailHeader
          label={t('appt_pill')}
          title={t('appt_visuals_title')}
          subtitle={t('appt_visuals_subtitle')}
        />

        <View style={styles.visualRow}>
          <View style={styles.visualCard}>
            <Text style={styles.sectionTitle}>{t('appt_weekly_title')}</Text>
            <Text style={styles.sectionIntro}>{t('appt_weekly_intro')}</Text>
            <WeeklyAttackStartsVisual weeklyAttackStarts={model.trends.weeklyAttackStarts} texts={texts} />
            <Text style={styles.visitNoteLabel}>{t('appt_notice')}</Text>
            <Text style={styles.visitNoteText}>{weeklyAttackCaption}</Text>
          </View>

          <View style={styles.visualCard}>
            <Text style={styles.sectionTitle}>{t('appt_coverage_title')}</Text>
            <Text style={styles.sectionIntro}>{t('appt_coverage_intro')}</Text>
            <TrackingQualityVisual
              recordedDays={coverage.recordedDays}
              missingDays={coverage.missingDays}
              totalDays={coverage.totalDays}
              texts={texts}
            />
            <Text style={styles.visitNoteLabel}>{t('appt_notice')}</Text>
            <Text style={styles.visitNoteText}>{trackingCaption}</Text>
          </View>
        </View>

        <View style={styles.detailCardFull} wrap={false}>
          <Text style={styles.sectionTitle}>{t('appt_pattern_title')}</Text>
          <Text style={styles.sectionIntro}>{t('appt_pattern_intro')}</Text>
          <BulletList
            items={discussionNotes}
            emptyText={t('appt_no_pattern')}
          />
        </View>

        <PdfBrandFooter generatedAtIso={model.generatedAtIso} texts={texts} />
      </Page>
    </Document>
  );
}
