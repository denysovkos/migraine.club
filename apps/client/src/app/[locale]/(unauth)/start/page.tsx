import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { StartEntry } from '@/features/firstEntry/StartEntry';
import { Footer } from '@/templates/Footer';
import { Navbar } from '@/templates/Navbar';
import '../marketing.css';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata(props: Props): Promise<Metadata> {
  const t = await getTranslations({ locale: (await props.params).locale, namespace: 'FirstEntry' });
  return {
    title: t('meta_title'),
    description: t('meta_description'),
    // A form, not content to rank: the home page links to it.
    robots: { index: false, follow: true },
  };
}

export default async function StartPage(props: Props) {
  const { locale } = await props.params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'FirstEntry' });

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-xl px-5 pb-20 pt-8">
        <h1 className="font-display text-4xl leading-tight text-foreground md:text-5xl">{t('start_title')}</h1>
        <p className="mb-8 mt-4 text-lg text-[var(--mk-stone)]">{t('start_text')}</p>
        <StartEntry />
      </main>
      <Footer />
    </>
  );
}
