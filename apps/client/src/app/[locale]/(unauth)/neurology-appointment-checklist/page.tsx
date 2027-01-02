import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';

import { Byline } from '@/components/Byline';
import { CONTENT_AUTHOR, PAGE_DATES } from '@/features/landing/contentInfo';
import { PrintButton } from '@/features/landing/PrintButton';
import { TOUR_SHOT, tourShotPath } from '@/features/landing/tourSteps';
import { Footer } from '@/templates/Footer';
import { Navbar } from '@/templates/Navbar';
import { jsonLdHtml } from '@/utils/jsonLd';
import { marketingMetadata } from '@/utils/seo';
import { articleJsonLd } from '@/utils/siteJsonLd';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata(props: Props): Promise<Metadata> {
  const locale = (await props.params).locale;
  const t = await getTranslations({ locale, namespace: 'AppointmentChecklist' });

  return marketingMetadata({
    locale,
    pathname: '/neurology-appointment-checklist',
    page: 'appointment-checklist',
    title: t('meta_title'),
    description: t('meta_description'),
    imageAlt: t('meta_og_alt'),
  });
}

/** What to bring to a neurology appointment. Printed, the list is one A4 page (marketing.css). */
export default async function AppointmentChecklistPage(props: Props) {
  const locale = (await props.params).locale;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'AppointmentChecklist' });
  const mk = await getTranslations({ locale, namespace: 'Marketing' });
  const footer = await getTranslations({ locale, namespace: 'Footer' });
  const tour = await getTranslations({ locale, namespace: 'Tour' });

  const lists = [
    { id: 'numbers', title: t('numbers_title'), items: [t('numbers_1'), t('numbers_2'), t('numbers_3')] },
    { id: 'attacks', title: t('attacks_title'), items: [t('attacks_1'), t('attacks_2'), t('attacks_3'), t('attacks_4')] },
    { id: 'medicines', title: t('medicines_title'), items: [t('medicines_1'), t('medicines_2'), t('medicines_3')] },
    { id: 'questions', title: t('questions_title'), items: [t('questions_1'), t('questions_2'), t('questions_3'), t('questions_4')] },
  ];

  const jsonLd = articleJsonLd({ locale, pathname: '/neurology-appointment-checklist', page: 'appointment-checklist', headline: t('title'), description: t('meta_description') });

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(jsonLd) }} />
      <Navbar />
      <main>
        <div data-print-sheet>
          <section className="mx-auto max-w-6xl px-5 pb-12 pt-10 md:pb-16 md:pt-16">
            <div className="mk-eyebrow">{t('eyebrow')}</div>
            <h1 className="font-display mt-5 max-w-4xl text-[40px] leading-[1.08] text-foreground sm:text-[52px] md:text-[64px]">{t('title')}</h1>
            <div data-print-hide>
              <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[var(--mk-stone)] md:text-xl">{t('text')}</p>
              <Byline author={CONTENT_AUTHOR.name} reviewer={CONTENT_AUTHOR.reviewer} {...PAGE_DATES['/neurology-appointment-checklist']} locale={locale} />
              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
                <PrintButton>{t('print')}</PrintButton>
                <Link href="/migraine-diary-template" className="mk-link">{footer('diary_template')}</Link>
              </div>
            </div>
          </section>

          <div className="mx-auto grid max-w-7xl gap-5 px-3 md:grid-cols-2 md:px-5">
            {lists.map((list, i) => (
              <section key={list.id} data-checklist={list.id} className={`min-w-0 rounded-[32px] px-6 py-10 md:px-10 ${i === 0 || i === 3 ? 'bg-[var(--mk-sage)]' : 'bg-[var(--mk-surface)]'}`}>
                <h2 className="font-display text-3xl leading-[1.15] text-foreground md:text-4xl">{list.title}</h2>
                <ul className="mt-6 space-y-4 text-[17px] leading-relaxed text-foreground">
                  {list.items.map(item => (
                    <li key={item} className="flex gap-3">
                      <span aria-hidden="true" className="mt-1.5 size-4 shrink-0 rounded-[4px] border-2 border-[var(--mk-stone)]" />
                      <span className="min-w-0">{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>

        <section data-print-hide className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 md:grid-cols-2 md:gap-16 md:py-24">
          <div className="min-w-0 max-w-xl">
            <h2 className="font-display text-4xl leading-[1.1] text-foreground md:text-5xl">{t('report_title')}</h2>
            <p className="mt-5 text-lg leading-relaxed text-[var(--mk-stone)]">{t('report_text')}</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link href="/tour" className="mk-pill mk-pill-outline">{mk('see_app')}</Link>
              <Link href="/product" className="mk-link">{footer('product')}</Link>
            </div>
          </div>
          <figure className="flex flex-col items-center gap-4">
            <img
              src={tourShotPath(locale, 'summary')}
              alt={tour('alt', { title: tour('summary_title') })}
              width={TOUR_SHOT.width}
              height={TOUR_SHOT.height}
              loading="lazy"
              decoding="async"
              className="mk-float h-auto w-full max-w-[300px] rounded-[36px] border-[8px] border-[var(--mk-phone)] bg-[var(--mk-phone)]"
            />
            <figcaption className="rounded-full border border-[var(--mk-stone)] bg-[var(--mk-surface)] px-3 py-1 text-[13px] text-[var(--mk-stone)]">{mk('sample_data')}</figcaption>
          </figure>
        </section>

        <section data-print-hide className="mx-auto max-w-3xl px-5 pb-16 text-center md:pb-24">
          <h2 className="font-display text-4xl leading-[1.05] text-foreground md:text-6xl">{t('cta_title')}</h2>
          <p className="mt-6 text-lg text-[var(--mk-stone)]">{mk('free_line')}</p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
            <Link href="/start" className="mk-pill mk-pill-primary">{mk('start_free')}</Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
