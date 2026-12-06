import { Fraunces } from 'next/font/google';

import { AppConfig } from '@/utils/AppConfig';

const fraunces = Fraunces({ subsets: ['latin'], display: 'swap' });

// The accent comes from the marketing palette (marketing.css).
const ACCENT = 'var(--mk-action)';

/** Marketing-site logo only (the app keeps templates/Logo). Head profile in a ring, with two calm waves where the pain would be (the PWA icon's motif). */
export const MarketingLogoMark = (props: { className?: string }) => (
  <svg
    className={props.className}
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 32 32"
    fill="none"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="16" cy="16" r="15" stroke="currentColor" strokeWidth="1.4" />
    <path
      d="M10.2 28.5C10.2 24.6 8.6 22.7 8.6 18.4C8.6 12.2 12.7 8.2 17.8 8.2C22.2 8.2 25 11.3 25 14.9L26.4 17.8C26.7 18.4 26.3 18.9 25.7 18.9H25V21.3C25 22.5 24.1 23.2 22.9 23.1L20.9 22.9V28.5"
      stroke="currentColor"
      strokeWidth="1.6"
    />
    <path d="M12 14.2c1.2-1 2.4-1 3.6 0s2.4 1 3.6 0" stroke={ACCENT} strokeWidth="1.6" />
    <path d="M12.6 17.6c1-.6 2-.6 3 0s2 .6 3 0" stroke={ACCENT} strokeWidth="1.6" />
  </svg>
);

export const MarketingLogo = (props: {
  isTextHidden?: boolean;
}) => {
  const [first, ...rest] = AppConfig.name.split(' ');

  return (
    <div className="flex items-center gap-2.5" aria-label={props.isTextHidden ? AppConfig.name : undefined}>
      <MarketingLogoMark className="size-8 shrink-0" />
      {!props.isTextHidden && (
        <span className={`${fraunces.className} text-[22px] leading-none tracking-[-0.01em]`}>
          {first}
          {rest.length > 0 && (
            <>
              {' '}
              <span style={{ color: ACCENT }}>{rest.join(' ')}</span>
            </>
          )}
        </span>
      )}
    </div>
  );
};
