import { getTranslations } from 'next-intl/server';

import { SignUpForm } from '@/features/auth/SignForms';
import { ProjectNotice } from '@/features/legal/ProjectNotice';
import { getI18nPath } from '@/utils/Helpers';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata(props: Props) {
  const params = await props.params;

  const {
    locale,
  } = params;

  const t = await getTranslations({
    locale,
    namespace: 'SignUp',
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

export default async function SignUpPage(props: Props) {
  const params = await props.params;

  const {
    locale,
  } = params;

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-6 px-4 py-8">
      <ProjectNotice />
      <SignUpForm path={getI18nPath('/sign-up', locale)} />
    </div>
  );
}
