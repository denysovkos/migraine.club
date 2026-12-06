import { AppConfig } from '@/utils/AppConfig';

import { LogoMark } from './LogoMark';

export const Logo = (props: {
  isTextHidden?: boolean;
}) => (
  <div className="flex items-center gap-2 text-xl font-semibold" aria-label={props.isTextHidden ? AppConfig.name : undefined}>
    <LogoMark className="size-8 shrink-0" accent="hsl(var(--primary))" />

    {!props.isTextHidden && AppConfig.name}
  </div>
);
