import { useTranslations } from 'next-intl';
import Link from 'next/link';

import { TrustBar } from '@/components/TrustBar';
import { AppConfig } from '@/utils/AppConfig';

import { MarketingLogo } from './MarketingLogo';

/** The dark footer band: soft, not pure black, with muted text. */
export const Footer = () => {
  const t = useTranslations('Footer');

  const productLinks = [
    { href: '/product', label: t('product') },
    { href: '/install', label: t('install') },
    { href: '/mcp', label: t('ai_connector') },
  ];
  const clubLinks = [
    { href: '/community', label: t('community') },
    { href: '/blog', label: t('blog') },
  ];
  const legalLinks = [
    { href: '/privacy', label: t('privacy_policy') },
    { href: '/terms', label: t('terms_of_service') },
    { href: '/impressum', label: t('impressum') },
  ];

  return (
    <footer className="bg-[var(--mk-band)] text-[var(--mk-band-ink)]">
      <div className="mx-auto max-w-6xl px-5 pb-12 pt-16 md:pt-20">
        <div className="grid grid-cols-3 gap-x-6 gap-y-10 md:grid-cols-[1.4fr_1fr_1fr_1fr] md:gap-12">
          <div className="col-span-3 space-y-4 md:col-span-1">
            <MarketingLogo />
            <p className="max-w-xs text-[15px] leading-relaxed text-[var(--mk-band-mute)]">{t('tagline')}</p>
          </div>
          {[productLinks, clubLinks, legalLinks].map((group, i) => (
            <ul key={group[0]!.href} className="min-w-0 space-y-3 hyphens-auto break-words text-[15px]" aria-label={i === 2 ? 'Legal' : undefined}>
              {group.map(link => (
                <li key={link.href}>
                  <Link href={link.href} className="text-[var(--mk-band-ink)] opacity-85 transition-opacity hover:opacity-100">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </div>

        <TrustBar className="mt-14 text-[var(--mk-band-mute)] [&>*]:border-[var(--mk-band-line)] [&_a:hover]:text-[var(--mk-band-ink)]" />

        <p className="mt-6 text-[13px] text-[var(--mk-band-mute)]">{t('privacy_note')}</p>

        <div className="mt-10 border-t border-[var(--mk-band-line)] pt-6 text-[13px] text-[var(--mk-band-mute)]">
          {`© ${new Date().getFullYear()} ${AppConfig.name}. `}
          {t('rights')}
        </div>
      </div>
    </footer>
  );
};
