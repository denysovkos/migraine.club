import en from '@migraine/locales/en.json';
import fr from '@migraine/locales/fr.json';
import uk from '@migraine/locales/uk.json';
import { render, screen, within } from '@testing-library/react';
import { createTranslator } from 'use-intl/core';
import { describe, expect, it, vi } from 'vitest';

import { OPERATOR } from './operator';
import { IMPRESSUM_SECTIONS, legalKeys, PRIVACY_SECTIONS, TERMS_SECTIONS } from './sections';

vi.mock('@/templates/Navbar', () => ({ Navbar: () => null }));
vi.mock('@/templates/Footer', () => ({ Footer: () => null }));

const { LegalDocument } = await import('./LegalDocument');

const locales = { en, fr, uk } as Record<string, { Legal: Record<string, string> }>;
const used = [...legalKeys('privacy', PRIVACY_SECTIONS), ...legalKeys('terms', TERMS_SECTIONS), ...legalKeys('impressum', IMPRESSUM_SECTIONS)];
const tags = ['b', 'repo', 'license', 'email', 'privacy', 'terms', 'impressum', 'mcp', 'community', 'authorities', 'reddit', 'blog'];

function translator(locale: string) {
  return createTranslator({ locale, messages: locales[locale] as never, namespace: 'Legal' as never }) as never;
}

describe('legal pages', () => {
  it.each(Object.keys(locales))('%s has every string the pages read, and no others', (locale) => {
    const keys = Object.keys(locales[locale]!.Legal);

    expect(used.filter(k => !keys.includes(k))).toEqual([]);
    expect(keys.filter(k => !used.includes(k))).toEqual([]);
  });

  it.each(Object.keys(locales))('%s uses only the rich-text tags the page defines', (locale) => {
    for (const text of Object.values(locales[locale]!.Legal)) {
      for (const [, tag] of text.matchAll(/<(\w+)>/g)) {
        expect(tags).toContain(tag);
      }
    }
  });

  it('says plainly that it is not medical advice, and to call emergency services', () => {
    render(<LegalDocument t={translator('en')} doc="terms" sections={TERMS_SECTIONS} />);
    const medical = document.getElementById('medical')!;

    expect(within(medical).getByText(/does not give medical advice/)).toBeInTheDocument();
    expect(within(medical).getByText(/call your local emergency number/)).toBeInTheDocument();
  });

  it('links the source code and its license', () => {
    render(<LegalDocument t={translator('en')} doc="terms" sections={TERMS_SECTIONS} />);

    expect(screen.getByRole('link', { name: 'public repository' })).toHaveAttribute('href', 'https://github.com/denysovkos/migraine.club');
    expect(screen.getByRole('link', { name: 'MIT License' })).toHaveAttribute('href', expect.stringContaining('/LICENSE'));
  });

  it.each([['privacy', PRIVACY_SECTIONS, 'controller'], ['terms', TERMS_SECTIONS, 'about'], ['impressum', IMPRESSUM_SECTIONS, 'operator']] as const)('shows the project with a full postal address in the %s page', (doc, sections, id) => {
    render(<LegalDocument t={translator('en')} doc={doc} sections={sections} />);
    const address = document.getElementById(id)!.querySelector('address')!;

    for (const line of ['Migraine Club', 'c/o Adressgeber #2514', 'An der Alten Ziegelei 38', '48157 Münster', 'Deutschland / Germany', 'support@migraine.club']) {
      expect(within(address).getByText(line)).toBeInTheDocument();
    }
  });

  it('says which language counts in the terms, but not in the Impressum', () => {
    const notice = en.Legal.translation_notice;
    const { unmount } = render(<LegalDocument t={translator('en')} doc="terms" sections={TERMS_SECTIONS} />);

    expect(screen.getByText(notice)).toBeInTheDocument();

    unmount();
    render(<LegalDocument t={translator('en')} doc="impressum" sections={IMPRESSUM_SECTIONS} />);

    expect(screen.queryByText(notice)).not.toBeInTheDocument();
  });

  it('only ever publishes the project name and a c/o address, never a person or a home address', () => {
    expect(OPERATOR.project).toBe('Migraine Club');
    expect(OPERATOR.address[0]).toMatch(/^c\/o Adressgeber #\d+$/);
    expect(Object.keys(OPERATOR)).toEqual(['project', 'address', 'country', 'email']);
  });

  it.each(Object.keys(locales))('renders the %s terms without a message error', (locale) => {
    render(<LegalDocument t={translator(locale)} doc="terms" sections={TERMS_SECTIONS} />);

    expect(document.getElementById('liability')).toBeInTheDocument();
  });

  it.each(Object.keys(locales))('renders the %s privacy policy with the cookie settings button', (locale) => {
    render(<LegalDocument t={translator(locale)} doc="privacy" sections={PRIVACY_SECTIONS} />);

    expect(within(document.getElementById('cookies')!).getByRole('button')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'support@migraine.club' }).length).toBeGreaterThan(0);
  });
});
