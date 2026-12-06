import type { ClerkProvider } from '@clerk/nextjs';
import type { ComponentProps } from 'react';

type ClerkAppearance = NonNullable<ComponentProps<typeof ClerkProvider>['appearance']>;

/**
 * The look of every Clerk component, set once on ClerkProvider.
 *
 * - cssLayerName puts Clerk's styles in the `clerk` layer, which
 *   styles/global.css orders before Tailwind's utilities. Without it Clerk's
 *   unlayered styles win over every class passed in `appearance.elements`
 *   (Tailwind v4 keeps its utilities in a layer).
 * - The colours are the app's own CSS variables, so Clerk follows the calm
 *   palette and switches with dark mode.
 */
export const clerkAppearance = {
  cssLayerName: 'clerk',
  variables: {
    colorPrimary: 'hsl(var(--primary))',
    colorPrimaryForeground: 'hsl(var(--primary-foreground))',
    colorBackground: 'hsl(var(--card))',
    colorForeground: 'hsl(var(--foreground))',
    colorMuted: 'hsl(var(--muted))',
    colorMutedForeground: 'hsl(var(--muted-foreground))',
    colorNeutral: 'hsl(var(--foreground))',
    colorInput: 'hsl(var(--background))',
    colorInputForeground: 'hsl(var(--foreground))',
    colorBorder: 'hsl(var(--border))',
    colorRing: 'hsl(var(--ring))',
    colorDanger: 'hsl(var(--destructive))',
    borderRadius: 'var(--radius)',
    fontFamily: 'inherit',
  },
} satisfies ClerkAppearance;
