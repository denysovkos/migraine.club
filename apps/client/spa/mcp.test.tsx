import uk from '@migraine/locales/uk.json';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';

import { describe, expect, it, vi } from 'vitest';

import { routes } from './routes';

describe('/mcp', () => {
  it('describes to search engines the four steps the guide shows', async () => {
    const router = createMemoryRouter(routes(), { initialEntries: ['/uk/mcp'] });
    await vi.waitFor(() => expect(router.state.initialized).toBe(true), 20_000);
    const { container } = render(<RouterProvider router={router} />);
    const howTo = [...container.querySelectorAll('script[type="application/ld+json"]')]
      .map(script => JSON.parse(script.textContent!))
      .find(data => data['@type'] === 'HowTo');
    const t = uk.HelpAiConnector;

    expect(howTo.name).toBe(t.title);

    expect(howTo.step.map((s: { name: string; text: string }) => [s.name, s.text])).toEqual([
      [t.step1_title, t.step1_body],
      [t.step2_title, t.step2_body],
      [t.step3_title, t.step3_body],
      [t.step4_title, t.step4_body],
    ]);
  }, 30_000);
});
