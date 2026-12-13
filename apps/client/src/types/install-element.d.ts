import 'react';

// The Web Install API's <install> element: a browser-drawn button that
// installs this site's PWA, or the app whose manifest it names. Browsers
// without it render the children instead.
declare module 'react' {
  namespace JSX {
    // eslint-disable-next-line ts/consistent-type-definitions
    interface IntrinsicElements {
      install: React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        manifest?: string;
      };
    }
  }
}
