import { getTranslations } from 'next-intl/server';

import { SignInForm } from '@/features/auth/SignForms';
import { getI18nPath } from '@/utils/Helpers';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }) {
  const { locale } = await props.params;
  const t = await getTranslations({
    locale,
    namespace: 'SignIn',
  });

  return {
    title: t('meta_title'),
    description: t('meta_description'),
    robots: {
      index: false,
      follow: false,
    },
  };
}

const SignInPage = async (props: { params: Promise<{ locale: string }> }) => {
  const { locale } = await props.params;
  return <SignInForm path={getI18nPath('/sign-in', locale)} />;
};

export default SignInPage;
