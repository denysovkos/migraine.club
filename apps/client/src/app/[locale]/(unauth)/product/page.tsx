import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { Fraunces } from 'next/font/google';
import Link from 'next/link';
import { StickyCtaBar } from '@/components/StickyCtaBar';
import { FeatureHighlights } from '@/features/landing/FeatureHighlights';
import { MeasuresGlossary } from '@/features/landing/MeasuresGlossary';
import { AttackLogScreen, DashboardScreen, DiaryScreen, OutcomesScreen } from '@/features/landing/PhoneMockups';

import { Footer } from '@/templates/Footer';
import { Navbar } from '@/templates/Navbar';
import { jsonLdHtml } from '@/utils/jsonLd';
import { marketingMetadata } from '@/utils/seo';
import { softwareApplicationJsonLd } from '@/utils/siteJsonLd';
import '../marketing.css';

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  display: 'swap',
  axes: ['WONK'],
});

export async function generateMetadata(props: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = (await props.params).locale;
  const t = await getTranslations({ locale, namespace: 'ProductPage' });

  return marketingMetadata({
    locale,
    pathname: '/product',
    page: 'product',
    title: t('meta_title'),
    description: t('meta_description'),
    imageAlt: t('meta_og_alt'),
  });
}

const ProductPage = async (props: { params: Promise<{ locale: string }> }) => {
  const { locale } = await props.params;
  setRequestLocale(locale);
  return (
    <>
      <Navbar />
      <ProductContent locale={locale} />
      <Footer />
      <StickyCtaBar />
    </>
  );
};

