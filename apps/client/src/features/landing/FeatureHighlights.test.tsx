import de from '@migraine/locales/de.json';
import messages from '@migraine/locales/en.json';
import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { describe, expect, it } from 'vitest';

import { FeatureHighlights } from './FeatureHighlights';

function renderWith(ui: React.ReactElement, locale = 'en', msgs: object = messages) {
  return render(
    <NextIntlClientProvider locale={locale} messages={msgs}>
      {ui}
    </NextIntlClientProvider>,
  );
}

describe('FeatureHighlights', () => {
  it('shows a labelled section with the six recent features', () => {
    renderWith(<FeatureHighlights />);

    const section = screen.getByRole('region', { name: 'Less typing on bad days. Clearer answers on good ones.' });
    const items = within(section).getAllByRole('listitem').filter(li => li.dataset.feature);

    expect(items.map(li => li.dataset.feature)).toEqual(['say_it', 'action_plan', 'did_it_help', 'supply', 'weather', 'calendar']);

    for (const title of [
      'Type it or say it',
      'Your doctor\'s plan, right when you need it',
      'Did it help?',
      'Doses left and a monthly limit',
      'Is weather really your trigger?',
      'Preventive reminders in your calendar',
    ]) {
      expect(within(section).getByRole('heading', { level: 3, name: title })).toBeInTheDocument();
    }
  });

  it('hides the decorative illustrations from screen readers', () => {
    const { container } = renderWith(<FeatureHighlights />);

    const panels = container.querySelectorAll('li[data-feature] > [aria-hidden="true"]');

    expect(panels).toHaveLength(6);
    expect(panels[0]).toHaveTextContent('Migraine since 2 pm, pain 4, took sumatriptan');
  });

  it('links the call to action to sign-up', () => {
    renderWith(<FeatureHighlights />);

    expect(screen.getByRole('link', { name: 'Try it free' })).toHaveAttribute('href', '/sign-up');
  });

  it('only links to the full product tour when asked', () => {
    const { unmount } = renderWith(<FeatureHighlights />);

    expect(screen.queryByRole('link', { name: 'See every feature' })).not.toBeInTheDocument();

    unmount();
    renderWith(<FeatureHighlights showMoreLink />);

    expect(screen.getByRole('link', { name: 'See every feature' })).toHaveAttribute('href', '/product');
  });

  it('uses the given id for the anchor and its heading', () => {
    renderWith(<FeatureHighlights id="whats-new" />);

    const section = screen.getByTestId('feature-highlights');

    expect(section).toHaveAttribute('id', 'whats-new');
    expect(section).toHaveAttribute('aria-labelledby', 'whats-new-title');
  });

  it('renders in another language', () => {
    renderWith(<FeatureHighlights />, 'de', de);

    expect(screen.getByRole('heading', { level: 2, name: 'Weniger Tippen an schlechten Tagen. Klarere Antworten an guten.' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Hat es geholfen?' })).toBeInTheDocument();
  });
});
