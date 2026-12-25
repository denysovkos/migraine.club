import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';

import { Footer } from '@/templates/Footer';
import { Navbar } from '@/templates/Navbar';
import { getLocalizedPathname, marketingMetadata } from '@/utils/seo';
import '../marketing.css';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale } = await props.params;
  const [t, home] = await Promise.all([
    getTranslations({ locale, namespace: 'Testers' }),
    getTranslations({ locale, namespace: 'Index' }),
  ]);
  return {
    // The card is what people see when the link is shared in a group.
    ...marketingMetadata({
      locale,
      pathname: '/testers',
      page: 'home',
      title: t('meta_title'),
      description: t('meta_description'),
      imageAlt: home('meta_og_alt'),
    }),
    // An invitation passed on by link, for as long as testers are wanted.
    robots: { index: false, follow: true },
  };
}

function email(chunks: ReactNode) {
  return <a href="mailto:support@migraine.club" className="break-words underline underline-offset-4">{chunks}</a>;
}

/**
 * The invitation for the four-week trial. Links to it carry
 * `?utm_source=…`, which the sign-up stores (libs/signupSource.ts), so its
 * links have to stay client-side navigations.
 */
export default async function TestersPage(props: Props) {
  const { locale } = await props.params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'Testers' });

  const steps = [
    { title: t('step1_title'), text: t('step1_text') },
    { title: t('step2_title'), text: t('step2_text') },
    { title: t('step3_title'), text: t.rich('step3_text', { email }) },
  ];

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-2xl px-5 pb-20 pt-8 md:pt-14">
        <div className="mk-eyebrow">{t('eyebrow')}</div>
        <h1 className="font-display mt-4 text-4xl leading-tight text-foreground md:text-5xl">{t('title')}</h1>
        <p className="mt-5 text-lg leading-relaxed text-[var(--mk-stone)]">{t('text')}</p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={getLocalizedPathname(locale, '/sign-up')} className="mk-pill mk-pill-primary">{t('cta')}</Link>
          <Link href={getLocalizedPathname(locale, '/start')} className="mk-pill mk-pill-outline">{t('cta_try')}</Link>
        </div>
        <p className="mt-4 text-sm text-[var(--mk-ash)]">{t('cta_note')}</p>

        <h2 className="font-display mt-16 text-3xl text-foreground">{t('steps_title')}</h2>
        <ol className="mt-6 divide-y divide-border border-y border-border">
          {steps.map((step, i) => (
            <li key={step.title} className="flex gap-5 py-6">
              <span aria-hidden="true" className="font-display w-4 shrink-0 text-2xl text-[var(--mk-highlight)]">{i + 1}</span>
              <div className="min-w-0">
                <h3 className="text-lg font-medium text-foreground">{step.title}</h3>
                <p className="mt-1 leading-relaxed text-[var(--mk-stone)]">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>

        <h2 className="font-display mt-14 text-3xl text-foreground">{t('know_title')}</h2>
        <ul className="mt-5 list-disc space-y-3 pl-5 leading-relaxed text-[var(--mk-stone)]">
          {[t('know_1'), t('know_2'), t('know_3'), t('know_4')].map(item => <li key={item}>{item}</li>)}
        </ul>
      </main>
      <Footer />
    </>
  );
}
