import de from '@migraine/locales/de.json';
import en from '@migraine/locales/en.json';
import { render, screen } from '@testing-library/react';

import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';

import { ProjectNotice } from './ProjectNotice';

describe('ProjectNotice', () => {
  it.each([['en', en, /please do not use it/], ['de', de, /nutze es bitte nicht/]] as const)('says in %s who runs it and who should not use it', (locale, messages, leave) => {
    render(
      <NextIntlClientProvider locale={locale} messages={messages}>
        <ProjectNotice />
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('complementary')).toHaveTextContent(leave);

    const hrefs = screen.getAllByRole('link').map(a => a.getAttribute('href'));

    expect(hrefs).toEqual(['/impressum', 'https://github.com/denysovkos/migraine.club']);
  });
});
