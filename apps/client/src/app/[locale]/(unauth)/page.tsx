import type { Metadata } from 'next';

import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Fraunces } from 'next/font/google';
import Link from 'next/link';
import { StickyCtaBar } from '@/components/StickyCtaBar';

import { Footer } from '@/templates/Footer';
import { Navbar } from '@/templates/Navbar';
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

  const faqItems = [
    { question: 'Will an AI tell me what my triggers are?', answer: 'No. We use conservative correlation analysis with explicit confidence and coverage. If your data says "insufficient," that\'s what you\'ll see. We won\'t manufacture certainty.' },
    { question: 'What if I miss days?', answer: 'Missing days stay missing — they aren\'t counted as headache-free. Coverage % is shown next to every metric so you (and your doctor) know what window the numbers actually describe.' },
    { question: 'Can my doctor see this?', answer: 'Tokenized share links with expiry windows, or a clean PDF you can print. No clinic portal integration required. They just open the link.' },
    { question: 'Is it free?', answer: 'Core tracking is free forever. Validated questionnaires (HIT-6/MIDAS/MSQ-21), weather context, and exports are free. Clinician PDF export and advanced sharing may move to paid later — current users grandfather in.' },
    { question: 'Is this medical advice?', answer: 'No. Migraine Club is not a medical device and provides no diagnosis, treatment advice, or predictions. We summarise what you enter against validated definitions. Decisions stay between you and your clinician.' },
  ];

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
    <main className={`pb-24 md:pb-0 ${fraunces.variable}`}>

      {/* ── HERO (cream world) ────────────────────────────────── */}
      <section className="relative overflow-hidden">
        <div className="relative mx-auto max-w-6xl px-5 pb-16 pt-10 md:grid md:grid-cols-[1.25fr_1fr] md:items-center md:gap-12 md:pb-24 md:pt-16">
          <div className="space-y-8">
            <div className="mk-eyebrow">Evidence-first · Privacy-first · Made for bad days</div>

            <h1 className="font-display text-[48px] leading-[1.04] text-foreground sm:text-[64px] md:text-[84px] lg:text-[96px]">
              A migraine diary you can actually
              {' '}
              <span className="text-[var(--mk-highlight)]">finish</span>
              .
            </h1>

            <p className="max-w-[40ch] text-lg leading-relaxed text-[var(--mk-stone)] md:text-xl">
              Tap once when an attack starts. Add the rest when you can see again.
              We turn it into a clean summary your neurologist will actually read.
            </p>

            <div className="flex flex-wrap gap-3">
              <Link href="/sign-up" className="mk-pill mk-pill-primary">
                Start free
                <ArrowRightIcon className="size-4" />
              </Link>
              <Link href="/install" className="mk-pill mk-pill-outline">
                See the app
              </Link>
            </div>

            <p className="text-sm text-[var(--mk-ash)]">
              Twenty seconds today. A different conversation in three months.
            </p>
          </div>

          {/* Phone on a warm gold stage */}
          <div className="relative mt-14 flex justify-center md:mt-0 md:justify-end">
            <div aria-hidden="true" className="absolute inset-x-4 bottom-[-24px] top-12 rounded-[40px] bg-[var(--mk-sage)] md:inset-x-0" />
            <div className="relative">
              <PhoneMockup>
                <DashboardScreen />
              </PhoneMockup>
            </div>
          </div>
        </div>

        {/* Trust strip */}
        <div className="mx-auto max-w-6xl border-t border-border px-5 py-8">
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-[15px] md:justify-between">
            <span className="mk-eyebrow w-full text-center text-[var(--mk-ash)] md:w-auto md:text-left">Built on validated measures</span>
            {['HIT-6', 'MIDAS', 'MSQ-21', 'ICHD-3', 'AMF guidance'].map(m => (
              <span key={m} className="font-display text-xl text-[var(--mk-stone)] md:text-2xl">{m}</span>
            ))}
          </div>
        </div>
      </section>

      {/* ── PROBLEM ───────────────────────────────────────────── */}
      <section id="why">
        <div className="mx-auto max-w-6xl px-5 py-24 md:py-36">
          <div className="max-w-3xl">
            <div className="mk-eyebrow">The honest part</div>
            <h2 className="font-display mt-5 text-4xl leading-[1.1] text-foreground md:text-[64px]">
              Most migraine apps ask for eight things up front.
            </h2>
            <p className="font-display mt-8 max-w-2xl text-xl font-light leading-snug text-[var(--mk-stone)] md:text-2xl">
              By the time you've logged trigger checkboxes, intensity sliders, aura, location, and meds,
              you haven't taken your rizatriptan. The app for the moment becomes the obstacle to it.
            </p>
          </div>

          <div className="mt-16 grid gap-5 md:grid-cols-2">
            <div className="rounded-3xl border border-border p-8">
              <div className="mk-eyebrow mb-6 text-[var(--mk-ash)]">Other diaries</div>
              <ul className="divide-y divide-border text-[17px] text-[var(--mk-ash)]">
                {[
                  'Eight fields before you can log',
                  'Black-box "your trigger is chocolate"',
                  'Charts the doctor never reads',
                  'Data sold to advertisers',
                ].map(t => (
                  <li key={t} className="flex gap-3 py-3">
                    <span aria-hidden="true">—</span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <div className="mk-float rounded-3xl bg-[var(--mk-surface)] p-8">
              <div className="mk-eyebrow mb-6">Migraine Club</div>
              <ul className="divide-y divide-border text-[17px] text-foreground">
                {[
                  'One tap. Pain level + start time. That\'s it.',
                  'Conservative insights with confidence labels',
                  'A doctor-ready summary with ICHD-3 thresholds',
                  'HIPAA-ready infrastructure. We never sell data.',
                ].map(t => (
                  <li key={t} className="flex gap-3 py-3">
                    <span aria-hidden="true" className="text-[var(--mk-action)]">✓</span>
                    {t}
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
              <div className="mk-eyebrow text-[var(--mk-sage-ink)]">Daily diary</div>
              <h3 className="font-display text-4xl leading-[1.1] text-[var(--mk-sage-ink)] md:text-5xl">
                Headache-free days are data too.
              </h3>
              <p className="text-lg leading-relaxed text-[var(--mk-sage-ink)]/80">
                A blank day in most apps means "didn't bother." In ours, you mark it explicitly.
                That's how outcome metrics like Monthly Migraine Days actually become trustworthy.
              </p>
              <ul className="space-y-3">
                <DiaryTypeRow color="good" label="Headache-free" desc="explicit, not assumed" />
                <DiaryTypeRow color="warn" label="Headache" desc="mild discomfort separated from migraine" />
                <DiaryTypeRow color="bad" label="Migraine" desc="with symptoms, triggers, response" />
                <DiaryTypeRow color="missing" label="Missing" desc="stays missing. Never invented." />
              </ul>
            </div>
            <div className="order-1 flex justify-center md:order-2">
              <PhoneMockup>
                <DiaryScreen />
              </PhoneMockup>
            </div>
          </div>

          {/* Block 2: Attacks, on white */}
          <div className="grid items-center gap-12 overflow-hidden rounded-[40px] bg-[var(--mk-surface)] px-6 py-16 md:grid-cols-2 md:gap-16 md:px-16 md:py-20">
            <div className="flex justify-center">
              <PhoneMockup>
                <AttacksScreen />
              </PhoneMockup>
            </div>
            <div className="space-y-6">
              <div className="mk-eyebrow">Attack log</div>
              <h3 className="font-display text-4xl leading-[1.1] md:text-5xl">
                Tap once. Add the rest when you can see again.
              </h3>
              <p className="text-lg leading-relaxed text-[var(--mk-stone)]">
                The first tap captures pain level and start time. The follow-ups —
                symptoms, triggers, what you took, how it helped — wait until you have the energy.
                Most apps treat that as missing data. We treat it as a real life with a real attack.
              </p>
              <div className="flex flex-wrap gap-2">
                {['Pain 1–4 scale', 'Symptom presets', 'Acute med + response', 'Voice notes', 'Weather context'].map(t => (
                  <span key={t} className="inline-flex items-center rounded-full border border-[var(--mk-hairline-strong)] px-3.5 py-1.5 text-sm text-[var(--mk-stone)]">
                    {t}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Block 3: Outcomes, on a gold stage */}
          <div className="grid items-center gap-12 overflow-hidden rounded-[40px] bg-[var(--mk-mist)] px-6 py-16 md:grid-cols-2 md:gap-16 md:px-16 md:py-20">
            <div className="order-2 space-y-6 md:order-1">
              <div className="mk-eyebrow text-[var(--mk-mist-ink)]">Outcomes</div>
              <h3 className="font-display text-4xl leading-[1.1] text-[var(--mk-mist-ink)] md:text-5xl">
                A summary your neurologist will actually read.
              </h3>
              <p className="text-lg leading-relaxed text-[var(--mk-mist-ink)]/80">
                Monthly Migraine Days. Monthly Headache Days. Acute Medication Days.
                The metrics from the AMF guidance, with the coverage % shown so confidence is honest.
                Plus HIT-6, MIDAS, and MSQ-21 with full history.
              </p>
              <div className="flex flex-wrap gap-3 sm:gap-4">
                {[
                  { label: 'MMD', value: '0–2', sub: 'last 30d' },
                  { label: 'HIT-6', value: '52', sub: 'moderate' },
                  { label: 'Acute', value: '3', sub: 'days/mo' },
                ].map(m => (
                  <div key={m.label} className="flex size-[88px] flex-col sm:size-28 items-center justify-center rounded-full bg-[var(--mk-surface)] text-center">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--mk-ash)]">{m.label}</div>
                    <div className="text-2xl tabular-nums text-[var(--mk-stone)] sm:text-3xl">{m.value}</div>
                    <div className="text-[11px] text-[var(--mk-ash)]">{m.sub}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="order-1 flex justify-center md:order-2">
              <PhoneMockup>
                <OutcomesScreen />
              </PhoneMockup>
            </div>
          </div>
        </div>
      </section>

      {/* ── HONEST INSIGHTS (ink world) ───────────────────────── */}
      <section id="science" className="mt-24 bg-[var(--mk-band)] text-[var(--mk-band-ink)] md:mt-36">
        <div className="mx-auto max-w-6xl px-5 py-24 md:py-32">
          <div className="max-w-3xl">
            <div className="mk-eyebrow text-[var(--mk-band-mute)]">Honest insights</div>
            <h2 className="font-display mt-5 text-4xl leading-[1.1] md:text-[64px]">
              Four labels. No black box.
            </h2>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[var(--mk-band-mute)]">
              Every factor we track gets one of four answers. We don't manufacture a verdict
              when the data isn't there yet — and we tell you so.
            </p>
          </div>

          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <InsightLabel swatch="bg-[var(--mk-sw-trigger)]" label="Trigger" desc="Reliably appears before your attacks. We show coverage and confidence next to every label." />
            <InsightLabel swatch="bg-[var(--mk-sw-protector)]" label="Protector" desc="Linked to fewer or shorter attacks. Useful for what to keep doing on purpose." />
            <InsightLabel swatch="bg-[var(--mk-sw-none)]" label="No association" desc="We checked. There's enough data. It isn't doing anything. Stop blaming chocolate." />
            <InsightLabel swatch="bg-[var(--mk-sw-insufficient)]" label="Insufficient data" desc="The honest one. We don't know yet. Ten more days will tell us — or won't." />
          </div>

          <div className="mt-10 rounded-3xl border border-[var(--mk-band-line)] p-6 md:p-8">
            <div className="mk-eyebrow text-[var(--mk-band-mute)]">Worked example · last 90 days</div>
            <div className="mt-6 grid gap-6 sm:grid-cols-3">
              <WorkedExample swatch="bg-[var(--mk-sw-trigger)]" factor="Sleep &lt; 6h" result="Trigger · 84% confidence · 21/24 days" />
              <WorkedExample swatch="bg-[var(--mk-sw-none)]" factor="Chocolate" result="No association · 72 days observed" />
              <WorkedExample swatch="bg-[var(--mk-sw-insufficient)]" factor="Caffeine timing" result="Insufficient data · 11 days needed" />
            </div>
          </div>
        </div>
      </section>

      {/* ── BUILT FOR BAD DAYS ────────────────────────────────── */}
      <section>
        <div className="mx-auto max-w-6xl px-5 py-24 md:py-36">
          <div className="mk-eyebrow">Built for bad days</div>
          <h2 className="font-display mt-5 max-w-3xl text-4xl leading-[1.1] text-foreground md:text-[64px]">
            Designed for the moment, not the spreadsheet.
          </h2>

          <div className="mt-16 grid gap-5 md:grid-cols-3">
            <BadDayCard
              quote={`"It's 2 a.m. and the room is moving."`}
              text="Dim mode pulls everything down to a sleeping-room palette in one tap. Big buttons. Less white. No notification sounds."
            />
            <BadDayCard
              quote={`"I don't remember when it started."`}
              text="Backdate freely. The diary lets you revise yesterday and the day before. Outcome metrics recompute automatically; we never silently drop edits."
            />
            <BadDayCard
              quote={`"I just took a triptan. Did I take one yesterday?"`}
              text="Acute-med-day counter is one swipe away — with the WHO/AMF medication-overuse threshold quietly visible so you see the line before you cross it."
            />
          </div>
        </div>
      </section>

      {/* ── PRIVACY (clay band) ───────────────────────────────── */}
      <section id="privacy" className="px-3 md:px-5">
        <div className="mx-auto max-w-7xl rounded-[40px] bg-[var(--mk-deep)] px-6 py-16 text-[var(--mk-deep-ink)] md:grid md:grid-cols-[1.1fr_1fr] md:items-start md:gap-16 md:px-16 md:py-24">
          <div>
            <div className="mk-eyebrow text-[var(--mk-deep-accent)]">Privacy</div>
            <h2 className="font-display mt-5 text-4xl leading-[1.1] md:text-[56px]">
              Health data isn't data we get to play with.
            </h2>
            <p className="mt-6 text-lg leading-relaxed text-[var(--mk-deep-mute)]">
              We charge for the product, not for you. No advertising. No "anonymised data partner" programme.
              Your symptom log is not part of a research dataset unless you opt in, project by project.
            </p>
          </div>
          <ul className="mt-12 divide-y divide-[var(--mk-deep-line)] border-y border-[var(--mk-deep-line)] md:mt-2">
            {[
              {
                n: '1',
                title: 'HIPAA-ready infrastructure',
                text: 'Neon database with BAA enabled. Clerk for authentication (SOC 2 Type II).',
              },
              {
                n: '2',
                title: 'No analytics on symptoms or attacks',
                text: 'Product telemetry never sees your health entries. Verified in our open privacy doc.',
              },
              {
                n: '3',
                title: 'One-click export and one-click delete',
                text: 'Take all your data. Take none of it. Up to you. We don\'t make either path harder.',
              },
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

      {/* ── FAQ ───────────────────────────────────────────────── */}
      <section id="faq">
        <div className="mx-auto max-w-6xl px-5 py-24 md:grid md:grid-cols-[1fr_1.6fr] md:gap-16 md:py-36">
          <h2 className="font-display text-4xl leading-[1.1] text-foreground md:text-[56px]">
            Questions you'd actually ask.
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
            Twenty seconds today.
            <br />
            <span className="text-[var(--mk-highlight)]">A different conversation</span>
            {' '}
            in three months.
          </h2>
          <p className="mx-auto mt-8 max-w-xl text-lg text-[var(--mk-stone)]">
            Free forever for tracking. PWA — install on iOS, Android, or desktop. Works offline.
          </p>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Link href="/sign-up" className="mk-pill mk-pill-primary">
              Start free
              <ArrowRightIcon className="size-4" />
            </Link>
            <Link href="/install" className="mk-pill mk-pill-outline">
              Install the PWA
            </Link>
          </div>
          <p className="mt-8 text-sm text-[var(--mk-ash)]">
            No credit card. No medical advice. We never sell health data.
          </p>
        </div>
      </section>

      { }
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
    </main>
  );
}

/* ── Phone shell ────────────────────────────────────────────── */
function PhoneMockup({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="relative shrink-0"
      style={{
        width: 280,
        aspectRatio: '9/19.5',
        borderRadius: 44,
        background: 'var(--mk-phone)',
        padding: 10,
        boxShadow: '0 30px 60px -15px rgba(57,34,30,.35), 0 12px 24px -8px rgba(57,34,30,.15)',
      }}
    >
      {/* Dynamic island */}
      <div
        aria-hidden="true"
        className="absolute left-1/2 z-10 -translate-x-1/2"
        style={{ top: 14, width: 90, height: 26, borderRadius: 999, background: '#000' }}
      />
      {/* Screen */}
      <div
        className="relative size-full overflow-hidden bg-background"
        style={{ borderRadius: 36 }}
      >
        {/* Status bar */}
        <div
          className="flex items-end justify-between px-6 text-[14px] font-semibold text-foreground"
          style={{ height: 44, paddingBottom: 8 }}
        >
          <span>9:41</span>
          <span className="text-xs">●●●</span>
        </div>
        {/* Content */}
        <div className="px-4 pb-4" style={{ height: 'calc(100% - 44px)', overflowY: 'hidden' }}>
          {children}
        </div>
      </div>
    </div>
  );
}

/* ── Dashboard screen ───────────────────────────────────────── */
function DashboardScreen() {
  return (
    <div className="space-y-3 text-foreground">
      <div className="flex items-center gap-1.5 pb-1 pt-0.5">
        <span className="text-[11px] font-semibold">Migraine Club</span>
      </div>
      <div className="text-[22px] font-bold leading-tight">Dashboard</div>
      <div className="text-[12px] text-muted-foreground">Welcome back</div>

      {/* Today card */}
      <div className="shadow-soft rounded-2xl border border-border bg-[var(--mk-surface)] p-3">
        <div className="text-[13px] font-semibold">How's today going?</div>
        <div className="mt-1.5 flex items-center gap-2 whitespace-nowrap text-[11px]">
          <span className="text-muted-foreground">Fri, May 8</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--mk-sage)] px-2 py-0.5 font-medium text-[var(--mk-sage-ink)]">
            <span aria-hidden="true">✓</span>
            No pain
          </span>
        </div>
        <div className="mt-1.5 flex items-center gap-1.5 whitespace-nowrap text-[11px] text-[var(--mk-action)]">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--mk-action)]" />
          Headache-free for 3 days
        </div>
        <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-muted p-1 text-[11px] font-medium">
          <button className="shadow-xs rounded-md bg-[var(--mk-surface)] py-1.5 text-foreground">No pain</button>
          <button className="rounded-md py-1.5 text-muted-foreground">Headache</button>
          <button className="rounded-md py-1.5 text-muted-foreground">Migraine</button>
        </div>
      </div>

      {/* For today */}
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">For today</div>
      <div className="space-y-1.5">
        <div className="flex items-center gap-2 rounded-xl border border-border bg-[var(--mk-surface)] p-2.5">
          <div className="flex size-7 items-center justify-center rounded-lg bg-[var(--mk-mist)]">
            <span className="text-[10px]">⚡</span>
          </div>
          <span className="text-[12px] font-medium">Start attack</span>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-border bg-[var(--mk-surface)] p-2.5">
          <div className="flex size-7 items-center justify-center rounded-lg bg-[var(--mk-sage)]">
            <span className="text-[10px]">💊</span>
          </div>
          <span className="text-[12px] font-medium">Take medication</span>
        </div>
      </div>

      {/* Preventives */}
      <div className="rounded-xl border border-border bg-[var(--mk-surface)] p-2.5">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[12px] font-semibold">Preventives due</div>
            <div className="text-[10px] text-muted-foreground">One tap to keep track</div>
          </div>
          <span className="text-[10px] font-semibold text-primary">Manage</span>
        </div>
        <div className="mt-2 space-y-1.5">
          {['Ibuprofen', 'Sintrom'].map(med => (
            <div key={med} data-mockup-med className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-2.5 py-1.5">
              <div className="flex min-w-0 items-baseline gap-1.5">
                <span data-med-name className="truncate text-[11px] font-semibold">{med}</span>
                <span className="text-[9px] text-muted-foreground">Daily</span>
              </div>
              <span data-med-log className="shrink-0 rounded border border-border bg-[var(--mk-surface)] px-1.5 py-1 text-[9px] font-semibold">Log</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── Diary screen ───────────────────────────────────────────── */
function DiaryScreen() {
  const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  // 5 rows × 7 = 35 cells; May 2026 starts Thu (offset 3)
  const cells = [
    // eslint-disable-next-line e18e/prefer-array-fill -- need string type, not unknown
    ...Array.from({ length: 3 }, () => 'pad'),
    'free',
    'miss',
    'free',
    'free',
    'free',
    'free',
    'free',
    'miss',
    'miss',
    'miss',
    'miss',
    'miss',
    'miss',
    'miss',
    'miss',
    'miss',
    'miss',
    'miss',
    'miss',
    'miss',
    'mig',
    'miss',
    'miss',
    'miss',
    'miss',
    'miss',
    'miss',
    'miss',
    'miss',
    'miss',
  ];

  const cellClass: Record<string, string> = {
    free: 'bg-[var(--mk-sage)] text-[var(--mk-action)]',
    mig: 'bg-[var(--mk-rose)] text-[var(--mk-rose-ink)]',
    head: 'bg-[var(--mk-sand)] text-[var(--mk-sand-ink)]',
    miss: 'border border-border text-muted-foreground/50 bg-[var(--mk-surface)]',
    pad: 'bg-transparent',
  };

  return (
    <div className="text-foreground">
      <div className="pb-2 pt-0.5 text-[20px] font-bold leading-tight">Diary</div>
      <div className="mb-2 text-[10px] text-muted-foreground">Daily check-in. Explicit headache-free days.</div>

      <div className="rounded-xl border border-border bg-[var(--mk-surface)] p-2.5">
        <div className="flex items-center justify-between text-[11px] font-semibold">
          <button className="flex size-6 items-center justify-center rounded-md border border-border text-muted-foreground">‹</button>
          <div className="text-center">
            <div className="text-[12px]">May 2026</div>
            <div className="text-[9px] font-normal text-muted-foreground">Recorded 6/31</div>
          </div>
          <button className="flex size-6 items-center justify-center rounded-md border border-border text-muted-foreground">›</button>
        </div>
        <div className="mt-2 grid grid-cols-7 gap-0.5 text-center text-[8px] font-medium text-muted-foreground">
          {days.map((d, i) => <span key={i}>{d}</span>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {cells.map((t, i) => (
            <div
              key={i}
              className={`flex aspect-square items-center justify-center rounded-[3px] text-[7px] font-medium ${cellClass[t] ?? ''}`}
            >
              {t !== 'pad' ? i - 2 : ''}
            </div>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1 text-[8px]">
          {[['bg-[var(--mk-rose)] border-[var(--mk-sw-trigger)]', 'Migraine'], ['bg-[var(--mk-sand)] border-[var(--mk-sand-line)]', 'Headache'], ['bg-[var(--mk-sage)] border-[var(--mk-sw-protector)]', 'Free']].map(([cls, label]) => (
            <div key={label} className="flex items-center gap-1">
              <span className={`size-2 rounded border ${cls}`} />
              <span className="text-muted-foreground">{label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-2 rounded-xl border border-border bg-[var(--mk-surface)] p-2.5">
        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--mk-mist-ink)]">Streak</div>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="text-[24px] font-bold tabular-nums text-foreground">3</span>
          <span className="text-[11px] text-muted-foreground">headache-free days</span>
        </div>
        <div className="mt-2 flex gap-1">
          {[true, true, true, false, false].map((filled, i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${filled ? 'bg-[var(--mk-sage)]' : 'bg-muted'}`} />
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── Attacks screen ─────────────────────────────────────────── */
function AttacksScreen() {
  const rows = [
    { date: 'Mar 5', ago: '2 mo ago', type: 'Headache', pain: '3 Moderate', painClass: 'bg-[var(--mk-sand)] text-[var(--mk-sand-ink)]', duration: '1h 33m', triggers: 'No triggers' },
    { date: 'Jan 25', ago: '3 mo ago', type: 'Migraine', pain: '3 Moderate', painClass: 'bg-[var(--mk-sand)] text-[var(--mk-sand-ink)]', duration: '65h 2m', triggers: 'No triggers' },
    { date: 'Jan 5', ago: '4 mo ago', type: 'Migraine', pain: '4 Severe', painClass: 'bg-[var(--mk-rose)] text-[var(--mk-rose-ink)]', duration: '112h 5m', triggers: 'Stress, Weather', highlight: true },
    { date: 'Dec 26', ago: '4 mo ago', type: 'Migraine', pain: '3 Moderate', painClass: 'bg-[var(--mk-sand)] text-[var(--mk-sand-ink)]', duration: '50h 12m', triggers: 'No triggers' },
  ];

  return (
    <div className="text-foreground">
      <div className="flex items-center justify-between pb-2 pt-0.5">
        <div>
          <div className="text-[20px] font-bold leading-tight">Attacks</div>
          <div className="text-[10px] text-muted-foreground">Everything you've recorded</div>
        </div>
        <button className="rounded-lg bg-primary px-2.5 py-1.5 text-[10px] font-semibold text-primary-foreground">Log attack</button>
      </div>

      <div className="divide-y divide-border rounded-xl border border-border bg-[var(--mk-surface)]">
        {rows.map((row, i) => (
          <div key={i} className={`flex items-center gap-2 p-2.5 ${row.highlight ? 'bg-muted/30' : ''}`}>
            <div className="w-9 shrink-0">
              <div className="text-[11px] font-semibold leading-tight">{row.date}</div>
              <div className="text-[9px] text-muted-foreground">{row.ago}</div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1">
                <span className="inline-flex items-center rounded bg-muted px-1.5 py-0.5 text-[9px] font-medium text-foreground/80">{row.type}</span>
                <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[9px] font-medium ${row.painClass}`}>{row.pain}</span>
              </div>
              <div className="mt-1 flex flex-wrap gap-1 text-[9px] text-muted-foreground">
                <span>
                  {row.duration}
                  {' '}
                  ·
                </span>
                {row.triggers !== 'No triggers'
                  ? row.triggers.split(', ').map(t => (
                      <span key={t} className="rounded bg-[var(--mk-rose)] px-1 text-[var(--mk-rose-ink)]">{t}</span>
                    ))
                  : <span>{row.triggers}</span>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Outcomes screen ────────────────────────────────────────── */
function OutcomesScreen() {
  return (
    <div className="text-foreground">
      <div className="pb-2 pt-0.5 text-[20px] font-bold leading-tight">Outcomes</div>
      <div className="mb-2 text-[10px] text-muted-foreground">Doctor-ready summary metrics</div>

      <div className="mb-2 flex gap-1">
        <button className="rounded-lg bg-primary px-2 py-1 text-[9px] font-semibold text-primary-foreground">Current</button>
        <button className="rounded-lg border border-border bg-[var(--mk-surface)] px-2 py-1 text-[9px] font-medium text-muted-foreground">60d</button>
        <button className="rounded-lg border border-border bg-[var(--mk-surface)] px-2 py-1 text-[9px] font-medium text-muted-foreground">90d</button>
      </div>

      {/* Heatmap */}
      <div className="rounded-xl border border-border bg-[var(--mk-surface)] p-2.5">
        <div className="mb-1.5 flex items-center justify-between">
          <div className="text-[10px] font-semibold">12-week trend</div>
          <div className="text-[9px] text-muted-foreground">MMD</div>
        </div>
        <div className="grid grid-flow-col grid-rows-7 gap-0.5">
          {Array.from({ length: 84 }).map((_, i) => {
            const col = Math.floor(i / 7);
            const lean = Math.max(0, 4 - Math.floor(col / 2.5));
            const seed = (i * 7 + 13) % 100;
            const v = seed > 92 ? Math.min(4, lean) : seed > 78 ? Math.min(3, lean) : seed > 60 ? Math.min(2, lean) : seed > 40 ? Math.min(1, lean) : 0;
            const colors = ['bg-[var(--mk-surface)]', 'bg-[var(--mk-sand)]', 'bg-[var(--mk-sw-insufficient)]', 'bg-[var(--mk-sw-trigger)]', 'bg-[var(--mk-sw-trigger)]'];
            return <span key={i} className={`size-2.5 rounded-sm ${colors[v]}`} />;
          })}
        </div>
      </div>

      {/* Score cards */}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-border bg-[var(--mk-surface)] p-2.5">
          <div className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">HIT-6</div>
          <div className="mt-0.5 flex items-baseline gap-1">
            <span className="text-[20px] font-bold tabular-nums">52</span>
            <span className="text-[9px] font-medium text-[var(--mk-sand-ink)]">moderate</span>
          </div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted">
            <span className="block h-full w-[55%] rounded-full bg-[var(--mk-sw-insufficient)]" />
          </div>
        </div>
        <div className="rounded-xl border border-border bg-[var(--mk-surface)] p-2.5">
          <div className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">MIDAS</div>
          <div className="mt-0.5 flex items-baseline gap-1">
            <span className="text-[20px] font-bold tabular-nums">11</span>
            <span className="text-[9px] font-medium text-muted-foreground">grade II</span>
          </div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted">
            <span className="block h-full w-2/5 rounded-full bg-[var(--mk-sw-protector)]" />
          </div>
        </div>
      </div>

      <button className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg bg-foreground py-2 text-[10px] font-semibold text-background">
        ↓ Export for doctor
      </button>
    </div>
  );
}

/* ── Small helper components ────────────────────────────────── */
function DiaryTypeRow({ color, label, desc }: { color: 'good' | 'warn' | 'bad' | 'missing'; label: string; desc: string }) {
  const iconMap = {
    good: <span className="text-[10px] text-[var(--mk-canvas)]">✓</span>,
    warn: <span className="text-[11px] font-bold text-[var(--mk-canvas)]">!</span>,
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
      <span className={`mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full ${bgMap[color]}`}>
        {iconMap[color]}
      </span>
      <span>
        <span className="font-semibold">{label}</span>
        <span className="text-[var(--mk-sage-ink)]/70">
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
        <div className="text-[17px] text-[var(--mk-band-ink)]" dangerouslySetInnerHTML={{ __html: factor }} />
        <div className="mt-1 text-sm text-[var(--mk-band-mute)]">{result}</div>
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
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 5l7 7-7 7" />
    </svg>
  );
}

function ChevronDownIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

export default IndexPage;
