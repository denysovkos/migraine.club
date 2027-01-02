import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';

import { Footer } from '@/templates/Footer';
import { Navbar } from '@/templates/Navbar';
import { marketingMetadata } from '@/utils/seo';
import { softwareApplicationJsonLd } from '@/utils/siteJsonLd';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata(props: Props): Promise<Metadata> {
  const locale = (await props.params).locale;
  const t = await getTranslations({ locale, namespace: 'FreeTracker' });

  return marketingMetadata({
    locale,
    pathname: '/free-migraine-tracker',
    page: 'free-tracker',
    title: t('meta_title'),
    description: t('meta_description'),
    imageAlt: t('meta_og_alt'),
  });
}

/** What the free app gives you, who pays for it, and what it does not do. */
export default async function FreeTrackerPage(props: Props) {
  const locale = (await props.params).locale;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'FreeTracker' });
  const mk = await getTranslations({ locale, namespace: 'Marketing' });
  const footer = await getTranslations({ locale, namespace: 'Footer' });
  const product = await getTranslations({ locale, namespace: 'ProductPage' });
  const jsonLd = { '@context': 'https://schema.org', ...softwareApplicationJsonLd(product('schema_app_description'), locale) };

  const lists = [
    { title: t('get_title'), items: [t('get_1'), t('get_2'), t('get_3'), t('get_4'), t('get_5')] },
    { title: t('data_title'), items: [t('data_1'), t('data_2'), t('data_3')], link: { href: '/privacy', label: t('data_link') } },
    { title: t('not_title'), items: [t('not_1'), t('not_2'), t('not_3'), t('not_4')] },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Navbar />
      <main>
        <section className="mx-auto max-w-6xl px-5 pb-12 pt-10 md:pb-16 md:pt-16">
          <div className="mk-eyebrow">{t('eyebrow')}</div>
          <h1 className="font-display mt-5 max-w-4xl text-[40px] leading-[1.08] text-foreground sm:text-[52px] md:text-[64px]">{t('title')}</h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[var(--mk-stone)] md:text-xl">{t('text')}</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link href="/start" className="mk-pill mk-pill-primary">{mk('start_free')}</Link>
            <Link href="/tour" className="mk-pill mk-pill-outline">{mk('see_app')}</Link>
            <Link href="/product" className="mk-link">{footer('product')}</Link>
          </div>
        </section>

        <div className="mx-auto grid max-w-7xl gap-5 px-3 md:grid-cols-2 md:px-5">
          {lists.map((list, i) => (
            <section key={list.title} className={`min-w-0 rounded-[32px] px-6 py-10 md:px-10 ${i === 0 ? 'bg-[var(--mk-sage)]' : 'bg-[var(--mk-surface)]'}`}>
              <h2 className="font-display text-3xl leading-[1.15] text-foreground md:text-4xl">{list.title}</h2>
              <ul className="mt-6 space-y-3 border-l-2 border-[var(--mk-action)] pl-5 text-[17px] leading-relaxed text-foreground">
                {list.items.map(item => <li key={item}>{item}</li>)}
              </ul>
              {list.link && <Link href={list.link.href} className="mk-link mt-6">{list.link.label}</Link>}
            </section>
          ))}
          <section className="min-w-0 rounded-[32px] bg-[var(--mk-sage)] px-6 py-10 md:px-10">
            <h2 className="font-display text-3xl leading-[1.15] text-foreground md:text-4xl">{t('pays_title')}</h2>
            <p className="mt-6 text-[17px] leading-relaxed text-foreground">{t('pays_text')}</p>
          </section>
        </div>

        <section className="mx-auto max-w-3xl px-5 py-16 text-center md:py-24">
          <h2 className="font-display text-4xl leading-[1.05] text-foreground md:text-6xl">{t('cta_title')}</h2>
          <p className="mt-6 text-lg text-[var(--mk-stone)]">{mk('free_line')}</p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
            <Link href="/start" className="mk-pill mk-pill-primary">{mk('start_free')}</Link>
            <Link href="/migraine-diary-template" className="mk-link">{footer('diary_template')}</Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