async function ProductContent({ locale }: { locale: string }) {
  const t = await getTranslations('ProductPage');
  const mk = await getTranslations('Marketing');
  const checklist = await getTranslations('AppointmentChecklist');

  const faqItems = [
    { question: t('faq_q1_question'), answer: t('faq_q1_answer') },
    { question: t('faq_q2_question'), answer: t('faq_q2_answer') },
    { question: t('faq_q3_question'), answer: t('faq_q3_answer') },
    { question: t('faq_q4_question'), answer: t('faq_q4_answer') },
  ];

  // One object with @graph rather than a top-level array: equally valid JSON-LD,
  // but consumers that read `data['@context']` directly crash on an array.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      softwareApplicationJsonLd(t('schema_app_description'), locale),
      {
        '@type': 'FAQPage',
        'mainEntity': faqItems.map(item => ({
          '@type': 'Question',
          'name': item.question,
          'acceptedAnswer': { '@type': 'Answer', 'text': item.answer },
        })),
      },
    ],
  };

  return (
    <main className={fraunces.variable}>

      {/* ── HERO ──────────────────────────────────────────────── */}
      <section className="relative overflow-hidden">

        <div className="relative mx-auto max-w-6xl px-5 pb-12 pt-14 md:grid md:grid-cols-[1.1fr_1fr] md:items-center md:gap-16 md:py-20">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-[var(--mk-surface)] px-3 py-1.5 text-[13px] font-medium text-muted-foreground shadow-sm">
              <span className="size-1.5 rounded-full bg-[var(--mk-action)]" />
              {t('eyebrow')}
            </div>

            <h1 className="font-display text-[40px] font-semibold leading-[1.05] tracking-tight text-foreground sm:text-[52px] md:text-[60px]">
              {t('hero_title')}
            </h1>

            <p className="max-w-[44ch] text-lg leading-relaxed text-muted-foreground">
              {t('hero_subtitle')}
            </p>

            <div data-sticky-hide className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link href="/sign-up" className="mk-pill mk-pill-primary">
                {t('hero_primary_cta')}
                <ArrowRightIcon className="ml-2 size-4" />
              </Link>
              <Link href="/tour" className="mk-pill mk-pill-outline">
                {mk('see_app')}
              </Link>
              <Link href="/install" className="mk-link">
                {mk('install')}
              </Link>
            </div>

            <div className="space-y-1 text-base text-[var(--mk-stone)]">
              <p className="font-semibold">{mk('free_line')}</p>
              <p>{t('hero_note')}</p>
            </div>
          </div>

          {/* Phone — Dashboard */}
          <div className="mt-10 flex justify-center md:mt-0 md:justify-end">
            <DashboardScreen />
          </div>
        </div>

        <MeasuresGlossary />
      </section>

      {/* ── NEW IN MIGRAINE CLUB ─────────────────────────────── */}
      <FeatureHighlights />

      {/* ── SCIENCE ───────────────────────────────────────────── */}
      <section id="science" className="scroll-mt-20 border-t border-border bg-[var(--mk-surface)]">
        <div className="mx-auto max-w-5xl px-5 py-16 md:py-24">
          <div className="max-w-2xl">
            <div className="mk-eyebrow">
              {t('science_eyebrow')}
            </div>
            <h2 className="font-display mt-3 text-4xl leading-[1.1] text-foreground md:text-5xl">
              {t('science_title')}
            </h2>
            <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
              {t('science_text')}
            </p>
          </div>

          <div className="mt-8 flex flex-wrap gap-2">
            {[
              { label: t('science_source_1'), href: 'https://americanmigrainefoundation.org/resource-library/headache-journals/' },
              { label: t('science_source_2'), href: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3057423/' },
              { label: t('science_source_3'), href: 'https://pubmed.ncbi.nlm.nih.gov/11098098/' },
              { label: t('science_source_4'), href: 'https://pubmed.ncbi.nlm.nih.gov/21929662/' },
              { label: t('science_source_5'), href: 'https://ichd-3.org/8-headache-attributed-to-a-substance-or-its-withdrawal/8-2-medication-overuse-headache-moh/' },
              { label: t('science_source_6'), href: 'https://ichd-3.org/appendix/a1-migraine/' },
            ].map(s => (
              <Link
                key={s.href}
                href={s.href}
                target="_blank"
                rel="noreferrer"
                className="rounded-full border border-border bg-background px-3 py-1.5 text-[13px] text-muted-foreground transition hover:border-foreground/30 hover:text-foreground"
              >
                {s.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ── ATTACK LOGGING ────────────────────────────────────── */}
      <section id="logging" className="scroll-mt-20 border-t border-border bg-background">
        <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
          <div className="grid items-center gap-12 md:grid-cols-2 md:gap-20">

            <div className="space-y-5">
              <div className="mk-eyebrow">
                {t('logging_eyebrow')}
              </div>
              <h2 className="font-display text-4xl leading-[1.1] text-foreground md:text-5xl">
                {t('logging_title')}
              </h2>
              <p className="text-lg leading-relaxed text-muted-foreground">
                {t('logging_text')}
              </p>

              <div className="grid gap-3">
                {[
                  {
                    n: '1',
                    title: t('logging_demo_step1_title'),
                    items: [t('logging_demo_step1_item1'), t('logging_demo_step1_item2'), t('logging_demo_step1_item3')],
                  },
                  {
                    n: '2',
                    title: t('logging_demo_step2_title'),
                    items: [t('logging_demo_step2_item1'), t('logging_demo_step2_item2'), t('logging_demo_step2_item3')],
                  },
                  {
                    n: '3',
                    title: t('logging_demo_step3_title'),
                    items: [t('logging_demo_step3_item1'), t('logging_demo_step3_item2'), t('logging_demo_step3_item3')],
                  },
                ].map(step => (
                  <div key={step.n} className="flex gap-3 rounded-xl border border-border bg-[var(--mk-surface)] p-4">
                    <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-[13px] font-semibold text-primary-foreground">
                      {step.n}
                    </span>
                    <div>
                      <div className="text-[15px] font-semibold text-foreground">{step.title}</div>
                      <ul className="mt-1.5 space-y-0.5">
                        {step.items.map(item => (
                          <li key={item} className="text-[15px] text-muted-foreground">{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-center">
              <AttackLogScreen />
            </div>
          </div>
        </div>
      </section>

      {/* ── DAILY DIARY ───────────────────────────────────────── */}
      <section id="diary" className="scroll-mt-20 border-t border-border bg-[var(--mk-surface)]">
        <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
          <div className="grid items-center gap-12 md:grid-cols-2 md:gap-20">
            <div className="flex justify-center">
              <DiaryScreen />
            </div>

            <div className="space-y-5">
              <div className="mk-eyebrow">
                {t('diary_eyebrow')}
              </div>
              <h2 className="font-display text-4xl leading-[1.1] text-foreground md:text-5xl">
                {t('diary_title')}
              </h2>
              <p className="text-lg leading-relaxed text-muted-foreground">
                {t('diary_text')}
              </p>

              <ul className="space-y-3">
                {[
                  { color: 'good' as const, label: mk('diary_free'), desc: mk('diary_free_desc') },
                  { color: 'warn' as const, label: mk('diary_headache'), desc: mk('diary_headache_desc') },
                  { color: 'bad' as const, label: mk('diary_migraine'), desc: mk('diary_migraine_desc') },
                  { color: 'missing' as const, label: mk('diary_missing'), desc: mk('diary_missing_desc') },
                ].map(row => (
                  <DiaryTypeRow key={row.label} {...row} />
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ── TREATMENTS ────────────────────────────────────────── */}
      <section id="treatments" className="scroll-mt-20 border-t border-border bg-background">
        <div className="mx-auto max-w-5xl px-5 py-16 md:py-24">
          <div className="max-w-2xl">
            <div className="mk-eyebrow">
              {t('treatments_eyebrow')}
            </div>
            <h2 className="font-display mt-3 text-4xl leading-[1.1] text-foreground md:text-5xl">
              {t('treatments_title')}
            </h2>
            <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
              {t('treatments_text')}
            </p>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-border bg-[var(--mk-surface)] p-6 shadow-sm">
              <div className="flex size-10 items-center justify-center rounded-xl bg-[var(--mk-rose)]">
                <span aria-hidden="true" className="text-lg">⚡</span>
              </div>
              <h3 className="mt-3 text-base font-semibold text-foreground">{t('acute_title')}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
                {t('acute_text')}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-[var(--mk-surface)] p-6 shadow-sm">
              <div className="flex size-10 items-center justify-center rounded-xl bg-[var(--mk-mist)]">
                <span aria-hidden="true" className="text-lg">🗓</span>
              </div>
              <h3 className="mt-3 text-base font-semibold text-foreground">{t('preventive_title')}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
                {t('preventive_text')}
              </p>
            </div>
          </div>

          <p className="mt-5 text-[15px] text-muted-foreground">{t('treatments_note')}</p>
        </div>
      </section>

      {/* ── OUTCOMES ──────────────────────────────────────────── */}
      <section id="outcomes" className="scroll-mt-20 border-t border-border bg-[var(--mk-surface)]">
        <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
          <div className="grid items-center gap-12 md:grid-cols-2 md:gap-20">
            <div className="space-y-5">
              <div className="mk-eyebrow">
                {t('outcomes_eyebrow')}
              </div>
              <h2 className="font-display text-4xl leading-[1.1] text-foreground md:text-5xl">
                {t('outcomes_title')}
              </h2>
              <p className="text-lg leading-relaxed text-muted-foreground">
                {t('outcomes_text')}
              </p>
              <p className="text-[15px] text-muted-foreground">
                {t('outcomes_why')}
                {' '}
                <Link
                  href="https://americanmigrainefoundation.org/resource-library/headache-journals/"
                  className="text-primary hover:underline"
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('outcomes_source')}
                </Link>
              </p>

              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: 'MMD', value: '4', sub: t('stat_mmd_sub') },
                  { label: 'HIT-6', value: '52', sub: t('stat_hit6_sub'), subClass: 'text-[var(--mk-sand-ink)]' },
                  { label: t('stat_acute'), value: '3', sub: t('stat_acute_sub') },
                ].map(m => (
                  <div key={m.label} className="rounded-xl border border-border bg-background p-3 shadow-sm">
                    <div className="text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {m.label}
                    </div>
                    <div className="mt-1 text-xl font-bold tabular-nums text-foreground">{m.value}</div>
                    <div className={`text-[13px] ${m.subClass ?? 'text-muted-foreground'}`}>{m.sub}</div>
                  </div>
                ))}
              </div>
              <p className="text-[15px] text-muted-foreground">{mk('mmd_note')}</p>
            </div>

            <div className="flex justify-center">
              <OutcomesScreen />
            </div>
          </div>
        </div>
      </section>

      {/* ── QUESTIONNAIRES ────────────────────────────────────── */}
      <section id="questionnaires" className="scroll-mt-20 border-t border-border bg-background">
        <div className="mx-auto max-w-5xl px-5 py-16 md:py-24">
          <div className="max-w-2xl">
            <div className="mk-eyebrow">
              {t('questionnaires_eyebrow')}
            </div>
            <h2 className="font-display mt-3 text-4xl leading-[1.1] text-foreground md:text-5xl">
              {t('questionnaires_title')}
            </h2>
            <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
              {t('questionnaires_text')}
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            {[
              {
                label: 'HIT-6',
                full: t('hit6_full'),
                desc: t('hit6_desc'),
                href: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3057423/',
                source: t('questionnaires_source_1'),
              },
              {
                label: 'MIDAS',
                full: t('midas_full'),
                desc: t('midas_desc'),
                href: 'https://pubmed.ncbi.nlm.nih.gov/11098098/',
                source: t('questionnaires_source_2'),
              },
              {
                label: 'MSQ-21',
                full: t('msq_full'),
                desc: t('msq_desc'),
                href: 'https://pubmed.ncbi.nlm.nih.gov/21929662/',
                source: t('questionnaires_source_3'),
              },
            ].map(q => (
              <div key={q.label} className="rounded-2xl border border-border bg-[var(--mk-surface)] p-5 shadow-sm">
                <div className="mk-eyebrow">{q.label}</div>
                <div className="mt-1 text-[15px] font-semibold text-foreground">{q.full}</div>
                <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{q.desc}</p>
                <Link
                  href={q.href}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground"
                >
                  {q.source}
                  <ExternalLinkIcon className="size-3" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── HONEST INSIGHTS ───────────────────────────────────── */}
      <section id="insights" className="scroll-mt-20 border-t border-border bg-[var(--mk-surface)]">
        <div className="mx-auto max-w-5xl px-5 py-16 md:py-24">
          <div className="max-w-2xl">
            <div className="mk-eyebrow">
              {t('insights_eyebrow')}
            </div>
            <h2 className="font-display mt-3 text-4xl leading-[1.1] text-foreground md:text-5xl">
              {t('insights_title')}
            </h2>
            <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
              {t('insights_text')}
            </p>
          </div>

          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <InsightLabel
              cardClass="bg-[var(--mk-rose)] border-[var(--mk-rose-line)]"
              labelClass="text-[var(--mk-rose-ink)]"
              label={mk('insight_trigger')}
              desc={mk('insight_trigger_desc')}
            />
            <InsightLabel
              cardClass="bg-[var(--mk-sage)] border-[var(--mk-sage)]"
              labelClass="text-[var(--mk-action)]"
              label={mk('insight_protector')}
              desc={mk('insight_protector_desc')}
            />
            <InsightLabel
              cardClass="bg-[var(--mk-surface)] border-[var(--mk-hairline)]"
              labelClass="text-[var(--mk-stone)]"
              label={mk('insight_none')}
              desc={mk('insight_none_desc')}
            />
            <InsightLabel
              cardClass="bg-[var(--mk-sand)] border-[var(--mk-sand-line)]"
              labelClass="text-[var(--mk-sand-ink)]"
              label={mk('insight_insufficient')}
              desc={mk('insight_insufficient_desc')}
            />
          </div>

          <div className="mt-8 rounded-2xl border border-border bg-background p-6 md:p-8">
            <div className="text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t('insights_item5')}
            </div>
            <ul className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                { icon: '↑', iconBg: 'bg-[var(--mk-rose)]', iconColor: 'text-[var(--mk-rose-ink)]', factor: mk('example_sleep'), result: mk('example_sleep_result') },
                { icon: '·', iconBg: 'bg-[var(--mk-hairline)]', iconColor: 'text-[var(--mk-stone)]', factor: mk('example_chocolate'), result: mk('example_chocolate_result') },
                { icon: '?', iconBg: 'bg-[var(--mk-sand)]', iconColor: 'text-[var(--mk-sand-ink)]', factor: mk('example_caffeine'), result: mk('example_caffeine_result') },
              ].map(ex => (
                <li key={ex.factor} className="flex items-start gap-3">
                  <span aria-hidden="true" className={`mt-1 inline-flex size-6 shrink-0 items-center justify-center rounded text-[13px] font-bold ${ex.iconBg} ${ex.iconColor}`}>
                    {ex.icon}
                  </span>
                  <div>
                    <div className="font-semibold text-foreground">{ex.factor}</div>
                    <div className="mt-0.5 text-[15px] text-muted-foreground">{ex.result}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ── WEATHER ───────────────────────────────────────────── */}
      <section id="weather" className="scroll-mt-20 border-t border-border bg-background">
        <div className="mx-auto max-w-5xl px-5 py-16 md:py-24">
          <div className="grid gap-10 md:grid-cols-[1fr_1fr] md:items-center">
            <div className="space-y-4">
              <div className="mk-eyebrow">
                {t('weather_eyebrow')}
              </div>
              <h2 className="font-display text-4xl leading-[1.1] text-foreground md:text-5xl">
                {t('weather_title')}
              </h2>
              <p className="text-lg leading-relaxed text-muted-foreground">
                {t('weather_text')}
              </p>
              <p className="text-[15px] text-muted-foreground">{t('weather_note')}</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[
                { label: t('weather_1'), icon: '🌡', color: 'bg-[var(--mk-mist)] border-[var(--mk-hairline-strong)]' },
                { label: t('weather_2'), icon: '🌐', color: 'bg-[var(--mk-mist)] border-[var(--mk-hairline-strong)]' },
                { label: t('weather_3'), icon: '🌦', color: 'bg-[var(--mk-mist)] border-[var(--mk-hairline-strong)]' },
                { label: t('weather_4'), icon: '☀️', color: 'bg-[var(--mk-mist)] border-[var(--mk-hairline-strong)]' },
              ].map(item => (
                <div key={item.label} className={`flex items-start gap-2.5 rounded-xl border p-3.5 ${item.color}`}>
                  <span aria-hidden="true" className="text-xl leading-none">{item.icon}</span>
                  <span className="mk-long-words min-w-0 text-[15px] font-medium text-foreground">{item.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── DOCTOR SHARING ────────────────────────────────────── */}
      <section id="sharing" className="scroll-mt-20 border-t border-border bg-[var(--mk-surface)]">
        <div className="mx-auto max-w-5xl px-5 py-16 md:py-24">
          <div className="grid gap-12 md:grid-cols-[1.1fr_1fr] md:items-start">
            <div className="space-y-4">
              <div className="mk-eyebrow">
                {t('sharing_eyebrow')}
              </div>
              <h2 className="font-display text-4xl leading-[1.1] text-foreground md:text-5xl">
                {t('sharing_title')}
              </h2>
              <p className="text-lg leading-relaxed text-muted-foreground">
                {t('sharing_text')}
              </p>
              <p className="text-[15px] text-muted-foreground">{t('sharing_note')}</p>
              <Link href="/neurology-appointment-checklist" className="mk-link">{checklist('title')}</Link>
            </div>

            <ul className="space-y-3 text-[15px]">
              {[
                { icon: '🔗', title: t('sharing_1_title'), desc: t('sharing_1_desc') },
                { icon: '📄', title: t('sharing_2_title'), desc: t('sharing_2_desc') },
                { icon: '📊', title: t('sharing_3_title'), desc: t('sharing_3_desc') },
                { icon: '🔒', title: t('sharing_4_title'), desc: t('sharing_4_desc') },
              ].map(item => (
                <li key={item.title} className="flex gap-3 rounded-xl border border-border bg-background p-4">
                  <span aria-hidden="true" className="text-xl leading-none">{item.icon}</span>
                  <div>
                    <div className="font-semibold text-foreground">{item.title}</div>
                    <div className="mt-0.5 text-[15px] text-muted-foreground">{item.desc}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ── PRIVACY ───────────────────────────────────────────── */}
      <section id="privacy-and-security" className="scroll-mt-20 border-t border-border bg-[var(--mk-surface)]">
        <div className="mx-auto max-w-5xl px-5 py-16 md:grid md:grid-cols-[1.1fr_1fr] md:items-start md:gap-16 md:py-24">
          <div className="space-y-4">
            <div className="mk-eyebrow">
              {t('privacy_eyebrow')}
            </div>
            <h2 className="font-display text-4xl leading-[1.1] text-foreground md:text-5xl">
              {t('privacy_title')}
            </h2>
            <p className="text-lg leading-relaxed text-muted-foreground">
              {t('privacy_text')}
            </p>
          </div>

          <ul className="mt-10 space-y-4 text-[15px] md:mt-0">
            {[
              {
                n: '1',
                text: t('privacy_item1'),
                link: { label: t('privacy_item1_link'), href: 'https://clerk.com/user-authentication' },
              },
              {
                n: '2',
                text: t('privacy_item2'),
                link: { label: t('privacy_item2_link'), href: 'https://neon.com/docs/security/security-overview' },
              },
              { n: '3', text: t('privacy_item3') },
              { n: '4', text: t('privacy_item4') },
            ].map(item => (
              <li key={item.n} className="flex gap-3">
                <span className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[13px] font-bold text-primary">
                  {item.n}
                </span>
                <div className="text-muted-foreground">
                  {item.text}
                  {item.link && (
                    <>
                      {' '}
                      <Link
                        href={item.link.href}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary hover:underline"
                      >
                        {item.link.label}
                      </Link>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── COMPARISON TABLE ──────────────────────────────────── */}
      <section id="compare" className="scroll-mt-20 border-t border-border bg-background">
        <div className="mx-auto max-w-5xl px-5 py-16 md:py-24">
          <h2 className="font-display text-center text-4xl leading-[1.1] text-foreground md:text-5xl">
            {t('compare_title')}
          </h2>

          <div className="mt-8 overflow-x-auto rounded-2xl border border-border bg-[var(--mk-surface)] shadow-sm">
            <table className="min-w-full text-left text-[15px]">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  <th scope="col" className="px-5 py-3.5 text-[15px] font-semibold text-foreground">{t('compare_col1')}</th>
                  <th scope="col" className="px-5 py-3.5 text-[15px] font-semibold text-muted-foreground">{t('compare_col2')}</th>
                  <th scope="col" className="px-5 py-3.5 text-[15px] font-semibold text-primary">{t('compare_col3')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[1, 2, 3, 4, 5].map(row => (
                  <tr key={row} className="transition hover:bg-muted/30">
                    <td className="px-5 py-3.5 font-medium text-foreground">
                      {t(`compare_row${row}_col1` as any)}
                    </td>
                    <td className="px-5 py-3.5 text-muted-foreground">
                      {t(`compare_row${row}_col2` as any)}
                    </td>
                    <td className="px-5 py-3.5 text-foreground">
                      {t(`compare_row${row}_col3` as any)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ── FAQ ───────────────────────────────────────────────── */}
      <section className="border-t border-border bg-[var(--mk-surface)]">
        <div className="mx-auto max-w-3xl px-5 py-16 md:py-24">
          <h2 className="font-display text-4xl leading-[1.1] text-foreground md:text-5xl">
            {t('faq_title')}
          </h2>

          <div className="mt-10 divide-y divide-border border-y border-border">
            {faqItems.map(item => (
              <details key={item.question} className="group py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between text-[17px] font-semibold text-foreground">
                  {item.question}
                  <ChevronDownIcon className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ── FINAL CTA ─────────────────────────────────────────── */}
      <section className="border-t border-border">
        <div className="mx-auto max-w-3xl px-5 py-24 text-center md:py-32">
          <h2 className="font-display text-5xl leading-[1.05] text-foreground md:text-[72px]">
            {t('cta_title')}
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-lg text-muted-foreground">
            {t('cta_text')}
          </p>
          <div data-sticky-hide className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link href="/sign-up" className="mk-pill mk-pill-primary">
              {t('cta_primary')}
              <ArrowRightIcon className="ml-2 size-4" />
            </Link>
            <Link href="/install" className="mk-pill mk-pill-outline">
              {t('cta_secondary')}
            </Link>
          </div>
          <p className="mt-5 text-[15px] text-muted-foreground">
            {mk('trust_line')}
            {' '}
            {mk('pwa_note')}
          </p>
        </div>
      </section>

      { }
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdHtml(jsonLd) }}
      />
    </main>
  );
}

/* ── Small helpers ──────────────────────────────────────────── */
type DiaryColor = 'good' | 'warn' | 'bad' | 'missing';

function DiaryTypeRow({ color, label, desc }: { color: DiaryColor; label: string; desc: string }) {
  const iconMap: Record<DiaryColor, React.ReactNode> = {
    good: <span className="text-[13px] text-[var(--mk-action)]">✓</span>,
    warn: <span className="text-[13px] font-bold text-[var(--mk-sand-ink)]">!</span>,
    bad: <span className="inline-block size-2 rounded-full bg-[var(--mk-sw-trigger)]" />,
    missing: null,
  };
  const bgMap: Record<DiaryColor, string> = {
    good: 'bg-[var(--mk-sage)]',
    warn: 'bg-[var(--mk-sand)]',
    bad: 'bg-[var(--mk-rose)]',
    missing: 'border border-border bg-[var(--mk-surface)]',
  };
  return (
    <li className="flex items-start gap-3 text-[15px]">
      <span className={`mt-1 inline-flex size-5 shrink-0 items-center justify-center rounded ${bgMap[color]}`}>
        {iconMap[color]}
      </span>
      <span>
        <span className="font-semibold text-foreground">{label}</span>
        <span className="text-muted-foreground">
          {' · '}
          {desc}
        </span>
      </span>
    </li>
  );
}

function InsightLabel({ cardClass, labelClass, label, desc }: { cardClass: string; labelClass: string; label: string; desc: string }) {
  return (
    <div className={`rounded-2xl border p-5 ${cardClass}`}>
      <div className={`text-[13px] font-semibold uppercase tracking-wider ${labelClass}`}>{label}</div>
      <p className="mt-2 text-[15px] leading-relaxed text-foreground">{desc}</p>
    </div>
  );
}

function ArrowRightIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 5l7 7-7 7" />
    </svg>
  );
}

function ChevronDownIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function ExternalLinkIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  );
}

export default ProductPage;
