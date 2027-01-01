import de from '@migraine/locales/de.json';
import en from '@migraine/locales/en.json';
import es from '@migraine/locales/es.json';
import fr from '@migraine/locales/fr.json';
import it_ from '@migraine/locales/it.json';
import pl from '@migraine/locales/pl.json';
import pt from '@migraine/locales/pt.json';
import uk from '@migraine/locales/uk.json';
import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { describe, expect, it } from 'vitest';

import { AiConnectorGuide } from './AiConnectorGuide';

const locales = { de, en, es, fr, it: it_, pl, pt, uk };

describe('AiConnectorGuide', () => {
  it.each(Object.entries(locales))('connects with the server URL alone in %s', (locale, messages) => {
    const t = messages.HelpAiConnector;
    render(
      <NextIntlClientProvider locale={locale} messages={messages}>
        <AiConnectorGuide />
      </NextIntlClientProvider>,
    );

    const details = screen.getByRole('heading', { name: t.details_title }).closest('section')!;

    expect(within(details).getByText('https://www.migraine.club/api/mcp')).toBeInTheDocument();
    expect(within(details).queryByText('LlUMuWLF7MHotG0V')).not.toBeInTheDocument();

    const steps = screen.getByRole('heading', { name: t.steps_title }).closest('section')!;

    expect(within(steps).getAllByRole('listitem')).toHaveLength(4);

    // The client ID stays for assistants that insist on one.
    const trouble = screen.getByRole('heading', { name: t.trouble_title }).closest('section')!;

    expect(within(trouble).getByText(t.trouble_client_id_title)).toBeInTheDocument();
    expect(within(trouble).getByText('LlUMuWLF7MHotG0V')).toBeInTheDocument();
  });

  it('is called the AI connector and explains MCP right below its title', () => {
    render(
      <NextIntlClientProvider locale="en" messages={en}>
        <AiConnectorGuide />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('AI connector')).toBeInTheDocument();
    expect(screen.getByText(/^It works over MCP \(Model Context Protocol\): an open standard/)).toBeInTheDocument();
  });
});
