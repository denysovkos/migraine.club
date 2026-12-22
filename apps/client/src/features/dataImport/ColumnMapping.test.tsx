import type { MappingProposal } from './importApi';
import de from '@migraine/locales/de.json';
import en from '@migraine/locales/en.json';
import es from '@migraine/locales/es.json';
import fr from '@migraine/locales/fr.json';
import it_ from '@migraine/locales/it.json';
import pl from '@migraine/locales/pl.json';
import pt from '@migraine/locales/pt.json';
import uk from '@migraine/locales/uk.json';
import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import { ColumnMapping } from './ColumnMapping';

const locales = { de, en, es, fr, it: it_, pl, pt, uk };

const proposal = (over: Partial<MappingProposal> = {}): MappingProposal => ({
  fields: { started: 0, lasted: 1, painLevel: 2, symptoms: 3 },
  dateOrder: 'dmy',
  headers: ['Iniciado', 'Duró', 'Intensidad del dolor', 'Síntomas', ''],
  dateOptions: [],
  example: { values: ['13/2/26 14:30', '05h 10m', '7', 'Náuseas', 'x'], started: '2026-02-13T14:30', lastedMinutes: 310, painLevel: 7 },
  ...over,
});

function show(mapping: MappingProposal, locale: keyof typeof locales = 'en') {
  const props = { onChange: vi.fn(), onNext: vi.fn(), onCancel: vi.fn() };
  render(
    <NextIntlClientProvider locale={locale} messages={locales[locale]}>
      <ColumnMapping mapping={mapping} busy={false} {...props} />
    </NextIntlClientProvider>,
  );
  return props;
}

const next = () => screen.getByRole('button', { name: 'Next' });

describe('ColumnMapping', () => {
  it('shows one attack with its columns filled in, ready to go on', () => {
    const { onNext } = show(proposal());

    expect(screen.getByText(/February 13, 2026 at 2:30/)).toBeInTheDocument();
    expect(screen.getByText('5 h 10 min')).toBeInTheDocument();
    expect(screen.getByText('7 out of 10')).toBeInTheDocument();
    expect(screen.getByLabelText('Start')).toHaveDisplayValue('Iniciado');

    fireEvent.click(next());

    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it.each(Object.keys(locales) as Array<keyof typeof locales>)('has its texts in %s', (locale) => {
    show(proposal({ dateOptions: [{ order: 'dmy', date: '2026-03-02T14:30' }, { order: 'mdy', date: '2026-02-03T14:30' }] }), locale);

    expect(screen.getByRole('heading', { name: locales[locale].DataImport.map_title })).toBeInTheDocument();
    expect(screen.getByText(locales[locale].DataImport.map_which_date)).toBeInTheDocument();
  });

  it('swaps two fields when one takes the column of the other', () => {
    const { onChange } = show(proposal());
    fireEvent.change(screen.getByLabelText('Pain'), { target: { value: '3' } });

    expect(onChange).toHaveBeenCalledWith({ fields: { started: 0, lasted: 1, painLevel: 3, symptoms: 2 }, dateOrder: 'dmy' });
  });

  it('can leave out an optional field, but not the start or the pain', () => {
    const { onChange } = show(proposal());
    fireEvent.change(screen.getByLabelText('Duration'), { target: { value: '' } });

    expect(onChange).toHaveBeenCalledWith({ fields: { started: 0, painLevel: 2, symptoms: 3 }, dateOrder: 'dmy' });
    expect([...(screen.getByLabelText('Pain') as HTMLSelectElement).options].map(o => o.value)).not.toContain('');
  });

  it('works out the date order again for another date column', () => {
    const { onChange } = show(proposal());
    fireEvent.change(screen.getByLabelText('Start'), { target: { value: '4' } });

    expect(onChange).toHaveBeenCalledWith({ fields: { started: 4, lasted: 1, painLevel: 2, symptoms: 3 }, dateOrder: '' });
  });

  it.each([
    ['the start', { started: null }],
    ['the pain', { painLevel: null }],
    ['the duration', { lastedMinutes: null }],
  ])('does not go on while it cannot read %s', (_name, broken) => {
    const base = proposal();
    show({ ...base, example: { ...base.example, ...broken } });

    expect(screen.getByText('We can\'t read this. Choose another column.')).toBeInTheDocument();
    expect(next()).toBeDisabled();
  });

  it('asks which date is right when both readings fit', () => {
    const base = proposal();
    const { onChange } = show({
      ...base,
      dateOptions: [{ order: 'dmy', date: '2026-03-02T14:30' }, { order: 'mdy', date: '2026-02-03T14:30' }],
      example: { ...base.example, values: ['2/3/26 14:30', ...base.example.values.slice(1)], started: '2026-03-02T14:30' },
    });

    expect(next()).toBeDisabled();
    expect(screen.getByText('2/3/26 14:30')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: /March 2, 2026/ }));

    expect(onChange).toHaveBeenCalledWith({ fields: base.fields, dateOrder: 'dmy' });
    expect(next()).toBeEnabled();
  });
});
