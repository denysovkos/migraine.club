'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRef } from 'react';

import { ToggleMenuButton } from '@/components/ToggleMenuButton';
import { useMenu } from '@/hooks/UseMenu';
import { cn } from '@/utils/Helpers';

export const CenteredMenu = (props: {
  logo: React.ReactNode;
  children: React.ReactNode;
  rightMenu: React.ReactNode;
}) => {
  const t = useTranslations('Navbar');
  const { showMenu, handleToggleMenu, handleClose } = useMenu();
  const toggleRef = useRef<HTMLButtonElement>(null);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && showMenu) {
      handleClose();
      toggleRef.current?.focus();
    }
  };

  const navClass = cn('max-lg:w-full max-lg:bg-muted max-lg:p-5', {
    'max-lg:hidden': !showMenu,
  });

  return (
    // Escape closes the open menu from anywhere inside it.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div className="flex flex-wrap items-center justify-between" onKeyDown={handleKeyDown}>
      <Link href="/">{props.logo}</Link>

      <div className="lg:hidden">
        <ToggleMenuButton
          ref={toggleRef}
          onClick={handleToggleMenu}
          label={showMenu ? t('menu_close') : t('menu_open')}
          aria-expanded={showMenu}
          aria-controls="site-menu"
        />
      </div>

      <nav id="site-menu" aria-label={t('main_nav')} className={cn('rounded-t max-lg:mt-2', navClass)}>
        <ul className="flex gap-x-8 gap-y-1 text-[15px] text-[var(--mk-stone)] max-lg:flex-col max-lg:text-lg [&_a:hover]:underline [&_a]:underline-offset-4 max-lg:[&_a]:inline-block max-lg:[&_a]:w-full max-lg:[&_a]:py-1.5">
          {props.children}
        </ul>
      </nav>

      <div
        className={cn(
          'rounded-b max-lg:border-t max-lg:border-border',
          navClass,
        )}
      >
        <ul className="flex flex-row items-center gap-x-2 text-[15px] text-[var(--mk-stone)]">
          {props.rightMenu}
        </ul>
      </div>
    </div>
  );
};
