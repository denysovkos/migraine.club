import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';

import { Byline } from '@/components/Byline';
import { diaryTemplatePath } from '@/features/diaryTemplate/diaryTemplatePath';
import { CONTENT_AUTHOR, PAGE_DATES } from '@/features/landing/contentInfo';
import { Footer } from '@/templates/Footer';
import { Navbar } from '@/templates/Navbar';
import { jsonLdHtml } from '@/utils/jsonLd';
import { marketingMetadata } from '@/utils/seo';
import { articleJsonLd } from '@/utils/siteJsonLd';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata(props: Props): Promise<Metadata> {
  const locale = (await props.params).locale;
  const t = await getTranslations({ locale, namespace: 'DiaryTemplate' });

  return marketingMetadata({
    locale,
    pathname: '/migraine-diary-template',
    page: 'diary-template',
    title: t('meta_title'),
    description: t('meta_description'),
    imageAlt: t('meta_og_alt'),
  });
}

/** The printable diary as a PDF, and what each of its columns is for. */
export default async function DiaryTemplatePage(props: Props) {
  const locale = (await props.params).locale;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'DiaryTemplate' });
  const mk = await getTranslations({ locale, namespace: 'Marketing' });
  const footer = await getTranslations({ locale, namespace: 'Footer' });

  const jsonLd = articleJsonLd({ locale, pathname: '/migraine-diary-template', page: 'diary-template', headline: t('title'), description: t('meta_description') });

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(jsonLd) }} />
      <Navbar />
      <main>
        <section className="mx-auto max-w-6xl px-5 pb-12 pt-10 md:pb-16 md:pt-16">
          <div className="mk-eyebrow">{t('eyebrow')}</div>
          <h1 className="font-display mt-5 max-w-4xl text-[40px] leading-[1.08] text-foreground sm:text-[52px] md:text-[64px]">{t('title')}</h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[var(--mk-stone)] md:text-xl">{t('text')}</p>
          <Byline author={CONTENT_AUTHOR.name} reviewer={CONTENT_AUTHOR.reviewer} {...PAGE_DATES['/migraine-diary-template']} locale={locale} />
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
            <a href={diaryTemplatePath(locale)} download className="mk-pill mk-pill-primary">{t('download')}</a>
            <span className="text-[15px] text-[var(--mk-stone)]">{t('download_note')}</span>
          </div>
        </section>

        <div className="mx-auto grid max-w-7xl gap-5 px-3 md:grid-cols-2 md:px-5">
          <section className="min-w-0 rounded-[32px] bg-[var(--mk-sage)] px-6 py-10 md:row-span-2 md:px-10">
            <h2 className="font-display text-3xl leading-[1.15] text-foreground md:text-4xl">{t('columns_title')}</h2>
            <ul className="mt-6 space-y-4 border-l-2 border-[var(--mk-action)] pl-5 text-[17px] leading-relaxed text-foreground">
              {[t('columns_1'), t('columns_2'), t('columns_3'), t('columns_4'), t('columns_5')].map(item => <li key={item}>{item}</li>)}
            </ul>
          </section>
          {[
            { title: t('free_title'), text: t('free_text') },
            { title: t('attack_title'), text: t('attack_text') },
          ].map(block => (
            <section key={block.title} className="min-w-0 rounded-[32px] bg-[var(--mk-surface)] px-6 py-10 md:px-10">
              <h2 className="font-display text-3xl leading-[1.15] text-foreground md:text-4xl">{block.title}</h2>
              <p className="mt-6 text-[17px] leading-relaxed text-foreground">{block.text}</p>
            </section>
          ))}
        </div>

        <section className="mx-auto max-w-3xl px-5 py-16 text-center md:py-24">
          <h2 className="font-display text-4xl leading-[1.05] text-foreground md:text-6xl">{t('cta_title')}</h2>
          <p className="mt-6 text-lg text-[var(--mk-stone)]">{mk('free_line')}</p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
            <Link href="/start" className="mk-pill mk-pill-primary">{mk('start_free')}</Link>
            <Link href="/tour" className="mk-pill mk-pill-outline">{mk('see_app')}</Link>
            <Link href="/product" className="mk-link">{footer('product')}</Link>
            <Link href="/neurology-appointment-checklist" className="mk-link">{footer('appointment_checklist')}</Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
