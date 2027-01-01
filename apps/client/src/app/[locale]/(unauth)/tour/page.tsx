import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';

import { TOUR_SHOT, TOUR_STEPS, tourShotPath } from '@/features/landing/tourSteps';
import { Footer } from '@/templates/Footer';
import { Navbar } from '@/templates/Navbar';
import { marketingMetadata } from '@/utils/seo';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = (await props.params).locale;
  const t = await getTranslations({ locale, namespace: 'Tour' });
  const product = await getTranslations({ locale, namespace: 'ProductPage' });

  return marketingMetadata({
    locale,
    pathname: '/tour',
    // The features page's social card also fits this page.
    page: 'product',
    title: t('meta_title'),
    description: t('meta_description'),
    imageAlt: product('meta_og_alt'),
  });
}

/** "See the app": the real screens, before anyone has to sign up or install. */
export default async function TourPage(props: { params: Promise<{ locale: string }> }) {
  const locale = (await props.params).locale;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'Tour' });
  const mk = await getTranslations({ locale, namespace: 'Marketing' });

  return (
    <>
      <Navbar />
      <main>
        <section className="mx-auto max-w-6xl px-5 pb-12 pt-10 md:pb-16 md:pt-16">
          <div className="mk-eyebrow">{t('eyebrow')}</div>
          <h1 className="font-display mt-5 max-w-4xl text-[44px] leading-[1.06] text-foreground sm:text-[56px] md:text-[72px]">
            {t('title')}
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[var(--mk-stone)] md:text-xl">{t('text')}</p>
        </section>

        <ol className="mx-auto max-w-7xl space-y-5 px-3 md:px-5">
          {TOUR_STEPS.map((step, i) => (
            <li
              key={step}
              data-tour-step={step}
              className={`grid items-center gap-10 rounded-[40px] px-6 py-12 md:grid-cols-2 md:gap-16 md:px-16 md:py-16 ${i % 2 === 0 ? 'bg-[var(--mk-sage)]' : 'bg-[var(--mk-surface)]'}`}
            >
              <div className={`min-w-0 max-w-xl ${i % 2 === 1 ? 'md:order-2' : ''}`}>
                <div aria-hidden="true" className="font-display text-3xl leading-none text-[var(--mk-action)]">{i + 1}</div>
                <h2 className="font-display mt-4 hyphens-auto text-4xl leading-[1.1] break-words text-foreground md:text-5xl">{t(`${step}_title`)}</h2>
                <p className="mt-5 text-lg leading-relaxed text-[var(--mk-stone)]">{t(`${step}_text`)}</p>
                <ul className="mt-6 space-y-3 border-l-2 border-[var(--mk-action)] pl-5 text-[17px] leading-relaxed text-foreground">
                  <li>{t(`${step}_note1`)}</li>
                  <li>{t(`${step}_note2`)}</li>
                </ul>
              </div>
              <figure className="flex flex-col items-center gap-4">
                <img
                  src={tourShotPath(locale, step)}
                  alt={t('alt', { title: t(`${step}_title`) })}
                  width={TOUR_SHOT.width}
                  height={TOUR_SHOT.height}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  className="mk-float h-auto w-full max-w-[300px] rounded-[36px] border-[8px] border-[var(--mk-phone)] bg-[var(--mk-phone)]"
                />
                <figcaption className="rounded-full border border-[var(--mk-stone)] bg-[var(--mk-surface)] px-3 py-1 text-[13px] text-[var(--mk-stone)]">
                  {mk('sample_data')}
                </figcaption>
              </figure>
            </li>
          ))}
        </ol>

        <section className="mx-auto max-w-3xl px-5 py-16 text-center md:py-24">
          <h2 className="font-display text-4xl leading-[1.05] text-foreground md:text-6xl">{t('cta_title')}</h2>
          <p className="mt-6 text-lg text-[var(--mk-stone)]">{mk('free_line')}</p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
            <Link href="/start" className="mk-pill mk-pill-primary">{t('cta_start')}</Link>
            <Link href="/install" className="mk-pill mk-pill-outline">{mk('install_pwa')}</Link>
          </div>
          <p className="mx-auto mt-6 max-w-xl text-[15px] text-[var(--mk-stone)]">
            {t('cta_note')}
            {' '}
            {mk('pwa_note')}
          </p>
        </section>
      </main>
      <Footer />
    </>
  );
}
