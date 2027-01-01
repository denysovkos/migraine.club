import type { Metadata } from 'next';

import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Fraunces } from 'next/font/google';
import Link from 'next/link';
import { StickyCtaBar } from '@/components/StickyCtaBar';
import { FeatureHighlights } from '@/features/landing/FeatureHighlights';
import { MeasuresGlossary } from '@/features/landing/MeasuresGlossary';
import { AttacksScreen, DashboardScreen, DiaryScreen, OutcomesScreen } from '@/features/landing/PhoneMockups';
import { TrustSection } from '@/features/landing/TrustSection';

import { Footer } from '@/templates/Footer';
import { Navbar } from '@/templates/Navbar';
import { jsonLdHtml } from '@/utils/jsonLd';
import { getAbsoluteUrl, marketingMetadata } from '@/utils/seo';
import './marketing.css';

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  display: 'swap',
  axes: ['WONK'],
});

type GenerateMetadataProps = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: GenerateMetadataProps): Promise<Metadata> {
  const locale = (await params).locale;
  const t = await getTranslations({ locale, namespace: 'Index' });

  return marketingMetadata({
    locale,
    pathname: '/',
    page: 'home',
    title: t('meta_title'),
    description: t('meta_description'),
    imageAlt: t('meta_og_alt'),
  });
}

const IndexPage = async (props: { params: Promise<{ locale: string }> }) => {
  setRequestLocale((await props.params).locale);

  return (
    <>
      <Navbar />
      <HomeContent />
      <Footer />
      <StickyCtaBar />
    </>
  );
};

