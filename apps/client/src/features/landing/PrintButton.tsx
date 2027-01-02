'use client';

/** Opens the browser's print dialog for the page. */
export function PrintButton({ children }: { children: React.ReactNode }) {
  return (
    <button type="button" className="mk-pill mk-pill-primary" onClick={() => window.print()}>
      {children}
    </button>
  );
}
