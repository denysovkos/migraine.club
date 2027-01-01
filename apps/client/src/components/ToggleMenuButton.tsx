import type { ForwardedRef } from 'react';

import type { ButtonProps } from '@/components/ui/button';
import { forwardRef } from 'react';

import { Button } from '@/components/ui/button';

/**
 * A toggle button to show/hide component in small screen.
 * @component
 * @params props - Component props. Anything else a button takes (aria-expanded,
 * aria-controls, what a dropdown trigger passes down) goes to the button.
 * @params props.label - What the button does, for screen readers.
 * @params props.onClick - Function to run when the button is clicked.
 */
const ToggleMenuButtonInternal = (
  { label, ...props }: Omit<ButtonProps, 'aria-label'> & { label: string },
  ref?: ForwardedRef<HTMLButtonElement>,
) => (
  <Button
    className="p-2 focus-visible:ring-offset-0"
    variant="ghost"
    ref={ref}
    {...props}
    aria-label={label}
  >
    <svg
      aria-hidden="true"
      className="size-6 stroke-current"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      strokeWidth="1.5"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M0 0h24v24H0z" stroke="none" />
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  </Button>
);

const ToggleMenuButton = forwardRef(ToggleMenuButtonInternal);

export { ToggleMenuButton };
