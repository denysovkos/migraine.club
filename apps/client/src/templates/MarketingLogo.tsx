import { Fraunces } from 'next/font/google';

import { AppConfig } from '@/utils/AppConfig';

import { LogoMark } from './LogoMark';

const fraunces = Fraunces({ subsets: ['latin'], display: 'swap' });

// The accent comes from the marketing palette (marketing.css). A dark band
// sets --mk-logo-accent, because the action green is too dim on it.
const ACCENT = 'var(--mk-logo-accent, var(--mk-action))';

export const MarketingLogo = (props: {
  isTextHidden?: boolean;
}) => {
  const [first, ...rest] = AppConfig.name.split(' ');

  return (
    <div className="flex items-center gap-2.5" aria-label={props.isTextHidden ? AppConfig.name : undefined}>
      <LogoMark className="size-8 shrink-0" accent={ACCENT} />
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
