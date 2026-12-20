import { useEffect } from 'react';

/**
 * Prints in the light theme: paper is white, so a dim-mode page would print
 * pale text on it. Drops the `dark` class from <html> before printing and puts
 * it back afterwards.
 */
export function useLightThemeForPrint() {
  useEffect(() => {
    const root = document.documentElement;
    let wasDark = false;
    const before = () => {
      wasDark = root.classList.contains('dark');
      if (wasDark) {
        root.classList.remove('dark');
      }
    };
    const after = () => {
      if (wasDark) {
        root.classList.add('dark');
        wasDark = false;
      }
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
      after();
    };
  }, []);
}
