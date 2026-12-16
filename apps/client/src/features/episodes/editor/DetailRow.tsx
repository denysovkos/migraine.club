'use client';

import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useId } from 'react';
import { cn } from '@/utils/Helpers';

export type DetailRowProps = {
  icon: LucideIcon;
  label: string;
  /** What is recorded so far; falls back to the placeholder when empty. */
  summary?: ReactNode;
  placeholder: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  testId?: string;
};

/**
 * One line of the attack editor: an icon, a label and a summary of what is
 * recorded. Tapping it opens the controls in place, so the page stays a
 * short list until the user wants a detail.
 */
export function DetailRow({ icon: Icon, label, summary, placeholder, open, onToggle, children, testId }: DetailRowProps) {
  const id = useId();
  const hasSummary = summary !== undefined && summary !== null && summary !== '';
  return (
    <div className="border-b border-[var(--mc-border)] last:border-b-0" data-testid={testId}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-summary`}
        onClick={onToggle}
        className="mc-ring -mx-2 flex min-h-16 w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-3 text-left hover:bg-[var(--mc-bg-subtle)]/60"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--mc-bg-subtle)] text-[var(--mc-fg-muted)]" aria-hidden="true">
          <Icon className="size-[18px]" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span id={`${id}-label`} className="block text-[15px] font-medium text-[var(--mc-fg)]">{label}</span>
          <span
            id={`${id}-summary`}
            className={cn('line-clamp-2 text-sm', hasSummary ? 'text-[var(--mc-fg-muted)]' : 'text-[var(--mc-fg-faint)]')}
          >
            {hasSummary ? summary : placeholder}
          </span>
        </span>
        <ChevronDown
          className={cn('size-5 shrink-0 text-[var(--mc-fg-faint)] motion-safe:transition-transform motion-safe:duration-200', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div id={`${id}-panel`} role="region" aria-labelledby={`${id}-label`} className="pb-5 pt-1 sm:pl-12">
          {children}
        </div>
      )}
    </div>
  );
}
