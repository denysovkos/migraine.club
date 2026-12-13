import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { InstallAppButton } from './InstallAppButton';

// Server-rendered, as the install page is first served: a client render in
// jsdom would warn that <install> is an unknown tag (jsdom has no Web Install
// API).
describe('InstallAppButton', () => {
  it('renders the <install> element with the fallback inside it and no styling yet', () => {
    const html = renderToStaticMarkup(
      <InstallAppButton nativeClassName="mk-pill">
        <a href="#install-steps">See steps</a>
      </InstallAppButton>,
    );

    expect(html).toBe(
      '<install data-testid="install-app"><a href="#install-steps">See steps</a></install>',
    );
  });

  it('installs this site, so it names no other app\'s manifest', () => {
    const html = renderToStaticMarkup(<InstallAppButton>x</InstallAppButton>);

    expect(html).not.toContain('manifest=');
  });
});
