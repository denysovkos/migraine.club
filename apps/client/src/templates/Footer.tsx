import { useTranslations } from 'next-intl';
import Link from 'next/link';

import { TrustBar } from '@/components/TrustBar';
import { AppConfig } from '@/utils/AppConfig';

import { Logo } from './Logo';

/** The near-black footer band from DESIGN.md: white wordmark, mute secondary text. */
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
  ];

  return (
    <footer className="bg-[#19191c] text-white">
      <div className="mx-auto max-w-6xl px-5 pb-12 pt-16 md:pt-20">
        <div className="grid gap-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="space-y-4">
            <Logo />
            <p className="max-w-xs text-[15px] leading-relaxed text-[#a8a5a0]">{t('tagline')}</p>
          </div>
          {[productLinks, clubLinks, legalLinks].map((group, i) => (
            <ul key={group[0]!.href} className="space-y-3 text-[15px]" aria-label={i === 2 ? 'Legal' : undefined}>
              {group.map(link => (
                <li key={link.href}>
                  <Link href={link.href} className="text-white/85 transition-colors hover:text-white">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </div>

        <TrustBar className="mt-14 text-[#a8a5a0] [&>*]:border-white/15 [&_a:hover]:text-white" />

        <p className="mt-6 text-[13px] text-[#a8a5a0]">{t('privacy_note')}</p>

        <div className="mt-10 border-t border-white/10 pt-6 text-[13px] text-[#a8a5a0]">
          {`© ${new Date().getFullYear()} ${AppConfig.name}. `}
          {t('rights')}
        </div>
      </div>
    </footer>
  );
};
