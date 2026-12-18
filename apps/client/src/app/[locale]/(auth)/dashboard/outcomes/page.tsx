import { BarChart3 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { TitleBar } from '@/features/dashboard/TitleBar';
import { OutcomesView } from '@/features/outcomes/OutcomesView';

export default function OutcomesPage() {
  const t = useTranslations('Outcomes');

  return (
    <>
      <TitleBar
        title={(
          <span className="flex items-center gap-2">
            <BarChart3 className="size-6" />
            {t('title')}
          </span>
        )}
        description={t('description')}
      />
      <OutcomesView />
    </>
  );
}
