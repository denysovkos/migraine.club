'use client';

import type { ReactNode } from 'react';
import { useSyncExternalStore } from 'react';

import { supportsInstallElement } from './supportsInstallElement';

const subscribe = () => () => {};

/**
 * The browser's own install button (the Web Install API's `<install>`
 * element: Edge, and Chrome 158+). It installs this site's PWA from its
 * manifest, with no permission prompt. Browsers without the element ignore
 * the tag and show `children` instead, so pass the manual fallback there.
 *
 * `nativeClassName` styles the browser's button. It is added only where the
 * element is supported, so it never wraps the fallback (server render: off).
 */
export const InstallAppButton = (props: { nativeClassName?: string; children: ReactNode }) => {
  const native = useSyncExternalStore(subscribe, () => supportsInstallElement(), () => false);

  return (
    <install className={native ? props.nativeClassName : undefined} data-testid="install-app">
      {props.children}
    </install>
  );
};