async function HomeContent() {
  const t = await getTranslations('HomePage');
  const mk = await getTranslations('Marketing');
  const hl = (chunks: React.ReactNode) => <span className="text-[var(--mk-highlight)]">{chunks}</span>;

  const faqItems = ([1, 2, 3, 4, 5] as const).map(n => ({ question: t(`faq_${n}_q`), answer: t(`faq_${n}_a`) }));

  // One object with @graph rather than a top-level array: equally valid JSON-LD,
  // but consumers that read `data['@context']` directly crash on an array.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        'name': 'Migraine Club',
        'url': getAbsoluteUrl('/'),
        'description': t('schema_org_description'),
      },
      {
        '@type': 'WebSite',
        'name': 'Migraine Club',
        'url': getAbsoluteUrl('/'),
      },
      {
        '@type': 'SoftwareApplication',
        'name': 'Migraine Club',
        'applicationCategory': 'HealthApplication',
        'operatingSystem': 'iOS, Android, Web',
        'description': t('schema_app_description'),
        'offers': { '@type': 'Offer', 'price': '0', 'priceCurrency': 'USD' },
      },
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

      {/* ── HERO (cream world) ────────────────────────────────── */}
      <section className="relative overflow-hidden">
        <div className="relative mx-auto max-w-6xl px-5 pb-16 pt-10 md:grid md:grid-cols-[1.25fr_1fr] md:items-center md:gap-12 md:pb-24 md:pt-16">
          <div className="space-y-8">
            <div className="mk-eyebrow">{t('eyebrow')}</div>

            <h1 className="font-display text-[48px] leading-[1.04] text-foreground sm:text-[64px] md:text-[84px] lg:text-[96px]">
              {t.rich('hero_title', { hl })}
            </h1>

            <p className="max-w-[40ch] text-lg leading-relaxed text-[var(--mk-stone)] md:text-xl">
              {t('hero_subtitle')}
            </p>

            <div data-sticky-hide className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link href="/start" className="mk-pill mk-pill-primary">
                {t('hero_cta')}
                <ArrowRightIcon className="size-4" />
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

          {/* Phone on a warm gold stage */}
          <div className="relative mt-14 flex justify-center md:mt-0 md:justify-end">
            <div aria-hidden="true" className="absolute inset-x-4 bottom-[-24px] top-12 rounded-[40px] bg-[var(--mk-sage)] md:inset-x-0" />
            <div className="relative">
              <DashboardScreen />
            </div>
          </div>
        </div>

        <MeasuresGlossary />
      </section>

      {/* ── PROBLEM ───────────────────────────────────────────── */}
      <section id="why">
        <div className="mx-auto max-w-6xl px-5 py-24 md:py-36">
          <div className="max-w-3xl">
            <div className="mk-eyebrow">{t('problem_eyebrow')}</div>
            <h2 className="font-display mt-5 text-4xl leading-[1.1] text-foreground md:text-[64px]">
              {t('problem_title')}
            </h2>
            <p className="font-display mt-8 max-w-2xl text-xl font-light leading-snug text-[var(--mk-stone)] md:text-2xl">
              {t('problem_text')}
            </p>
          </div>

          <div className="mt-16 grid gap-5 md:grid-cols-2">
            <div className="rounded-3xl border border-border p-8">
              <div className="mk-eyebrow mb-6 text-[var(--mk-ash)]">{t('others_title')}</div>
              <ul className="divide-y divide-border text-[17px] text-[var(--mk-ash)]">
                {[t('others_1'), t('others_2'), t('others_3'), t('others_4')].map(item => (
                  <li key={item} className="flex gap-3 py-3">
                    <span aria-hidden="true">—</span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="mk-float rounded-3xl bg-[var(--mk-surface)] p-8">
              <div className="mk-eyebrow mb-6">Migraine Club</div>
              <ul className="divide-y divide-border text-[17px] text-foreground">
                {[t('ours_1'), t('ours_2'), t('ours_3'), t('ours_4')].map(item => (
                  <li key={item} className="flex gap-3 py-3">
                    <span aria-hidden="true" className="text-[var(--mk-action)]">✓</span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ── PRODUCT TOUR ──────────────────────────────────────── */}
      <section id="product" className="px-3 md:px-5">
        <div className="mx-auto max-w-7xl space-y-5">

          {/* Block 1: Diary, on a sage stage */}
          <div className="grid items-center gap-12 overflow-hidden rounded-[40px] bg-[var(--mk-sage)] px-6 py-16 md:grid-cols-2 md:gap-16 md:px-16 md:py-20">
            <div className="order-2 space-y-6 md:order-1">
              <div className="mk-eyebrow text-[var(--mk-sage-ink)]">{t('diary_eyebrow')}</div>
              <h2 className="font-display text-4xl leading-[1.1] text-[var(--mk-sage-ink)] md:text-5xl">
                {t('diary_title')}
              </h2>
              <p className="text-lg leading-relaxed text-[var(--mk-sage-ink)]">
                {t('diary_text')}
              </p>
              <ul className="space-y-3">
                <DiaryTypeRow color="good" label={mk('diary_free')} desc={mk('diary_free_desc')} />
                <DiaryTypeRow color="warn" label={mk('diary_headache')} desc={mk('diary_headache_desc')} />
                <DiaryTypeRow color="bad" label={mk('diary_migraine')} desc={mk('diary_migraine_desc')} />
                <DiaryTypeRow color="missing" label={mk('diary_missing')} desc={mk('diary_missing_desc')} />
              </ul>
            </div>
            <div className="order-1 flex justify-center md:order-2">
              <DiaryScreen />
            </div>
          </div>

          {/* Block 2: Attacks, on white */}
          <div className="grid items-center gap-12 overflow-hidden rounded-[40px] bg-[var(--mk-surface)] px-6 py-16 md:grid-cols-2 md:gap-16 md:px-16 md:py-20">
            <div className="flex justify-center">
              <AttacksScreen />
            </div>
            <div className="space-y-6">
              <div className="mk-eyebrow">{t('attacks_eyebrow')}</div>
              <h2 className="font-display text-4xl leading-[1.1] md:text-5xl">
                {t('attacks_title')}
              </h2>
              <p className="text-lg leading-relaxed text-[var(--mk-stone)]">
                {t('attacks_text')}
              </p>
              <div className="flex flex-wrap gap-2">
                {[t('chip_1'), t('chip_2'), t('chip_3'), t('chip_4'), t('chip_5')].map(chip => (
                  <span key={chip} className="inline-flex items-center rounded-full border border-[var(--mk-hairline-strong)] px-3.5 py-1.5 text-[15px] text-[var(--mk-stone)]">
                    {chip}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Block 3: Outcomes, on a gold stage */}
          <div className="grid items-center gap-12 overflow-hidden rounded-[40px] bg-[var(--mk-mist)] px-6 py-16 md:grid-cols-2 md:gap-16 md:px-16 md:py-20">
            <div className="order-2 space-y-6 md:order-1">
              <div className="mk-eyebrow text-[var(--mk-mist-ink)]">{t('outcomes_eyebrow')}</div>
              <h2 className="font-display text-4xl leading-[1.1] text-[var(--mk-mist-ink)] md:text-5xl">
                {t('outcomes_title')}
              </h2>
              <p className="text-lg leading-relaxed text-[var(--mk-mist-ink)]">
                {t('outcomes_text')}
              </p>
              <div className="grid grid-cols-3 gap-3 sm:gap-4">
                {[
                  { label: 'MMD', value: '4', sub: t('stat_mmd_sub') },
                  { label: 'HIT-6', value: '52', sub: t('stat_hit6_sub') },
                  { label: t('stat_acute'), value: '3', sub: t('stat_acute_sub') },
                ].map(s => (
                  <div key={s.label} data-stat className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-3xl bg-[var(--mk-surface)] px-2 py-4 text-center">
                    <div className="text-[13px] font-bold uppercase tracking-wider text-[var(--mk-ash)]">{s.label}</div>
                    <div className="text-2xl tabular-nums text-[var(--mk-stone)] sm:text-3xl">{s.value}</div>
                    <div className="text-[13px] text-[var(--mk-ash)]">{s.sub}</div>
                  </div>
                ))}
              </div>
              <p className="text-[15px] leading-relaxed text-[var(--mk-mist-ink)]">{mk('mmd_note')}</p>
            </div>
            <div className="order-1 flex justify-center md:order-2">
              <OutcomesScreen />
            </div>
          </div>
        </div>
      </section>

      {/* ── NEW IN MIGRAINE CLUB ─────────────────────────────── */}
      <FeatureHighlights showMoreLink />

      {/* ── HONEST INSIGHTS (ink world) ───────────────────────── */}
      <section id="science" className="mt-24 bg-[var(--mk-band)] text-[var(--mk-band-ink)] md:mt-36">
        <div className="mx-auto max-w-6xl px-5 py-24 md:py-32">
          <div className="max-w-3xl">
            <div className="mk-eyebrow text-[var(--mk-band-mute)]">{t('insights_eyebrow')}</div>
            <h2 className="font-display mt-5 text-4xl leading-[1.1] md:text-[64px]">
              {t('insights_title')}
            </h2>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[var(--mk-band-mute)]">
              {t('insights_text')}
            </p>
          </div>

          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <InsightLabel swatch="bg-[var(--mk-sw-trigger)]" label={mk('insight_trigger')} desc={mk('insight_trigger_desc')} />
            <InsightLabel swatch="bg-[var(--mk-sw-protector)]" label={mk('insight_protector')} desc={mk('insight_protector_desc')} />
            <InsightLabel swatch="bg-[var(--mk-sw-none)]" label={mk('insight_none')} desc={mk('insight_none_desc')} />
            <InsightLabel swatch="bg-[var(--mk-sw-insufficient)]" label={mk('insight_insufficient')} desc={mk('insight_insufficient_desc')} />
          </div>

          <div className="mt-10 rounded-3xl border border-[var(--mk-band-line)] p-6 md:p-8">
            <div className="mk-eyebrow text-[var(--mk-band-mute)]">{t('example_eyebrow')}</div>
            <div className="mt-6 grid gap-6 sm:grid-cols-3">
              <WorkedExample swatch="bg-[var(--mk-sw-trigger)]" factor={mk('example_sleep')} result={mk('example_sleep_result')} />
              <WorkedExample swatch="bg-[var(--mk-sw-none)]" factor={mk('example_chocolate')} result={mk('example_chocolate_result')} />
              <WorkedExample swatch="bg-[var(--mk-sw-insufficient)]" factor={mk('example_caffeine')} result={mk('example_caffeine_result')} />
            </div>
          </div>
        </div>
      </section>

      {/* ── BUILT FOR BAD DAYS ────────────────────────────────── */}
      <section>
        <div className="mx-auto max-w-6xl px-5 py-24 md:py-36">
          <div className="mk-eyebrow">{t('baddays_eyebrow')}</div>
          <h2 className="font-display mt-5 max-w-3xl text-4xl leading-[1.1] text-foreground md:text-[64px]">
            {t('baddays_title')}
          </h2>

          <div className="mt-16 grid gap-5 md:grid-cols-3">
            <BadDayCard quote={t('baddays_1_quote')} text={t('baddays_1_text')} />
            <BadDayCard quote={t('baddays_2_quote')} text={t('baddays_2_text')} />
            <BadDayCard quote={t('baddays_3_quote')} text={t('baddays_3_text')} />
          </div>
        </div>
      </section>

      {/* ── PRIVACY (clay band) ───────────────────────────────── */}
      <section id="privacy" className="px-3 md:px-5">
        <div className="mx-auto max-w-7xl rounded-[40px] bg-[var(--mk-deep)] px-6 py-16 text-[var(--mk-deep-ink)] md:grid md:grid-cols-[1.1fr_1fr] md:items-start md:gap-16 md:px-16 md:py-24">
          <div>
            <div className="mk-eyebrow text-[var(--mk-deep-accent)]">{t('privacy_eyebrow')}</div>
            <h2 className="font-display mt-5 text-4xl leading-[1.1] md:text-[56px]">
              {t('privacy_title')}
            </h2>
            <p className="mt-6 text-lg leading-relaxed text-[var(--mk-deep-mute)]">
              {t('privacy_text')}
            </p>
          </div>
          <ul className="mt-12 divide-y divide-[var(--mk-deep-line)] border-y border-[var(--mk-deep-line)] md:mt-2">
            {[
              { n: '1', title: t('privacy_1_title'), text: t('privacy_1_text') },
              { n: '2', title: t('privacy_2_title'), text: t('privacy_2_text') },
              { n: '3', title: t('privacy_3_title'), text: t('privacy_3_text') },
            ].map(item => (
              <li key={item.n} className="flex gap-5 py-6">
                <span className="font-display text-3xl leading-none text-[var(--mk-deep-accent)]">
                  {item.n}
                </span>
                <div>
                  <div className="text-[17px] font-semibold">{item.title}</div>
                  <div className="mt-1 text-[15px] leading-relaxed text-[var(--mk-deep-mute)]">{item.text}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── WHO RUNS IT ───────────────────────────────────────── */}
      <TrustSection />

      {/* ── FAQ ───────────────────────────────────────────────── */}
      <section id="faq">
        <div className="mx-auto max-w-6xl px-5 py-24 md:grid md:grid-cols-[1fr_1.6fr] md:gap-16 md:py-36">
          <h2 className="font-display text-4xl leading-[1.1] text-foreground md:text-[56px]">
            {t('faq_title')}
          </h2>

          <div className="mt-10 divide-y divide-border border-y border-border md:mt-0">
            {faqItems.map(item => (
              <details key={item.question} className="group py-6">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg text-foreground">
                  {item.question}
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-[var(--mk-stone)] text-[var(--mk-stone)] transition-transform group-open:rotate-180">
                    <ChevronDownIcon className="size-4" />
                  </span>
                </summary>
                <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-[var(--mk-stone)]">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ── FINAL CTA ─────────────────────────────────────────── */}
      <section id="start" className="border-t border-border">
        <div className="mx-auto max-w-5xl px-5 py-24 text-center md:py-36">
          <h2 className="font-display text-5xl leading-[1.05] text-foreground md:text-[88px]">
            {t('cta_title_line1')}
            <br />
            {t.rich('cta_title_line2', { hl })}
          </h2>
          <p className="mx-auto mt-8 max-w-xl text-lg text-[var(--mk-stone)]">
            {t('cta_text')}
          </p>
          <div data-sticky-hide className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Link href="/sign-up" className="mk-pill mk-pill-primary">
              {mk('start_free')}
              <ArrowRightIcon className="size-4" />
            </Link>
            <Link href="/install" className="mk-pill mk-pill-outline">
              {t('cta_install')}
            </Link>
          </div>
          <p className="mx-auto mt-8 max-w-xl text-[15px] text-[var(--mk-ash)]">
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

/* ── Small helper components ────────────────────────────────── */
function DiaryTypeRow({ color, label, desc }: { color: 'good' | 'warn' | 'bad' | 'missing'; label: string; desc: string }) {
  const iconMap = {
    good: <span className="text-[13px] text-[var(--mk-canvas)]">✓</span>,
    warn: <span className="text-[13px] font-bold text-[var(--mk-canvas)]">!</span>,
    bad: <span className="inline-block size-2 rounded-full bg-[var(--mk-canvas)]" />,
    missing: null,
  };
  const bgMap = {
    good: 'bg-[var(--mk-sw-protector)]',
    warn: 'bg-[var(--mk-sw-insufficient)]',
    bad: 'bg-[var(--mk-sw-trigger)]',
    missing: 'border border-[var(--mk-sage-ink)]/30 bg-[var(--mk-surface)]/40',
  };
  return (
    <li className="flex items-start gap-3 text-base text-[var(--mk-sage-ink)]">
      <span aria-hidden="true" className={`mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full ${bgMap[color]}`}>
        {iconMap[color]}
      </span>
      <span>
        <span className="font-semibold">{label}</span>
        <span className="text-[var(--mk-sage-ink)]">
          {' · '}
          {desc}
        </span>
      </span>
    </li>
  );
}

function InsightLabel({ swatch, label, desc }: { swatch: string; label: string; desc: string }) {
  return (
    <div className="rounded-3xl bg-[var(--mk-band-card)] p-6 text-[var(--mk-band-ink)]">
      <div className="flex items-center gap-2.5">
        <span aria-hidden="true" className={`size-3 rounded-full ${swatch}`} />
        <div className="mk-eyebrow text-[var(--mk-band-ink)]">{label}</div>
      </div>
      <p className="mt-4 text-[15px] leading-relaxed text-[var(--mk-band-mute)]">{desc}</p>
    </div>
  );
}

function WorkedExample({ swatch, factor, result }: { swatch: string; factor: string; result: string }) {
  return (
    <div className="flex items-start gap-3">
      <span aria-hidden="true" className={`mt-2 size-2.5 shrink-0 rounded-full ${swatch}`} />
      <div>
        <div className="text-[17px] text-[var(--mk-band-ink)]">{factor}</div>
        <div className="mt-1 text-[15px] text-[var(--mk-band-mute)]">{result}</div>
      </div>
    </div>
  );
}

function BadDayCard({ quote, text }: { quote: string; text: string }) {
  return (
    <div className="flex flex-col rounded-3xl border border-border bg-[var(--mk-surface)] p-8">
      <p className="font-display text-[28px] font-light leading-[1.15] text-foreground">{quote}</p>
      <p className="mt-auto pt-8 text-[15px] leading-relaxed text-[var(--mk-stone)]">{text}</p>
    </div>
  );
}

/* ── Inline SVG icons ───────────────────────────────────────── */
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

export default IndexPage;
