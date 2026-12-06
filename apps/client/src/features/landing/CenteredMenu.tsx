'use client';

import Link from 'next/link';

import { ToggleMenuButton } from '@/components/ToggleMenuButton';
import { useMenu } from '@/hooks/UseMenu';
import { cn } from '@/utils/Helpers';

export const CenteredMenu = (props: {
  logo: React.ReactNode;
  children: React.ReactNode;
  rightMenu: React.ReactNode;
}) => {
  const { showMenu, handleToggleMenu } = useMenu();

  const navClass = cn('max-lg:w-full max-lg:bg-muted max-lg:p-5', {
    'max-lg:hidden': !showMenu,
  });

  return (
    <div className="flex flex-wrap items-center justify-between">
      <Link href="/">{props.logo}</Link>

      <div className="lg:hidden [&_button:hover]:opacity-100 [&_button]:opacity-60">
        <ToggleMenuButton onClick={handleToggleMenu} />
      </div>

      <nav className={cn('rounded-t max-lg:mt-2', navClass)}>
        <ul className="flex gap-x-8 gap-y-1 text-[15px] text-[var(--mk-stone)] max-lg:flex-col max-lg:text-lg [&_a:hover]:opacity-100 [&_a]:opacity-75 max-lg:[&_a]:inline-block max-lg:[&_a]:w-full">
          {props.children}
        </ul>
      </nav>

      <div
        className={cn(
          'rounded-b max-lg:border-t max-lg:border-border',
          navClass,
        )}
      >
        <ul className="flex flex-row items-center gap-x-2 text-[15px] text-[var(--mk-stone)] [&_li[data-fade]:hover]:opacity-100 [&_li[data-fade]]:opacity-60">
          {props.rightMenu}
        </ul>
      </div>
    </div>
  );
};
