'use client';

import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/utils/Helpers';

/** A toggleable pill. `aria-pressed` carries the state for assistive tech. */
export function Chip({ selected, onClick, disabled, children }: {
  selected: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'mc-ring inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm',
        'motion-safe:transition-colors disabled:pointer-events-none disabled:opacity-60',
        selected
          ? 'border-transparent bg-[var(--mc-brand)] text-[var(--mc-brand-fg)]'
          : 'border-[var(--mc-border)] bg-[var(--mc-surface)] text-[var(--mc-fg)] hover:border-[var(--mc-border-strong)]',
      )}
    >
      {selected && <Check className="-ml-0.5 size-3.5" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function ChipGroup({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="space-y-2" role="group" aria-label={label}>
      {label && <div className="text-sm font-medium text-[var(--mc-fg)]" aria-hidden="true">{label}</div>}
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
