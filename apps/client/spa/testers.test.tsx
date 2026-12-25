import de from '@migraine/locales/de.json';
import en from '@migraine/locales/en.json';
import uk from '@migraine/locales/uk.json';

import { render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { routes } from './routes';

async function open(path: string) {
  const router = createMemoryRouter(routes(), { initialEntries: [path] });
  await vi.waitFor(() => expect(router.state.initialized).toBe(true), 20_000);
  render(<RouterProvider router={router} />);
  return within(await screen.findByRole('main'));
}

describe('/testers', () => {
  it.each([
    ['/testers', en.Testers, ''],
    ['/de/testers', de.Testers, '/de'],
    ['/uk/testers', uk.Testers, '/uk'],
  ])('%s invites in its own language, to the sign-up and to a first attack without an account', async (path, texts, prefix) => {
    const main = await open(path);

    expect(main.getByRole('heading', { level: 1 })).toHaveTextContent(texts.title);
    expect(main.getByRole('link', { name: texts.cta })).toHaveAttribute('href', `${prefix}/sign-up`);
    expect(main.getByRole('link', { name: texts.cta_try })).toHaveAttribute('href', `${prefix}/start`);
    expect(main.getByRole('link', { name: 'support@migraine.club' })).toHaveAttribute('href', 'mailto:support@migraine.club');
    expect(main.getAllByRole('heading', { level: 3 })).toHaveLength(3);
  }, 30_000);
});
