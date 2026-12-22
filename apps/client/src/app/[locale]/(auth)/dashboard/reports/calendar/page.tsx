import { getTranslations } from 'next-intl/server';

import { HeadacheCalendarView } from '@/features/reports/calendar/HeadacheCalendarView';

export async function generateMetadata(props: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations({ locale: (await props.params).locale, namespace: 'HeadacheCalendar' });
  return { title: t('title') };
}

export default function HeadacheCalendarPage() {
  return <HeadacheCalendarView />;
}
