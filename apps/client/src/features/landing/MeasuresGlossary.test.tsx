import messages from '@migraine/locales/en.json';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';

import { MeasuresGlossary } from './MeasuresGlossary';

describe('MeasuresGlossary', () => {
  it('keeps every acronym and explains it in visible text beside it', () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <MeasuresGlossary />
      </NextIntlClientProvider>,
    );

    for (const [term, meaning] of Object.entries({
      'HIT-6': 'Headache Impact Test',
      'MIDAS': 'Migraine Disability Assessment',
      'MSQ-21': 'Migraine-Specific Quality of Life',
      'ICHD-3': 'International Classification of Headache Disorders',
      'AMF': 'American Migraine Foundation',
    })) {
      const definition = screen.getByText(new RegExp(`^${meaning}`));

      expect(definition.previousElementSibling).toHaveTextContent(term);
      expect(screen.getByRole('link', { name: term })).toHaveAttribute('href', expect.stringMatching(/^https:/));
    }
  });
});
