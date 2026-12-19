import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { UnsubscribeView } from '@/features/email/UnsubscribeView';
import { Footer } from '@/templates/Footer';
import { Navbar } from '@/templates/Navbar';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const t = await getTranslations({ locale: (await props.params).locale, namespace: 'Unsubscribe' });
  return { title: t('meta_title'), robots: { index: false, follow: false } };
}

/** The page the unsubscribe link in an email opens. It needs no sign-in. */
const UnsubscribePage = async (props: { params: Promise<{ locale: string }> }) => {
  setRequestLocale((await props.params).locale);
  return (
    <>
      <Navbar />
      <UnsubscribeView />
      <Footer />
    </>
  );
};

export default UnsubscribePage;
