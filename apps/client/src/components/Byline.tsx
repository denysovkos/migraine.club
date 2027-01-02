import { useTranslations } from 'next-intl';

import { formatPostDate } from '@/features/blog/blogFormat';

/** Who wrote a text, who checked it (if anyone has), and when it was published and last revised. */
export function Byline(props: { author: string; reviewer?: string; published: string; updated: string; locale: string }) {
  const t = useTranslations('BlogPage');
  const { author, reviewer, published, updated, locale } = props;

  return (
    <div className="mt-5 text-sm">
      <p lang={locale} className="font-medium text-foreground">{t('by_author', { author })}</p>
      {reviewer && <p lang={locale} className="mt-1 text-foreground">{t('reviewed_by', { reviewer })}</p>}
      <dl lang={locale} className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-muted-foreground">
        {([['published', published], ['updated', updated]] as const).map(([label, date]) => (
          <div key={label} className="flex gap-1.5">
            <dt>{t(label)}</dt>
            {/* The build and the browser may spell a date with different spaces. */}
            <dd><time dateTime={date} suppressHydrationWarning>{formatPostDate(date, locale)}</time></dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
