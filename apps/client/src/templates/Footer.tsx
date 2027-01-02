import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';

import { LocaleLink } from '@/components/LocaleLink';
import { TrustBar } from '@/components/TrustBar';
import { LEGAL_LINKS } from '@/features/legal/operator';
import { useToday } from '@/hooks/useToday';
import { AppConfig } from '@/utils/AppConfig';

import { MarketingLogo } from './MarketingLogo';

/**
 * The dark footer band: soft, not pure black, with muted text. `languages`
 * links the page's other language versions; pages without any (a blog post in
 * one language, the 404 page) turn it off.
 */
export const Footer = ({ languages = true }: { languages?: boolean }) => {
  const t = useTranslations('Footer');
  const locale = useLocale();
  const today = useToday();

  const groups = [
    {
      heading: t('product_heading'),
      links: [
        { href: '/tour', label: t('see_app') },
        { href: '/product', label: t('product') },
        { href: '/install', label: t('install') },
        { href: '/mcp', label: t('ai_connector') },
        { href: '/free-migraine-tracker', label: t('free_tracker') },
        { href: '/neurology-appointment-checklist', label: t('appointment_checklist') },
        { href: '/migraine-diary-template', label: t('diary_template') },
      ],
    },
    {
      heading: t('community_heading'),
      links: [
        { href: '/blog', label: t('blog') },
        { href: LEGAL_LINKS.reddit, label: t('community') },
      ],
    },
    {
      heading: t('legal_heading'),
      links: [
        { href: '/privacy', label: t('privacy_policy') },
        { href: '/terms', label: t('terms_of_service') },
        { href: '/impressum', label: t('impressum') },
      ],
    },
  ];

  return (
    <footer data-sticky-hide className="bg-[var(--mk-band)] text-[var(--mk-band-ink)] [--mk-logo-accent:var(--mk-deep-accent)]">
      <div className="mx-auto max-w-6xl px-5 pb-12 pt-16 md:pt-20">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-[1.4fr_1fr_1fr_1fr] md:gap-12">
          <div className="col-span-2 space-y-4 md:col-span-1">
            <MarketingLogo />
            <p className="max-w-xs text-[15px] leading-relaxed text-[var(--mk-band-mute)]">{t('tagline')}</p>
          </div>
          {groups.map(group => (
            <div key={group.heading} className="min-w-0 hyphens-auto break-words text-[15px]">
              <h2 className="font-semibold">{group.heading}</h2>
              <ul className="mt-4 space-y-3">
                {group.links.map(link => (
                  <li key={link.href}>
                    <Link href={link.href} className="text-[var(--mk-band-ink)] underline-offset-4 hover:underline">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {languages && (
          <nav aria-label={t('languages')} className="mt-14 text-[15px]">
            <ul className="flex flex-wrap gap-x-6 gap-y-3">
              {AppConfig.locales.map(({ id, name }) => (
                <li key={id}>
                  <LocaleLink
                    locale={id}
                    aria-current={id === locale ? 'true' : undefined}
                    className="text-[var(--mk-band-mute)] underline-offset-4 hover:text-[var(--mk-band-ink)] hover:underline aria-[current]:text-[var(--mk-band-ink)]"
                  >
                    {name}
                  </LocaleLink>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <TrustBar className="mt-14 text-[var(--mk-band-mute)] [&>*]:border-[var(--mk-band-line)] [&_a:hover]:text-[var(--mk-band-ink)]" />

        <p className="mt-6 text-[13px] text-[var(--mk-band-mute)]">{t('privacy_note')}</p>

        <div className="mt-10 border-t border-[var(--mk-band-line)] pt-6 text-[13px] text-[var(--mk-band-mute)]">
          {`© ${today.getFullYear()} ${AppConfig.name}. `}
          {t('rights')}
        </div>
      </div>
    </footer>
  );
};
