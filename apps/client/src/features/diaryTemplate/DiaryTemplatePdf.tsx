import type { DiaryTemplateTexts } from './diaryTemplate';
import { Document, Font, Page, StyleSheet, Text, View } from '@react-pdf/renderer';

const INK = '#000000';
const LINE = `0.6 solid ${INK}`;
const MONTH_ROWS = 31;
const ATTACKS = 4;
const SCALE = Array.from({ length: 11 }, (_, i) => String(i));

// react-pdf hyphenates by English rules. Words stay whole.
Font.registerHyphenationCallback(word => [word]);

const styles = StyleSheet.create({
  page: { paddingTop: 26, paddingBottom: 38, paddingHorizontal: 34, fontFamily: 'Inter', fontSize: 8.5, color: INK, backgroundColor: '#FFFFFF' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 6 },
  title: { fontSize: 17, fontWeight: 'bold' },
  month: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  blank: { borderBottom: LINE, width: 150, height: 12 },
  how: { marginBottom: 8, lineHeight: 1.35 },
  row: { flexDirection: 'row', borderLeft: LINE, borderBottom: LINE },
  head: { borderTop: LINE, minHeight: 28 },
  cell: { borderRight: LINE, height: '100%', justifyContent: 'center', alignItems: 'center', padding: 2 },
  headText: { fontSize: 7.5, fontWeight: 'bold', textAlign: 'center' },
  box: { width: 9, height: 9, border: LINE },
  totals: { marginTop: 9, flexDirection: 'row', gap: 10, alignItems: 'stretch' },
  total: { flexGrow: 1, flexBasis: 0, border: LINE, padding: 6, minHeight: 42, justifyContent: 'space-between' },
  footer: { position: 'absolute', bottom: 18, left: 34, right: 34, flexDirection: 'row', justifyContent: 'space-between', fontSize: 8 },
  attack: { border: LINE, padding: 10, marginTop: 9, height: 168, justifyContent: 'space-between' },
  attackTitle: { fontSize: 11, fontWeight: 'bold' },
  line: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  fill: { flexGrow: 1, borderBottom: LINE, height: 14 },
  options: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 11, rowGap: 5, alignItems: 'center' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  label: { fontWeight: 'bold' },
});

const WIDTHS = { day: 28, tick: 58, pain: 50, medicine: 130 };

function Footer({ t }: { t: DiaryTemplateTexts }) {
  return (
    <View style={styles.footer} fixed>
      <Text>migraine.club</Text>
      <Text>{t.pdf_disclaimer}</Text>
    </View>
  );
}

function Options({ items }: { items: string[] }) {
  return items.map(item => (
    <View key={item} style={styles.option}>
      <View style={styles.box} />
      <Text>{item}</Text>
    </View>
  ));
}

function MonthPage({ t }: { t: DiaryTemplateTexts }) {
  const columns = [
    { text: t.pdf_day, style: { width: WIDTHS.day } },
    { text: t.pdf_free, style: { width: WIDTHS.tick }, tick: true },
    { text: t.pdf_headache, style: { width: WIDTHS.tick }, tick: true },
    { text: t.pdf_migraine, style: { width: WIDTHS.tick }, tick: true },
    { text: t.pdf_pain, style: { width: WIDTHS.pain } },
    { text: t.pdf_medicine, style: { width: WIDTHS.medicine } },
    { text: t.pdf_note, style: { flexGrow: 1, flexBasis: 0 } },
  ];

  return (
    <Page size="A4" style={styles.page}>
      <View style={styles.top}>
        <Text style={styles.title}>{t.pdf_month_title}</Text>
        <View style={styles.month}>
          <Text>{t.pdf_month}</Text>
          <View style={styles.blank} />
        </View>
      </View>
      <Text style={styles.how}>{t.pdf_how}</Text>

      <View style={[styles.row, styles.head]}>
        {columns.map(c => (
          <View key={c.text} style={[styles.cell, c.style]}>
            <Text style={styles.headText}>{c.text}</Text>
          </View>
        ))}
      </View>
      {Array.from({ length: MONTH_ROWS }, (_, i) => i + 1).map(day => (
        <View key={day} style={[styles.row, { height: 19.6 }]}>
          {columns.map((c, i) => (
            <View key={c.text} style={[styles.cell, c.style]}>
              {i === 0 && <Text>{String(day)}</Text>}
              {c.tick && <View style={styles.box} />}
            </View>
          ))}
        </View>
      ))}

      <View style={styles.totals}>
        {[t.pdf_total_headache, t.pdf_total_migraine, t.pdf_total_medicine].map(text => (
          <View key={text} style={styles.total}>
            <Text style={styles.label}>{text}</Text>
          </View>
        ))}
      </View>
      <Footer t={t} />
    </Page>
  );
}

function AttackPage({ t }: { t: DiaryTemplateTexts }) {
  return (
    <Page size="A4" style={styles.page}>
      <Text style={styles.title}>{t.pdf_attack_title}</Text>
      {Array.from({ length: ATTACKS }, (_, i) => i + 1).map(n => (
        <View key={n} style={styles.attack} wrap={false}>
          <Text style={styles.attackTitle}>{`${t.pdf_attack} ${n}`}</Text>
          <View style={styles.line}>
            <Text style={styles.label}>{t.pdf_start}</Text>
            <View style={styles.fill} />
            <Text style={styles.label}>{t.pdf_end}</Text>
            <View style={styles.fill} />
          </View>
          <View style={styles.options}>
            <Text style={styles.label}>{t.pdf_pain}</Text>
            <Options items={SCALE} />
          </View>
          <View style={styles.options}>
            <Text style={styles.label}>{t.pdf_symptoms}</Text>
            <Options items={t.pdf_symptom_list!.split('|')} />
          </View>
          <View style={styles.line}>
            <Text style={styles.label}>{t.pdf_medicine_time}</Text>
            <View style={styles.fill} />
          </View>
          <View style={styles.options}>
            <Text style={styles.label}>{t.pdf_relief}</Text>
            <Options items={t.pdf_relief_options!.split('|')} />
          </View>
        </View>
      ))}
      <Footer t={t} />
    </Page>
  );
}

/** A sheet for one month and a sheet for 4 attacks, in black and white. Needs the font "Inter" registered. */
export function DiaryTemplatePdf({ texts, locale, fingerprint }: { texts: DiaryTemplateTexts; locale: string; fingerprint: string }) {
  // A fixed date: the file changes only when its content does.
  const made = new Date('2027-01-02T00:00:00Z');
  return (
    <Document title={texts.pdf_month_title} author="Migraine Club" language={locale} keywords={fingerprint} creationDate={made} modificationDate={made}>
      <MonthPage t={texts} />
      <AttackPage t={texts} />
    </Document>
  );
}
