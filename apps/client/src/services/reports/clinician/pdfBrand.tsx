import type { ReportTexts } from './reportTexts';
import { Circle, Font, Path, StyleSheet, Svg, Text, View } from '@react-pdf/renderer';

import { MARK_HEAD, MARK_RING, MARK_STROKE, MARK_WAVES } from '@/utils/brandMark';
import { PDF_COLORS, PDF_PAGE_X, SITE_LABEL } from './pdfTheme';

/**
 * react-pdf hyphenates by English rules, which breaks German words in the
 * wrong place ("let-zten"). Words stay whole; only one too long for any
 * column is cut, so it can't run out of its box.
 */
const LONGEST_WORD = 30;

// eslint-disable-next-line react-refresh/only-export-components
export function keepWordsWhole(word: string): string[] {
  return word.match(new RegExp(`.{1,${LONGEST_WORD}}`, 'gsu')) ?? [word];
}

Font.registerHyphenationCallback(keepWordsWhole);

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    marginBottom: 16,
    borderBottom: `1 solid ${PDF_COLORS.line}`,
  },
  lockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  brandName: {
    fontSize: 12,
    fontFamily: 'Helvetica-Bold',
    color: PDF_COLORS.ink,
  },
  brandSite: {
    fontSize: 7.5,
    color: PDF_COLORS.faint,
    marginTop: 1,
  },
  label: {
    fontSize: 7.5,
    color: PDF_COLORS.action,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    backgroundColor: PDF_COLORS.tint,
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  footer: {
    position: 'absolute',
    left: PDF_PAGE_X,
    right: PDF_PAGE_X,
    bottom: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTop: `1 solid ${PDF_COLORS.line}`,
    fontSize: 7.5,
    color: PDF_COLORS.faint,
  },
  footerLockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});

export function PdfLogoMark({ size = 22 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <Circle {...MARK_RING} stroke={PDF_COLORS.ink} strokeWidth={MARK_STROKE.ring} fill="none" />
      <Path d={MARK_HEAD} stroke={PDF_COLORS.ink} strokeWidth={MARK_STROKE.head} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {MARK_WAVES.map(d => (
        <Path key={d} d={d} stroke={PDF_COLORS.action} strokeWidth={MARK_STROKE.waves} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      ))}
    </Svg>
  );
}

/** The logo lockup on the left, an optional document label on the right. */
export function PdfBrandHeader({ label }: { label?: string }) {
  return (
    <View style={styles.header}>
      <View style={styles.lockup}>
        <PdfLogoMark />
        <View>
          <Text style={styles.brandName}>Migraine Club</Text>
          <Text style={styles.brandSite}>{SITE_LABEL}</Text>
        </View>
      </View>
      {label ? <Text style={styles.label}>{label}</Text> : null}
    </View>
  );
}

/** Fixed to every page: a small mark and the site, the date, the page count. */
export function PdfBrandFooter({ generatedAtIso, texts }: { generatedAtIso: string; texts: ReportTexts }) {
  return (
    <View style={styles.footer} fixed>
      <View style={styles.footerLockup}>
        <PdfLogoMark size={10} />
        <Text>{SITE_LABEL}</Text>
      </View>
      <Text>{texts.t('generated_on', { date: texts.dateTime(generatedAtIso) })}</Text>
      <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
    </View>
  );
}
